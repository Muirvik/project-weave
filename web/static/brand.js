// Single place for the project name and brand mark.
(function () {
  var brand = {
    name: "Kobot",
    color: "#6c86ea",
    threads: ["#6c86ea", "#38a889", "#e08a3c", "#9a75e6"],
    taglineNl: "Je eigen AI-agents, op je eigen server.",
    taglineEn: "Your own AI agents, on your own server."
  };
  window.__KOBOT_BRAND__ = brand;
  try {
    document.title = brand.name;
  } catch (e) {}
})();
