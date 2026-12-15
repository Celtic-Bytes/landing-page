# celticbytes - Landing

Static website for [celticbytes](https://celticbytes.com), built with
[Astro](https://docs.astro.build/en/getting-started/), strict TypeScript and SCSS.

## Setup

Use an active [Node.js LTS release](https://nodejs.org/en/about/previous-releases)
that satisfies `engines.node`, and an npm version that satisfies
`engines.npm`, both defined in [package.json](package.json). npm is the only
package manager used in this repository.

```sh
npm ci
npx playwright install chromium
npm run dev
```

The development server normally starts at http://localhost:4321; use the URL
printed in the terminal if that port is occupied. The Astro dev toolbar is not
part of the published site. See the official
[npm ci documentation](https://docs.npmjs.com/cli/commands/npm-ci) and
[Playwright browser installation guide](https://playwright.dev/docs/browsers).

## Commands

Scripts and their implementation are defined in [package.json](package.json).

| Command                | Description                                                   |
| ---------------------- | ------------------------------------------------------------- |
| `npm run dev`          | Start the development server                                  |
| `npm run check`        | Check Astro and TypeScript types                              |
| `npm run build`        | Check types and create the production site in `dist/`         |
| `npm run preview`      | Preview an existing production build                          |
| `npm run lint`         | Run ESLint                                                    |
| `npm run format`       | Format repository files with Prettier                         |
| `npm run format:check` | Check formatting without changing files                       |
| `npm run docs:check`   | Check documented npm commands and local Markdown link targets |
| `npm run test:e2e`     | Run Chromium regression tests at desktop and mobile sizes     |
| `npm run verify`       | Run build, lint, format, documentation and browser checks     |
| `npm run astro`        | Forward arguments to the Astro CLI                            |

For code changes, run `npm run verify` before handing off the work. Browser tests
start their own production preview server, configured in
[playwright.config.ts](playwright.config.ts); they do not require a manually
started server. When running `npm run test:e2e` on its own, run `npm run build`
first; `npm run verify` already includes that step. See
[Astro CLI](https://docs.astro.build/en/reference/cli-reference/)
and [Playwright Test](https://playwright.dev/docs/running-tests).

## Architecture

- [src/pages/](src/pages/) defines routes using Astro's
  [file-based routing](https://docs.astro.build/en/basics/astro-pages/). Inspect
  those files for the current set of pages rather than maintaining a second
  route inventory here.
- The About page shows the biography and the portrait. The portrait is the
  original photo with its metadata segments stripped, stored at
  [public/assets/stephane-portrait.jpg](public/assets/stephane-portrait.jpg)
  and served publicly at original quality;
  [public/robots.txt](public/robots.txt) and the page's advisory `noimageindex`
  meta only hint against crawling/indexing the image, with no copy prevention.
- Every build generates the sitemap through the official
  [@astrojs/sitemap integration](https://docs.astro.build/en/guides/integrations-guide/sitemap/),
  configured in [astro.config.mjs](astro.config.mjs) with the production
  `site` URL: `dist/` receives `sitemap-index.xml` plus one URL map listing
  every route once as an absolute URL, without a trailing slash except for
  the root. Builds alone update the sitemap, and
  [public/robots.txt](public/robots.txt) declares
  `Sitemap: https://celticbytes.com/sitemap-index.xml` for crawler
  discovery. After deploying, confirm the host serves the generated XML and
  each route's own content.
- The Contact page links to the public LinkedIn profile while the site's own
  contact functionality is pending.
- The Support page ([src/pages/support.astro](src/pages/support.astro)) is
  the shared place for voluntary contributions to every celticbytes app and
  website, with two build-time modes. Default (no valid hosted payment
  link): no payment is live — a compact preview panel (amount presets 2, 5,
  10, 20, 50 and 100 EUR with 5 suggested, a local-only "other" amount with
  a 2 EUR minimum, and the preview methods card, PayPal and bank transfer)
  under the shared construction ribbon, closed by a single natively disabled
  CTA: no form, no checkout link, no processor branding and no way to pay.
  Preset labels format with `Intl.NumberFormat` (EUR, no fractional digits)
  in the active language, and the radio values remain the seam for a future
  direct integration. The header heart and footer link use the one constant
  in [src/lib/support.ts](src/lib/support.ts) — the clean `/support` route
  plus the internal `client_reference_id` reference (`landing_celticbytes`).
  That reference is a public, non-personal identifier — not a secret and not
  authentication — and the source is read from the current URL only (no
  referrer, cookie or storage), so a later direct visit stays unattributed
  and nothing is persisted. The header heart keeps its pill sizing matched
  to the theme button and the invisible 44x44 px hit target (WCAG 2.5.5).
  Configured mode (`STRIPE_SUPPORT_PAYMENT_LINK` set at build time) replaces
  the whole preview: no ribbon, no simulated amount/method controls, no
  disabled CTA. A localized explanation says the amount and the method are
  chosen on the provider's secure payment page, and one same-tab link —
  reusing the shared `.content-page__cta` wrapper and `.content-page__button`
  pill — opens the hosted checkout with `referrerpolicy="no-referrer"`. The
  static HTML never carries the link: the wrapper starts hidden and the link
  has no href until the page script prepares it automatically from the
  current URL's source; only the visitor's activation navigates, and without
  JavaScript a localized "enable JavaScript" fallback shows instead. The
  provider boundary is [src/lib/support-checkout.ts](src/lib/support-checkout.ts):
  it accepts the configured value only as a bare exact
  `https://buy.stripe.com/<token>` payment-link URL (token: ASCII letters,
  digits, underscore or hyphen; live and `test_` links), fails closed on
  anything missing or malformed — the page keeps the default preview — and
  forwards a valid source as the outgoing `client_reference_id`, omitting it
  otherwise; no incoming amount, method or return-URL parameter ever reaches
  the checkout.
  Provider and activation (optional): a one-time Stripe Payment Link with
  "Customers choose what to pay" — the hosted page collects the amount and
  the method and shows only the methods eligible for the account, so the
  site needs no server, no API key and no dependency. Create the link in EUR
  with the desired suggested and minimum amounts (e.g. 5 EUR suggested,
  2 EUR minimum), test it in Stripe test mode, then set the uncommitted
  `STRIPE_SUPPORT_PAYMENT_LINK` environment variable to the bare link URL
  before building and redeploy the static output. The source reaches the
  Checkout Session as `client_reference_id` (up to 200 ASCII characters),
  available on `checkout.session.completed` and via the API; no dashboard
  analytics, reporting or webhook handling is implemented or promised. An
  external app may link here with its own public reference (e.g.
  `?client_reference_id=example_app`), forwarded verbatim. Never commit
  secrets or account identifiers. Contributions are voluntary and unlock no
  features or perks; the page never promises payment availability, timing
  or taxes.
- The [cb-skills](src/pages/cb-skills.astro) page documents two kinds of
  content: Agent Skills for software development — client-agnostic folders
  built around a `SKILL.md` file, installed with the `npx skills add`
  commands the page shows verbatim (the page documents them; it never
  executes them) — and two coordinated Opencode V2 agent profiles that work
  only as a pair, documented as Markdown files to copy by hand, with a
  caution to check the destination before overwriting anything. Its
  displayed brand is the invariant "Celticbytes skills" (page H1, Software
  menu, browser title, home card and carousel dot; the repository slug
  stays `cb-skills`). The hero states the package is free and open source —
  the two words rendered as real `<strong>` leaves — and that the skills
  work with any environment supporting the Agent Skills format (Opencode,
  GitHub Copilot, Claude Code); the agents section leads with three short
  paragraphs: the pair workflow, a remote-planning/local-execution example
  and the requirement to install both agents. Its home carousel card opts
  out of the screenshot placeholder and paints the vendored
  [Brain Circuit icon by Lucide](https://lucide.dev/icons/brain-circuit)
  (ISC) as a masked accent silhouette; the file lives at
  [public/assets/brain-circuit.svg](public/assets/brain-circuit.svg) with
  its license notice inside. The page mark is a responsive square that the
  drawing fills up to a 250 px cap, scaling down inside narrow containers;
  the home card logo stays 72 px. The README CTA uses its own localized
  label (`cbSkills.readmeLabel`) instead of the shared project label.
  Each skill appears as a card pairing its invariant id with a one-line
  description translated in every language; the list includes
  `improve-llamacpp-config`, which benchmarks candidate llama.cpp
  configurations and recommends the best tested one, applying a live change
  only with explicit approval.
- [src/layouts/Base.astro](src/layouts/Base.astro) provides page metadata, fonts,
  the shared header and footer, and preference initialization. It also owns
  the startup gate: a tiny inline head script arms a one-shot reveal and a
  paired inline rule keeps the body `visibility: hidden` (never
  `display: none`, so initialization can still measure the real layout) until
  the deferred startup modules have run (`DOMContentLoaded`) or a bounded
  ~1800 ms fallback elapses — whichever comes first — so a failing or stalled
  module can never strand the content and the first paint normally shows the
  finished page. The fallback is a safety net, not the normal path: if it
  fires first the page reveals in its static default state (initial language,
  no carousel initialization) and completes once the delayed scripts arrive,
  so a jump is possible in that degraded case only. The gate arms before any
  external resource, because a pending external stylesheet could block a
  script placed after it. Without JavaScript the gate never arms and the
  static page shows immediately with plain CSS. The web fonts load with
  `display=optional` so a late font never swaps in after the reveal. It renders the
  shared skip link as the first tab stop, targeting the main region, the
  browser title and the meta description: non-home routes pass a `titleKey`
  and a typed `descriptionKey` and render "Page | celticbytes" together with
  the page's own summary from `meta.pageDescriptions`, both re-rendered on
  language switch; the home page keeps the localized site title and
  description. The initial HTML always carries the configured initial
  language's metadata; switching language updates title and description
  client-side on the same URL. Translated content has no separate crawlable
  language URLs, so there are no language alternates to declare.
  The shared page grid fills at least the viewport height: the main region
  consumes unused space, while the footer keeps its natural height below the
  content. Long pages scroll normally; the footer is not fixed over them.
- [src/components/](src/components/) contains the shared navigation, brand,
  theme and language controls, and home-page content. On narrow screens the
  Software popover anchors to the whole header, so its open menu starts
  below every header control instead of covering the theme and language
  buttons when the actions wrap onto a row of their own.
- [src/components/Carousel.astro](src/components/Carousel.astro) renders each
  home product carousel as a full-bleed track. The cards always sit centered:
  while every card fits (or there is only one) the track stays static and its
  controls are hidden — centered by CSS auto inline margins from the first
  layout, before the script runs and without JavaScript; once two or more
  cards overflow it glides at a constant speed on a seamless loop, with the
  script's transform owning the anchor position while the track moves. The
  `direction` prop accepts `"left"` or
  `"right"` and only reverses the motion — card, tab and dot order stay
  exactly as authored — and [src/lib/products.ts](src/lib/products.ts) sets
  it per section. The glide pauses while the pointer is over the card
  viewport (the controls below the strip never pause it), while a
  keyboard-visible focus sits on the carousel, when the user toggles it off,
  under `prefers-reduced-motion`, and while the page is hidden; whenever the
  glide is possible, the pause toggle stays reachable so the user can always
  bring the motion back. While the cards overflow, a horizontal pointer or
  touch gesture drags the track (the phase moves opposite to the pointer and
  wraps both ways, suspending the glide); a genuine release resumes it, the
  click a real drag generates never navigates, and taps, clicks and keyboard
  activation pass through untouched, with native vertical scrolling and pinch
  zoom (`touch-action`) left available. Selecting a dot centers its card in
  the viewport; the dots and the pause toggle sit stacked and centered below
  the strip, and keyboard focus on a card the viewport edge clips snaps that
  card fully into view (pointer focus never moves the track); each dot
  carries its card's short product name from `data-carousel-label`. Home
  product screenshots carry their intrinsic `width`/`height` from
  [src/lib/products.ts](src/lib/products.ts), so the lazy `<img>` reserves
  its layout box before it decodes and the card geometry is stable from the
  first layout on.
- [src/components/DevelopmentRibbon.astro](src/components/DevelopmentRibbon.astro)
  is the sole owner of the shared "in development" status design: a flush
  bright-yellow band with dark ink, static diagonal stripe end caps fading
  toward the centered content, and a decorative construction icon left of
  the text — the same visual in both themes, on every surface using it.
  [src/components/ProductCard.astro](src/components/ProductCard.astro) renders
  it as an optional top row: `Products` enables it from the optional
  `ProductEntry.inDevelopment` flag with the shared `products.inDevelopment`
  copy (currently only the Meovies card sets it), and the card keeps the
  ribbon as the last child of the link, so the accessible name still starts
  with the product name and includes the status. The Meovies page reuses the
  same component in standalone mode for its warning above the hero (a
  `role="status"` band with slightly larger body metrics); its localized
  `meovies.warning` copy is unchanged. The icon is the vendored
  [Construction icon by Lucide](https://lucide.dev/icons/construction)
  (ISC) at
  [public/assets/construction.svg](public/assets/construction.svg) with its
  license notice inside, rendered as a plain decorative `<img>` so it needs
  no mask support and no network access. Browser tests cover both surfaces
  in both themes at the desktop and 320 px mobile viewports.
- [src/components/Notice.astro](src/components/Notice.astro) renders a static,
  non-interactive informational notice: a lightly tinted panel with a leading
  accent rule, an optional decorative icon slot and text-only title and
  message. The Ducktor page uses it for the two notices above its download
  section (translation models first, then the alpha note); the alpha notice
  reuses the shared `ducktor.status` note as its message. The OpenAI Use page
  uses it for the two notices on one row beneath its intro (description
  content and logo): compatibility first, then the alpha note to its right.
  The System Resources page uses it for the three notices on one row
  beneath its intro (compatibility, then the alpha note, then a note
  inviting bug reports on GitHub), stacking on narrow screens. The two
  [Opencode](https://opencode.ai/) plugin
  pages and their home cards share the official Opencode logo pair in
  [public/assets/](public/assets/) (one unchanged file per background,
  switched by the site theme), and their interface screenshots live beside
  them. Each plugin page's first paragraph links that brand exactly once,
  and both install sections end with one shared repository CTA rendered by
  [src/components/PluginProjectLink.astro](src/components/PluginProjectLink.astro),
  which accepts an optional localized label override (the cb-skills page
  uses it for its README link).
- [src/components/Tooltip.astro](src/components/Tooltip.astro) is a small
  reusable wrapper that adds a supplemental visual tooltip to an existing
  single control (a native button or link) that already carries its own
  accessible name: the bubble repeats or paraphrases that name and stays
  `aria-hidden`, so it never replaces the control's accessible description
  and the wrapper must not be used for unnamed controls. A mouse hover
  reveals it after a 450 ms delay, keyboard focus shows it immediately,
  moving the pointer onto the bubble keeps it, Escape dismisses it without
  moving focus, and it hides again when neither pointer nor focus remains
  (one bubble is visible at a time); touch taps never stick it open, and
  without JavaScript it stays hidden while the control works unchanged.
  The shared header uses it on the support heart (reusing `nav.support` —
  "support", not "donate", while /support is a preview) and on the theme
  button (`theme.change`, a stable label beside the button's dynamic
  toggle name); any other control can opt in by passing its dictionary key
  and initial text.
- [src/i18n/types.ts](src/i18n/types.ts) defines the translation contract and
  language union. [src/i18n/index.ts](src/i18n/index.ts) registers the dictionaries,
  language metadata and default language. These files are the source of truth
  for supported languages.
- Templates import `i18n` for the initial dictionary; browser code uses `t()` for
  the active language. Mark text-only elements with `data-i18n`, accessible
  labels with `data-i18n-aria-label` and image alt text with `data-i18n-alt`.
  Do not put a text marker around an icon or other nested markup: translation
  replaces the element's text content.
- [src/lib/storage.ts](src/lib/storage.ts) namespaces stored preferences;
  [src/lib/theme.ts](src/lib/theme.ts) manages the theme. Language and theme are
  restored from localStorage in the browser. With no valid stored language
  choice, the browser's preferences select the first supported language: the
  ordered `navigator.languages` list is consulted first, and `navigator.language`
  is used when that list is unavailable or empty. Preferences are matched by
  base language, so different regional Spanish preferences use the site's
  existing Spain Spanish translation, and unsupported or unreadable preferences
  fall back to the default English. Automatic detection is never persisted;
  only an explicit choice is. Without JavaScript, the site uses its configured
  initial language and theme.
- [src/styles/global.scss](src/styles/global.scss) defines the role-based design
  tokens and theme palettes. Components use those tokens rather than literal
  color values. Fonts are configured in the shared layout with local fallbacks.
- [public/flags/](public/flags/) contains self-hosted circular flags from
  [circle-flags](https://kapowaz.github.io/circle-flags/) (MIT). Other shared
  images and icons live in [public/assets/](public/assets/).

## Validation and Documentation

[e2e/site.spec.ts](e2e/site.spec.ts) covers language switching and persistence,
browser language detection with its English fallback, invalid saved language
values, the shared skip link, unique localized page titles and per-page
descriptions, the advisory `noimageindex`, the robots scope and the generated
sitemap, the narrow header's focus order and its Software popover clearing
the header actions at 320 px, FAQ icon preservation and its hash
navigation focusing the target headings, keyboard navigation,
mobile access to Software with its application links, the home product
carousels with their dots, pause toggle, pointer/touch drag, keyboard
focus snapping a clipped card into view and their static centering measured
as real geometry, the startup gate with held, failed and stalled startup
modules — content present but hidden while startup is pending, revealed
centered and stable afterwards in the stored language and theme, the bounded
fallback revealing on time, and the no-JavaScript render — the home product
screenshots reserving their intrinsic dimensions before the lazy images
decode — About navigation, portrait and
biography with the
inline brand, the Ducktor intro and download notices, the OpenAI Use and
System Resources pages (opening paragraphs with their single brand link,
display forms, informational notices, screenshots and install sections with
the shared repository CTA — its command wrapping instead of scrolling on
narrow screens — plus the Opencode logo theme swap on the page and the home
card), the cb-skills page (reached from its home carousel card with the
keyboard, the invariant displayed brand on the card, its dot, the menu entry
and the H1, the two hero paragraphs with their emphasized free/open source
leaves, the verbatim skill and agent id lists in their stable order with a
representative localized description each, the three agents-lead paragraphs,
the verbatim install commands — also checked for wrapping instead of
scrolling on narrow screens — the three agents-note paragraphs with their
two path identifiers and the overwrite caution, the localized README CTA,
the masked Lucide mark following the theme on the page and the home card
(the drawing fills the responsive square up to the 250 px cap and stays
contained at 320 px, the
72 px card logo unchanged), and its Spanish
translation pass with the strong leaves surviving the reload), the contact
page's LinkedIn channel
(the external request is intercepted so no availability is claimed), the
support page (keyboard journey from the footer and the header heart over
the tracked internal href, construction ribbon, amount presets with the
suggested default and the custom "other" amount, the three preview methods
with no initial selection, custom-input visibility and validation, the
single disabled CTA with no form or payment link, skip-link and radio
keyboard order, the no-JavaScript smoke with arbitrary query input, a valid
attribution source with fake checkout parameters never unlocking the
preview build, the Spanish pass with persistence and the 320 px layout in
both themes), the header heart link to it (accessible name,
About → heart → theme tab order, Enter navigation, pill sized to match the
theme button with the 44 px hit target preserved by hit test at 320 px,
focus ring and icon contrast in both themes, Spanish name
persistence), the opt-in "configured Stripe checkout" suite — skipped by
default; build with the synthetic fixture
`https://buy.stripe.com/test_synthetic` via
`STRIPE_SUPPORT_PAYMENT_LINK=https://buy.stripe.com/test_synthetic npm run build`
then run
`STRIPE_SUPPORT_PAYMENT_LINK=https://buy.stripe.com/test_synthetic npm run test:e2e -- --grep 'configured Stripe checkout'`
(external source forwarded verbatim while every other query parameter is
dropped, the 200-character limit, the internal landing entry arming the
tracked reference, invalid/missing sources omitted without reusing a
previous one, a real keyboard CTA navigation intercepted at the synthetic
Stripe origin, the localized copy with persistence, the no-JavaScript
fallback with no payment href, and the 320 px layout in both themes) plus
the fail-closed check run against the exact invalid fixture
`https://buy.stripe.com/test_synthetic?` (same commands with that value:
the gates compare the environment to the fixtures directly, never through
the production validator), the header tooltips on the heart and the theme button (the
450 ms hover delay with quick-leave cancellation, the pointer trip onto the
bubble, immediate keyboard focus with Escape dismissal and blur hiding,
one bubble at a time, touch taps never sticking them open, localization
with persistence and route coverage, and the 320 px containment in both
themes) and footer layout with short, empty and long content.
Extend these tests when changing the corresponding behavior.
[scripts/check-docs.mjs](scripts/check-docs.mjs) checks that all npm scripts are
documented, cited scripts exist and local Markdown link targets in this README
and [AGENTS.md](AGENTS.md) exist. It does not verify external URLs or the meaning
of prose. Review affected descriptions against the implementation as part of
every change; avoid duplicating versions, language lists, routes and palettes.

The repository is hosted on self-managed Forgejo, which remains the source of
truth. The push-mirror destination is
[GitHub](https://github.com/Celtic-Bytes/landing-page). If CI is introduced,
use Forgejo Actions, not GitHub workflows. Agents do not commit or push; that
remains the developer's responsibility. Completed tasks hand off with a
Conventional Commits message; see the [Conventional Commits handoff rule](AGENTS.md#repository-and-commits).
