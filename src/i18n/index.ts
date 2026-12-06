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

/**
 * Best-effort detection of the browser's language preference, following the
 * WHATWG HTML order: the `navigator.languages` list first, then
 * `navigator.language` when the list is empty or unavailable. Returns the
 * first supported language, or null when nothing supported is found or the
 * preferences cannot be read. Only called at runtime from initI18n (never at
 * module import time) so non-browser importers stay unaffected.
 */
function detectBrowserLanguage(): Language | null {
  try {
    const preferred = navigator.languages;
    const candidates =
      Array.isArray(preferred) && preferred.length > 0
        ? preferred
        : [navigator.language];
    for (const candidate of candidates) {
      if (typeof candidate !== "string" || candidate === "") continue;
      let base: string | undefined;
      try {
        // Intl.Locale parses the tag and exposes its case-normalized base
        // language; malformed entries throw and are skipped without
        // preventing a later candidate from matching.
        base = new Intl.Locale(candidate).language;
      } catch {
        // Malformed BCP 47 tag: keep checking the remaining candidates.
      }
      if (base !== undefined && isSupportedLanguage(base)) return base;
    }
  } catch {
    // Reading browser preferences failed (locked-down environment): fall
    // back to the default language instead of breaking initialization.
  }
  return null;
}

/**
 * Entry point: restore the persisted language when a valid choice is stored,
 * otherwise detect the browser language. Detection never writes to storage —
 * only an explicit setLanguage() choice persists — and leaves the static
 * default untouched when the detected language is the default one.
 */
export function initI18n(): void {
  const stored = getStoredValue(STORAGE_KEY);
  if (stored && isSupportedLanguage(stored)) {
    applyLanguage(stored);
    return;
  }
  const detected = detectBrowserLanguage();
  if (detected && detected !== DEFAULT_LANGUAGE) {
    applyLanguage(detected);
  }
}
