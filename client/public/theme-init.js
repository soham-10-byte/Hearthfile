(function () {
  var isDark = false;
  try {
    var stored = localStorage.getItem("hv_theme");
    if (stored === "dark") {
      isDark = true;
    } else if (stored === "light") {
      isDark = false;
    } else if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
      isDark = true;
    }
  } catch {
    // Ignore storage access errors
  }

  var root = document.documentElement;
  root.setAttribute("data-theme", isDark ? "dark" : "light");
  root.classList.toggle("dark", isDark);
})();
