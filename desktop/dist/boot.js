// Startup weaving screen controller for the desktop start page (loaded right before app.js).
(function () {
  var root = document.documentElement;
  var boot = document.getElementById("boot");
  if (!boot) return;
  var brand = window.__WEAVE_BRAND__ || { name: "Weave", color: "#6c86ea", threads: ["#6c86ea", "#38a889", "#e08a3c", "#9a75e6"] };
  var dutch = function () { return root.lang !== "en"; };
  var t = function (nl, en) { return dutch() ? nl : en; };

  var nameEl = document.getElementById("boot-name");
  var statusEl = document.getElementById("boot-status");
  var errorBox = document.getElementById("boot-error");
  var errorText = document.getElementById("boot-error-text");
  var retryBtn = document.getElementById("boot-retry");

  if (nameEl) nameEl.textContent = brand.name;
  boot.style.setProperty("--brand", brand.color);
  var threads = brand.threads || [];
  for (var i = 0; i < 4; i++) {
    if (threads[i]) boot.style.setProperty("--t" + (i + 1), threads[i]);
  }
  if (statusEl) statusEl.textContent = t("Opstarten...", "Starting...");
  if (retryBtn) retryBtn.textContent = t("Opnieuw proberen", "Try again");

  var finished = false;
  var failed = false;
  var retryHandler = null;
  var finishTimer = null;
  var hideTimer = null;
  var now = function () {
    return (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
  };
  var startedAt = typeof window.__WEAVE_BOOT_T0__ === "number" ? window.__WEAVE_BOOT_T0__ : now();

  function reveal(immediate) {
    if (finishTimer) { clearTimeout(finishTimer); finishTimer = null; }
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
    try { sessionStorage.setItem("weave_boot_seen", "1"); } catch (e) {}
    var mode = root.dataset.boot || "full";
    if (immediate || mode === "reduced" || mode === "short") {
      root.dataset.appReady = "1";
    } else {
      root.dataset.appReady = "entering";
      setTimeout(function () { root.dataset.appReady = "1"; }, 550);
    }
    if (immediate || mode === "reduced") {
      boot.hidden = true;
      boot.setAttribute("aria-hidden", "true");
      return;
    }
    boot.classList.add("out");
    var exitMs = mode === "full" ? 270 : 160;
    hideTimer = setTimeout(function () {
      boot.hidden = true;
      boot.setAttribute("aria-hidden", "true");
    }, exitMs);
  }

  function done(immediate) {
    if (finished) return;
    finished = true;
    failed = false;
    delete boot.dataset.state;
    if (errorBox) errorBox.hidden = true;
    var mode = root.dataset.boot || "full";
    var minShow = (!immediate && mode === "full") ? 950 : 0;
    var left = Math.max(0, minShow - (now() - startedAt));
    if (left <= 16) reveal(immediate);
    else finishTimer = setTimeout(function () { reveal(false); }, left);
  }

  function setStatus(text) {
    if (finished || failed) return;
    if (statusEl && text) {
      statusEl.hidden = false;
      statusEl.textContent = text;
      boot.dataset.slow = "1";
    }
  }

  function setError(text, onRetry) {
    if (finished) return;
    failed = true;
    boot.dataset.state = "error";
    if (statusEl) statusEl.hidden = true;
    if (errorText) errorText.textContent = text;
    if (errorBox) errorBox.hidden = false;
    retryHandler = typeof onRetry === "function" ? onRetry : null;
  }

  if (retryBtn) {
    retryBtn.addEventListener("click", function () {
      if (retryHandler) {
        failed = false;
        delete boot.dataset.state;
        if (errorBox) errorBox.hidden = true;
        if (statusEl) {
          statusEl.hidden = false;
          statusEl.textContent = t("Opnieuw proberen...", "Trying again...");
        }
        retryHandler();
      } else {
        location.reload();
      }
    });
  }

  window.__weaveBoot = {
    status: setStatus,
    fail: setError,
    done: done,
    isFinished: function () { return finished; }
  };
})();
