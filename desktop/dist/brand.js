// Single place for the project name, brand mark, and pre-paint boot mode on the desktop start screen.
(function () {
  var root = document.documentElement;
  var brand = {
    name: "Weave",
    color: "#6c86ea",
    threads: ["#6c86ea", "#38a889", "#e08a3c", "#9a75e6"]
  };
  window.__WEAVE_BRAND__ = brand;
  try {
    document.title = brand.name;
  } catch (e) {}

  var lang = (typeof window.__WEAVE_DESKTOP_LANG__ === "string" && window.__WEAVE_DESKTOP_LANG__)
    || ((navigator.language || "en").toLowerCase().indexOf("nl") === 0 ? "nl" : "en");
  root.lang = lang === "nl" ? "nl" : "en";

  // While a saved Weave is being opened, the show waits here as a small ember.
  window.__WEAVE_START_PAGE__ = true;
  var calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var ago = 0;
  try { ago = Date.now() - Number(localStorage.getItem("weave_boot_full")); } catch (e) {}
  root.dataset.boot = calm ? "still" : ago > 0 && ago < 4 * 3600 * 1000 ? "short" : "full";
})();
