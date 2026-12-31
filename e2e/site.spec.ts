import {
  expect,
  test as base,
  type Locator,
  type Page,
} from "@playwright/test";
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { request as nodeHttpRequest } from "node:http";
import path from "node:path";
import {
  DEFAULT_LANGUAGE,
  formatLanguageLabel,
  formatPageTitle,
  supportedLanguages,
} from "../src/i18n";
import { de } from "../src/i18n/de";
import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";
import { fr } from "../src/i18n/fr";
import { it } from "../src/i18n/it";
import type { Language, Translations } from "../src/i18n/types";
import { type ProductId } from "../src/lib/products";
import {
  type ConfiguredServer,
  type SyntheticCredentials,
  type SyntheticSmtp,
  type TestCertificates,
  generateTestCertificates,
  removeTestCertificates,
  reservePort,
  startConfiguredServer,
  startSyntheticSmtp,
} from "./synthetic-smtp";

const translations: Record<Language, Translations> = { en, es, fr, it, de };

// Synthetic mail configuration for the contact endpoint's real-send tests.
// Every value is an example.com placeholder invented for this run: no real
// address, credential or infrastructure detail appears in this file, and the
// values are only ever sent to the throwaway SMTP server of the test run.
// The visitor address intentionally carries a `+` tag and a hyphenated
// sub-domain: a less common but valid shape, so the endpoint's dot-atom
// validation and the Reply-To pipeline are exercised beyond the plain
// `local@domain` form.
const E2E_SMTP_FROM = "contact-sender-e2e@example.com";
const E2E_SMTP_TO = "contact-recipient-e2e@example.com";
const E2E_VISITOR = "form.visitor+e2e@sub-domain.example.com";

/** The address of the main preview server (playwright.config.ts webServer). */
const MAIN_SERVER_URL = "http://127.0.0.1:4322";

/** One raw HTTP response, read completely, with lower-cased headers. */
interface RawHttpResponse {
  status: number;
  body: string;
  headers: Record<string, string>;
}

/**
 * One raw HTTP request with full control over headers and body — used for
 * the endpoint contract tests, which must send content types, Origin
 * headers and oversized bodies no browser produces. Without `chunked` the
 * declared Content-Length travels with the body, like a browser's fetch;
 * with `chunked` no Content-Length is sent, so Node streams the body with
 * Transfer-Encoding: chunked and the server's cap must apply mid-stream.
 */
function rawRequest(
  baseUrl: string,
  options: {
    method?: string;
    path?: string;
    headers?: Record<string, string>;
    body?: string;
    chunked?: boolean;
  } = {},
): Promise<RawHttpResponse> {
  return new Promise((resolve, reject) => {
    const headers: Record<string, string> = { ...options.headers };
    if (
      options.body !== undefined &&
      !options.chunked &&
      headers["content-length"] === undefined
    ) {
      headers["content-length"] = String(Buffer.byteLength(options.body));
    }
    const request = nodeHttpRequest(
      new URL(options.path ?? "/", baseUrl),
      // A dedicated connection per probe: the contract tests deliberately
      // send inconsistent requests (a declared Content-Length the body
      // never matches), and a pooled keep-alive socket would carry that
      // broken state into the next probe.
      { method: options.method ?? "POST", headers, agent: false },
      (response) => {
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) => chunks.push(chunk));
        response.on("error", reject);
        response.on("end", () => {
          const lowercased: Record<string, string> = {};
          for (const [name, value] of Object.entries(response.headers)) {
            if (value === undefined) {
              continue;
            }
            lowercased[name.toLowerCase()] = Array.isArray(value)
              ? value.join(", ")
              : value;
          }
          resolve({
            status: response.statusCode ?? 0,
            body: Buffer.concat(chunks).toString("utf8"),
            headers: lowercased,
          });
        });
      },
    );
    request.setTimeout(20_000, () => {
      request.destroy(new Error("raw request timed out"));
    });
    request.on("error", reject);
    request.end(options.body);
  });
}

/** Asserts a generic endpoint error body: exactly the code, nothing else. */
function expectJsonError(response: RawHttpResponse, code: string): void {
  expect(response.body).toBe(JSON.stringify({ error: code }));
  expect(response.headers["cache-control"]).toBe("no-store");
}

/** The body part of a captured RFC 822 message (headers, blank line, body). */
function bodyOf(messageData: string): string {
  const parts = messageData.split(/\r\n\r\n/);
  expect(
    parts.length,
    "the message must have a body part",
  ).toBeGreaterThanOrEqual(2);
  return parts.slice(1).join("\r\n\r\n");
}

/**
 * Decodes a quoted-printable body: nodemailer's default text encoding.
 * Soft line breaks ("=" before a line ending) disappear, "=XX" hex octets
 * become their characters. Enough for the plain bodies this endpoint
 * produces — no attachments, no HTML.
 */
function decodeQuotedPrintable(input: string): string {
  return input
    .replace(/=\r?\n/g, "")
    .replace(/=([0-9A-Fa-f]{2})/g, (_match, hex: string) =>
      String.fromCharCode(parseInt(hex, 16)),
    );
}

/**
 * Everything the real-send tests need: a second, fully configured server
 * instance (dist/server/entry.mjs), the synthetic SMTP server capturing its
 * mail, the throwaway certificate set, and the synthetic SMTP credentials
 * injected into both (never inherited from the environment). Worker-scoped:
 * one rig per Playwright worker, so the two projects never share throttle
 * state.
 */
interface ContactRig {
  certs: TestCertificates;
  smtp: SyntheticSmtp;
  smtpPort: number;
  server: ConfiguredServer;
  credentials: SyntheticCredentials;
  baseUrl: string;
}

// No new test-scoped fixture, one new worker-scoped fixture (the second
// type parameter of extend).
const test = base.extend<object, { contactRig: ContactRig }>({
  contactRig: [
    // The rig needs no other fixture: certificates, SMTP server and the
    // configured instance are all spawned from scratch. Playwright's
    // runtime requires the empty destructuring pattern as the first
    // parameter; the rig uses nothing from it.
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const certs = generateTestCertificates();
      const smtpPort = await reservePort();
      // Runtime-only synthetic SMTP credentials: a synthetic user plus a
      // random token generated fresh for this run. They are injected
      // explicitly into both the synthetic server (which accepts exactly
      // them) and the configured server; the developer's environment is
      // never consulted, so inherited real credentials cannot leak into
      // the tests.
      const credentials: SyntheticCredentials = {
        user: "synthetic-e2e-user",
        pass: randomBytes(24).toString("hex"),
      };
      const smtp = await startSyntheticSmtp(certs, smtpPort, credentials);
      const server = await startConfiguredServer({
        smtpPort,
        caCertPath: certs.caCertPath,
        from: E2E_SMTP_FROM,
        to: E2E_SMTP_TO,
        user: credentials.user,
        pass: credentials.pass,
      });
      try {
        await use({
          certs,
          smtp,
          smtpPort,
          server,
          credentials,
          baseUrl: `http://127.0.0.1:${server.port}`,
        });
      } finally {
        await server.stop();
        await smtp.stop();
        removeTestCertificates(certs.dir);
      }
    },
    { scope: "worker" },
  ],
});

// Independent literals for the tracked internal support entry. Hardcoded
// here — deliberately never imported from src/lib/support.ts — so a
// regression in the shared constant fails these tests instead of silently
// following the code under test. The header heart and the footer link both
// navigate to this exact href.
const TRACKED_SUPPORT_HREF = "/support?client_reference_id=landing_celticbytes";
const TRACKED_SUPPORT_QUERY = "?client_reference_id=landing_celticbytes";
const TRACKED_SUPPORT_SOURCE = "landing_celticbytes";

// The invariant displayed brand of the cb-skills product: the same exact
// string on the home card, its carousel dot, the Software menu entry, the
// page H1 and — through it — the browser title, in every language. The
// repository slug ("cb-skills", the URLs and the install commands) is a
// separate invariant and stays untouched.
const CB_SKILLS_BRAND = "Celticbytes skills";

// Structural checks shared by the two Opencode plugin pages: exactly one
// brand link to the official site, sitting inside the first description
// paragraph (later brand mentions stay plain text because this is the only
// brand anchor), no anchors in any heading, exactly one external repository
// CTA, and no "TUI" or old mixed brand casing in the visible copy. All
// assertions are text/href based — no external browsing happens.
async function expectPluginPageChrome(page: Page, descriptionSelector: string) {
  const main = page.locator("main");
  const brand = main.locator('a[href="https://opencode.ai/"]');
  await expect(brand).toHaveCount(1);
  await expect(brand).toHaveText("Opencode");
  const firstParagraph = page.locator(`${descriptionSelector} p`).first();
  await expect(
    firstParagraph.locator('a[href="https://opencode.ai/"]'),
  ).toHaveCount(1);
  await expect(main.locator("h1 a, h2 a, h3 a, h4 a, h5 a, h6 a")).toHaveCount(
    0,
  );
  await expect(main.locator('a[href^="https://github.com/"]')).toHaveCount(1);
  await expect(main).not.toContainText(/\bTUI\b/);
  await expect(main).not.toContainText("OpenCode");
}

/** Escape literal text for use inside a RegExp. */
function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Product card links inside the content. The cards carry no aria-label:
 * their accessible name is derived from the visible text in document
 * order, so it starts with the product name and can be required to
 * include further visible strings (tagline, CTA). The aria-hidden clones
 * stay out of the a11y tree, so exactly one link matches per product.
 * Scoped to main so navigation links can never collide with product names.
 */
function productCardLink(page: Page, name: string, includes: string[] = []) {
  const lookaheads = includes
    .map((text) => `(?=.*${escapeRegExp(text)})`)
    .join("");
  return page.locator("main").getByRole("link", {
    name: new RegExp(`^${escapeRegExp(name)}${lookaheads}`),
  });
}

/**
 * Contrast helpers over computed CSS colors ("rgb(r, g, b)" /
 * "rgba(r, g, b, a)"): they turn the actually rendered colors into WCAG
 * ratios, so assertions check real pixels rather than the tokens a rule
 * happens to reference.
 */
function parseComputedColor(
  color: string,
): [red: number, green: number, blue: number, alpha: number] | null {
  const match = color.match(
    /^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/,
  );
  if (!match) return null;
  return [
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
    match[4] === undefined ? 1 : Number(match[4]),
  ];
}

function relativeLuminance([red, green, blue]: [
  number,
  number,
  number,
  number,
]): number {
  const channel = (value: number) => {
    const s = value / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return (
    0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue)
  );
}

/** WCAG 2.x contrast ratio (1–21) between two computed colors. */
function contrastRatio(foreground: string, background: string): number {
  const fg = parseComputedColor(foreground);
  const bg = parseComputedColor(background);
  if (!fg || !bg) {
    throw new Error(
      `cannot parse colors for contrast: "${foreground}" / "${background}"`,
    );
  }
  const [lighter, darker] =
    relativeLuminance(fg) > relativeLuminance(bg) ? [fg, bg] : [bg, fg];
  return (
    (relativeLuminance(lighter) + 0.05) / (relativeLuminance(darker) + 0.05)
  );
}

for (const language of supportedLanguages) {
  test(`translates FAQ into ${language.code} and restores it on reload`, async ({
    page,
  }) => {
    const dictionary = translations[language.code];
    await page.goto("/faq");
    await page.locator(".lang-switcher__btn").click();
    await page.locator(`[data-lang="${language.code}"]`).click();

    await expect(page.locator("html")).toHaveAttribute("lang", language.code);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      dictionary.faq.title,
    );
    await expect(page.locator(".faq__toc")).toHaveAttribute(
      "aria-label",
      dictionary.faq.toc,
    );
    // The trigger keeps the visible code first in its accessible name.
    await expect(page.locator(".lang-switcher__btn")).toHaveAttribute(
      "aria-label",
      formatLanguageLabel(language.label, dictionary.nav.language),
    );
    await expect(page.locator(".faq__back svg")).toHaveCount(1);
    // The meta description switches to the FAQ's own localized summary,
    // not to the generic site description.
    const descriptionMeta = page.locator('meta[name="description"]');
    await expect(descriptionMeta).toHaveAttribute(
      "content",
      dictionary.meta.pageDescriptions.faq,
    );

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", language.code);
    // The persisted choice restores the same page-specific description.
    await expect(descriptionMeta).toHaveAttribute(
      "content",
      dictionary.meta.pageDescriptions.faq,
    );
    await expect(page.locator(".faq__back span")).toHaveText(
      dictionary.faq.backToIndex,
    );
    await expect(page.locator(".faq__back svg")).toHaveCount(1);
  });
}

test("FAQ index and back links use native hash navigation and focus their targets", async ({
  page,
}) => {
  // Instant scrolling keeps the assertions deterministic; the global rule
  // already respects reduced motion.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/faq");
  const dictionary = translations[DEFAULT_LANGUAGE];

  // Every question id sits on its heading: the TOC targets are H3 elements
  // (tabindex -1: focusable by the browser, no extra tab stop) and the
  // #top anchor is the page heading. The hash values are unchanged.
  const structure = await page.evaluate(() => {
    const links = Array.from(
      document.querySelectorAll<HTMLAnchorElement>(".faq__toc a"),
    );
    return {
      topTag: document.getElementById("top")?.tagName,
      questions: links.map((link) => {
        const target = document.querySelector(link.hash);
        return {
          hash: link.hash,
          tag: target?.tagName,
          tabindex: target?.getAttribute("tabindex"),
        };
      }),
    };
  });
  expect(structure.topTag).toBe("H1");
  expect(structure.questions.length).toBeGreaterThan(0);
  for (const question of structure.questions) {
    expect(question.tag, `target of ${question.hash}`).toBe("H3");
    expect(question.tabindex, `target of ${question.hash}`).toBe("-1");
  }

  const firstLink = page.locator(".faq__toc a").first();
  const firstHash = (await firstLink.getAttribute("href"))!;
  const firstHeading = page.locator(`h3${firstHash}`);
  await expect(firstHeading).toHaveText((await firstLink.textContent())!);

  // Keyboard activation performs the native navigation: the URL gains the
  // fragment and the browser focuses the target heading.
  await firstLink.focus();
  await firstLink.press("Enter");
  await expect(page).toHaveURL(
    (url) =>
      url.hash === firstHash && url.pathname.replace(/\/$/, "") === "/faq",
  );
  await expect(firstHeading).toBeFocused();

  // The back link navigates natively to #top as well: the URL points at it
  // and the page heading receives focus.
  const back = page.locator(".faq__back");
  await back.focus();
  await back.press("Enter");
  await expect(page).toHaveURL(/#top$/);
  const topHeading = page.locator("h1#top");
  await expect(topHeading).toBeFocused();
  await expect(topHeading).toHaveText(dictionary.faq.title);

  // The focused heading is not a tab stop: the next Tab continues at the
  // first TOC link instead of restarting at the top of the document.
  await page.keyboard.press("Tab");
  await expect(firstLink).toBeFocused();
});

for (const stored of ["constructor", "toString", "__proto__", "xx"]) {
  test(`ignores invalid persisted language ${stored}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript((value) => {
      localStorage.setItem("celticbytes.lang", value);
    }, stored);
    await page.goto("/faq");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      translations[DEFAULT_LANGUAGE].faq.title,
    );
    await page.locator(".lang-switcher__btn").click();
    await expect(page.locator(".lang-switcher__menu")).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute(
      "lang",
      DEFAULT_LANGUAGE,
    );
    expect(errors).toEqual([]);
  });
}

// Browser language preferences simulated before the page scripts run, so the
// detection tests drive the browser input with explicit, ordered values
// regardless of the host machine's locale.
type BrowserPreferences = {
  /** Replacement for navigator.languages; omitted means "unavailable". */
  languages?: string[];
  /** Replacement for navigator.language. */
  language?: string;
  /** Makes reading the preferences throw instead of returning a value. */
  throwOnRead?: boolean;
};

async function applyBrowserPreferences(
  page: Page,
  preferences: BrowserPreferences,
): Promise<void> {
  await page.addInitScript((config: BrowserPreferences) => {
    const define = (name: string, value: unknown): void => {
      Object.defineProperty(navigator, name, {
        get: () => {
          if (config.throwOnRead) {
            throw new Error("browser preferences unavailable");
          }
          return value;
        },
        configurable: true,
      });
    };
    define("languages", config.languages);
    define("language", config.language);
  }, preferences);
}

test("detects browser language when no choice is stored", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // Ordered browser preferences: the first is unsupported and the next is a
  // supported regional tag with mixed case, so the second one must win.
  await applyBrowserPreferences(page, {
    languages: ["pt-BR", "ES-mx", "fr-CA"],
  });
  await page.goto("/faq");

  const dictionary = translations["es"];
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    dictionary.faq.title,
  );
  // Browser detection formats the trigger name the same way: code first.
  await expect(page.locator(".lang-switcher__btn")).toHaveAttribute(
    "aria-label",
    formatLanguageLabel("ES", dictionary.nav.language),
  );
  await expect(page.locator(".lang-switcher__code")).toHaveText("ES");
  await expect(page.locator('[data-lang="es"]')).toHaveAttribute(
    "aria-selected",
    "true",
  );
  // The nested FAQ icon survives the automatic switch.
  await expect(page.locator(".faq__back svg")).toHaveCount(1);
  // Automatic detection also applies the FAQ's own localized summary.
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    dictionary.meta.pageDescriptions.faq,
  );
  // Automatic detection never persists; only an explicit choice does.
  expect(
    await page.evaluate(() => localStorage.getItem("celticbytes.lang")),
  ).toBeNull();
  expect(errors).toEqual([]);
});

test("falls back to browser detection when the stored language is invalid", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem("celticbytes.lang", "xx");
  });
  await applyBrowserPreferences(page, { languages: ["es-MX"] });
  await page.goto("/faq");
  const dictionary = translations["es"];
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    dictionary.faq.title,
  );
});

// Proportional fallback coverage: each case simulates the browser language
// preferences and expects the resulting language without page errors. The
// English cases intentionally keep the untouched static default HTML; opening
// the selector afterwards proves the scripts ran and it remains functional.
const browserLanguageFallbacks: Array<{
  name: string;
  preferences: BrowserPreferences;
  expected: Language;
}> = [
  {
    name: "falls back to navigator.language when the preference list is empty",
    preferences: { languages: [], language: "fr-CA" },
    expected: "fr",
  },
  {
    name: "falls back to navigator.language when the preference list is unavailable",
    preferences: { language: "de-DE" },
    expected: "de",
  },
  {
    name: "skips malformed entries and detects a later supported language",
    preferences: {
      languages: ["not a locale", "", "de-DE"],
      language: "de-DE",
    },
    expected: "de",
  },
  {
    name: "stays English when every browser preference is unsupported",
    preferences: { languages: ["pt-BR", "xx-YY"], language: "pt-BR" },
    expected: DEFAULT_LANGUAGE,
  },
  {
    name: "stays English when every browser preference is malformed",
    preferences: { languages: ["not a locale", ""], language: "not a locale" },
    expected: DEFAULT_LANGUAGE,
  },
  {
    name: "stays English without errors when browser preferences cannot be read",
    preferences: { throwOnRead: true },
    expected: DEFAULT_LANGUAGE,
  },
];

for (const fallback of browserLanguageFallbacks) {
  test(`${fallback.name}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await applyBrowserPreferences(page, fallback.preferences);
    await page.goto("/faq");
    await expect(page.locator("html")).toHaveAttribute(
      "lang",
      fallback.expected,
    );
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      translations[fallback.expected].faq.title,
    );
    await page.locator(".lang-switcher__btn").click();
    await expect(page.locator(".lang-switcher__menu")).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test("Software navigation is accessible and supports keyboard dismissal", async ({
  page,
}) => {
  await page.goto("/");
  const button = page.locator(".site-nav__toggle");
  const menu = page.locator(".site-nav__menu");
  const meovies = menu.getByRole("link", {
    name: translations[DEFAULT_LANGUAGE].nav.meovies,
  });
  const ducktor = menu.getByRole("link", {
    name: translations[DEFAULT_LANGUAGE].nav.ducktor,
  });
  const openaiUse = menu.getByRole("link", {
    name: translations[DEFAULT_LANGUAGE].openaiUse.title,
  });
  const systemResources = menu.getByRole("link", {
    name: translations[DEFAULT_LANGUAGE].systemResources.title,
  });
  const cbSkills = menu.getByRole("link", {
    // The exact displayed brand, invariant in every language.
    name: CB_SKILLS_BRAND,
  });
  await expect(button).toBeVisible();
  await button.click();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("link")).toHaveCount(5);
  await expect(meovies).toHaveCount(1);
  await expect(ducktor).toHaveCount(1);
  await expect(openaiUse).toHaveCount(1);
  await expect(systemResources).toHaveCount(1);
  await expect(cbSkills).toHaveCount(1);
  await button.press("Escape");
  await expect(menu).toBeHidden();
  await expect(button).toBeFocused();

  await button.press("ArrowDown");
  await expect(meovies).toBeFocused();
  await meovies.press("ArrowDown");
  await expect(ducktor).toBeFocused();
  await ducktor.press("ArrowDown");
  await expect(openaiUse).toBeFocused();
  await openaiUse.press("ArrowDown");
  await expect(systemResources).toBeFocused();
  await systemResources.press("ArrowDown");
  await expect(cbSkills).toBeFocused();
  await cbSkills.press("ArrowUp");
  await expect(systemResources).toBeFocused();
  await systemResources.press("ArrowUp");
  await expect(openaiUse).toBeFocused();
  await openaiUse.press("ArrowUp");
  await expect(ducktor).toBeFocused();
  await ducktor.press("ArrowUp");
  await expect(meovies).toBeFocused();
  // ArrowUp from the first entry wraps around to the last one, and End
  // follows the same order.
  await meovies.press("ArrowUp");
  await expect(cbSkills).toBeFocused();
  await cbSkills.press("Home");
  await expect(meovies).toBeFocused();
  await meovies.press("End");
  await expect(cbSkills).toBeFocused();

  // Sequential Tab walks the links in order without closing the menu,
  // Shift+Tab walks back, and Tab past the last entry leaves the menu and
  // dismisses it (the old per-link Tab handler closed it prematurely).
  await cbSkills.press("Home");
  await expect(meovies).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(ducktor).toBeFocused();
  await expect(menu).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(openaiUse).toBeFocused();
  await expect(menu).toBeVisible();
  await page.keyboard.press("Shift+Tab");
  await expect(ducktor).toBeFocused();
  await expect(menu).toBeVisible();
  await page.keyboard.press("End");
  await expect(cbSkills).toBeFocused();
  // Tab past the last entry moves to the next nav link and dismisses it.
  await page.keyboard.press("Tab");
  await expect(page.locator(".site-nav > a[href='/about']")).toBeFocused();
  await expect(menu).toBeHidden();
  await expect(button).toHaveAttribute("aria-expanded", "false");

  // Escape from an entry dismisses the menu and restores focus.
  await button.click();
  await expect(menu).toBeVisible();
  await cbSkills.press("Escape");
  await expect(menu).toBeHidden();
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await expect(button).toBeFocused();

  // Keyboard activation of the third, fourth and fifth entries reaches
  // their pages on desktop and mobile alike.
  await button.click();
  await openaiUse.press("Enter");
  await expect(page).toHaveURL(/\/openai-use\/?$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    translations[DEFAULT_LANGUAGE].openaiUse.title,
  );

  await page.goto("/");
  await button.click();
  await systemResources.press("Enter");
  await expect(page).toHaveURL(/\/system-resources\/?$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    translations[DEFAULT_LANGUAGE].systemResources.title,
  );

  await page.goto("/");
  await button.click();
  await cbSkills.press("Enter");
  await expect(page).toHaveURL(/\/cb-skills\/?$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    CB_SKILLS_BRAND,
  );

  await page.goto("/");
  await button.click();
  await meovies.click();
  await expect(page).toHaveURL(/\/meovies\/?$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    translations[DEFAULT_LANGUAGE].meovies.title,
  );
  const meoviesDictionary = translations[DEFAULT_LANGUAGE].meovies;

  // The opening sentence emphasizes free and no telemetry.
  const meoviesDescription = page.locator(".meovies__description");
  await expect(meoviesDescription.locator("strong")).toHaveCount(2);
  for (const word of [
    meoviesDictionary.description.free,
    meoviesDictionary.description.noTelemetry,
  ]) {
    await expect(
      meoviesDescription.getByText(word, { exact: true }),
    ).toHaveCount(1);
  }

  // The warning is the shared in-development ribbon (standalone mode):
  // the only role="status" in main, carrying the dictionary text.
  await expect(page.locator("main").getByRole("status")).toHaveText(
    meoviesDictionary.warning,
  );
  await expect(
    page.getByRole("heading", {
      level: 2,
      name: meoviesDictionary.downloadTitle,
    }),
  ).toBeVisible();
  await expect(page.locator(".meovies__unavailable-label")).toHaveText(
    meoviesDictionary.unavailable,
  );
  await expect(page.locator(".meovies__logo img")).toHaveAttribute(
    "src",
    "/assets/meovies.svg",
  );

  await page.goto("/");
  await button.click();
  await ducktor.click();
  await expect(page).toHaveURL(/\/ducktor\/?$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    translations[DEFAULT_LANGUAGE].ducktor.title,
  );
  const ducktorDictionary = translations[DEFAULT_LANGUAGE].ducktor;

  // The intro block emphasizes free, open source and offline (in that
  // order) and lists two short feature examples.
  const ducktorDescription = page.locator(".ducktor__description");
  const ducktorStrong = ducktorDescription.locator("strong");
  await expect(ducktorStrong).toHaveCount(3);
  await expect(ducktorStrong.nth(0)).toHaveText(
    ducktorDictionary.description.free,
  );
  await expect(ducktorStrong.nth(1)).toHaveText(
    ducktorDictionary.description.openSource,
  );
  await expect(ducktorStrong.nth(2)).toHaveText(
    ducktorDictionary.description.offline,
  );
  const ducktorExamples = ducktorDescription.locator("ul li");
  await expect(ducktorExamples).toHaveCount(
    ducktorDictionary.description.examples.length,
  );
  for (let i = 0; i < ducktorDictionary.description.examples.length; i++) {
    await expect(ducktorExamples.nth(i)).toHaveText(
      ducktorDictionary.description.examples[i],
    );
  }
  // The four paragraphs, in order; the second composes from the dictionary
  // segments (the emphasized words sit inside <strong> elements).
  const ducktorParagraphs = ducktorDescription.locator("p");
  await expect(ducktorParagraphs).toHaveCount(4);
  await expect(ducktorParagraphs.nth(0)).toHaveText(
    ducktorDictionary.description.intro,
  );
  await expect(ducktorParagraphs.nth(1)).toHaveText(
    [
      ducktorDictionary.description.freeLead,
      ducktorDictionary.description.free,
      ducktorDictionary.description.joinerFree,
      ducktorDictionary.description.openSource,
      ducktorDictionary.description.mid,
      ducktorDictionary.description.offline,
      ducktorDictionary.description.tail,
    ].join(""),
  );
  await expect(ducktorParagraphs.nth(2)).toHaveText(
    ducktorDictionary.description.featuresLead,
  );
  await expect(ducktorParagraphs.nth(3)).toHaveText(
    ducktorDictionary.description.closing,
  );

  for (const platform of ducktorDictionary.platforms) {
    for (const pkg of platform.packages) {
      const link = page.getByRole("link", { name: pkg.ariaLabel, exact: true });
      await expect(link).toHaveCount(1);
      await expect(link).toHaveText(pkg.label);
      await expect(link).toHaveAttribute(
        "href",
        /^https:\/\/github\.com\/Celtic-Bytes\/Ducktor\/releases\/download\//,
      );
    }
  }
  const source = page.getByRole("link", {
    name: translations[DEFAULT_LANGUAGE].pluginLinks.project,
    exact: true,
  });
  await expect(source).toHaveAttribute(
    "href",
    "https://github.com/Celtic-Bytes/Ducktor",
  );
  await expect(source.locator("img")).toHaveAttribute(
    "src",
    "/assets/github-mark.svg",
  );
  // Two screenshots, one per tab: the Translator tab, then the Spelling tab.
  const shotImages = page.locator(".ducktor__screenshot img");
  await expect(shotImages).toHaveCount(2);
  await expect(shotImages.nth(0)).toHaveAttribute(
    "src",
    "/assets/ducktor-translate.png",
  );
  await expect(shotImages.nth(1)).toHaveAttribute(
    "src",
    "/assets/ducktor-spellcheck.png",
  );
});

test("the skip link is the first tab stop and moves focus past the header", async ({
  page,
}) => {
  await page.goto("/");
  const skip = page.locator(".skip-link");
  await expect(skip).toHaveText(translations[DEFAULT_LANGUAGE].skip.target);

  // At rest the link sits above the viewport edge; the first Tab reveals it.
  const resting = (await skip.boundingBox())!;
  expect(
    resting.y + resting.height,
    "the skip link must stay out of sight at rest",
  ).toBeLessThanOrEqual(0);
  await page.keyboard.press("Tab");
  await expect(skip).toBeFocused();
  const shown = (await skip.boundingBox())!;
  expect(
    shown.y,
    "the focused skip link must be on screen",
  ).toBeGreaterThanOrEqual(0);
  expect(shown.height).toBeGreaterThan(0);

  // Enter moves focus to the main region, and the next Tab continues inside
  // the content instead of back in the header.
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
  await page.keyboard.press("Tab");
  const insideMain = await page.evaluate(
    () =>
      document.querySelector("main")!.contains(document.activeElement) &&
      !document.querySelector("header")!.contains(document.activeElement),
  );
  expect(insideMain, "Tab after the skip link must stay past the header").toBe(
    true,
  );
});

test("every route carries its own localized page title", async ({
  page,
  request,
}) => {
  // Static English titles and descriptions: the home keeps the site meta
  // title and description, every other route renders "Page | celticbytes"
  // with its own page-specific summary.
  const english: Array<[string, string, string]> = [
    ["/", en.meta.title, en.meta.description],
    [
      "/about",
      formatPageTitle(en.footer.about),
      en.meta.pageDescriptions.about,
    ],
    [
      "/contact",
      formatPageTitle(en.footer.contact),
      en.meta.pageDescriptions.contact,
    ],
    ["/faq", formatPageTitle(en.faq.title), en.meta.pageDescriptions.faq],
    [
      "/meovies",
      formatPageTitle(en.meovies.title),
      en.meta.pageDescriptions.meovies,
    ],
    [
      "/ducktor",
      formatPageTitle(en.ducktor.title),
      en.meta.pageDescriptions.ducktor,
    ],
    [
      "/cb-skills",
      formatPageTitle(en.cbSkills.title),
      en.meta.pageDescriptions.cbSkills,
    ],
    [
      "/openai-use",
      formatPageTitle(en.openaiUse.title),
      en.meta.pageDescriptions.openaiUse,
    ],
    [
      "/system-resources",
      formatPageTitle(en.systemResources.title),
      en.meta.pageDescriptions.systemResources,
    ],
    [
      "/support",
      formatPageTitle(en.support.title),
      en.meta.pageDescriptions.support,
    ],
  ];

  // Every route must describe itself: all expected descriptions are
  // nonempty and pairwise distinct, so no two pages share one summary.
  const descriptions = english.map(([, , description]) => description);
  for (const description of descriptions) {
    expect(
      description.trim().length,
      "a route description must not be empty",
    ).toBeGreaterThan(0);
  }
  expect(
    new Set(descriptions).size,
    "every route needs its own distinct description",
  ).toBe(descriptions.length);

  for (const [url, title, description] of english) {
    // The raw HTML already carries the initial title and the page-specific
    // description before any JavaScript runs: the static render resolves
    // them from the initial dictionary, never from the mutable runtime
    // language. The browser's DOMParser decodes the entities of the fetched
    // text without executing the response's scripts.
    const html = await (await request.get(url)).text();
    const parsed = await page.evaluate((raw) => {
      const doc = new DOMParser().parseFromString(raw, "text/html");
      return {
        titles: Array.from(doc.querySelectorAll("title")).map(
          (title) => title.textContent ?? "",
        ),
        descriptions: Array.from(
          doc.querySelectorAll('meta[name="description"]'),
        ).map((meta) => meta.getAttribute("content")),
      };
    }, html);
    expect(parsed.titles, `exactly one initial <title> on ${url}`).toEqual([
      title,
    ]);
    expect(
      parsed.descriptions,
      `exactly one initial description on ${url}`,
    ).toEqual([description]);
    // The live page keeps the same initial English metadata.
    await page.goto(url);
    await expect(page).toHaveTitle(title);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      description,
    );
  }

  // A manual choice localizes the title and the description, the home keeps
  // its meta title and description, and the choice survives other routes
  // and reloads.
  const descriptionMeta = page.locator('meta[name="description"]');
  await page.goto("/faq");
  await page.locator(".lang-switcher__btn").click();
  await page.locator('[data-lang="es"]').click();
  await expect(page).toHaveTitle(formatPageTitle(es.faq.title));
  await expect(descriptionMeta).toHaveAttribute(
    "content",
    es.meta.pageDescriptions.faq,
  );
  await page.goto("/");
  await expect(page).toHaveTitle(es.meta.title);
  await expect(descriptionMeta).toHaveAttribute("content", es.meta.description);
  await page.goto("/about");
  await expect(page).toHaveTitle(formatPageTitle(es.footer.about));
  await expect(descriptionMeta).toHaveAttribute(
    "content",
    es.meta.pageDescriptions.about,
  );
  await page.reload();
  await expect(page).toHaveTitle(formatPageTitle(es.footer.about));
  await expect(descriptionMeta).toHaveAttribute(
    "content",
    es.meta.pageDescriptions.about,
  );
  // The cb-skills route follows the same pattern: its own page-specific
  // summary in the live language, never the home description.
  await page.goto("/cb-skills");
  await expect(page).toHaveTitle(formatPageTitle(es.cbSkills.title));
  await expect(descriptionMeta).toHaveAttribute(
    "content",
    es.meta.pageDescriptions.cbSkills,
  );
});

test("the narrow header stacks the brand above the nav without reordering focus", async ({
  page,
}) => {
  await page.goto("/");
  const brand = (await page.locator(".site-header__brand").boundingBox())!;
  const nav = (await page.locator(".site-nav").boundingBox())!;
  const actions = (await page.locator(".site-header__actions").boundingBox())!;
  const isNarrow = (page.viewportSize()?.width ?? 0) <= 640;

  if (isNarrow) {
    // The brand owns the full first row and the nav follows below it, so the
    // tab order (brand → nav → actions) matches the visual order.
    expect(nav.y, "the nav must sit below the brand").toBeGreaterThanOrEqual(
      brand.y + brand.height - 1,
    );
    // The actions never float on the brand row above the nav (the old CSS
    // order jumped focus upward); they share the nav row on the right or
    // wrap to a row of their own below it.
    expect(
      actions.y,
      "the actions must not sit on the brand row above the nav",
    ).toBeGreaterThanOrEqual(brand.y + brand.height - 1);
    if (actions.y < nav.y + nav.height) {
      expect(actions.x).toBeGreaterThan(nav.x + nav.width);
    }
  } else {
    // Desktop keeps brand, nav and actions on a single row.
    expect(Math.abs(actions.y - nav.y)).toBeLessThan(nav.height);
    expect(actions.x).toBeGreaterThan(nav.x + nav.width);
  }
});

test("the narrow Software menu clears the header actions at 320 px", async ({
  page,
}) => {
  // The audit trigger: the narrowest realistic phone width, a content
  // page, settled language and font metrics, then the menu opened with
  // the keyboard. At 320 px the header container wraps the actions onto
  // a row of their own below the nav, and the Software popover used to
  // anchor to the individual trigger, so its open menu covered the theme
  // and language buttons.
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/cb-skills");
  // The wrapped rows depend on the rendered text metrics: settle the
  // font loading before measuring, like the audit did.
  await page.evaluate(() => document.fonts.ready.then(() => undefined));

  const toggle = page.locator(".site-nav__toggle");
  const menu = page.locator(".site-nav__menu");
  const supportLink = page.locator(".site-header__support");
  const themeButton = page.locator(".theme-toggle__btn");
  const langButton = page.locator(".lang-switcher__btn");

  await toggle.focus();
  await toggle.press("ArrowDown");
  await expect(menu).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");

  // Geometry proof: the open menu must not intersect any header action —
  // the support heart included — no matter which row the actions wrapped
  // onto.
  const menuBox = (await menu.boundingBox())!;
  for (const [name, button] of [
    ["support heart", supportLink],
    ["theme", themeButton],
    ["language", langButton],
  ] as const) {
    const box = (await button.boundingBox())!;
    const intersects =
      menuBox.x < box.x + box.width &&
      menuBox.x + menuBox.width > box.x &&
      menuBox.y < box.y + box.height &&
      menuBox.y + menuBox.height > box.y;
    expect(
      intersects,
      `the open menu must sit clear of the ${name} button`,
    ).toBe(false);
  }

  // Hit-test proof: the centre of each action must hit the button itself
  // (or a descendant inside it), not the open menu overlapping it.
  const hits = await page.evaluate(() => {
    const probe = (selector: string): { hitsSelf: boolean; top: string } => {
      const el = document.querySelector(selector)!;
      const rect = el.getBoundingClientRect();
      const top = document.elementFromPoint(
        rect.x + rect.width / 2,
        rect.y + rect.height / 2,
      );
      return {
        hitsSelf: el === top || el.contains(top),
        top: top === null ? "none" : top.className || top.tagName,
      };
    };
    return {
      support: probe(".site-header__support"),
      theme: probe(".theme-toggle__btn"),
      lang: probe(".lang-switcher__btn"),
    };
  });
  expect(
    hits.support.hitsSelf,
    `the support heart must stay hittable (top element: ${hits.support.top})`,
  ).toBe(true);
  expect(
    hits.theme.hitsSelf,
    `the theme button must stay hittable (top element: ${hits.theme.top})`,
  ).toBe(true);
  expect(
    hits.lang.hitsSelf,
    `the language button must stay hittable (top element: ${hits.lang.top})`,
  ).toBe(true);

  // The menu links stay fully usable at this width: ArrowDown focused
  // the first entry, End jumps to the last one and Escape dismisses the
  // menu with focus back on the toggle (the full keyboard matrix is
  // covered by the Software navigation test).
  await expect(menu.locator("a").first()).toBeFocused();
  await page.keyboard.press("End");
  await expect(menu.locator("a").last()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toBeFocused();

  // A real click on the theme toggle works while the menu state is
  // live: the theme applies and the outside-click handler dismisses the
  // menu (reopened here through the toggle itself).
  await toggle.click();
  await expect(menu).toBeVisible();
  const themeBefore = await page.locator("html").getAttribute("data-theme");
  await themeButton.click();
  await expect(menu).toBeHidden();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  // The fresh test context stores no theme yet, so the attribute starts
  // absent (the CSS default is dark) and the click applies one; with a
  // stored theme it would flip to the other value.
  const themeAfter = await page.locator("html").getAttribute("data-theme");
  expect(
    themeAfter,
    `the theme click must apply a theme (was "${themeBefore}", now "${themeAfter}")`,
  ).not.toBe(themeBefore);
});

test("back to top follows scroll progress, language and keyboard focus", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/ducktor");
  const button = page.locator(".back-to-top");
  await expect(button).toBeHidden();
  await page.evaluate(() => window.scrollTo(0, 10));
  await expect(button).toBeVisible();
  await expect(button).toHaveAccessibleName("Back to top");
  await page.locator(".lang-switcher__btn").click();
  await page.locator('[data-lang="es"]').click();
  await page.goto("/system-resources");
  await page.evaluate(() =>
    window.scrollTo(0, document.documentElement.scrollHeight),
  );
  await expect(button).toHaveAccessibleName("Volver arriba");
  await expect(button.locator("circle.back-to-top__progress")).toHaveCSS(
    "stroke-dashoffset",
    "0px",
  );
  await button.press("Enter");
  await expect(button).toBeHidden();
  await expect(page.locator("main")).toBeFocused();
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page.evaluate(() => window.scrollTo(0, 100));
  await button.locator("svg").click();
  await expect(button).toBeHidden();
  await page.setViewportSize({ width: 1440, height: 6000 });
  await page.evaluate(() => window.scrollTo(0, 100));
  await expect(button).toBeHidden();
});

test("centered product actions leave the back-to-top button clear", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const product of [
    "ducktor",
    "openai-use",
    "system-resources",
    "cb-skills",
  ]) {
    await page.goto(`/${product}`);
    const region = page.locator(
      `.${product}__${product === "ducktor" ? "downloads" : "install"}`,
    );
    await expect(region.locator("h2")).toHaveCSS("text-align", "center");
    if (product !== "ducktor") {
      for (const block of await region.locator("h3, p, pre").all()) {
        await expect(block).toHaveCSS("text-align", "center");
      }
    }
    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    );
    await expect(page.locator(".back-to-top")).toBeVisible();
    const geometry = await region.evaluate((section) => {
      const button = document
        .querySelector(".back-to-top")!
        .getBoundingClientRect();
      const action = section
        .querySelector(":scope > a")!
        .getBoundingClientRect();
      // The reserved scrollbar gutter is outside the centered section.
      const bounds = section.getBoundingClientRect();
      return {
        offset: Math.abs(
          action.left + action.right - bounds.left - bounds.right,
        ),
        width: action.width,
        clear: Array.from(section.children).every(
          (child) => child.getBoundingClientRect().right <= button.left,
        ),
        footerBottom: document.querySelector("footer")!.getBoundingClientRect()
          .bottom,
      };
    });
    expect(geometry.offset).toBeLessThan(2);
    expect(geometry.width).toBeLessThan(500);
    expect(geometry.clear).toBe(true);
    expect(geometry.footerBottom).toBeCloseTo(page.viewportSize()!.height, 0);
  }
});

test("Ducktor notices sit above the download heading in both themes", async ({
  page,
}) => {
  await page.goto("/ducktor");
  const dictionary = translations[DEFAULT_LANGUAGE];

  // Two static notices, models first then alpha, grouped directly above the
  // download heading inside the same region.
  const downloads = page.locator(".ducktor__downloads");
  const regionChildren = downloads.locator("> *");
  await expect(regionChildren).toHaveCount(4);
  await expect(regionChildren.nth(0)).toHaveClass("ducktor__notices");
  await expect(regionChildren.nth(1)).toHaveClass("ducktor__downloads-title");

  const notices = page.locator(".ducktor__notices .notice");
  await expect(notices).toHaveCount(2);
  await expect(notices.nth(0)).toBeVisible();
  await expect(notices.nth(1)).toBeVisible();
  await expect(notices.nth(0).locator(".notice__title")).toHaveText(
    dictionary.ducktor.notices.models.title,
  );
  await expect(notices.nth(0).locator(".notice__text")).toHaveText(
    dictionary.ducktor.notices.models.text,
  );
  await expect(notices.nth(1).locator(".notice__title")).toHaveText(
    dictionary.ducktor.notices.alpha.title,
  );
  // The alpha notice reuses the shared status note as its message.
  await expect(notices.nth(1).locator(".notice__text")).toHaveText(
    dictionary.ducktor.status,
  );

  // The old standalone status paragraph is gone: exactly one alpha note.
  await expect(page.locator(".ducktor__status")).toHaveCount(0);
  await expect(
    page.locator(".notice__text", { hasText: dictionary.ducktor.status }),
  ).toHaveCount(1);

  // Side-rule panel styling: a 4 px accent rule on the leading edge and a
  // light accent tint as the surface.
  await expect(notices.nth(0)).toHaveCSS("border-left-width", "4px");
  await expect(notices.nth(0)).toHaveCSS(
    "border-left-color",
    "rgb(210, 169, 60)",
  );
  await expect(notices.nth(0)).toHaveCSS(
    "background-color",
    // color-mix() is serialized by Chromium in color(srgb ...) syntax.
    "color(srgb 0.823529 0.662745 0.235294 / 0.08)",
  );

  // The decorative icons live outside the translated text.
  await expect(notices.locator(".notice__icon svg")).toHaveCount(2);

  // No horizontal overflow at the current viewport.
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true);

  // Live translation into Spanish: the requested wording, hardcoded (not an
  // echo of the dictionary).
  await page.locator(".lang-switcher__btn").click();
  await page.locator('[data-lang="es"]').click();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(notices.nth(0).locator(".notice__title")).toHaveText(
    "Modelos de traducción",
  );
  await expect(notices.nth(0).locator(".notice__text")).toHaveText(
    "La calidad de las traducciones dependerá de los modelos que descargues. Con el paso del tiempo se irán actualizando las opciones para ofrecer modelos más potentes y precisos.",
  );
  await expect(notices.nth(1).locator(".notice__title")).toHaveText(
    "Versión alfa",
  );
  await expect(notices.nth(1).locator(".notice__text")).toHaveText(
    "Ducktor está en fase alfa: ha sido probado en Linux. Hay versiones para Windows y macOS, pero aún no están completamente probadas.",
  );

  // The markup and the icons survive the language switch, and the alpha
  // note is still exactly one.
  await expect(notices).toHaveCount(2);
  await expect(notices.locator(".notice__icon svg")).toHaveCount(2);
  await expect(
    page.locator(".notice__text", { hasText: "completamente probadas" }),
  ).toHaveCount(1);

  // On narrow screens the two notices stack in a single column.
  const viewport = page.viewportSize();
  if (viewport && viewport.width < 760) {
    const first = await notices.nth(0).boundingBox();
    const second = await notices.nth(1).boundingBox();
    expect(first && second && Math.abs(first.x - second.x) < 1).toBe(true);
  }

  // Light theme in the same scenario: the rule keeps the accent color and
  // the tint stays visible on white.
  await page.locator(".theme-toggle__btn").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(notices.nth(0)).toHaveCSS(
    "border-left-color",
    "rgb(210, 169, 60)",
  );
  await expect(notices.nth(0)).toHaveCSS(
    "background-color",
    "color(srgb 0.823529 0.662745 0.235294 / 0.12)",
  );
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true);
});

test.describe("language selector over a conflicting browser language", () => {
  // The browser prefers Spain Spanish (es-ES) while nothing is stored:
  // detection must apply the site's es dictionary and open the menu on the
  // detected option, and an explicit English selection must win over the
  // browser locale on the next load.
  test.use({ locale: "es-ES" });

  test("supports keyboard selection and dismissal", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
    const button = page.locator(".lang-switcher__btn");
    const menu = page.locator(".lang-switcher__menu");
    await button.focus();
    await button.press("ArrowDown");
    // The menu opens with the detected option focused.
    await expect(page.locator('[data-lang="es"]')).toBeFocused();
    // The listbox keeps its translated label, the selection state and the
    // native language of each option; the trigger name carries the visible
    // code first and the translated purpose after it (WCAG 2.5.3).
    await expect(menu).toHaveAttribute(
      "aria-label",
      translations["es"].nav.language,
    );
    await expect(page.locator('[data-lang="es"]')).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.locator('[data-lang="en"]')).toHaveAttribute(
      "aria-selected",
      "false",
    );
    await expect(page.locator('[data-lang="es"]')).toHaveAttribute(
      "lang",
      "es",
    );
    await expect(page.locator('[data-lang="en"]')).toHaveAttribute(
      "lang",
      "en",
    );
    await expect(button).toHaveAttribute(
      "aria-label",
      formatLanguageLabel("ES", translations["es"].nav.language),
    );
    await page.keyboard.press("End");
    const lastLanguage = supportedLanguages[supportedLanguages.length - 1];
    await expect(
      page.locator(`[data-lang="${lastLanguage.code}"]`),
    ).toBeFocused();
    await page.keyboard.press("Home");
    await page.keyboard.press("Enter");
    await expect(menu).toBeHidden();
    await expect(button).toBeFocused();
    await expect(page.locator("html")).toHaveAttribute(
      "lang",
      supportedLanguages[0].code,
    );
    // The explicit English choice persists and survives a reload even though
    // the browser still prefers Spanish.
    expect(
      await page.evaluate(() => localStorage.getItem("celticbytes.lang")),
    ).toBe("en");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await button.press("Enter");
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(button).toBeFocused();
  });
});

test("home shows the product carousels with the app cards", async ({
  page,
}) => {
  await page.goto("/");
  const dictionary = translations[DEFAULT_LANGUAGE];

  await expect(
    page.getByRole("heading", { level: 2, name: dictionary.products.adsTitle }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      level: 2,
      name: dictionary.products.ossTitle,
    }),
  ).toBeVisible();

  // The card links carry no aria-label: their accessible names are derived
  // from the visible text, so each query is anchored on the product name
  // and requires the visible tagline and CTA inside the same name (WCAG
  // 2.5.3). The aria-hidden clones stay out of the a11y tree, so exactly
  // one link matches per product.
  const cardIncludes = (id: ProductId) => [
    dictionary.products[id].tagline,
    dictionary.products.seeDetails,
  ];
  // Meovies is under active development: its link's accessible name also
  // carries the status ribbon text while still starting with the name.
  const meovies = productCardLink(page, "Meovies", [
    ...cardIncludes("meovies"),
    dictionary.products.inDevelopment,
  ]);
  await expect(meovies).toHaveCount(1);
  await expect(meovies).toHaveAttribute("href", "/meovies");
  const ducktor = productCardLink(page, "Ducktor", cardIncludes("ducktor"));
  await expect(ducktor).toHaveCount(1);
  await expect(ducktor).toHaveAttribute("href", "/ducktor");
  // The plugin product names are proper nouns: the exact same string in
  // every language, and the carousel dots keep them as their labels.
  const openaiUse = productCardLink(
    page,
    "OpenAI Use (Opencode plugin)",
    cardIncludes("openaiUse"),
  );
  await expect(openaiUse).toHaveCount(1);
  await expect(openaiUse).toHaveAttribute("href", "/openai-use");
  await expect(openaiUse.locator(".product-card__tagline")).toHaveText(
    dictionary.products.openaiUse.tagline,
  );
  // The System Resources card sits right after the OpenAI Use one in the
  // same carousel; its name starts with the full page title.
  const systemResources = productCardLink(
    page,
    "System Resources (Opencode Plugin)",
    cardIncludes("systemResources"),
  );
  await expect(systemResources).toHaveCount(1);
  await expect(systemResources).toHaveAttribute("href", "/system-resources");
  await expect(systemResources.locator(".product-card__tagline")).toHaveText(
    dictionary.products.systemResources.tagline,
  );
  await expect(
    systemResources.locator(".product-card__shot img"),
  ).toHaveAttribute("src", "/assets/system-resources-sidepanel.png");
  // The cb-skills card sits last in the same carousel. Its displayed brand
  // is the invariant "Celticbytes skills" (the dots keep it as their
  // labels). It opts out of both the screenshot and the placeholder: a
  // masked Lucide silhouette replaces the plain logo image and the right
  // column is dropped entirely.
  const cbSkills = productCardLink(
    page,
    CB_SKILLS_BRAND,
    cardIncludes("cbSkills"),
  );
  await expect(cbSkills).toHaveCount(1);
  await expect(cbSkills).toHaveAttribute("href", "/cb-skills");
  await expect(cbSkills.locator(".product-card__tagline")).toHaveText(
    dictionary.products.cbSkills.tagline,
  );
  await expect(cbSkills).toHaveClass(/product-card--no-shot/);
  await expect(cbSkills.locator(".product-card__shot")).toHaveCount(0);
  await expect(cbSkills.locator(".product-card__logo img")).toHaveCount(0);
  await expect(cbSkills.locator(".product-card__logo-mask")).toHaveCount(1);
  await expect(cbSkills.locator(".product-card__logo-mask")).toHaveAttribute(
    "style",
    /mask-image: url\("\/assets\/brain-circuit\.svg"\)/,
  );
  const ossOrder = await page.evaluate(() => {
    const track = document.querySelectorAll<HTMLElement>(".carousel__track")[1];
    return Array.from(track.children)
      .filter((child) => child.getAttribute("aria-hidden") !== "true")
      .map((child) => child.getAttribute("href") ?? "");
  });
  expect(ossOrder.slice(-3)).toEqual([
    "/openai-use",
    "/system-resources",
    "/cb-skills",
  ]);

  // Count only the original cards: while a carousel overflows the viewport,
  // its script appends aria-hidden clones of the first cards to keep the
  // sliding window full.
  const cards = page.locator(".product-card:not([aria-hidden])");
  await expect(cards).toHaveCount(5);

  // Badge labels come from the dictionary.
  await expect(cards.locator(".badge--free")).toHaveCount(5);
  await expect(cards.locator(".badge--ads")).toHaveCount(1);
  await expect(cards.locator(".badge--oss")).toHaveCount(4);
  await expect(cards.locator(".badge--dev")).toHaveCount(3);
  await expect(cards.locator(".badge--dev")).toHaveText([
    dictionary.products.forDevelopers,
    dictionary.products.forDevelopers,
    dictionary.products.forDevelopers,
  ]);
  // Meovies is under active development: the old pink WIP badge is gone and
  // only its card carries the reusable in-development status ribbon, whose
  // text follows the language (the accessible-name query above already
  // required the status inside the link's name).
  await expect(cards.locator(".badge--wip")).toHaveCount(0);
  await expect(cards.locator(".product-card__development-status")).toHaveCount(
    1,
  );
  await expect(cards.locator(".product-card__development-status")).toHaveText(
    dictionary.products.inDevelopment,
  );

  // Ducktor, OpenAI Use and System Resources have screenshots; Meovies shows
  // the placeholder; the cb-skills card shows neither (masked logo only).
  await expect(cards.locator(".product-card__shot img")).toHaveCount(3);
  await expect(cards.locator(".product-card__shot--empty")).toHaveCount(1);

  // The OpenAI Use card stacks the two official Opencode logo files (one per
  // background) and shows the dark-theme file while the dark theme is active.
  const cardLogo = openaiUse.locator(".product-card__logo");
  await expect(cardLogo).toHaveClass(/product-card__logo--alt/);
  await expect(cardLogo.locator("img")).toHaveCount(2);
  await expect(
    cardLogo.locator(
      "img.product-card__logo-img:not(.product-card__logo-img--alt)",
    ),
  ).toHaveAttribute("src", "/assets/opencode-logo-transparent-dark.svg");
  await expect(
    cardLogo.locator("img.product-card__logo-img--alt"),
  ).toHaveAttribute("src", "/assets/opencode-logo-transparent-light.svg");
  await expect(
    cardLogo.locator("img.product-card__logo-img--alt"),
  ).toBeHidden();

  // While every card fits in the viewport the carousel stays static and
  // centered with its dots hidden; once the cards overflow, the dots appear
  // (one per card) and the track advances. Derive the case from the current
  // layout instead of assuming a fixed card count.
  const carousels = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>(".carousel")).map(
      (root) => {
        const viewport = root.querySelector<HTMLElement>(
          ".carousel__viewport",
        )!;
        const track = root.querySelector<HTMLElement>(".carousel__track")!;
        const dots = root.querySelector<HTMLElement>(".carousel__dots")!;
        const cardW = (
          track.firstElementChild as HTMLElement
        ).getBoundingClientRect().width;
        const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
        const n = dots.querySelectorAll<HTMLElement>(".carousel__dot").length;
        const total = cardW * n + gap * (n - 1);
        const vpRect = viewport.getBoundingClientRect();
        const trackRect = track.getBoundingClientRect();
        return {
          viewport: viewport.clientWidth,
          cardW,
          gap,
          n,
          total,
          fits: total <= viewport.clientWidth,
          // Real geometry, not the inline transform: a static track is
          // centered by the CSS auto inline margins and a moving one by the
          // script's transform, so the rendered position is what gets
          // asserted — the same measurement sampleTrack() takes.
          centerDelta:
            (trackRect.left + trackRect.right) / 2 -
            (vpRect.left + vpRect.right) / 2,
        };
      },
    ),
  );
  for (let i = 0; i < carousels.length; i++) {
    const c = carousels[i];
    const dotsGroup = page
      .locator(".carousel")
      .nth(i)
      .locator(".carousel__dots");
    if (c.fits) {
      await expect(dotsGroup).toBeHidden();
      expect(
        Math.abs(c.centerDelta),
        `static carousel ${i} center delta: ${c.centerDelta.toFixed(2)}px`,
      ).toBeLessThan(1);
      continue;
    }
    // Overflowing carousel: the dots appear (one per card). Selecting a dot
    // snaps that card to the anchor and marks the dot current.
    await expect(dotsGroup).toBeVisible();
    await expect(dotsGroup.locator(".carousel__dot")).toHaveCount(c.n);
    const firstDot = dotsGroup.locator(".carousel__dot").first();
    await firstDot.focus();
    await firstDot.press("Enter");
    await expect(firstDot).toHaveAttribute("aria-current", "true");
    // Card 0 snaps to the anchor: while the carousel overflows the anchor is
    // the viewport midpoint, so the snapped card centers in the viewport.
    const snapped = await page.evaluate((index) => {
      const root = document.querySelectorAll<HTMLElement>(".carousel")[index];
      const viewport = root.querySelector<HTMLElement>(".carousel__viewport")!;
      const track = root.querySelector<HTMLElement>(".carousel__track")!;
      const vpRect = viewport.getBoundingClientRect();
      const original = Array.from(track.children).find(
        (child) => !child.hasAttribute("aria-hidden"),
      ) as HTMLElement;
      const rect = original.getBoundingClientRect();
      return Math.abs(
        (rect.left + rect.right) / 2 - (vpRect.left + vpRect.right) / 2,
      );
    }, i);
    expect(snapped, `snapped card (carousel ${i})`).toBeLessThan(1);
  }
});

test("Meovies status ribbon: layout, contrast, icon, languages and navigation", async ({
  page,
}) => {
  // The mobile project narrows to 320 px so the compact stripe end caps
  // apply (the desktop project stays at 1280 px with the full-width caps).
  if ((page.viewportSize()?.width ?? 0) < 768) {
    await page.setViewportSize({ width: 320, height: 800 });
  }
  await page.goto("/");

  // The original Meovies card (the carousel's aria-hidden clones stay out)
  // and the shared ribbon component inside its placement wrapper.
  const meoviesCard = page.locator(
    "main a.product-card[href='/meovies']:not([aria-hidden])",
  );
  await expect(meoviesCard).toHaveCount(1);
  const ribbon = meoviesCard.locator(".development-ribbon");
  await expect(ribbon).toHaveCount(1);

  // The stripe end caps keep their authored width for the current viewport
  // (72 px, or 40 px at viewports of 420 px and below).
  const expectedCapWidth = (page.viewportSize()?.width ?? 0) <= 420 ? 40 : 72;

  // Shared style probe over the real rendered ribbon: computed ink and
  // yellow, stripe cap widths, stripe pattern and fade masks, and the
  // horizontal padding (never smaller than the caps, so long messages wrap
  // in the solid center instead of overpainting the stripes). Reused on
  // both surfaces, so the card and the page are compared against the same
  // real pixels rather than the tokens a rule happens to reference.
  const readRibbonStyle = (selector: string) =>
    page.evaluate((scope) => {
      const el = document.querySelector<HTMLElement>(scope)!;
      const style = getComputedStyle(el);
      const before = getComputedStyle(el, "::before");
      const after = getComputedStyle(el, "::after");
      return {
        color: style.color,
        background: style.backgroundColor,
        paddingLeft: parseFloat(style.paddingLeft),
        paddingRight: parseFloat(style.paddingRight),
        capBefore: parseFloat(before.width),
        capAfter: parseFloat(after.width),
        stripes: before.backgroundImage,
        maskBefore: before.maskImage,
        maskAfter: after.maskImage,
      };
    }, selector);

  // Card layout: the ribbon is the card's top row — flush inside the
  // border, spanning the full card width, above the logo/body/shot content.
  const layout = await page.evaluate(() => {
    const card = document.querySelector<HTMLAnchorElement>(
      "main a.product-card[href='/meovies']:not([aria-hidden])",
    )!;
    const ribbon = card.querySelector<HTMLElement>(".development-ribbon")!;
    const ribbonRect = ribbon.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const cardStyle = getComputedStyle(card);
    const borderLeft = parseFloat(cardStyle.borderLeftWidth);
    const borderTop = parseFloat(cardStyle.borderTopWidth);
    const contentTops = [
      ".product-card__logo",
      ".product-card__body",
      ".product-card__shot",
    ]
      .map((selector) => card.querySelector(selector))
      .filter((el): el is HTMLElement => el !== null)
      .map((el) => el.getBoundingClientRect().top);
    return {
      insetLeft: ribbonRect.left - (cardRect.left + borderLeft),
      insetTop: ribbonRect.top - (cardRect.top + borderTop),
      insetRight: cardRect.right - borderLeft - ribbonRect.right,
      fullWidth:
        Math.abs(ribbonRect.width - (cardRect.width - 2 * borderLeft)) < 1,
      aboveContent: ribbonRect.bottom <= Math.min(...contentTops) + 0.5,
    };
  });
  expect(Math.abs(layout.insetLeft), "ribbon flush left").toBeLessThan(1.5);
  expect(Math.abs(layout.insetTop), "ribbon flush top").toBeLessThan(1.5);
  expect(Math.abs(layout.insetRight), "ribbon flush right").toBeLessThan(1.5);
  expect(layout.fullWidth).toBe(true);
  expect(layout.aboveContent, "ribbon above the card content").toBe(true);

  // The home ribbon reads dark ink on the bright yellow, comfortably above
  // the 4.5:1 WCAG AA threshold for normal text. Fresh contexts carry no
  // stored theme: dark is the CSS default.
  const homeSelector =
    "main a.product-card[href='/meovies']:not([aria-hidden]) .development-ribbon";
  const homeRibbonDark = await readRibbonStyle(homeSelector);
  expect(homeRibbonDark.capBefore, "left stripe cap").toBe(expectedCapWidth);
  expect(homeRibbonDark.capAfter, "right stripe cap").toBe(expectedCapWidth);
  expect(homeRibbonDark.paddingLeft).toBeGreaterThanOrEqual(expectedCapWidth);
  expect(homeRibbonDark.paddingRight).toBeGreaterThanOrEqual(expectedCapWidth);
  // The stripe pattern and fade masks are actually applied (not "none").
  expect(homeRibbonDark.stripes, "stripe pattern applied").not.toBe("none");
  expect(homeRibbonDark.maskBefore, "left fade mask applied").not.toBe("none");
  expect(homeRibbonDark.maskAfter, "right fade mask applied").not.toBe("none");
  expect(
    contrastRatio(homeRibbonDark.color, homeRibbonDark.background),
    `home ribbon contrast: ${homeRibbonDark.color} on ${homeRibbonDark.background}`,
  ).toBeGreaterThanOrEqual(4.5);

  // The decorative icon: the vendored Lucide construction mark loads as an
  // image with an empty alt, and the ribbon holds no controls or tab stops.
  const icon = ribbon.locator("img.development-ribbon__icon");
  await expect(icon).toHaveAttribute("src", "/assets/construction.svg");
  await expect(icon).toHaveAttribute("alt", "");
  expect(
    await icon.evaluate((img) => {
      const image = img as HTMLImageElement;
      return image.complete && image.naturalWidth > 0;
    }),
    "construction.svg loaded",
  ).toBe(true);
  await expect(
    ribbon.locator("a, button, input, select, textarea, [tabindex]"),
  ).toHaveCount(0);

  // Same visual in the light theme: identical computed values, caps and
  // contrast (the tokens are theme-independent).
  await page.locator(".theme-toggle__btn").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  const homeRibbonLight = await readRibbonStyle(homeSelector);
  expect(homeRibbonLight.color, "ink identical in both themes").toBe(
    homeRibbonDark.color,
  );
  expect(homeRibbonLight.background, "yellow identical in both themes").toBe(
    homeRibbonDark.background,
  );
  expect(homeRibbonLight.capBefore).toBe(expectedCapWidth);
  expect(homeRibbonLight.capAfter).toBe(expectedCapWidth);
  expect(
    contrastRatio(homeRibbonLight.color, homeRibbonLight.background),
    `home ribbon light contrast`,
  ).toBeGreaterThanOrEqual(4.5);
  // Back to the default dark theme for the rest of the test.
  await page.locator(".theme-toggle__btn").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  // Every supported language updates the ribbon text; the decorative icon
  // and the status inside the accessible name survive the switches.
  for (const language of supportedLanguages) {
    await page.locator(".lang-switcher__btn").click();
    await page.locator(`[data-lang="${language.code}"]`).click();
    const dictionary = translations[language.code];
    await expect(page.locator("html")).toHaveAttribute("lang", language.code);
    await expect(ribbon.locator(".development-ribbon__text")).toHaveText(
      dictionary.products.inDevelopment,
    );
    await expect(icon, "icon survives the language switch").toHaveCount(1);
    await expect(
      productCardLink(page, "Meovies", [
        dictionary.products.seeDetails,
        dictionary.products.inDevelopment,
      ]),
    ).toHaveCount(1);
  }

  // A manual choice persists across reloads: Spanish (exact wording, not a
  // dictionary echo) survives on the card.
  await page.locator(".lang-switcher__btn").click();
  await page.locator('[data-lang="es"]').click();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(ribbon.locator(".development-ribbon__text")).toHaveText(
    "En desarrollo",
  );

  // The card navigates to its page with Enter (a focused card inside the
  // carousel is never lost, and the key event goes to the focused link).
  const meoviesLink = productCardLink(page, "Meovies", ["En desarrollo"]);
  await expect(meoviesLink).toHaveCount(1);
  await meoviesLink.focus();
  await meoviesLink.press("Enter");
  await page.waitForURL(/\/meovies$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  // The page carries the same shared ribbon in standalone mode: the only
  // role="status" in main, with the unchanged exact Spanish warning.
  const pageRibbon = page.locator("main .development-ribbon");
  await expect(pageRibbon).toHaveCount(1);
  await expect(page.locator("main").getByRole("status")).toHaveCount(1);
  await expect(pageRibbon).toHaveText(
    "En desarrollo — Meovies aún no está listo para el uso público.",
  );
  await expect(
    pageRibbon.locator("img.development-ribbon__icon"),
  ).toHaveAttribute("src", "/assets/construction.svg");

  // Live language switches on the page: the ribbon text follows the
  // dictionary and the icon survives. The loop ends with the longest
  // warning (German): it must stay inside the band with no page overflow.
  for (const language of supportedLanguages) {
    await page.locator(".lang-switcher__btn").click();
    await page.locator(`[data-lang="${language.code}"]`).click();
    await expect(page.locator("html")).toHaveAttribute("lang", language.code);
    await expect(pageRibbon.locator(".development-ribbon__text")).toHaveText(
      translations[language.code].meovies.warning,
    );
    await expect(
      pageRibbon.locator("img.development-ribbon__icon"),
    ).toHaveCount(1);
  }
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
    "no horizontal overflow with the longest warning",
  ).toBe(true);

  // The standalone ribbon matches the home ribbon at the same viewport
  // width in both themes: identical ink, yellow, padding, caps, stripe
  // pattern and fade masks (the same component drives both surfaces).
  const pageRibbonDark = await readRibbonStyle("main .development-ribbon");
  expect(pageRibbonDark, "page ribbon matches home in dark").toEqual(
    homeRibbonDark,
  );
  await page.locator(".theme-toggle__btn").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  const pageRibbonLight = await readRibbonStyle("main .development-ribbon");
  expect(pageRibbonLight, "page ribbon matches home in light").toEqual(
    homeRibbonLight,
  );
});

// ---------------------------------------------------------------------------
// Constant-speed carousel motion.
//
// While the cards overflow the viewport the track must glide left at a
// constant pace, stop immediately on hover and resume at the same pace,
// wrap without a visible jump or a hole on the right, and — when every card
// fits — stay centered and static with its dots hidden. These tests run the
// production preview under Playwright's virtual clock (page.clock), so the
// motion is driven deterministically by runFor(); no motion controller is
// faked and no real-time sleeps are used.
// ---------------------------------------------------------------------------

const CAROUSEL_SPEED_PX_PER_S = 24;

interface TrackCardSample {
  href: string;
  left: number;
  right: number;
  hidden: boolean;
}

interface TrackSample {
  /** Virtual performance.now() when the geometry was read, in ms. */
  t: number;
  /** Track left edge relative to the viewport left edge, in px. */
  x: number;
  /** Track right edge relative to the viewport left edge, in px. */
  trackRight: number;
  /** Viewport width, in px. */
  vpW: number;
  cards: TrackCardSample[];
}

/** Read the geometry of one carousel (index in document order). */
async function sampleTrack(
  page: Page,
  carouselIndex: number,
): Promise<TrackSample> {
  return page.evaluate((index) => {
    const root = document.querySelectorAll<HTMLElement>(".carousel")[index];
    const viewport = root.querySelector<HTMLElement>(".carousel__viewport")!;
    const track = root.querySelector<HTMLElement>(".carousel__track")!;
    const vpRect = viewport.getBoundingClientRect();
    const trackRect = track.getBoundingClientRect();
    return {
      t: performance.now(),
      x: trackRect.left - vpRect.left,
      trackRight: trackRect.right - vpRect.left,
      vpW: vpRect.width,
      cards: Array.from(track.children).map((child) => {
        const rect = child.getBoundingClientRect();
        return {
          href: (child as HTMLElement).getAttribute("href") ?? "",
          left: rect.left - vpRect.left,
          right: rect.right - vpRect.left,
          hidden: child.getAttribute("aria-hidden") === "true",
        };
      }),
    };
  }, carouselIndex);
}

/** The cards fully inside the viewport, away from both edges. */
function fullyVisibleCards(sample: TrackSample): TrackCardSample[] {
  return sample.cards.filter((c) => c.left >= 0 && c.right <= sample.vpW);
}

/**
 * The track card matching `href` whose left edge sits nearest
 * `expectedLeft`. Clones share their original's href, so a card that
 * glided across a wrap boundary matches its next visual instance at the
 * expected position — the seamless way to follow identity across a seam.
 */
function nearestCardAt(
  sample: TrackSample,
  href: string,
  expectedLeft: number,
): TrackCardSample {
  return sample.cards
    .filter((c) => c.href === href)
    .reduce((best, c) =>
      Math.abs(c.left - expectedLeft) < Math.abs(best.left - expectedLeft)
        ? c
        : best,
    );
}

/**
 * Assert a measured displacement matches the target speed for the elapsed
 * time. `displacement` is positive while the track glides left.
 */
function expectPace(displacement: number, elapsedMs: number, label: string) {
  const expected = (CAROUSEL_SPEED_PX_PER_S * elapsedMs) / 1000;
  const tolerance = Math.max(2, expected * 0.1);
  expect(
    Math.abs(displacement - expected),
    `${label}: expected ≈ ${expected.toFixed(1)} px in ${elapsedMs.toFixed(
      0,
    )} ms of elapsed time`,
  ).toBeLessThanOrEqual(tolerance);
}

/** Use a 1200 px desktop viewport on wide projects, keep the phone one. */
async function useCarouselViewport(page: Page) {
  if ((page.viewportSize()?.width ?? 0) >= 768) {
    await page.setViewportSize({ width: 1200, height: 800 });
  }
}

/**
 * Freeze the virtual clock before navigation: the logged install+pauseAt
 * replay together on the new document, so the carousel initializes at phase
 * 0 and its rAF loop stays idle until runFor() steps it. (A plain install()
 * keeps the clock in sync with real time, which lets the glide run between
 * samples.) The pause target is a Node-side timestamp with a small margin:
 * pauseAt fast-forwards the live document's clock first, and that clock
 * tracks real time, so a target sampled inside the page can already be in
 * the past by the time the pause is processed.
 */
async function freezeCarouselClock(page: Page) {
  const frozenAt = Date.now() + 500;
  await page.clock.install({ time: frozenAt });
  await page.clock.pauseAt(frozenAt);
}

/** The center point of the overflowing carousel's card viewport. */
async function carouselStripCenter(page: Page, carouselIndex: number) {
  return page.evaluate((index) => {
    const viewport = document.querySelectorAll<HTMLElement>(
      ".carousel__viewport",
    )[index];
    const rect = viewport.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }, carouselIndex);
}

/**
 * Poll (advancing the virtual clock) until a condition holds in the page.
 * Browser-dispatched events such as resize are only processed while the page
 * event loop runs, so sampling geometry right after setViewportSize can miss
 * the carousel's reflow handler; this waits for its effect instead.
 */
async function waitForPageCondition(
  page: Page,
  predicate: (arg: unknown) => boolean,
  arg: unknown,
  description: string,
): Promise<void> {
  for (let i = 0; i < 30; i++) {
    if (await page.evaluate(predicate, arg)) return;
    await page.clock.runFor(100);
  }
  throw new Error(`timed out waiting for ${description}`);
}

test("carousels: constant 24 px/s glide while overflowing, single card stays still", async ({
  page,
}) => {
  await useCarouselViewport(page);
  await page.clock.install();
  await page.goto("/");
  await page.clock.runFor(1000);

  // The lower carousel (index 1) must overflow the viewport at these sizes.
  const overflow = await sampleTrack(page, 1);
  const originals = overflow.cards.filter((c) => !c.hidden);
  expect(
    originals[originals.length - 1].right > overflow.vpW,
    "the lower carousel must overflow the viewport at this size",
  ).toBe(true);

  // Repeated equal intervals: the track glides at the target pace.
  const samples = [overflow];
  for (let i = 0; i < 4; i++) {
    await page.clock.runFor(2000);
    samples.push(await sampleTrack(page, 1));
  }
  for (let i = 0; i < samples.length - 1; i++) {
    const elapsed = samples[i + 1].t - samples[i].t;
    expectPace(
      samples[i].x - samples[i + 1].x,
      elapsed,
      `glide interval ${i + 1}`,
    );
  }

  // The upper carousel holds a single card: it fits, so it stays centered
  // and still with its dots hidden.
  const still0 = await sampleTrack(page, 0);
  const singleCard = still0.cards[0];
  const singleWidth = singleCard.right - singleCard.left;
  expect(
    still0.vpW >= singleWidth,
    "the single card must fit in the viewport at this size",
  ).toBe(true);
  expect(
    Math.abs(still0.x - (still0.vpW - singleWidth) / 2),
    "single-card carousel must be centered",
  ).toBeLessThan(1);
  await expect(
    page.locator(".carousel").nth(0).locator(".carousel__dots"),
  ).toBeHidden();
  // The single card cannot glide, so the pause toggle stays hidden too.
  await expect(
    page.locator(".carousel").nth(0).locator(".carousel__pause"),
  ).toBeHidden();
  await page.clock.runFor(6000);
  const still1 = await sampleTrack(page, 0);
  expect(
    Math.abs(still1.x - still0.x),
    "single-card carousel must stay still",
  ).toBeLessThan(1);
});

test("carousel motion pauses immediately on hover and resumes at the same pace", async ({
  page,
}) => {
  await useCarouselViewport(page);
  await page.clock.install();
  await page.goto("/");
  await page.clock.runFor(2000);

  // Bring the pointer in from outside the carousel: it starts over the page
  // header, never inside the carousel itself.
  const carousel = page.locator(".carousel").nth(1);
  await carousel.scrollIntoViewIfNeeded();
  // While it overflows the strip is always full of cards, so the viewport
  // center sits over the card strip (a card or the gap between two):
  // hovering it is hovering a nested element of the carousel.
  const box = (await carousel.locator(".carousel__viewport").boundingBox())!;

  // Establish that the track is moving before hovering.
  const moving0 = await sampleTrack(page, 1);
  await page.clock.runFor(2000);
  const moving1 = await sampleTrack(page, 1);
  expectPace(moving0.x - moving1.x, moving1.t - moving0.t, "before hover");

  // Hover a nested card element: the motion must stop immediately.
  await page.mouse.move(5, 5, { steps: 2 });
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, {
    steps: 5,
  });
  const hover0 = await sampleTrack(page, 1);
  await page.clock.runFor(2000);
  const hover1 = await sampleTrack(page, 1);
  expect(
    Math.abs(hover1.x - hover0.x),
    "hover must freeze the track",
  ).toBeLessThan(1);

  // Leave the carousel entirely: the glide resumes at the same pace.
  await page.mouse.move(5, 5, { steps: 5 });
  const resume0 = await sampleTrack(page, 1);
  await page.clock.runFor(2000);
  const resume1 = await sampleTrack(page, 1);
  expectPace(resume0.x - resume1.x, resume1.t - resume0.t, "after hover");
});

test("full-width carousels dim the back-to-top button only over cards", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const button = page.locator(".back-to-top");
  const strip = page.locator(".carousel__viewport").nth(1);
  const sizes = await strip.evaluate((element) => {
    element.scrollIntoView({ block: "end" });
    return {
      page: document.body.clientWidth,
      strip: element.clientWidth,
      card: element.querySelector(".product-card")!.getBoundingClientRect()
        .width,
    };
  });
  expect(sizes.strip).toBe(sizes.page);
  expect(sizes.card).toBeCloseTo(Math.min(630, sizes.strip * 0.92), 0);
  await expect(strip).toHaveCSS("mask-image", /linear-gradient/);
  await expect(button).toHaveCSS("opacity", "0.35");
  await button.hover();
  await expect(button).toHaveCSS("opacity", "1");
  await page.mouse.move(0, 0);
  await expect(button).toHaveCSS("opacity", "0.35");
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(button).toHaveCSS("opacity", "1");
  await strip.evaluate((element) => element.scrollIntoView({ block: "end" }));
  await expect(button).toHaveCSS("opacity", "0.35");
  await button.click();
  await expect(button).toBeHidden();
});

test("carousel edges fade without dimming focused cards or controls", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator(".carousel__viewport").first()).toHaveCSS(
    "mask-image",
    "none",
  );
  const carousel = page.locator(".carousel").nth(1);
  const viewport = carousel.locator(".carousel__viewport");
  const dots = carousel.locator(".carousel__dots");
  await expect(viewport).toHaveCSS("mask-image", /linear-gradient/);
  await expect(dots).toHaveCSS("mask-image", "none");
  await viewport.getByRole("link").first().focus();
  await expect(viewport).toHaveCSS("mask-image", "none");
  await dots.getByRole("button").first().focus();
  await expect(viewport).toHaveCSS("mask-image", /linear-gradient/);
  await page.emulateMedia({ forcedColors: "active" });
  await expect(viewport).toHaveCSS("mask-image", "none");
});

test("carousels: centered, still and dots hidden when every card fits; motion resumes across the boundary", async ({
  page,
}) => {
  if ((page.viewportSize()?.width ?? 0) < 768) {
    test.skip(true, "desktop layout only");
  }
  await page.clock.install();
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto("/");
  await page.clock.runFor(2000);

  // At 1200 px the lower carousel overflows and glides.
  const o0 = await sampleTrack(page, 1);
  await page.clock.runFor(2000);
  const o1 = await sampleTrack(page, 1);
  expectPace(o0.x - o1.x, o1.t - o0.t, "overflowing at 1200 px");

  // Grow to 2700 px: every card fits in both carousels (the lower one has
  // four originals at 630 px plus three 20 px gaps = 2580 px, the upper
  // three), so both are centered, still, and their dots are hidden. Wait
  // for the reflow handler to apply the new centered layout before sampling
  // it.
  await page.setViewportSize({ width: 2700, height: 800 });
  await waitForPageCondition(
    page,
    () => {
      return Array.from(
        document.querySelectorAll<HTMLElement>(".carousel"),
      ).every((root) => {
        const vp = root.querySelector<HTMLElement>(".carousel__viewport")!;
        const track = root.querySelector<HTMLElement>(".carousel__track")!;
        const dots = root.querySelector<HTMLElement>(".carousel__dots")!;
        const originals = Array.from(track.children).filter(
          (c) => !c.hasAttribute("aria-hidden"),
        );
        if (originals.length === 0) return true;
        const vpRect = vp.getBoundingClientRect();
        const trackRect = track.getBoundingClientRect();
        const first = (originals[0] as HTMLElement).getBoundingClientRect();
        const last = (
          originals[originals.length - 1] as HTMLElement
        ).getBoundingClientRect();
        const total = last.right - first.left;
        const centered =
          Math.abs(trackRect.left - vpRect.left - (vpRect.width - total) / 2) <
          1;
        return centered && dots.hidden;
      });
    },
    null,
    "both carousels to be centered with their dots hidden at 2700 px",
  );
  for (const index of [0, 1]) {
    const fit = await sampleTrack(page, index);
    const originals = fit.cards.filter((c) => !c.hidden);
    const total = originals[originals.length - 1].right - originals[0].left;
    expect(
      Math.abs(fit.x - (fit.vpW - total) / 2),
      `centered at 2700 px (carousel ${index})`,
    ).toBeLessThan(1);
    await expect(
      page.locator(".carousel").nth(index).locator(".carousel__dots"),
    ).toBeHidden();
    await expect(page.locator(".carousel__viewport").nth(index)).toHaveCSS(
      "mask-image",
      "none",
    );
    // Nothing to glide at this width: the pause toggle hides as well.
    await expect(
      page.locator(".carousel").nth(index).locator(".carousel__pause"),
    ).toBeHidden();
    await page.clock.runFor(3000);
    const fit2 = await sampleTrack(page, index);
    expect(
      Math.abs(fit2.x - fit.x),
      `still at 2700 px (carousel ${index})`,
    ).toBeLessThan(1);
  }

  // Shrink back across the boundary: the lower carousel glides again and
  // its dots come back (the handler's effect; wait for it before sampling).
  await page.setViewportSize({ width: 1200, height: 800 });
  await waitForPageCondition(
    page,
    () => !document.querySelectorAll<HTMLElement>(".carousel__dots")[1].hidden,
    null,
    "the lower carousel's dots to reappear at 1200 px",
  );
  const r0 = await sampleTrack(page, 1);
  await page.clock.runFor(2000);
  const r1 = await sampleTrack(page, 1);
  expectPace(r0.x - r1.x, r1.t - r0.t, "resumed at 1200 px");
});

test("carousel wrap keeps the visible sequence continuous with no right-side hole", async ({
  page,
}) => {
  if ((page.viewportSize()?.width ?? 0) < 768) {
    test.skip(true, "desktop layout only");
  }
  await page.clock.install();
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto("/");
  await page.clock.runFor(1000);

  // One full rotation at 24 px/s takes one original sequence worth of
  // track: n original cards at their measured spacing (card width + gap).
  // With four 630 px cards that is 4 × 650 / 24 ≈ 108 s; sample for one
  // period plus a margin so at least one automatic reset must occur.
  const first = await sampleTrack(page, 1);
  const originalCards = first.cards.filter((c) => !c.hidden);
  const unit = originalCards[1].left - originalCards[0].left;
  const wrapAfterMs =
    ((unit * originalCards.length) / CAROUSEL_SPEED_PX_PER_S) * 1000;
  const samples: TrackSample[] = [first];
  const sampleCount = Math.ceil((wrapAfterMs + 10_000) / 250);
  for (let i = 0; i < sampleCount; i++) {
    await page.clock.runFor(250);
    samples.push(await sampleTrack(page, 1));
  }

  // The transform reset shows up as the offset increasing.
  const wraps: number[] = [];
  for (let i = 0; i < samples.length - 1; i++) {
    if (samples[i + 1].x - samples[i].x > 5) wraps.push(i);
  }
  expect(
    wraps.length,
    "an automatic wrap must occur within one full rotation",
  ).toBeGreaterThan(0);

  // Right-edge coverage: the track must always reach the viewport's right
  // side; a hole there means the trailing clones do not cover the window.
  for (const s of samples) {
    expect(
      s.trackRight,
      `right-side coverage at t=${s.t.toFixed(0)} ms`,
    ).toBeGreaterThanOrEqual(s.vpW - 2);
  }

  // The motion is continuous, so across every interval — including the reset
  // — each fully visible card advances by exactly the glide shift. That is
  // what makes the wrap seamless: the same pattern with no period-sized jump
  // and no hole on the right. The track offset itself jumps up by one period
  // at the reset, so its pace is only asserted on the non-reset intervals.
  for (let i = 0; i < samples.length - 1; i++) {
    const elapsed = samples[i + 1].t - samples[i].t;
    const shift = (CAROUSEL_SPEED_PX_PER_S * elapsed) / 1000;
    if (!wraps.includes(i)) {
      expectPace(
        samples[i].x - samples[i + 1].x,
        elapsed,
        `glide at t=${samples[i].t.toFixed(0)} ms`,
      );
    }
    for (const card of fullyVisibleCards(samples[i])) {
      // The card may leave the viewport edge between samples; match it by
      // identity and nearest expected position (clones share the href).
      const expectedLeft = card.left - shift;
      const match = nearestCardAt(samples[i + 1], card.href, expectedLeft);
      expect(
        Math.abs(match.left - expectedLeft),
        `card ${card.href} glide at t=${samples[i].t.toFixed(0)} ms`,
      ).toBeLessThan(Math.max(2, shift * 0.1));
    }
  }
});

test("carousel pointer dot click centers the selection; Enter pauses and a pointer click resumes the glide", async ({
  page,
}) => {
  // 1600 px: two of the four cards fit side by side, so the anchor must
  // center the selected single card — not a two-card framing pad — a
  // pointer click on a dot must not freeze the glide under the controls,
  // and the input-modality handoff must work in both directions:
  // keyboard activation (Enter) on the already pointer-focused dot pauses
  // the glide, and a genuine pointer click on the focused dot resumes it.
  if ((page.viewportSize()?.width ?? 0) >= 768) {
    await page.setViewportSize({ width: 1600, height: 800 });
  }
  await page.clock.install();
  await page.goto("/");
  await page.clock.runFor(500);

  const oss = page.locator(".carousel").nth(1);
  const dotsGroup = oss.locator(".carousel__dots");
  await expect(dotsGroup).toBeVisible();
  const secondDot = dotsGroup.locator(".carousel__dot").nth(1);

  // The dot strip centers on the viewport independently of the pause
  // toggle beside it: the midpoint of the outer dots sits on the midpoint.
  const dotCenterError = await page.evaluate(() => {
    const root = document.querySelectorAll<HTMLElement>(".carousel")[1];
    const dots = Array.from(
      root.querySelectorAll<HTMLElement>(".carousel__dot"),
    );
    const viewport = root.querySelector<HTMLElement>(".carousel__viewport")!;
    const center = (el: HTMLElement) => {
      const rect = el.getBoundingClientRect();
      return (rect.left + rect.right) / 2;
    };
    const vpRect = viewport.getBoundingClientRect();
    return Math.abs(
      (center(dots[0]) + center(dots[dots.length - 1])) / 2 -
        (vpRect.left + vpRect.right) / 2,
    );
  });
  expect(
    dotCenterError,
    "the dot strip must center on the viewport",
  ).toBeLessThan(2);

  // Real pointer click on the second dot: the mouse stays on the control
  // and the dot keeps ordinary (not focus-visible) focus.
  await secondDot.scrollIntoViewIfNeeded();
  await secondDot.click();
  await expect(secondDot).toHaveAttribute("aria-current", "true");

  // The selected original centers in the viewport after the snap.
  const cardCenterError = () =>
    page.evaluate(() => {
      const root = document.querySelectorAll<HTMLElement>(".carousel")[1];
      const viewport = root.querySelector<HTMLElement>(".carousel__viewport")!;
      const track = root.querySelector<HTMLElement>(".carousel__track")!;
      const vpRect = viewport.getBoundingClientRect();
      const originals = Array.from(track.children).filter(
        (child) => child.getAttribute("aria-hidden") !== "true",
      );
      const rect = originals[1].getBoundingClientRect();
      return Math.abs(
        (rect.left + rect.right) / 2 - (vpRect.left + vpRect.right) / 2,
      );
    });
  expect(
    await cardCenterError(),
    "the selected card must center after the click",
  ).toBeLessThan(3);

  // The glide continues at the existing pace while the mouse still rests on
  // the control and the dot still holds focus.
  const before = await sampleTrack(page, 1);
  await page.clock.runFor(2000);
  const after = await sampleTrack(page, 1);
  expectPace(
    before.x - after.x,
    after.t - before.t,
    "glide after the pointer dot click",
  );

  // Keyboard activation (Enter) on the already pointer-focused dot must
  // pause the glide even though no new focusin fires: the focus node never
  // changes. Wait two virtual seconds — the track must hold still and the
  // dot's card must stay centered (the activation re-snaps the same card).
  await page.keyboard.press("Enter");
  const enter0 = await sampleTrack(page, 1);
  await page.clock.runFor(2000);
  const enter1 = await sampleTrack(page, 1);
  expect(
    Math.abs(enter1.x - enter0.x),
    "Enter on the focused dot must pause the glide",
  ).toBeLessThan(1);
  expect(
    await cardCenterError(),
    "the dot's card must stay centered after the Enter activation",
  ).toBeLessThan(3);

  // A genuine pointer click on the same dot resumes the glide under the
  // pointer while the mouse rests on it: Chromium keeps the control
  // :focus-visible after a pointer click and fires no new focusin, so the
  // click itself (detail > 0) is what lifts the keyboard-focus pause.
  await secondDot.click();
  const clickResume0 = await sampleTrack(page, 1);
  await page.clock.runFor(2000);
  const clickResume1 = await sampleTrack(page, 1);
  expectPace(
    clickResume0.x - clickResume1.x,
    clickResume1.t - clickResume0.t,
    "glide resumes after a pointer click on the focused dot",
  );

  // Move the pointer well away from the carousel so hover pause cannot
  // interfere with the keyboard phase. The page is scrolled to the dots,
  // and on narrow viewports the card viewport can span most of the
  // screen, so park just outside the carousel's bounding box — above it,
  // or below it when there is no room above.
  const park = await page.evaluate(() => {
    const root = document.querySelectorAll<HTMLElement>(".carousel")[1];
    const rect = root.getBoundingClientRect();
    if (rect.top - 4 >= 0) return { x: 5, y: rect.top - 4 };
    if (rect.bottom + 4 <= window.innerHeight) {
      return { x: 5, y: rect.bottom + 4 };
    }
    return null;
  });
  if (park === null) {
    throw new Error(
      "no screen point outside the carousel to park the pointer at",
    );
  }
  await page.mouse.move(park.x, park.y, { steps: 2 });

  // Keyboard focus pauses the selection while it holds: Tab onto a dot
  // (real keyboard focus) freezes the track…
  const firstDot = dotsGroup.locator(".carousel__dot").first();
  await firstDot.focus();
  await page.keyboard.press("Tab");
  await expect(secondDot).toBeFocused();
  const held0 = await sampleTrack(page, 1);
  await page.clock.runFor(2000);
  const held1 = await sampleTrack(page, 1);
  expect(
    Math.abs(held1.x - held0.x),
    "a keyboard-focused dot must pause the glide",
  ).toBeLessThan(1);

  // …and Tab out of the carousel resumes at the same pace. Tab order:
  // the remaining dots in order, then the pause toggle, then the next
  // control outside the carousel. Tab until focus leaves — the bound keeps
  // the walk finite if the tab order ever changes, and the assertion below
  // proves the precondition (focus outside the carousel) instead of
  // assuming a fixed tab count.
  const focusInsideCarousel = () =>
    page.evaluate(() =>
      document
        .querySelectorAll<HTMLElement>(".carousel")[1]
        .contains(document.activeElement),
    );
  for (let i = 0; i < 10 && (await focusInsideCarousel()); i++) {
    await page.keyboard.press("Tab");
  }
  expect(await focusInsideCarousel()).toBe(false);
  const resumed0 = await sampleTrack(page, 1);
  await page.clock.runFor(2000);
  const resumed1 = await sampleTrack(page, 1);
  expectPace(
    resumed0.x - resumed1.x,
    resumed1.t - resumed0.t,
    "glide resumes after Tab leaves the carousel",
  );
});

test("carousels: home carousels are configured with the production glide directions", async ({
  page,
}) => {
  await page.goto("/");
  const directions = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>(".carousel")).map(
      (root) => root.dataset.carouselDirection ?? "",
    ),
  );
  // Literal production expectation (src/lib/products.ts): the "ads"
  // section (upper carousel) is configured to glide right, the "oss"
  // section (lower carousel) left. This checks the emitted configuration
  // only — the actual motion is covered by the seam test below and by the
  // drag/pace tests.
  expect(directions).toEqual(["right", "left"]);
});

test("carousel direction: a right glide moves the visible cards rightward across the seam", async ({
  page,
}) => {
  await useCarouselViewport(page);
  // Freeze the clock before navigation (see freezeCarouselClock): the
  // carousel initializes at phase 0 and its rAF loop stays idle until the
  // test steps it, so the first right-glide frames — the immediate phase
  // wrap — run deterministically and can be sampled around below.
  await freezeCarouselClock(page);
  // Test-only route: serve the rendered homepage with the overflowing lower
  // carousel's direction flipped from left to right before its scripts run,
  // so the right-glide path is exercised on a multi-card carousel. No test
  // route exists in production and the product inventory keeps its real
  // directions. The lower carousel is the only "left" one (the single-card
  // upper carousel is "right"), so flipping the last match flips it.
  await page.route(
    (url) => url.pathname === "/",
    async (route) => {
      const response = await route.fetch();
      let html = await response.text();
      const marker = 'data-carousel-direction="left"';
      const idx = html.lastIndexOf(marker);
      if (idx < 0) {
        throw new Error(
          'expected a data-carousel-direction="left" attribute in the homepage',
        );
      }
      html =
        html.slice(0, idx) +
        'data-carousel-direction="right"' +
        html.slice(idx + marker.length);
      await route.fulfill({
        status: response.status(),
        headers: {
          "content-type": response.headers()["content-type"] ?? "text/html",
        },
        body: html,
      });
    },
  );
  await page.goto("/");

  // The lower carousel overflows at this size and (flipped above) glides
  // right. Sample it before the first frame runs: the phase is exactly 0,
  // so the first right-glide frames wrap the phase (0 → period)
  // immediately — the seamless clones must hide the reset.
  const preSeam = await sampleTrack(page, 1);
  const originals = preSeam.cards.filter((c) => !c.hidden);
  expect(
    originals[originals.length - 1].right > preSeam.vpW,
    "the lower carousel must overflow the viewport at this size",
  ).toBe(true);

  // Let the first frames run across the wrap, then match the same visible
  // cards by href and nearest expected position — visible positions
  // continue rightward with no jump and no hole.
  await page.clock.runFor(500);
  const postSeam = await sampleTrack(page, 1);
  const seamShift = (CAROUSEL_SPEED_PX_PER_S * (postSeam.t - preSeam.t)) / 1000;
  const seamVisible = fullyVisibleCards(preSeam);
  expect(
    seamVisible.length,
    "the overflowing carousel must show at least one full card",
  ).toBeGreaterThan(0);
  for (const card of seamVisible) {
    const match = nearestCardAt(postSeam, card.href, card.left + seamShift);
    expect(
      Math.abs(match.left - (card.left + seamShift)),
      `card ${card.href} crosses the seam rightward`,
    ).toBeLessThan(Math.max(2, seamShift * 0.15));
    expect(
      match.left,
      `card ${card.href} must move right across the seam`,
    ).toBeGreaterThan(card.left);
  }

  // The single-card carousel stays static in its (right) direction: it
  // never glides, regardless of the configured direction.
  const still0 = await sampleTrack(page, 0);
  await page.clock.runFor(2000);
  const still1 = await sampleTrack(page, 0);
  expect(
    Math.abs(still1.x - still0.x),
    "the single-card carousel must stay still",
  ).toBeLessThan(1);

  // Subsequent intervals keep the same rightward pace for every fully
  // visible card (matched across the clones, as above). The next phase wrap
  // is many virtual seconds away, so the raw track x also grows rightward
  // between samples at the configured pace — the per-section direction is
  // visible in the track transform itself, not only in the card matches.
  const samples = [postSeam];
  for (let i = 0; i < 3; i++) {
    await page.clock.runFor(2000);
    samples.push(await sampleTrack(page, 1));
  }
  for (let i = 0; i < samples.length - 1; i++) {
    const elapsed = samples[i + 1].t - samples[i].t;
    const shift = (CAROUSEL_SPEED_PX_PER_S * elapsed) / 1000;
    expect(
      samples[i + 1].x,
      `the track must grow rightward between t=${samples[i].t.toFixed(0)} ms and t=${samples[i + 1].t.toFixed(0)} ms`,
    ).toBeGreaterThan(samples[i].x);
    expect(
      Math.abs(samples[i + 1].x - samples[i].x - shift),
      "the track rightward pace matches the configured speed",
    ).toBeLessThan(Math.max(2, shift * 0.1));
    for (const card of fullyVisibleCards(samples[i])) {
      const expectedLeft = card.left + shift;
      const match = nearestCardAt(samples[i + 1], card.href, expectedLeft);
      expect(
        Math.abs(match.left - expectedLeft),
        `card ${card.href} rightward glide at t=${samples[i].t.toFixed(0)} ms`,
      ).toBeLessThan(Math.max(2, shift * 0.15));
      expect(match.left, `card ${card.href} must move right`).toBeGreaterThan(
        card.left,
      );
    }
  }
});

test("carousel: a slotted card wider than the viewport still centers when selected", async ({
  page,
}) => {
  // The component is generic: a slotted card may be wider than its
  // viewport. The moving anchor pad must then be the signed half-width
  // difference (negative), not clamped to zero, so selecting the card's
  // dot still centers it exactly (its overflow is symmetric). The frozen
  // clock keeps the autonomous glide out of the measurement.
  await useCarouselViewport(page);
  await freezeCarouselClock(page);
  await page.goto("/");

  // Widen the lower carousel's cards beyond the viewport and re-measure:
  // the reflow handler re-reads the card widths on resize, and the clone
  // rebuild copies the widened cards.
  await page.evaluate(() => {
    const root = document.querySelectorAll<HTMLElement>(".carousel")[1];
    for (const card of root.querySelectorAll<HTMLElement>(".product-card")) {
      card.style.width = "2000px";
    }
    window.dispatchEvent(new Event("resize"));
  });
  const carousel = page.locator(".carousel").nth(1);
  await expect(carousel.locator(".carousel__dot")).toHaveCount(4);

  // Selecting the second card centers it even though it is wider than the
  // viewport.
  await carousel.locator(".carousel__dot").nth(1).click();
  const centerError = await page.evaluate(() => {
    const root = document.querySelectorAll<HTMLElement>(".carousel")[1];
    const viewport = root.querySelector<HTMLElement>(".carousel__viewport")!;
    const track = root.querySelector<HTMLElement>(".carousel__track")!;
    const vpRect = viewport.getBoundingClientRect();
    const originals = Array.from(track.children).filter(
      (child) => child.getAttribute("aria-hidden") !== "true",
    );
    const rect = originals[1].getBoundingClientRect();
    return Math.abs(
      (rect.left + rect.right) / 2 - (vpRect.left + vpRect.right) / 2,
    );
  });
  expect(
    centerError,
    "a card wider than the viewport must still center when selected",
  ).toBeLessThan(3);
});

// ---------------------------------------------------------------------------
// Pointer and touch drag on the overflowing strip: the track follows the
// pointer while a horizontal gesture is held, a completed drag never
// navigates, sub-threshold presses and vertical swipes leave it alone, and
// the autonomous glide resumes after a genuine release — even under the
// pointer — while hover pause, the explicit pause and reduced motion keep
// their precedence. Real input (page.mouse / CDP touch) on the virtual
// clock keeps every motion assertion deterministic.
// ---------------------------------------------------------------------------

test("carousel drag: the track follows the pointer and the glide resumes under the pointer after release", async ({
  page,
}) => {
  await useCarouselViewport(page);
  await freezeCarouselClock(page);
  await page.goto("/");
  const carousel = page.locator(".carousel").nth(1);
  await carousel.scrollIntoViewIfNeeded();
  const strip = await carouselStripCenter(page, 1);

  // A sub-threshold press is a potential tap/click: the track must not move
  // for a few pixels of movement.
  const before = await sampleTrack(page, 1);
  await page.mouse.move(strip.x, strip.y);
  await page.mouse.down();
  await page.mouse.move(strip.x - 4, strip.y);
  const subThreshold = await sampleTrack(page, 1);
  expect(
    Math.abs(subThreshold.x - before.x),
    "a sub-threshold press must not drag the track",
  ).toBeLessThan(1);

  // Past the threshold the horizontal drag commits and the track follows
  // the pointer one-to-one (the frozen clock keeps the autonomous glide out
  // of the measurement).
  await page.mouse.move(strip.x - 120, strip.y, { steps: 6 });
  const viewport = carousel.locator(".carousel__viewport");
  await expect(viewport).toHaveCSS("mask-image", /linear-gradient/);
  const dragged = await sampleTrack(page, 1);
  expect(
    Math.abs(before.x - dragged.x - 120),
    "the track must follow the pointer while dragging",
  ).toBeLessThan(3);

  // Releasing a completed drag over a card must not navigate: the gesture
  // ends without opening the link under the pointer. (toHaveURL polls: a
  // stray navigation would commit asynchronously after the release.)
  await page.mouse.up();
  await expect(page).toHaveURL((url) => url.pathname === "/");
  await expect(viewport).toHaveCSS("mask-image", /linear-gradient/);

  // The glide resumes at the existing pace with the mouse still over the
  // strip: a genuine drag release clears the hover pause for this session.
  const resumed0 = await sampleTrack(page, 1);
  await page.clock.runFor(2000);
  const resumed1 = await sampleTrack(page, 1);
  expectPace(
    resumed0.x - resumed1.x,
    resumed1.t - resumed0.t,
    "glide resumes under the pointer after a drag release",
  );

  // Standard hover pause returns after the pointer leaves and re-enters the
  // strip: park just outside the carousel, then back onto the viewport.
  const park = await page.evaluate(() => {
    const root = document.querySelectorAll<HTMLElement>(".carousel")[1];
    const rect = root.getBoundingClientRect();
    if (rect.top - 4 >= 0) return { x: 5, y: rect.top - 4 };
    if (rect.bottom + 4 <= window.innerHeight) {
      return { x: 5, y: rect.bottom + 4 };
    }
    return null;
  });
  if (park === null) {
    throw new Error(
      "no screen point outside the carousel to park the pointer at",
    );
  }
  await page.mouse.move(park.x, park.y, { steps: 2 });
  await page.mouse.move(strip.x, strip.y, { steps: 2 });
  const hover0 = await sampleTrack(page, 1);
  await page.clock.runFor(2000);
  const hover1 = await sampleTrack(page, 1);
  expect(
    Math.abs(hover1.x - hover0.x),
    "hover pause must still work after a drag release",
  ).toBeLessThan(1);
});

test("carousel drag: a secondary pointer never hijacks the tracked gesture", async ({
  page,
}) => {
  // Event-state regression on the tracked gesture: the drag follows the
  // primary pointer only. A second touch pointer (the second finger of a
  // pinch zoom) must neither end the active drag nor take it over, while a
  // new primary pointerdown does replace a stale gesture. The gestures are
  // dispatched as PointerEvents (the component listens on the viewport and
  // the window), so no real second finger is needed; the frozen clock keeps
  // the autonomous glide out of the measurements.
  await useCarouselViewport(page);
  await freezeCarouselClock(page);
  await page.goto("/");

  const start = await sampleTrack(page, 1);
  await page.evaluate(() => {
    const viewport = document.querySelectorAll<HTMLElement>(
      ".carousel__viewport",
    )[1];
    const rect = viewport.getBoundingClientRect();
    const fire = (
      type: string,
      pointerId: number,
      isPrimary: boolean,
      x: number,
    ) => {
      viewport.dispatchEvent(
        new PointerEvent(type, {
          pointerId,
          isPrimary,
          pointerType: "touch",
          button: 0,
          buttons: 1,
          clientX: x,
          clientY: rect.top + rect.height / 2,
          bubbles: true,
          cancelable: true,
        }),
      );
    };
    // The primary finger presses and drags 100 px left: the gesture
    // commits and the track follows.
    fire("pointerdown", 1, true, 600);
    fire("pointermove", 1, true, 500);
    // A second finger touches down far away and moves: it must be ignored
    // entirely (it belongs to the native pinch zoom), so neither the
    // active drag nor its tracking may change.
    fire("pointerdown", 2, false, 200);
    fire("pointermove", 2, false, 300);
    // The primary finger keeps dragging 50 px further left: the track must
    // still follow it, now 150 px from the gesture start.
    fire("pointermove", 1, true, 450);
    // The primary release ends the gesture cleanly.
    fire("pointerup", 1, true, 450);
  });

  const dragged = await sampleTrack(page, 1);
  expect(
    Math.abs(start.x - dragged.x - 150),
    "the track must follow the primary pointer across the secondary one",
  ).toBeLessThan(3);

  // The release ended the gesture: the glide resumes at the configured
  // pace (this carousel glides left, so the track x shrinks). Had the
  // secondary pointer hijacked the gesture, the drag would still be active
  // and the track frozen.
  const released = await sampleTrack(page, 1);
  await page.clock.runFor(1000);
  const afterRelease = await sampleTrack(page, 1);
  expectPace(
    released.x - afterRelease.x,
    afterRelease.t - released.t,
    "the glide resumes after the primary release",
  );
});

test("carousel touch: horizontal drag follows the finger, vertical swipes scroll natively and taps still navigate", async ({
  page,
}) => {
  // Real touch input on the phone viewport, on both projects.
  if ((page.viewportSize()?.width ?? 0) >= 768) {
    await page.setViewportSize({ width: 390, height: 844 });
  }
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  // Synthesized touch moves are processed by the renderer on frame
  // boundaries; dispatching them back-to-back lets it coalesce the trailing
  // ones away, so a real touch device's pacing is reproduced here. The
  // settle is Node-side real time, which keeps working under the frozen
  // page clock (only the page's own clock is paused, not the event loop).
  const TOUCH_SETTLE_MS = 30;
  const touch = async (
    type: "touchStart" | "touchMove" | "touchEnd",
    x: number,
    y: number,
  ) => {
    await cdp.send("Input.dispatchTouchEvent", {
      type,
      // touchEnd must not carry any touch point (the released one is
      // implied), touchStart/Move at least one.
      touchPoints: type === "touchEnd" ? [] : [{ x, y }],
    });
    await page.waitForTimeout(TOUCH_SETTLE_MS);
  };

  await freezeCarouselClock(page);
  await page.goto("/");
  const carousel = page.locator(".carousel").nth(1);
  await carousel.scrollIntoViewIfNeeded();
  const strip = await carouselStripCenter(page, 1);

  // A horizontal touch drag below the activation threshold leaves the track
  // alone (a tap candidate), then the committed drag follows the finger.
  const before = await sampleTrack(page, 1);
  await touch("touchStart", strip.x, strip.y);
  await touch("touchMove", strip.x - 3, strip.y);
  const subThreshold = await sampleTrack(page, 1);
  expect(
    Math.abs(subThreshold.x - before.x),
    "a sub-threshold touch move must not drag the track",
  ).toBeLessThan(1);
  for (let i = 1; i <= 6; i++) {
    await touch("touchMove", strip.x - (100 * i) / 6, strip.y);
  }
  const dragged = await sampleTrack(page, 1);
  expect(
    Math.abs(before.x - dragged.x - 100),
    "the track must follow the finger while dragging",
  ).toBeLessThan(3);
  await touch("touchEnd", 0, 0);
  await expect(page).toHaveURL((url) => url.pathname === "/");
  await expect(carousel.locator(".carousel__viewport")).toHaveCSS(
    "mask-image",
    /linear-gradient/,
  );

  // The glide resumes at the existing pace after the release: touch leaves
  // no sticky hover behind.
  const resumed0 = await sampleTrack(page, 1);
  await page.clock.runFor(2000);
  const resumed1 = await sampleTrack(page, 1);
  expectPace(
    resumed0.x - resumed1.x,
    resumed1.t - resumed0.t,
    "glide resumes after a touch drag release",
  );

  // A predominantly vertical swipe is real native page scrolling (the
  // viewport keeps pan-y available): the page scrolls, the track does not
  // drag horizontally. The finger drags down, so the page scrolls up and
  // scrollY decreases — the carousel sits low enough on the page that there
  // is ample room above it. Native scrolling runs in the browser outside
  // the virtual clock, so poll for its effect instead of stepping runFor().
  const scrollBefore = await page.evaluate(() => window.scrollY);
  const vertical0 = await sampleTrack(page, 1);
  await touch("touchStart", strip.x, strip.y);
  for (let i = 1; i <= 4; i++) {
    await touch("touchMove", strip.x, strip.y + 35 * i);
  }
  await touch("touchEnd", 0, 0);
  let scrolled = false;
  for (let i = 0; i < 30 && !scrolled; i++) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    scrolled = (await page.evaluate(() => window.scrollY)) < scrollBefore;
  }
  expect(scrolled, "a vertical touch swipe must scroll the page natively").toBe(
    true,
  );
  const vertical1 = await sampleTrack(page, 1);
  expect(
    Math.abs(vertical1.x - vertical0.x),
    "a vertical gesture must not drag the track",
  ).toBeLessThan(1);

  // Reduced motion keeps the glide off after a manual drag, while the drag
  // itself still moves the track (manual navigation stays available).
  await page.emulateMedia({ reducedMotion: "reduce" });
  await carousel.scrollIntoViewIfNeeded();
  const reducedStrip = await carouselStripCenter(page, 1);
  const reduced0 = await sampleTrack(page, 1);
  await touch("touchStart", reducedStrip.x, reducedStrip.y);
  for (let i = 1; i <= 6; i++) {
    await touch("touchMove", reducedStrip.x - (100 * i) / 6, reducedStrip.y);
  }
  await touch("touchEnd", 0, 0);
  const reduced1 = await sampleTrack(page, 1);
  expect(
    Math.abs(reduced0.x - reduced1.x - 100),
    "a manual drag must still move the track under reduced motion",
  ).toBeLessThan(3);
  await page.clock.runFor(2000);
  const reduced2 = await sampleTrack(page, 1);
  expect(
    Math.abs(reduced2.x - reduced1.x),
    "reduced motion must keep the glide off after a drag",
  ).toBeLessThan(1);
  await page.emulateMedia({ reducedMotion: "no-preference" });

  // The explicit pause toggle also stays effective after a manual drag.
  await carousel.scrollIntoViewIfNeeded();
  const pauseToggle = carousel.locator(".carousel__pause");
  await expect(pauseToggle).toBeVisible();
  await pauseToggle.click();
  await expect(pauseToggle).toHaveAttribute("aria-pressed", "true");
  const pausedStrip = await carouselStripCenter(page, 1);
  const paused0 = await sampleTrack(page, 1);
  await touch("touchStart", pausedStrip.x, pausedStrip.y);
  for (let i = 1; i <= 6; i++) {
    await touch("touchMove", pausedStrip.x - (100 * i) / 6, pausedStrip.y);
  }
  await touch("touchEnd", 0, 0);
  const paused1 = await sampleTrack(page, 1);
  expect(
    Math.abs(paused0.x - paused1.x - 100),
    "a manual drag must still move the track while paused",
  ).toBeLessThan(3);
  await page.clock.runFor(2000);
  const paused2 = await sampleTrack(page, 1);
  expect(
    Math.abs(paused2.x - paused1.x),
    "the explicit pause must keep the glide off after a drag",
  ).toBeLessThan(1);
  await pauseToggle.click();
  await expect(pauseToggle).toHaveAttribute("aria-pressed", "false");

  // An ordinary tap (no movement) still activates the card link under the
  // finger: taps are not drags.
  //
  // After another non-tap touch gesture (a drag or a native scroll)
  // Chromium suppresses click synthesis for the next tap for a short
  // real-time window: the tap's pointer/touch events still arrive, but no
  // click is generated, so the link never activates. Settle real time here
  // so the tap lands outside that window; 300 ms reliably clears it,
  // including under parallel load. waitForTimeout is Node-side real time,
  // which keeps working under the frozen page clock.
  await page.waitForTimeout(300);
  const tapTarget = await page.evaluate(() => {
    const viewport = document.querySelectorAll<HTMLElement>(
      ".carousel__viewport",
    )[1];
    const rect = viewport.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const link = document.elementFromPoint(x, y)?.closest("a");
    return link ? { href: link.getAttribute("href") ?? "", x, y } : null;
  });
  expect(tapTarget, "a card must sit under the viewport center").not.toBeNull();
  await touch("touchStart", tapTarget!.x, tapTarget!.y);
  await touch("touchEnd", 0, 0);
  const expectedPath = new URL(tapTarget!.href, page.url()).pathname;
  await expect(page).toHaveURL(
    (url) =>
      url.pathname.replace(/\/$/, "") === expectedPath.replace(/\/$/, ""),
  );
});

// ---------------------------------------------------------------------------
// Carousel interaction: keyboard control, the explicit pause toggle (WCAG
// 2.2.2), reduced motion, focusability of the visual copies, and pointer
// navigation on the clones. These reuse the virtual clock so the freeze /
// resume assertions are deterministic instead of sleep-based.
// ---------------------------------------------------------------------------

test("carousel dots and the pause toggle respond to the keyboard", async ({
  page,
}) => {
  await useCarouselViewport(page);

  const oss = page.locator(".carousel").nth(1);
  const pause = oss.locator(".carousel__pause");
  const dotsGroup = oss.locator(".carousel__dots");

  // Non-text contrast of the controls in both real themes (WCAG 1.4.11),
  // measured from the actual computed colors: the active indicator and the
  // inactive ring against the page background, and the pause outline at
  // rest and on hover. The pressed state keeps its dark label on the
  // accent fill, checked as text contrast below.
  //
  // The toggle is driven by the keyboard (the pattern the rest of this test
  // uses) and every measurement waits out the 0.15 s color transitions:
  // computed styles during a transition are interpolated values. Pressing
  // the toggle also freezes the glide, so the dot states stay still while
  // they are measured.
  await page.goto("/");
  for (const theme of ["light", "dark"] as const) {
    await page.evaluate(
      (stored) => window.localStorage.setItem("celticbytes.theme", stored),
      theme,
    );
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    // The dots are created by the carousel script after load.
    await expect(dotsGroup.locator(".carousel__dot--active")).toBeVisible();

    // Pressed first: it freezes the glide and gives the dark-label-on-fill
    // pair to check (WCAG 1.4.3).
    await pause.focus();
    await pause.press("Enter");
    await expect(pause).toHaveAttribute("aria-pressed", "true");
    await page.waitForTimeout(250);
    const pressed = await pause.evaluate((el) => {
      const style = getComputedStyle(el);
      return { color: style.color, background: style.backgroundColor };
    });
    expect(
      contrastRatio(pressed.color, pressed.background),
      `pressed pause label on its fill in the ${theme} theme`,
    ).toBeGreaterThanOrEqual(4.5);

    // Dots: the track is frozen, so the indicator states are settled.
    const measured = await page.evaluate(() => {
      const root = document.querySelectorAll(".carousel")[1];
      const active = root?.querySelector<HTMLElement>(".carousel__dot--active");
      const inactive = root?.querySelector<HTMLElement>(
        ".carousel__dot:not(.carousel__dot--active)",
      );
      if (!active || !inactive) return null;
      // First opaque ancestor background: the dots and the toggle sit on
      // the page background.
      const backgroundOf = (el: Element): string => {
        for (let node: Element | null = el; node; node = node.parentElement) {
          const bg = getComputedStyle(node).backgroundColor;
          const alpha = bg.match(/rgba?\(\d+,\s*\d+,\s*\d+,\s*([\d.]+)\)/);
          if (!alpha || Number(alpha[1]) > 0) return bg;
        }
        return "rgb(255, 255, 255)";
      };
      const indicator = (el: Element) => getComputedStyle(el, "::after");
      return {
        activeFill: indicator(active).backgroundColor,
        activeRing: indicator(active).borderTopColor,
        inactiveRing: indicator(inactive).borderTopColor,
        background: backgroundOf(active),
      };
    });
    expect(measured, `carousel dots of the ${theme} theme`).not.toBeNull();
    const m = measured!;
    for (const [label, color] of [
      ["active dot fill", m.activeFill],
      ["active dot ring", m.activeRing],
      ["inactive dot ring", m.inactiveRing],
    ] as const) {
      expect(
        parseComputedColor(color)?.[3],
        `${label} must be a solid color in the ${theme} theme`,
      ).toBe(1);
      expect(
        contrastRatio(color, m.background),
        `${label} contrast against the background in the ${theme} theme`,
      ).toBeGreaterThanOrEqual(3);
    }

    // Release: the outline at rest stays above the same threshold.
    await pause.press("Enter");
    await expect(pause).toHaveAttribute("aria-pressed", "false");
    await page.waitForTimeout(250);
    const restBorder = await pause.evaluate(
      (el) => getComputedStyle(el).borderTopColor,
    );
    expect(
      contrastRatio(restBorder, m.background),
      `pause outline at rest in the ${theme} theme`,
    ).toBeGreaterThanOrEqual(3);

    // Hover keeps the outline above the threshold too.
    await pause.hover();
    await page.waitForTimeout(250);
    const hoverBorder = await pause.evaluate(
      (el) => getComputedStyle(el).borderTopColor,
    );
    expect(
      contrastRatio(hoverBorder, m.background),
      `pause outline on hover in the ${theme} theme`,
    ).toBeGreaterThanOrEqual(3);
    await page.mouse.move(5, 5);
  }

  // Freeze the clock before navigation (see freezeCarouselClock): a plain
  // install() keeps the clock in sync with real time, so the glide keeps
  // running between samples and the pace windows below inherit real-time
  // scheduling noise — under parallel load the resume window can even lose
  // frames to the 100 ms frame clamp. The frozen install+pauseAt replay
  // leaves runFor() as the only time source, making both windows exact.
  await freezeCarouselClock(page);
  await page.goto("/");
  await page.clock.runFor(500);
  await expect(pause).toBeVisible();
  const blur = () =>
    page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

  // The toggle starts unpressed (its state is announced from the start)
  // and keeps a 24 px minimum target (WCAG 2.5.8).
  await expect(pause).toHaveAttribute("aria-pressed", "false");
  const pauseBox = (await pause.boundingBox())!;
  expect(pauseBox.width).toBeGreaterThanOrEqual(24);
  expect(pauseBox.height).toBeGreaterThanOrEqual(24);

  // The dots are created by the script without a scope attribute, so the
  // component styles must still reach them: a real 24x24 target with a
  // centered indicator — a ring when inactive, a larger filled disc for
  // the current card. Stock browser buttons would fail these checks.
  const activeDot = dotsGroup.locator(".carousel__dot").first();
  const inactiveDot = dotsGroup.locator(".carousel__dot").nth(1);
  for (const dot of [activeDot, inactiveDot]) {
    const box = (await dot.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(24);
    expect(box.height).toBeGreaterThanOrEqual(24);
  }
  const dotStyles = await Promise.all(
    [activeDot, inactiveDot].map((dot) =>
      dot.evaluate((el) => {
        const style = getComputedStyle(el);
        const indicator = getComputedStyle(el, "::after");
        return {
          borderRadius: style.borderRadius,
          backgroundColor: style.backgroundColor,
          borderStyle: style.borderTopStyle,
          indicatorContent: indicator.content,
          indicatorWidth: parseFloat(indicator.width),
        };
      }),
    ),
  );
  for (const style of dotStyles) {
    expect(style.borderRadius).toContain("50%");
    expect(style.backgroundColor).toBe("rgba(0, 0, 0, 0)");
    expect(style.borderStyle).toBe("none");
    expect(style.indicatorContent).toBe('""');
  }
  // The current dot's indicator is larger than the inactive one: the
  // state reads from size, not color alone (WCAG 1.4.1).
  expect(dotStyles[0].indicatorWidth).toBeGreaterThan(
    dotStyles[1].indicatorWidth,
  );

  // Dots: focus + Enter selects the card and marks the dot current.
  const secondDot = oss
    .locator(".carousel__dots")
    .locator(".carousel__dot")
    .nth(1);
  await secondDot.focus();
  await secondDot.press("Enter");
  await expect(secondDot).toHaveAttribute("aria-current", "true");

  // Toggle the explicit pause on with the keyboard, then move the focus out
  // of the carousel: the glide must stay frozen by the toggle alone.
  await pause.focus();
  await pause.press("Enter");
  await expect(pause).toHaveAttribute("aria-pressed", "true");
  // The toggle stays visible while paused: it is the way back to the glide.
  await expect(pause).toBeVisible();
  await blur();
  const p0 = await sampleTrack(page, 1);
  await page.clock.runFor(2000);
  const p1 = await sampleTrack(page, 1);
  expect(
    Math.abs(p1.x - p0.x),
    "the explicit pause must hold once the focus leaves",
  ).toBeLessThan(1);

  // Release the toggle: the glide resumes at the same pace.
  await pause.focus();
  await pause.press("Enter");
  await expect(pause).toHaveAttribute("aria-pressed", "false");
  await blur();

  // The actionability scrolls above are smooth (CSS scroll-behavior) and run
  // in real time even under the frozen clock: while the page slides under a
  // stationary pointer, Chromium re-hit-tests and fires pointerenter on
  // whatever lands beneath it. On the mobile viewport that is the card strip
  // itself, whose hover pause would stop the glide mid-window. Wait for the
  // scroll to settle, then park the pointer outside the carousel's bounding
  // box — the same precondition the pointer-dot test uses — so no hover can
  // reach the viewport while the pace is measured. (If a settling scroll had
  // left the pointer hovering, this move also fires the pointerleave that
  // lifts the pause and restarts the loop.)
  let lastScrollY = -1;
  for (let i = 0; i < 50; i++) {
    const y = await page.evaluate(() => window.scrollY);
    if (y === lastScrollY) break;
    lastScrollY = y;
    await page.waitForTimeout(100); // Node-side real time
  }
  const park = await page.evaluate(() => {
    const root = document.querySelectorAll<HTMLElement>(".carousel")[1];
    const rect = root.getBoundingClientRect();
    if (rect.top - 4 >= 0) return { x: 5, y: rect.top - 4 };
    if (rect.bottom + 4 <= window.innerHeight) {
      return { x: 5, y: rect.bottom + 4 };
    }
    return null;
  });
  if (park === null) {
    throw new Error(
      "no screen point outside the carousel to park the pointer at",
    );
  }
  await page.mouse.move(park.x, park.y, { steps: 2 });
  await expect
    .poll(
      () =>
        page.evaluate(() =>
          document
            .querySelectorAll<HTMLElement>(".carousel")[1]
            .querySelector<HTMLElement>(".carousel__viewport")!
            .matches(":hover"),
        ),
      { message: "the card viewport must not be hovered while measuring" },
    )
    .toBe(false);

  const r0 = await sampleTrack(page, 1);
  await page.clock.runFor(2000);
  const r1 = await sampleTrack(page, 1);
  expectPace(r0.x - r1.x, r1.t - r0.t, "resumed after the toggle");
});

test("tabbing onto a partly clipped card snaps it fully into view with an inset focus ring", async ({
  page,
}) => {
  // A frozen track keeps the geometry exact: the lower carousel overflows at
  // 1200 px (four cards of 630 px + 20 px gaps), so at phase 0 the first
  // card (Ducktor) sits centered and the second (OpenAI Use) hangs over the
  // right edge.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto("/");

  // Wait for the carousel script to have laid the track out (transform set)
  // and for the precondition: the OpenAI Use original straddles the right
  // viewport edge. Plain waitForFunction — no virtual clock is installed.
  await page.waitForFunction(() => {
    const root = document.querySelectorAll(".carousel")[1];
    const track = root?.querySelector<HTMLElement>(".carousel__track");
    const viewport = root?.querySelector<HTMLElement>(".carousel__viewport");
    if (!track || !viewport || !track.style.transform) return false;
    const card = track.querySelector<HTMLElement>(
      'a.product-card:not([aria-hidden])[href="/openai-use"]',
    );
    if (!card) return false;
    const cardRect = card.getBoundingClientRect();
    const vpRect = viewport.getBoundingClientRect();
    return cardRect.left < vpRect.right && cardRect.right > vpRect.right;
  });

  // The clones share the same href, so the original selector must exclude
  // them; only originals are tabbable anyway.
  const ducktor = page.locator(
    'main a.product-card:not([aria-hidden])[href="/ducktor"]',
  );
  const openaiUse = page.locator(
    'main a.product-card:not([aria-hidden])[href="/openai-use"]',
  );
  await ducktor.focus();
  // Keyboard focus on the partly clipped card snaps the track so the card
  // sits fully inside the viewport (WCAG 2.4.7 / 2.4.11).
  await page.keyboard.press("Tab");
  await expect(openaiUse).toBeFocused();

  const state = await openaiUse.evaluate((el) => {
    const viewport = el.closest<HTMLElement>(".carousel__viewport")!;
    const cardRect = el.getBoundingClientRect();
    const vpRect = viewport.getBoundingClientRect();
    const style = getComputedStyle(el);
    return {
      left: cardRect.left - vpRect.left,
      right: cardRect.right - vpRect.left,
      vpW: vpRect.width,
      outlineStyle: style.outlineStyle,
      outlineWidth: parseFloat(style.outlineWidth),
      outlineOffset: parseFloat(style.outlineOffset),
    };
  });
  expect(state.left).toBeGreaterThanOrEqual(-1);
  expect(state.right).toBeLessThanOrEqual(state.vpW + 1);
  // The viewport clips exactly at the card box, so the ring is drawn just
  // inside the card instead of around it.
  expect(state.outlineStyle).toBe("solid");
  expect(state.outlineWidth).toBeGreaterThanOrEqual(2);
  expect(state.outlineOffset).toBeLessThan(0);
});

test("an explicit pause survives hover, focus and a reflow", async ({
  page,
}) => {
  if ((page.viewportSize()?.width ?? 0) < 768) {
    test.skip(true, "desktop layout only");
  }
  await page.clock.install();
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto("/");
  await page.clock.runFor(500);

  const oss = page.locator(".carousel").nth(1);
  const pause = oss.locator(".carousel__pause");
  await expect(pause).toBeVisible();

  // Turn the explicit pause on with the keyboard.
  await pause.focus();
  await pause.press("Enter");
  await expect(pause).toHaveAttribute("aria-pressed", "true");
  // The toggle stays available (visible) while paused, so the user can
  // always press it again to resume.
  await expect(pause).toBeVisible();

  // Hover in and out, and move the focus away: none of them may release the
  // explicit pause.
  await oss.scrollIntoViewIfNeeded();
  const box = (await oss.locator(".carousel__viewport").boundingBox())!;
  await page.mouse.move(5, 5, { steps: 2 });
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, {
    steps: 4,
  });
  await page.mouse.move(5, 5, { steps: 4 });
  await page.evaluate(() =>
    (document.activeElement as HTMLElement | null)?.blur(),
  );
  const a0 = await sampleTrack(page, 1);
  await page.clock.runFor(2000);
  const a1 = await sampleTrack(page, 1);
  expect(
    Math.abs(a1.x - a0.x),
    "the explicit pause must survive hover and focus leave",
  ).toBeLessThan(1);

  // A reflow (a resize that keeps the overflow) must keep the explicit pause.
  // The handler re-anchors the track to the new centered position, so wait
  // for that transform change before sampling: it proves the reflow ran.
  const preReflow = await page.evaluate(
    () =>
      document.querySelectorAll<HTMLElement>(".carousel__track")[1].style
        .transform,
  );
  await page.setViewportSize({ width: 1180, height: 800 });
  await waitForPageCondition(
    page,
    (prev: unknown) =>
      document.querySelectorAll<HTMLElement>(".carousel__track")[1].style
        .transform !== (prev as string),
    preReflow,
    "the reflow handler to re-anchor the track after the resize",
  );
  const b0 = await sampleTrack(page, 1);
  await page.clock.runFor(2000);
  const b1 = await sampleTrack(page, 1);
  expect(
    Math.abs(b1.x - b0.x),
    "the explicit pause must survive a reflow",
  ).toBeLessThan(1);

  // Release the toggle: the glide resumes.
  await pause.focus();
  await pause.press("Enter");
  await expect(pause).toHaveAttribute("aria-pressed", "false");
  await page.evaluate(() =>
    (document.activeElement as HTMLElement | null)?.blur(),
  );
  const c0 = await sampleTrack(page, 1);
  await page.clock.runFor(2000);
  const c1 = await sampleTrack(page, 1);
  expectPace(c0.x - c1.x, c1.t - c0.t, "resumed after release");
});

test("reduced motion freezes the glide but keeps manual navigation", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await useCarouselViewport(page);
  await page.clock.install();
  await page.goto("/");
  await page.clock.runFor(1000);

  const oss = page.locator(".carousel").nth(1);
  // The lower carousel overflows at these sizes, so it would glide — but
  // reduced motion freezes it.
  const f0 = await sampleTrack(page, 1);
  await page.clock.runFor(4000);
  const f1 = await sampleTrack(page, 1);
  expect(
    Math.abs(f1.x - f0.x),
    "reduced motion must freeze the track",
  ).toBeLessThan(1);

  // The pause toggle is not applicable under reduced motion.
  await expect(oss.locator(".carousel__pause")).toBeHidden();

  // The dots remain, and manual selection snaps without any autonomous move.
  await expect(oss.locator(".carousel__dots")).toBeVisible();
  const secondDot = oss
    .locator(".carousel__dots")
    .locator(".carousel__dot")
    .nth(1);
  await secondDot.focus();
  await secondDot.press("Enter");
  await expect(secondDot).toHaveAttribute("aria-current", "true");
  const g0 = await sampleTrack(page, 1);
  await page.clock.runFor(2000);
  const g1 = await sampleTrack(page, 1);
  expect(
    Math.abs(g1.x - g0.x),
    "still frozen after a manual selection",
  ).toBeLessThan(1);
});

test("only the original product links are in the tab order", async ({
  page,
}) => {
  await page.goto("/");
  const cards = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>(".product-card")).map(
      (card) => ({
        href: card.getAttribute("href") ?? "",
        hidden: card.getAttribute("aria-hidden") === "true",
        tabIndex: card.getAttribute("tabindex"),
      }),
    ),
  );

  // Exactly one original per product, none excluded from the tab order.
  const originals = cards.filter((c) => !c.hidden);
  expect(originals.map((c) => c.href).sort()).toEqual([
    "/cb-skills",
    "/ducktor",
    "/meovies",
    "/openai-use",
    "/system-resources",
  ]);
  for (const c of originals) {
    expect(
      c.tabIndex,
      `original ${c.href} must not be excluded from the tab order`,
    ).toBeNull();
  }

  // While a carousel overflows there are visual copies; every one is hidden
  // from the a11y tree and out of the tab order.
  const clones = cards.filter((c) => c.hidden);
  expect(
    clones.length,
    "clones must exist while a carousel overflows",
  ).toBeGreaterThan(0);
  for (const c of clones) {
    expect(c.tabIndex, `clone ${c.href} must be out of the tab order`).toBe(
      "-1",
    );
  }
});

test("a visible cloned product link still navigates by pointer", async ({
  page,
}) => {
  await useCarouselViewport(page);
  await page.clock.install();
  await page.goto("/");
  // Keep the strip inside the viewport: mouse clicks use viewport
  // coordinates and do not scroll.
  const carousel = page.locator(".carousel").nth(1);
  await carousel.scrollIntoViewIfNeeded();
  // Advance the glide until a clone is fully inside the viewport, then click
  // it: visual copies must navigate like the original. Sampling every 100 ms
  // (~2.4 px at 24 px/s) stays finer than the narrowest fully-visible window,
  // so a clone is found within a single pass of the track: one period of the
  // loop (n original cards at their measured spacing) plus a margin. The
  // phone viewport needs ~63 s, the 1200 px desktop one ~108 s.
  const first = await sampleTrack(page, 1);
  const originalCards = first.cards.filter((c) => !c.hidden);
  const unit = originalCards[1].left - originalCards[0].left;
  const periodMs =
    ((unit * originalCards.length) / CAROUSEL_SPEED_PX_PER_S) * 1000;
  const iterations = Math.ceil((periodMs + 15_000) / 100);
  let target: { x: number; y: number; href: string } | null = null;
  for (let i = 0; i < iterations && !target; i++) {
    await page.clock.runFor(100);
    target = await page.evaluate(() => {
      const vp = document.querySelectorAll<HTMLElement>(
        ".carousel__viewport",
      )[1];
      const track =
        document.querySelectorAll<HTMLElement>(".carousel__track")[1];
      const vpRect = vp.getBoundingClientRect();
      for (const child of Array.from(track.children) as HTMLElement[]) {
        if (child.getAttribute("aria-hidden") !== "true") continue;
        const r = child.getBoundingClientRect();
        if (r.left >= vpRect.left + 5 && r.right <= vpRect.right - 5) {
          return {
            x: r.left + r.width / 2,
            y: r.top + r.height / 2,
            href: child.getAttribute("href") ?? "",
          };
        }
      }
      return null;
    });
  }
  expect(
    target,
    "a clone must become fully visible during the glide",
  ).not.toBeNull();
  await page.mouse.click(target!.x, target!.y);
  // The clicked clone navigates to its own (actual) href: compare the
  // pathnames (ignoring an optional trailing slash) instead of putting the
  // unescaped href into a regular expression.
  const expectedPath = new URL(target!.href, page.url()).pathname;
  await expect(page).toHaveURL(
    (url) =>
      url.pathname.replace(/\/$/, "") === expectedPath.replace(/\/$/, ""),
  );
});

test("openai-use page is reached from the home card and shows its content", async ({
  page,
}) => {
  const dictionary = translations[DEFAULT_LANGUAGE];

  // The header dropdown lists all five applications.
  await page.goto("/");
  const toggle = page.locator(".site-nav__toggle");
  const menu = page.locator(".site-nav__menu");
  await toggle.click();
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("link")).toHaveCount(5);
  await expect(
    menu.getByRole("link", { name: dictionary.nav.meovies }),
  ).toHaveCount(1);
  await expect(
    menu.getByRole("link", { name: dictionary.nav.ducktor }),
  ).toHaveCount(1);
  await expect(
    menu.getByRole("link", { name: dictionary.openaiUse.title }),
  ).toHaveCount(1);
  await expect(
    menu.getByRole("link", { name: dictionary.systemResources.title }),
  ).toHaveCount(1);
  await expect(
    menu.getByRole("link", { name: dictionary.cbSkills.title }),
  ).toHaveCount(1);
  await toggle.press("Escape");
  await expect(menu).toBeHidden();

  // Reach the card through the carousel with the keyboard: focusing its dot
  // also pauses the auto-advance, then Enter selects it.
  const oss = page.locator(".carousel").nth(1);
  const card = productCardLink(page, "OpenAI Use (Opencode plugin)");
  const dotsGroup = oss.locator(".carousel__dots");
  if (await dotsGroup.isVisible()) {
    const dot = dotsGroup.locator(
      '.carousel__dot[aria-label="OpenAI Use (Opencode plugin)"]',
    );
    await dot.focus();
    await dot.press("Enter");
  }
  await card.focus();
  await card.press("Enter");
  await expect(page).toHaveURL(/\/openai-use\/?$/);

  // Title: the exact product name in every language, plus the dictionary.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "OpenAI Use (Opencode plugin)",
  );
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    dictionary.openaiUse.title,
  );
  const description = page.locator(".openai-use__description");
  // The opening block: three paragraphs and the list of the three display
  // modes, with exactly three emphasized fragments in the current markup.
  await expect(description.locator("p")).toHaveCount(3);
  await expect(description.locator("strong")).toHaveCount(3);
  await expect(description.locator("ul li")).toHaveCount(3);
  // The product name is emphasized in every language (it is not
  // translated), then the "free" and "open source" words.
  await expect(description.locator("strong").first()).toHaveText("OpenAI Use");
  for (const word of [
    dictionary.openaiUse.description.license.free,
    dictionary.openaiUse.description.license.openSource,
  ]) {
    await expect(description.getByText(word, { exact: true })).toHaveCount(1);
  }
  // The three opening paragraphs, composed from the dictionary fragments
  // in order (the emphasized words sit inside <strong> elements and the
  // brand link between the two intro fragments).
  await expect(description.locator("p").nth(0)).toHaveText(
    [
      dictionary.openaiUse.description.intro.name,
      dictionary.openaiUse.description.intro.beforeOpencode,
      dictionary.pluginLinks.opencode,
      dictionary.openaiUse.description.intro.afterOpencode,
    ].join(""),
  );
  await expect(description.locator("p").nth(1)).toHaveText(
    [
      dictionary.openaiUse.description.license.lead,
      dictionary.openaiUse.description.license.free,
      dictionary.openaiUse.description.license.joiner,
      dictionary.openaiUse.description.license.openSource,
      dictionary.openaiUse.description.license.rest,
    ].join(""),
  );
  await expect(description.locator("p").nth(2)).toHaveText(
    dictionary.openaiUse.description.modesLead,
  );
  // The three display modes, with the command kept as real inline code.
  const modes = description.locator("ul li");
  await expect(modes.nth(0)).toHaveText(
    dictionary.openaiUse.description.modes.fullscreen,
  );
  await expect(modes.nth(1)).toHaveText(
    dictionary.openaiUse.description.modes.condensed,
  );
  await expect(modes.nth(2)).toHaveText(
    [
      dictionary.openaiUse.description.modes.command.before,
      "/openai-use",
      dictionary.openaiUse.description.modes.command.after,
    ].join(""),
  );
  const command = description.locator("ul li code");
  await expect(command).toHaveCount(1);
  await expect(command).toHaveText("/openai-use");
  // The old single-paragraph status note is gone, replaced by the two
  // informational notices (compatibility first, then alpha).
  await expect(page.locator(".openai-use__status")).toHaveCount(0);
  const notices = page.locator(".openai-use__notices .notice");
  await expect(notices).toHaveCount(2);
  await expect(notices.nth(0).locator(".notice__title")).toHaveText(
    dictionary.openaiUse.notices.compatibility.title,
  );
  await expect(notices.nth(0).locator(".notice__text")).toHaveText(
    dictionary.openaiUse.notices.compatibility.text,
  );
  await expect(notices.nth(1).locator(".notice__title")).toHaveText(
    dictionary.openaiUse.notices.alpha.title,
  );
  await expect(notices.nth(1).locator(".notice__text")).toHaveText(
    dictionary.openaiUse.notices.alpha.text,
  );
  // Each notice keeps its decorative inline icon.
  for (const notice of await notices.all()) {
    const icon = notice.locator(".notice__icon svg");
    await expect(icon).toHaveCount(1);
    await expect(icon).toBeVisible();
  }

  // Layout: the two notices share one row beneath the whole intro (the
  // description content and the logo), with the alpha note to the right of
  // the compatibility note, at every viewport width. Reduced motion is
  // emulated after the home-carousel navigation above, so the intro's rise
  // animations are removed and the boxes read their final positions.
  await page.emulateMedia({ reducedMotion: "reduce" });
  const noticesLayout = await page.evaluate(() => {
    const box = (el: Element) => el.getBoundingClientRect();
    const noticeBoxes = Array.from(
      document.querySelectorAll<HTMLElement>(".openai-use__notices .notice"),
    ).map(box);
    return {
      firstTop: noticeBoxes[0].top,
      secondTop: noticeBoxes[1].top,
      firstRight: noticeBoxes[0].right,
      secondLeft: noticeBoxes[1].left,
      groupTop: box(
        document.querySelector<HTMLElement>(".openai-use__notices")!,
      ).top,
      contentBottom: box(
        document.querySelector<HTMLElement>(".openai-use__content")!,
      ).bottom,
      logoBottom: box(document.querySelector<HTMLElement>(".openai-use__logo")!)
        .bottom,
      scrollWidth: document.documentElement.scrollWidth,
      viewportWidth: window.innerWidth,
    };
  });
  // Same row at this viewport width (the group keeps two columns even on
  // mobile), with the alpha note strictly to the right of the
  // compatibility note.
  expect(
    Math.abs(noticesLayout.firstTop - noticesLayout.secondTop),
    "the two notices must start on the same row",
  ).toBeLessThan(1);
  expect(
    noticesLayout.secondLeft,
    "the alpha note must sit to the right of the compatibility note",
  ).toBeGreaterThan(noticesLayout.firstRight);
  // The whole group sits below the intro: at or under the lower of the
  // description content and the logo.
  expect(
    noticesLayout.groupTop,
    "the notices must sit beneath the whole intro",
  ).toBeGreaterThanOrEqual(
    Math.max(noticesLayout.contentBottom, noticesLayout.logoBottom) - 1,
  );
  // No horizontal overflow at this viewport width (the test runs on both
  // the desktop and the mobile project).
  expect(
    noticesLayout.scrollWidth,
    "the page must not overflow horizontally",
  ).toBeLessThanOrEqual(noticesLayout.viewportWidth);

  // The three screenshots, in order, with their intrinsic sizes: the
  // expected asset URLs, the rendered naturalWidth/naturalHeight and the
  // declared width/height attributes must all match.
  const shots = page.locator(".openai-use__screenshot img");
  await expect(shots).toHaveCount(3);
  const expected = [
    { src: "/assets/openai-use-sidepanel.png", width: 1308, height: 639 },
    { src: "/assets/openai-use-condensed.png", width: 4374, height: 1029 },
    { src: "/assets/openai-use-usage-window.png", width: 2454, height: 1971 },
  ];
  for (let i = 0; i < expected.length; i++) {
    await expect(shots.nth(i)).toHaveAttribute("src", expected[i].src);
    await expect(shots.nth(i)).toHaveJSProperty(
      "naturalWidth",
      expected[i].width,
    );
    await expect(shots.nth(i)).toHaveJSProperty(
      "naturalHeight",
      expected[i].height,
    );
    await expect(shots.nth(i)).toHaveAttribute(
      "width",
      String(expected[i].width),
    );
    await expect(shots.nth(i)).toHaveAttribute(
      "height",
      String(expected[i].height),
    );
  }
  // The description texts sit beside the figures instead of inside them:
  // the sidebar caption and its extra note, then the condensed and the
  // usage captions, in that DOM order.
  const sides = page.locator(".openai-use__screenshot-side");
  await expect(sides).toHaveCount(4);
  const sideTexts = [
    dictionary.openaiUse.screenshots[0],
    dictionary.openaiUse.sidebarNote,
    dictionary.openaiUse.screenshots[1],
    dictionary.openaiUse.screenshots[2],
  ];
  for (let i = 0; i < sideTexts.length; i++) {
    await expect(sides.nth(i)).toHaveText(sideTexts[i]);
    await expect(sides.nth(i)).toBeVisible();
  }
  await expect(page.locator(".openai-use__screenshot-note")).toHaveText(
    dictionary.openaiUse.screenshotDisclaimer,
  );

  // The screenshots alternate with their texts across two columns: the
  // first figure on the left beside its notes column, the condensed
  // figure on the right at 1.44x the other figures, the third figure on
  // the left beside its caption. On narrow viewports everything stacks
  // in DOM order instead.
  const figures = page.locator(".openai-use__screenshot");
  // boundingBox() reports x/y corners; the layout assertions read better
  // with left/right/top/bottom edges.
  const asEdges = (
    box: { x: number; y: number; width: number; height: number } | null,
  ) =>
    box === null
      ? null
      : {
          left: box.x,
          right: box.x + box.width,
          top: box.y,
          bottom: box.y + box.height,
          width: box.width,
          height: box.height,
        };
  const fig0 = asEdges(await figures.nth(0).boundingBox());
  const fig1 = asEdges(await figures.nth(1).boundingBox());
  const fig2 = asEdges(await figures.nth(2).boundingBox());
  const notes = asEdges(
    await page.locator(".openai-use__screenshot-notes").boundingBox(),
  );
  const side1 = asEdges(
    await page.locator(".openai-use__screenshot-side--left").boundingBox(),
  );
  const side2 = asEdges(await sides.nth(3).boundingBox());
  const section = asEdges(
    await page.locator(".openai-use__screenshots").boundingBox(),
  );
  const img0 = asEdges(await figures.nth(0).locator("img").boundingBox());
  expect(fig0, "first figure has a box").not.toBeNull();
  expect(fig1, "condensed figure has a box").not.toBeNull();
  expect(fig2, "usage figure has a box").not.toBeNull();
  expect(notes, "notes column has a box").not.toBeNull();
  expect(side1, "condensed caption has a box").not.toBeNull();
  expect(side2, "usage caption has a box").not.toBeNull();
  expect(section, "screenshots section has a box").not.toBeNull();
  expect(img0, "first image has a box").not.toBeNull();
  const wide = (page.viewportSize()?.width ?? 0) > 760;
  if (wide) {
    // Row one: the notes column shares the first figure's row (to its
    // right) and the figure keeps about half the section width. The
    // first screenshot is short, so the notes column may be taller than
    // the figure: the grid centers both on the shared row, so verify
    // their vertical centering instead of requiring the notes to fit
    // inside the figure's vertical span.
    expect(notes!.left).toBeGreaterThan(fig0!.right);
    expect(
      Math.abs(
        (notes!.top + notes!.bottom) / 2 - (fig0!.top + fig0!.bottom) / 2,
      ),
      "the notes column stays vertically centered on the figure's row",
    ).toBeLessThan(1);
    expect(fig0!.width / section!.width).toBeGreaterThan(0.4);
    expect(fig0!.width / section!.width).toBeLessThan(0.6);
    // Row two: the condensed figure sits right of its caption and
    // renders 1.44x the other figures.
    expect(fig1!.left).toBeGreaterThan(side1!.right);
    expect(fig1!.width / fig0!.width).toBeCloseTo(1.44, 2);
    // Row three: the third figure sits left with its caption on the
    // right.
    expect(side2!.left).toBeGreaterThan(fig2!.right);
    // The three rows keep their top-to-bottom order.
    expect(fig0!.top).toBeLessThan(fig1!.top);
    expect(fig1!.top).toBeLessThan(fig2!.top);
  } else {
    // Stacked: every text sits fully below the figure it describes.
    expect(notes!.top).toBeGreaterThanOrEqual(fig0!.bottom - 1);
    expect(side1!.top).toBeGreaterThanOrEqual(fig1!.bottom - 1);
    expect(side2!.top).toBeGreaterThanOrEqual(fig2!.bottom - 1);
  }
  // The first image keeps its intrinsic 1308x639 proportions in both
  // cases.
  expect(img0!.width / img0!.height).toBeCloseTo(1308 / 639, 2);

  // Features.
  for (let i = 0; i < dictionary.openaiUse.features.length; i++) {
    await expect(
      page.getByRole("heading", {
        level: 2,
        name: dictionary.openaiUse.features[i].title,
      }),
    ).toBeVisible();
    await expect(page.locator(".openai-use__feature-text").nth(i)).toHaveText(
      dictionary.openaiUse.features[i].text,
    );
  }

  // Install section: the recommended Git package command and the single
  // GitHub repository CTA (href only — no external browsing happens).
  await expect(page.locator(".openai-use__code code")).toHaveText(
    "opencode plugin add 'github:Celtic-Bytes/gpt-use-plugin#v0.6.0'",
  );
  const project = page.getByRole("link", {
    name: dictionary.pluginLinks.project,
    exact: true,
  });
  await expect(project).toHaveAttribute(
    "href",
    "https://github.com/Celtic-Bytes/gpt-use-plugin",
  );
  await expect(project).toHaveAttribute("target", "_blank");
  await expect(project).toHaveAttribute("rel", "noopener noreferrer");
  await expect(project.locator("img")).toHaveAttribute(
    "src",
    "/assets/github-mark.svg",
  );

  // Shared plugin-page chrome: one brand link inside the first paragraph,
  // one repository CTA, no heading links, no "TUI" or old brand casing.
  await expectPluginPageChrome(page, ".openai-use__description");
});

for (const language of supportedLanguages) {
  test(`translates the OpenAI Use page and its home card into ${language.code}`, async ({
    page,
  }) => {
    const dictionary = translations[language.code];
    await page.goto("/openai-use");
    await page.locator(".lang-switcher__btn").click();
    await page.locator(`[data-lang="${language.code}"]`).click();

    await expect(page.locator("html")).toHaveAttribute("lang", language.code);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      dictionary.openaiUse.title,
    );
    // The opening block survives the live language switch: three
    // paragraphs, three emphasized fragments and the three display modes
    // with their inline command.
    const description = page.locator(".openai-use__description");
    await expect(description.locator("p")).toHaveCount(3);
    await expect(description.locator("strong")).toHaveCount(3);
    await expect(description.locator("ul li")).toHaveCount(3);
    await expect(description.locator("strong").first()).toHaveText(
      "OpenAI Use",
    );
    await expect(description.locator("p").nth(0)).toHaveText(
      [
        dictionary.openaiUse.description.intro.name,
        dictionary.openaiUse.description.intro.beforeOpencode,
        dictionary.pluginLinks.opencode,
        dictionary.openaiUse.description.intro.afterOpencode,
      ].join(""),
    );
    // The single brand link survives the live language switch: still
    // exactly one anchor to the official site, text-only, carrying the
    // dictionary label.
    const brand = description.locator('a[href="https://opencode.ai/"]');
    await expect(brand).toHaveCount(1);
    await expect(brand).toHaveText(dictionary.pluginLinks.opencode);
    // The repository CTA keeps its href and its GitHub mark too.
    const project = page.getByRole("link", {
      name: dictionary.pluginLinks.project,
      exact: true,
    });
    await expect(project).toHaveAttribute(
      "href",
      "https://github.com/Celtic-Bytes/gpt-use-plugin",
    );
    await expect(project.locator("img")).toHaveAttribute(
      "src",
      "/assets/github-mark.svg",
    );
    await expect(description.locator("p").nth(1)).toHaveText(
      [
        dictionary.openaiUse.description.license.lead,
        dictionary.openaiUse.description.license.free,
        dictionary.openaiUse.description.license.joiner,
        dictionary.openaiUse.description.license.openSource,
        dictionary.openaiUse.description.license.rest,
      ].join(""),
    );
    await expect(description.locator("p").nth(2)).toHaveText(
      dictionary.openaiUse.description.modesLead,
    );
    const modes = description.locator("ul li");
    await expect(modes.nth(0)).toHaveText(
      dictionary.openaiUse.description.modes.fullscreen,
    );
    await expect(modes.nth(1)).toHaveText(
      dictionary.openaiUse.description.modes.condensed,
    );
    await expect(modes.nth(2)).toHaveText(
      [
        dictionary.openaiUse.description.modes.command.before,
        "/openai-use",
        dictionary.openaiUse.description.modes.command.after,
      ].join(""),
    );
    const command = description.locator("ul li code");
    await expect(command).toHaveCount(1);
    await expect(command).toHaveText("/openai-use");
    // The old status note is gone; the two notices follow the language and
    // keep their decorative icons.
    await expect(page.locator(".openai-use__status")).toHaveCount(0);
    const notices = page.locator(".openai-use__notices .notice");
    await expect(notices).toHaveCount(2);
    await expect(notices.nth(0).locator(".notice__title")).toHaveText(
      dictionary.openaiUse.notices.compatibility.title,
    );
    await expect(notices.nth(0).locator(".notice__text")).toHaveText(
      dictionary.openaiUse.notices.compatibility.text,
    );
    await expect(notices.nth(1).locator(".notice__title")).toHaveText(
      dictionary.openaiUse.notices.alpha.title,
    );
    await expect(notices.nth(1).locator(".notice__text")).toHaveText(
      dictionary.openaiUse.notices.alpha.text,
    );
    for (let i = 0; i < 2; i++) {
      await expect(notices.nth(i).locator(".notice__icon svg")).toHaveCount(1);
    }
    await expect(page.locator(".openai-use__screenshot-note")).toHaveText(
      dictionary.openaiUse.screenshotDisclaimer,
    );
    // The side texts beside the screenshots follow the language too.
    const sides = page.locator(".openai-use__screenshot-side");
    await expect(sides).toHaveCount(4);
    await expect(sides.nth(0)).toHaveText(dictionary.openaiUse.screenshots[0]);
    await expect(sides.nth(1)).toHaveText(dictionary.openaiUse.sidebarNote);
    await expect(sides.nth(2)).toHaveText(dictionary.openaiUse.screenshots[1]);
    await expect(sides.nth(3)).toHaveText(dictionary.openaiUse.screenshots[2]);
    // The requested Spanish wording, hardcoded (not an echo of the
    // dictionary).
    if (language.code === "es") {
      await expect(description.locator("p").nth(0)).toHaveText(
        "OpenAI Use es un plugin para Opencode que muestra el consumo de tu suscripción de OpenAI (ChatGPT), actualizado automáticamente.",
      );
      await expect(description.locator("p").nth(1)).toHaveText(
        "Este plugin es gratuito y de código abierto.",
      );
      await expect(modes.nth(1)).toHaveText(
        "Vista compacta: cuando la barra lateral está oculta, una sola línea encima del campo de escritura muestra cada periodo de cuota con un porcentaje conocido, como el de cinco horas y el de siete días. El color del porcentaje restante indica el nivel de alerta. Si se conoce el tiempo de reinicio, se muestra entre paréntesis.",
      );
      await expect(modes.nth(2)).toHaveText(
        "Usando el comando /openai-use: abre una ventana modal con los detalles de tu cuota de OpenAI y un resumen de los últimos 30 días de uso registrado por Opencode.",
      );
      await expect(notices.nth(0).locator(".notice__text")).toHaveText(
        "Requiere Opencode 2.2.3 o superior. No es compatible con versiones anteriores.",
      );
      await expect(notices.nth(1).locator(".notice__text")).toHaveText(
        "Este software está en fase alfa y puede contener fallos. El plugin no envía peticiones a modelos ni consume tokens: para mostrar la cuota, consulta un endpoint de OpenAI.",
      );
      // The collapse disclosure in the sidebar note, hardcoded (not an
      // echo of the dictionary).
      await expect(sides.nth(1)).toContainText(
        "Haz clic en el encabezado para plegar o desplegar el panel de cuota.",
      );
      // The condensed caption describes both quota windows pictured.
      await expect(sides.nth(2)).toContainText("51 % restante");
      await expect(sides.nth(2)).toContainText("59 % restante");
    }

    // The choice persists: Ducktor shows its own note in the same language.
    await page.goto("/ducktor");
    await expect(page.locator("html")).toHaveAttribute("lang", language.code);
    await expect(page.locator(".ducktor__screenshot-note")).toHaveText(
      dictionary.ducktor.screenshotDisclaimer,
    );

    // The download notices follow the language too: models first, then the
    // alpha note, which reuses the shared status text as its message.
    const ducktorNotices = page.locator(".ducktor__notices .notice");
    await expect(ducktorNotices).toHaveCount(2);
    await expect(ducktorNotices.nth(0).locator(".notice__title")).toHaveText(
      dictionary.ducktor.notices.models.title,
    );
    await expect(ducktorNotices.nth(0).locator(".notice__text")).toHaveText(
      dictionary.ducktor.notices.models.text,
    );
    await expect(ducktorNotices.nth(1).locator(".notice__title")).toHaveText(
      dictionary.ducktor.notices.alpha.title,
    );
    await expect(ducktorNotices.nth(1).locator(".notice__text")).toHaveText(
      dictionary.ducktor.status,
    );

    // The intro block follows the language too: the four paragraphs, the
    // three emphasized words and the two examples stay intact after the
    // live translation.
    const ducktorDescription = page.locator(".ducktor__description");
    const ducktorParagraphs = ducktorDescription.locator("p");
    await expect(ducktorParagraphs).toHaveCount(4);
    await expect(ducktorParagraphs.nth(0)).toHaveText(
      dictionary.ducktor.description.intro,
    );
    await expect(ducktorParagraphs.nth(1)).toHaveText(
      [
        dictionary.ducktor.description.freeLead,
        dictionary.ducktor.description.free,
        dictionary.ducktor.description.joinerFree,
        dictionary.ducktor.description.openSource,
        dictionary.ducktor.description.mid,
        dictionary.ducktor.description.offline,
        dictionary.ducktor.description.tail,
      ].join(""),
    );
    await expect(ducktorParagraphs.nth(2)).toHaveText(
      dictionary.ducktor.description.featuresLead,
    );
    await expect(ducktorParagraphs.nth(3)).toHaveText(
      dictionary.ducktor.description.closing,
    );
    await expect(ducktorDescription.locator("strong")).toHaveCount(3);
    await expect(ducktorDescription.locator("ul li")).toHaveCount(2);
    // The requested Spanish wording, hardcoded (not an echo of the
    // dictionary).
    if (language.code === "es") {
      await expect(ducktorParagraphs.nth(1)).toHaveText(
        "Esta aplicación es gratuita y de código abierto. La primera vez que la instales, deberás descargar el modelo de IA que más te guste (o varios). Después, funcionará totalmente offline (sin necesidad de internet).",
      );
    }

    // And the home card follows too (badge and tagline). All three cards
    // aimed at developers carry the developer badge: the two Opencode
    // plugin cards and cb-skills.
    await page.goto("/");
    await expect(
      page.locator(".product-card:not([aria-hidden]) .badge--dev"),
    ).toHaveText([
      dictionary.products.forDevelopers,
      dictionary.products.forDevelopers,
      dictionary.products.forDevelopers,
    ]);
    await expect(
      productCardLink(page, "OpenAI Use (Opencode plugin)").locator(
        ".product-card__tagline",
      ),
    ).toHaveText(dictionary.products.openaiUse.tagline);

    // The requested Spanish card wording, hardcoded (not an echo of the
    // dictionary).
    if (language.code === "es") {
      await expect(
        productCardLink(page, "OpenAI Use (Opencode plugin)").locator(
          ".product-card__tagline",
        ),
      ).toHaveText(
        "Plugin para Opencode que muestra el consumo en tiempo real de tu suscripción de OpenAI (ChatGPT).",
      );
    }

    // Spelling check on the rendered text (not an echo of the dictionary):
    // "gratiso" is not an Italian word, so every free badge must read
    // "Gratis".
    if (language.code === "it") {
      const freeBadges = page.locator(
        ".product-card:not([aria-hidden]) .badge--free",
      );
      await expect(freeBadges).toHaveCount(5);
      for (const badge of await freeBadges.all()) {
        await expect(badge).toHaveText("Gratis");
      }
    }
  });
}

test("theme toggle swaps the Opencode logo on the page and the home card", async ({
  page,
}) => {
  const dictionary = translations[DEFAULT_LANGUAGE];
  await page.goto("/openai-use");
  const darkLogo = page.locator(
    ".openai-use__logo-img:not(.openai-use__logo-img--light)",
  );
  const lightLogo = page.locator(".openai-use__logo-img--light");

  // Dark theme by default: the light-ink file is shown, and the two
  // informational notices are visible with their accent-colored icons.
  await expect(darkLogo).toBeVisible();
  await expect(lightLogo).toBeHidden();
  await expect(darkLogo).toHaveAttribute(
    "src",
    "/assets/opencode-logo-transparent-dark.svg",
  );
  await expect(lightLogo).toHaveAttribute(
    "src",
    "/assets/opencode-logo-transparent-light.svg",
  );
  const pageNotices = page.locator(".openai-use__notices .notice");
  await expect(pageNotices).toHaveCount(2);
  for (let i = 0; i < 2; i++) {
    await expect(pageNotices.nth(i)).toBeVisible();
    await expect(pageNotices.nth(i).locator(".notice__icon svg")).toHaveCount(
      1,
    );
  }
  await expect(page.locator(".theme-toggle__btn")).toHaveAttribute(
    "aria-label",
    dictionary.theme.toggleToLight,
  );

  await page.locator(".theme-toggle__btn").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(darkLogo).toBeHidden();
  await expect(lightLogo).toBeVisible();
  // The notices keep their tinted panel in the light theme as well.
  for (let i = 0; i < 2; i++) {
    await expect(pageNotices.nth(i)).toBeVisible();
  }
  await expect(page.locator(".theme-toggle__btn")).toHaveAttribute(
    "aria-label",
    dictionary.theme.toggleToDark,
  );

  // The preference persists and the home card shows its light logo file.
  await page.goto("/");
  const cardLogo = productCardLink(
    page,
    "OpenAI Use (Opencode plugin)",
  ).locator(".product-card__logo");
  await expect(
    cardLogo.locator(
      "img.product-card__logo-img:not(.product-card__logo-img--alt)",
    ),
  ).toBeHidden();
  await expect(
    cardLogo.locator("img.product-card__logo-img--alt"),
  ).toBeVisible();
});

test("reaches the OpenAI Use page from the home card without horizontal overflow", async ({
  page,
}) => {
  await page.goto("/");
  const oss = page.locator(".carousel").nth(1);
  const card = productCardLink(page, "OpenAI Use (Opencode plugin)");
  const dotsGroup = oss.locator(".carousel__dots");
  if (await dotsGroup.isVisible()) {
    await dotsGroup
      .locator('.carousel__dot[aria-label="OpenAI Use (Opencode plugin)"]')
      .click();
    // The pointer dot click snaps the card into view but keeps the glide
    // running (only keyboard-visible focus pauses the carousel), so stop
    // the autoplay explicitly: the card must hold still for the real
    // pointer click below.
    await oss.locator(".carousel__pause").click();
  }
  await card.click();
  await expect(page).toHaveURL(/\/openai-use\/?$/);

  // None of the affected pages may scroll horizontally.
  for (const url of ["/openai-use", "/ducktor", "/"]) {
    await page.goto(url);
    const overflow = await page.evaluate(
      () =>
        Math.max(
          document.documentElement.scrollWidth,
          document.body.scrollWidth,
        ) - document.documentElement.clientWidth,
    );
    expect(overflow, `horizontal overflow on ${url}`).toBeLessThanOrEqual(0);
  }
});

test("install commands wrap instead of scrolling at 320 px", async ({
  page,
}) => {
  // Narrowest realistic phone: the install command must wrap inside its box
  // instead of becoming a horizontally scrollable region (WCAG 1.4.10 /
  // 2.1.1), and the page must not scroll horizontally.
  await page.setViewportSize({ width: 320, height: 800 });
  const commands = [
    {
      url: "/openai-use",
      selector: ".openai-use__code",
      texts: [
        "opencode plugin add 'github:Celtic-Bytes/gpt-use-plugin#v0.6.0'",
      ],
    },
    {
      url: "/system-resources",
      selector: ".system-resources__code",
      texts: [
        "opencode plugin add 'github:Celtic-Bytes/system-resources-plugin#v0.1.0'",
      ],
    },
    {
      url: "/cb-skills",
      selector: ".cb-skills__code",
      texts: [
        "npx skills add Celtic-Bytes/cb-skills --agent opencode --skill '*' --yes",
        "npx skills add Celtic-Bytes/cb-skills --agent opencode --skill cb-goal-loop --yes",
      ],
    },
  ];
  for (const { url, selector, texts } of commands) {
    await page.goto(url);
    const blocks = page.locator(`main ${selector}`);
    await expect(blocks).toHaveCount(texts.length);
    for (let i = 0; i < texts.length; i++) {
      const pre = blocks.nth(i);
      const state = await pre.evaluate((el) => {
        const style = getComputedStyle(el);
        return {
          text: el.textContent,
          whiteSpace: style.whiteSpace,
          scrollWidth: el.scrollWidth,
          clientWidth: el.clientWidth,
          pageOverflow:
            Math.max(
              document.documentElement.scrollWidth,
              document.body.scrollWidth,
            ) - document.documentElement.clientWidth,
        };
      });
      // The DOM text stays exact: wrapping is visual only.
      expect(state.text, `${url} command ${i}`).toBe(texts[i]);
      expect(state.whiteSpace).toBe("pre-wrap");
      // No horizontal scrolling inside the box...
      expect(
        state.scrollWidth,
        `${url} command ${i} must not scroll inside its box`,
      ).toBeLessThanOrEqual(state.clientWidth + 1);
      // ...and none on the page either.
      expect(
        state.pageOverflow,
        `horizontal overflow on ${url}`,
      ).toBeLessThanOrEqual(0);
    }
  }
});

test("reaches the System Resources page from the home card and shows its content", async ({
  page,
}) => {
  const dictionary = translations[DEFAULT_LANGUAGE];

  // Follow the new card through the carousel: focusing its dot also pauses
  // the auto-advance, then Enter on the card opens the page.
  await page.goto("/");
  const oss = page.locator(".carousel").nth(1);
  const card = productCardLink(page, "System Resources (Opencode Plugin)");
  const dotsGroup = oss.locator(".carousel__dots");
  if (await dotsGroup.isVisible()) {
    const dot = dotsGroup.locator(
      '.carousel__dot[aria-label="System Resources (Opencode Plugin)"]',
    );
    await dot.focus();
    await dot.press("Enter");
  }
  await card.focus();
  await card.press("Enter");
  await expect(page).toHaveURL(/\/system-resources\/?$/);

  // Title: the exact requested product name in every language, plus the
  // dictionary.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "System Resources (Opencode Plugin)",
  );
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    dictionary.systemResources.title,
  );

  // The opening paragraph, composed from the dictionary fragments in
  // order (the product name is emphasized and the brand link sits
  // between the two intro fragments).
  const description = page.locator(".system-resources__description");
  await expect(description.locator("p").nth(0)).toHaveText(
    [
      dictionary.systemResources.description.intro.name,
      dictionary.systemResources.description.intro.beforeOpencode,
      dictionary.pluginLinks.opencode,
      dictionary.systemResources.description.intro.afterOpencode,
    ].join(""),
  );
  // The paragraph mentions the brand twice: the first occurrence is the
  // link itself, the second one stays plain text.
  const brandMentions = await description
    .locator("p")
    .first()
    .evaluate((el) => (el.textContent ?? "").match(/Opencode/g)?.length ?? 0);
  expect(brandMentions, "the intro mentions Opencode exactly twice").toBe(2);
  await expect(description.locator("p").first().locator("a")).toHaveCount(1);

  // The three notices (compatibility, alpha, bug reports) sit beneath the
  // intro, each carrying its title, text and decorative icon.
  const notices = page.locator(".system-resources__notices .notice");
  const noticeKeys = ["compatibility", "alpha", "bugs"] as const;
  await expect(notices).toHaveCount(3);
  for (let i = 0; i < noticeKeys.length; i++) {
    const entry = dictionary.systemResources.notices[noticeKeys[i]];
    await expect(notices.nth(i).locator(".notice__title")).toHaveText(
      entry.title,
    );
    await expect(notices.nth(i).locator(".notice__text")).toHaveText(
      entry.text,
    );
    await expect(notices.nth(i).locator(".notice__icon svg")).toBeVisible();
  }
  if ((page.viewportSize()?.width ?? 0) >= 1280) {
    // Desktop: the three notices share one row, compatibility first.
    const first = await notices.nth(0).boundingBox();
    const last = await notices.nth(2).boundingBox();
    expect(first, "first notice has a box").not.toBeNull();
    expect(last, "last notice has a box").not.toBeNull();
    expect(last!.x).toBeGreaterThan(first!.x);
    expect(last!.y).toBe(first!.y);
  }

  // The two interface screenshots load for real, each at its intrinsic
  // size, beside their translated side text; the images are decorative.
  const shots = page.locator(".system-resources__screenshot img");
  const sides = page.locator(".system-resources__screenshot-side");
  const expected = [
    { src: "/assets/system-resources-sidepanel.png", width: 560, height: 350 },
    {
      src: "/assets/system-resources-condensed.png",
      width: 1592,
      height: 205,
    },
  ];
  for (let i = 0; i < expected.length; i++) {
    await expect(shots.nth(i)).toHaveAttribute("src", expected[i].src);
    // Lazy-loaded images only load once scrolled into view; the property
    // checks poll until the real dimensions arrive.
    await shots.nth(i).scrollIntoViewIfNeeded();
    await expect(shots.nth(i)).toHaveJSProperty(
      "naturalWidth",
      expected[i].width,
    );
    await expect(shots.nth(i)).toHaveJSProperty(
      "naturalHeight",
      expected[i].height,
    );
    await expect(sides.nth(i)).toHaveText(
      dictionary.systemResources.screenshots[i],
    );
  }

  // Desktop: the condensed screenshot renders 1.44x the sidebar width —
  // its row gives the figure 72% of the row (7fr of 25fr) while the
  // sidebar row stays symmetric.
  if ((page.viewportSize()?.width ?? 0) >= 1280) {
    const figures = page.locator(".system-resources__screenshot");
    const sidebarBox = await figures.nth(0).boundingBox();
    const condensedBox = await figures.nth(1).boundingBox();
    expect(sidebarBox, "sidebar figure has a box").not.toBeNull();
    expect(condensedBox, "condensed figure has a box").not.toBeNull();
    expect(
      condensedBox!.width / sidebarBox!.width,
      "the condensed screenshot is 1.44x the sidebar one",
    ).toBeCloseTo(1.44, 2);
  }

  // Install section: the tagged Git package command (the E2E pins the
  // user-visible version on purpose) and the reload note.
  await expect(page.locator(".system-resources__code code")).toHaveText(
    "opencode plugin add 'github:Celtic-Bytes/system-resources-plugin#v0.1.0'",
  );
  await expect(page.locator(".system-resources__reload-note")).toHaveText(
    [
      dictionary.systemResources.reloadNote.before,
      "/reload",
      dictionary.systemResources.reloadNote.after,
    ].join(""),
  );

  // The single CTA points at the repository root (href only — no external
  // browsing happens).
  const project = page.getByRole("link", {
    name: dictionary.pluginLinks.project,
    exact: true,
  });
  await expect(project).toHaveAttribute(
    "href",
    "https://github.com/Celtic-Bytes/system-resources-plugin",
  );
  await expect(project).toHaveAttribute("target", "_blank");
  await expect(project).toHaveAttribute("rel", "noopener noreferrer");
  await expect(project.locator("img")).toHaveAttribute(
    "src",
    "/assets/github-mark.svg",
  );

  // Shared plugin-page chrome: one brand link inside the first paragraph,
  // one repository CTA, no heading links, no "TUI" or old brand casing.
  await expectPluginPageChrome(page, ".system-resources__description");

  // No horizontal overflow at this viewport width (the test runs on both
  // the desktop and the mobile project).
  const overflow = await page.evaluate(
    () =>
      Math.max(
        document.documentElement.scrollWidth,
        document.body.scrollWidth,
      ) - document.documentElement.clientWidth,
  );
  expect(
    overflow,
    "horizontal overflow on /system-resources",
  ).toBeLessThanOrEqual(0);

  // The longer title is not clipped at any viewport width (this test runs
  // on the desktop and the 390 px mobile project): the heading text fits
  // inside the heading box and the box stays inside the viewport.
  const titleMetrics = await page
    .getByRole("heading", { level: 1 })
    .evaluate((el) => ({
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      left: el.getBoundingClientRect().left,
      right: el.getBoundingClientRect().right,
    }));
  expect(
    titleMetrics.scrollWidth,
    "the title must not overflow its box",
  ).toBeLessThanOrEqual(titleMetrics.clientWidth + 1);
  expect(titleMetrics.left).toBeGreaterThanOrEqual(0);
  expect(
    titleMetrics.right,
    "the title must stay inside the viewport",
  ).toBeLessThanOrEqual(page.viewportSize()!.width + 1);

  // Desktop: the screenshots alternate with their side text — the sidebar
  // figure left of its text on row one, the condensed text left of the
  // strip figure on row two below it — and both figures stay fully inside
  // the viewport. On narrow viewports everything stacks in DOM order
  // (figure, text, figure, text) instead.
  const figures = page.locator(".system-resources__screenshot");
  if ((page.viewportSize()?.width ?? 0) >= 1280) {
    const sidebar = await figures.nth(0).boundingBox();
    const strip = await figures.nth(1).boundingBox();
    const sidebarText = await sides.nth(0).boundingBox();
    const stripText = await sides.nth(1).boundingBox();
    expect(sidebar, "sidebar figure has a box").not.toBeNull();
    expect(strip, "strip figure has a box").not.toBeNull();
    expect(sidebarText, "sidebar text has a box").not.toBeNull();
    expect(stripText, "strip text has a box").not.toBeNull();
    // Row one: the sidebar figure sits left of its text on the same row.
    expect(sidebar!.x + sidebar!.width).toBeLessThanOrEqual(sidebarText!.x + 1);
    expect(sidebar!.y).toBeLessThan(sidebarText!.y + sidebarText!.height);
    expect(sidebarText!.y).toBeLessThan(sidebar!.y + sidebar!.height);
    // Row two: the strip text sits left of the strip figure, below the
    // sidebar figure.
    expect(stripText!.x + stripText!.width).toBeLessThanOrEqual(strip!.x + 1);
    expect(strip!.y).toBeGreaterThan(sidebar!.y);
    expect(stripText!.y).toBeLessThan(strip!.y + strip!.height);
    expect(strip!.y).toBeLessThan(stripText!.y + stripText!.height);
    const viewportWidth = page.viewportSize()!.width;
    for (const box of [sidebar!, strip!]) {
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(viewportWidth);
    }
  } else {
    const boxes = [];
    for (const element of [
      figures.nth(0),
      sides.nth(0),
      figures.nth(1),
      sides.nth(1),
    ]) {
      const box = await element.boundingBox();
      expect(box, "stacked element has a box").not.toBeNull();
      boxes.push(box!);
    }
    for (let i = 1; i < boxes.length; i++) {
      expect(
        boxes[i].y,
        `stacked element ${i} sits below element ${i - 1}`,
      ).toBeGreaterThan(boxes[i - 1].y);
    }
  }
});

// ---------------------------------------------------------------------------
// The cb-skills product page (displayed brand CB_SKILLS_BRAND): reached from
// the home carousel card with the keyboard. The nine skill ids, the two
// agent ids and the install content are invariant: the tests hardcode the
// commands and the repository URL below, independently of the production
// constants the page derives from its repository slug. Only the surrounding
// copy is translated, so the content checks assert the invariant structure
// plus one representative description per group. Then the Spanish pass and
// the theme behavior and size of the masked Lucide mark on the page and the
// home card.
// ---------------------------------------------------------------------------

// Expected invariant cb-skills content, hardcoded independently of the
// production module (the page derives commands and URL from one slug).
const CB_SKILLS_INSTALL_ALL =
  "npx skills add Celtic-Bytes/cb-skills --agent opencode --skill '*' --yes";
const CB_SKILLS_INSTALL_ONE =
  "npx skills add Celtic-Bytes/cb-skills --agent opencode --skill cb-goal-loop --yes";
const CB_SKILLS_REPOSITORY_URL = "https://github.com/Celtic-Bytes/cb-skills";

test("cb-skills page is reached from the home card and shows its content", async ({
  page,
  request,
}) => {
  const dictionary = translations[DEFAULT_LANGUAGE];

  // Reach the page through the carousel with the keyboard. Reduced motion
  // freezes the glide, so the manual selection below is deterministic.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await useCarouselViewport(page);
  await page.goto("/");
  const oss = page.locator(".carousel").nth(1);
  const card = productCardLink(page, CB_SKILLS_BRAND);
  const dotsGroup = oss.locator(".carousel__dots");
  if (await dotsGroup.isVisible()) {
    const dot = dotsGroup.locator(
      `.carousel__dot[aria-label="${CB_SKILLS_BRAND}"]`,
    );
    await dot.focus();
    await dot.press("Enter");
    await expect(dot).toHaveAttribute("aria-current", "true");
  }
  await card.focus();
  await card.press("Enter");
  await expect(page).toHaveURL(/\/cb-skills\/?$/);

  // The displayed brand is the invariant name in every language.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    CB_SKILLS_BRAND,
  );

  // The hero is two paragraphs: the plain intro text, then the summary
  // around the two emphasized words, which are real <strong> leaves. The
  // old SKILL.md code element is gone.
  const description = page.locator(".cb-skills__description");
  await expect(description.locator("p")).toHaveCount(2);
  await expect(description.locator("p").first()).toHaveText(
    dictionary.cbSkills.description.intro,
  );
  await expect(description.locator("code")).toHaveCount(0);
  await expect(description.locator("strong")).toHaveText([
    dictionary.cbSkills.description.summary.free,
    dictionary.cbSkills.description.summary.openSource,
  ]);
  await expect(description.locator("p").nth(1)).toHaveText(
    [
      dictionary.cbSkills.description.summary.beforeFree,
      dictionary.cbSkills.description.summary.free,
      dictionary.cbSkills.description.summary.between,
      dictionary.cbSkills.description.summary.openSource,
      dictionary.cbSkills.description.summary.after,
    ].join(""),
  );

  // Skills panel: the nine verbatim ids in the stable display order and a
  // representative translated description.
  const panels = page.locator(".cb-skills__panel");
  const skillsPanel = panels.nth(0);
  await expect(skillsPanel.locator("h2")).toHaveText(
    dictionary.cbSkills.skillsTitle,
  );
  await expect(skillsPanel.locator(".cb-skills__item-title code")).toHaveText([
    "cb-goal-loop",
    "cb-improve-seo",
    "cb-improve-a11y",
    "cb-improve-llamacpp-config",
    "cb-teach-me",
    "cb-pr-message",
    "cb-make-prototype",
    "cb-app-screenshots",
    "cb-plan-handoff",
  ]);
  await expect(skillsPanel.locator(".cb-skills__item-text").first()).toHaveText(
    dictionary.cbSkills.skills[0].description,
  );

  // The llama.cpp card is matched by its invariant heading rather than by
  // its position, so a description inserted into the wrong slot cannot
  // pass: the exact English description must be visible under that heading.
  const llamacppCard = skillsPanel.locator(".cb-skills__item").filter({
    has: page.getByRole("heading", {
      level: 3,
      name: "cb-improve-llamacpp-config",
      exact: true,
    }),
  });
  await expect(llamacppCard).toHaveCount(1);
  const llamacppText = llamacppCard.locator(".cb-skills__item-text");
  await expect(llamacppText).toHaveText(
    "Automatically benchmark different llama.cpp configurations and recommend the best one for your model and your computer.",
  );
  await expect(llamacppText).toBeVisible();
  await expect(
    skillsPanel
      .locator(".cb-skills__item")
      .filter({ hasText: "cb-app-screenshots" })
      .locator(".cb-skills__item-text"),
  ).toHaveText(
    "Create screenshots of your product for your website, documentation and more.",
  );

  // Agents panel: the two verbatim agent ids in order and a representative
  // translated description.
  const agentsPanel = panels.nth(1);
  await expect(agentsPanel.locator("h2")).toHaveText(
    dictionary.cbSkills.agentsTitle,
  );
  await expect(agentsPanel.locator(".cb-skills__item-title code")).toHaveText([
    "coordinator",
    "local-worker",
  ]);
  await expect(agentsPanel.locator(".cb-skills__item-text").first()).toHaveText(
    dictionary.cbSkills.agents[0].description,
  );

  // The agents lead: three short paragraphs (workflow, local-execution
  // example, pair requirement) in the panel styling, each a single
  // text-only leaf, plus the invariant claims they carry: the pair names
  // attributed to this project, the ChatGPT/Qwen example and the
  // both-agents requirement.
  const agentLeads = agentsPanel.locator(".cb-skills__panel-lead");
  await expect(agentLeads).toHaveCount(3);
  await expect(agentLeads.nth(0)).toHaveText(
    dictionary.cbSkills.agentsLead.workflow,
  );
  await expect(agentLeads.nth(1)).toHaveText(
    dictionary.cbSkills.agentsLead.example,
  );
  await expect(agentLeads.nth(2)).toHaveText(
    dictionary.cbSkills.agentsLead.pair,
  );
  await expect(agentLeads.nth(0)).toContainText("coordinator");
  await expect(agentLeads.nth(0)).toContainText("local-worker");
  await expect(agentLeads.nth(0)).toContainText("included in this project");
  await expect(agentLeads.nth(1)).toContainText("ChatGPT");
  await expect(agentLeads.nth(1)).toContainText("Qwen");
  await expect(agentLeads.nth(2)).toContainText("both agents");

  // Install section: heading and the two CLI commands verbatim (the test
  // constants own the canonical slug independently of the page; the page
  // documents the commands, it never executes them).
  const install = page.locator(".cb-skills__install");
  await expect(install.locator("h2")).toHaveText(
    dictionary.cbSkills.installTitle,
  );
  await expect(install.locator(".cb-skills__code")).toHaveText([
    CB_SKILLS_INSTALL_ALL,
    CB_SKILLS_INSTALL_ONE,
  ]);

  // The agents note keeps its three paragraphs — the plain lead, the
  // paths paragraph around the two invariant path code elements in the
  // fixed order documented in types.ts, and the plain pair reminder —
  // and the caution below it warns against overwriting existing agent
  // files.
  const note = install.locator(".cb-skills__agents-note");
  await expect(note).toHaveCount(3);
  await expect(note.nth(0)).toHaveText(dictionary.cbSkills.agentsInstall.lead);
  await expect(note.nth(1)).toHaveText(
    dictionary.cbSkills.agentsInstall.projectIntro +
      ".opencode/agents/" +
      dictionary.cbSkills.agentsInstall.projectJoiner +
      "~/.config/opencode/agents/" +
      dictionary.cbSkills.agentsInstall.globalTail,
  );
  await expect(note.nth(2)).toHaveText(
    dictionary.cbSkills.agentsInstall.pairNote,
  );
  await expect(note.locator("code")).toHaveText([
    ".opencode/agents/",
    "~/.config/opencode/agents/",
  ]);
  await expect(install.locator(".cb-skills__agents-caution")).toHaveText(
    dictionary.cbSkills.agentsInstall.caution,
  );

  // The page must not scroll horizontally.
  const overflow = await page.evaluate(
    () =>
      Math.max(
        document.documentElement.scrollWidth,
        document.body.scrollWidth,
      ) - document.documentElement.clientWidth,
  );
  expect(overflow, "horizontal overflow on /cb-skills").toBeLessThanOrEqual(0);

  // The vendored artwork is served with its license notice intact.
  const artwork = await request.get("/assets/brain-circuit.svg");
  expect(artwork.status()).toBe(200);
  const svg = await artwork.text();
  expect(svg).toContain("ISC License");
  expect(svg).toContain("Lucide Icons and Contributors");
});

test("translates the cb-skills page into Spanish and keeps the invariant identifiers", async ({
  page,
}) => {
  const dictionary = translations["es"];
  // The requested Spanish wording, hardcoded (not an echo of the
  // dictionary).
  const installTitleEs = "Instalación";
  // The requested wording for the llama.cpp card, also hardcoded.
  const llamacppDescriptionEs =
    "Prueba automáticamente distintas configuraciones de llama.cpp y te recomienda la mejor para tu modelo y tu ordenador.";
  await page.goto("/cb-skills");
  await page.locator(".lang-switcher__btn").click();
  await page.locator('[data-lang="es"]').click();

  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  // The displayed brand is invariant: the h1 stays "Celticbytes skills".
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    CB_SKILLS_BRAND,
  );

  // The install heading and the hero follow the live switch in the
  // requested Spanish wording (hardcoded, not an echo of the dictionary).
  await expect(page.locator(".cb-skills__install-title")).toHaveText(
    installTitleEs,
  );
  const description = page.locator(".cb-skills__description");
  await expect(description.locator("p").first()).toHaveText(
    "Celticbytes skills es un paquete de skills y agentes de inteligencia artificial para el desarrollo de software.",
  );
  // The two emphasized words are real <strong> leaves carrying the
  // meaningful Spanish tokens.
  await expect(description.locator("strong")).toHaveText([
    "gratuito",
    "código abierto",
  ]);
  await expect(description.locator("p").nth(1)).toHaveText(
    "Este paquete es totalmente gratuito y de código abierto. Las skills funcionan con los entornos que admiten el formato Agent Skills, como OpenCode, GitHub Copilot y Claude Code.",
  );
  await expect(
    page
      .locator(".cb-skills__panel")
      .nth(0)
      .locator(".cb-skills__item-text")
      .first(),
  ).toHaveText(dictionary.cbSkills.skills[0].description);

  // The llama.cpp card shows the exact requested Spanish sentence, matched
  // by its invariant heading rather than by its position.
  const llamacppCardEs = page
    .locator(".cb-skills__panel")
    .nth(0)
    .locator(".cb-skills__item")
    .filter({
      has: page.getByRole("heading", {
        level: 3,
        name: "cb-improve-llamacpp-config",
        exact: true,
      }),
    });
  await expect(llamacppCardEs.locator(".cb-skills__item-text")).toHaveText(
    llamacppDescriptionEs,
  );
  await expect(
    page
      .locator(".cb-skills__item")
      .filter({ hasText: "cb-app-screenshots" })
      .locator(".cb-skills__item-text"),
  ).toHaveText(
    "Crea capturas de tu producto para poder usarlas en web, documentación, etc.",
  );

  // The three agents-lead paragraphs follow the switch too, keeping the
  // invariant identifiers (this-project attribution, coordinator,
  // local-worker, ChatGPT, Qwen) and the both-agents requirement.
  const agentLeads = page
    .locator(".cb-skills__panel")
    .nth(1)
    .locator(".cb-skills__panel-lead");
  await expect(agentLeads).toHaveCount(3);
  await expect(agentLeads.nth(0)).toHaveText(
    dictionary.cbSkills.agentsLead.workflow,
  );
  await expect(agentLeads.nth(0)).toContainText("este proyecto");
  await expect(agentLeads.nth(0)).toContainText("coordinator");
  await expect(agentLeads.nth(0)).toContainText("local-worker");
  await expect(agentLeads.nth(1)).toHaveText(
    dictionary.cbSkills.agentsLead.example,
  );
  await expect(agentLeads.nth(1)).toContainText("ChatGPT");
  await expect(agentLeads.nth(1)).toContainText("Qwen");
  await expect(agentLeads.nth(2)).toHaveText(
    dictionary.cbSkills.agentsLead.pair,
  );
  await expect(agentLeads.nth(2)).toContainText("ambos agentes");

  // The shared source link opens the repository root.
  const cta = page.getByRole("link", {
    name: dictionary.pluginLinks.project,
  });
  await expect(cta).toHaveCount(1);
  await expect(cta).toHaveAttribute("href", CB_SKILLS_REPOSITORY_URL);
  await expect(cta.locator("img.plugin-project-link__mark")).toBeVisible();

  // The two install commands stay verbatim in every language.
  await expect(page.locator(".cb-skills__code")).toHaveText([
    CB_SKILLS_INSTALL_ALL,
    CB_SKILLS_INSTALL_ONE,
  ]);

  // The choice persists across a reload: the language and the translated
  // hero, strong leaves included, survive the reload.
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.locator(".cb-skills__install-title")).toHaveText(
    installTitleEs,
  );
  await expect(description.locator("strong")).toHaveText([
    "gratuito",
    "código abierto",
  ]);
  // The llama.cpp card keeps the same Spanish sentence across the reload.
  await expect(llamacppCardEs.locator(".cb-skills__item-text")).toHaveText(
    llamacppDescriptionEs,
  );
});

test("cb-skills masked mark follows the theme on the page and the home card", async ({
  page,
}) => {
  // Resolve the accent-ink token as an actual computed color (the masks
  // paint with it): a probe span lets getComputedStyle resolve the var()
  // for the active theme.
  const inkColor = () =>
    page.evaluate(() => {
      const probe = document.createElement("span");
      probe.style.backgroundColor = "var(--color-accent-ink)";
      document.body.append(probe);
      const color = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return color;
    });

  // Masked-mark state: the mask URL never changes; the painted color is the
  // accent-ink token of the active theme. The suite targets Chromium, which
  // supports the standard maskImage property.
  const markState = (selector: string) =>
    page.evaluate((sel) => {
      const el = document.querySelector<HTMLElement>(sel)!;
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return {
        mask: style.maskImage,
        color: style.backgroundColor,
        width: rect.width,
        height: rect.height,
      };
    }, selector);

  const pageMask = ".cb-skills__mark-mask";
  const pageShell = ".cb-skills__mark";
  const cardMask = ".product-card:not([aria-hidden]) .product-card__logo-mask";

  // Dark theme by default (no stored preference, no data-theme attribute).
  await page.goto("/cb-skills");
  await expect(page.locator("html")).not.toHaveAttribute("data-theme");
  const darkInk = await inkColor();
  const darkPage = await markState(pageMask);
  const darkShell = await markState(pageShell);
  expect(darkPage.mask).toContain("/assets/brain-circuit.svg");
  expect(darkPage.color).toBe(darkInk);
  // Sub-pixel layout noise: compare within a tiny tolerance (the suite's
  // geometry convention), still tight enough to catch a real size change.
  // The drawing fills its shell: the mask measures exactly the shell's
  // square box, so there is no dead margin inside the responsive square.
  // The shell itself keeps the explicit 250 px cap on desktop and shrinks
  // below it with the column on narrow screens.
  expect(darkShell.width).toBeCloseTo(darkShell.height, 2);
  expect(darkPage.width).toBeCloseTo(darkShell.width, 2);
  expect(darkPage.height).toBeCloseTo(darkShell.height, 2);
  if ((page.viewportSize()?.width ?? 0) > 640) {
    // Desktop: the shell reaches its cap.
    expect(darkShell.width).toBeCloseTo(250, 2);
    expect(darkShell.height).toBeCloseTo(250, 2);
  } else {
    // Mobile: the shell is responsive and never exceeds the cap; at this
    // width the column may still be wider than the cap, so the shell can
    // measure exactly the cap.
    expect(darkShell.width).toBeLessThanOrEqual(250);
  }

  // The home card mask paints the same token with the same URL, at its own
  // unchanged 72 px size (independent of the enlarged page mark).
  await page.goto("/");
  const darkCard = await markState(cardMask);
  expect(darkCard.mask).toContain("/assets/brain-circuit.svg");
  expect(darkCard.color).toBe(darkInk);
  expect(darkCard.width).toBeCloseTo(72, 2);
  expect(darkCard.height).toBeCloseTo(72, 2);

  // Toggle to light: the token changes and both marks follow, the mask
  // URLs staying invariant.
  await page.locator(".theme-toggle__btn").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  const lightInk = await inkColor();
  expect(lightInk).not.toBe(darkInk);
  const lightCard = await markState(cardMask);
  expect(lightCard.color).toBe(lightInk);
  expect(lightCard.mask).toBe(darkCard.mask);

  await page.goto("/cb-skills");
  const lightPage = await markState(pageMask);
  expect(lightPage.color).toBe(lightInk);
  expect(lightPage.mask).toBe(darkPage.mask);

  // The preference persists across a reload and keeps the light ink.
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  const reloaded = await markState(pageMask);
  expect(reloaded.color).toBe(lightInk);

  // The mark stays fully contained at the narrowest realistic phone
  // width: the square shrinks with its column — no clipping, no
  // horizontal page overflow — instead of overflowing the viewport. The
  // drawing still fills the shrunk shell exactly: at this width the art
  // already takes the full available slot.
  await page.setViewportSize({ width: 320, height: 800 });
  const narrow = await markState(pageMask);
  const narrowShell = await markState(pageShell);
  expect(narrow.width).toBeCloseTo(narrow.height, 2);
  expect(narrow.width).toBeCloseTo(narrowShell.width, 2);
  expect(narrow.height).toBeCloseTo(narrowShell.height, 2);
  const containment = await page.evaluate(() => {
    const mark = document.querySelector<HTMLElement>(".cb-skills__mark")!;
    const mask = document.querySelector<HTMLElement>(".cb-skills__mark-mask")!;
    const markRect = mark.getBoundingClientRect();
    const maskRect = mask.getBoundingClientRect();
    return {
      viewportWidth: document.documentElement.clientWidth,
      markLeft: markRect.left,
      markRight: markRect.right,
      markWidth: markRect.width,
      maskWidth: maskRect.width,
      overflow:
        Math.max(
          document.documentElement.scrollWidth,
          document.body.scrollWidth,
        ) - document.documentElement.clientWidth,
    };
  });
  expect(
    containment.overflow,
    "horizontal overflow on /cb-skills at 320 px",
  ).toBeLessThanOrEqual(0);
  expect(containment.markLeft).toBeGreaterThanOrEqual(0);
  expect(containment.markRight).toBeLessThanOrEqual(containment.viewportWidth);
  expect(
    containment.maskWidth,
    "the mask must fill the mark box exactly at 320 px",
  ).toBeCloseTo(containment.markWidth, 2);
});

test("theme toggle swaps the Opencode logo on the System Resources page and the home card", async ({
  page,
}) => {
  await page.goto("/system-resources");
  const darkLogo = page.locator(
    ".system-resources__logo-img:not(.system-resources__logo-img--light)",
  );
  const lightLogo = page.locator(".system-resources__logo-img--light");

  // Dark theme by default: the file served to the dark theme is shown.
  await expect(darkLogo).toBeVisible();
  await expect(lightLogo).toBeHidden();
  await expect(darkLogo).toHaveAttribute(
    "src",
    "/assets/opencode-logo-transparent-dark.svg",
  );
  await expect(lightLogo).toHaveAttribute(
    "src",
    "/assets/opencode-logo-transparent-light.svg",
  );

  await page.locator(".theme-toggle__btn").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(darkLogo).toBeHidden();
  await expect(lightLogo).toBeVisible();

  // The preference persists and the home card shows its light logo file.
  await page.goto("/");
  const cardLogo = productCardLink(
    page,
    "System Resources (Opencode Plugin)",
  ).locator(".product-card__logo");
  await expect(
    cardLogo.locator(
      "img.product-card__logo-img:not(.product-card__logo-img--alt)",
    ),
  ).toBeHidden();
  await expect(
    cardLogo.locator("img.product-card__logo-img--alt"),
  ).toBeVisible();
});

test("translates the System Resources page and its home card into Spanish", async ({
  page,
}) => {
  const dictionary = translations.es;
  // The requested Spanish wording, hardcoded (not an echo of the
  // dictionary): the one independent prose check, reused after reload.
  const introSpanish =
    "System Resources es un plugin para Opencode que muestra en tiempo real las lecturas de CPU, RAM, swap y GPU en la terminal. Es extremadamente útil si ejecutas modelos locales y necesitas ver en tiempo real qué recursos consumen sin salir de Opencode.";

  await page.goto("/system-resources");
  await page.locator(".lang-switcher__btn").click();
  await page.locator('[data-lang="es"]').click();

  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  // The page title is the exact requested string in every language.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "System Resources (Opencode Plugin)",
  );

  const firstIntro = page.locator(".system-resources__description p").first();
  await expect(firstIntro).toHaveText(introSpanish);
  // The single brand link survives the live switch: one text-only anchor
  // to the official site inside the first paragraph.
  const brand = firstIntro.locator("a");
  await expect(brand).toHaveCount(1);
  await expect(brand).toHaveAttribute("href", "https://opencode.ai/");
  await expect(brand).toHaveText(dictionary.pluginLinks.opencode);

  // The three notices (compatibility, alpha, bug reports) follow the
  // language switch and keep their icons; the project CTA keeps its
  // GitHub icon.
  const notices = page.locator(".system-resources__notices .notice");
  await expect(notices).toHaveCount(3);
  const noticeKeys = ["compatibility", "alpha", "bugs"] as const;
  for (let i = 0; i < noticeKeys.length; i++) {
    await expect(notices.nth(i).locator(".notice__text")).toHaveText(
      dictionary.systemResources.notices[noticeKeys[i]].text,
    );
    await expect(notices.nth(i).locator(".notice__icon svg")).toBeVisible();
  }
  await expect(
    page
      .getByRole("link", { name: dictionary.pluginLinks.project })
      .locator("img"),
  ).toHaveAttribute("src", "/assets/github-mark.svg");

  // The choice persists across a reload and navigation.
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(
    page.locator(".system-resources__description p").first(),
  ).toHaveText(introSpanish);

  await page.goto("/");
  await expect(
    productCardLink(page, "System Resources (Opencode Plugin)").locator(
      ".product-card__tagline",
    ),
  ).toHaveText(dictionary.products.systemResources.tagline);
});

test("footer contact link reaches the contact page with the LinkedIn channel", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await expect(page.locator(".hero__logo")).toBeVisible();
  await page
    .getByRole("link", { name: translations[DEFAULT_LANGUAGE].footer.contact })
    .click();
  await expect(page).toHaveURL(/\/contact\/?$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    translations[DEFAULT_LANGUAGE].footer.contact,
  );

  // No email address or mailto link remains on the page. The text assertion
  // uses a generic email-pattern regex so no concrete address appears here.
  await expect(page.locator("body")).not.toContainText(
    /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i,
  );
  await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);

  // Translated lead and the LinkedIn link: exact canonical profile URL
  // (no tracking parameters), new tab, safe rel, icon and label present.
  const dictionary = translations[DEFAULT_LANGUAGE];
  await expect(page.locator(".content-page__lead")).toHaveText(
    dictionary.contact.lead,
  );
  const linkedIn = page.getByRole("link", {
    name: dictionary.contact.linkedIn,
  });
  await expect(linkedIn).toHaveAttribute(
    "href",
    "https://www.linkedin.com/in/stephane-margini/",
  );
  await expect(linkedIn).toHaveAttribute("target", "_blank");
  await expect(linkedIn).toHaveAttribute("rel", "noopener noreferrer");
  await expect(linkedIn.locator("svg")).toHaveCount(1);
  await expect(linkedIn.locator("svg")).toHaveAttribute("aria-hidden", "true");

  // The CTA is centered, at least 44 px tall and compact: its width is the
  // icon, the label and one rem of padding per side (the screen-reader-only
  // note is out of flow).
  const ctaGeometry = await page.evaluate(() => {
    const container = document.querySelector<HTMLElement>(
      ".content-page .container",
    )!;
    const el = document.querySelector<HTMLElement>(".content-page__button")!;
    const cs = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    const icon = el.querySelector<SVGElement>("svg")!.getBoundingClientRect();
    const label = el
      .querySelector<HTMLElement>("[data-i18n]")!
      .getBoundingClientRect();
    const centerOf = (element: HTMLElement) => {
      const box = element.getBoundingClientRect();
      return box.left + box.width / 2;
    };
    return {
      offsetFromCenter: Math.abs(centerOf(el) - centerOf(container)),
      width: rect.width,
      height: rect.height,
      contentWidth: icon.width + label.width + parseFloat(cs.columnGap),
      paddingLeft: cs.paddingLeft,
      paddingRight: cs.paddingRight,
      display: cs.display,
    };
  });
  expect(ctaGeometry.offsetFromCenter, "the CTA must be centered").toBeLessThan(
    2,
  );
  expect(ctaGeometry.paddingLeft).toBe("16px");
  expect(ctaGeometry.paddingRight).toBe("16px");
  expect(ctaGeometry.display).toBe("inline-flex");
  expect(
    ctaGeometry.height,
    "the CTA must keep its 44 px touch target",
  ).toBeGreaterThanOrEqual(44);
  expect(
    Math.abs(ctaGeometry.width - ctaGeometry.contentWidth - 32),
    "the CTA width must be its content plus one rem per side",
  ).toBeLessThan(2);

  // A real keyboard activation opens a new tab. The LinkedIn request is
  // intercepted so no external network call happens and no availability of
  // the profile is claimed — only the requested URL is captured.
  const requests: string[] = [];
  await context.route("**/*linkedin.com/**", (route) => {
    requests.push(route.request().url());
    return route.abort();
  });
  await linkedIn.focus();
  const [popup] = await Promise.all([
    context.waitForEvent("page"),
    linkedIn.press("Enter"),
  ]);
  await expect.poll(() => requests.length).toBeGreaterThan(0);
  expect(requests[0]).toBe("https://www.linkedin.com/in/stephane-margini/");
  // The original tab stays on /contact.
  await expect(page).toHaveURL(/\/contact\/?$/);
  await popup.close();

  // The CTA keeps its themed pill under both themes.
  const darkBg = await page
    .locator(".content-page__button")
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  await page.locator(".theme-toggle__btn").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  const lightBg = await page
    .locator(".content-page__button")
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(darkBg).not.toBe("rgba(0, 0, 0, 0)");
  expect(lightBg).not.toBe("rgba(0, 0, 0, 0)");
});

test("about page is reachable by keyboard and shows the biography with its portrait", async ({
  page,
}) => {
  const dictionary = translations[DEFAULT_LANGUAGE];
  const isDesktop = (page.viewportSize()?.width ?? 0) >= 768;

  // The header link sits to the right of the Software dropdown on desktop
  // and stays visible on mobile.
  await page.goto("/");
  const headerAbout = page.locator(".site-nav a[href='/about']");
  await expect(headerAbout).toHaveCount(1);
  await expect(headerAbout).toHaveText(dictionary.footer.about);
  if (isDesktop) {
    const dropdown = (await page.locator(".site-nav__dropdown").boundingBox())!;
    const about = (await headerAbout.boundingBox())!;
    expect(
      about.x,
      "the About link must start right of the dropdown",
    ).toBeGreaterThan(dropdown.x + dropdown.width);
    expect(
      Math.abs(about.y + about.height / 2 - (dropdown.y + dropdown.height / 2)),
      "the About link must share the dropdown's row",
    ).toBeLessThan(20);
  } else {
    await expect(headerAbout).toBeVisible();
  }

  // Keyboard activation from the header link.
  await headerAbout.focus();
  await expect(headerAbout).toBeFocused();
  await headerAbout.press("Enter");
  await expect(page).toHaveURL(/\/about\/?$/);

  // The footer link reaches the same page by keyboard too.
  await page.goto("/contact");
  const footerAbout = page.locator(".site-footer a[href='/about']");
  await footerAbout.focus();
  await expect(footerAbout).toBeFocused();
  await footerAbout.press("Enter");
  await expect(page).toHaveURL(/\/about\/?$/);

  // Title and portrait.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    dictionary.footer.about,
  );
  const portrait = page.locator("img.content-page__portrait");
  await expect(portrait).toHaveAttribute(
    "src",
    "/assets/stephane-portrait.jpg",
  );
  await expect(portrait).toHaveAttribute("width", "526");
  await expect(portrait).toHaveAttribute("height", "534");
  await expect(portrait).toHaveJSProperty("naturalWidth", 526);
  await expect(portrait).toHaveJSProperty("naturalHeight", 534);
  await expect(portrait).toHaveJSProperty("complete", true);
  // Square CSS box rendered as a circle.
  const box = (await portrait.boundingBox())!;
  expect(Math.abs(box.width - box.height), "box must be square").toBeLessThan(
    1,
  );
  const styles = await portrait.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { borderRadius: cs.borderRadius, objectFit: cs.objectFit };
  });
  expect(styles.borderRadius).toBe("50%");
  expect(styles.objectFit).toBe("cover");

  // Centered text container with six left-aligned paragraphs: the
  // greeting, the segmented intro around the inline brand, then the
  // remaining four paragraphs.
  const body = page.locator(".content-page__body");
  await expect(body.locator("p")).toHaveCount(6);
  await expect(body.locator("p").nth(0)).toHaveText(
    dictionary.about.paragraphs[0],
  );
  await expect(body.locator("p").nth(5)).toHaveText(
    dictionary.about.paragraphs[4],
  );
  // The intro paragraph composes the localized segments around the inline
  // brand, with the punctuation attached to the wordmark.
  await expect(body.locator("p").nth(1)).toHaveText(
    `${dictionary.about.intro.beforeBrand}celticbytes${dictionary.about.intro.afterBrand}`,
  );
  const centers = await page.evaluate(() => {
    const centerOf = (el: Element) => {
      const rect = el.getBoundingClientRect();
      return rect.left + rect.width / 2;
    };
    return {
      container: centerOf(
        document.querySelector<HTMLElement>(".content-page .container")!,
      ),
      body: centerOf(
        document.querySelector<HTMLElement>(".content-page__body")!,
      ),
      button: centerOf(
        document.querySelector<HTMLElement>(".content-page__button")!,
      ),
      paragraphAlign: getComputedStyle(
        document.querySelector<HTMLElement>(".content-page__body p")!,
      ).textAlign,
      promptAlign: getComputedStyle(
        document.querySelector<HTMLElement>(".content-page__prompt")!,
      ).textAlign,
    };
  });
  expect(
    Math.abs(centers.body - centers.container),
    "the text block must be centered",
  ).toBeLessThan(2);
  expect(["left", "start"]).toContain(centers.paragraphAlign);
  expect(centers.promptAlign).toBe("center");

  // The inline brand inherits the size of its paragraph while keeping the
  // header's display typeface, weight and accent on "bytes".
  const brand = await page.evaluate(() => {
    const inline = document.querySelector<HTMLElement>(
      ".content-page__body .wordmark--inline",
    )!;
    const header = document.querySelector<HTMLElement>(
      ".site-header .wordmark",
    )!;
    return {
      inlineSize: getComputedStyle(inline).fontSize,
      paragraphSize: getComputedStyle(inline.closest("p")!).fontSize,
      inlineFamily: getComputedStyle(inline).fontFamily,
      headerFamily: getComputedStyle(header).fontFamily,
      inlineWeight: getComputedStyle(inline).fontWeight,
      headerWeight: getComputedStyle(header).fontWeight,
      emColor: getComputedStyle(inline.querySelector<HTMLElement>("em")!).color,
      headerEmColor: getComputedStyle(header.querySelector<HTMLElement>("em")!)
        .color,
    };
  });
  expect(
    brand.inlineSize,
    "the inline brand must inherit the paragraph size",
  ).toBe(brand.paragraphSize);
  expect(brand.inlineFamily).toBe(brand.headerFamily);
  expect(brand.inlineWeight).toBe(brand.headerWeight);
  expect(brand.emColor).toBe(brand.headerEmColor);

  // The footer lists its links in the stable order FAQ, About, Contact,
  // Support.
  const footerLinks = page.locator(".site-footer a.site-footer__link");
  await expect(footerLinks).toHaveCount(4);
  await expect(footerLinks.nth(0)).toHaveAttribute("href", "/faq");
  await expect(footerLinks.nth(1)).toHaveAttribute("href", "/about");
  await expect(footerLinks.nth(2)).toHaveAttribute("href", "/contact");
  await expect(footerLinks.nth(3)).toHaveAttribute(
    "href",
    TRACKED_SUPPORT_HREF,
  );

  // Closing prompt and the centered CTA journey to /contact.
  await expect(page.locator(".content-page__prompt")).toHaveText(
    dictionary.about.contactPrompt,
  );
  const cta = page.locator(".content-page__button");
  await expect(cta).toHaveText(dictionary.footer.contact);
  await expect(cta).toHaveAttribute("href", "/contact");
  expect(
    Math.abs(
      (await cta.boundingBox())!.x +
        (await cta.boundingBox())!.width / 2 -
        centers.container,
    ),
    "the CTA must be centered",
  ).toBeLessThan(2);
  // The CTA keeps a compact, content-driven width: one rem of padding per
  // side, an intrinsic size (no stretching) and at least a 44 px target.
  const ctaGeometry = await page.evaluate(() => {
    const el = document.querySelector<HTMLElement>(".content-page__button")!;
    const cs = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(el);
    return {
      width: rect.width,
      height: rect.height,
      contentWidth: range.getBoundingClientRect().width,
      paddingLeft: cs.paddingLeft,
      paddingRight: cs.paddingRight,
      display: cs.display,
    };
  });
  expect(ctaGeometry.paddingLeft).toBe("16px");
  expect(ctaGeometry.paddingRight).toBe("16px");
  expect(ctaGeometry.display).toBe("inline-flex");
  expect(
    ctaGeometry.height,
    "the CTA must keep its 44 px touch target",
  ).toBeGreaterThanOrEqual(44);
  expect(
    Math.abs(ctaGeometry.width - ctaGeometry.contentWidth - 32),
    "the CTA width must be its content plus one rem per side",
  ).toBeLessThan(2);
  await cta.click();
  await expect(page).toHaveURL(/\/contact\/?$/);

  // No horizontal overflow on the about page at this viewport.
  await page.goto("/about");
  const overflow = await page.evaluate(
    () =>
      Math.max(
        document.documentElement.scrollWidth,
        document.body.scrollWidth,
      ) - document.documentElement.clientWidth,
  );
  expect(overflow, "horizontal overflow on /about").toBeLessThanOrEqual(0);
});

test("translates about and contact into Spanish and persists the choice", async ({
  page,
}) => {
  const dictionary = translations["es"];
  await page.goto("/about");
  await page.locator(".lang-switcher__btn").click();
  await page.locator('[data-lang="es"]').click();

  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  // Main title, nav and footer use the shared markers.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    dictionary.footer.about,
  );
  // The portrait alt is localized too, not left at the static English one.
  await expect(page.locator("img.content-page__portrait")).toHaveAttribute(
    "alt",
    dictionary.about.portraitAlt,
  );
  await expect(page.locator(".site-nav a[href='/about']")).toHaveText(
    dictionary.footer.about,
  );
  await expect(page.locator(".site-footer a[href='/about']")).toHaveText(
    dictionary.footer.about,
  );
  // The requested Spanish wording, hardcoded (not an echo of the dictionary).
  await expect(page.locator(".content-page__body p").first()).toHaveText(
    "¡Hola a todos!",
  );
  await expect(page.locator(".content-page__prompt")).toHaveText(
    dictionary.about.contactPrompt,
  );
  await expect(page.locator(".content-page__button")).toHaveText(
    dictionary.footer.contact,
  );

  // CTA journey to /contact keeps the language; the nested LinkedIn SVG
  // survives the language change.
  await page.locator(".content-page__button").click();
  await expect(page).toHaveURL(/\/contact\/?$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    dictionary.footer.contact,
  );
  await expect(page.locator(".content-page__lead")).toHaveText(
    dictionary.contact.lead,
  );
  const linkedIn = page.getByRole("link", {
    name: dictionary.contact.linkedIn,
  });
  await expect(linkedIn.locator("svg")).toHaveCount(1);
  await expect(linkedIn.locator("span").first()).toHaveText(
    dictionary.contact.linkedIn,
  );

  // The choice persists on reload and across other routes.
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.locator(".content-page__lead")).toHaveText(
    dictionary.contact.lead,
  );
  // The placeholder hints follow the persisted choice on the fresh load
  // too: the fields are located by their visible labels, and the client
  // initialization re-applies the persisted Spanish over the document,
  // which is always prerendered in the default language.
  await expect(
    page.getByLabel(dictionary.contact.emailLabel, { exact: true }),
  ).toHaveAttribute("placeholder", dictionary.contact.emailPlaceholder);
  await expect(
    page.getByLabel(dictionary.contact.messageLabel, { exact: true }),
  ).toHaveAttribute("placeholder", dictionary.contact.messagePlaceholder);
  await page.goto("/faq");
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.locator(".site-footer a[href='/about']")).toHaveText(
    dictionary.footer.about,
  );

  // The inline brand survives the Spanish switch and reload: the localized
  // segments stay around the wordmark, and the running-text typography
  // (inherited size, accent) persists.
  await page.goto("/about");
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  // The localized portrait alt survives the persisted choice on a fresh load.
  await expect(page.locator("img.content-page__portrait")).toHaveAttribute(
    "alt",
    dictionary.about.portraitAlt,
  );
  await expect(page.locator(".content-page__body p").nth(1)).toHaveText(
    `${dictionary.about.intro.beforeBrand}celticbytes${dictionary.about.intro.afterBrand}`,
  );
  const spanishBrand = await page.evaluate(() => {
    const inline = document.querySelector<HTMLElement>(
      ".content-page__body .wordmark--inline",
    )!;
    const em = inline.querySelector<HTMLElement>("em")!;
    return {
      inlineSize: getComputedStyle(inline).fontSize,
      paragraphSize: getComputedStyle(inline.closest("p")!).fontSize,
      emColor: getComputedStyle(em).color,
    };
  });
  expect(spanishBrand.inlineSize).toBe(spanishBrand.paragraphSize);
  expect(spanishBrand.emColor).not.toBe("rgba(0, 0, 0, 0)");
});

test("only about carries the advisory noimageindex and robots scopes the portrait", async ({
  page,
}) => {
  const routes = [
    "/",
    "/about",
    "/cb-skills",
    "/contact",
    "/faq",
    "/meovies",
    "/ducktor",
    "/openai-use",
    "/system-resources",
    "/support",
  ];
  for (const url of routes) {
    await page.goto(url);
    const metas = page.locator('meta[name="robots"]');
    if (url === "/about") {
      await expect(metas).toHaveCount(1);
      await expect(metas).toHaveAttribute("content", "noimageindex");
    } else {
      await expect(metas).toHaveCount(0);
    }
  }

  // robots.txt only discourages crawling of the portrait and declares the
  // generated sitemap; the portrait is still publicly served (advisory
  // hints, no copy prevention). The blank line and the Sitemap declaration
  // sit below the two original lines, which stay intact.
  const robots = await page.request.get("/robots.txt");
  expect(robots.status()).toBe(200);
  const lines = (await robots.text()).trim().split("\n");
  expect(lines).toEqual([
    "User-agent: *",
    "Disallow: /assets/stephane-portrait.jpg",
    "",
    "Sitemap: https://celticbytes.com/sitemap-index.xml",
  ]);
  const portrait = await page.request.get("/assets/stephane-portrait.jpg");
  expect(portrait.status()).toBe(200);

  // The generated sitemap lists every route exactly once as an absolute
  // URL in the internal link form (no trailing slash; the root keeps it),
  // with no portrait or extra URL. The browser's DOMParser parses the XML
  // without running any script; a parse failure surfaces as a parsererror
  // element instead of the sitemap root.
  const sitemaps = await page.evaluate(async () => {
    const load = async (path: string) => {
      const response = await fetch(path);
      const doc = new DOMParser().parseFromString(
        await response.text(),
        "application/xml",
      );
      return {
        status: response.status,
        contentType: response.headers.get("content-type") ?? "",
        parseError: doc.getElementsByTagName("parsererror").length > 0,
        root: doc.documentElement.localName,
        rootNamespace: doc.documentElement.namespaceURI,
        locs: Array.from(doc.getElementsByTagNameNS("*", "loc")).map(
          (loc) => loc.textContent ?? "",
        ),
      };
    };
    return {
      index: await load("/sitemap-index.xml"),
      map: await load("/sitemap-0.xml"),
    };
  });

  for (const [name, sitemap] of Object.entries(sitemaps)) {
    expect(sitemap.status, `${name} status`).toBe(200);
    // Servers may append parameters such as charset to the XML media type;
    // only the base type identifies the payload.
    const mediaType = sitemap.contentType.split(";")[0].trim();
    expect(["text/xml", "application/xml"], `${name} content type`).toContain(
      mediaType,
    );
    expect(sitemap.parseError, `${name} parses as XML`).toBe(false);
    expect(sitemap.rootNamespace, `${name} namespace`).toBe(
      "http://www.sitemaps.org/schemas/sitemap/0.9",
    );
  }
  expect(sitemaps.index.root).toBe("sitemapindex");
  expect(sitemaps.map.root).toBe("urlset");
  expect(sitemaps.index.locs).toEqual([
    "https://celticbytes.com/sitemap-0.xml",
  ]);
  // The same routes list drives the expectation: each absolute URL appears
  // exactly once, so the sorted comparison also rejects duplicates and any
  // extra entry.
  const expectedLocs = routes
    .map((route) => `https://celticbytes.com${route}`)
    .sort();
  expect(sitemaps.map.locs).toHaveLength(expectedLocs.length);
  expect(sitemaps.map.locs.slice().sort()).toEqual(expectedLocs);
});

for (const content of ["short", "empty", "long"]) {
  test(`footer keeps its size and follows ${content} main content`, async ({
    page,
  }) => {
    await page.goto("/contact");
    await page.evaluate(() => document.fonts.ready);
    const originalHeight = await page
      .locator(".site-footer")
      .evaluate((footer) => footer.getBoundingClientRect().height);

    await page.locator("main").evaluate((main, variant) => {
      if (variant === "empty") main.replaceChildren();
      if (variant === "short") {
        // The contact page carries the contact form now, so its natural
        // content is taller than the viewport: build explicitly short
        // content instead of relying on the host page's length. The
        // invariant under test is the footer's reaction to short main
        // content, not any page's current size.
        main.replaceChildren();
        const block = document.createElement("p");
        block.textContent = "Short content.";
        main.append(block);
      }
      if (variant === "long") {
        const block = document.createElement("div");
        block.style.height = "200vh";
        main.append(block);
      }
    }, content);

    const layout = await page.evaluate(() => {
      const main = document.querySelector("main")!.getBoundingClientRect();
      const footer = document
        .querySelector(".site-footer")!
        .getBoundingClientRect();
      return {
        mainBottom: main.bottom,
        footerTop: footer.top,
        footerBottom: footer.bottom,
        footerHeight: footer.height,
        viewportHeight: window.innerHeight,
      };
    });

    expect(Math.abs(layout.footerHeight - originalHeight)).toBeLessThan(1);
    expect(layout.footerTop).toBeGreaterThanOrEqual(layout.mainBottom - 1);
    if (content === "long") {
      expect(layout.footerTop).toBeGreaterThan(layout.viewportHeight);
    } else {
      expect(
        Math.abs(layout.footerBottom - layout.viewportHeight),
      ).toBeLessThan(1);
    }
  });
}

// ---------------------------------------------------------------------------
// Support page (/support): voluntary contributions via a hosted Stripe
// Payment Link. With no explicit STRIPE_SUPPORT_PAYMENT_LINK override the
// shipped default (production) link applies, so the default build already
// offers the checkout: the checkoutIntro (ending with the sentence that
// the payment link opens in a new tab), the payment-data Notice, one branded new-tab CTA link
// (a text-only anchor showing the localized label `support.contribute`;
// its accessible description is the visible intro — the CTA carries no
// tooltip) armed only by
// JavaScript, and the no-JavaScript fallback. There is never an amount or
// method panel, radio or form, and arbitrary query input never reaches
// the checkout. The header heart and footer link carry the tracked
// internal href. The "configured Stripe checkout" suite below runs the
// same expectations against the production default and, when built with
// the synthetic override, against that fixture instead.
// ---------------------------------------------------------------------------

/** The shipped default payment link (src/lib/support-checkout.ts). */
const PRODUCTION_STRIPE_PAYMENT_LINK =
  "https://buy.stripe.com/cNi14g4Iq0CSeC3gHs1Nu00";
/** Synthetic build-time override used for the opt-in checkout suite. */
const SYNTHETIC_STRIPE_PAYMENT_LINK = "https://buy.stripe.com/test_synthetic";
const SYNTHETIC_INVALID_STRIPE_PAYMENT_LINK =
  "https://buy.stripe.com/test_synthetic?";
// The gates compare the environment to the fixtures directly, never
// through the production validator, so a validator regression cannot
// silently skip a suite. An unset override means the production default;
// a synthetic override means the synthetic fixture.
const checkoutBuildEnv = process.env.STRIPE_SUPPORT_PAYMENT_LINK;
const isSyntheticCheckoutBuild =
  checkoutBuildEnv === SYNTHETIC_STRIPE_PAYMENT_LINK;
const isInvalidConfiguredBuild =
  checkoutBuildEnv === SYNTHETIC_INVALID_STRIPE_PAYMENT_LINK;
const EXPECTED_STRIPE_BASE = isSyntheticCheckoutBuild
  ? SYNTHETIC_STRIPE_PAYMENT_LINK
  : PRODUCTION_STRIPE_PAYMENT_LINK;

/**
 * The exact user-facing checkout CTA labels, pinned per locale so a
 * dictionary edit cannot silently regress the expected wording.
 */
const PINNED_SUPPORT_CONTRIBUTE: Record<Language, string> = {
  en: "Click here to support us",
  es: "Clic aquí para apoyarnos",
  fr: "Cliquez ici pour nous soutenir",
  it: "Clicca qui per sostenerci",
  de: "Hier klicken, um uns zu unterstützen",
};

/**
 * The exact accessible phrase of the handwritten thank-you artwork
 * (SupportThanks), pinned per locale so a dictionary edit cannot silently
 * regress the wording the paired SVG writes out. The assets live in
 * src/assets/support-thanks/ and must stay aligned with these phrases
 * (README.md documents the alignment rule).
 */
const PINNED_SUPPORT_THANKS: Record<Language, string> = {
  en: "Thank you very much",
  es: "Muchas gracias",
  fr: "Merci beaucoup",
  it: "Grazie mille",
  de: "Vielen Dank",
};

/**
 * The visible checkout intro paragraph's id: the CTA's
 * `aria-describedby` accessible description (src/pages/support.astro).
 */
const CHECKOUT_INTRO_ID = "support-checkout-intro";

/**
 * Shared geometry and hit-test evidence for the header support heart
 * pill, called by the 320 px localization test and by the both-theme
 * heart test (once per theme) so the evidence stays in one place. The
 * painted pill must match the theme button and keep the language
 * button's height within 1 px, the glyph must match the visible theme
 * icon, and the invisible 44x44 px hit area around the ring (WCAG
 * 2.5.5) must still catch real pointer input: probes near the four
 * edges and corners of that area — outside the painted ring — must hit
 * the link, and the sibling controls must stay hittable. One
 * page.evaluate per call; the caller only sets up the state.
 */
async function expectHeartPillGeometry(page: Page): Promise<void> {
  const evidence = await page.evaluate(() => {
    const link = document.querySelector<HTMLElement>(".site-header__support")!;
    const theme = document.querySelector<HTMLElement>(".theme-toggle__btn")!;
    const lang = document.querySelector<HTMLElement>(".lang-switcher__btn")!;
    const themeIcon = Array.from(
      document.querySelectorAll<HTMLElement>(".theme-toggle__icon"),
    ).find((icon) => !icon.hidden)!;
    const hitsSelf = (x: number, y: number, el: HTMLElement): boolean => {
      const top = document.elementFromPoint(x, y);
      return top === el || el.contains(top);
    };
    const hb = link.getBoundingClientRect();
    const tb = theme.getBoundingClientRect();
    const gb = lang.getBoundingClientRect();
    const ib = link.querySelector("svg")!.getBoundingClientRect();
    const tib = themeIcon.getBoundingClientRect();
    const cx = hb.x + hb.width / 2;
    const cy = hb.y + hb.height / 2;
    const reach = 21;
    const ringHits = [
      [0, -reach],
      [0, reach],
      [-reach, 0],
      [reach, 0],
      [-reach, -reach],
      [reach, -reach],
      [-reach, reach],
      [reach, reach],
    ].map(([dx, dy]) => hitsSelf(cx + dx, cy + dy, link));
    return {
      widthDelta: Math.abs(hb.width - tb.width),
      heightDelta: Math.abs(hb.height - tb.height),
      langHeightDelta: Math.abs(hb.height - gb.height),
      iconWidthDelta: Math.abs(ib.width - tib.width),
      iconHeightDelta: Math.abs(ib.height - tib.height),
      ringHits,
      themeHit: hitsSelf(tb.x + tb.width / 2, tb.y + tb.height / 2, theme),
      langHit: hitsSelf(gb.x + gb.width / 2, gb.y + gb.height / 2, lang),
    };
  });
  expect(
    evidence.widthDelta,
    "the heart pill must match the theme button's width",
  ).toBeLessThanOrEqual(0.5);
  expect(
    evidence.heightDelta,
    "the heart pill must match the theme button's height",
  ).toBeLessThanOrEqual(0.5);
  expect(
    evidence.langHeightDelta,
    "the heart pill height must stay within 1 px of the language button's",
  ).toBeLessThanOrEqual(1);
  expect(
    evidence.iconWidthDelta,
    "the heart glyph must match the visible theme glyph's width",
  ).toBeLessThanOrEqual(0.5);
  expect(
    evidence.iconHeightDelta,
    "the heart glyph must match the visible theme glyph's height",
  ).toBeLessThanOrEqual(0.5);
  expect(
    evidence.ringHits.every(Boolean),
    "the 44x44 px hit area around the heart ring must stay hittable",
  ).toBe(true);
  expect(
    evidence.themeHit,
    "the theme button must stay hittable next to the heart",
  ).toBe(true);
  expect(
    evidence.langHit,
    "the language button must stay hittable next to the heart",
  ).toBe(true);
}

test("support page: footer keyboard journey, checkout CTA and skip-link order", async ({
  page,
}) => {
  await page.goto("/");

  const footerSupport = page.locator(
    `.site-footer a[href='${TRACKED_SUPPORT_HREF}']`,
  );
  await expect(footerSupport).toHaveText(en.footer.support);
  await footerSupport.focus();
  await footerSupport.press("Enter");
  await page.waitForURL(/\/support\/?(\?.*)?$/);
  expect(
    new URL(page.url()).search,
    "the footer link carries the tracked source",
  ).toBe(TRACKED_SUPPORT_QUERY);

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    en.support.title,
  );
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    en.meta.pageDescriptions.support,
  );
  await expect(page.locator(".content-page__lead")).toHaveText(
    en.support.intro,
  );
  await expect(page.locator(".support__voluntary")).toHaveText(
    en.support.voluntary,
  );
  await expect(page.locator(".support__checkout-intro")).toHaveText(
    en.support.checkoutIntro,
  );
  // The payment-data statement sits in the shared Notice panel, below the
  // checkout intro, with its decorative lock icon.
  const paymentNotice = page.locator(".support__notice .notice");
  await expect(paymentNotice).toHaveCount(1);
  await expect(paymentNotice.locator(".notice__title")).toHaveText(
    en.support.notices.paymentData.title,
  );
  await expect(paymentNotice.locator(".notice__text")).toHaveText(
    en.support.notices.paymentData.text,
  );
  await expect(paymentNotice.locator(".notice__icon svg")).toHaveCount(1);
  // The payment-data notice uses the green (success) variant: the
  // modifier class, and the rule/icon painted with the dark-theme
  // success green (#57c98b) while the text stays the normal ink.
  await expect(paymentNotice).toHaveClass(/notice--success/);
  const successPaint = await page.evaluate(() => {
    const notice = document.querySelector<HTMLElement>(
      ".support__notice .notice",
    )!;
    const icon = notice.querySelector<HTMLElement>(".notice__icon")!;
    const text = notice.querySelector<HTMLElement>(".notice__text")!;
    return {
      borderLeftColor: getComputedStyle(notice).borderLeftColor,
      iconColor: getComputedStyle(icon).color,
      textColor: getComputedStyle(text).color,
    };
  });
  expect(successPaint.borderLeftColor).toBe("rgb(87, 201, 139)");
  expect(successPaint.iconColor).toBe("rgb(87, 201, 139)");
  expect(successPaint.textColor).not.toBe(successPaint.iconColor);
  // All three prose paragraphs share the normal text color (not muted).
  const proseColors = await page.evaluate(() => {
    const colorOf = (selector: string) =>
      getComputedStyle(document.querySelector<HTMLElement>(selector)!).color;
    return [
      colorOf(".content-page__lead"),
      colorOf(".support__voluntary"),
      colorOf(".support__checkout-intro"),
    ];
  });
  expect(proseColors, "prose paragraphs share one text color").toEqual([
    proseColors[0],
    proseColors[0],
    proseColors[0],
  ]);

  // No preview panel anywhere: no ribbon in a valid build, no inputs,
  // no form, no amount/method radios.
  await expect(page.locator("main .development-ribbon")).toHaveCount(0);
  await expect(page.locator("main input")).toHaveCount(0);
  await expect(page.locator("main [role='radio']")).toHaveCount(0);
  await expect(page.locator("form")).toHaveCount(0);

  // The single branded checkout CTA: one new-tab text-only link armed
  // with the tracked source, its accessible name equal to the visible
  // label, and its accessible description taken from the visible
  // checkout intro (the CTA carries no tooltip).
  const link = page.locator("[data-support-checkout-link]");
  await expect(link).toHaveCount(1);
  await expect(link).toHaveAttribute(
    "href",
    `${EXPECTED_STRIPE_BASE}?client_reference_id=${TRACKED_SUPPORT_SOURCE}`,
  );
  await expect(link).toHaveText(en.support.contribute);
  await expect(link).toHaveAccessibleName(en.support.contribute);
  await expect(link).toHaveAccessibleDescription(en.support.checkoutIntro);
  await expect(link).toHaveAttribute("referrerpolicy", "no-referrer");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  await expect(link).toHaveAttribute("aria-describedby", CHECKOUT_INTRO_ID);
  // Text-only anchor: no image inside the link.
  await expect(link.locator("img")).toHaveCount(0);
  await expect(page.locator("[data-support-checkout-fallback]")).toBeHidden();
  expect(
    (await link.boundingBox())!.height,
    "the checkout link keeps a >= 44 px touch target",
  ).toBeGreaterThanOrEqual(44);
  const contrast = await page.evaluate(() => {
    const el = document.querySelector<HTMLElement>(
      "[data-support-checkout-link]",
    )!;
    const cs = getComputedStyle(el);
    return { color: cs.color, background: cs.backgroundColor };
  });
  expect(
    contrastRatio(contrast.color, contrast.background),
    "CTA text vs its brand fill",
  ).toBeGreaterThanOrEqual(4.5);

  // Keyboard journey: skip link lands on main, then a real Tab walk
  // reaches the CTA, which keeps a visible focus ring. The CTA has no
  // tooltip to show or dismiss, so focus simply stays on it.
  await page.keyboard.press("Tab");
  const skip = page.locator(".skip-link");
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
  await tabToControl(page, "[data-support-checkout-link]");
  await expect(link).toBeFocused();
  const ring = await page.evaluate(() => {
    const cs = getComputedStyle(
      document.querySelector<HTMLElement>("[data-support-checkout-link]")!,
    );
    return { style: cs.outlineStyle, width: cs.outlineWidth };
  });
  expect(ring.style, "focused CTA must show a ring").not.toBe("none");
  expect(parseFloat(ring.width)).toBeGreaterThanOrEqual(3);
  await expect(link).toBeFocused();
});

test("support page: Spanish localization persists and holds at 320 px in both themes", async ({
  page,
}) => {
  await page.goto("/support");

  await page.locator(".lang-switcher__btn").click();
  await page.locator('[data-lang="es"]').click();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page).toHaveTitle(formatPageTitle(es.support.title));
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    es.meta.pageDescriptions.support,
  );
  await expect(
    page.locator(`.site-footer a[href='${TRACKED_SUPPORT_HREF}']`),
  ).toHaveText(es.footer.support);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    es.support.title,
  );
  await expect(page.locator(".content-page__lead")).toHaveText(
    es.support.intro,
  );
  await expect(page.locator(".support__voluntary")).toHaveText(
    es.support.voluntary,
  );
  await expect(page.locator(".support__checkout-intro")).toHaveText(
    es.support.checkoutIntro,
  );
  // The exact Spanish intro copy pinned as literals, including the
  // new-tab warning: a dictionary edit cannot silently regress it.
  await expect(page.locator(".support__checkout-intro")).toHaveText(
    "Elige el importe y el método de pago en una página segura. El enlace de pago se abre en una pestaña nueva.",
  );
  // Exact Spanish notice copy pinned as literals so a dictionary edit
  // cannot silently regress the required wording. The dictionary-driven
  // rendering is covered per language by expectSupportCopyLocalization.
  await expect(page.locator(".support__notice .notice__title")).toHaveText(
    "Seguridad y privacidad",
  );
  await expect(page.locator(".support__notice .notice__text")).toHaveText(
    "Vas a ser redirigido a una página segura. Nosotros no almacenamos ni recibimos ninguna información del pago.",
  );
  const link = page.locator("[data-support-checkout-link]");
  await expect(link).toHaveText(es.support.contribute);
  // Exact Spanish label and native accessible name, pinned as literals so
  // a dictionary edit cannot silently regress the required copy.
  await expect(link).toHaveText("Clic aquí para apoyarnos");
  await expect(link).toHaveAccessibleName("Clic aquí para apoyarnos");
  // The accessible description comes from the visible Spanish intro.
  await expect(link).toHaveAccessibleDescription(es.support.checkoutIntro);
  await expect(link).toHaveAttribute("href", EXPECTED_STRIPE_BASE);
  const heartEs = page.locator(".site-header").getByRole("link", {
    name: es.nav.support,
    exact: true,
  });
  await expect(heartEs).toHaveCount(1);
  await expect(heartEs).toHaveAttribute("href", TRACKED_SUPPORT_HREF);
  await expect(heartEs.locator("svg")).toHaveCount(1);
  // The heart tooltip text and the accessible name pinned as literals:
  // both surfaces render the same requested Spanish copy.
  await expect(heartTip(page)).toHaveText("Apoya nuestros proyectos");
  await expect(heartEs).toHaveAccessibleName("Apoya nuestros proyectos");

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page).toHaveTitle(formatPageTitle(es.support.title));
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    es.meta.pageDescriptions.support,
  );
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    es.support.title,
  );
  await expect(link).toHaveText(es.support.contribute);
  // The intro-backed description survives the reload too.
  await expect(link).toHaveAccessibleDescription(es.support.checkoutIntro);
  await expect(link).toHaveAttribute("href", EXPECTED_STRIPE_BASE);
  await expect(heartEs).toHaveCount(1);
  // The heart copy survives the reload too (persistence pin).
  await expect(heartEs).toHaveAccessibleName("Apoya nuestros proyectos");

  await page.setViewportSize({ width: 320, height: 800 });
  const overflow = () =>
    page.evaluate(
      () =>
        Math.max(
          document.documentElement.scrollWidth,
          document.body.scrollWidth,
        ) - document.documentElement.clientWidth,
    );
  expect(
    await overflow(),
    "horizontal overflow on /support (dark)",
  ).toBeLessThanOrEqual(0);
  // The checkout CTA paints with the shared accent role tokens (the same
  // .content-page__button pill as the rest of the site): resolve the
  // tokens through a probe span — no color literals — and compare them
  // with the link's computed fill and ink. A stale rule referencing a
  // removed token would compute transparent and fail this equality.
  const ctaPaint = () =>
    page.evaluate(() => {
      const link = document.querySelector<HTMLElement>(
        "[data-support-checkout-link]",
      )!;
      const resolve = (token: string) => {
        const probe = document.createElement("span");
        probe.style.backgroundColor = `var(${token})`;
        document.body.append(probe);
        const color = getComputedStyle(probe).backgroundColor;
        probe.remove();
        return color;
      };
      const style = getComputedStyle(link);
      return {
        background: style.backgroundColor,
        color: style.color,
        accent: resolve("--color-accent"),
        onAccent: resolve("--color-on-accent"),
      };
    });
  const darkCtaPaint = await ctaPaint();
  expect(darkCtaPaint.background).toBe(darkCtaPaint.accent);
  expect(darkCtaPaint.color).toBe(darkCtaPaint.onAccent);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expectHeartPillGeometry(page);
  await page.locator(".theme-toggle__btn").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  // The success variant keeps its green in the light theme, with the
  // darker success token (#177245) for contrast on white.
  const lightIconColor = await page.evaluate(
    () =>
      getComputedStyle(
        document.querySelector<HTMLElement>(".support__notice .notice__icon")!,
      ).color,
  );
  expect(lightIconColor).toBe("rgb(23, 114, 69)");
  expect(
    await overflow(),
    "horizontal overflow on /support (light)",
  ).toBeLessThanOrEqual(0);
  // Same token equality in the light theme: the fill and ink keep coming
  // from the role tokens rather than a duplicated scoped palette.
  const lightCtaPaint = await ctaPaint();
  expect(lightCtaPaint.background).toBe(lightCtaPaint.accent);
  expect(lightCtaPaint.color).toBe(lightCtaPaint.onAccent);
});

/**
 * Focused localization and layout evidence for the support copy in the
 * language active on the page: the checkout CTA is a text-only anchor
 * whose visible label is pinned to the expected wording for every locale,
 * the accessible name equals that label (the link carries no aria-label
 * and holds no image), the accessible description comes from the visible
 * checkout intro (the CTA carries no tooltip), the
 * payment-data notice title/text and the header heart tooltip text and
 * accessible name follow the active language, and nothing clips or
 * overflows horizontally: the page does not overflow and the label's
 * own text stays inside the pill box. One page.evaluate per call; the
 * caller only sets up language and viewport.
 */
async function expectSupportCopyLocalization(
  page: Page,
  code: Language,
): Promise<void> {
  const dictionary = translations[code];
  const label = dictionary.support.contribute;
  const link = page.locator("[data-support-checkout-link]");

  // The exact user-facing wording is pinned per locale so a dictionary
  // edit cannot silently regress it.
  expect(
    label,
    `${code}: the checkout CTA label must match the pinned copy`,
  ).toBe(PINNED_SUPPORT_CONTRIBUTE[code]);
  await expect(link, `${code}: link text`).toHaveText(label);
  // Text-only anchor: no image inside the link.
  await expect(
    link.locator("img"),
    `${code}: no image inside the link`,
  ).toHaveCount(0);
  // The whole accessible name is the visible label, computed from content
  // (the link carries no aria-label), and the accessible description
  // comes from the visible checkout intro the link references.
  await expect(link, `${code}: accessible name`).toHaveAccessibleName(label);
  await expect(link).toHaveAttribute("aria-describedby", CHECKOUT_INTRO_ID);
  await expect(
    link,
    `${code}: accessible description`,
  ).toHaveAccessibleDescription(dictionary.support.checkoutIntro);
  // The payment-data notice copy and the header heart tooltip/accessible
  // name are driven by the same data-i18n markers, so they must follow
  // the active language too.
  await expect(
    page.locator(".support__notice .notice__title"),
    `${code}: notice title`,
  ).toHaveText(dictionary.support.notices.paymentData.title);
  await expect(
    page.locator(".support__notice .notice__text"),
    `${code}: notice text`,
  ).toHaveText(dictionary.support.notices.paymentData.text);
  await expect(heartTip(page), `${code}: heart tooltip`).toHaveText(
    dictionary.nav.support,
  );
  await expect(
    page.locator(".site-header__support"),
    `${code}: heart accessible name`,
  ).toHaveAccessibleName(dictionary.nav.support);
  // The handwritten thank-you artwork: exactly one language item is
  // visible (the active one), the wrapper carries the localized phrase as
  // its accessible name, and the injected SVGs stay inert for assistive
  // technology (aria-hidden, nonfocusable). The phrase itself is pinned
  // per locale like the CTA label.
  const thanks = page.locator(".support-thanks");
  expect(
    dictionary.support.thanks,
    `${code}: the artwork phrase must match the pinned copy`,
  ).toBe(PINNED_SUPPORT_THANKS[code]);
  await expect(thanks, `${code}: artwork role`).toHaveAttribute("role", "img");
  await expect(thanks, `${code}: artwork accessible name`).toHaveAccessibleName(
    dictionary.support.thanks,
  );
  const layout = await page.evaluate(() => {
    const anchor = document.querySelector<HTMLElement>(
      "[data-support-checkout-link]",
    )!;
    const ab = anchor.getBoundingClientRect();
    // The painted label must stay inside the pill's own box: a Range
    // over the text nodes measures the real line boxes, so a clipped or
    // overflowing label fails here even when the anchor box itself
    // remains inside the viewport.
    const range = document.createRange();
    range.selectNodeContents(anchor);
    const tb = range.getBoundingClientRect();
    // Thank-you artwork geometry between the CTA and the cat: exactly one
    // visible item, no internal overflow, the 28 px rhythm below the
    // button and a small gap to the cat, everything inside the viewport.
    const thanksWrap = document.querySelector<HTMLElement>(".support-thanks")!;
    const thanksItems = Array.from(
      thanksWrap.querySelectorAll<HTMLElement>("[data-thanks-lang]"),
    );
    const visibleThanks = thanksItems.filter(
      (item) => !item.hidden && item.getClientRects().length > 0,
    );
    const svg = visibleThanks[0]?.querySelector("svg") ?? null;
    const svgBox = svg?.getBoundingClientRect() ?? null;
    const thanksBox = thanksWrap.getBoundingClientRect();
    const catBox = document
      .querySelector<HTMLElement>(".support__cat")!
      .getBoundingClientRect();
    return {
      overflow:
        Math.max(
          document.documentElement.scrollWidth,
          document.body.scrollWidth,
        ) - document.documentElement.clientWidth,
      insideViewport: ab.left >= 0 && ab.right <= window.innerWidth + 1,
      textInsidePill:
        tb.left >= ab.left - 1 &&
        tb.right <= ab.right + 1 &&
        tb.top >= ab.top - 1 &&
        tb.bottom <= ab.bottom + 1,
      thanksVisibleCount: visibleThanks.length,
      thanksVisibleLang: visibleThanks[0]?.dataset.thanksLang ?? "",
      thanksInert:
        !!svg &&
        svg.getAttribute("aria-hidden") === "true" &&
        svg.getAttribute("focusable") === "false",
      thanksOverflow: thanksWrap.scrollWidth - thanksWrap.clientWidth,
      thanksGapCta: thanksBox.top - ab.bottom,
      thanksGapCat: catBox.top - thanksBox.bottom,
      thanksInside:
        thanksBox.left >= -1 &&
        thanksBox.right <= window.innerWidth + 1 &&
        (!svgBox || svgBox.width <= thanksBox.width + 1),
      thanksCap: svg ? parseFloat(svg.style.maxWidth) : -1,
    };
  });
  expect(
    layout.overflow,
    `${code}: no horizontal overflow on /support`,
  ).toBeLessThanOrEqual(0);
  expect(
    layout.insideViewport,
    `${code}: the checkout CTA stays inside the viewport`,
  ).toBe(true);
  expect(
    layout.textInsidePill,
    `${code}: the checkout CTA label text stays inside the pill`,
  ).toBe(true);
  expect(
    layout.thanksVisibleCount,
    `${code}: exactly one thank-you artwork item is visible`,
  ).toBe(1);
  expect(
    layout.thanksVisibleLang,
    `${code}: the visible artwork item is the active language`,
  ).toBe(code);
  expect(
    layout.thanksInert,
    `${code}: the injected artwork SVGs are aria-hidden and nonfocusable`,
  ).toBe(true);
  expect(
    layout.thanksOverflow,
    `${code}: the thank-you artwork never overflows its wrapper`,
  ).toBeLessThanOrEqual(1);
  expect(
    layout.thanksGapCta,
    `${code}: the artwork keeps the 28 px rhythm below the CTA`,
  ).toBeGreaterThanOrEqual(24);
  expect(
    layout.thanksGapCat,
    `${code}: the artwork does not overlap the cat`,
  ).toBeGreaterThanOrEqual(0);
  expect(
    layout.thanksInside,
    `${code}: the thank-you artwork stays inside the viewport`,
  ).toBe(true);
  expect(
    layout.thanksCap,
    `${code}: the artwork keeps the approved 380 px cap`,
  ).toBe(380);
}

test("support page: checkout CTA, payment-data notice and heart copy in every language, at the project viewports and at 320 px", async ({
  page,
}) => {
  await page.goto("/support");
  const link = page.locator("[data-support-checkout-link]");
  await expect(link).toHaveCount(1);

  const switchTo = async (code: Language): Promise<void> => {
    if ((await page.locator("html").getAttribute("lang")) === code) return;
    await page.locator(".lang-switcher__btn").click();
    await page.locator(`[data-lang="${code}"]`).click();
    await expect(page.locator("html")).toHaveAttribute("lang", code);
  };

  // One pass per registered language at the project viewport (the desktop
  // and mobile projects both run this test), then a second pass at 320 px.
  for (const { code } of supportedLanguages) {
    await switchTo(code);
    await expectSupportCopyLocalization(page, code);
  }
  await page.setViewportSize({ width: 320, height: 800 });
  for (const { code } of supportedLanguages) {
    await switchTo(code);
    await expectSupportCopyLocalization(page, code);
  }
  // Pin German explicitly for the light-theme recheck below so it never
  // depends on the iteration order above. The site starts in its dark
  // default and one toggle covers light.
  await switchTo("de");
  await page.locator(".theme-toggle__btn").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expectSupportCopyLocalization(page, "de");
});

// Snapshot of the writing state of the thank-you artwork: how many mask
// strokes are animating, how many are still hidden (dashoffset above 0)
// and the mask state of the group the strokes reveal.
type ThanksMotionState = {
  drawing: number;
  hidden: number;
  total: number;
  mask: string;
};

const thanksMotionState = async (thanks: Locator): Promise<ThanksMotionState> =>
  thanks.evaluate((el) => {
    // Probe the VISIBLE item only: hidden items sit in a display:none
    // subtree where CSS animations never advance, so a wrapper-wide
    // probe could never observe their completion.
    const item = el.querySelector("[data-thanks-lang]:not([hidden])") ?? el;
    const strokes = Array.from(item.querySelectorAll(".st-reveal"));
    const drawing = strokes.filter(
      (s) => getComputedStyle(s).animationName === "st-draw",
    ).length;
    const hidden = strokes.filter((s) => {
      const offset = parseFloat(getComputedStyle(s).strokeDashoffset);
      return Number.isFinite(offset) && offset > 0.01;
    }).length;
    const group = item.querySelector("g[mask]");
    const mask = group ? getComputedStyle(group).mask || "" : "";
    return { drawing, hidden, total: strokes.length, mask };
  });

test("support page: the thank-you artwork writes itself once when visible and finishes fully drawn", async ({
  page,
}) => {
  await page.goto("/support");
  // The artwork only exists inside the armed valid checkout area.
  await expect(page.locator("[data-support-checkout]")).toBeVisible();
  const thanks = page.locator(".support-thanks");

  // When the artwork starts below the fold it must stay unstarted until
  // it becomes visible (the writing is never missed or run blind).
  await page.evaluate(() => window.scrollTo(0, 0));
  const belowFold = await thanks.evaluate(
    (el) => el.getBoundingClientRect().top > window.innerHeight,
  );
  if (belowFold) {
    await expect(thanks).not.toHaveClass(/st-run/);
  }

  await thanks.scrollIntoViewIfNeeded();
  await expect(thanks).toHaveClass(/st-run/);

  // Mid-write evidence: the draw animation is running and some strokes
  // are still hidden — the phrase is neither blank nor finished
  // instantly. The schedule spans ~1.9 s with staggered delays, so this
  // state is observable right after the start.
  await expect
    .poll(
      async () => {
        const state = await thanksMotionState(thanks);
        return state.drawing > 0 && state.hidden > 0;
      },
      { timeout: 2000, intervals: [100] },
    )
    .toBe(true);

  // Completion: the mask is lifted and every stroke drawn, so the final
  // state is always the complete phrase (never blank or masked).
  await expect
    .poll(
      async () => {
        const state = await thanksMotionState(thanks);
        return state.mask === "none" && state.hidden === 0;
      },
      { timeout: 8000, intervals: [250] },
    )
    .toBe(true);

  // The writing runs once, not on a loop: the strokes stay drawn and the
  // mask stays lifted well past the schedule.
  await page.waitForTimeout(600);
  const settled = await thanksMotionState(thanks);
  expect(settled.mask).toBe("none");
  expect(settled.hidden).toBe(0);
});

test("support page: reduced motion shows the complete, unmasked phrase without writing", async ({
  browser,
}) => {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto("/support");
  await expect(page.locator("[data-support-checkout]")).toBeVisible();
  const thanks = page.locator(".support-thanks");
  await thanks.scrollIntoViewIfNeeded();

  // Immediately (no schedule to wait for): no stroke animates, every
  // stroke is drawn and the mask is lifted — the finished phrase by
  // default.
  await expect
    .poll(
      async () => {
        const state = await thanksMotionState(thanks);
        return (
          state.mask === "none" &&
          state.hidden === 0 &&
          state.drawing === 0 &&
          state.total > 0
        );
      },
      { timeout: 3000, intervals: [100] },
    )
    .toBe(true);

  // Reduced from load, then the OS flips motion back on: the writing
  // must run to completion and settle visible — the artwork can never
  // be stranded in a hidden, never-run state by the toggle.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect
    .poll(
      async () => {
        const state = await thanksMotionState(thanks);
        return state.mask === "none" && state.hidden === 0 && state.total > 0;
      },
      { timeout: 6000, intervals: [250] },
    )
    .toBe(true);
  await context.close();

  // Toggling the OS preference mid-writing: with motion allowed the
  // writing starts, then switching to reduce must end it instantly —
  // static, complete and unmasked, with no animation left running.
  const liveContext = await browser.newContext();
  const livePage = await liveContext.newPage();
  await livePage.goto("/support");
  await expect(livePage.locator("[data-support-checkout]")).toBeVisible();
  const liveThanks = livePage.locator(".support-thanks");
  await liveThanks.scrollIntoViewIfNeeded();
  await expect(liveThanks).toHaveClass(/st-run/);
  // Let a few strokes start, then flip the preference mid-run.
  await livePage.waitForTimeout(400);
  await livePage.emulateMedia({ reducedMotion: "reduce" });
  await expect
    .poll(
      async () => {
        const state = await thanksMotionState(liveThanks);
        return (
          state.mask === "none" &&
          state.hidden === 0 &&
          state.drawing === 0 &&
          state.total > 0
        );
      },
      { timeout: 3000, intervals: [100] },
    )
    .toBe(true);

  // Flipping the preference back on must settle into the completed
  // writing: the schedule finishes and the finished phrase stays
  // visible and unmasked — the run class can never be stranded in a
  // hidden, never-run state by a preference toggle.
  await livePage.emulateMedia({ reducedMotion: "no-preference" });
  await expect
    .poll(
      async () => {
        const state = await thanksMotionState(liveThanks);
        return state.mask === "none" && state.hidden === 0 && state.total > 0;
      },
      { timeout: 6000, intervals: [250] },
    )
    .toBe(true);
  await liveContext.close();
});

test("support page: the checkout CTA carries no tooltip and describes itself through the visible intro", async ({
  page,
}) => {
  await page.goto("/support");
  const link = page.locator("[data-support-checkout-link]");
  // Structural regression, no timed hover needed: no checkout tooltip
  // exists. The checks stay scoped to main — the payment area's region
  // (the header tooltips are a separate concern owned by the header
  // suite, so their instances are never counted here): the payment area
  // holds no tooltip role, bubble or old description id, and no
  // ancestor of the link within main is a [data-tooltip] wrapper.
  await expect(
    page.locator(
      "main [role='tooltip'], main .tooltip__bubble, main #support-checkout-description",
    ),
  ).toHaveCount(0);
  const wrappingTooltip = await page.evaluate(() => {
    const checkoutLink = document.querySelector<HTMLElement>(
      "[data-support-checkout-link]",
    )!;
    let node: HTMLElement | null = checkoutLink.parentElement;
    while (node !== null && node.closest("main") !== null) {
      if (node.matches("[data-tooltip]")) return true;
      node = node.parentElement;
    }
    return false;
  });
  expect(
    wrappingTooltip,
    "no tooltip wrapper encloses the checkout CTA within main",
  ).toBe(false);
  // No native title either: the accessible description comes from the
  // visible checkout intro the link references, which carries the
  // new-tab warning. The English copy is pinned as a literal so a
  // dictionary edit cannot silently regress the required wording.
  await expect(link).not.toHaveAttribute("title");
  await expect(link).toHaveAttribute("aria-describedby", CHECKOUT_INTRO_ID);
  const intro = page.locator(`.support__checkout-intro#${CHECKOUT_INTRO_ID}`);
  await expect(intro).toBeVisible();
  await expect(intro).toHaveText(
    "Contributions are collected on a secure hosted payment page, where you choose the amount and the payment method. The payment link opens in a new tab.",
  );
  await expect(link).toHaveAccessibleDescription(en.support.checkoutIntro);
});

test("support page: a hoverless touch context keeps the intro, the new-tab warning and the native CTA usable", async ({
  browser,
}) => {
  const context = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  const touchPage = await context.newPage();
  await touchPage.goto("/support?client_reference_id=External_App-42");
  // The visible intro — with its new-tab warning — is readable without
  // any hover, focus or tooltip, and no checkout tooltip exists within
  // main (the header keeps its own tooltips, covered by its suite).
  const intro = touchPage.locator(".support__checkout-intro");
  await expect(intro).toBeVisible();
  await expect(intro).toHaveText(en.support.checkoutIntro);
  await expect(touchPage.locator("main [role='tooltip']")).toHaveCount(0);
  // The native CTA is armed and ready for a real tap: visible, href
  // present with the forwarded source, new-tab attributes intact. No
  // activation happens here (the popup interception suite owns that),
  // so no checkout traffic is produced.
  const link = touchPage.locator("[data-support-checkout-link]");
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute(
    "href",
    `${EXPECTED_STRIPE_BASE}?client_reference_id=External_App-42`,
  );
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  expect(
    await touchPage.evaluate(
      () =>
        Math.max(
          document.documentElement.scrollWidth,
          document.body.scrollWidth,
        ) - document.documentElement.clientWidth,
    ),
    "horizontal overflow on touch /support",
  ).toBeLessThanOrEqual(0);
  await context.close();
});

test("support page: no payment href with JavaScript disabled or query input", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/support");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    en.support.title,
  );
  await expect(page.locator("form")).toHaveCount(0);
  await expect(page.locator("main a[href]")).toHaveCount(0);
  await expect(page.locator("main input")).toHaveCount(0);
  await expect(page.locator("[data-support-checkout]")).toBeHidden();
  // The handwritten thank-you artwork lives inside the valid checkout
  // area: it stays hidden with it when JavaScript is off, so the static
  // page never promises a checkout or an armed payment area.
  await expect(page.locator(".support-thanks")).toBeHidden();
  await expect(
    page.locator("[data-support-checkout-link]"),
  ).not.toHaveAttribute("href");
  const fallback = page.locator("[data-support-checkout-fallback]");
  await expect(fallback).toBeVisible();
  await expect(fallback).toHaveText(en.support.checkoutUnavailable);

  await page.goto(
    "/support?amount=100000&method=card&cta=https://example.com/checkout",
  );
  await expect(page.locator("form")).toHaveCount(0);
  await expect(page.locator("main a[href]")).toHaveCount(0);
  await expect(fallback).toBeVisible();
  await context.close();
});

test("support page: a valid source with fake checkout query input forwards only the source", async ({
  page,
}) => {
  await page.goto(
    "/support?client_reference_id=External_App-42&amount=100000&method=card&cta=https://example.com/checkout",
  );
  await expect(page.locator("main .development-ribbon")).toHaveCount(0);
  await expect(page.locator("main a[href]")).toHaveCount(1);
  await expect(page.locator("form")).toHaveCount(0);
  await expect(page.locator("main input")).toHaveCount(0);
  await expect(page.locator("[data-support-checkout-link]")).toHaveAttribute(
    "href",
    `${EXPECTED_STRIPE_BASE}?client_reference_id=External_App-42`,
  );
});

test("support page: header heart link reaches /support from anywhere", async ({
  page,
}) => {
  await page.goto("/");

  const heart = page.locator(".site-header").getByRole("link", {
    name: en.nav.support,
    exact: true,
  });
  await expect(heart).toHaveCount(1);
  await expect(heart).toHaveAttribute("href", TRACKED_SUPPORT_HREF);
  await expect(heart).toHaveAttribute("data-i18n-aria-label", "nav.support");
  await expect(heart).not.toHaveAttribute("data-i18n");
  await expect(heart.locator("svg")).toHaveCount(1);
  await expect(heart.locator("svg")).toHaveAttribute("aria-hidden", "true");
  await expect(heart.locator("svg")).toHaveAttribute("focusable", "false");

  const about = page.locator('.site-nav > a[href="/about"]');
  let reachedAbout = false;
  for (let press = 0; press < 10; press += 1) {
    await page.keyboard.press("Tab");
    reachedAbout = await about.evaluate((el) => el === document.activeElement);
    if (reachedAbout) break;
  }
  expect(reachedAbout, "Tab must reach the About nav link").toBe(true);

  await page.keyboard.press("Tab");
  await expect(heart).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.locator(".theme-toggle__btn")).toBeFocused();

  await page.keyboard.press("Shift+Tab");
  await expect(heart).toBeFocused();
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/support\/?(\?.*)?$/);
  expect(
    new URL(page.url()).search,
    "the heart link carries the tracked source",
  ).toBe(TRACKED_SUPPORT_QUERY);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    en.support.title,
  );

  // The native route link stays enabled and the page arms its checkout
  // CTA with the tracked reference.
  await expect(heart).toBeEnabled();
  await expect(page.locator("[data-support-checkout-link]")).toHaveAttribute(
    "href",
    `${EXPECTED_STRIPE_BASE}?client_reference_id=${TRACKED_SUPPORT_SOURCE}`,
  );

  const probeHeart = () =>
    page.evaluate(() => {
      const el = document.querySelector<HTMLElement>(".site-header__support")!;
      const cs = getComputedStyle(el);
      const parse = (value: string) => {
        const m = value.match(
          /^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/,
        );
        return m
          ? {
              r: Number(m[1]),
              g: Number(m[2]),
              b: Number(m[3]),
              a: m[4] === undefined ? 1 : Number(m[4]),
            }
          : null;
      };
      let node: HTMLElement | null = el;
      let bg: [number, number, number] | null = null;
      while (node && bg === null) {
        const c = parse(getComputedStyle(node).backgroundColor);
        if (c && c.a > 0.95) bg = [c.r, c.g, c.b];
        node = node.parentElement;
      }
      return {
        color: cs.color,
        background: bg
          ? `rgb(${bg[0]}, ${bg[1]}, ${bg[2]})`
          : "rgb(255, 255, 255)",
        outlineStyle: cs.outlineStyle,
        outlineWidth: cs.outlineWidth,
      };
    });

  await page.goto("/");
  for (let press = 0; press < 12; press += 1) {
    await page.keyboard.press("Tab");
    const onHeart = await page.evaluate(
      () => document.activeElement?.matches(".site-header__support") ?? false,
    );
    if (onHeart) break;
  }
  await expect(heart).toBeFocused();
  await expect(heartTip(page)).toBeVisible();
  await expectHeartPillGeometry(page);
  const dark = await probeHeart();
  expect(
    contrastRatio(dark.color, dark.background),
    "heart icon contrast on dark",
  ).toBeGreaterThanOrEqual(3);
  expect(
    dark.outlineStyle,
    "the focused heart must show the inherited focus ring",
  ).not.toBe("none");
  expect(parseFloat(dark.outlineWidth)).toBeGreaterThanOrEqual(2);

  await page.locator(".theme-toggle__btn").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.keyboard.press("Shift+Tab");
  await expect(heart).toBeFocused();
  await expect(heartTip(page)).toBeVisible();
  await expectHeartPillGeometry(page);
  const light = await probeHeart();
  expect(
    contrastRatio(light.color, light.background),
    "heart icon contrast on light",
  ).toBeGreaterThanOrEqual(3);
  expect(light.color, "the icon ink follows the theme").not.toBe(dark.color);
  expect(light.outlineStyle).not.toBe("none");
});

// ---------------------------------------------------------------------------
// Stripe checkout: runs normally against the shipped default link; when
// built with the synthetic override it exercises the same expectations
// against that fixture (nothing mocks the build configuration, and the
// external-navigation test intercepts every Stripe request, so no real
// traffic ever leaves the machine):
//
//   STRIPE_SUPPORT_PAYMENT_LINK=https://buy.stripe.com/test_synthetic npm run build
//   STRIPE_SUPPORT_PAYMENT_LINK=https://buy.stripe.com/test_synthetic npm run test:e2e -- --grep 'configured Stripe checkout'
//
// The fail-closed test below additionally runs against the exact invalid
// fixture "https://buy.stripe.com/test_synthetic?" (trailing "?" — a bare
// URL shape the validator must reject).
// ---------------------------------------------------------------------------

test.describe("configured Stripe checkout", () => {
  test.skip(
    isInvalidConfiguredBuild,
    "invalid-override build: see the fail-closed test below",
  );

  test("forwards a valid external source verbatim and never any other query input", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(String(error)));

    await page.goto(
      "/support?client_reference_id=External_App-42&amount=100000&method=card&redirect_url=https://example.com/checkout",
    );

    const link = page.locator("[data-support-checkout-link]");
    await expect(link).toHaveAttribute(
      "href",
      `${EXPECTED_STRIPE_BASE}?client_reference_id=External_App-42`,
    );
    await expect(
      page.getByRole("link", {
        name: en.support.contribute,
        exact: true,
      }),
    ).toHaveCount(1);
    await expect(link).toHaveText(en.support.contribute);
    await expect(link).toHaveAttribute("referrerpolicy", "no-referrer");
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    // Text-only anchor: no image inside the link.
    await expect(link.locator("img")).toHaveCount(0);
    await expect(link).toHaveAccessibleDescription(en.support.checkoutIntro);
    expect(
      (await link.boundingBox())!.height,
      "the checkout link keeps its 44 px target",
    ).toBeGreaterThanOrEqual(44);

    // No ribbon, no inputs, no form — and the fallback is gone once the
    // link is armed. The checkout intro stays visible.
    await expect(page.locator("main .development-ribbon")).toHaveCount(0);
    await expect(page.locator("main input")).toHaveCount(0);
    await expect(page.locator("form")).toHaveCount(0);
    await expect(page.locator("[data-support-checkout-fallback]")).toBeHidden();
    await expect(page.locator(".support__checkout-intro")).toHaveText(
      en.support.checkoutIntro,
    );
    await expect(page.locator(".support__notice .notice")).toHaveCount(1);
    await expect(page.locator(".support__notice .notice__text")).toHaveText(
      en.support.notices.paymentData.text,
    );
    expect(pageErrors, "no runtime failures on the configured page").toEqual(
      [],
    );
  });

  test("accepts a 200-character source at the documented limit", async ({
    page,
  }) => {
    const longSource = "Landing_App_200".padEnd(200, "x");
    await page.goto(`/support?client_reference_id=${longSource}`);
    await expect(page.locator("[data-support-checkout-link]")).toHaveAttribute(
      "href",
      `${EXPECTED_STRIPE_BASE}?client_reference_id=${longSource}`,
    );
  });

  test("the internal landing entry arms the tracked reference via keyboard", async ({
    page,
  }) => {
    await page.goto("/");

    await expect(page.locator(".site-header__support")).toHaveAttribute(
      "href",
      TRACKED_SUPPORT_HREF,
    );
    await expect(
      page.locator(`.site-footer a[href='${TRACKED_SUPPORT_HREF}']`),
    ).toHaveCount(1);

    const heart = page.locator(".site-header__support");
    await heart.focus();
    await page.keyboard.press("Enter");
    await page.waitForURL(/\/support\/?(\?.*)?$/);
    expect(new URL(page.url()).search).toBe(TRACKED_SUPPORT_QUERY);
    await expect(page.locator("[data-support-checkout-link]")).toHaveAttribute(
      "href",
      `${EXPECTED_STRIPE_BASE}?client_reference_id=${TRACKED_SUPPORT_SOURCE}`,
    );
  });

  test("missing, blank, invalid, duplicate, oversized and encoded sources are omitted", async ({
    page,
  }) => {
    const link = page.locator("[data-support-checkout-link]");
    const cases: Array<[string, string]> = [
      ["blank", "/support?client_reference_id="],
      ["encoded whitespace", "/support?client_reference_id=app%20one"],
      ["encoded newline", "/support?client_reference_id=app%0Aone"],
      ["plus decodes to whitespace", "/support?client_reference_id=app+one"],
      ["invalid character", "/support?client_reference_id=app!one"],
      [
        "duplicate",
        "/support?client_reference_id=app_1&client_reference_id=app_2",
      ],
      ["201 characters", `/support?client_reference_id=${"a".repeat(201)}`],
      [
        "invalid character after a valid one",
        "/support?client_reference_id=app.one",
      ],
    ];
    for (const [label, url] of cases) {
      await page.goto(url);
      await expect(
        link,
        `${label}: the source must be omitted`,
      ).toHaveAttribute("href", EXPECTED_STRIPE_BASE);
    }

    await page.goto("/support?client_reference_id=External_App-42");
    await expect(link).toHaveAttribute(
      "href",
      `${EXPECTED_STRIPE_BASE}?client_reference_id=External_App-42`,
    );
    await page.goto("/support");
    await expect(
      link,
      "the previous source must not be reused",
    ).toHaveAttribute("href", EXPECTED_STRIPE_BASE);
  });

  test("checkout activation opens a new tab (intercepted — no real Stripe traffic)", async ({
    page,
  }) => {
    // Context-scoped interception: a target="_blank" link opens a popup,
    // and a popup's first request is not seen by page.route, so every
    // Stripe host is intercepted at the browsing-context level. No real
    // Stripe traffic is ever sent.
    const requestedUrls: string[] = [];
    await page.context().route(
      (url) =>
        url.hostname === "buy.stripe.com" ||
        url.hostname === "stripe.com" ||
        url.hostname.endsWith(".stripe.com") ||
        url.hostname.endsWith(".stripeassets.com"),
      (route) => {
        requestedUrls.push(route.request().url());
        return route.fulfill({
          status: 200,
          contentType: "text/html; charset=utf-8",
          body: "<!doctype html><html><head><title>synthetic checkout</title></head><body>synthetic checkout</body></html>",
        });
      },
    );

    await page.goto("/support?client_reference_id=External_App-42");
    const link = page.locator("[data-support-checkout-link]");
    const expectedUrl = `${EXPECTED_STRIPE_BASE}?client_reference_id=External_App-42`;
    await expect(link).toHaveAttribute("href", expectedUrl);

    // Both input modalities behave the same: a real activation opens the
    // armed URL in a separate browsing context. The bounded popup wait
    // also pins the behavior: without target="_blank" no popup appears
    // and the originating tab navigates instead.
    const originUrl = page.url();
    const activations: Array<[string, () => Promise<void>]> = [
      [
        "keyboard Enter",
        async () => {
          await link.focus();
          await page.keyboard.press("Enter");
        },
      ],
      ["pointer click", () => link.click()],
    ];
    for (const [label, activate] of activations) {
      requestedUrls.length = 0;
      const [popup] = await Promise.all([
        page.context().waitForEvent("page", { timeout: 3_000 }),
        activate(),
      ]);
      await expect(popup).toHaveURL(expectedUrl, { timeout: 3_000 });
      // Exactly one intercepted request: the final checkout URL with the
      // valid mixed-case source forwarded verbatim.
      expect(requestedUrls, `${label}: intercepted requests`).toEqual([
        expectedUrl,
      ]);
      // The originating tab never leaves the armed /support URL.
      expect(page.url(), `${label}: originating tab`).toBe(originUrl);
      // rel="noopener" severs the popup's handle on the opener.
      expect(
        await popup.evaluate(() => window.opener === null),
        `${label}: window.opener must be null`,
      ).toBe(true);
      await popup.close();
    }
  });

  test("the configured copy is localized and persists across the reload", async ({
    page,
  }) => {
    await page.goto("/support?client_reference_id=External_App-42");
    await expect(page.locator(".support__checkout-intro")).toHaveText(
      en.support.checkoutIntro,
    );

    await page.locator(".lang-switcher__btn").click();
    await page.locator('[data-lang="es"]').click();
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
    await expect(page.locator(".support__checkout-intro")).toHaveText(
      es.support.checkoutIntro,
    );
    await expect(page.locator(".support__notice .notice__text")).toHaveText(
      es.support.notices.paymentData.text,
    );
    await expect(page.locator("[data-support-checkout-link]")).toHaveText(
      es.support.contribute,
    );
    await expect(
      page.locator("[data-support-checkout-link]"),
    ).toHaveAccessibleName(es.support.contribute);
    // The intro-backed description follows the language switch too.
    await expect(
      page.locator("[data-support-checkout-link]"),
    ).toHaveAccessibleDescription(es.support.checkoutIntro);
    await expect(page.locator("[data-support-checkout-link]")).toHaveAttribute(
      "href",
      `${EXPECTED_STRIPE_BASE}?client_reference_id=External_App-42`,
    );

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
    await expect(page.locator(".support__checkout-intro")).toHaveText(
      es.support.checkoutIntro,
    );
    await expect(page.locator("[data-support-checkout-link]")).toHaveAttribute(
      "href",
      `${EXPECTED_STRIPE_BASE}?client_reference_id=External_App-42`,
    );
    await expect(page.locator("[data-support-checkout-fallback]")).toBeHidden();
  });

  test("a no-JavaScript context leaves no payment href and keeps the fallback readable", async ({
    browser,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/support?client_reference_id=External_App-42");
    await expect(page.locator("[data-support-checkout]")).toBeHidden();
    await expect(page.locator("[data-support-checkout-link]")).toHaveCount(1);
    await expect(
      page.locator("[data-support-checkout-link]"),
    ).not.toHaveAttribute("href");
    await expect(page.locator("main a[href]")).toHaveCount(0);
    await expect(page.locator("form")).toHaveCount(0);
    const fallback = page.locator("[data-support-checkout-fallback]");
    await expect(fallback).toBeVisible();
    await expect(fallback).toHaveText(en.support.checkoutUnavailable);
    await context.close();
  });

  test("the configured page holds at 320 px in both themes", async ({
    page,
  }) => {
    await page.goto("/support?client_reference_id=External_App-42");
    await page.setViewportSize({ width: 320, height: 800 });
    const overflow = () =>
      page.evaluate(
        () =>
          Math.max(
            document.documentElement.scrollWidth,
            document.body.scrollWidth,
          ) - document.documentElement.clientWidth,
      );
    expect(
      await overflow(),
      "horizontal overflow on configured /support (dark)",
    ).toBeLessThanOrEqual(0);
    await page.locator(".theme-toggle__btn").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    expect(
      await overflow(),
      "horizontal overflow on configured /support (light)",
    ).toBeLessThanOrEqual(0);
  });
});

test("configured Stripe checkout: an invalid configured link fails closed", async ({
  page,
}) => {
  test.skip(
    !isInvalidConfiguredBuild,
    "opt-in: build with STRIPE_SUPPORT_PAYMENT_LINK=" +
      SYNTHETIC_INVALID_STRIPE_PAYMENT_LINK +
      " first (see the README support section)",
  );
  await page.goto(
    "/support?client_reference_id=landing_celticbytes&amount=100000",
  );
  // Warning alone: no checkout, no amount/method panel, no "enable
  // JavaScript" fallback, and no href anywhere in main.
  await expect(page.locator("main .development-ribbon")).toHaveCount(1);
  await expect(page.locator("main .development-ribbon__text")).toHaveText(
    en.support.warning,
  );
  await expect(page.locator(".support__checkout-intro")).toHaveCount(0);
  await expect(page.locator(".support__notice")).toHaveCount(0);
  await expect(page.locator("[data-support-checkout-link]")).toHaveCount(0);
  await expect(page.locator("[data-support-checkout-fallback]")).toHaveCount(0);
  await expect(page.locator("main a[href]")).toHaveCount(0);
  await expect(page.locator("main input")).toHaveCount(0);
  await expect(page.locator("form")).toHaveCount(0);
});

// ---------------------------------------------------------------------------
// Header tooltips (src/components/Tooltip.astro): the two icon-only header
// controls (support heart, theme toggle) share one reusable visual tooltip.
// The bubble supplements the controls' own accessible names (aria-hidden),
// so these tests check the behaviour contract: 450 ms mouse hover delay with
// cancellation, immediate keyboard focus, dismissal without focus loss, a
// single active bubble, localization and 320 px containment.
// ---------------------------------------------------------------------------

/** The heart bubble: the only data-i18n element carrying nav.support. */
function heartTip(page: Page) {
  return page.locator('.site-header [data-i18n="nav.support"]');
}

/** The theme bubble: the only data-i18n element carrying theme.change. */
function themeTip(page: Page) {
  return page.locator('.site-header [data-i18n="theme.change"]');
}

/** Synchronous visibility probe: the bubble must already be visible right
 *  after the activating event, which is what proves keyboard immediacy (a
 *  hover-style delay would still report hidden here). */
async function tipVisible(page: Page, key: string): Promise<boolean> {
  return page.evaluate((k) => {
    const bubble = document.querySelector<HTMLElement>(
      `.site-header [data-i18n="${k}"]`,
    );
    return !!bubble && getComputedStyle(bubble).visibility === "visible";
  }, key);
}

/** Tab through the real tab order until the control with the selector gets
 *  focus (the same walk the heart-link test uses), or fail loudly. */
async function tabToControl(page: Page, selector: string): Promise<void> {
  for (let press = 0; press < 12; press += 1) {
    await page.keyboard.press("Tab");
    const onControl = await page.evaluate(
      (s) => document.activeElement?.matches(s) ?? false,
      selector,
    );
    if (onControl) return;
  }
  throw new Error(`Tab did not reach ${selector}`);
}

test("header tooltips: show on a 450 ms hover, cancel on quick leave and survive the trip onto the bubble", async ({
  page,
}) => {
  // Freeze the virtual clock so the 450 ms delay is deterministic; the
  // startup gate reveals on DOMContentLoaded, not on a timer, so the page
  // is interactive while the clock stays paused (the carousel tests use
  // the same freeze).
  await freezeCarouselClock(page);
  await page.goto("/");

  const themeBtn = page.locator(".theme-toggle__btn");
  const heart = page.locator(".site-header__support");

  // Both bubbles start hidden.
  await expect(heartTip(page)).toBeHidden();
  await expect(themeTip(page)).toBeHidden();

  // The bubble appears only after the 450 ms hover delay.
  await themeBtn.hover();
  await page.clock.runFor(449);
  await expect(themeTip(page)).toBeHidden();
  await page.clock.runFor(1);
  await expect(themeTip(page)).toBeVisible();

  // Moving the pointer onto the bubble keeps it: the trip crosses the
  // transparent bridge in steps, so a missing bridge would hide the bubble
  // in the gap below the control.
  const bubbleBox = (await themeTip(page).boundingBox())!;
  await page.mouse.move(
    bubbleBox.x + bubbleBox.width / 2,
    bubbleBox.y + bubbleBox.height / 2,
    { steps: 12 },
  );
  await expect(themeTip(page)).toBeVisible();
  // The pointer really lands on the bubble: its text region is hit-testable.
  const hitsBubble = await page.evaluate(() => {
    const bubble = document.querySelector<HTMLElement>(
      '.site-header [data-i18n="theme.change"]',
    )!;
    const rect = bubble.getBoundingClientRect();
    const top = document.elementFromPoint(
      rect.x + rect.width / 2,
      rect.y + rect.height / 2,
    );
    return top === bubble || bubble.contains(top);
  });
  expect(hitsBubble, "the bubble text must be hit-testable").toBe(true);

  // A quick leave cancels a pending bubble: leave before the delay
  // elapses, then wait well past it — the timer was canceled.
  const viewport = page.viewportSize()!;
  const neutral = { x: viewport.width / 2, y: viewport.height / 2 };
  await page.mouse.move(neutral.x, neutral.y);
  await expect(themeTip(page)).toBeHidden();
  await heart.hover();
  await page.clock.runFor(200);
  await expect(heartTip(page)).toBeHidden();
  await page.mouse.move(neutral.x, neutral.y);
  await page.clock.runFor(1000);
  await expect(heartTip(page)).toBeHidden();

  // Escape dismisses a hover-only bubble without moving focus, and it does
  // not reappear under the stationary pointer.
  await heart.hover();
  await page.clock.runFor(450);
  await expect(heartTip(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(heartTip(page)).toBeHidden();
  const focusOnBody = await page.evaluate(
    () => document.activeElement === document.body,
  );
  expect(focusOnBody, "Escape must not move keyboard focus").toBe(true);
  await page.clock.runFor(1000);
  await expect(heartTip(page)).toBeHidden();
});

test("header tooltips: keyboard focus shows immediately, Escape dismisses and blur hides", async ({
  page,
}) => {
  await page.goto("/");

  // Both bubbles start hidden on this Base route.
  await expect(heartTip(page)).toBeHidden();
  await expect(themeTip(page)).toBeHidden();

  // Keyboard focus shows the bubble immediately — no hover delay: the
  // synchronous probe right after the Tab press must already see it.
  await tabToControl(page, ".site-header__support");
  expect(
    await tipVisible(page, "nav.support"),
    "the heart bubble must show immediately on keyboard focus",
  ).toBe(true);

  // Tab to the theme button: the heart bubble hides on blur and the theme
  // bubble shows on focus.
  await page.keyboard.press("Tab");
  expect(await tipVisible(page, "nav.support")).toBe(false);
  expect(
    await tipVisible(page, "theme.change"),
    "the theme bubble must show immediately on keyboard focus",
  ).toBe(true);

  // Escape hides the focused bubble without moving keyboard focus ...
  await page.keyboard.press("Escape");
  expect(await tipVisible(page, "theme.change")).toBe(false);
  const focusOnTheme = await page.evaluate(
    () => document.activeElement?.matches(".theme-toggle__btn") ?? false,
  );
  expect(focusOnTheme, "Escape must not move keyboard focus").toBe(true);
  // ... and it does not reappear while the focus stays put.
  await page.waitForTimeout(600);
  expect(await tipVisible(page, "theme.change")).toBe(false);

  // A fresh activation brings the bubble back: Shift+Tab to the heart.
  await page.keyboard.press("Shift+Tab");
  expect(
    await tipVisible(page, "nav.support"),
    "a fresh keyboard focus must show the bubble again",
  ).toBe(true);

  // Blur hides: Tab on to the theme button.
  await page.keyboard.press("Tab");
  expect(await tipVisible(page, "nav.support")).toBe(false);

  // Keyboard theme activation still toggles the theme and the dynamic
  // accessible name, while the tooltip keeps its stable label.
  await expect(page.locator(".theme-toggle__btn")).toHaveAttribute(
    "aria-label",
    en.theme.toggleToLight,
  );
  await expect(themeTip(page)).toHaveText(en.theme.change);
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator(".theme-toggle__btn")).toHaveAttribute(
    "aria-label",
    en.theme.toggleToDark,
  );
  await expect(themeTip(page)).toHaveText(en.theme.change);

  // Only one bubble at a time: hover the heart while the keyboard focus
  // sits on the theme button — after the hover delay the newest activation
  // wins and steps the focused bubble aside instead of stacking a second
  // box on top of it.
  const heartBox = (await page.locator(".site-header__support").boundingBox())!;
  await page.mouse.move(
    heartBox.x + heartBox.width / 2,
    heartBox.y + heartBox.height / 2,
  );
  await page.waitForTimeout(500); // past the 450 ms hover delay
  expect(await tipVisible(page, "nav.support")).toBe(true);
  expect(
    await tipVisible(page, "theme.change"),
    "two bubbles must never stack: the newest activation wins",
  ).toBe(false);
});

test("header tooltips: follow the language, persist across reloads and cover every Base route", async ({
  page,
}) => {
  await page.goto("/");

  // Switch to Spanish through the switcher (the same flow the existing
  // tests use): both bubbles re-render, hidden or not, and the controls'
  // own accessible names are untouched — the tooltip never replaces them.
  await page.locator(".lang-switcher__btn").click();
  await page.locator('[data-lang="es"]').click();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(heartTip(page)).toHaveText(es.nav.support);
  await expect(themeTip(page)).toHaveText(es.theme.change);
  await expect(page.locator(".site-header__support")).toHaveAttribute(
    "aria-label",
    es.nav.support,
  );
  await expect(page.locator(".theme-toggle__btn")).toHaveAttribute(
    "aria-label",
    es.theme.toggleToLight,
  );

  // The choice persists on reload: the bubbles are Spanish again.
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(heartTip(page)).toHaveText(es.nav.support);
  await expect(themeTip(page)).toHaveText(es.theme.change);

  // Every Base route carries the shared header: on /support both bubbles
  // exist, start hidden and stay localized, and keyboard focus there shows
  // the localized bubble immediately.
  await page.goto("/support");
  await expect(heartTip(page)).toBeHidden();
  await expect(themeTip(page)).toBeHidden();
  await expect(heartTip(page)).toHaveText(es.nav.support);
  await expect(themeTip(page)).toHaveText(es.theme.change);
  await tabToControl(page, ".site-header__support");
  expect(await tipVisible(page, "nav.support")).toBe(true);
  await expect(heartTip(page)).toHaveText(es.nav.support);
});

test("header tooltips: touch taps toggle and navigate without stickiness", async ({
  page,
}) => {
  // Real touch input through the same CDP emulation the carousel touch
  // test uses; the header controls sit at the top on both viewports.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  const tap = async (x: number, y: number) => {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y }],
    });
    // Synthesized touch moves are processed on frame boundaries; a small
    // settle lets the renderer coalesce them like a real device's pacing.
    await page.waitForTimeout(30);
    // touchEnd must not carry any touch point (the released one is implied).
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await page.waitForTimeout(30);
  };

  await page.goto("/");

  // The theme tap still toggles the theme ...
  const themeBox = (await page.locator(".theme-toggle__btn").boundingBox())!;
  await tap(themeBox.x + themeBox.width / 2, themeBox.y + themeBox.height / 2);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  // ... without sticking a bubble open: the synthesized tap focus is not
  // keyboard focus and touch pointers never arm the hover path.
  expect(await tipVisible(page, "theme.change")).toBe(false);
  await expect(themeTip(page)).toBeHidden();

  // The heart tap still navigates, with no bubble on the new route.
  const heartBox = (await page.locator(".site-header__support").boundingBox())!;
  await tap(heartBox.x + heartBox.width / 2, heartBox.y + heartBox.height / 2);
  await page.waitForURL(/\/support\/?(\?.*)?$/);
  expect(await tipVisible(page, "nav.support")).toBe(false);
  await expect(heartTip(page)).toBeHidden();
});

test("header tooltips: stay inside the 320 px viewport in Spanish and German, in both themes", async ({
  page,
}) => {
  // The visible bubble must stay inside the viewport on both edges, keep
  // its label on a single line (Range rects — measured, no hardwired font
  // metrics; absolute positioning inside the narrow wrapper would
  // otherwise shrink-to-fit and wrap needlessly) and not introduce
  // horizontal page scroll.
  const expectTipContained = async (key: string, label: string) => {
    const vpWidth = page.viewportSize()!.width;
    const geo = await page.evaluate((k) => {
      const bubble = document.querySelector<HTMLElement>(
        `.site-header [data-i18n="${k}"]`,
      )!;
      const rect = bubble.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(bubble);
      return {
        visible: getComputedStyle(bubble).visibility === "visible",
        lines: range.getClientRects().length,
        left: rect.left,
        right: rect.right,
        overflow:
          Math.max(
            document.documentElement.scrollWidth,
            document.body.scrollWidth,
          ) - document.documentElement.clientWidth,
      };
    }, key);
    expect(geo.visible, `${label}: the bubble must be visible`).toBe(true);
    expect(geo.lines, `${label}: the short label must stay on one line`).toBe(
      1,
    );
    expect(
      geo.left,
      `${label}: the bubble must not overflow the left viewport edge`,
    ).toBeGreaterThanOrEqual(0);
    expect(
      geo.right,
      `${label}: the bubble must not overflow the right viewport edge`,
    ).toBeLessThanOrEqual(vpWidth);
    expect(
      geo.overflow,
      `${label}: no horizontal page scroll with the bubble shown`,
    ).toBeLessThanOrEqual(0);
  };

  // At the project's own viewport (1280 px desktop, 390 px mobile) the
  // default English bubbles already stay on one line and contained.
  await page.goto("/");
  await tabToControl(page, ".site-header__support");
  await expect(heartTip(page)).toHaveText(en.nav.support);
  await expectTipContained("nav.support", "default heart");
  await page.keyboard.press("Tab"); // theme button
  await expect(themeTip(page)).toHaveText(en.theme.change);
  await expectTipContained("theme.change", "default theme");

  await page.setViewportSize({ width: 320, height: 800 });

  // One language phase: switch through the real switcher and reload, so
  // the rendered language is asserted deterministically (no init-script
  // ordering involved) and the reload resets the focus to the document
  // start for the tab walk. Both bubbles' texts are asserted in the
  // rendered language, and Space on the focused theme button walks the
  // phase through both themes.
  const checkLanguage = async (code: "es" | "de") => {
    const dictionary = translations[code];
    await page.goto("/");
    if ((await page.evaluate(() => document.documentElement.lang)) !== code) {
      await page.locator(".lang-switcher__btn").click();
      await page.locator(`[data-lang="${code}"]`).click();
    }
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", code);

    const themeOf = () =>
      page.evaluate(() => document.documentElement.dataset.theme ?? "dark");
    const startTheme = await themeOf();

    await tabToControl(page, ".site-header__support");
    await expect(heartTip(page)).toHaveText(dictionary.nav.support);
    await expectTipContained("nav.support", `${code}/${startTheme} heart`);
    await page.keyboard.press("Tab"); // theme button
    await expect(themeTip(page)).toHaveText(dictionary.theme.change);
    await expectTipContained("theme.change", `${code}/${startTheme} theme`);

    await page.keyboard.press("Space");
    const flippedTheme = await themeOf();
    expect(flippedTheme, `${code}: Space must toggle the theme`).not.toBe(
      startTheme,
    );
    await expectTipContained("theme.change", `${code}/${flippedTheme} theme`);
    await page.keyboard.press("Shift+Tab"); // back to the heart
    await expectTipContained("nav.support", `${code}/${flippedTheme} heart`);
  };

  // Spanish, then German — "Unterstütze unsere Projekte" is the longest
  // header string across the registered languages.
  await checkLanguage("es");
  await checkLanguage("de");
});

// ---------------------------------------------------------------------------
// Startup gate (src/layouts/Base.astro): an inline head script holds the body
// hidden until the deferred startup modules have run or a bounded fallback
// elapses. These tests hold, fail or stall the real production module bundles
// and check the rendered result.
// ---------------------------------------------------------------------------

/** The production carousel module bundle served from the build output. */
const CAROUSEL_MODULE_GLOB = "**/_astro/Carousel.astro_astro_type_script*.js";
/** The production shared Base bundle (the theme + language initialization). */
const BASE_MODULE_GLOB = "**/_astro/Base.astro_astro_type_script*.js";

/**
 * Hold the requests matching pattern until release() runs — a deterministic
 * stand-in for a slow network. `urls` records what was intercepted, so a
 * wrong pattern fails loudly instead of passing silently.
 */
async function holdStartupModule(page: Page, pattern: string | RegExp) {
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const urls: string[] = [];
  await page.route(pattern, async (route) => {
    urls.push(route.request().url());
    await held;
    await route.continue();
  });
  return { release, urls };
}

/** Google Fonts is external: fail it fast so startup tests stay offline-safe. */
async function blockGoogleFonts(page: Page) {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) =>
    route.abort(),
  );
}

/**
 * Poll a page condition from Node: a paused clock freezes the page-side
 * polling helpers (waitForFunction, rAF-driven assertions), page.evaluate
 * does not. State-based, not timing-based.
 */
async function waitForBootState(
  page: Page,
  condition: () => boolean,
  label: string,
): Promise<void> {
  const deadline = Date.now() + 10_000;
  for (;;) {
    if (await page.evaluate(condition)) return;
    if (Date.now() > deadline) {
      throw new Error(`startup condition timed out: ${label}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

/** The gate's rendered state: body hidden with the content fully parsed
 * (the poll starts at commit, possibly before a <body> exists). */
function gateHoldsContent(): boolean {
  const main = document.querySelector("main");
  return (
    !!document.body &&
    getComputedStyle(document.body).visibility === "hidden" &&
    !!main &&
    main.textContent.trim().length > 0
  );
}

/**
 * The single-card Meovies carousel must be CSS-centered — the position the
 * old layout jumped away from once the module applied its transform — with no
 * script transform. Layout runs under visibility:hidden, so it is measurable
 * while the gate holds the page.
 */
async function expectMeoviesCentered(page: Page, label: string) {
  const geo = await page.evaluate(() => {
    const card = document.querySelector<HTMLElement>(
      "main a.product-card[href='/meovies']:not([aria-hidden])",
    )!;
    const carousel = card.closest<HTMLElement>(".carousel")!;
    const cardRect = card.getBoundingClientRect();
    const vpRect = carousel
      .querySelector<HTMLElement>(".carousel__viewport")!
      .getBoundingClientRect();
    const track = carousel.querySelector<HTMLElement>(".carousel__track")!;
    return {
      centerDelta:
        (cardRect.left + cardRect.right) / 2 - (vpRect.left + vpRect.right) / 2,
      transform: track.style.transform,
    };
  });
  expect(geo.transform, `Meovies script transform (${label})`).toBe("");
  expect(
    Math.abs(geo.centerDelta),
    `Meovies center delta (${label}): ${geo.centerDelta.toFixed(2)}px`,
  ).toBeLessThan(1);
}

/** The document's rendered language and theme attribute. */
async function expectRenderedPreferences(
  page: Page,
  lang: string,
  theme: string | null,
) {
  const state = await page.evaluate(() => ({
    lang: document.documentElement.lang,
    theme: document.documentElement.dataset.theme ?? null,
  }));
  expect(state.lang).toBe(lang);
  expect(state.theme).toBe(theme);
}

/**
 * The shared startup-hold flow for the home and inner-route cases: freeze the
 * clock (the fallback can never fire mid-test), seed stored preferences, block
 * web fonts, hold one real module so DOMContentLoaded stays pending, assert
 * the content is present but hidden, release, and assert the reveal — with the
 * frozen clock a visible body can only be the DOMContentLoaded one, after
 * every module script ran.
 */
async function expectHeldStartupReveal(
  page: Page,
  testCase: {
    url: string;
    pattern: string | RegExp;
    moduleLabel: string;
    checkHidden?: () => Promise<void>;
    checkRevealed?: () => Promise<void>;
  },
) {
  await freezeCarouselClock(page);
  await page.addInitScript(() => {
    localStorage.setItem("celticbytes.lang", "es");
    localStorage.setItem("celticbytes.theme", "light");
  });
  await blockGoogleFonts(page);
  const held = await holdStartupModule(page, testCase.pattern);
  try {
    // Commit only: DOMContentLoaded is blocked by the held module.
    await page.goto(testCase.url, { waitUntil: "commit" });
    await waitForBootState(
      page,
      gateHoldsContent,
      `content stays hidden while the ${testCase.moduleLabel} is held`,
    );
    expect(
      held.urls.length,
      `the ${testCase.moduleLabel} route must have been hit`,
    ).toBeGreaterThan(0);
    await testCase.checkHidden?.();
    held.release();
    await waitForBootState(
      page,
      () => getComputedStyle(document.body).visibility === "visible",
      "the gate reveals once the held module arrives",
    );
    await testCase.checkRevealed?.();
  } finally {
    held.release();
  }
}

test("startup gate: home reveals in the stored language after the held carousel module", async ({
  page,
}) => {
  await expectHeldStartupReveal(page, {
    url: "/",
    pattern: CAROUSEL_MODULE_GLOB,
    moduleLabel: "carousel module",
    checkHidden: () => expectMeoviesCentered(page, "while hidden"),
    checkRevealed: async () => {
      await expectRenderedPreferences(page, "es", "light");
      const state = await page.evaluate(() => ({
        skip: document.querySelector(".skip-link")?.textContent ?? null,
        title:
          document.querySelector('[data-i18n="products.adsTitle"]')
            ?.textContent ?? null,
      }));
      expect(state.skip).toBe(translations.es.skip.target);
      expect(state.title).toBe(translations.es.products.adsTitle);
    },
  });
});

test("startup gate: an inner route reveals in the stored language after the held shared Base module", async ({
  page,
}) => {
  await expectHeldStartupReveal(page, {
    url: "/contact",
    pattern: BASE_MODULE_GLOB,
    moduleLabel: "shared Base module",
    // The held Base module is what initializes preferences, so the static
    // default render stays untouched while hidden.
    checkHidden: () => expectRenderedPreferences(page, DEFAULT_LANGUAGE, null),
    checkRevealed: async () => {
      await expectRenderedPreferences(page, "es", "light");
      const heading = await page.evaluate(
        () => document.querySelector("main h1")?.textContent?.trim() ?? null,
      );
      expect(heading).toBe(translations.es.footer.contact);
    },
  });
});

test("startup gate: a failed startup module and no JavaScript both reveal readable centered content", async ({
  browser,
  page,
}) => {
  // A failed startup module: DOMContentLoaded fires without it and the gate
  // reveals on its own. The independent Base initialization ran normally in
  // Spanish, and with no carousel script the Meovies card is still centered.
  await page.addInitScript(() => {
    localStorage.setItem("celticbytes.lang", "es");
  });
  await blockGoogleFonts(page);
  await page.route(CAROUSEL_MODULE_GLOB, (route) => route.abort());
  await page.goto("/");
  await expect(page.locator("body")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.lang)).toBe("es");
  await expectMeoviesCentered(page, "failed module");

  // No JavaScript: the gate script never runs, so the static page shows
  // right away with normal CSS only.
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: page.viewportSize() ?? undefined,
  });
  const noJsPage = await context.newPage();
  await blockGoogleFonts(noJsPage);
  try {
    await noJsPage.goto("/");
    await expect(noJsPage.locator("body")).toBeVisible();
    expect(await noJsPage.evaluate(() => document.documentElement.lang)).toBe(
      DEFAULT_LANGUAGE,
    );
    await expectMeoviesCentered(noJsPage, "no JavaScript");
  } finally {
    await context.close();
  }
});

test("startup gate: the bounded fallback reveals a stalled page on time and completes on recovery", async ({
  page,
}) => {
  await freezeCarouselClock(page);
  await page.addInitScript(() => {
    localStorage.setItem("celticbytes.lang", "es");
  });
  await blockGoogleFonts(page);
  // A stalled module: DOMContentLoaded never fires, so only the bounded
  // fallback can reveal the page.
  const held = await holdStartupModule(page, CAROUSEL_MODULE_GLOB);
  // Rendered gate state plus the initialization markers the module would set.
  const pageState = () =>
    page.evaluate(() => ({
      visibility: getComputedStyle(document.body).visibility,
      lang: document.documentElement.lang,
      skip: document.querySelector(".skip-link")?.textContent ?? null,
      dots: document.querySelectorAll(".carousel__dots .carousel__dot").length,
    }));
  try {
    await page.goto("/", { waitUntil: "commit" });
    await waitForBootState(
      page,
      gateHoldsContent,
      "the stalled page stays hidden",
    );
    // Past the ~1800 ms budget the fallback reveals even though the module is
    // still stalled — and since a pending module blocks DOMContentLoaded, this
    // reveal can only be the fallback. The documented caveat: the page is
    // visible in its static default state, readable but not yet initialized.
    await page.clock.runFor(2000);
    const stalled = await pageState();
    expect(stalled.visibility).toBe("visible");
    expect(stalled.lang).toBe(DEFAULT_LANGUAGE);
    expect(stalled.dots).toBe(0);
    // Recovery: when the stalled module arrives, the scripts run and the page
    // completes initialization — the reveal is never retracted.
    held.release();
    await waitForBootState(
      page,
      () => document.documentElement.lang === "es",
      "the page completes initialization after the stall resolves",
    );
    const recovered = await pageState();
    expect(recovered.visibility).toBe("visible");
    expect(recovered.skip).toBe(translations.es.skip.target);
    expect(recovered.dots).toBeGreaterThan(0);
  } finally {
    held.release();
  }
});

test("home product screenshots reserve their dimensions before decoding", async ({
  page,
}) => {
  // The mobile reproduction: at 390 px the stacked card layout lets the lazy
  // product screenshots grow the carousel track when they decode — a shift
  // after startup. Reduced motion keeps the glide still so the geometry is
  // comparable before and after.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await blockGoogleFonts(page);
  // Hold the three real screenshot PNGs until after startup.
  const shots = await holdStartupModule(
    page,
    /\/assets\/(ducktor-translate|openai-use-sidepanel|system-resources-sidepanel)\.png$/,
  );
  await page.goto("/", { waitUntil: "commit" });
  // The gate reveals at DOMContentLoaded; the carousel and its clones are
  // initialized by then.
  await expect(page.locator("body")).toBeVisible();
  // Bring the lower carousel into view so its lazy screenshots start loading
  // — the route holds them — then wait for the centered Ducktor card's
  // request, polling the hold's own record (a late waitForRequest listener
  // could miss a request that already fired).
  await page.locator(".carousel").nth(1).scrollIntoViewIfNeeded();
  const ducktorRequested = () =>
    shots.urls.some((url) => url.includes("ducktor-translate"));
  const deadline = Date.now() + 10_000;
  while (!ducktorRequested() && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  expect(
    ducktorRequested(),
    "the Ducktor screenshot request must be held",
  ).toBe(true);
  const trackHeight = () =>
    page.evaluate(
      () =>
        document
          .querySelectorAll<HTMLElement>(".carousel__track")[1]!
          .getBoundingClientRect().height,
    );
  const before = await trackHeight();
  // Release the hold and wait for the visible screenshot's original and
  // clones to decode before measuring again.
  shots.release();
  await page.evaluate(async () => {
    const imgs = Array.from(
      document.querySelectorAll<HTMLImageElement>(
        'img[src="/assets/ducktor-translate.png"]',
      ),
    );
    await Promise.all(imgs.map((img) => img.decode()));
  });
  const after = await trackHeight();
  expect(
    Math.abs(after - before),
    `lower carousel track height changed by ${(after - before).toFixed(2)}px when the screenshot decoded`,
  ).toBeLessThan(1);
});

// ---------------------------------------------------------------------------
// Contact endpoint (src/pages/api/contact.ts) and contact form
// (src/pages/contact.astro).
//
// The main preview server runs with every mail variable explicitly empty
// (playwright.config.ts webServer), so the real route is exercised in its
// fail-closed state. The real-send tests spawn their own configured server
// instance against the synthetic SMTP server of e2e/synthetic-smtp.ts — no
// test mode exists in production code. All submitted data is synthetic.
//
// Throttle budget note: the endpoint allows 3 requests per minute per
// client, and every test above talks to the main server from the same
// address. Only these tests send requests that pass validation (the ones
// that consume budget); everything else is rejected before the throttle,
// so the budget never runs dry mid-suite.
// ---------------------------------------------------------------------------

test("contact endpoint accepts only POST requests with a JSON content type", async () => {
  // Methods without a handler are not routed at all: Astro answers 404
  // before the endpoint code runs.
  const get = await rawRequest(MAIN_SERVER_URL, {
    method: "GET",
    path: "/api/contact",
  });
  expect(get.status).toBe(404);
  const put = await rawRequest(MAIN_SERVER_URL, {
    method: "PUT",
    path: "/api/contact",
    body: "{}",
  });
  expect(put.status).toBe(404);

  // A classic multipart form post cannot carry the JSON content type and
  // is rejected before any body processing, with the generic body.
  const multipart = await rawRequest(MAIN_SERVER_URL, {
    path: "/api/contact",
    headers: {
      "content-type": 'multipart/form-data; boundary="synthetic-boundary"',
    },
    body:
      '--synthetic-boundary\r\nContent-Disposition: form-data; name="email"\r\n\r\n' +
      E2E_VISITOR +
      "\r\n--synthetic-boundary--\r\n",
  });
  expect(multipart.status).toBe(415);
  expectJsonError(multipart, "unsupported_media_type");

  // The same JSON payload under a non-JSON content type: still 415.
  const textPlain = await rawRequest(MAIN_SERVER_URL, {
    path: "/api/contact",
    headers: { "content-type": "text/plain" },
    body: JSON.stringify({
      email: E2E_VISITOR,
      message: "Synthetic content-type probe.",
    }),
  });
  expect(textPlain.status).toBe(415);
  expectJsonError(textPlain, "unsupported_media_type");
});

test("contact endpoint rejects malformed payloads with one generic error", async () => {
  const valid = { email: E2E_VISITOR, message: "Synthetic validation probe." };
  const probes: Array<{ label: string; body: string }> = [
    { label: "invalid JSON", body: "{not json" },
    { label: "empty body", body: "" },
    { label: "unknown key", body: JSON.stringify({ ...valid, admin: "yes" }) },
    {
      label: "email not a string",
      body: JSON.stringify({ ...valid, email: 42 }),
    },
    {
      label: "missing message",
      body: JSON.stringify({ email: E2E_VISITOR }),
    },
    {
      label: "blank message",
      body: JSON.stringify({ ...valid, message: "   " }),
    },
    {
      label: "overlong message",
      body: JSON.stringify({ ...valid, message: "x".repeat(2001) }),
    },
    {
      label: "email without a TLD",
      body: JSON.stringify({ ...valid, email: "visitor@example" }),
    },
    {
      label: "email with two @ signs",
      body: JSON.stringify({ ...valid, email: "a@b@example.com" }),
    },
    {
      // Header controls inside the address must not survive: the endpoint
      // rejects printable-ASCII-only single addresses.
      label: "email with header injection",
      body: JSON.stringify({
        ...valid,
        email: "visitor@example.com\r\nBcc: other@example.com",
      }),
    },
    {
      label: "email with a space",
      body: JSON.stringify({ ...valid, email: "vis itor@example.com" }),
    },
    {
      // Every part is individually valid; only the 254 total fails.
      label: "email over 254 characters",
      body: JSON.stringify({
        ...valid,
        email: `a${"a".repeat(63)}@${"b".repeat(63)}.${"c".repeat(63)}.${"d".repeat(63)}.com`,
      }),
    },
    {
      label: "email local part over 64 characters",
      body: JSON.stringify({
        ...valid,
        email: `${"a".repeat(65)}@example.com`,
      }),
    },
    {
      label: "domain label over 63 characters",
      body: JSON.stringify({
        ...valid,
        email: `visitor@${"a".repeat(64)}.com`,
      }),
    },
    {
      label: "honeypot filled",
      body: JSON.stringify({ ...valid, website: "https://spam.example" }),
    },
    {
      label: "honeypot not a string",
      body: JSON.stringify({ ...valid, website: 12 }),
    },
    { label: "array payload", body: JSON.stringify([valid]) },
  ];
  for (const probe of probes) {
    const response = await rawRequest(MAIN_SERVER_URL, {
      path: "/api/contact",
      headers: { "content-type": "application/json" },
      body: probe.body,
    });
    expect(response.status, probe.label).toBe(400);
    // One generic body for every rule: clients learn nothing about which
    // validation fired, and nothing about the server is echoed back.
    expectJsonError(response, "invalid_request");
    expect(response.body).not.toContain(E2E_VISITOR);
  }
});

test("contact endpoint enforces the request body cap", async () => {
  // Declared Content-Length above the 32 KiB cap: rejected before the body
  // is read at all.
  const declared = await rawRequest(MAIN_SERVER_URL, {
    path: "/api/contact",
    headers: {
      "content-type": "application/json",
      "content-length": String(32 * 1024 + 1),
    },
    body: "{}",
  });
  expect(declared.status).toBe(413);
  expectJsonError(declared, "payload_too_large");

  // Chunked upload (no Content-Length): the cap applies while streaming,
  // so an oversized body is refused mid-upload with the same generic error.
  const chunked = await rawRequest(MAIN_SERVER_URL, {
    path: "/api/contact",
    headers: { "content-type": "application/json" },
    chunked: true,
    body: JSON.stringify({
      email: E2E_VISITOR,
      message: "x".repeat(32 * 1024),
    }),
  });
  expect(chunked.status).toBe(413);
  expectJsonError(chunked, "payload_too_large");
});

test("contact endpoint rejects cross-site browser submissions", async () => {
  const validBody = JSON.stringify({
    email: E2E_VISITOR,
    message: "Synthetic cross-site probe.",
  });
  const probes: Array<{ label: string; headers: Record<string, string> }> = [
    { label: "foreign Origin", headers: { origin: "https://evil.example" } },
    // An unparseable Origin (the literal "null" of sandboxed frames) is
    // not same-origin either.
    { label: "Origin null", headers: { origin: "null" } },
    {
      label: "Sec-Fetch-Site cross-site",
      headers: { "sec-fetch-site": "cross-site" },
    },
  ];
  for (const probe of probes) {
    const response = await rawRequest(MAIN_SERVER_URL, {
      path: "/api/contact",
      headers: { "content-type": "application/json", ...probe.headers },
      body: validBody,
    });
    expect(response.status, probe.label).toBe(403);
    expectJsonError(response, "forbidden");
  }
});

test("contact endpoint fails closed without mail configuration", async () => {
  // Invalid requests never reach the throttle: fire a batch of them, then
  // one valid request, which must still be processed (503) instead of
  // throttled (429) — proof that rejected traffic cannot exhaust the
  // budget of honest clients.
  for (let i = 0; i < 5; i++) {
    const invalid = await rawRequest(MAIN_SERVER_URL, {
      path: "/api/contact",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "not-an-email", message: "" }),
    });
    expect(invalid.status).toBe(400);
  }
  const response = await rawRequest(MAIN_SERVER_URL, {
    path: "/api/contact",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      email: E2E_VISITOR,
      message: "Synthetic fail-closed probe.",
    }),
  });
  // The main preview server runs with every mail variable empty: sending
  // is disabled entirely rather than guessing defaults.
  expect(response.status).toBe(503);
  expectJsonError(response, "service_unavailable");
  // Nothing about the submission or the environment leaks back.
  expect(response.body).not.toContain(E2E_VISITOR);
  expect(response.body).not.toContain("SMTP");
});

test("contact endpoint delivers verified plain text and throttles per client", async ({
  browser,
  contactRig,
}) => {
  const rig = contactRig;
  const post = (payload: unknown): Promise<RawHttpResponse> =>
    rawRequest(rig.baseUrl, {
      path: "/api/contact",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });

  // 1. A valid send normalizes control characters (CRLF unified, other C0
  // controls stripped, tab kept) and reaches the SMTP server.
  const first = await post({
    email: E2E_VISITOR,
    message: "first line\r\nsecond line\u0007 with bell\tand tab",
  });
  expect(first.status).toBe(204);
  expect(first.headers["cache-control"]).toBe("no-store");

  // 2. The 2000-character boundary itself is accepted.
  const atLimit = await post({
    email: E2E_VISITOR,
    message: "x".repeat(2000),
  });
  expect(atLimit.status).toBe(204);

  // 3. The real form on the same instance submits over the network: the
  // page script posts JSON to the same-origin endpoint.
  const context = await browser.newContext({
    locale: "en-US",
    baseURL: rig.baseUrl,
  });
  try {
    const page = await context.newPage();
    await page.goto("/contact");
    await expect(page.locator(".contact-form__submit")).toBeEnabled();
    await page.fill("#contact-email", E2E_VISITOR);
    await page.fill("#contact-message", "Synthetic end-to-end message.");
    await page.locator(".contact-form__submit").click();
    await expect(page.locator("[data-contact-status]")).toHaveText(
      en.contact.statusSuccess,
      { timeout: 30_000 },
    );
    // Acceptance is the only outcome that clears the inputs.
    await expect(page.locator("#contact-email")).toHaveValue("");
    await expect(page.locator("#contact-message")).toHaveValue("");
  } finally {
    await context.close();
  }

  // Inspect what the synthetic SMTP server actually received: the fixed
  // envelope, the fixed subject, the visitor only as Reply-To, plain text
  // only — never HTML, never the visitor address as sender. Every captured
  // message also proves the mandatory authentication succeeded: the server
  // refuses MAIL before AUTH and only accepts the injected credentials.
  expect(rig.smtp.messages).toHaveLength(3);
  const [normalized, limit, fromForm] = rig.smtp.messages;
  for (const message of rig.smtp.messages) {
    expect(message.authenticated, "the send must be authenticated").toBe(true);
    expect(message.envelopeFrom).toBe(E2E_SMTP_FROM);
    expect(message.envelopeTo).toEqual([E2E_SMTP_TO]);
    expect(message.data).toMatch(/Subject: New contact form message/);
    expect(message.data).toMatch(/content-type:\s*text\/plain/i);
    expect(message.data).not.toMatch(/text\/html/i);
    const fromLines = message.data
      .split(/\r?\n/)
      .filter((line) => /^From:/i.test(line));
    expect(fromLines).toHaveLength(1);
    expect(fromLines[0]).toContain(E2E_SMTP_FROM);
    const replyLines = message.data
      .split(/\r?\n/)
      .filter((line) => /^Reply-To:/i.test(line));
    expect(replyLines).toHaveLength(1);
    expect(replyLines[0]).toContain(E2E_VISITOR);
  }
  // Line endings may arrive CRLF-terminated (SMTP wire format); the
  // content itself must be the normalized message.
  expect(normalized.data.replace(/\r\n/g, "\n")).toContain(
    "first line\nsecond line with bell\tand tab",
  );
  // nodemailer encodes the text part quoted-printable: long lines carry
  // soft breaks. Decode the body before checking the 2000-character run.
  expect(decodeQuotedPrintable(bodyOf(limit.data))).toContain("x".repeat(2000));
  expect(fromForm.data).toContain("Synthetic end-to-end message.");

  // 4. The per-client budget is exhausted: the next valid request is
  // refused before any SMTP work happens.
  const fourth = await post({
    email: E2E_VISITOR,
    message: "Synthetic throttle probe.",
  });
  expect(fourth.status).toBe(429);
  expectJsonError(fourth, "too_many_requests");

  // 5. Validation still runs before the throttle: with no budget left, an
  // overlong message stays a plain 400, not a 429.
  const overlong = await post({
    email: E2E_VISITOR,
    message: "x".repeat(2001),
  });
  expect(overlong.status).toBe(400);
  expectJsonError(overlong, "invalid_request");
});

test("contact endpoint answers 503 when SMTP delivery fails", async ({
  contactRig,
}) => {
  // A fully valid configuration pointing at a port where nothing listens:
  // the connection fails and the endpoint fails closed with the generic
  // body. The rig's credentials keep the configuration valid so the
  // failure can only come from the dead port.
  const deadPort = await reservePort();
  const server = await startConfiguredServer({
    smtpPort: deadPort,
    caCertPath: contactRig.certs.caCertPath,
    from: E2E_SMTP_FROM,
    to: E2E_SMTP_TO,
    user: contactRig.credentials.user,
    pass: contactRig.credentials.pass,
  });
  try {
    const response = await rawRequest(`http://127.0.0.1:${server.port}`, {
      path: "/api/contact",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: E2E_VISITOR,
        message: "Synthetic delivery-failure probe.",
      }),
    });
    expect(response.status).toBe(503);
    expectJsonError(response, "service_unavailable");
    // The failure carries no error details, no delivery state and nothing
    // from the submission.
    expect(response.body).not.toContain(E2E_VISITOR);
    expect(response.body).not.toContain("SMTP");
  } finally {
    await server.stop();
  }
});

test("contact retains its global budget behind a rate-limiting proxy", async ({
  contactRig,
}) => {
  // Missing credentials force a safe 503 after the throttle, without
  // opening 30 SMTP connections. The 31st request must be throttled.
  const server = await startConfiguredServer({
    smtpPort: contactRig.smtpPort,
    caCertPath: contactRig.certs.caCertPath,
    from: E2E_SMTP_FROM,
    to: E2E_SMTP_TO,
    user: "",
    pass: "",
    edgeRateLimit: true,
  });
  try {
    for (let i = 1; i <= 31; i++) {
      const response = await rawRequest(`http://127.0.0.1:${server.port}`, {
        path: "/api/contact",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: E2E_VISITOR, message: "Budget check" }),
      });
      expect(response.status, `request ${i}`).toBe(i <= 30 ? 503 : 429);
    }
  } finally {
    await server.stop();
  }
});

test("contact rejects a trusted SMTP certificate for the wrong host", async ({
  contactRig,
}) => {
  const server = await startConfiguredServer({
    smtpPort: contactRig.smtpPort,
    smtpHost: "other.example.test",
    caCertPath: contactRig.certs.caCertPath,
    from: E2E_SMTP_FROM,
    to: E2E_SMTP_TO,
    user: contactRig.credentials.user,
    pass: contactRig.credentials.pass,
  });
  try {
    const before = contactRig.smtp.messages.length;
    const response = await rawRequest(`http://127.0.0.1:${server.port}`, {
      path: "/api/contact",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: E2E_VISITOR, message: "TLS name check" }),
    });
    expect(response.status).toBe(503);
    expectJsonError(response, "service_unavailable");
    expect(contactRig.smtp.messages).toHaveLength(before);
  } finally {
    await server.stop();
  }
});

test("contact endpoint fails closed when SMTP credentials are missing", async ({
  contactRig,
}) => {
  // An otherwise fully valid configuration with both credentials missing:
  // the endpoint must refuse before any transport exists. It points at the
  // rig's live synthetic SMTP server, so a leaked send would be captured.
  const server = await startConfiguredServer({
    smtpPort: contactRig.smtpPort,
    caCertPath: contactRig.certs.caCertPath,
    from: E2E_SMTP_FROM,
    to: E2E_SMTP_TO,
    user: "",
    pass: "",
  });
  try {
    const messagesBefore = contactRig.smtp.messages.length;
    const connectionsBefore = contactRig.smtp.connections;
    const response = await rawRequest(`http://127.0.0.1:${server.port}`, {
      path: "/api/contact",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: E2E_VISITOR,
        message: "Synthetic missing-credentials probe.",
      }),
    });
    expect(response.status).toBe(503);
    expectJsonError(response, "service_unavailable");
    expect(response.body).not.toContain(E2E_VISITOR);
    // No transport send: nothing was captured, not even a connection.
    expect(contactRig.smtp.messages).toHaveLength(messagesBefore);
    expect(contactRig.smtp.connections).toBe(connectionsBefore);
  } finally {
    await server.stop();
  }
});

test("contact form reports delivery outcomes without false success", async ({
  page,
}) => {
  await page.goto("/contact");
  // The script arms the form once it runs.
  await expect(page.locator(".contact-form__submit")).toBeEnabled();

  const status = page.locator("[data-contact-status]");
  await expect(status).toHaveText("");

  // The script reveals the character counter when it arms the form: visible,
  // at zero and in the active language's unit ("0/2000 characters" here), so
  // no-JavaScript visitors keep seeing only the static hint.
  const messageCount = page.locator("[data-contact-message-count]");
  await expect(messageCount).toBeVisible();
  await expect(messageCount).toHaveText(
    `0/2000 ${en.contact.messageCountUnit}`,
  );

  // Mocked outcomes: the endpoint contract is covered against the real
  // route above; this test drives the client-side state machine. A hold
  // armed before a click keeps that request pending, so the sending state
  // is observable; the returned function releases it.
  let activeHold: { gate: Promise<void>; release: () => void } | null = null;
  const armHold = (): (() => void) => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    activeHold = { gate, release };
    return release;
  };
  let outcome = 204;
  let requests = 0;
  await page.route("**/api/contact", async (route) => {
    requests += 1;
    const pending = activeHold;
    activeHold = null;
    if (pending !== null) {
      await pending.gate;
    }
    if (outcome === 204) {
      await route.fulfill({ status: 204 });
      return;
    }
    await route.fulfill({
      status: outcome,
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({ error: "mocked_outcome" }),
    });
  });

  // While a request is in flight the fields are read-only — a 204 resets
  // the form, so edits typed mid-send must never be lost — and the button
  // is disabled (no double submit). Both are restored in the completion
  // path, including failures.
  const expectFieldsLocked = async (locked: boolean) => {
    const state = await page.evaluate(() => ({
      email:
        document.querySelector<HTMLInputElement>("#contact-email")!.readOnly,
      message:
        document.querySelector<HTMLTextAreaElement>("#contact-message")!
          .readOnly,
    }));
    expect(state.email).toBe(locked);
    expect(state.message).toBe(locked);
  };

  // A successful send: sending status while in flight with locked fields,
  // then the cleared form and the success status with the fields editable
  // again.
  await page.fill("#contact-email", E2E_VISITOR);
  await page.fill("#contact-message", "Synthetic mocked-outcome message.");
  const releaseSuccess = armHold();
  await page.locator(".contact-form__submit").click();
  await expect(status).toHaveText(en.contact.statusSending);
  await expect(page.locator(".contact-form__submit")).toBeDisabled();
  await expectFieldsLocked(true);
  releaseSuccess();
  await expect(status).toHaveText(en.contact.statusSuccess);
  await expect(page.locator("#contact-email")).toHaveValue("");
  await expect(page.locator("#contact-message")).toHaveValue("");
  // Acceptance clears the message field, so the counter follows it straight
  // back down to zero in the same language.
  await expect(messageCount).toHaveText(
    `0/2000 ${en.contact.messageCountUnit}`,
  );
  await expectFieldsLocked(false);
  expect(requests).toBe(1);

  // A 503 is a failure, never a success: the typed values survive for a
  // retry and the fields are editable again after the failure.
  outcome = 503;
  const releaseFailure = armHold();
  await page.fill("#contact-email", E2E_VISITOR);
  await page.fill("#contact-message", "Synthetic retry message.");
  await page.locator(".contact-form__submit").click();
  await expect(status).toHaveText(en.contact.statusSending);
  await expectFieldsLocked(true);
  releaseFailure();
  await expect(status).toHaveText(en.contact.statusFailed);
  await expectFieldsLocked(false);
  expect(await page.inputValue("#contact-message")).toBe(
    "Synthetic retry message.",
  );
  // A failed send never touches the counter: it still matches the retained
  // message ("Synthetic retry message." — 24 UTF-16 units).
  await expect(messageCount).toHaveText(
    `24/2000 ${en.contact.messageCountUnit}`,
  );

  // Editing a field clears the finished status before the next attempt.
  await page.fill("#contact-email", "typed-again-e2e@example.com");
  await expect(status).toHaveText("");

  // A 429 reports the throttle; the inputs stay.
  outcome = 429;
  await page.locator(".contact-form__submit").click();
  await expect(status).toHaveText(en.contact.statusThrottled);
  expect(await page.inputValue("#contact-message")).toBe(
    "Synthetic retry message.",
  );

  // The visible status follows a language switch (the status is rendered
  // from the dictionary key, never hardcoded). The placeholder hints
  // follow it too, while the values the visitor typed stay untouched: the
  // switch rewrites the placeholder attribute only.
  await expect(
    page.getByLabel(en.contact.emailLabel, { exact: true }),
  ).toHaveAttribute("placeholder", en.contact.emailPlaceholder);
  await expect(
    page.getByLabel(en.contact.messageLabel, { exact: true }),
  ).toHaveAttribute("placeholder", en.contact.messagePlaceholder);
  await page.locator(".lang-switcher__btn").click();
  await page.locator('[data-lang="es"]').click();
  await expect(status).toHaveText(es.contact.statusThrottled);
  await expect(
    page.getByLabel(es.contact.emailLabel, { exact: true }),
  ).toHaveAttribute("placeholder", es.contact.emailPlaceholder);
  await expect(
    page.getByLabel(es.contact.messageLabel, { exact: true }),
  ).toHaveAttribute("placeholder", es.contact.messagePlaceholder);
  expect(await page.inputValue("#contact-email")).toBe(
    "typed-again-e2e@example.com",
  );
  expect(await page.inputValue("#contact-message")).toBe(
    "Synthetic retry message.",
  );
  // The counter unit follows the language switch while the retained input —
  // and its count with it ("24/2000 caracteres" in Spanish) stay untouched.
  await expect(messageCount).toHaveText(
    `24/2000 ${es.contact.messageCountUnit}`,
  );
  // Three submissions total: the held success, the held 503 retry and
  // the 429.
  expect(requests).toBe(3);
});

test("contact form continues the tab order after the LinkedIn link and skips the honeypot", async ({
  page,
}) => {
  await page.goto("/contact");
  await expect(page.locator(".contact-form__submit")).toBeEnabled();

  const activeInfo = () =>
    page.evaluate(() => ({
      id: document.activeElement?.id ?? "",
      class: document.activeElement?.className ?? "",
    }));

  // Forward from the LinkedIn CTA: email, then message, then the submit
  // button — the honeypot sits between the textarea and the button in the
  // DOM but must never receive focus.
  await page.locator(".content-page__button").focus();
  await page.keyboard.press("Tab");
  expect((await activeInfo()).id).toBe("contact-email");
  await page.keyboard.press("Tab");
  expect((await activeInfo()).id).toBe("contact-message");
  await page.keyboard.press("Tab");
  const third = await activeInfo();
  expect(third.id, "the honeypot must stay out of the tab order").not.toBe(
    "contact-website",
  );
  expect(third.class).toContain("contact-form__submit");

  // Backwards the same skip applies: submit -> message -> email -> the
  // LinkedIn link, never the honeypot.
  await page.keyboard.press("Shift+Tab");
  expect((await activeInfo()).id).toBe("contact-message");
  await page.keyboard.press("Shift+Tab");
  expect((await activeInfo()).id).toBe("contact-email");
  await page.keyboard.press("Shift+Tab");
  expect((await activeInfo()).class).toContain("content-page__button");
});

test("contact form shows its no-JavaScript note and keeps the LinkedIn channel", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto("/contact");
    // Without the script the submit button stays disabled and the localized
    // note explains why; the LinkedIn link remains the usable channel.
    await expect(
      page.locator("button.contact-form__submit[disabled]"),
    ).toHaveCount(1);
    await expect(page.locator(".contact-form__noscript")).toHaveText(
      en.contact.noscriptNote,
    );
    await expect(
      page.locator(
        "a.content-page__button[href='https://www.linkedin.com/in/stephane-margini/']",
      ),
    ).toBeVisible();
    // The honeypot stays out of the accessibility tree in every mode.
    await expect(page.locator(".contact-form__honeypot")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    await expect(page.locator("#contact-email")).toBeVisible();
    // No script runs here, so the markup must already carry the
    // default-language placeholder hints: the static initial render is the
    // only render without JavaScript.
    await expect(
      page.getByLabel(en.contact.emailLabel, { exact: true }),
    ).toHaveAttribute("placeholder", en.contact.emailPlaceholder);
    await expect(
      page.getByLabel(en.contact.messageLabel, { exact: true }),
    ).toHaveAttribute("placeholder", en.contact.messagePlaceholder);
    // The counter stays hidden without scripts, and the described-by paragraph keeps its static hint copy. textContent is read directly because locator-level matching serializes <noscript> content as "" inside this emulation.
    await expect(page.locator("#contact-message")).toHaveAttribute(
      "aria-describedby",
      "contact-message-hint",
    );
    await expect(page.locator("#contact-message-hint")).toBeVisible();
    await expect(page.locator("[data-contact-message-count]")).toBeHidden();
    const hintText = await page.evaluate(() => {
      return document.querySelector("#contact-message-hint")?.textContent ?? "";
    });
    // Literal expectation: the static hint interpolates the shared 2000
    // limit (MESSAGE_MAX_LENGTH), so this pins the rendered contract.
    expect(hintText.trim()).toBe("Up to 2000 characters.");
  } finally {
    await context.close();
  }
});

test("contact form keeps 44px targets and fits the viewport without overflow", async ({
  page,
}) => {
  await page.goto("/contact");
  const metrics = await page.evaluate(() => {
    const height = (selector: string) =>
      document.querySelector(selector)!.getBoundingClientRect().height;
    return {
      email: height("#contact-email"),
      message: height("#contact-message"),
      submit: height(".contact-form__submit"),
      overflow:
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    };
  });
  expect(
    metrics.email,
    "the email field must keep its 44px touch target",
  ).toBeGreaterThanOrEqual(44);
  expect(
    metrics.message,
    "the textarea must keep its 44px touch target",
  ).toBeGreaterThanOrEqual(44);
  expect(
    metrics.submit,
    "the submit button must keep its 44px touch target",
  ).toBeGreaterThanOrEqual(44);
  expect(
    metrics.overflow,
    "the page must not scroll horizontally on any viewport",
  ).toBeLessThanOrEqual(0);
});

test("contact form renders through role-based tokens in both themes", async ({
  page,
}) => {
  await page.goto("/contact");
  await expect(page.locator(".contact-form__submit")).toBeEnabled();

  // The submit button transitions its background over 0.15s whenever the
  // accent token changes — theme initialization applies the stored or
  // detected theme after the static render, and the toggle switches it
  // again. Wait, state-based, for the computed background to equal the
  // current accent token before measuring any state.
  const waitSubmitSettles = () =>
    page.waitForFunction(() => {
      const submit = document.querySelector<HTMLButtonElement>(
        ".contact-form__submit",
      );
      if (submit === null) {
        return false;
      }
      const probeEl = document.createElement("span");
      probeEl.style.color = "var(--color-accent)";
      document.body.append(probeEl);
      const accent = getComputedStyle(probeEl).color;
      probeEl.remove();
      return getComputedStyle(submit).backgroundColor === accent;
    });
  await waitSubmitSettles();

  // Resolve the theme tokens through a probe element so the comparison is
  // between computed values, not raw token syntax.
  const probe = () =>
    page.evaluate(() => {
      const resolveToken = (name: string): string => {
        const probeEl = document.createElement("span");
        probeEl.style.color = `var(${name})`;
        document.body.append(probeEl);
        const value = getComputedStyle(probeEl).color;
        probeEl.remove();
        return value;
      };
      const input = document.querySelector<HTMLInputElement>("#contact-email")!;
      const submit = document.querySelector<HTMLButtonElement>(
        ".contact-form__submit",
      )!;
      // The counter rides along with the same computed-value discipline: its
      // color must be one of these role tokens, and the panel background is
      // what both are checked against for contrast.
      const counterEl = document.querySelector<HTMLElement>(
        "[data-contact-message-count]",
      )!;
      return {
        theme: document.documentElement.dataset.theme ?? "",
        mutedToken: resolveToken("--color-text-muted"),
        accentToken: resolveToken("--color-accent"),
        limitToken: resolveToken("--color-text-limit"),
        inputBorder: getComputedStyle(input).borderTopColor,
        submitBackground: getComputedStyle(submit).backgroundColor,
        counterColor: getComputedStyle(counterEl).color,
        panelBackground: getComputedStyle(
          document.querySelector<HTMLElement>(".contact-form")!,
        ).backgroundColor,
      };
    });

  const first = await probe();
  const messageCount = page.locator("[data-contact-message-count]");

  // At rest (empty message), the counter is plain muted helper text in theme one - the warning color belongs to the limit only.
  expect(first.counterColor, "the resting counter keeps the muted token").toBe(
    first.mutedToken,
  );

  // The fill mixes one astral (non-BMP) character so these counts prove HTML maxlength's UTF-16 unit semantics - code-point or byte counting would diverge here. Real keystrokes then drive it across and back over the limit; nothing is announced per keystroke.
  await page.fill("#contact-message", "a".repeat(1997) + "\u{1F600}");
  await expect(messageCount).toHaveText(
    `1999/2000 ${en.contact.messageCountUnit}`,
  );
  const belowLimit = await probe();
  expect(belowLimit.counterColor, "just under the limit stays muted").toBe(
    belowLimit.mutedToken,
  );

  // The keystroke that fills the field: at-limit state with warning color.
  await page.locator("#contact-message").focus();
  await page.keyboard.type("a");
  const atLimit = await probe();
  expect(atLimit.counterColor).toBe(atLimit.limitToken);
  // WCAG AA text contrast on the form surface, in this theme's tokens.
  expect(
    contrastRatio(atLimit.counterColor, atLimit.panelBackground),
    `at-limit counter must stay readable (${atLimit.theme} theme)`,
  ).toBeGreaterThanOrEqual(4.5);

  // One character past maxlength is blocked: the value - and with it the visible count - stays capped; nothing claims a nonexistent extra unit.
  await page.keyboard.type("a");
  expect((await page.inputValue("#contact-message")).length).toBe(2000);
  await expect(messageCount).toHaveText(
    `2000/2000 ${en.contact.messageCountUnit}`,
  );

  // A single Backspace returns below the limit: muted again, count live.
  await page.keyboard.press("Backspace");
  await expect(messageCount).toHaveText(
    `1999/2000 ${en.contact.messageCountUnit}`,
  );
  const recovered = await probe();
  expect(recovered.counterColor, "under the limit it is muted again").toBe(
    recovered.mutedToken,
  );

  await page.locator(".theme-toggle__btn").click();
  await waitSubmitSettles();
  const second = await probe();
  // The counter - still below limit across the theme switch - remains plain text in this second theme too.
  expect(
    second.counterColor,
    "below-limit counter stays muted across themes",
  ).toBe(second.mutedToken);

  // Refilling exactly to maxlength reproduces the same limit-reached warning color through theme two's token value, with contrast still ample.
  await page.fill("#contact-message", "a".repeat(2000));
  const otherLimit = await probe();
  expect(otherLimit.counterColor).toBe(otherLimit.limitToken);
  expect(
    contrastRatio(otherLimit.counterColor, otherLimit.panelBackground),
    `at-limit counter must stay readable (${otherLimit.theme} theme)`,
  ).toBeGreaterThanOrEqual(4.5);

  expect(second.theme, "the toggle must apply the other theme").not.toBe(
    first.theme,
  );
  // Both themes: the field boundary is the muted token (readable against
  // the surface) and the submit button keeps the accent fill.
  for (const state of [first, second]) {
    expect(state.inputBorder, "field border must be the muted token").toBe(
      state.mutedToken,
    );
    expect(state.submitBackground, "submit must keep the accent fill").toBe(
      state.accentToken,
    );
  }
});

test("contact page reveals under a throttled network with the cache disabled", async ({
  page,
  context,
}) => {
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  // A slow connection with real latency: the startup gate must still
  // reveal the page once the shared module arrives, and the form must arm.
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 150,
    downloadThroughput: (500 * 1024) / 8,
    uploadThroughput: (500 * 1024) / 8,
  });
  await blockGoogleFonts(page);
  await page.goto("/contact");
  await expect(page.locator("body")).toBeVisible();
  // The armed submit proves the contact script ran after the reveal.
  await expect(page.locator(".contact-form__submit")).toBeEnabled();
  await expect(page.locator("#contact-message")).toBeVisible();
});

test("built output carries no synthetic contact data", async () => {
  // The build must never bake runtime configuration into the shipped
  // output: the client bundle carries no mail configuration names at all,
  // and neither bundle carries any of this run's synthetic addresses or
  // message texts.
  const sentinels = [
    E2E_SMTP_FROM,
    E2E_SMTP_TO,
    E2E_VISITOR,
    "Synthetic end-to-end message.",
    "Synthetic mocked-outcome message.",
    "Synthetic retry message.",
    "Synthetic validation probe.",
    "Synthetic cross-site probe.",
    "Synthetic fail-closed probe.",
    "Synthetic delivery-failure probe.",
    "Synthetic missing-credentials probe.",
    "Synthetic content-type probe.",
    "Synthetic throttle probe.",
    "first line",
    "second line with bell",
  ];
  const readMaybe = (filePath: string): string | null => {
    try {
      return readFileSync(filePath, "utf8");
    } catch {
      // Directories and unreadable entries carry nothing to scan.
      return null;
    }
  };
  const clientFiles = readdirSync("dist/client", { recursive: true })
    .map(String)
    .map((entry) => path.join("dist/client", entry));
  expect(clientFiles.length, "the build output must exist").toBeGreaterThan(0);
  for (const filePath of clientFiles) {
    const content = readMaybe(filePath);
    if (content === null) {
      continue;
    }
    for (const sentinel of sentinels) {
      expect(content, `${filePath} must not contain ${sentinel}`).not.toContain(
        sentinel,
      );
    }
    // Mail configuration is a server-side concern only: the client bundle
    // must not even name the variables.
    expect(
      content,
      `${filePath} must not reference mail configuration`,
    ).not.toMatch(
      /SMTP_HOST|SMTP_CONNECT_HOST|SMTP_PORT|SMTP_USER|SMTP_PASSWORD|CONTACT_FROM|CONTACT_RECIPIENT/,
    );
  }
  // The server entry reads the configuration from the environment at
  // request time: the variable names are legitimate there, the values are
  // not (they never exist at build time).
  const serverEntry = readFileSync("dist/server/entry.mjs", "utf8");
  for (const sentinel of sentinels) {
    expect(serverEntry).not.toContain(sentinel);
  }
});
