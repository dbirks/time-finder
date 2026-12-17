// Boot theme (ADR-0023 item 5, README "index.html head"): the CSP forbids
// inline scripts, so this small blocking script runs from <head> before the
// first paint. It reads the theme stored by apps/web/src/store.ts (zustand
// persist, key "time-finder:v2", JSON shape {"state":{"theme":...},"version":2})
// and sets data-theme on <html>, exactly the way App.tsx does it: "light" or
// "dark" -> data-theme attribute; "system" (or nothing stored) -> no attribute,
// so the prefers-color-scheme media queries apply. Never throws.
(function () {
  try {
    var raw = localStorage.getItem('time-finder:v2');
    if (!raw) return;
    var theme = JSON.parse(raw).state.theme;
    if (theme === 'light' || theme === 'dark') {
      document.documentElement.setAttribute('data-theme', theme);
    }
  } catch {
    // Storage blocked, no entry, or bad JSON: leave the system theme alone.
  }
})();
