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
    let order_revision = RwSignal::new(0_u32);
    let order = window_event_listener(
        leptos::ev::Custom::<web_sys::Event>::new("taltho-order"),
        move |_| order_revision.update(|v| *v += 1),
    );
    on_cleanup(move || order.remove());
    let list = move |kind: ChatKind, archived: bool| {
        Memo::new(move |_| {
            order_revision.track();
            let mut l: Vec<(Time, String)> = w.chats.with(|l| {
                l.iter()
                    .filter(|c| c.kind == kind && c.archived == archived)
                    .map(|c| (c.at, c.id.clone()))
                    .collect()
            });
            l.sort_by(|a, b| b.cmp(a));
            match words::kept("chat.sort").as_deref() {
                Some("unread") => w.chats.with(|chats| {
                    let unread = chats
                        .iter()
                        .filter(|c| c.unread > 0)
                        .map(|c| &c.id)
                        .collect::<std::collections::HashSet<_>>();
                    l.sort_by_key(|(_, id)| !unread.contains(id));
                }),
                Some("manual") => {
                    let order: Vec<String> = words::kept("chat.order")
                        .and_then(|s| serde_json::from_str(&s).ok())
                        .unwrap_or_default();
                    l.sort_by_key(|(_, id)| {
                        order.iter().position(|v| v == id).unwrap_or(usize::MAX)
                    });
                }
                _ => {}
            }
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
    if w.member() {
        return view! {
            <aside class="side">
                <header class="top"><Go to=Place::Home class="brand">{crate::brand::name()}</Go></header>
                <nav class="lists" aria-label=t("Gesprekken", "Conversations")>
                    {part("Agents", direct, None)}
                    <Show when=move || direct.with(Vec::is_empty)>
                        <p class="hint">{t("De eigenaar moet je eerst een agent toewijzen.", "The owner needs to grant you access to an agent.")}</p>
                    </Show>
                    <button type="button" class="quiet" on:click=move |_| { let _ = window().location().reload(); }>{t("Toegang vernieuwen", "Refresh access")}</button>
                </nav>
                <footer><Go to=Place::Devices class="foot"><Icon name="settings" />{t("Apparaat en uitloggen","Device and sign out")}</Go></footer>
            </aside>
        }.into_any();
    }
    view! {
        <aside class="side">
            <header class="top">
                <Go to=Place::Home class="brand">
                    {move || {
                        let (name, logo) = w.server_identity.get();
                        let name = if name.is_empty() || name == "Taltho" {
                            crate::brand::name().to_owned()
                        } else {
                            name
                        };
                        view! {
                            {(!logo.is_empty()).then(|| view! { <img alt="" src=format!("/files/{logo}/image.png") /> })}
                            <span title=name.clone()>{name.clone()}</span>
                        }
                    }}
                </Go>
                <Go to=Place::Search class="tool" label=t("Zoeken", "Search")><Icon name="search" /></Go>
            </header>
            <nav class="lists" aria-label=t("Gesprekken", "Conversations")>
                // A phone shows this list instead of the home page.
                <Show when=move || w.agents.with(Vec::is_empty)><div class="first"><FirstSteps /></div></Show>
                {part("Agents", direct, Some((Place::Agent(String::new()), t("Nieuwe agent", "New agent"))))}
                <Show when=move || !w.agents.with(Vec::is_empty)>
                    {part(t("Kanalen", "Channels"), rooms, Some((Place::Room(String::new()), t("Nieuw kanaal", "New channel"))))}
                </Show>
                <Show when=move || w.agents.with(|l| l.iter().any(|a| a.parent.is_some()))>
                    <section>
                        <h2>{t("Sub-agents", "Sub-agents")}</h2>
                        <For
                            each=move || {
                                w.agents.with(|l| {
                                    l.iter()
                                        .filter(|a| a.parent.is_some())
                                        .map(|a| a.id.clone())
                                        .collect::<Vec<_>>()
                                })
                            }
                            key=|id| id.clone()
                            let:id
                        >
                            {
                                let id_for_place = id.clone();
                                let id_for_agent = StoredValue::new(id);
                                let agent = Signal::derive(move || w.agent(&id_for_agent.get_value()).unwrap_or_default());
                                let busy = Signal::derive(move || {
                                    w.working.with(|l| l.iter().any(|(_, a)| *a == id_for_agent.get_value()))
                                });
                                let subtitle = move || {
                                    let a = agent.get();
                                    let parent = a
                                        .parent
                                        .as_deref()
                                        .and_then(|pid| w.agent(pid))
                                        .map(|p| p.name)
                                        .unwrap_or_default();
                                    let model = a
                                        .options
                                        .get("model")
                                        .and_then(|v| v.as_str())
                                        .map(str::to_string)
                                        .filter(|m| !m.is_empty())
                                        .unwrap_or_else(|| {
                                            w.brains
                                                .with(|bs| {
                                                    bs.iter()
                                                        .find(|b| b.id == a.brain)
                                                        .map(|b| b.name.clone())
                                                })
                                                .unwrap_or_else(|| a.brain.clone())
                                        });
                                    if parent.is_empty() {
                                        model
                                    } else if model.is_empty() {
                                        parent
                                    } else {
                                        format!("{parent} ({model})")
                                    }
                                };
                                view! {
                                    <Go to=Place::Agent(id_for_place) class="line">
                                        <Face agent busy />
                                        <span class="name">{move || agent.with(|a| a.name.clone())}</span>
                                        <span class="last">{subtitle}</span>
                                    </Go>
                                }
                            }
                        </For>
                    </section>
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
    }.into_any()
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
                fallback=move || if w.member() { view! { <p>{t("Nog geen toegang tot agents.", "No agents assigned yet.")}</p> }.into_any() } else { view! { <FirstSteps /> }.into_any() }
            >
                <h1>{t("Met wie wil je praten?", "Who do you want to talk to?")}</h1>
                <div class="crowd">
                    <For each=move || w.agents.with(|l| l.iter().filter(|a| a.parent.is_none()).cloned().collect::<Vec<_>>()) key=|a| a.id.clone() let:a>
                        {
                            let id = StoredValue::new(a.id.clone());
                            let agent = Signal::derive(move || w.agent(&id.get_value()).unwrap_or_default());
                            let busy = Signal::derive(move || w.working.with(|l| l.iter().any(|(_, a)| *a == id.get_value())));
                            let subs_count = move || {
                                w.agents.with(|l| {
                                    l.iter()
                                        .filter(|s| s.parent.as_deref() == Some(id.get_value().as_str()))
                                        .count()
                                })
                            };
                            view! {
                                <Go to=Signal::derive(move || chat_of(&id.get_value())) class="person">
                                    <Face agent busy />
                                    <b title=move || agent.with(|a| a.name.clone())>{move || agent.with(|a| a.name.clone())}</b>
                                    <small title=move || agent.with(|a| a.role.clone())>{move || agent.with(|a| a.role.clone())}</small>
                                    {move || {
                                        let n = subs_count();
                                        (n > 0).then(|| view! {
                                            <span class="pill">{if n == 1 {
                                                format!("1 {}", t("sub-agent", "sub-agent"))
                                            } else {
                                                format!("{n} {}", t("sub-agents", "sub-agents"))
                                            }}</span>
                                        })
                                    }}
                                </Go>
                            }
                        }
                    </For>
                </div>
            </Show>
        </section>
    }
}
