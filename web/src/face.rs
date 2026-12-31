//! The faces of the agents. Everyone gets their own from the id, and keeps it.

use leptos::prelude::*;
use taltho_shared::{Accessory, Agent};

use crate::state::taltho;

/// Colours that stay readable on black and on white.
pub const COLORS: [(&str, &str, &str); 10] = [
    ("#e5675c", "Rood", "Red"),
    ("#e08a3c", "Oranje", "Orange"),
    ("#c9a227", "Geel", "Yellow"),
    ("#6fae4f", "Groen", "Green"),
    ("#38a889", "Zeegroen", "Teal"),
    ("#3d9fd1", "Blauw", "Blue"),
    ("#6c86ea", "Korenblauw", "Cornflower"),
    ("#9a75e6", "Paars", "Purple"),
    ("#cf6bc4", "Roze", "Pink"),
    ("#8b8f98", "Grijs", "Grey"),
];

const BODIES: [&str; 6] = [
    "M20 3C31 3 37 10 37 20S31 37 20 37 3 31 3 20 9 3 20 3Z",
    "M12 4H28C33 4 36 7 36 12V28C36 33 33 36 28 36H12C7 36 4 33 4 28V12C4 7 7 4 12 4Z",
    "M20 3C28 3 32 9 34 16S37 37 20 37 4 24 6 16 12 3 20 3Z",
    "M11 5C16 2 24 2 29 5S38 15 37 22 30 37 20 37 4 30 3 22 6 8 11 5Z",
    "M20 2L34 10C36 11 37 13 37 15V26C37 28 36 30 34 31L22 38C21 38 19 38 18 38L6 31C4 30 3 28 3 26V15C3 13 4 11 6 10Z",
    "M8 9C8 5 13 5 15 8 18 7 22 7 25 8 27 5 32 5 32 9 36 13 37 17 37 22 37 32 30 37 20 37S3 32 3 22C3 17 4 13 8 9Z",
];

const MOUTHS: [&str; 4] = [
    "M16 26Q20 29.5 24 26",
    "M17 26.5H23",
    "M17 26Q20 28 23.5 25.5",
    "M18 26C18 27.1 18.9 28 20 28S22 27.1 22 26Z",
];

fn dice(id: &str) -> impl FnMut(u32) -> u32 {
    let mut n = id.bytes().fold(0x811c_9dc5_u32, |h, b| {
        (h ^ b as u32).wrapping_mul(0x0100_0193)
    });
    move |most| {
        n = n.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
        (n >> 16) % most
    }
}

pub fn color(a: &Agent) -> String {
    if a.color.is_empty() {
        COLORS[dice(&a.id)(COLORS.len() as u32 - 1) as usize]
            .0
            .into()
    } else {
        a.color.clone()
    }
}

/// Dark or white text, whichever reads best on this colour.
pub fn ink_on(color: &str) -> &'static str {
    let part = |i: usize| {
        let v = color
            .get(i..i + 2)
            .and_then(|h| u8::from_str_radix(h, 16).ok())
            .unwrap_or(128) as f32
            / 255.0;
        if v <= 0.040_45 {
            v / 12.92
        } else {
            ((v + 0.055) / 1.055).powf(2.4)
        }
    };
    let light = 0.2126 * part(1) + 0.7152 * part(3) + 0.0722 * part(5);
    // Equal contrast against #141414 and white lies here.
    if light > 0.19 { "#141414" } else { "#ffffff" }
}

/// One piece of an accessory: path, colour, line width (0 fills it) and opacity.
/// ios/Taltho/AgentFace.swift has the same drawings; a test compares them.
pub type Layer = (&'static str, &'static str, f32, f32);

pub const ACCESSORIES: [(Accessory, &str, &str); 11] = [
    (Accessory::None, "Geen", "None"),
    (Accessory::Glasses, "Bril", "Glasses"),
    (Accessory::Shades, "Zonnebril", "Sunglasses"),
    (Accessory::Headphones, "Koptelefoon", "Headphones"),
    (Accessory::Cap, "Pet", "Cap"),
    (Accessory::Beanie, "Muts", "Beanie"),
    (Accessory::TopHat, "Hoge hoed", "Top hat"),
    (Accessory::Crown, "Kroon", "Crown"),
    (Accessory::Wizard, "Tovenaarshoed", "Wizard hat"),
    (Accessory::BowTie, "Vlinderdas", "Bow tie"),
    (Accessory::Flower, "Bloem", "Flower"),
];

pub fn drawing(a: Accessory) -> &'static [Layer] {
    match a {
        Accessory::None => &[],
        Accessory::Glasses => &[
            (
                "M9 18.5C9 15.74 11.24 13.5 14 13.5S19 15.74 19 18.5 16.76 23.5 14 23.5 9 21.26 9 18.5ZM21 18.5C21 15.74 23.24 13.5 26 13.5S31 15.74 31 18.5 28.76 23.5 26 23.5 21 21.26 21 18.5Z",
                "#ffffff",
                0.0,
                0.24,
            ),
            (
                "M9 18.5C9 15.74 11.24 13.5 14 13.5S19 15.74 19 18.5 16.76 23.5 14 23.5 9 21.26 9 18.5ZM21 18.5C21 15.74 23.24 13.5 26 13.5S31 15.74 31 18.5 28.76 23.5 26 23.5 21 21.26 21 18.5ZM19 18Q20 17 21 18M9 17.5L4.5 16.5M31 17.5L35.5 16.5",
                "#16131a",
                1.6,
                1.0,
            ),
        ],
        Accessory::Shades => &[
            (
                "M7.5 14H19.2V18C19.2 21.5 17 23.5 13.8 23.5S7.5 21.3 7.5 17.5ZM20.8 14H32.5V17.5C32.5 21.3 29.4 23.5 26.2 23.5S20.8 21.5 20.8 18Z",
                "#16131a",
                0.0,
                1.0,
            ),
            ("M4.8 14.4H35.2", "#16131a", 2.0, 1.0),
            ("M10.5 17H14M23.8 17H27.3", "#ffffff", 1.4, 0.55),
        ],
        Accessory::Headphones => &[
            (
                "M4.5 18C4.5 7.5 11 .8 20 .8S35.5 7.5 35.5 18",
                "#5b6475",
                2.8,
                1.0,
            ),
            (
                "M.6 17.5C.6 15.5 2 14.5 3.8 14.5S7 15.5 7 17.5V23.5C7 25.5 5.6 26.5 3.8 26.5S.6 25.5 .6 23.5ZM33 17.5C33 15.5 34.4 14.5 36.2 14.5S39.4 15.5 39.4 17.5V23.5C39.4 25.5 38 26.5 36.2 26.5S33 25.5 33 23.5Z",
                "#aab4c5",
                0.0,
                1.0,
            ),
        ],
        Accessory::Cap => &[
            ("M18.6 -2H21.4V0H18.6Z", "#324b80", 0.0, 1.0),
            (
                "M6.8 11C6.8 3.5 12.3 -1 20 -1S33.2 3.5 33.2 11Z",
                "#4a68a8",
                0.0,
                1.0,
            ),
            (
                "M6.6 10H38C39.2 10 39.6 11.4 38.6 12.1 36.5 13.6 33 13.8 30 13.6L7 12.9C5 12.8 5 10 6.6 10Z",
                "#324b80",
                0.0,
                1.0,
            ),
        ],
        Accessory::Beanie => &[
            (
                "M16.8 -3C16.8 -4.77 18.23 -6.2 20 -6.2S23.2 -4.77 23.2 -3 21.77 0.2 20 0.2 16.8 -1.23 16.8 -3Z",
                "#e9dcc6",
                0.0,
                1.0,
            ),
            (
                "M6 11C6 3 11.6 -1.5 20 -1.5S34 3 34 11Z",
                "#4f7f6f",
                0.0,
                1.0,
            ),
            (
                "M6 8.6H34C35.4 8.6 36.2 9.6 36.2 11V11.8C36.2 13.2 35.4 14 34 14H6C4.6 14 3.8 13.2 3.8 11.8V11C3.8 9.6 4.6 8.6 6 8.6Z",
                "#e9dcc6",
                0.0,
                1.0,
            ),
        ],
        Accessory::TopHat => &[
            ("M12 9L11 -5.5H29L28 9Z", "#5a5169", 0.0, 1.0),
            ("M11.7 4H28.3L28 8.4H12Z", "#d9773a", 0.0, 1.0),
            (
                "M6 7.8H34C35.2 7.8 35.8 8.5 35.8 9.4S35.2 11 34 11H6C4.8 11 4.2 10.3 4.2 9.4S4.8 7.8 6 7.8Z",
                "#5a5169",
                0.0,
                1.0,
            ),
        ],
        Accessory::Crown => &[
            (
                "M8.6 10L6.8 -1.8 14 3.6 20 -4.8 26 3.6 33.2 -1.8 31.4 10Z",
                "#f2c14e",
                0.0,
                1.0,
            ),
            ("M8.1 6.8H31.9L31.4 10.4H8.6Z", "#c98a1b", 0.0, 1.0),
            ("M20 -.6L22 2.2 20 5 18 2.2Z", "#d6453d", 0.0, 1.0),
        ],
        Accessory::Wizard => &[
            (
                "M9 9C14 3.4 17.5 -2.6 23 -9 24 -3.6 27 3.4 31 9Z",
                "#6a55bd",
                0.0,
                1.0,
            ),
            (
                "M3 9.2C3 7.4 10.6 6.4 20 6.4S37 7.4 37 9.2 29.4 12.2 20 12.2 3 11 3 9.2Z",
                "#47368a",
                0.0,
                1.0,
            ),
            (
                "M21 -2.4L22 -.1 24.4 .1 22.6 1.7 23.1 4.1 21 2.8 18.9 4.1 19.4 1.7 17.6 .1 20 -.1Z",
                "#f2c14e",
                0.0,
                1.0,
            ),
        ],
        Accessory::BowTie => &[
            (
                "M20 34L12.6 29.6C11.6 29 10.6 29.6 10.6 30.7V37.3C10.6 38.4 11.6 39 12.6 38.4L20 34 27.4 38.4C28.4 39 29.4 38.4 29.4 37.3V30.7C29.4 29.6 28.4 29 27.4 29.6Z",
                "#f3e3c3",
                0.0,
                1.0,
            ),
            (
                "M17.7 34C17.7 32.73 18.73 31.7 20 31.7S22.3 32.73 22.3 34 21.27 36.3 20 36.3 17.7 35.27 17.7 34Z",
                "#c98a1b",
                0.0,
                1.0,
            ),
        ],
        Accessory::Flower => &[
            (
                "M28.1 4.6C28.1 3 29.4 1.7 31 1.7S33.9 3 33.9 4.6 32.6 7.5 31 7.5 28.1 6.2 28.1 4.6ZM31.3 6.9C31.3 5.3 32.6 4 34.2 4S37.1 5.3 37.1 6.9 35.8 9.8 34.2 9.8 31.3 8.5 31.3 6.9ZM30.1 10.8C30.1 9.2 31.4 7.9 33 7.9S35.9 9.2 35.9 10.8 34.6 13.7 33 13.7 30.1 12.4 30.1 10.8ZM26.1 10.8C26.1 9.2 27.4 7.9 29 7.9S31.9 9.2 31.9 10.8 30.6 13.7 29 13.7 26.1 12.4 26.1 10.8ZM24.9 6.9C24.9 5.3 26.2 4 27.8 4S30.7 5.3 30.7 6.9 29.4 9.8 27.8 9.8 24.9 8.5 24.9 6.9Z",
                "#f7a8c4",
                0.0,
                1.0,
            ),
            (
                "M28.6 8.2C28.6 6.87 29.67 5.8 31 5.8S33.4 6.87 33.4 8.2 32.33 10.6 31 10.6 28.6 9.53 28.6 8.2Z",
                "#f2c14e",
                0.0,
                1.0,
            ),
        ],
    }
}

/// `busy` makes it livelier: the agent is at work. When it is done, it cheers.
#[component]
pub fn Face(
    #[prop(into)] agent: Signal<Agent>,
    #[prop(into, optional)] busy: Signal<bool>,
) -> impl IntoView {
    let id = agent.with_untracked(|a| a.id.clone());
    let mut dice = dice(&id);
    dice(9);
    let body = BODIES[dice(BODIES.len() as u32) as usize];
    let (gap, tall) = (5.0 + dice(3) as f32 * 0.8, 2.6 + dice(3) as f32 * 0.7);
    let mouth = MOUTHS[dice(4) as usize];
    // Everyone blinks, looks and moves at their own irregular rhythm, never in unison.
    let blink_ms = 7600 + dice(7300);
    let blink_late = dice(blink_ms);
    let look_ms = 13100 + dice(6700);
    let look_late = dice(look_ms);
    let quirk = match dice(3) {
        0 => "face quirk-double",
        1 => "face quirk-wink",
        _ => "face quirk-curious",
    };
    let tilt = dice(7) as i32 - 3;
    let pace_ms = 17_300 + dice(9100);
    let pace_late = dice(pace_ms);
    let style = format!(
        "--blink:{blink_ms}ms;--late:-{blink_late}ms;--look:{look_ms}ms;--look-late:-{look_late}ms;--tilt:{tilt}deg;--pace:{pace_ms}ms;--pace-late:-{pace_late}ms"
    );
    let cheer = RwSignal::new(false);
    Effect::new(move |was: Option<bool>| {
        let now = busy.get();
        if was == Some(true) && !now {
            cheer.set(true);
            set_timeout(
                move || {
                    cheer.try_set(false);
                },
                std::time::Duration::from_millis(1000),
            );
        }
        now
    });
    let glow = Memo::new(move |_| agent.with(|a| a.glow));
    let worn = Memo::new(move |_| agent.with(|a| a.accessory));
    let eye = move |side: &'static str, cx: f32| {
        view! {
            <g class=side>
                <ellipse cx=cx cy="18.5" rx="2.3" ry=tall />
                <circle class="glint" cx=cx + 0.75 cy=19.5 - tall / 1.4 r=".7" />
            </g>
        }
    };
    view! {
        <span class=quirk class:busy=busy class:cheer=cheer class:hat=move || is_hat(worn.get()) aria-hidden="true" style=style style:color=move || agent.with(color)>
            {move || glow.get().then(|| view! { <svg class="aura" viewBox="0 0 40 40"><path d=body fill="currentColor" /></svg> })}
            <svg class="figure" viewBox="0 0 40 40">
                <path d=body fill="currentColor" />
                <g class="look">
                    {eye("eye eye-l", 20.0 - gap)}
                    {eye("eye eye-r", 20.0 + gap)}
                    <path class="mouth" d=mouth />
                    {move || on_eyes(worn.get()).then(|| view! { <Worn what=worn.get() /> })}
                </g>
                {move || (!on_eyes(worn.get())).then(|| view! { <Worn what=worn.get() /> })}
            </svg>
        </span>
    }
}

/// These follow the eyes.
fn on_eyes(a: Accessory) -> bool {
    matches!(a, Accessory::Glasses | Accessory::Shades)
}

/// These need room above the head.
fn is_hat(a: Accessory) -> bool {
    matches!(
        a,
        Accessory::Cap
            | Accessory::Beanie
            | Accessory::TopHat
            | Accessory::Crown
            | Accessory::Wizard
    )
}

#[component]
fn Worn(what: Accessory) -> impl IntoView {
    view! {
        <g class="worn">
            {drawing(what).iter().map(|(d, color, line, seen)| {
                let filled = *line == 0.0;
                view! {
                    <path d=*d opacity=*seen fill=if filled { *color } else { "none" } stroke=if filled { "none" } else { *color }
                        stroke-width=*line stroke-linecap="round" stroke-linejoin="round" />
                }
            }).collect_view()}
        </g>
    }
}

/// The faces of a room: the first two members.
#[component]
pub fn Faces(
    #[prop(into)] members: Signal<Vec<String>>,
    #[prop(into, optional)] busy: Signal<bool>,
) -> impl IntoView {
    let w = taltho();
    let first = move || {
        members.with(|m| {
            m.iter()
                .filter_map(|id| w.agent(id))
                .take(2)
                .collect::<Vec<_>>()
        })
    };
    view! {
        <span class="faces" class:two=move || first().len() == 2>
            <For each=first key=|a| a.id.clone() let:a>
                {
                    let (id, a) = (a.id.clone(), StoredValue::new(a));
                    let agent = Signal::derive(move || w.agent(&id).unwrap_or_else(|| a.get_value()));
                    view! { <Face agent busy /> }
                }
            </For>
        </span>
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn text_on_a_colour_stays_readable() {
        assert_eq!(ink_on("#e08a3c"), "#141414");
        assert_eq!(ink_on("#1d3b8a"), "#ffffff");
        assert_eq!(ink_on("odd"), "#141414");
    }

    #[test]
    fn the_iphone_draws_the_same_faces() {
        let swift = include_str!("../../ios/Taltho/AgentFace.swift");
        for d in BODIES.iter().chain(MOUTHS.iter()) {
            assert!(swift.contains(&format!("\"{d}\"")), "missing {d}");
        }
        for (a, nl, en) in ACCESSORIES {
            assert!(
                swift.contains(&format!("(\"{nl}\", \"{en}\")")),
                "missing {en}"
            );
            for (d, color, line, seen) in drawing(a) {
                let layer = format!("Layer(\"{d}\", \"{color}\", {line:?}, {seen:?})");
                assert!(swift.contains(&layer), "missing {layer}");
            }
        }
    }

    #[test]
    fn everything_but_nothing_has_a_drawing() {
        for (a, ..) in ACCESSORIES {
            assert_eq!(drawing(a).is_empty(), a == Accessory::None);
        }
    }
}
