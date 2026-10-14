// Central theme service: owns every theme-related business rule.
// The toggle button goes through this service at runtime; the layout
// (Base.astro) restores the persisted choice on load, mirroring the
// i18n service pattern.
import { getStoredValue, setStoredValue } from "./storage";

export type Theme = "light" | "dark";

export const DEFAULT_THEME: Theme = "dark";
export const THEME_CHANGE_EVENT = "theme:change";

const STORAGE_KEY = "theme";

let current: Theme = DEFAULT_THEME;

export function isTheme(value: string): value is Theme {
  return value === "light" || value === "dark";
}

export function getCurrentTheme(): Theme {
  return current;
}

/** Apply the theme to the document (drives the CSS custom properties). */
export function applyTheme(theme: Theme): void {
  current = theme;
  document.documentElement.dataset.theme = theme;
  window.dispatchEvent(
    new CustomEvent(THEME_CHANGE_EVENT, { detail: { theme } }),
  );
}

/** Change the theme and persist it for the next visit. */
export function setTheme(theme: Theme): void {
  applyTheme(theme);
  setStoredValue(STORAGE_KEY, theme);
}

/** Flip between light and dark. */
export function toggleTheme(): void {
  setTheme(current === "dark" ? "light" : "dark");
}

/** Entry point: restore the persisted theme (if any) on page load. */
export function initTheme(): void {
  const stored = getStoredValue(STORAGE_KEY);
  if (stored && isTheme(stored)) {
    applyTheme(stored);
  }
}
