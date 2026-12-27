// Shared by the theme switch. ThemeInit.astro inlines the same logic for <head>, since
// that has to run before the first paint.
export type Theme = "system" | "light" | "dark";

export const STORAGE_KEY = "playford-theme";
const THEME_COLOR = { light: "#F3EEE2", dark: "#292332" } as const;

export function storedTheme(): Theme {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system"; // storage blocked: follow the system
  }
}

export function storeTheme(theme: Theme): void {
  try {
    if (theme === "system") localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Storage blocked: the choice lasts until the page is closed.
  }
}

export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  if (theme === "system") delete root.dataset.theme;
  else root.dataset.theme = theme;
  // Keep the browser chrome colour in step: an explicit theme overrides both
  // media-specific theme-color tags; "system" restores them.
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    meta.dataset.media ??= meta.media;
    meta.media = theme === "system" ? meta.dataset.media : "all";
    meta.content = theme === "system" ? (meta.dataset.media.includes("dark") ? THEME_COLOR.dark : THEME_COLOR.light) : THEME_COLOR[theme];
  }
}
