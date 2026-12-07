/* Runs in <head> before first paint: applies the saved theme (dark by
 * default) so the page never flashes the wrong colours. Kept as an
 * external file so the Content Security Policy can forbid inline scripts. */
(function () {
  "use strict";
  var root = document.documentElement;
  var theme = "dark";
  try {
    var saved = window.localStorage.getItem("theme");
    if (saved === "light" || saved === "dark") theme = saved;
  } catch (e) {
    /* storage blocked: keep the default */
  }
  root.setAttribute("data-theme", theme);
  root.classList.add("js");
})();
