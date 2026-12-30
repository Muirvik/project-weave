//! The list of agents, channels and threads.

use leptos::prelude::*;
use taltho_shared::*;

use crate::face::{Face, Faces};
use crate::pair::FirstSteps;
use crate::parts::{Go, Icon};
use crate::state::{Place, taltho};
use crate::words::{self, t};

#[component]
fn Line(id: String) -> impl IntoView {
    let w = taltho();
    let chat = {
        let id = id.clone();
        Memo::new(move |_| w.chat(&id).unwrap_or_default())
    };
    let busy = {
        let id = id.clone();
        Memo::new(move |_| w.working.with(|l| l.iter().any(|(c, _)| *c == id)))
    };
    let asks = {
        let id = id.clone();
        Memo::new(move |_| w.questions.with(|l| l.iter().any(|q| q.chat == id)))
    };
    let thread = move || chat.with(|c| c.kind == ChatKind::Thread);
    let below = move || {
        if asks.get() {
            t("Wacht op jou", "Waits for you").to_string()
        } else if busy.get() {
            t("Is bezig", "Is working").to_string()
        } else {
            chat.with(|c| {
                let of = |f: fn(Agent) -> String| {
                    c.members
                        .iter()
                        .filter_map(|a| w.agent(a))
                        .map(f)
                        .collect::<Vec<_>>()
                };
                match c.kind {
                    _ if !c.last.is_empty() => c.last.clone(),
                    ChatKind::Direct => of(|a| a.role).concat(),
                    _ => of(|a| a.name).join(", "),
                }
            })
        }
    };
    view! {
        <Go to=Place::Chat(id) class=Signal::derive(move || format!("line{}{}", if thread() { " thin" } else { "" }, if asks.get() { " asks" } else { "" }))>
            {move || (!thread()).then(|| view! { <Faces members=Signal::derive(move || chat.with(|c| c.members.clone())) busy /> })}
            <span class="name">{move || chat.with(|c| w.title(c))}</span>
            <time>{move || chat.with(|c| if c.at > 0 { words::short(c.at) } else { String::new() })}</time>
            {move || (!thread()).then(|| view! { <span class="last">{below}</span> })}
            {move || {
                let n = chat.with(|c| c.unread);
                if n > 0 {
                    view! { <b class="new" aria-label=t("Ongelezen", "Unread")>{n.min(99)}</b> }.into_any()
                } else if thread() && busy.get() {
                    view! { <i class="dot" title=t("Is bezig", "Is working")></i> }.into_any()
                } else {
                    ().into_any()
                }
            }}
        </Go>
    }
}

#[component]
pub fn Side() -> impl IntoView {
    let w = taltho();
    let list = move |kind: ChatKind, archived: bool| {
        Memo::new(move |_| {
            let mut l: Vec<(Time, String)> = w.chats.with(|l| {
                l.iter()
                    .filter(|c| c.kind == kind && c.archived == archived)
                    .map(|c| (c.at, c.id.clone()))
                    .collect()
            });
            l.sort_by(|a, b| b.cmp(a));
            l.into_iter().map(|(_, id)| id).collect::<Vec<_>>()
        })
    };
    let (direct, rooms, threads, old) = (
        list(ChatKind::Direct, false),
        list(ChatKind::Room, false),
        list(ChatKind::Thread, false),
        list(ChatKind::Thread, true),
    );
    let part = move |title: &'static str,
                     ids: Memo<Vec<String>>,
                     new: Option<(Place, &'static str)>| {
        view! {
            <section>
                <h2>
                    {title}
                    {new.map(|(to, label)| view! { <Go to=to class="tool" label=label><Icon name="plus" /></Go> })}
                </h2>
                <For each=move || ids.get() key=|id| id.clone() let:id><Line id /></For>
            </section>
        }
    };
    view! {
        <aside class="side">
            <header class="top">
                <Go to=Place::Home class="brand">{crate::brand::name()}</Go>
                <Go to=Place::Search class="tool" label=t("Zoeken (Ctrl+K)", "Search (Ctrl+K)")><Icon name="search" /></Go>
            </header>
            <nav class="lists" aria-label=t("Gesprekken", "Conversations")>
                // A phone shows this list instead of the home page.
                <Show when=move || w.agents.with(Vec::is_empty)><div class="first"><FirstSteps /></div></Show>
                {part("Agents", direct, Some((Place::Agent(String::new()), t("Nieuwe agent", "New agent"))))}
                <Show when=move || !w.agents.with(Vec::is_empty)>
                    {part(t("Kanalen", "Channels"), rooms, Some((Place::Room(String::new()), t("Nieuw kanaal", "New channel"))))}
                </Show>
                <Show when=move || !threads.with(Vec::is_empty)>{part("Threads", threads, None)}</Show>
                <Show when=move || !old.with(Vec::is_empty)>
                    <details class="old">
                        <summary>{t("Archief", "Archive")}</summary>
                        <For each=move || old.get() key=|id| id.clone() let:id><Line id /></For>
                    </details>
                </Show>
            </nav>
            <footer>
                <Go to=Place::Routines class="foot"><Icon name="clock" />"Routines"</Go>
                <Go to=Place::Memory class="foot"><Icon name="memory" />{t("Geheugen", "Memory")}</Go>
                <Go to=Place::Skills class="foot"><Icon name="skills" />{t("Skills", "Skills")}</Go>
                <Go to=Place::Accounts class="foot"><Icon name="key" />{t("AI-accounts", "AI accounts")}</Go>
                <Go to=Place::Vault class="foot"><Icon name="safe" />{t("Kluis", "Vault")}</Go>
                <Go to=Place::Files class="foot"><Icon name="file" />{t("Bestanden", "Files")}</Go>
                <Go to=Place::Ssh class="foot"><Icon name="ssh" />{t("SSH", "SSH")}</Go>
                <Go to=Place::Settings class="foot"><Icon name="settings" />{t("Instellingen", "Settings")}</Go>
            </footer>
        </aside>
    }
}

/// What a wide screen shows when no chat is open.
#[component]
pub fn Home() -> impl IntoView {
    let w = taltho();
    let chat_of = move |id: &str| {
        w.chats
            .with(|l| {
                l.iter()
                    .find(|c| {
                        c.kind == ChatKind::Direct && c.members.first().is_some_and(|m| m == id)
                    })
                    .map(|c| Place::Chat(c.id.clone()))
            })
            .unwrap_or(Place::Home)
    };
    view! {
        <section class="home">
            <Show
                when=move || !w.agents.with(Vec::is_empty)
                fallback=|| view! { <FirstSteps /> }
            >
                <h1>{t("Met wie wil je praten?", "Who do you want to talk to?")}</h1>
                <div class="crowd">
                    <For each=move || w.agents.get() key=|a| a.id.clone() let:a>
                        {
                            let id = StoredValue::new(a.id.clone());
                            let agent = Signal::derive(move || w.agent(&id.get_value()).unwrap_or_default());
                            let busy = Signal::derive(move || w.working.with(|l| l.iter().any(|(_, a)| *a == id.get_value())));
                            view! {
                                <Go to=Signal::derive(move || chat_of(&id.get_value())) class="person">
                                    <Face agent busy />
                                    <b>{move || agent.with(|a| a.name.clone())}</b>
                                    <small>{move || agent.with(|a| a.role.clone())}</small>
                                </Go>
                            }
                        }
                    </For>
                </div>
            </Show>
        </section>
    }
}
