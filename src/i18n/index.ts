// Central i18n service: owns every language-related business rule.
// Components go through this service at runtime; they never read language
// files directly (frontmatter uses i18n for the static initial render).
import { getStoredValue, setStoredValue } from "../lib/storage";
import { de } from "./de";
import { en } from "./en";
import { es } from "./es";
import { fr } from "./fr";
import { it } from "./it";
import type { Language, Translations } from "./types";

export interface LanguageMeta {
  code: Language;
  /** Short code shown in the switcher (e.g. "EN"). */
  label: string;
  /** Native name, used as the accessible name of the switcher button. */
  nativeName: string;
  /** Path to the circular SVG flag (circle-flags, MIT), served from /flags/. */
  flagPath: string;
}

export const DEFAULT_LANGUAGE: Language = "en";
export const I18N_CHANGE_EVENT = "i18n:change";

const STORAGE_KEY = "lang";

const translations: Record<Language, Translations> = { en, es, fr, it, de };

export const i18n: Translations = translations[DEFAULT_LANGUAGE];

export const supportedLanguages: LanguageMeta[] = [
  { code: "en", label: "EN", nativeName: "English", flagPath: "/flags/gb.svg" },
  { code: "es", label: "ES", nativeName: "Español", flagPath: "/flags/es.svg" },
  {
    code: "fr",
    label: "FR",
    nativeName: "Français",
    flagPath: "/flags/fr.svg",
  },
  {
    code: "it",
    label: "IT",
    nativeName: "Italiano",
    flagPath: "/flags/it.svg",
  },
  { code: "de", label: "DE", nativeName: "Deutsch", flagPath: "/flags/de.svg" },
];

let current: Language = DEFAULT_LANGUAGE;

export function isSupportedLanguage(value: string): value is Language {
  return Object.hasOwn(translations, value);
}

export function getCurrentLanguage(): Language {
  return current;
}

function resolve(path: string, root: unknown): string | undefined {
  const value = path.split(".").reduce<unknown>((acc, part) => {
    if (acc === null || typeof acc !== "object") return undefined;
    return (acc as Record<string, unknown>)[part];
  }, root);
  return typeof value === "string" ? value : undefined;
}

/** Translate a dotted key in the current language. Returns the key itself when missing. */
export function t(path: string): string {
  return resolve(path, translations[current]) ?? path;
}

/** Re-render every `[data-i18n]` element plus page metadata for the given language. */
export function applyLanguage(language: Language): void {
  if (!isSupportedLanguage(language)) return;
  current = language;

  document.documentElement.lang = language;

  for (const el of document.querySelectorAll<HTMLElement>("[data-i18n]")) {
    const key = el.dataset.i18n;
    if (!key) continue;
    const value = resolve(key, translations[language]);
    if (value) el.textContent = value;
  }

  for (const el of document.querySelectorAll<HTMLElement>(
    "[data-i18n-aria-label]",
  )) {
    const key = el.dataset.i18nAriaLabel;
    if (!key) continue;
    const value = resolve(key, translations[language]);
    if (value !== undefined) el.setAttribute("aria-label", value);
  }

  const meta = translations[language].meta;
  document.title = meta.title;
  document
    .querySelector('meta[name="description"]')
    ?.setAttribute("content", meta.description);

  window.dispatchEvent(
    new CustomEvent(I18N_CHANGE_EVENT, { detail: { language } }),
  );
}

/** Change the language and persist it for the next visit. */
export function setLanguage(language: Language): void {
  applyLanguage(language);
  setStoredValue(STORAGE_KEY, language);
}

/** Entry point: restore the persisted language (if any) on page load. */
export function initI18n(): void {
  const stored = getStoredValue(STORAGE_KEY);
  if (stored && isSupportedLanguage(stored)) {
    applyLanguage(stored);
  }
}
