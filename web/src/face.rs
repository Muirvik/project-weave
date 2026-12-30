//! The faces of the agents. Everyone gets their own from the id, and keeps it.

use leptos::prelude::*;
use taltho_shared::Agent;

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

/// `busy` makes it livelier: the agent is at work.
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
    let mouth = [
        "M16 26Q20 29.5 24 26",
        "M17 26.5H23",
        "M17 26Q20 28 23.5 25.5",
        "M18 26A2 2 0 0 0 22 26Z",
    ][dice(4) as usize];
    // Everyone blinks and looks at their own irregular rhythm, never in unison.
    let blink_ms = 7600 + dice(7300);
    let blink_late = dice(blink_ms);
    let look_ms = 13100 + dice(6700);
    let look_late = dice(look_ms);
    let quirk = match dice(3) {
        0 => "face quirk-double",
        1 => "face quirk-wink",
        _ => "face quirk-curious",
    };
    let style = format!(
        "--blink:{blink_ms}ms;--late:-{blink_late}ms;--look:{look_ms}ms;--look-late:-{look_late}ms;--tilt:{}deg",
        dice(7) as i32 - 3
    );
    view! {
        <svg class=quirk class:busy=busy viewBox="0 0 40 40" aria-hidden="true" style=style style:color=move || agent.with(color)>
            <path class="body" d=body fill="currentColor" />
            <g class="look">
                <ellipse class="eye eye-l" cx=20.0 - gap cy="18.5" rx="2.3" ry=tall />
                <ellipse class="eye eye-r" cx=20.0 + gap cy="18.5" rx="2.3" ry=tall />
                <path class="mouth" d=mouth />
            </g>
        </svg>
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
