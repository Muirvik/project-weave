// The startup screen: runs the show from awaken.js, shows trouble, and opens the app when it is ready.
// The desktop start page uses an exact copy of this file.
(function () {
  var root = document.documentElement;
  var boot = document.getElementById("boot");
  if (!boot) return;
  var brand = window.__KOBOT_BRAND__;
  var t = function (nl, en) { return root.lang === "en" && en ? en : nl; };
  var get = function (id) { return document.getElementById(id); };
  var status = get("boot-status"), errorBox = get("boot-error"), retry = get("boot-retry");
  var finished = false, failed = false, again = null, slow = null;

  get("boot-name").textContent = brand.name;
  boot.style.setProperty("--brand", brand.color);
  retry.textContent = t("Opnieuw proberen", "Try again");
  setStatus("Opstarten...", "Starting...");

  var mode = root.dataset.boot;
  var show = mode === "still" || document.hidden ? null : window.__kobotAwaken({
    boot: boot, brand: brand, mode: mode, hold: !!window.__KOBOT_START_PAGE__, onReveal: open, onEnd: close
  });

  function watch(ms) {
    clearTimeout(slow);
    slow = setTimeout(function () {
      if (finished || failed) return;
      boot.dataset.slow = "1";
      setStatus("Het laden duurt iets langer dan normaal...", "Loading is taking a bit longer than usual...");
    }, ms);
  }

  function setStatus(nl, en) {
    if (!finished && !failed) status.textContent = t(nl, en);
  }

  function trouble(on) {
    failed = on;
    if (on) boot.dataset.state = "error"; else delete boot.dataset.state;
    errorBox.hidden = !on;
    status.hidden = on;
  }

  function fail(nl, en, onRetry) {
    if (finished) return;
    if (typeof en === "function") { onRetry = en; en = nl; }
    trouble(true);
    get("boot-error-text").textContent = t(nl, en);
    again = onRetry;
    if (show) show.rest();
  }

  function open() {
    // The big show is for the first start in a while; after that the short one is enough.
    try { if (mode === "full" && show) localStorage.setItem("kobot_boot_full", Date.now()); } catch (e) {}
    root.dataset.appReady = mode === "full" ? "entering" : "1";
    if (mode === "full") setTimeout(function () { root.dataset.appReady = "1"; }, 700);
  }

  function close() {
    boot.hidden = true;
    boot.setAttribute("aria-hidden", "true");
  }

  function done(immediate) {
    if (finished) return;
    trouble(false);
    finished = true;
    clearTimeout(slow);
    if (show && immediate !== true) return show.finish();
    open();
    if (mode === "still" || immediate === true) return close();
    boot.classList.add("out");
    setTimeout(close, 180);
  }

  retry.addEventListener("click", function () {
    if (!again) return location.reload();
    trouble(false);
    setStatus("Opnieuw verbinden...", "Reconnecting...");
    boot.dataset.slow = "1";
    watch(5000);
    try { again(); } catch (e) { location.reload(); }
  });

  watch(mode === "full" ? 3400 : 2400);
  window.__kobotBoot = { status: setStatus, fail: fail, done: done, isFinished: function () { return finished; } };
})();
