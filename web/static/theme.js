// Before the first paint: theme, language, and which startup show to play.
(function () {
  var root = document.documentElement;
  var saved = function (name) { try { return localStorage.getItem(name) || ""; } catch (e) { return ""; } };
  root.dataset.theme = saved("theme");
  var lang = saved("language") || window.__WEAVE_DESKTOP_LANG__ || navigator.language || "nl";
  root.lang = lang.toLowerCase().indexOf("nl") === 0 ? "nl" : "en";

  // The big show plays at most once every four hours, the short one in between, and none for who wants calm.
  var calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var ago = Date.now() - Number(saved("weave_boot_full"));
  root.dataset.boot = calm ? "still" : ago > 0 && ago < 4 * 3600 * 1000 ? "short" : "full";
})();
