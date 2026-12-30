//! The middle of Taltho: what is going on right now, who hears about it, and everything
//! the app can ask for.

use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::sync::{Arc, Mutex, MutexGuard, OnceLock};

use taltho_shared::*;
use tokio::sync::{Semaphore, mpsc, oneshot};

use crate::accounts::LoginHandle;
use crate::config::Config;
use crate::reply::random;
use crate::run::{self, Worker};
use crate::store::Store;
use crate::vault::Vault;
use crate::{accounts, auth, boxes, clock, push, skills, ssh};

/// Shown when Taltho cannot read or find the rights choice.
pub const RIGHTS_BAD: &str = "the rights of Taltho are not set or cannot be read";

pub struct Hub {
    pub config: Config,
    pub store: Store,
    pub vault: Vault,
    pub logins: tokio::sync::Mutex<HashMap<String, LoginHandle>>,
    redact_values: Mutex<Vec<String>>,
    live: Mutex<Live>,
    /// One place for each brain that may run at the same time.
    pub places: Arc<Semaphore>,
    /// One place for each file that may come in at the same time.
    pub uploads: Semaphore,
    /// Only one probe at a time.
    pub probing: tokio::sync::Mutex<()>,
    /// A password change and session revocation must also cover in-flight logins.
    pub sessions: tokio::sync::RwLock<()>,
    /// The bundled skill library, read once when first needed.
    pub library: OnceLock<Result<skills::Library, String>>,
    /// VAPID tokens and push rate limits in memory.
    pub push_runtime: Mutex<push::Runtime>,
}

/// What is only in memory. Changing it and telling the apps happen under one lock, so
/// every app hears everything in the same order.
#[derive(Default)]
pub struct Live {
    apps: HashMap<u64, App>,
    next_app: u64,
    /// Messages being written, further than the copy in the store.
    pub writing: HashMap<String, Message>,
    pub working: Vec<(String, String)>,
    pub questions: HashMap<String, WaitingQuestion>,
    /// The code that may sign in one more device now.
    pub pairing: Option<auth::Waiting>,
    pub workers: HashMap<(String, String), Worker>,
    /// How often agents called each other in a room since the owner spoke.
    pub hops: HashMap<String, u32>,
    pub tokens: HashMap<String, (String, String)>,
    pub brains: HashMap<String, Brain>,
}

pub struct WaitingQuestion {
    pub question: Question,
    /// Wakes the tool or brain that is waiting now; None after a restart.
    pub say: Option<oneshot::Sender<Option<String>>>,
}

struct App {
    device: String,
    lines: mpsc::Sender<Arc<str>>,
    /// The chat this app shows and has visible, if any.
    viewing: Option<String>,
}

/// An app that is this many messages behind is let go. It connects again by itself.
const BEHIND_MOST: usize = 2048;
const PAGE: usize = 50;

impl Live {
    pub fn publish(&mut self, event: Event) {
        let line = line(&Said::Event(event));
        self.apps
            .retain(|_, app| app.lines.try_send(line.clone()).is_ok());
    }

    fn send(&mut self, app: u64, said: &Said) {
        if self
            .apps
            .get(&app)
            .is_some_and(|a| a.lines.try_send(line(said)).is_err())
        {
            self.apps.remove(&app);
        }
    }

    /// Lets the apps of devices go that `gone` picks.
    pub fn close(&mut self, gone: impl Fn(&str) -> bool) {
        self.apps.retain(|_, a| !gone(&a.device));
    }
}

fn load_redactions(store: &Store, vault: &Vault) -> Vec<String> {
    let mut values = Vec::new();
    if let Ok(list) = store.all::<Secret>() {
        for s in list {
            if let Ok(Some(sealed)) = store.secret_data(&s.id)
                && let Ok(bytes) = vault.open("secret", &sealed)
                && let Ok(text) = String::from_utf8(bytes)
                && !text.is_empty()
            {
                values.push(text);
            }
        }
    }
    if let Ok(Some(sealed)) = store.setting("sudo_password")
        && let Ok(bytes) = vault.open("sudo", &sealed)
        && let Ok(text) = String::from_utf8(bytes)
        && !text.is_empty()
    {
        values.push(text);
    }
    values.extend(accounts::secret_values(store, vault));
    values.sort_by_key(|v| std::cmp::Reverse(v.len()));
    values.dedup();
    values
}

fn line(said: &Said) -> Arc<str> {
    serde_json::to_string(said)
        .expect("shared types can be written")
        .into()
}

/// A problem with the store is ours, not that of the person. The log has the details.
pub fn db<T>(r: rusqlite::Result<T>) -> Result<T, Fault> {
    r.map_err(|e| {
        eprintln!("taltho: store: {e}");
        Fault::Other("Taltho could not read or write its data".into())
    })
}

impl Hub {
    pub fn new(config: Config, store: Store) -> Result<Hub, Fault> {
        let places = Arc::new(Semaphore::new(config.work.most));
        let mut live = Live::default();
        for b in &config.brain {
            let kept = store
                .setting(&format!("brain:{}", b.id))
                .ok()
                .flatten()
                .and_then(|v| serde_json::from_str::<Brain>(&v).ok());
            let brain = Brain {
                id: b.id.clone(),
                name: b.name.clone(),
                ..kept.unwrap_or_default()
            };
            live.brains.insert(b.id.clone(), brain);
        }
        let vault = Vault::new(&config.data);
        let has_data = db(store.has_encrypted_data())?;
        vault.check(has_data)?;
        let redact_values = load_redactions(&store, &vault);
        let hub = Hub {
            config,
            store,
            vault,
            logins: Default::default(),
            redact_values: Mutex::new(redact_values),
            live: Mutex::new(live),
            places,
            uploads: Semaphore::new(crate::files::AT_ONCE),
            probing: Default::default(),
            sessions: Default::default(),
            library: OnceLock::new(),
            push_runtime: Mutex::new(push::Runtime::default()),
        };
        for question in db(hub.store.all::<Question>())? {
            hub.live().questions.insert(
                question.id.clone(),
                WaitingQuestion {
                    question,
                    say: None,
                },
            );
        }
        Ok(hub)
    }

    pub fn live(&self) -> MutexGuard<'_, Live> {
        self.live.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// Loads all secret values into memory once, for removing them from messages.
    pub fn refresh_redactions(&self) {
        let values = load_redactions(&self.store, &self.vault);
        *self.redact_values.lock().unwrap_or_else(|e| e.into_inner()) = values;
    }

    #[cfg(test)]
    pub fn set_test_redactions(&self, values: Vec<String>) {
        *self.redact_values.lock().unwrap_or_else(|e| e.into_inner()) = values;
    }

    /// Removes complete secrets and holds back a possible beginning of one at the end.
    pub fn stream_redact(&self, raw: &str) -> (String, String) {
        let values = self.redact_values.lock().unwrap_or_else(|e| e.into_inner());
        let list: Vec<&str> = values
            .iter()
            .map(String::as_str)
            .filter(|v| v.chars().count() >= 3)
            .collect();
        let mut out = String::new();
        let mut from = 0usize;
        while from < raw.len() {
            let rest = &raw[from..];
            let mut hit: Option<(usize, usize)> = None;
            for v in &list {
                if let Some(at) = rest.find(*v)
                    && hit.is_none_or(|(best, len)| at < best || (at == best && v.len() > len))
                {
                    hit = Some((at, v.len()));
                }
            }
            let Some((at, len)) = hit else {
                break;
            };
            out.push_str(&rest[..at]);
            out.push_str("***");
            from += at + len;
        }
        let rest = &raw[from..];
        let mut hold = 0usize;
        for v in &list {
            let most = rest.len().min(v.len().saturating_sub(1));
            let mut k = most;
            while k > 0 {
                if rest.is_char_boundary(rest.len() - k)
                    && v.is_char_boundary(k)
                    && rest.ends_with(&v[..k])
                {
                    hold = hold.max(k);
                    break;
                }
                k -= 1;
            }
        }
        let cut = rest.len() - hold;
        out.push_str(&rest[..cut]);
        (out, rest[cut..].to_string())
    }

    /// Removes secrets from every part of a finished message once more.
    pub fn redact_parts(&self, parts: &mut [Part]) {
        for p in parts {
            match p {
                Part::Text(t) | Part::Thought(t) => *t = self.redact(t),
                Part::Tool(t) => {
                    t.input = self.redact(&t.input);
                    t.output = self.redact(&t.output);
                    t.title = self.redact(&t.title);
                }
                Part::Notice { text, .. } => *text = self.redact(text),
                _ => {}
            }
        }
    }

    /// Replaces every vault secret value in text with three stars.
    pub fn redact(&self, text: &str) -> String {
        let values = self.redact_values.lock().unwrap_or_else(|e| e.into_inner());
        let mut out = text.to_string();
        for value in values.iter().filter(|v| v.chars().count() >= 3) {
            if out.contains(value.as_str()) {
                out = out.replace(value.as_str(), "***");
            }
        }
        out
    }

    /// Stores a question, shows it, and waits for one answer in this process.
    pub async fn ask_question(
        self: &Arc<Self>,
        question: Question,
    ) -> Result<Option<String>, Fault> {
        if question.choices.is_empty() || question.choices.len() > 8 {
            return Err(Fault::Other("a question has 1 to 8 choices".into()));
        }
        db(self.store.put(&question))?;
        push::question_asked(self, &question);
        let (tx, rx) = oneshot::channel();
        {
            let mut live = self.live();
            live.publish(Event::Question(question.clone()));
            live.questions.insert(
                question.id.clone(),
                WaitingQuestion {
                    question,
                    say: Some(tx),
                },
            );
        }
        Ok(rx.await.ok().flatten())
    }

    /// Adds a question that an existing wait (such as an ACP prompt) listens to.
    pub fn register_question(
        self: &Arc<Self>,
        question: Question,
        say: Option<oneshot::Sender<Option<String>>>,
    ) -> Result<(), Fault> {
        db(self.store.put(&question))?;
        push::question_asked(self, &question);
        let mut live = self.live();
        live.publish(Event::Question(question.clone()));
        live.questions
            .insert(question.id.clone(), WaitingQuestion { question, say });
        Ok(())
    }

    fn answer_later(self: &Arc<Self>, question: &Question, chosen: Option<&str>, lang: &str) {
        let Some(chat) = db(self.store.get::<Chat>(&question.chat)).ok().flatten() else {
            return;
        };
        let text = match (lang, chosen) {
            ("nl", Some(name)) => format!("Antwoord op de vraag \"{}\": {name}", question.title),
            ("nl", None) => format!("De vraag \"{}\" is geannuleerd.", question.title),
            (_, Some(name)) => format!("Answer to the question \"{}\": {name}", question.title),
            (_, None) => format!("The question \"{}\" was cancelled.", question.title),
        };
        let note = Message {
            id: random(8),
            chat: chat.id.clone(),
            author: Author::Owner,
            at: clock::now(),
            parts: vec![Part::Text(text)],
            ..Default::default()
        };
        if let Err(e) = self.post(note) {
            eprintln!("taltho: question answer: {e:?}");
            return;
        }
        if db(self.store.get::<Agent>(&question.agent))
            .ok()
            .flatten()
            .is_some()
        {
            run::wake(self, &chat.id, &question.agent);
        }
    }

    /// Returns an optional sudo password stored encrypted in the vault.
    pub fn sudo_password(&self) -> Result<Option<String>, Fault> {
        let Some(sealed) = db(self.store.setting("sudo_password"))? else {
            return Ok(None);
        };
        let bytes = self.vault.open("sudo", &sealed)?;
        String::from_utf8(bytes)
            .map(Some)
            .map_err(|_| Fault::Other("the sudo password in the vault is damaged".into()))
    }

    /// The rights choice of the whole Taltho. Set at the first start, or by import from
    /// the config and then shielded. A failure gives an error; nothing starts on a guess.
    pub fn rights(&self) -> Result<RightsMode, Fault> {
        let stored = db(self.store.setting("rights_mode"))?
            .ok_or_else(|| Fault::Other(RIGHTS_BAD.into()))?;
        RightsMode::parse(&stored).ok_or_else(|| Fault::Other(RIGHTS_BAD.into()))
    }

    pub fn folder(&self, agent: &str) -> PathBuf {
        self.config.data.join("agents").join(agent)
    }

    pub fn file_path(&self, id: &str) -> PathBuf {
        self.config.data.join("files").join(id)
    }

    pub fn join(&self, device: String) -> (u64, mpsc::Receiver<Arc<str>>) {
        let (lines, rx) = mpsc::channel(BEHIND_MOST);
        let mut live = self.live();
        live.next_app += 1;
        let id = live.next_app;
        live.apps.insert(
            id,
            App {
                device,
                lines,
                viewing: None,
            },
        );
        (id, rx)
    }

    pub fn leave(&self, app: u64) {
        self.live().apps.remove(&app);
    }

    /// True when this device has the chat visible in an open app right now.
    pub fn visible(&self, device: &str, chat: &str) -> bool {
        self.live()
            .apps
            .values()
            .any(|a| a.device == device && a.viewing.as_deref() == Some(chat))
    }

    #[cfg(test)]
    pub fn test_open_app(&self, device: &str) -> u64 {
        let (lines, rx) = mpsc::channel(1);
        Box::leak(Box::new(rx));
        let mut live = self.live();
        live.next_app += 1;
        let id = live.next_app;
        live.apps.insert(
            id,
            App {
                device: device.into(),
                lines,
                viewing: None,
            },
        );
        id
    }

    #[cfg(test)]
    pub fn test_viewing(&self, app: u64, chat: Option<&str>) {
        if let Some(a) = self.live().apps.get_mut(&app) {
            a.viewing = chat.map(String::from);
        }
    }

    #[cfg(test)]
    pub fn test_close_app(&self, app: u64) {
        self.leave(app);
    }

    /// Does what the app asks, and answers it over the same line as the events.
    pub async fn handle(self: &Arc<Self>, app: u64, device: &str, call: Call) {
        if !self.live().apps.contains_key(&app) {
            return;
        }
        let id = call.id;
        // A page of messages is read under the lock. Otherwise an event could slip in
        // between reading it and sending it.
        if let Ask::Viewing { chat } = call.ask {
            {
                let mut live = self.live();
                if let Some(app) = live.apps.get_mut(&app) {
                    app.viewing = chat.filter(|c| !c.is_empty());
                }
                live.send(
                    app,
                    &Said::Answer {
                        id,
                        answer: Answer::Done,
                    },
                );
            }
            return;
        }
        if let Ask::Messages { chat, before } = call.ask {
            let mut live = self.live();
            let said = match db(self.store.page(&chat, before, PAGE)) {
                Ok((mut list, more)) => {
                    for m in &mut list {
                        if let Some(newer) = live.writing.get(&m.id) {
                            m.parts = newer.parts.clone();
                        }
                    }
                    Said::Answer {
                        id,
                        answer: Answer::Messages { list, more },
                    }
                }
                Err(why) => Said::Refused { id, why },
            };
            live.send(app, &said);
            return;
        }
        let said = match self.answer(device, call.ask).await {
            Ok(answer) => Said::Answer { id, answer },
            Err(why) => Said::Refused { id, why },
        };
        self.live().send(app, &said);
    }

    async fn answer(self: &Arc<Self>, device: &str, ask: Ask) -> Result<Answer, Fault> {
        match ask {
            Ask::Messages { .. } => unreachable!("done in handle"),
            Ask::Start => return Ok(Answer::Start(Box::new(self.start()?))),
            Ask::Send {
                id,
                chat,
                text,
                files,
            } => self.send(id, &chat, text, files)?,
            Ask::Stop { chat } => self.stop(&chat, None),
            Ask::Read { chat } => {
                db(self.store.read(&chat))?;
                self.tell_chat(&chat)?;
            }
            Ask::Decide {
                question,
                choice,
                lang,
            } => {
                let (waiting, chosen_name) = {
                    let mut live = self.live();
                    let known = live.questions.get(&question).ok_or(Fault::Gone)?;
                    if choice
                        .as_ref()
                        .is_some_and(|c| !known.question.choices.iter().any(|k| &k.id == c))
                    {
                        return Err(Fault::Gone);
                    }
                    let chosen_name = choice.as_ref().and_then(|c| {
                        known
                            .question
                            .choices
                            .iter()
                            .find(|k| &k.id == c)
                            .map(|k| k.name.clone())
                    });
                    let waiting = live.questions.remove(&question).ok_or(Fault::Gone)?;
                    live.publish(Event::QuestionGone {
                        id: question.clone(),
                    });
                    (waiting, chosen_name)
                };
                db(self.store.drop_one::<Question>(&question))?;
                let mut answered = false;
                if let Some(say) = waiting.say
                    && say.send(choice).is_ok()
                {
                    answered = true;
                }
                if !answered {
                    self.answer_later(&waiting.question, chosen_name.as_deref(), &lang);
                }
            }
            Ask::SaveAgent(a) => return Ok(Answer::Agent(self.save_agent(a).await?)),
            Ask::DeleteAgent { id } => {
                self.delete_agent(&id).await?;
                if let Err(e) = boxes::remove(&self.config, &id).await
                    && !e.contains("not available")
                {
                    eprintln!("taltho: boxes: delete {id}: {e}");
                }
            }
            Ask::SaveChat(c) => return Ok(Answer::Chat(self.save_chat(c)?)),
            Ask::DeleteChat { id } => {
                let chat = db(self.store.chat(&id))?.ok_or(Fault::Gone)?;
                if chat.kind == ChatKind::Direct {
                    return Err(Fault::Gone);
                }
                self.delete_chat(&id)?;
            }
            Ask::Brain { id, options } => {
                return Ok(Answer::Brain(run::probe(self, &id, &options).await?));
            }
            Ask::Memories => return Ok(Answer::Memories(db(self.store.all())?)),
            Ask::SaveMemory(mut m) => {
                m.text = trimmed(&m.text, 4000)?;
                if m.id.is_empty() {
                    (m.id, m.at) = (random(8), clock::now());
                } else if db(self.store.get::<Memory>(&m.id))?.is_none() {
                    return Err(Fault::Gone);
                }
                db(self.store.put(&m))?;
            }
            Ask::DeleteMemory { id } => drop(db(self.store.drop_one::<Memory>(&id))?),
            Ask::SaveRoutine(r) => return Ok(Answer::Routine(self.save_routine(r)?)),
            Ask::DeleteRoutine { id } => self.delete_routine(&id)?,
            Ask::RenewHook { id } => self.renew_hook(&id)?,
            Ask::RunRoutine { id } => {
                let r = db(self.store.get::<Routine>(&id))?.ok_or(Fault::Gone)?;
                self.run_routine(r, None)?;
            }
            Ask::Search { text } => {
                return Ok(Answer::Found(db(self.store.search(&text, None, 60))?));
            }
            Ask::Devices => {
                let mut list = db(self.store.devices())?;
                list.iter_mut().for_each(|d| d.this = d.id == device);
                return Ok(Answer::Devices(list));
            }
            Ask::Pair => {
                let _guard = self.sessions.read().await;
                if !db(self.store.devices())?.iter().any(|d| d.id == device) {
                    return Err(Fault::Gone);
                }
                return Ok(Answer::Pairing(auth::pair_code(self)));
            }
            Ask::DropDevice { id } => {
                let _guard = self.sessions.write().await;
                db(self.store.drop_device(&id))?;
                let mut live = self.live();
                live.pairing = None;
                live.close(|d| d == id);
            }
            Ask::Accounts => {
                let mut list = db(self.store.all::<Account>())?;
                list.sort_by(|a, b| {
                    (a.service.as_str(), &a.name, a.at).cmp(&(b.service.as_str(), &b.name, b.at))
                });
                return Ok(Answer::Accounts(list));
            }
            Ask::StartAccountLogin { service, name } => {
                return Ok(Answer::Account(
                    accounts::start_login(self, service, &name).await?,
                ));
            }
            Ask::AccountKey {
                service,
                name,
                key,
                base_url,
                model,
                provider,
            } => {
                return Ok(Answer::Account(
                    accounts::add_key(self, service, &name, &key, &base_url, &model, &provider)
                        .await?,
                ));
            }
            Ask::RetryAccount { id } => {
                return Ok(Answer::Account(accounts::retry(self, &id).await?));
            }
            Ask::AccountCode { id, code } => {
                accounts::send_code(self, &id, &code).await?;
            }
            Ask::CancelAccount { id } => {
                accounts::cancel(self, &id).await?;
            }
            Ask::DeleteAccount { id } => {
                accounts::delete(self, &id).await?;
            }
            Ask::CheckAccount { id } => {
                return Ok(Answer::Account(accounts::check(self, &id).await?));
            }
            Ask::RenameAccount { id, name } => {
                return Ok(Answer::Account(accounts::rename(self, &id, &name)?));
            }
            Ask::SetSudoPassword { password } => {
                let password = password.trim_end();
                if password.is_empty() || password.len() > 1024 {
                    return Err(Fault::Empty);
                }
                let sealed = self.vault.seal("sudo", password.as_bytes())?;
                db(self.store.set("sudo_password", Some(&sealed)))?;
                self.refresh_redactions();
            }
            Ask::Files => {
                return Ok(Answer::Files(crate::files::list(self)?));
            }
            Ask::DeleteFile { id } => {
                let changed = crate::files::delete(self, &id)?;
                self.live().publish(Event::FileGone { id: id.clone() });
                for m in changed {
                    self.live().publish(Event::Message(m));
                }
            }
            Ask::SshServers => {
                let mut list = db(self.store.all::<SshServer>())?;
                list.sort_by(|a, b| {
                    (a.name.to_lowercase(), a.at).cmp(&(b.name.to_lowercase(), b.at))
                });
                return Ok(Answer::SshServers(list));
            }
            Ask::SaveSshServer(s) => {
                return Ok(Answer::SshServer(ssh::save_server(self, s).await?));
            }
            Ask::DeleteSshServer { id } => {
                ssh::delete_server(self, &id).await?;
            }
            Ask::SshHostKey { host, port } => {
                return Ok(Answer::SshHostKey(ssh::scan_host_key(&host, port).await?));
            }
            Ask::SshAgentKey { agent } => {
                let (key, _) = ssh::agent_key(self, &agent).await?;
                return Ok(Answer::SshAgentKey(key));
            }
            Ask::SshTest { id, agent } => {
                return Ok(Answer::SshTest(ssh::test_server(self, &id, &agent).await?));
            }
            Ask::Secrets => {
                let mut list = db(self.store.all::<Secret>())?;
                list.sort_by(|a, b| a.name.cmp(&b.name));
                return Ok(Answer::Secrets(list));
            }
            Ask::SaveSecret {
                id,
                name,
                value,
                agents,
            } => self.save_secret(id, name, value, agents)?,
            Ask::DeleteSecret { id } => {
                db(self.store.drop_secret(&id))?;
                self.live().publish(Event::SecretGone { id });
                self.refresh_redactions();
            }
            Ask::Skills => return Ok(Answer::Skills(skills::list(self)?)),
            Ask::Skill { id } => {
                let skill: Skill = db(self.store.get(&id))?.ok_or(Fault::Gone)?;
                return Ok(Answer::Skill(skill));
            }
            Ask::SaveSkill(skill) => return Ok(Answer::Skill(skills::save(self, skill)?)),
            Ask::DeleteSkill { id } => {
                skills::delete(self, &id)?;
            }
            Ask::SkillLibrary { query, source } => {
                return Ok(Answer::Library(skills::library_search(
                    self, &query, source,
                )));
            }
            Ask::SkillLibraryPreview { index } => {
                // This can wait for GitHub, so it may not hold up the rest of Taltho.
                let hub = self.clone();
                let preview =
                    tokio::task::spawn_blocking(move || skills::library_preview(&hub, index))
                        .await
                        .map_err(|_| Fault::Other("the skill could not be read".into()))?
                        .map_err(Fault::Other)?;
                return Ok(Answer::SkillPreview(preview));
            }
            Ask::KeepProposal { id, accept } => {
                skills::keep_proposal(self, &id, accept)?;
            }
            Ask::PushState => return Ok(Answer::PushState(push::state(self, device))),
            Ask::PushSubscribe {
                endpoint,
                p256dh,
                auth,
                lang,
            } => {
                return Ok(Answer::PushState(push::subscribe(
                    self, device, &endpoint, &p256dh, &auth, &lang,
                )?));
            }
            Ask::PushUnsubscribe => {
                return Ok(Answer::PushState(push::unsubscribe(self, device)?));
            }
            Ask::SetPushEnabled { on } => {
                return Ok(Answer::PushState(push::set_enabled(self, device, on)?));
            }
            Ask::SetNotifyText { on } => {
                return Ok(Answer::PushState(push::set_notify_text(self, device, on)?));
            }
            Ask::TestPush => {
                return Ok(Answer::PushResult(push::test(self, device).await?));
            }
            Ask::MuteChat { chat, muted } => {
                return Ok(Answer::PushState(push::mute_chat(
                    self, device, &chat, muted,
                )?));
            }
            Ask::Viewing { .. } => unreachable!("handled in handle"),
            Ask::Password { old, new } => {
                let _guard = self.sessions.write().await;
                if !db(self.store.devices())?.iter().any(|d| d.id == device) {
                    return Err(Fault::Gone);
                }
                auth::change(self, device, old, new).await?;
                let mut live = self.live();
                live.pairing = None;
                live.close(|d| d != device);
            }
            Ask::SetRights { mode } => {
                db(self.store.set("rights_mode", Some(mode.as_str())))?;
                self.live().publish(Event::Rights { mode });
                // Brains that already run were started under the old choice.
                run::reset_all(self);
            }
            Ask::Computer { agent } => {
                db(self.store.get::<Agent>(&agent))?.ok_or(Fault::Gone)?;
                return Ok(Answer::Computer(boxes::computer(self, &agent).await));
            }
            Ask::BoxRestart { agent } => {
                let a = db(self.store.get::<Agent>(&agent))?.ok_or(Fault::Gone)?;
                if self.rights()? != RightsMode::Shielded {
                    return Ok(Answer::Computer(boxes::computer(self, &agent).await));
                }
                run::reset_agent(self, &agent);
                let c = match boxes::restart(&self.config, &agent, a.network).await {
                    Ok(_) => boxes::computer(self, &agent).await,
                    Err(e) => taltho_shared::Computer {
                        mode: RightsMode::Shielded,
                        problem: format!("#box {e}"),
                        ..Default::default()
                    },
                };
                return Ok(Answer::Computer(c));
            }
            Ask::BoxClear { agent } => {
                db(self.store.get::<Agent>(&agent))?.ok_or(Fault::Gone)?;
                if self.rights()? != RightsMode::Shielded {
                    return Ok(Answer::Computer(boxes::computer(self, &agent).await));
                }
                run::reset_agent(self, &agent);
                let c = match boxes::remove(&self.config, &agent).await {
                    Ok(_) => boxes::computer(self, &agent).await,
                    Err(e) => taltho_shared::Computer {
                        mode: RightsMode::Shielded,
                        problem: format!("#box {e}"),
                        ..Default::default()
                    },
                };
                return Ok(Answer::Computer(c));
            }
        }
        Ok(Answer::Done)
    }

    fn save_secret(
        &self,
        id: String,
        name: String,
        value: Option<String>,
        agents: Vec<String>,
    ) -> Result<(), Fault> {
        let name = name.trim();
        if name.is_empty()
            || name.len() > 64
            || !name.chars().next().is_some_and(|c| c.is_ascii_uppercase())
            || !name
                .chars()
                .all(|c| c.is_ascii_uppercase() || c.is_ascii_digit() || c == '_')
        {
            return Err(Fault::Other(
                "a secret name is uppercase letters, numbers and underscores".into(),
            ));
        }
        let known: HashSet<String> = db(self.store.all::<Agent>())?
            .into_iter()
            .map(|a| a.id)
            .collect();
        let mut agents: Vec<String> = agents.into_iter().filter(|a| known.contains(a)).collect();
        agents.sort();
        agents.dedup();
        let now = clock::now();
        let value = value.filter(|v| !v.trim().is_empty());
        let (id, at) = if id.is_empty() {
            let Some(value) = value else {
                return Err(Fault::Empty);
            };
            let id = random(8);
            let sealed = self.vault.seal("secret", value.as_bytes())?;
            db(self.store.put_secret_data(&id, &sealed))?;
            (id, now)
        } else {
            let old: Secret = db(self.store.get(&id))?.ok_or(Fault::Gone)?;
            if let Some(value) = value {
                let sealed = self.vault.seal("secret", value.as_bytes())?;
                db(self.store.put_secret_data(&id, &sealed))?;
            } else if db(self.store.secret_data(&id))?.is_none() {
                return Err(Fault::Empty);
            }
            (id, old.at)
        };
        let s = Secret {
            id: id.clone(),
            name: name.to_string(),
            agents,
            at,
            updated: now,
        };
        db(self.store.put(&s))?;
        self.live().publish(Event::Secret(s));
        self.refresh_redactions();
        Ok(())
    }

    fn start(&self) -> Result<Start, Fault> {
        let live = self.live();
        Ok(Start {
            owner: db(self.store.setting("owner"))?.unwrap_or_default(),
            version: env!("CARGO_PKG_VERSION").into(),
            zone: self.config.zone.clone(),
            rights: self.rights()?,
            container: self.config.rights.container,
            sudo_set: db(self.store.setting("sudo_password"))?.is_some(),
            near: self.config.near(),
            max_upload_mb: self.config.max_upload_mb,
            agents: db(self.store.all())?,
            chats: db(self.store.chats())?,
            brains: self
                .config
                .brain
                .iter()
                .filter_map(|b| live.brains.get(&b.id).cloned())
                .collect(),
            routines: db(self.store.all())?,
            skills: skills::list(self)?,
            skill_proposals: skills::proposals(self)?,
            questions: live
                .questions
                .values()
                .map(|w| w.question.clone())
                .collect(),
            working: live.working.clone(),
        })
    }

    pub fn tell_chat(&self, id: &str) -> Result<(), Fault> {
        let mut live = self.live();
        if let Some(chat) = db(self.store.chat(id))? {
            live.publish(Event::Chat(chat));
        }
        Ok(())
    }

    /// Adds a finished message to a chat. `false` when it was already there.
    pub fn post(&self, mut m: Message) -> Result<bool, Fault> {
        self.redact_parts(&mut m.parts);
        let mut live = self.live();
        let Some(seq) = db(self.store.add(&m))? else {
            return Ok(false);
        };
        m.seq = seq;
        let chat = m.chat.clone();
        live.publish(Event::Message(m));
        if let Some(chat) = db(self.store.chat(&chat))? {
            live.publish(Event::Chat(chat));
        }
        Ok(true)
    }

    fn send(
        self: &Arc<Self>,
        id: String,
        chat: &str,
        text: String,
        mut files: Vec<File>,
    ) -> Result<(), Fault> {
        if !(8..=64).contains(&id.len())
            || !id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
        {
            return Err(Fault::Empty);
        }
        if text.trim().is_empty() && files.is_empty() {
            return Err(Fault::Empty);
        }
        if text.len() > 400_000 || files.len() > 20 {
            return Err(Fault::TooLong);
        }
        for f in &mut files {
            f.size = db(self.store.file(&f.id))?.ok_or(Fault::Gone)?;
            f.name = f
                .name
                .chars()
                .filter(|c| !c.is_control())
                .take(200)
                .collect();
            f.mime.truncate(f.mime.floor_char_boundary(100));
        }
        let mut chat = db(self.store.chat(chat))?.ok_or(Fault::Gone)?;
        let nameless =
            chat.kind == ChatKind::Thread && chat.title.is_empty() && !text.trim().is_empty();
        if nameless {
            // The first line says best what a thread is about.
            chat.title = text
                .trim()
                .lines()
                .next()
                .unwrap_or("")
                .chars()
                .take(60)
                .collect();
        }
        if chat.archived || nameless {
            chat.archived = false;
            db(self.store.put(&chat))?;
        }
        db(self.store.read(&chat.id))?;
        let mut parts: Vec<Part> = files.into_iter().map(Part::File).collect();
        if !text.trim().is_empty() {
            parts.push(Part::Text(text.trim().to_string()));
        }
        self.live().hops.remove(&chat.id);
        let m = Message {
            id,
            chat: chat.id.clone(),
            author: Author::Owner,
            at: clock::now(),
            parts,
            ..Default::default()
        };
        if self.post(m)? {
            for agent in self.called(&chat, &text)? {
                run::wake(self, &chat.id, &agent);
            }
        }
        Ok(())
    }

    /// Who a message of the owner is for: the ones it names, or else the first member.
    fn called(&self, chat: &Chat, text: &str) -> Result<Vec<String>, Fault> {
        if chat.kind == ChatKind::Room {
            let agents: Vec<Agent> = db(self.store.all::<Agent>())?
                .into_iter()
                .filter(|a| chat.members.contains(&a.id))
                .collect();
            let named: Vec<String> = named(text, &agents).iter().map(|a| a.id.clone()).collect();
            if !named.is_empty() {
                return Ok(named);
            }
        }
        Ok(chat.members.first().cloned().into_iter().collect())
    }

    /// Stops the work in a chat, of one agent or of all.
    pub fn stop(&self, chat: &str, agent: Option<&str>) {
        for ((c, a), w) in &mut self.live().workers {
            if c == chat && agent.is_none_or(|x| x == a) {
                w.stop();
            }
        }
    }

    pub async fn save_agent(self: &Arc<Self>, mut a: Agent) -> Result<Agent, Fault> {
        a.name = trimmed(&a.name, 40)?;
        a.role = a.role.trim().chars().take(200).collect();
        if a.instructions.len() > 60_000 {
            return Err(Fault::TooLong);
        }
        if !self.config.brain.iter().any(|b| b.id == a.brain) {
            return Err(Fault::NoBrain);
        }
        if a.sudo_mode != SudoMode::Never && self.rights()? != RightsMode::Full {
            return Err(Fault::Other(
                "sudo is only available with full rights".into(),
            ));
        }
        if let Some(id) = &a.account {
            let acc: Account = db(self.store.get(id))?.ok_or(Fault::Gone)?;
            if acc.status != taltho_shared::AccountStatus::Connected {
                return Err(Fault::Other("this AI account is not connected".into()));
            }
            if let Some(svc) = Service::of_brain(&a.brain)
                && svc != acc.service
            {
                return Err(Fault::Other(
                    "this AI account does not fit this brain".into(),
                ));
            }
        }
        if a.handle().is_empty() {
            return Err(Fault::Empty);
        }
        let taken: HashSet<String> = db(self.store.all::<Agent>())?
            .iter()
            .filter(|o| o.id != a.id)
            .map(Agent::handle)
            .collect();
        if taken.contains(&a.handle()) {
            // Two agents with one name cannot both be called with @.
            let name = a.name.clone();
            a.name = (2..)
                .map(|n| format!("{name} {n}"))
                .find(|n| !taken.contains(&handle(n)))
                .unwrap_or(name);
        }
        let new = a.id.is_empty();
        let previous = if new {
            None
        } else {
            Some(db(self.store.get::<Agent>(&a.id))?.ok_or(Fault::Gone)?)
        };
        if new {
            (a.id, a.at) = (random(8), clock::now());
        } else if let Some(old) = &previous {
            a.at = old.at;
        }
        db(self.store.put(&a))?;
        self.live().publish(Event::Agent(a.clone()));
        if let Some(old) = previous
            && (old.account != a.account
                || old.brain != a.brain
                || old.local_login != a.local_login)
            && let Some(service) = Service::of_brain(&old.brain)
        {
            accounts::clear_agent_login(self, &a.id, service).await;
        }
        if new {
            let chat = Chat {
                id: random(8),
                members: vec![a.id.clone()],
                at: a.at,
                ..Default::default()
            };
            db(self.store.put(&chat))?;
            self.tell_chat(&chat.id)?;
        }
        Ok(a)
    }

    async fn delete_agent(&self, id: &str) -> Result<(), Fault> {
        db(self.store.get::<Agent>(id))?.ok_or(Fault::Gone)?;
        let chats: Vec<Chat> = db(self.store.all::<Chat>())?
            .into_iter()
            .filter(|c| c.members.iter().any(|m| m == id))
            .collect();
        if chats
            .iter()
            .any(|c| c.kind == ChatKind::Room && c.members.len() == 1)
        {
            return Err(Fault::LastMember);
        }
        // Login files are copied into an agent's own folder in full mode. The rest of
        // that folder may be large and is kept in trash, but copied credentials must not be.
        let ai = self.folder(id).join("ai");
        match std::fs::remove_dir_all(&ai) {
            Ok(()) => {}
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
            Err(e) => {
                return Err(Fault::Other(format!(
                    "the agent login files could not be removed: {e}"
                )));
            }
        }
        ssh::delete_agent(self, id).await?;
        for r in db(self.store.all::<Routine>())?
            .into_iter()
            .filter(|r| r.agent == id)
        {
            self.delete_routine(&r.id)?;
        }
        for mut c in chats {
            if c.kind == ChatKind::Room {
                self.stop(&c.id, Some(id));
                c.members.retain(|m| m != id);
                db(self.store.put(&c))?;
                self.tell_chat(&c.id)?;
            } else {
                self.delete_chat(&c.id)?;
            }
        }
        for m in db(self.store.all::<Memory>())?
            .into_iter()
            .filter(|m| m.agent.as_deref() == Some(id))
        {
            db(self.store.drop_one::<Memory>(&m.id))?;
        }
        db(self.store.drop_one::<Agent>(id))?;
        self.live().publish(Event::AgentGone { id: id.into() });
        // Its files are kept, out of the way: they can be more than the agent itself.
        let trash = self.config.data.join("trash");
        let _ = std::fs::create_dir_all(&trash);
        let _ = std::fs::rename(
            self.folder(id),
            trash.join(format!("{id}-{}", clock::now())),
        );
        Ok(())
    }

    fn delete_chat(&self, id: &str) -> Result<(), Fault> {
        self.stop(id, None);
        db(self.store.drop_chat(id))?;
        db(self.store.set(&format!("report:{id}"), None))?;
        let mut live = self.live();
        live.hops.remove(id);
        live.publish(Event::ChatGone { id: id.into() });
        Ok(())
    }

    pub fn save_chat(&self, asked: Chat) -> Result<Chat, Fault> {
        let agents = db(self.store.all::<Agent>())?;
        let mut members: Vec<String> = Vec::new();
        for m in asked.members {
            if agents.iter().any(|a| a.id == m) && !members.contains(&m) {
                members.push(m);
            }
        }
        let title: String = asked.title.trim().chars().take(80).collect();
        let chat = if asked.id.is_empty() {
            if members.is_empty() || asked.kind == ChatKind::Direct {
                return Err(Fault::LastMember);
            }
            if asked.kind == ChatKind::Room && title.is_empty() {
                return Err(Fault::Empty);
            }
            if asked.kind == ChatKind::Thread {
                members.truncate(1);
            }
            let id = random(8);
            Chat {
                id,
                kind: asked.kind,
                title,
                members,
                parent: asked.parent,
                options: asked.options,
                at: clock::now(),
                ..Default::default()
            }
        } else {
            let mut chat = db(self.store.get::<Chat>(&asked.id))?.ok_or(Fault::Gone)?;
            if chat.kind == ChatKind::Room {
                if members.is_empty() {
                    return Err(Fault::LastMember);
                }
                for gone in chat.members.iter().filter(|m| !members.contains(m)) {
                    self.stop(&chat.id, Some(gone));
                }
                chat.members = members;
            }
            if chat.kind != ChatKind::Direct {
                chat.archived = asked.archived;
                if !title.is_empty() {
                    chat.title = title;
                }
            }
            chat.options = asked.options;
            chat
        };
        db(self.store.put(&chat))?;
        self.tell_chat(&chat.id)?;
        db(self.store.chat(&chat.id))?.ok_or(Fault::Gone)
    }

    pub fn save_routine(&self, mut r: Routine) -> Result<Routine, Fault> {
        r.name = trimmed(&r.name, 80)?;
        r.prompt = trimmed(&r.prompt, 20_000)?;
        db(self.store.get::<Agent>(&r.agent))?.ok_or(Fault::Gone)?;
        let old = if r.id.is_empty() {
            None
        } else {
            Some(db(self.store.get::<Routine>(&r.id))?.ok_or(Fault::Gone)?)
        };
        (r.last, r.chat, r.hook) = old
            .as_ref()
            .map(|o| (o.last, o.chat.clone(), o.hook.clone()))
            .unwrap_or_default();
        if old.as_ref().is_some_and(|o| o.agent != r.agent) {
            r.chat = None;
        }
        if r.id.is_empty() {
            r.id = random(8);
        }
        if r.when == When::Called {
            r.hook.get_or_insert_with(|| random(24));
        } else {
            r.hook = None;
        }
        r.next =
            clock::next(&r.when, clock::now(), &self.config.zone).map_err(|_| Fault::BadTime)?;
        if r.on && r.next.is_none() && r.when != When::Called {
            return Err(Fault::BadTime);
        }
        db(self.store.put(&r))?;
        self.live().publish(Event::Routine(r.clone()));
        Ok(r)
    }

    fn renew_hook(&self, id: &str) -> Result<(), Fault> {
        let mut r = db(self.store.get::<Routine>(id))?.ok_or(Fault::Gone)?;
        if r.when == When::Called {
            r.hook = Some(random(24));
            db(self.store.put(&r))?;
            self.live().publish(Event::Routine(r));
        }
        Ok(())
    }

    /// Wakes the agents whose routine started just before Taltho stopped.
    pub fn catch_up(self: &Arc<Self>) {
        for r in self.store.all::<Routine>().unwrap_or_default() {
            let Some(chat) = &r.chat else { continue };
            let last = self.store.page(chat, None, 1).unwrap_or_default().0;
            if last.first().is_some_and(|m| m.author == Author::Taltho) {
                run::wake(self, chat, &r.agent);
            }
        }
    }

    pub fn delete_routine(&self, id: &str) -> Result<(), Fault> {
        db(self.store.drop_one::<Routine>(id))?;
        self.live().publish(Event::RoutineGone { id: id.into() });
        Ok(())
    }

    /// Puts the task of a routine in its chat and wakes the agent.
    pub fn run_routine(
        self: &Arc<Self>,
        mut r: Routine,
        called_with: Option<&str>,
    ) -> Result<(), Fault> {
        let there = match &r.chat {
            Some(id) => db(self.store.get::<Chat>(id))?.is_some(),
            None => false,
        };
        let new = (!there).then(|| Chat {
            id: random(8),
            kind: ChatKind::Thread,
            title: r.name.clone(),
            members: vec![r.agent.clone()],
            at: clock::now(),
            ..Default::default()
        });
        if let Some(chat) = &new {
            r.chat = Some(chat.id.clone());
        }
        r.last = Some(clock::now());
        let chat = r.chat.clone().unwrap_or_default();
        let mut parts = vec![Part::Text(r.prompt.clone())];
        // The second text of a task is always data from outside: `run::prompt` says so.
        if let Some(data) = called_with.filter(|d| !d.trim().is_empty()) {
            parts.push(Part::Text(format!(
                "```\n{}\n```",
                data.replace("```", "'''")
            )));
        }
        let mut task = Message {
            id: random(8),
            chat: chat.clone(),
            author: Author::Taltho,
            at: clock::now(),
            parts,
            ..Default::default()
        };
        {
            let mut live = self.live();
            task.seq = db(self.store.begin(&r, new.as_ref(), &task))?;
            live.publish(Event::Routine(r.clone()));
            let chat = db(self.store.chat(&chat))?;
            // The app has to know a chat before it hears a message in it.
            if let Some(chat) = chat {
                live.publish(Event::Chat(chat));
            }
            live.publish(Event::Message(task));
        }
        run::wake(self, &chat, &r.agent);
        Ok(())
    }

    /// Runs what is due, every two seconds. A routine that was missed while Taltho was
    /// off runs once.
    pub async fn keep_time(self: Arc<Self>) {
        loop {
            tokio::time::sleep(std::time::Duration::from_secs(2)).await;
            let now = clock::now();
            for mut r in self.store.all::<Routine>().unwrap_or_default() {
                if !r.on || r.next.is_none_or(|n| n > now) {
                    continue;
                }
                r.next = clock::next(&r.when, now, &self.config.zone).ok().flatten();
                r.on = r.next.is_some();
                let name = r.name.clone();
                if let Err(e) = self.run_routine(r, None) {
                    eprintln!("taltho: routine {name:?}: {e:?}");
                }
            }
        }
    }
}

pub fn trimmed(text: &str, most: usize) -> Result<String, Fault> {
    let text = text.trim();
    match text.chars().count() {
        0 => Err(Fault::Empty),
        n if n > most => Err(Fault::Most(most)),
        _ => Ok(text.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::Config;

    #[test]
    fn a_missing_vault_key_with_data_stops_the_hub() {
        let dir = std::env::temp_dir().join(format!("taltho-hub-{}", random(6)));
        std::fs::create_dir_all(&dir).unwrap();
        let text = format!(
            "listen='127.0.0.1:1'\ndata='{}'\nweb='/w'\nzone='Europe/Amsterdam'\ntrusted_proxy='127.0.0.1'\n",
            dir.display()
        );
        let config = Config::parse(&text).unwrap();
        let db_path = dir.join("taltho.db");
        let hub = Hub::new(config.clone(), Store::open(&db_path).unwrap()).unwrap();
        let sealed = hub.vault.seal("secret", b"hello").unwrap();
        hub.store.put_secret_data("s", &sealed).unwrap();
        drop(hub);
        std::fs::remove_file(dir.join("keys/vault.key")).unwrap();
        let why = match Hub::new(config, Store::open(&db_path).unwrap()) {
            Err(Fault::Other(t)) => t,
            Err(other) => format!("{other:?}"),
            Ok(_) => "the hub started without its vault key".into(),
        };
        assert!(why.contains("vault key is missing"), "{why}");
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn missing_or_bad_rights_is_an_error_never_full() {
        let config = Config::parse(include_str!("../../taltho.toml")).unwrap();
        let hub = Hub::new(config, Store::empty()).unwrap();
        assert!(hub.rights().is_err());
        hub.store.claim("Sam", "$argon2id$x").unwrap();
        assert!(hub.rights().is_err());
        hub.store.set("rights_mode", Some("nonsense")).unwrap();
        assert!(hub.rights().is_err());
        hub.store.set("rights_mode", Some("shielded")).unwrap();
        assert_eq!(hub.rights().unwrap(), RightsMode::Shielded);
    }
}
