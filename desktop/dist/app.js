// The local start screen of the desktop app. Remote pages never get these commands.
(function () {
  const brand = (window.__TALTHO_BRAND__ && window.__TALTHO_BRAND__.name) || "Taltho";
  const T = {
    nl: {
      tagline: "Je eigen AI-agents, op je computer of op een bestaande {brand}.",
      chooseTitle: "Wat wil je doen?",
      existingTitle: "Verbind met een bestaande {brand}",
      existingLead: "Open een {brand} die al draait, bijvoorbeeld op een server of een andere computer.",
      addressLabel: "Adres of koppellink",
      codeLabel: "Koppelcode (mag leeg blijven)",
      codeNote: "Maak een code in {brand} onder Instellingen, Apparaat koppelen. Zonder code log je in met je naam en wachtwoord.",
      test: "Adres controleren",
      connect: "Verbinden",
      confirmLogin: "Bevestigen en openen",
      localTitle: "Draai {brand} op deze computer",
      localLead: "Alles draait en blijft op deze computer.",
      networkName: "Ook voor andere apparaten in mijn thuisnetwerk",
      networkNote: "Koppel daarna je telefoon of laptop in {brand} onder Instellingen, Apparaat koppelen. Deze computer moet dan aan staan. Vraagt je firewall om toestemming, kies dan alleen privénetwerken.",
      rightsLegend: "Rechten voor AI-programma's",
      fullName: "Volledige rechten",
      fullNote: "AI-programma's draaien rechtstreeks op deze computer als jouw gebruiker en kunnen je lokale bestanden en programma's bedienen. Kies dit alleen voor programma's die je vertrouwt.",
      shieldedName: "Afgeschermd",
      shieldedNote: "Elke agent krijgt een eigen computer via Docker en kan niet bij je gesprekken, sleutels of andere agents.",
      prepareShielded: "Afgeschermd klaarzetten",
      programsTitle: "AI-programma's op deze computer",
      rescan: "Opnieuw zoeken",
      installHelp: "Installatie-uitleg",
      copy: "Kopieer",
      copied: "Gekopieerd",
      startLocal: "{brand} hier starten",
      optionsTitle: "Algemene opties",
      keepName: "In het systeemvak blijven als ik het venster sluit",
      keepNote: "Uit: sluiten stopt {brand} netjes. Aan: {brand} blijft op de achtergrond draaien.",
      autostartName: "Starten bij aanmelden",
      autostartNote: "Standaard uit. Je kunt dit later wijzigen.",
      later: "Verbinding wijzigen kan later in Instellingen in de web-app of via het systeemvakmenu.",
      testing: "Controleren...",
      connecting: "Verbinden...",
      starting: "{brand} start...",
      startingTitle: "{brand} start",
      preparingTitle: "Afgeschermd klaarzetten",
      okAddress: "Gevonden: {brand} {version}.",
      needSetup: "Deze {brand} is nog niet ingesteld. Open hem en maak de eigenaar aan.",
      signedIn: "Deze {brand} is ingesteld.",
      loginRedirect: "Deze {brand} stuurt door naar het logindomein {host}. Na bevestiging mag alleen dat ene domein in dit venster openen om in te loggen.",
      fillAddress: "Vul een adres in.",
      lang: "English",
      saved: "Huidige keuze: {what}.",
      savedLocal: "lokaal op deze computer",
      savedExisting: "bestaande {brand}",
      retrying: "{brand} blijft het vanzelf proberen.",
    },
    en: {
      tagline: "Your own AI agents, on your computer or on an existing {brand}.",
      chooseTitle: "What do you want to do?",
      existingTitle: "Connect to an existing {brand}",
      existingLead: "Open a {brand} that already runs, for example on a server or another computer.",
      addressLabel: "Address or pairing link",
      codeLabel: "Pairing code (optional)",
      codeNote: "Make a code in {brand} under Settings, Pair a device. Without a code you sign in with your name and password.",
      test: "Check address",
      connect: "Connect",
      confirmLogin: "Confirm and open",
      localTitle: "Run {brand} on this computer",
      localLead: "Everything runs and stays on this computer.",
      networkName: "Also for other devices in my home network",
      networkNote: "Then pair your phone or laptop in {brand} under Settings, Pair a device. This computer has to be on. If your firewall asks for permission, choose private networks only.",
      rightsLegend: "Rights for AI programs",
      fullName: "Full rights",
      fullNote: "AI programs run directly on this computer as your user and can use your local files and programs. Choose this only for programs you trust.",
      shieldedName: "Shielded",
      shieldedNote: "Each agent gets its own computer through Docker and cannot reach your chats, keys or other agents.",
      prepareShielded: "Prepare shielded mode",
      programsTitle: "AI programs on this computer",
      rescan: "Search again",
      installHelp: "Install instructions",
      copy: "Copy",
      copied: "Copied",
      startLocal: "Start {brand} here",
      optionsTitle: "General options",
      keepName: "Stay in the system tray when I close the window",
      keepNote: "Off: closing stops {brand} cleanly. On: {brand} keeps running in the background.",
      autostartName: "Start when I sign in",
      autostartNote: "Off by default. You can change this later.",
      later: "You can change the connection later in Settings in the web app or from the tray menu.",
      testing: "Checking...",
      connecting: "Connecting...",
      starting: "Starting {brand}...",
      startingTitle: "Starting {brand}",
      preparingTitle: "Preparing shielded mode",
      okAddress: "Found: {brand} {version}.",
      needSetup: "This {brand} is not set up yet. Open it and create the owner.",
      signedIn: "This {brand} is already set up.",
      loginRedirect: "This {brand} redirects to the login domain {host}. After you confirm, only that single domain may open in this window to sign in.",
      fillAddress: "Enter an address.",
      lang: "Nederlands",
      saved: "Current choice: {what}.",
      savedLocal: "local on this computer",
      savedExisting: "existing {brand}",
      retrying: "{brand} keeps trying by itself.",
    },
  };
  let state = null;
  let lang = (navigator.language || "en").toLowerCase().startsWith("nl") ? "nl" : "en";
  let info = null;
  let checked = "";
  let poll = null;
  const $ = (id) => document.getElementById(id);
  const tr = (key) => (T[lang][key] || key).replaceAll("{brand}", brand);
  const invoke = (name, args) => window.__TAURI__.core.invoke(name, args || {});
  const showError = (id, text) => { $(id).textContent = text || ""; };

  function renderSaved() {
    const box = $("saved");
    if (!state) { box.hidden = true; return; }
    if (state.mode === "local") {
      box.textContent = tr("saved").replace("{what}", tr("savedLocal"));
      box.hidden = false;
    } else if (state.mode === "existing") {
      box.textContent = tr("saved").replace("{what}", tr("savedExisting"));
      box.hidden = false;
    } else {
      box.hidden = true;
    }
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    }
    return Promise.resolve(fallbackCopy(text));
  }
  function fallbackCopy(text) {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    try { document.execCommand("copy"); } catch (e) {}
    area.remove();
  }

  function renderPrograms() {
    const ul = $("program-list");
    ul.innerHTML = "";
    for (const p of state.programs || []) {
      const li = document.createElement("li");
      li.className = p.found ? "found" : "missing";
      const line = document.createElement("div");
      line.className = "program-line";
      const name = document.createElement("span");
      name.className = "name";
      name.textContent = p.name;
      line.appendChild(name);
      if (!p.found) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "quiet small";
        button.textContent = tr("installHelp");
        const help = document.createElement("div");
        help.className = "program-help";
        help.hidden = true;
        const hint = document.createElement("p");
        hint.textContent = lang === "nl" ? p.hintNl : p.hintEn;
        help.appendChild(hint);
        const label = document.createElement("p");
        label.textContent = lang === "nl" ? p.commandNl : p.commandEn;
        help.appendChild(label);
        const cmdline = document.createElement("div");
        cmdline.className = "command";
        const code = document.createElement("code");
        code.textContent = p.copyCommand;
        const copy = document.createElement("button");
        copy.type = "button";
        copy.textContent = tr("copy");
        copy.addEventListener("click", async () => {
          await copyText(p.copyCommand);
          copy.textContent = tr("copied");
          setTimeout(() => { copy.textContent = tr("copy"); }, 1500);
        });
        cmdline.appendChild(code);
        cmdline.appendChild(copy);
        help.appendChild(cmdline);
        button.addEventListener("click", () => { help.hidden = !help.hidden; });
        line.appendChild(button);
        li.appendChild(line);
        li.appendChild(help);
      } else {
        li.appendChild(line);
      }
      ul.appendChild(li);
    }
  }

  function renderConnResult() {
    if (!info) { $("test-result").textContent = ""; $("connect").textContent = tr("connect"); return; }
    if (info.needsLogin) {
      $("test-result").textContent = tr("loginRedirect").replace("{host}", info.loginHost);
      $("test-result").className = "result warn";
      $("connect").textContent = tr("confirmLogin");
    } else {
      const extra = info.setup ? tr("needSetup") : tr("signedIn");
      $("test-result").textContent = tr("okAddress").replace("{version}", info.version) + " " + extra;
      $("test-result").className = "result ok";
      $("connect").textContent = tr("connect");
    }
  }

  function render() {
    document.documentElement.lang = lang;
    document.title = brand;
    if ($("brand-title")) $("brand-title").textContent = brand;
    $("tagline").textContent = tr("tagline");
    $("lang").textContent = tr("lang");
    $("choose-title").textContent = tr("chooseTitle");
    $("existing-title").textContent = tr("existingTitle");
    $("existing-lead").textContent = tr("existingLead");
    $("address-label").textContent = tr("addressLabel");
    $("code-label").textContent = tr("codeLabel");
    $("code-note").textContent = tr("codeNote");
    $("test").textContent = tr("test");
    $("connect").textContent = info && info.needsLogin ? tr("confirmLogin") : tr("connect");
    $("local-title").textContent = tr("localTitle");
    $("local-lead").textContent = tr("localLead");
    $("rights-legend").textContent = tr("rightsLegend");
    $("full-name").textContent = tr("fullName");
    $("full-note").textContent = tr("fullNote");
    $("shielded-name").textContent = tr("shieldedName");
    $("shielded-note").textContent = tr("shieldedNote");
    $("network-name").textContent = tr("networkName");
    $("network-note").textContent = tr("networkNote");
    $("programs-title").textContent = tr("programsTitle");
    $("rescan").textContent = tr("rescan");
    $("prepare-shielded").textContent = tr("prepareShielded");
    $("start-local").textContent = tr("startLocal");
    $("options-title").textContent = tr("optionsTitle");
    $("keep-name").textContent = tr("keepName");
    $("keep-note").textContent = tr("keepNote");
    $("autostart-name").textContent = tr("autostartName");
    $("autostart-note").textContent = tr("autostartNote");
    $("later").textContent = tr("later");
    if (state) {
      $("network").checked = !!state.network;
      $("keep").checked = !!state.keepTray;
      $("autostart").checked = !!state.autostart;
      $("address").value = state.mode === "existing" ? (state.url || "") : "";
      const docker = state.docker || {};
      const note = lang === "nl" ? docker.explanationNl : docker.explanationEn;
      $("docker-note").textContent = docker.available && docker.image ? "" : (note || "");
      const shielded = document.querySelector('input[name="rights"][value="shielded"]');
      const unavailable = !docker.available || !docker.image;
      shielded.disabled = unavailable;
      $("shielded-pick").classList.toggle("disabled", unavailable);
      if (unavailable && shielded.checked) {
        document.querySelector('input[name="rights"][value="full"]').checked = true;
      }
      $("shield-box").hidden = !(docker.available && !docker.image);
      if (state.startupError) {
        $("startup").textContent = state.startupError;
        $("startup").hidden = false;
      }
      renderSaved();
      renderPrograms();
      if (info) renderConnResult();
    }
  }

  async function reloadState() {
    state = await invoke("desktop_state");
    if (!lang) lang = state.lang || lang;
    if (!poll && state.lang) lang = state.lang;
    render();
  }

  function startProgress(title, text) {
    $("progress-title").textContent = title;
    $("progress-text").textContent = text || "";
    $("progress").hidden = false;
    if (poll) clearInterval(poll);
    poll = setInterval(async () => {
      try {
        const fresh = await invoke("desktop_state");
        if (fresh.progress) $("progress-text").textContent = fresh.progress;
      } catch (e) {}
    }, 350);
  }
  function stopProgress() {
    if (poll) { clearInterval(poll); poll = null; }
    $("progress").hidden = true;
  }

  async function load() {
    state = await invoke("desktop_state");
    if (state.lang) lang = state.lang;
    render();
    if (state.opening) {
      // The app goes on by itself in a moment, or comes back here with the reason.
      document.querySelectorAll(".choice, .options").forEach((e) => { e.hidden = true; });
      $("saved").hidden = true;
      if (window.__talthoBoot) {
        window.__talthoBoot.status(state.progress || tr("connecting"));
        if (poll) clearInterval(poll);
        poll = setInterval(async () => {
          try {
            const fresh = await invoke("desktop_state");
            if (fresh.progress && window.__talthoBoot) window.__talthoBoot.status(fresh.progress);
          } catch (e) {}
        }, 350);
      } else {
        startProgress(tr("connecting"), state.url || "");
      }
      setTimeout(() => location.reload(), 20000);
      return;
    }
    if (window.__talthoBoot) {
      window.__talthoBoot.done(!!(state.startupError || state.retry));
    }
    if (state.retry) retrySaved();
  }

  // The saved Taltho did not answer: try again until it does, or until the user
  // starts to do something here.
  function retrySaved() {
    let busy = true;
    const note = document.createElement("span");
    note.textContent = " " + tr("retrying");
    $("startup").append(note);
    const stop = () => {
      if (!busy) return;
      busy = false;
      note.remove();
      invoke("stop_retry").catch(() => {});
    };
    document.addEventListener("pointerdown", stop, { once: true });
    document.addEventListener("keydown", stop, { once: true });
    const again = async () => {
      if (!busy) return;
      try { await invoke("open_saved"); } catch (e) { if (busy) setTimeout(again, 4000); }
    };
    setTimeout(again, 4000);
  }

  $("lang").addEventListener("click", () => {
    lang = lang === "nl" ? "en" : "nl";
    render();
  });

  $("rescan").addEventListener("click", async () => {
    $("rescan").disabled = true;
    try { await reloadState(); } catch (e) { showError("local-error", String(e)); }
    $("rescan").disabled = false;
  });

  $("test").addEventListener("click", async () => {
    showError("existing-error", "");
    $("test").disabled = true;
    $("test-result").className = "result";
    $("test-result").textContent = tr("testing");
    try {
      checked = $("address").value.trim();
      info = await invoke("test_connection", { address: checked });
      renderConnResult();
    } catch (e) {
      info = null;
      $("test-result").textContent = "";
      $("connect").textContent = tr("connect");
      showError("existing-error", String(e));
    }
    $("test").disabled = false;
  });

  // A pairing link brings its own code: show it where it belongs.
  $("address").addEventListener("input", () => {
    const [address, code] = $("address").value.split("#pair=");
    // Typed by hand the code comes letter by letter, so wait until it is complete.
    if (code === undefined || code.replace(/[^a-z0-9]/gi, "").length < 8) return;
    $("address").value = address.replace(/\/+$/, "");
    $("code").value = code.trim();
  });

  $("connect").addEventListener("click", async () => {
    const address = $("address").value.trim();
    if (!address) { showError("existing-error", tr("fillAddress")); return; }
    showError("existing-error", "");
    $("connect").disabled = true;
    $("test").disabled = true;
    try {
      if (!info || checked !== address) {
        $("test-result").textContent = tr("testing");
        checked = address;
        info = await invoke("test_connection", { address });
        renderConnResult();
        if (info.needsLogin) {
          $("connect").disabled = false;
          $("test").disabled = false;
          return;
        }
      }
      $("connect").textContent = tr("connecting");
      await invoke("choose_existing", {
        address,
        code: $("code").value,
        keepTray: $("keep").checked,
        autostart: $("autostart").checked,
        allowLogin: info && info.needsLogin ? info.loginDomain : null,
      });
    } catch (e) {
      if (!info) $("test-result").textContent = "";
      showError("existing-error", String(e));
      $("connect").disabled = false;
      $("test").disabled = false;
      $("connect").textContent = info && info.needsLogin ? tr("confirmLogin") : tr("connect");
    }
  });

  $("prepare-shielded").addEventListener("click", async () => {
    showError("local-error", "");
    $("prepare-shielded").disabled = true;
    startProgress(tr("preparingTitle"), tr("prepareShielded"));
    try {
      await invoke("prepare_shielded");
      await reloadState();
    } catch (e) {
      showError("local-error", String(e));
    }
    stopProgress();
    $("prepare-shielded").disabled = false;
  });

  $("start-local").addEventListener("click", async () => {
    showError("local-error", "");
    const rights = document.querySelector('input[name="rights"]:checked').value;
    $("start-local").disabled = true;
    $("prepare-shielded").disabled = true;
    startProgress(tr("startingTitle"), tr("starting"));
    try {
      await invoke("choose_local", { rights, network: $("network").checked, keepTray: $("keep").checked, autostart: $("autostart").checked });
    } catch (e) {
      stopProgress();
      showError("local-error", String(e));
      $("start-local").disabled = false;
      $("prepare-shielded").disabled = false;
      $("start-local").textContent = tr("startLocal");
    }
  });

  load().catch((e) => {
    if (window.__talthoBoot && !window.__talthoBoot.isFinished()) {
      window.__talthoBoot.fail(String(e), () => location.reload());
    } else {
      $("startup").textContent = String(e);
      $("startup").hidden = false;
    }
  });
})();
