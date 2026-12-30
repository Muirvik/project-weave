// Single place for the project name and brand mark.
(function () {
  var brand = {
    name: "Taltho",
    color: "#ffb57d",
    taglineNl: "Je eigen AI-agents, op je eigen server.",
    taglineEn: "Your own AI agents, on your own server."
  };
  window.__TALTHO_BRAND__ = brand;
  try {
    document.title = brand.name;
  } catch (e) {}
})();
