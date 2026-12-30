// Single place for the project name, brand mark, and pre-paint boot mode on the desktop start screen.
(function () {
  var root = document.documentElement;
  window.__WEAVE_BOOT_T0__ = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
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

  var reduced = false;
  try {
    reduced = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  } catch (e) {}

  var seen = false;
  try {
    seen = sessionStorage.getItem("weave_boot_seen") === "1";
  } catch (e) {}

  root.dataset.boot = reduced ? "reduced" : (seen ? "short" : "full");
})();
