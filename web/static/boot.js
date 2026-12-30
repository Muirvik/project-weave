// Controls the startup weaving screen before and during app initialization.
(function () {
  var root = document.documentElement;
  var boot = document.getElementById("boot");
  if (!boot) return;

  var brand = window.__WEAVE_BRAND__ || { name: "Weave", color: "#6c86ea", threads: ["#6c86ea", "#38a889", "#e08a3c", "#9a75e6"] };
  var dutch = root.lang !== "en";
  var t = function (nl, en) { return dutch ? nl : en; };

  var nameEl = document.getElementById("boot-name");
  var statusEl = document.getElementById("boot-status");
  var errorBox = document.getElementById("boot-error");
  var errorText = document.getElementById("boot-error-text");
  var retryBtn = document.getElementById("boot-retry");

  // Apply centralized brand mark colours and name.
  if (nameEl) nameEl.textContent = brand.name;
  boot.style.setProperty("--brand", brand.color);
  var threads = brand.threads || [];
  for (var i = 0; i < 4; i++) {
    if (threads[i]) boot.style.setProperty("--t" + (i + 1), threads[i]);
  }
  if (statusEl) statusEl.textContent = t("Werkplek laden...", "Loading workspace...");
  if (retryBtn) retryBtn.textContent = t("Opnieuw proberen", "Try again");

  var finished = false;
  var failed = false;
  var retryHandler = null;
  var slowTimer = null;
  var finishTimer = null;
  var hideTimer = null;

  var now = function () {
    return (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
  };
  var startedAt = typeof window.__WEAVE_BOOT_T0__ === "number" ? window.__WEAVE_BOOT_T0__ : now();

  function clearTimers() {
    if (slowTimer) { clearTimeout(slowTimer); slowTimer = null; }
    if (finishTimer) { clearTimeout(finishTimer); finishTimer = null; }
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
  }

  function scheduleSlowHint() {
    if (slowTimer) clearTimeout(slowTimer);
    slowTimer = setTimeout(function () {
      if (finished || failed) return;
      boot.dataset.slow = "1";
      if (statusEl) {
        statusEl.textContent = t(
          "Het laden duurt iets langer dan normaal, we blijven proberen...",
          "Loading is taking a bit longer than usual, still trying..."
        );
      }
    }, 2400);
  }

  function setStatus(nl, en) {
    if (finished || failed) return;
    if (statusEl) statusEl.textContent = t(nl, en);
  }

  function setError(nl, en, onRetry) {
    if (finished) return;
    failed = true;
    clearTimers();
    boot.dataset.state = "error";
    if (statusEl) statusEl.hidden = true;
    if (errorText) errorText.textContent = t(nl, en);
    if (errorBox) errorBox.hidden = false;
    retryHandler = typeof onRetry === "function" ? onRetry : null;
  }

  function clearError() {
    failed = false;
    delete boot.dataset.state;
    if (errorBox) errorBox.hidden = true;
    if (statusEl) {
      statusEl.hidden = false;
      statusEl.textContent = t("Opnieuw verbinden...", "Reconnecting...");
    }
    scheduleSlowHint();
  }

  function reveal() {
    clearTimers();
    try { sessionStorage.setItem("weave_boot_seen", "1"); } catch (e) {}
    var mode = root.dataset.boot || "full";
    if (mode === "reduced" || mode === "short") {
      root.dataset.appReady = "1";
    } else {
      root.dataset.appReady = "entering";
      setTimeout(function () { root.dataset.appReady = "1"; }, 550);
    }
    if (mode === "reduced") {
      boot.hidden = true;
      boot.setAttribute("aria-hidden", "true");
      return;
    }
    boot.classList.add("out");
    var exitMs = mode === "full" ? 270 : 180;
    hideTimer = setTimeout(function () {
      boot.hidden = true;
      boot.setAttribute("aria-hidden", "true");
    }, exitMs);
  }

  function done() {
    if (finished) return;
    finished = true;
    failed = false;
    delete boot.dataset.state;
    if (errorBox) errorBox.hidden = true;
    var mode = root.dataset.boot || "full";
    var minShow = mode === "full" ? 950 : 0;
    var left = Math.max(0, minShow - (now() - startedAt));
    if (left <= 16) {
      reveal();
    } else {
      finishTimer = setTimeout(reveal, left);
    }
  }

  if (retryBtn) {
    retryBtn.addEventListener("click", function () {
      if (retryHandler) {
        var fn = retryHandler;
        clearError();
        try { fn(); } catch (e) { location.reload(); }
      } else {
        location.reload();
      }
    });
  }

  scheduleSlowHint();

  window.__weaveBoot = {
    status: setStatus,
    fail: setError,
    done: done,
    isFinished: function () { return finished; }
  };

  addEventListener("weave-boot-status", function (e) {
    var d = e && e.detail;
    if (d && typeof d.nl === "string") setStatus(d.nl, d.en || d.nl);
  });
  addEventListener("weave-boot-fail", function (e) {
    var d = e && e.detail;
    if (d && typeof d.nl === "string") {
      setError(d.nl, d.en || d.nl, function () {
        dispatchEvent(new CustomEvent("weave-boot-retry"));
      });
    }
  });
  addEventListener("weave-boot-done", done);
})();
