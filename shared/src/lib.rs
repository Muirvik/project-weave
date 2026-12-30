//! Every message between the server and the web app. Both are built from this file,
//! so a change that one side forgets does not compile.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use serde_json::Value;

/// Milliseconds since 1970.
pub type Time = i64;
/// The chosen settings of a brain: setting id to value.
pub type Options = BTreeMap<String, Value>;

macro_rules! data {
    ($($(#[$m:meta])* $name:ident { $($(#[$fm:meta])* $field:ident: $t:ty),* $(,)? })*) => {$(
        $(#[$m])*
        #[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
        #[serde(default)]
        pub struct $name { $($(#[$fm])* pub $field: $t),* }
    )*};
}

macro_rules! choice {
    ($($(#[$m:meta])* $name:ident { $first:ident $(, $other:ident)* $(,)? })*) => {$(
        $(#[$m])*
        #[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
        #[serde(rename_all = "snake_case")]
        pub enum $name { #[default] $first $(, $other)* }
    )*};
}

choice! {
    /// How much an AI program may reach on the computer where Taltho runs.
    RightsMode { Shielded, Full }
    /// The AI services that can have a login or key in Taltho.
    Service { Claude, Codex, Antigravity, Opencode, Qwen, QwenTokenPlan }
    AccountKind { Login, Key }
    AccountStatus { Connected, Pending, Problem }
    /// What kind of card an agent asks the owner to answer.
    QuestionKind { Choice, Confirm }
    /// How much sudo an agent may use on the real computer.
    SudoMode { Never, Ask, Always }
    /// What an agent may do without asking first.
    Trust { Ask, Allow }
    ChatKind { Direct, Room, Thread }
    MessageState { Done, Working, Stopped, Failed }
    ToolState { Pending, Working, Done, Failed }
    Level { Info, Warning, Error }
}

data! {
    Agent {
        id: String,
        name: String,
        color: String,
        /// One line about what this agent is for.
        role: String,
        instructions: String,
        brain: String,
        options: Options,
        trust: Trust,
        /// In shielded mode: whether this agent may reach the local network.
        network: bool,
        /// The AI account this agent uses for its brain, when chosen.
        account: Option<String>,
        /// In full mode: use the login that already exists on this computer.
        local_login: bool,
        /// Sudo on the real computer, only with full rights.
        sudo_mode: SudoMode,
        at: Time,
    }
    Chat {
        id: String,
        kind: ChatKind,
        title: String,
        /// Agents in it. The first one answers when nobody is named.
        members: Vec<String>,
        /// The chat a thread was started from.
        parent: Option<String>,
        /// Brain settings for this chat only, on top of the agent's own.
        options: Options,
        at: Time,
        unread: u32,
        archived: bool,
        last: String,
    }
    Message {
        id: String,
        seq: i64,
        chat: String,
        author: Author,
        at: Time,
        state: MessageState,
        parts: Vec<Part>,
    }
    Tool {
        id: String,
        title: String,
        kind: String,
        state: ToolState,
        input: String,
        output: String,
    }
    File {
        id: String,
        name: String,
        mime: String,
        size: u64,
    }
    /// One file in the overview, with the chat and agent where it was sent.
    FileEntry {
        file: File,
        at: Time,
        chat: Option<String>,
        chat_title: String,
        agent: Option<String>,
        message: Option<String>,
    }
    Step { text: String, state: ToolState }
    /// A brain that asks the person before it goes on.
    Question {
        id: String,
        chat: String,
        agent: String,
        title: String,
        detail: String,
        choices: Vec<Choice>,
        kind: QuestionKind,
    }
    Choice { id: String, name: String, kind: String }
    /// One SSH server that agents may use, without any private key.
    SshServer {
        id: String,
        name: String,
        host: String,
        port: u16,
        user: String,
        /// The pinned public host key of the server, as `type base64`.
        host_key: String,
        /// The SHA256 fingerprint of `host_key`, for the owner to check.
        fingerprint: String,
        /// Agents that may use this server.
        agents: Vec<String>,
        /// Whether the host key was checked against the server or its fingerprint confirmed.
        verified: bool,
        at: Time,
        updated: Time,
    }
    /// The public SSH key of one agent. The private key never leaves the vault.
    SshAgentKey {
        agent: String,
        public: String,
        fingerprint: String,
        at: Time,
    }
    /// A freshly read host key, before the owner pins it.
    SshHostKey {
        host: String,
        port: u16,
        host_key: String,
        fingerprint: String,
    }
    Brain {
        id: String,
        name: String,
        settings: Vec<Setting>,
        /// Why it could not start, when that is known.
        problem: String,
    }
    Setting {
        id: String,
        name: String,
        description: String,
        category: String,
        value: Value,
        /// Empty for a switch.
        choices: Vec<SettingChoice>,
    }
    SettingChoice { value: String, name: String, description: String, group: String }
    Memory {
        id: String,
        /// Whose memory it is. Without one, every agent reads it.
        agent: Option<String>,
        text: String,
        at: Time,
    }
    Routine {
        id: String,
        name: String,
        agent: String,
        prompt: String,
        when: When,
        on: bool,
        next: Option<Time>,
        last: Option<Time>,
        /// The chat with its answers.
        chat: Option<String>,
        /// The secret end of its web address, for a routine that is called.
        hook: Option<String>,
    }
    /// A saved skill without its text: enough for lists and an agent's page.
    SkillInfo {
        id: String,
        name: String,
        description: String,
        /// Whether the owner turned it on.
        on: bool,
        /// True when every agent may use it, false for only `agents`.
        all_agents: bool,
        agents: Vec<String>,
        at: Time,
        updated: Time,
    }
    /// A reusable way of working, with its Markdown text.
    Skill {
        id: String,
        name: String,
        description: String,
        body: String,
        on: bool,
        all_agents: bool,
        agents: Vec<String>,
        at: Time,
        updated: Time,
    }
    /// A new skill or an improvement that an agent suggests. It only counts once the owner keeps it.
    SkillProposal {
        id: String,
        agent: String,
        name: String,
        description: String,
        body: String,
        why: String,
        /// The skill this improves, when it already exists.
        target: Option<String>,
        at: Time,
    }
    /// One source of the skill library that ships with Taltho.
    LibrarySource { name: String, repo: String, root: String, commit: String, local: String }
    /// One skill in that library list, before it is read.
    LibrarySkill { name: String, description: String, source: usize, path: String, extra: u32, index: usize }
    /// A page of the library search result.
    LibraryResult {
        sources: Vec<LibrarySource>,
        skills: Vec<LibrarySkill>,
        /// All skills in the library.
        total: usize,
        /// How many matched the search.
        matched: usize,
        problem: String,
    }
    /// A skill that is read but not added yet, from a file or the library.
    SkillPreview { name: String, description: String, body: String, source: String, files: u32, library: Option<usize> }
    /// What this device knows about phone notifications.
    PushState {
        /// Public VAPID key as base64url, for PushManager.subscribe.
        public_key: String,
        subscribed: bool,
        enabled: bool,
        notify_text: bool,
        muted: Vec<String>,
        /// Why push cannot work now, when that is known.
        problem: String,
    }
    /// What happened to a test notification or change.
    PushResult { ok: bool, problem: String }
    Device { id: String, name: String, at: Time, seen: Time, this: bool }
    /// One AI account. Never holds the login or key itself.
    Account {
        id: String,
        service: Service,
        name: String,
        kind: AccountKind,
        status: AccountStatus,
        /// Link, code or instructions of a login that is running.
        detail: String,
        problem: String,
        at: Time,
        checked: Option<Time>,
        /// Raised when a program refreshed the login.
        generation: u64,
        /// What the last check really verified, in the service's own words.
        note: String,
        /// Optional service address for a key account.
        base_url: String,
        /// Optional model name for a key account.
        model: String,
        /// Optional provider name for an OpenCode key.
        provider: String,
    }
    /// One secret in the vault, without its value.
    Secret {
        id: String,
        name: String,
        /// Agents that may use this secret. Empty means none.
        agents: Vec<String>,
        at: Time,
        updated: Time,
    }
    /// The computer of one agent in shielded mode.
    Computer {
        mode: RightsMode,
        exists: bool,
        running: bool,
        used_bytes: u64,
        limit_bytes: u64,
        /// Empty, or a notice starting with # when the computer has a problem.
        problem: String,
    }
    /// All the app needs to draw its first screen.
    Start {
        owner: String,
        version: String,
        zone: String,
        rights: RightsMode,
        /// True when Taltho runs inside Docker, so full rights do not reach the host computer.
        container: bool,
        /// Whether a sudo password for the real computer is stored in the vault.
        sudo_set: bool,
        /// The address for other devices in the home network, when Taltho lets them in.
        near: String,
        max_upload_mb: u64,
        agents: Vec<Agent>,
        chats: Vec<Chat>,
        brains: Vec<Brain>,
        routines: Vec<Routine>,
        skills: Vec<SkillInfo>,
        skill_proposals: Vec<SkillProposal>,
        questions: Vec<Question>,
        /// Who is at work: chat and agent.
        working: Vec<(String, String)>,
    }
    /// What the app hears before it is signed in.
    Hello {
        /// There is no owner yet.
        setup: bool,
        signed_in: bool,
        version: String,
        /// The rights that the settings suggest for a new Taltho.
        rights: RightsMode,
        /// True when Taltho runs inside Docker.
        container: bool,
    }
    SignIn {
        name: String,
        password: String,
        /// How this device is called in the settings.
        device: String,
        /// Only for the very first time: the code from the log of the server.
        code: String,
        /// Only for the very first time: the rights that Taltho will use.
        mode: Option<RightsMode>,
        /// For an app of its own, such as on a phone: gives the key as `DeviceKey` instead
        /// of in a cookie.
        key: bool,
    }
    /// The key of a device. An app sends it as `Authorization: Bearer KEY`.
    DeviceKey { key: String }
    /// A code that signs in one more device, once and for a short time.
    Pairing { code: String, until: Time }
    Found { chat: String, message: String, author: Author, at: Time, text: String }
}

impl Service {
    pub fn as_str(self) -> &'static str {
        match self {
            Service::Claude => "claude",
            Service::Codex => "codex",
            Service::Antigravity => "antigravity",
            Service::Opencode => "opencode",
            Service::Qwen => "qwen",
            Service::QwenTokenPlan => "qwen_token_plan",
        }
    }

    pub fn parse(text: &str) -> Option<Service> {
        match text.trim().to_lowercase().as_str() {
            "claude" => Some(Service::Claude),
            "codex" => Some(Service::Codex),
            "antigravity" => Some(Service::Antigravity),
            "opencode" => Some(Service::Opencode),
            "qwen" => Some(Service::Qwen),
            "qwen_token_plan" | "qwen-token-plan" => Some(Service::QwenTokenPlan),
            _ => None,
        }
    }

    /// The service that belongs to a brain id in taltho.toml.
    pub fn of_brain(id: &str) -> Option<Service> {
        let lower = id.to_lowercase();
        if lower.contains("token") && lower.contains("qwen") {
            return Some(Service::QwenTokenPlan);
        }
        if lower.contains("claude") {
            return Some(Service::Claude);
        }
        if lower.contains("codex") {
            return Some(Service::Codex);
        }
        if lower.contains("antigravity") {
            return Some(Service::Antigravity);
        }
        if lower.contains("opencode") {
            return Some(Service::Opencode);
        }
        if lower.contains("qwen") {
            return Some(Service::Qwen);
        }
        None
    }
}

impl RightsMode {
    /// The word in the settings and in the database.
    pub fn as_str(self) -> &'static str {
        match self {
            RightsMode::Shielded => "shielded",
            RightsMode::Full => "full",
        }
    }

    pub fn parse(text: &str) -> Option<RightsMode> {
        match text.trim() {
            "shielded" => Some(RightsMode::Shielded),
            "full" => Some(RightsMode::Full),
            _ => None,
        }
    }
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Author {
    #[default]
    Owner,
    Agent(String),
    /// Taltho itself, such as a routine that starts. Messages from before the app got its
    /// new name still carry an old one.
    #[serde(alias = "kobot", alias = "weave")]
    Taltho,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Part {
    Text(String),
    Thought(String),
    Tool(Tool),
    File(File),
    Plan(Vec<Step>),
    Notice { level: Level, text: String },
}

/// When a routine runs, in the time zone of `taltho.toml`.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum When {
    Every {
        minutes: u32,
    },
    /// Days are 1 (Monday) to 7. None at all means every day.
    Daily {
        hour: u8,
        minute: u8,
        days: Vec<u8>,
    },
    Once {
        at: Time,
    },
    /// Another program calls its web address.
    Called,
}

impl Default for When {
    fn default() -> Self {
        When::Daily {
            hour: 9,
            minute: 0,
            days: vec![],
        }
    }
}

/// From the app to the server.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Call {
    pub id: u32,
    pub ask: Ask,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Ask {
    Start,
    /// Messages of a chat, the newest first page or the page before `before`.
    Messages {
        chat: String,
        before: Option<i64>,
    },
    /// `id` is made by the app, so that a second try never sends twice.
    Send {
        id: String,
        chat: String,
        text: String,
        files: Vec<File>,
    },
    Stop {
        chat: String,
    },
    Read {
        chat: String,
    },
    Decide {
        question: String,
        choice: Option<String>,
        /// Language of the answer card, for the ordinary line after a restart.
        #[serde(default)]
        lang: String,
    },
    SaveAgent(Agent),
    DeleteAgent {
        id: String,
    },
    /// Makes a room or thread, or changes its title, members, settings or archive.
    SaveChat(Chat),
    DeleteChat {
        id: String,
    },
    /// Asks a brain which models and settings it has right now.
    Brain {
        id: String,
        options: Options,
    },
    Memories,
    SaveMemory(Memory),
    DeleteMemory {
        id: String,
    },
    SaveRoutine(Routine),
    DeleteRoutine {
        id: String,
    },
    /// A new address for a routine that other programs call. The old one stops working.
    RenewHook {
        id: String,
    },
    RunRoutine {
        id: String,
    },
    Search {
        text: String,
    },
    Devices,
    /// A new code to sign in another device. An older code stops working.
    Pair,
    DropDevice {
        id: String,
    },
    Password {
        old: String,
        new: String,
    },
    /// Changes the rights of the whole Taltho. Only the owner can ask this.
    SetRights {
        mode: RightsMode,
    },
    /// What the computer of this agent is doing, in shielded mode.
    Computer {
        agent: String,
    },
    BoxRestart {
        agent: String,
    },
    /// Empties the computer of this agent: its files and its home are gone.
    BoxClear {
        agent: String,
    },
    Accounts,
    /// Starts the official login command of one service in a fresh home.
    StartAccountLogin {
        service: Service,
        name: String,
    },
    /// Adds a key (API key) as an account.
    AccountKey {
        service: Service,
        name: String,
        key: String,
        #[serde(default)]
        base_url: String,
        #[serde(default)]
        model: String,
        #[serde(default)]
        provider: String,
    },
    RetryAccount {
        id: String,
    },
    AccountCode {
        id: String,
        code: String,
    },
    CancelAccount {
        id: String,
    },
    DeleteAccount {
        id: String,
    },
    CheckAccount {
        id: String,
    },
    /// Gives an account another name. The login and the agents that use it stay as they are.
    RenameAccount {
        id: String,
        name: String,
    },
    SetSudoPassword {
        password: String,
    },
    Files,
    DeleteFile {
        id: String,
    },
    SshServers,
    SaveSshServer(SshServer),
    DeleteSshServer {
        id: String,
    },
    SshHostKey {
        host: String,
        port: u16,
    },
    SshAgentKey {
        agent: String,
    },
    SshTest {
        id: String,
        agent: String,
    },
    Secrets,
    SaveSecret {
        id: String,
        name: String,
        value: Option<String>,
        agents: Vec<String>,
    },
    DeleteSecret {
        id: String,
    },
    /// All saved skills, without their text.
    Skills,
    /// One saved skill with its full text.
    Skill {
        id: String,
    },
    SaveSkill(Skill),
    DeleteSkill {
        id: String,
    },
    /// Searches the bundled skill library. Empty query gives the first page.
    SkillLibrary {
        query: String,
        source: Option<usize>,
    },
    /// Reads one skill of the library, without adding it.
    SkillLibraryPreview {
        index: usize,
    },
    /// Keeps or refuses what an agent proposed.
    KeepProposal {
        id: String,
        accept: bool,
    },
    PushState,
    /// Registers the push subscription of this signed-in device.
    PushSubscribe {
        endpoint: String,
        p256dh: String,
        auth: String,
        lang: String,
    },
    PushUnsubscribe,
    SetPushEnabled {
        on: bool,
    },
    SetNotifyText {
        on: bool,
    },
    TestPush,
    /// Mutes phone notifications for one chat on this device.
    MuteChat {
        chat: String,
        muted: bool,
    },
    /// Which chat this app shows right now. Only sent by this app, not stored.
    Viewing {
        chat: Option<String>,
    },
}

/// From the server to the app.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Said {
    Answer {
        id: u32,
        answer: Answer,
    },
    /// The ask could not be done. The text is for the person.
    Refused {
        id: u32,
        why: Fault,
    },
    Event(Event),
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Answer {
    Done,
    Start(Box<Start>),
    Messages { list: Vec<Message>, more: bool },
    Agent(Agent),
    Chat(Chat),
    Brain(Brain),
    Memories(Vec<Memory>),
    Routine(Routine),
    Found(Vec<Found>),
    Devices(Vec<Device>),
    Pairing(Pairing),
    Computer(Computer),
    Accounts(Vec<Account>),
    Account(Account),
    Files(Vec<FileEntry>),
    SshServers(Vec<SshServer>),
    SshServer(SshServer),
    SshHostKey(SshHostKey),
    SshAgentKey(SshAgentKey),
    SshTest(String),
    Secrets(Vec<Secret>),
    Skills(Vec<SkillInfo>),
    Skill(Skill),
    Library(LibraryResult),
    SkillPreview(SkillPreview),
    PushState(PushState),
    PushResult(PushResult),
}

/// Something changed. Every open app hears it.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Event {
    Agent(Agent),
    AgentGone {
        id: String,
    },
    Chat(Chat),
    ChatGone {
        id: String,
    },
    Message(Message),
    /// Part number `at` of a message is new or changed.
    Part {
        chat: String,
        message: String,
        at: usize,
        part: Part,
    },
    /// More text for part `at`, that has `from` bytes so far. An app with fewer missed something.
    More {
        chat: String,
        message: String,
        at: usize,
        from: usize,
        text: String,
    },
    Working {
        chat: String,
        agent: String,
        on: bool,
    },
    Question(Question),
    QuestionGone {
        id: String,
    },
    Routine(Routine),
    RoutineGone {
        id: String,
    },
    Brain(Brain),
    Rights {
        mode: RightsMode,
    },
    Account(Account),
    AccountGone {
        id: String,
    },
    FileGone {
        id: String,
    },
    SshServer(SshServer),
    SshServerGone {
        id: String,
    },
    Secret(Secret),
    SecretGone {
        id: String,
    },
    Skill(SkillInfo),
    SkillGone {
        id: String,
    },
    SkillProposal(SkillProposal),
    SkillProposalGone {
        id: String,
    },
}

/// Why something failed, as a word, so that the app can say it in the right language.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Fault {
    Gone,
    Empty,
    TooLong,
    /// A name or text with more characters than this.
    Most(usize),
    NoBrain,
    WrongPassword,
    WeakPassword,
    /// A pairing code that is wrong, used or too old.
    BadCode,
    BadTime,
    LastMember,
    TooMany,
    /// A problem outside Taltho, in its own words.
    Other(String),
}

impl Skill {
    /// The same skill without its text, for lists and events.
    pub fn info(&self) -> SkillInfo {
        SkillInfo {
            id: self.id.clone(),
            name: self.name.clone(),
            description: self.description.clone(),
            on: self.on,
            all_agents: self.all_agents,
            agents: self.agents.clone(),
            at: self.at,
            updated: self.updated,
        }
    }
}

impl Message {
    /// Only the written text, without thoughts and tools.
    pub fn text(&self) -> String {
        let texts: Vec<&str> = self
            .parts
            .iter()
            .filter_map(|p| {
                if let Part::Text(t) = p {
                    Some(t.trim())
                } else {
                    None
                }
            })
            .filter(|t| !t.is_empty())
            .collect();
        texts.join("\n\n")
    }
}

impl Agent {
    pub fn handle(&self) -> String {
        handle(&self.name)
    }
}

/// The name after an `@`: lower case, without spaces.
pub fn handle(name: &str) -> String {
    name.chars()
        .filter(|c| c.is_alphanumeric() || *c == '_' || *c == '-')
        .flat_map(char::to_lowercase)
        .collect()
}

/// Which of `agents` a text names with `@`. `@everyone` and `@iedereen` name them all.
pub fn named<'a>(text: &str, agents: &'a [Agent]) -> Vec<&'a Agent> {
    let mut found: Vec<&Agent> = Vec::new();
    let mut before = ' ';
    let mut rest = text;
    while let Some(c) = rest.chars().next() {
        rest = &rest[c.len_utf8()..];
        if c == '@' && !before.is_alphanumeric() {
            let end = rest
                .find(|c: char| !(c.is_alphanumeric() || c == '_' || c == '-'))
                .unwrap_or(rest.len());
            let word = rest[..end].to_lowercase();
            for a in agents {
                let all = matches!(word.as_str(), "everyone" | "iedereen");
                if !word.is_empty()
                    && (all || word == a.handle())
                    && !found.iter().any(|f| f.id == a.id)
                {
                    found.push(a);
                }
            }
        }
        before = c;
    }
    found
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn messages_from_before_the_new_name_are_still_read() {
        for text in ["\"weave\"", "\"kobot\"", "\"taltho\""] {
            let author: Author = serde_json::from_str(text).unwrap();
            assert_eq!(author, Author::Taltho);
            assert_eq!(serde_json::to_string(&author).unwrap(), "\"taltho\"");
        }
    }

    #[test]
    fn names_in_a_text() {
        let agents: Vec<Agent> = ["Genie", "Big Bob", "Zoë"]
            .iter()
            .map(|n| Agent {
                id: n.to_string(),
                name: n.to_string(),
                ..Default::default()
            })
            .collect();
        let who = |t: &str| {
            named(t, &agents)
                .iter()
                .map(|a| a.name.clone())
                .collect::<Vec<_>>()
        };
        assert_eq!(who("hi @genie, and @BigBob!"), ["Genie", "Big Bob"]);
        assert_eq!(who("(@zoë) @genie @genie"), ["Zoë", "Genie"]);
        assert_eq!(who("@iedereen"), ["Genie", "Big Bob", "Zoë"]);
        assert!(who("mail@genie.nl @ @geniee genie").is_empty());
    }

    #[test]
    fn a_message_survives_the_trip() {
        let said = Said::Event(Event::Message(Message {
            author: Author::Agent("a".into()),
            parts: vec![
                Part::Text("x".into()),
                Part::Tool(Tool::default()),
                Part::Notice {
                    level: Level::Error,
                    text: "y".into(),
                },
            ],
            ..Default::default()
        }));
        assert_eq!(
            serde_json::from_str::<Said>(&serde_json::to_string(&said).unwrap()).unwrap(),
            said
        );
    }
}
