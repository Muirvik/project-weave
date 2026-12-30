// Before the first paint: theme, language, and startup animation mode.
(function () {
  var root = document.documentElement;
  window.__WEAVE_BOOT_T0__ = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
  try {
    root.dataset.theme = localStorage.getItem("theme") || "";
  } catch (e) {}
  var lang = "";
  try {
    lang = localStorage.getItem("language") || "";
  } catch (e) {}
  if (!lang && typeof window.__WEAVE_DESKTOP_LANG__ === "string") {
    lang = window.__WEAVE_DESKTOP_LANG__;
  }
  var dutch = lang ? lang === "nl" : (!navigator.language || navigator.language.toLowerCase().indexOf("nl") === 0);
  root.lang = dutch ? "nl" : "en";

  var reduced = false;
  try {
    reduced = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  } catch (e) {}

  var seen = false;
  try {
    seen = sessionStorage.getItem("weave_boot_seen") === "1";
  } catch (e) {}

  if (reduced) {
    root.dataset.boot = "reduced";
  } else if (window.__WEAVE_DESKTOP__) {
    root.dataset.boot = "handoff";
  } else if (seen) {
    root.dataset.boot = "short";
  } else {
    root.dataset.boot = "full";
  }
})();
