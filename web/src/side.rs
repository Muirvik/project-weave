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
                    ChatKind::Direct => t("Nog geen berichten", "No messages yet").into(),
                    _ => of(|a| a.name).join(", "),
                }
            })
        }
    };
    let role = move || {
        chat.with(|c| match c.kind {
            ChatKind::Direct => c.members.first().and_then(|a| w.agent(a)).map(|a| a.role),
            _ => None,
        })
        .unwrap_or_default()
    };
    view! {
        <Go to=Place::Chat(id) class=Signal::derive(move || format!("line{}{}", if thread() { " thin" } else { "" }, if asks.get() { " asks" } else { "" }))>
            {move || (!thread()).then(|| view! { <Faces members=Signal::derive(move || chat.with(|c| c.members.clone())) busy /> })}
            <span class="head">
                <span class="name">{move || chat.with(|c| w.title(c))}</span>
                {move || Some(role()).filter(|r| !r.is_empty()).map(|r| view! { <span class="role" title=r.clone()>{r.clone()}</span> })}
            </span>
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

/// One agent, large.
#[component]
fn Tile(id: String) -> impl IntoView {
    let w = taltho();
    let id = StoredValue::new(id);
    let chat = Memo::new(move |_| w.chat(&id.get_value()).unwrap_or_default());
    let agent = Signal::derive(move || {
        chat.with(|c| c.members.first().and_then(|a| w.agent(a)))
            .unwrap_or_default()
    });
    let busy = Signal::derive(move || {
        w.working
            .with(|l| l.iter().any(|(c, _)| *c == id.get_value()))
    });
    view! {
        <Go to=Signal::derive(move || Place::Chat(id.get_value())) class="tile">
            <Face agent busy />
            <b>{move || agent.with(|a| a.name.clone())}</b>
            {move || Some(chat.with(|c| c.unread)).filter(|n| *n > 0).map(|n| view! { <b class="new" aria-label=t("Ongelezen", "Unread")>{n.min(99)}</b> })}
        </Go>
    }
}

/// How full each AI is: one ring for the account with the most room, as the service reports it.
#[component]
pub fn Rings() -> impl IntoView {
    let w = taltho();
    let rings = Memo::new(move |_| {
        let mut list: Vec<(Service, f64)> = Vec::new();
        w.accounts.with(|l| {
            for a in l
                .iter()
                .filter(|a| a.status == AccountStatus::Connected && !a.paused)
            {
                let most = a
                    .meters
                    .iter()
                    .filter(|m| !m.id.contains('/'))
                    .filter_map(|m| if m.full { Some(100.0) } else { m.used })
                    .fold(None, |most: Option<f64>, u| {
                        Some(most.unwrap_or(0.0).max(u))
                    });
                let used = match (most, a.resting) {
                    (_, Some(_)) => 100.0,
                    (Some(u), None) => u.clamp(0.0, 100.0),
                    (None, None) => continue,
                };
                let service = a.service.canonical();
                match list.iter_mut().find(|r| r.0 == service) {
                    Some(r) => r.1 = r.1.min(used),
                    None => list.push((service, used)),
                }
            }
        });
        list
    });
    view! {
        <Show when=move || !rings.with(Vec::is_empty)>
            <Go to=Place::View("usage") class="rings" label=t("Gebruik per AI", "Usage by AI")>
                <For each=move || rings.get() key=|r| format!("{:?}{}", r.0, r.1) let:r>
                    {
                        let name = crate::words::service(r.0);
                        let used = r.1.round();
                        view! {
                            <span class="ring" class:full={used >= 90.0} role="img" aria-label=format!("{name}: {used}% {}", t("gebruikt", "used"))>
                                <svg viewBox="0 0 36 36" aria-hidden="true">
                                    <circle cx="18" cy="18" r="15.915" />
                                    <circle cx="18" cy="18" r="15.915" stroke-dasharray=format!("{used} 100") />
                                </svg>
                                <b aria-hidden="true">{name.chars().next().unwrap_or('?').to_string()}</b>
                            </span>
                        }
                    }
                </For>
            </Go>
        </Show>
    }
}

/// The icons beside everything. On a phone it is a sheet with names, behind the menu key.
#[component]
pub fn Rail(menu: RwSignal<bool>, shut: RwSignal<bool>) -> impl IntoView {
    let w = taltho();
    let here = move |of: fn(&Place) -> bool| {
        Signal::derive(move || if w.place.with(of) { "here" } else { "" }.to_string())
    };
    let talk = here(|p| matches!(p, Place::Chat(_) | Place::Agent(_) | Place::Room(_)));
    let set = here(|p| matches!(p, Place::Devices | Place::Pair));
    let clock = here(|p| matches!(p, Place::Routine(_) | Place::Routines));
    let label = move || {
        if shut.get() {
            t("Lijst tonen", "Show the list")
        } else {
            t("Lijst verbergen", "Hide the list")
        }
    };
    let fold = move |_| {
        shut.update(|s| *s = !*s);
        words::keep("side.shut", if shut.get_untracked() { "on" } else { "" });
    };
    let item = move |to: Place,
                     icon: &'static str,
                     name: &'static str,
                     class: Signal<String>,
                     value: Signal<String>| {
        view! { <Go to=to class=class label=name><Icon name=icon /><span aria-hidden="true">{name}</span><small>{value}</small></Go> }
    };
    let none = Signal::derive(String::new);
    // What each part has to tell, shown where there is room for it.
    let next = Signal::derive(move || {
        w.routines
            .with(|l| l.iter().filter(|r| r.on).filter_map(|r| r.next).min())
            .map(words::short_ahead)
            .unwrap_or_default()
    });
    let spent = Signal::derive(move || {
        w.about.with(|s| {
            let mut all: Vec<(String, f64)> = Vec::new();
            for c in &s.costs {
                match all.iter_mut().find(|a| a.0 == c.currency) {
                    Some(a) => a.1 += c.month,
                    None => all.push((c.currency.clone(), c.month)),
                }
            }
            all.into_iter()
                .filter(|a| a.1 > 0.0)
                .max_by(|a, b| a.1.total_cmp(&b.1))
                .map(|(currency, amount)| words::money(amount, &currency))
                .unwrap_or_default()
        })
    });
    let people = Signal::derive(move || w.about.with(|s| s.people.to_string()));
    let server = move || {
        let name = w.server_identity.get().0;
        if name.is_empty() || name == "Taltho" {
            crate::brand::name().to_owned()
        } else {
            name
        }
    };
    let mark = move || {
        let logo = w.server_identity.get().1;
        if logo.is_empty() {
            view! { <i class="server-mark"></i> }.into_any()
        } else {
            view! { <img class="server-mark" alt="" src=format!("/files/{logo}/image.png") /> }
                .into_any()
        }
    };
    let mine = if w.member() {
        "/settings/device"
    } else {
        "/settings/profile"
    };
    let owner = move || {
        w.about.with(|s| {
            s.member
                .as_ref()
                .map_or(s.owner.clone(), |m| m.name.clone())
        })
    };
    let nav = NodeRef::<leptos::html::Nav>::new();
    Effect::new(move |before: Option<bool>| {
        let open = menu.get();
        if open != before.unwrap_or(false) {
            // The focus goes along: into the menu, and back to its key.
            let to = if open {
                nav.get_untracked()
                    .and_then(|n| n.query_selector("a").ok().flatten())
            } else {
                document().query_selector(".menu-key").ok().flatten()
            };
            if let Some(to) =
                to.and_then(|e| wasm_bindgen::JsCast::dyn_into::<web_sys::HtmlElement>(e).ok())
            {
                let _ = to.focus();
            }
        }
        open
    });
    let keys = window_event_listener(leptos::ev::keydown, move |e| {
        if e.key() == "Escape" {
            menu.set(false);
        }
    });
    on_cleanup(move || keys.remove());
    Effect::new(move || {
        w.place.track();
        menu.set(false);
    });
    view! {
        <Show when=move || menu.get()><div class="veil rail-veil" on:click=move |_| menu.set(false)></div></Show>
        <nav class="rail" id="rail" node_ref=nav class:open=menu aria-label=t("Onderdelen", "Sections")>
            <header class="drawer-head">
                {mark}
                <b>{server}</b>
                <small><i class="state" class:off=move || !w.online.get()></i>{move || if w.online.get() { t("Verbonden", "Connected") } else { t("Geen verbinding", "No connection") }}
                    {move || (!w.member()).then(|| format!(" · {}", if w.about.with(|s| s.people == 1) { t("1 lid", "1 member").to_string() } else { format!("{} {}", people.get(), t("leden", "members")) }))}</small>
                <Go to=if w.member() { Place::Devices } else { Place::Settings } class="round" label=t("Instellingen", "Settings")><Icon name="settings" /></Go>
            </header>
            <button type="button" class="tool" on:click=fold title=label aria-label=label aria-pressed=move || shut.get().to_string()><Icon name="side" /></button>
            {item(Place::Home, "chats", t("Gesprekken", "Chats"), talk, none)}
            {if w.member() {
                view! {
                    <span class="gap"></span>
                    {item(Place::Devices, "settings", t("Apparaat en uitloggen", "Device and sign out"), set, none)}
                }.into_any()
            } else {
                view! {
                    {item(Place::View("threads"), "room", "Threads", none, none)}
                    {item(Place::View("email"), "mail", "Email", none, none)}
                    {item(Place::View("planning"), "plan", t("Planning", "Schedule"), clock, next)}
                    {item(Place::View("workflows"), "flow", "Workflows", none, none)}
                    {item(Place::View("dashboard"), "board", "Dashboard", none, none)}
                    {item(Place::View("marketplace"), "shop", t("Marktplaats", "Marketplace"), none, none)}
                    {item(Place::View("usage"), "chart", t("Gebruik", "Usage"), none, spent)}
                    {item(Place::Files, "library", t("Bibliotheek", "Library"), none, none)}
                    {item(Place::View("computers"), "screen", "Computers", none, none)}
                    {item(Place::Members, "people", t("Leden", "Members"), none, people)}
                    <hr />
                    {item(Place::Memory, "memory", t("Geheugen", "Memory"), none, none)}
                    {item(Place::Skills, "skills", "Skills", none, none)}
                    {item(Place::Accounts, "key", t("AI-accounts", "AI accounts"), none, none)}
                    {item(Place::Vault, "safe", t("Kluis", "Vault"), none, none)}
                    {item(Place::Ssh, "ssh", "SSH", none, none)}
                    <span class="gap"></span>
                    {item(Place::Settings, "settings", t("Instellingen", "Settings"), set, none)}
                }.into_any()
            }}
            <footer class="drawer-foot">
                <Rings />
                <a class="me" href=mine on:click=move |e| { if !(e.ctrl_key() || e.meta_key() || e.shift_key()) { e.prevent_default(); w.go_path(mine); } }>
                    <i aria-hidden="true">{move || owner().chars().next().unwrap_or('?').to_uppercase().to_string()}</i>
                    <b>{owner}</b><small>{move || if w.member() { t("Lid", "Member") } else { t("Eigenaar", "Owner") }}</small>
                </a>
            </footer>
            {mark}
        </nav>
    }
}

#[component]
pub fn Side(menu: RwSignal<bool>) -> impl IntoView {
    let w = taltho();
    // Everything, or only what waits for you.
    let unread = RwSignal::new(false);
    let adding = RwSignal::new(false);
    let menu_key = move || {
        view! {
            <button type="button" class="menu-key" aria-controls="rail" aria-expanded=move || menu.get().to_string() aria-label=t("Menu", "Menu") on:click=move |_| menu.update(|m| *m = !*m)><Icon name="menu" /></button>
        }
    };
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
                    .filter(|c| {
                        !unread.get()
                            || c.unread > 0
                            || w.questions.with(|q| q.iter().any(|q| q.chat == c.id))
                    })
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
    let tiles = Memo::new(move |_| !unread.get() && direct.with(|l| l.len() > 4));
    let part = move |title: &'static str, ids: Memo<Vec<String>>| {
        view! {
            <section>
                <h2>{title}</h2>
                <For each=move || ids.get() key=|id| id.clone() let:id><Line id /></For>
            </section>
        }
    };
    if w.member() {
        return view! {
            <aside class="side">
                <header class="top">{menu_key()}<Go to=Place::Home class="brand"><span>{crate::brand::name()}</span></Go></header>
                <nav class="lists" aria-label=t("Gesprekken", "Conversations")>
                    {part("Agents", direct)}
                    <Show when=move || direct.with(Vec::is_empty)>
                        <p class="hint">{t("De eigenaar moet je eerst een agent toewijzen.", "The owner needs to grant you access to an agent.")}</p>
                    </Show>
                    <button type="button" class="quiet" on:click=move |_| { let _ = window().location().reload(); }>{t("Toegang vernieuwen", "Refresh access")}</button>
                </nav>
            </aside>
        }.into_any();
    }
    view! {
        <aside class="side">
            <header class="top">
                {menu_key()}
                <Go to=Place::Home class="brand">
                    {move || {
                        let name = w.server_identity.get().0;
                        let name = if name.is_empty() || name == "Taltho" {
                            crate::brand::name().to_owned()
                        } else {
                            name
                        };
                        view! { <span title=name.clone()>{name.clone()}</span> }
                    }}
                </Go>
                <Rings />
            </header>
            <div class="seek">
                <Go to=Place::Search class="find"><Icon name="search" />{t("Zoeken", "Search")}</Go>
                <div class="add">
                    <button type="button" aria-expanded=move || adding.get().to_string() aria-label=t("Nieuw", "New") title=t("Nieuw", "New") on:click=move |_| adding.update(|a| *a = !*a)><Icon name="plus" /></button>
                    <Show when=move || adding.get()>
                        <div class="veil" on:click=move |_| adding.set(false)></div>
                        <div class="pop" on:click=move |_| adding.set(false)>
                            <Go to=Place::Agent(String::new())><Icon name="face" />{t("Nieuwe agent", "New agent")}</Go>
                            <Show when=move || !w.agents.with(Vec::is_empty)><Go to=Place::Room(String::new())><Icon name="room" />{t("Nieuw kanaal", "New channel")}</Go></Show>
                        </div>
                    </Show>
                </div>
            </div>
            <div class="tabs" role="group" aria-label=t("Lijst filteren", "Filter the list")>
                <button type="button" aria-pressed=move || (!unread.get()).to_string() on:click=move |_| unread.set(false)>{t("Alles", "All")}</button>
                <button type="button" aria-pressed=move || unread.get().to_string() on:click=move |_| unread.set(true)>{t("Ongelezen", "Unread")}</button>
            </div>
            <nav class="lists" aria-label=t("Gesprekken", "Conversations")>
                // A phone shows this list instead of the home page.
                <Show when=move || w.agents.with(Vec::is_empty)><div class="first"><FirstSteps /></div></Show>
                <Show when=move || unread.get() && [direct, rooms, threads].iter().all(|l| l.with(Vec::is_empty))><p class="hint">{t("Je bent helemaal bij.", "You are all caught up.")}</p></Show>
                // The newest few are large on a phone, where this list is the first screen.
                <Show when=move || tiles.get()>
                    <div class="tiles">
                        <For each=move || { direct.get().into_iter().take(3).collect::<Vec<_>>() } key=|id| id.clone() let:id><Tile id /></For>
                    </div>
                </Show>
                <Show when=move || !direct.with(Vec::is_empty)><div class="agents" class:tiled=tiles>{part("Agents", direct)}</div></Show>
                <Show when=move || !rooms.with(Vec::is_empty)>
                    {part(t("Kanalen", "Channels"), rooms)}
                </Show>
                <Show when=move || !unread.get() && w.agents.with(|l| l.iter().any(|a| a.parent.is_some()))>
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
                                        <span class="head"><span class="name">{move || agent.with(|a| a.name.clone())}</span></span>
                                        <span class="last">{subtitle}</span>
                                    </Go>
                                }
                            }
                        </For>
                    </section>
                </Show>
                <Show when=move || !threads.with(Vec::is_empty)>{part("Threads", threads)}</Show>
                <Show when=move || !old.with(Vec::is_empty)>
                    <details class="old">
                        <summary>{t("Archief", "Archive")}</summary>
                        <For each=move || old.get() key=|id| id.clone() let:id><Line id /></For>
                    </details>
                </Show>
            </nav>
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
            <div class="corner"><Rings /></div>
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
