/**
 * Apex platform pre-paint theme bootstrap.
 *
 * Runs before the React bundle so the first paint already has the correct
 * color scheme (no white flash for dark-mode operators) and the English/LTR
 * document contract the platform console enforces. The apex console is
 * always English (`shouldForcePlatformEnglish`), so this file intentionally
 * never reads tenant locale settings.
 */
(function () {
  try {
    window.__zod_globalConfig = Object.assign(window.__zod_globalConfig || {}, { jitless: true });
    var d = document.documentElement;

    // Instance-default display mode cached by the white-label store
    // (`platformBrandingStore`). Absent cache → fall back to the OS preference.
    var theme = null;
    try {
      var raw = localStorage.getItem("mms_platform_branding");
      if (raw) {
        var state = JSON.parse(raw);
        if (
          state &&
          (state.themeMode === "light" ||
            state.themeMode === "dark" ||
            state.themeMode === "system")
        ) {
          theme = state.themeMode;
        }
      }
    } catch (_) {}

    var meta = document.querySelector('meta[name="color-scheme"]');
    if (theme === "dark" || (!theme && window.matchMedia("(prefers-color-scheme: dark)").matches)) {
      d.classList.add("dark");
      d.style.colorScheme = "dark";
      if (meta) meta.content = "dark";
    } else {
      d.classList.remove("dark");
      d.style.colorScheme = "light";
      if (meta) meta.content = "light";
    }

    d.setAttribute("lang", "en");
    d.setAttribute("dir", "ltr");
  } catch (_) {}
})();
