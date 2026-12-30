//! The one line to the server. It comes back by itself after the connection is lost.

use std::cell::RefCell;
use std::collections::HashMap;

use futures_channel::oneshot;
use gloo_net::http::Request;
use leptos::prelude::*;
use leptos::task::spawn_local;
use taltho_shared::*;
use wasm_bindgen::prelude::*;
use web_sys::{MessageEvent, WebSocket};

use crate::state::Taltho;

#[derive(Default)]
struct Line {
    socket: Option<WebSocket>,
    /// Kept as long as the socket lives.
    ears: Vec<Closure<dyn FnMut(MessageEvent)>>,
    waiting: HashMap<u32, oneshot::Sender<Result<Answer, Fault>>>,
    next: u32,
    tries: u32,
    /// Counts the sockets, so that an old one that closes late is ignored.
    turn: u32,
}

thread_local! {
    static LINE: RefCell<Line> = RefCell::default();
}

fn offline() -> Fault {
    Fault::Other("offline".into())
}

/// Asks the server something. Without a connection it fails at once.
pub async fn ask(ask: Ask) -> Result<Answer, Fault> {
    let answer = LINE.with_borrow_mut(|l| {
        let socket = l
            .socket
            .as_ref()
            .filter(|s| s.ready_state() == WebSocket::OPEN)?;
        l.next += 1;
        let call = serde_json::to_string(&Call { id: l.next, ask }).ok()?;
        socket.send_with_str(&call).ok()?;
        let (say, answer) = oneshot::channel();
        l.waiting.insert(l.next, say);
        Some(answer)
    });
    match answer {
        Some(a) => a.await.unwrap_or_else(|_| Err(offline())),
        None => Err(offline()),
    }
}

pub fn connect(w: Taltho) {
    let https = window().location().protocol().is_ok_and(|p| p == "https:");
    let host = window().location().host().unwrap_or_default();
    let Ok(socket) = WebSocket::new(&format!("{}://{host}/ws", if https { "wss" } else { "ws" }))
    else {
        return;
    };
    let turn = LINE.with_borrow_mut(|l| {
        l.turn += 1;
        l.waiting.clear();
        l.turn
    });
    let current = move || LINE.with_borrow(|l| l.turn == turn);

    let open = Closure::<dyn FnMut(MessageEvent)>::new(move |_| {
        if current() {
            LINE.with_borrow_mut(|l| l.tries = 0);
            spawn_local(w.begin());
        }
    });
    let hear = Closure::<dyn FnMut(MessageEvent)>::new(move |e: MessageEvent| {
        let Some(text) = e.data().as_string().filter(|_| current()) else {
            return;
        };
        match serde_json::from_str::<Said>(&text) {
            Ok(Said::Event(event)) => w.hear(event),
            Ok(Said::Answer { id, answer }) => settle(id, Ok(answer)),
            Ok(Said::Refused { id, why }) => settle(id, Err(why)),
            // The server is newer than this page.
            Err(_) => crate::reload_once("update"),
        }
    });
    let close = Closure::<dyn FnMut(MessageEvent)>::new(move |_| {
        if current() {
            lost(w);
        }
    });
    socket.set_onopen(Some(open.as_ref().unchecked_ref()));
    socket.set_onmessage(Some(hear.as_ref().unchecked_ref()));
    socket.set_onclose(Some(close.as_ref().unchecked_ref()));
    LINE.with_borrow_mut(|l| {
        // One line at a time: a retry must not leave the slow one before it open.
        if let Some(before) = l.socket.replace(socket) {
            before.set_onopen(None);
            before.set_onmessage(None);
            before.set_onclose(None);
            let _ = before.close();
        }
        // The ears of the socket before may still be running, so they go a turn later.
        let old = std::mem::replace(&mut l.ears, vec![open, hear, close]);
        spawn_local(async move { drop(old) });
    });
}

fn settle(id: u32, answer: Result<Answer, Fault>) {
    if let Some(say) = LINE.with_borrow_mut(|l| l.waiting.remove(&id)) {
        let _ = say.send(answer);
    }
}

fn lost(w: Taltho) {
    w.online.set(false);
    let (turn, tries) = LINE.with_borrow_mut(|l| {
        l.waiting.clear();
        l.tries += 1;
        (l.turn, l.tries)
    });
    spawn_local(async move {
        gloo_timers::future::TimeoutFuture::new([300, 1000, 2000, 5000][tries.min(4) as usize - 1])
            .await;
        if LINE.with_borrow(|l| l.turn != turn) {
            return;
        }
        // Perhaps this device was signed out somewhere else.
        if tries > 1 && hello().await.is_ok_and(|h| !h.signed_in) {
            crate::reload_once("signed-out");
        }
        connect(w);
    });
}

/// The phone woke up, or the network came back: no need to wait for the next try.
pub fn hurry(w: Taltho) {
    let dead = LINE.with_borrow(|l| {
        l.socket
            .as_ref()
            .is_none_or(|s| s.ready_state() > WebSocket::OPEN)
    });
    if dead && w.ready.get_untracked() {
        connect(w);
    }
}

// Plain requests: signing in and files

pub async fn hello() -> Result<Hello, Fault> {
    let r = Request::get("/api/hello")
        .send()
        .await
        .map_err(|_| offline())?;
    r.json().await.map_err(|_| offline())
}

pub async fn post(path: &str, with: &SignIn) -> Result<(), Fault> {
    let request = Request::post(path).json(with).map_err(|_| offline())?;
    let r = request.send().await.map_err(|_| offline())?;
    if r.ok() {
        Ok(())
    } else {
        Err(r.json().await.unwrap_or_else(|_| offline()))
    }
}

pub async fn upload(file: web_sys::File) -> Result<File, Fault> {
    let name = String::from(js_sys::encode_uri_component(&file.name()));
    let request = Request::post(&format!("/files?name={name}"))
        .body(JsValue::from(file))
        .map_err(|_| offline())?;
    let r = request.send().await.map_err(|_| offline())?;
    if r.ok() {
        r.json().await.map_err(|_| offline())
    } else {
        Err(r.json().await.unwrap_or_else(|_| offline()))
    }
}

pub fn address(f: &File) -> String {
    format!(
        "/files/{}/{}",
        f.id,
        String::from(js_sys::encode_uri_component(&f.name))
    )
}
