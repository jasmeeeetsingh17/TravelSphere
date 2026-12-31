// Applies the saved light/dark theme before the page paints, so a dark page never flashes white.
try {
  var t = localStorage.getItem("ts-theme");
  if (t === "dark" || (!t && matchMedia("(prefers-color-scheme: dark)").matches)) document.documentElement.classList.add("dark");
} catch (e) {}
// Match the phone's status bar to the theme
document.addEventListener("DOMContentLoaded", function () {
  var m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute("content", document.documentElement.classList.contains("dark") ? "#141a2c" : "#ffffff");
});
