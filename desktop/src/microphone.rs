// WebKitGTK needs MediaStream enabled and an explicit permission response.
// Consent is local to this document. Never grant camera or login-page access.
use crate::{AppState, config::t, origin_of};
use gtk::prelude::*;
use std::cell::Cell;
use std::rc::Rc;
use tauri::{AppHandle, Manager};
use webkit2gtk::{
    LoadEvent, PermissionRequestExt, SettingsExt, UserMediaPermissionRequest,
    UserMediaPermissionRequestExt, WebView, WebViewExt,
};

fn workspace(view: &WebView, app: &AppHandle) -> Option<String> {
    let origin = origin_of(&view.uri()?)?;
    let state = app.try_state::<AppState>()?;
    let inner = state.inner.lock().ok()?;
    (inner.allowed_origin.as_ref() == Some(&origin)).then_some(origin)
}

pub fn install(view: WebView, app: AppHandle) {
    configure(view, move |v| workspace(v, &app));
}

fn configure(view: WebView, permitted_origin: impl Fn(&WebView) -> Option<String> + 'static) {
    if let Some(settings) = WebViewExt::settings(&view) {
        settings.set_enable_media_stream(true);
        settings.set_enable_webaudio(true);
    }
    let approved = Rc::new(Cell::new(false));
    let epoch = Rc::new(Cell::new(0u64));
    let consent = approved.clone();
    let page = epoch.clone();
    view.connect_load_changed(move |_, event| {
        if event == LoadEvent::Started {
            consent.set(false);
            page.set(page.get().wrapping_add(1));
        }
    });
    view.connect_permission_request(move |view, request| {
        let Some(media) = request.downcast_ref::<UserMediaPermissionRequest>() else {
            return false;
        };
        if !media.is_for_audio_device() || media.is_for_video_device() {
            return false;
        }
        let Some(origin) = permitted_origin(view) else {
            request.deny();
            return true;
        };
        if approved.get() {
            request.allow();
            return true;
        }
        let Some(parent) = view
            .toplevel()
            .and_then(|w| w.downcast::<gtk::Window>().ok())
        else {
            request.deny();
            return true;
        };
        let current = epoch.get();
        let dialog = gtk::MessageDialog::builder()
            .transient_for(&parent)
            .modal(true)
            .message_type(gtk::MessageType::Question)
            .buttons(gtk::ButtonsType::YesNo)
            .text(t(
                "Microfoontoegang toestaan tot je deze pagina verlaat of herlaadt?",
                "Allow microphone access until you leave or reload this page?",
            ))
            .secondary_text(&origin)
            .build();
        dialog.set_default_response(gtk::ResponseType::No);
        let yes = dialog.run() == gtk::ResponseType::Yes;
        dialog.close();
        if yes && epoch.get() == current && permitted_origin(view).as_ref() == Some(&origin) {
            approved.set(true);
            request.allow();
        } else {
            request.deny();
        }
        true
    });
}
