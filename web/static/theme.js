// Before the first paint: theme, language, and which startup show to play.
(function () {
  var root = document.documentElement;
  var saved = function (name) { try { return localStorage.getItem(name) || ""; } catch (e) { return ""; } };
  root.dataset.theme = saved("theme");
  var lang = saved("language") || window.__TALTHO_DESKTOP_LANG__ || navigator.language || "nl";
  root.lang = lang.toLowerCase().indexOf("nl") === 0 ? "nl" : "en";

  // Match browser chrome to the explicit theme, even if the OS uses the other one.
  function tint() {
    var choice = root.dataset.theme;
    document.querySelectorAll('meta[name="theme-color"]').forEach(function (meta) {
      var dark = choice === "dark" || (choice !== "light" && meta.media.includes("dark"));
      meta.content = dark ? "#0b1c20" : "#fcf8f0";
    });
  }
  tint();
  new MutationObserver(tint).observe(root, { attributes: true, attributeFilter: ["data-theme"] });

  // The big show plays at most once every four hours, the short one in between, and none for who wants calm.
  var calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var ago = Date.now() - Number(saved("taltho_boot_full"));
  root.dataset.boot = calm ? "still" : ago >= 0 && ago < 4 * 3600 * 1000 ? "short" : "full";
})();
