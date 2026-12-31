# celticbytes - Landing

Mostly static website for [celticbytes](https://celticbytes.com), built with
[Astro](https://docs.astro.build/en/getting-started/), strict TypeScript and
SCSS. One server-rendered endpoint — the contact form API — runs on the
official Node adapter; every other route stays fully static.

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
| `npm run start`        | Run the built production server from `dist/server`            |
| `npm run lint`         | Run ESLint                                                    |
| `npm run format`       | Format repository files with Prettier                         |
| `npm run format:check` | Check formatting without changing files                       |
| `npm run docs:check`   | Check documented npm commands and local Markdown link targets |
| `npm run test:e2e`     | Run Chromium regression tests at desktop and mobile sizes     |
| `npm run verify`       | Run build, lint, format, documentation and browser checks     |
| `npm run astro`        | Forward arguments to the Astro CLI                            |

For code changes, run `npm run verify` before handing off the work.
`npm run start` serves the built output with the official Node adapter and
must follow `npm run build`; `HOST` and `PORT` control the bind address at
runtime (see the build-layout bullet under Architecture). Browser tests
start their own production preview server, configured in
[playwright.config.ts](playwright.config.ts); they do not require a manually
started server. The suite runs that server with every mail variable
explicitly empty — the contact endpoint then fails closed, which is the
state under test — and its real-send tests spawn their own configured
server instance against the synthetic SMTP harness in
[e2e/synthetic-smtp.ts](e2e/synthetic-smtp.ts); no real mail is ever sent
from the tests. Those real-send tests generate throwaway certificates with
the `openssl` CLI, which must be installed. When running `npm run test:e2e` on its own, run `npm run build`
first; `npm run verify` already includes that step. See
[Astro CLI](https://docs.astro.build/en/reference/cli-reference/)
and [Playwright Test](https://playwright.dev/docs/running-tests).

## Dokploy deployment

Use the **Dockerfile** build type with [Dockerfile](Dockerfile) at the
repository root. With the Node adapter, `dist/` contains both public
files and server code. Do not serve it with a static build type or
Railpack's static detection. The image starts Astro's standalone server
as an unprivileged user and serves only `dist/client/` as static files.
Point the existing HTTPS domain at container port `8080`. Use Dokploy's
internal domain routing without publishing the container port on the VPS.

Set the mail variables below only in the application's runtime environment.
Keep them out of build arguments, generated `.env` files and the repository.
Without them, the endpoint declines submissions and LinkedIn stays
available. Before enabling mail, confirm the home page and contact page
load at their normal URLs and `/server/entry.mjs` returns 404.
The Support checkout uses the shipped default payment link when
`STRIPE_SUPPORT_PAYMENT_LINK` is omitted as a build argument. Pass it only
to replace the link (a public checkout URL, not a secret); passing it
explicitly empty or malformed fails closed instead of using the default.

Keep the proxy rules in place across domain changes and redeployments:

- Block unused `/_image` and `/_server-islands` routes. Apply HTTPS-only
  HSTS without subdomains, frame denial, `nosniff`, referrer and permissions
  policies. Astro builds a CSP meta tag with script and style hashes;
  it applies after the tag, not to the earlier static startup gate.
  Keep `frame-ancestors` in an HTTP header. Check browser violations before
  enforcing any additional report-only policy.
- Limit all contact requests before forwarding, including invalid requests:
  cap bodies at 32 KiB and rate-limit by source address. Use the CDN visitor
  header only for connections from verified CDN ranges; keep those ranges
  current and use the socket address for direct traffic. Configure a read
  timeout on the ingress as Node cannot time out uploads buffered upstream.
- Only set `CONTACT_EDGE_RATE_LIMIT=1` at runtime after confirming all
  ingress paths are protected and two independent sources have separate
  budgets (one receives 429 while the other's empty JSON object gets 400).
  This delegates the per-client limit to the proxy. Unset it before
  removing proxy protection. The per-process global limit always applies.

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
  `site` URL: `dist/client/` receives `sitemap-index.xml` plus one URL map
  listing every route once as an absolute URL, without a trailing slash
  except for the root. Builds alone update the sitemap, and
  [public/robots.txt](public/robots.txt) declares
  `Sitemap: https://celticbytes.com/sitemap-index.xml` for crawler
  discovery. After deploying, confirm the host serves the generated XML and
  each route's own content.
- The build output has two halves, produced by the official
  [@astrojs/node adapter](https://docs.astro.build/en/guides/integrations-guide/node/)
  configured in [astro.config.mjs](astro.config.mjs) in standalone mode:
  `dist/client/` holds the fully static site (pages, assets, sitemap and
  robots) and `dist/server/` holds the server-rendered entry
  (`entry.mjs`). `npm run start` runs that entry after `npm run build`;
  the `HOST` and `PORT` environment variables control the bind address and
  port (the standalone defaults bind every interface on port 8080, so a
  deployment sets both explicitly). The only server-rendered route is the
  contact endpoint described below; every other page prerenders to static
  HTML. The runtime mail configuration — variable names only; the values
  belong to the deployment environment and are never committed — is read
  per request from `SMTP_HOST`, `SMTP_PORT` (the endpoint always connects
  with verified implicit TLS — production uses port 465 — and never falls
  back to plaintext or STARTTLS), the `SMTP_USER`/`SMTP_PASSWORD` pair,
  which must both be set, `CONTACT_FROM` and `CONTACT_RECIPIENT`.
  Optionally set `SMTP_CONNECT_HOST` to a private DNS name or IPv4 address
  reachable from the container. This changes only the connection destination;
  `SMTP_HOST` remains the DNS name verified against the TLS certificate.
  Missing required settings or malformed configuration disable sending: the endpoint
  fails closed with a generic 503 instead of guessing defaults or exposing
  infrastructure. Behind a TLS-terminating reverse proxy the endpoint still
  validates same-origin requests — the Origin host is compared without the
  scheme — but forwarded headers are deliberately ignored. By default
  visitors behind the same proxy share its per-client budget. See
  [Dokploy deployment](#dokploy-deployment) for proxy delegation.
- The Contact page ([src/pages/contact.astro](src/pages/contact.astro))
  keeps the public LinkedIn profile as the alternative channel and adds the
  site's own form, which posts JSON to the same-origin `POST /api/contact`
  endpoint implemented in
  [src/pages/api/contact.ts](src/pages/api/contact.ts) and
  [src/lib/server/contact.ts](src/lib/server/contact.ts). The form shows a
  translated panel (email, message and an off-screen honeypot); its two
  fields carry localized placeholder hints — rendered statically in the
  initial language and re-rendered on a language switch, which never
  rewrites a typed value. The message field also carries a live character
  counter under it ("0/2000 characters" format): the page script renders
  "<used>/<maxlength> <unit>" from `contact.messageCountUnit`
  of every registered language, updates it while typing and re-renders it on a
  language switch without touching typed values. Below the limit it is plain
  muted helper text; at maxlength it switches to the `--color-text-limit` role
  token so both themes keep readable contrast (the visible numbers carry the
  meaning — color never alone), and it is not a live region, so typing is not
  announced per keystroke. Without JavaScript no counter can run: the hint
  paragraph falls back to its static localized limit copy inside `<noscript>`
  instead of an empty or stale leaf. The endpoint
  accepts `application/json` only, enforces a 32 KiB body cap and a
  15-second body read deadline (the adapter also caps streams at 64 KiB), rejects
  cross-site submissions, validates the address and the message (2000
  characters after normalization) server-side, throttles the requests that
  pass validation (by default 3 per minute per client, 30 per minute globally,
  sliding windows) and answers with generic error bodies and `no-store`
  caching. No CORS headers are emitted. Rejections that happen before the
  throttle — malformed payloads, cross-site submissions, oversize bodies —
  never consume the application budget, but a request that reaches the SMTP stage
  counts against the limit even when delivery then fails with 503. A 204
  is returned only when the SMTP server accepted the message; the email is
  plain text with the fixed configured sender and recipient, the
  visitor's address only as Reply-To, a fixed subject, implicit TLS with
  verified certificates on every configured port, mandatory SMTP
  credentials and no attachment, file or URL resolution. The form script
  arms the submit button — it starts disabled — and reports sending,
  success, throttled, invalid and failed states in the active language
  through a polite live region. While the request is in flight the fields
  are read-only, so a successful send cannot discard edits typed
  mid-flight; they become editable again on completion, failures included.
  The script clears the inputs only on acceptance, and without JavaScript
  the button stays disabled beside a localized note pointing at LinkedIn.
  Nothing the visitor types is persisted or logged.
- The Support page ([src/pages/support.astro](src/pages/support.astro)) is
  the shared voluntary-contribution page for every celticbytes app and
  website, via a hosted Stripe Payment Link. The default build uses
  `DEFAULT_SUPPORT_PAYMENT_LINK` in
  [src/lib/support-checkout.ts](src/lib/support-checkout.ts);
  `STRIPE_SUPPORT_PAYMENT_LINK` at build time is an explicit override only.
  An explicit empty or malformed override fails closed: the existing prose
  (title, introduction, voluntary statement) still renders, but the payment
  area shows only the construction ribbon — no CTA, checkout intro,
  payment-data notice, amount or method choices, or no-JavaScript fallback.
  In a valid build the payment area shows `support.checkoutIntro` (ending
  with the sentence that the payment link opens in a new tab), the
  `support.notices.paymentData` notice (the shared `Notice` panel, stating
  that the visitor proceeds to a secure hosted payment page and that this
  website does not receive or store payment information) and one branded
  new-tab CTA.
  The CTA is a text-only checkout link showing only the localized label
  `support.contribute` (e.g. "Click here to support us", "Clic aquí para
  apoyarnos"), opened with
  `target="_blank"` and `rel="noopener noreferrer"` like the
  plugin/project links: an accent-gold pill from the same role tokens as
  the other CTA pills in [src/styles/global.scss](src/styles/global.scss).
  The link carries no
  aria-label: its accessible name is its visible label, and its
  accessible description is the visible checkout intro paragraph (its id
  is referenced through `aria-describedby`) — the CTA carries no tooltip.
  The new tab cannot break attribution:
  the source rides on the armed destination URL itself
  (`client_reference_id`), never on the opener or the referrer.
  Between the CTA and the cat, a handwritten thank-you artwork (`support.thanks`,
  e.g. "Thank you very much") writes itself once:
  [src/components/SupportThanks.astro](src/components/SupportThanks.astro)
  inlines all five localized SVGs as build-time static files and shows
  the one for the active language; when the artwork scrolls into view, a
  masked pen-stroke reveal animates the filled outlines in writing order
  (~1.9 s) and lifts the mask at the end, so the final state is always
  the complete phrase — it never loops and never stays blank or masked.
  Exactly one language item is visible at a time, kept in sync with the
  active language (including a restart on language switch). The CSS
  defaults to the finished, visible, unmasked phrase and gates every
  motion style behind `@supports (animation-name: …)` plus
  `prefers-reduced-motion: no-preference`, so browsers without CSS
  animation support — and the reduced-motion preference, including when
  it is toggled mid-writing — always see the static complete phrase.
  The artwork itself is aria-hidden decoration: its accessible name is
  the wrapper's `support.thanks` phrase.
  Provenance: the paired assets `src/assets/support-thanks/{code}.svg`
  (one per language, plus the Pacifico SIL OFL 1.1 notice shipped as
  `pacifico-OFL.txt`) are build-only generated handwriting files; the
  site never loads any prototype or generator at runtime. Each SVG draws
  exactly its language's `support.thanks` phrase. The e2e pins
  (`PINNED_SUPPORT_THANKS` in [e2e/site.spec.ts](e2e/site.spec.ts))
  guard that copy, not the curve geometry: when a phrase or the artwork
  changes, replace the whole paired set in the same change and verify it
  visually in every language (desktop and 320 px, both themes) before
  merging — the pins alone cannot detect mismatched curves. A decorative
  [thank-you cat](public/assets/support-cat.svg) sits below the checkout
  controls and shares their visibility. The link is
  hidden and href-less until JS arms it from the current URL's source
  (`referrerpolicy="no-referrer"`); without JS, a localized fallback shows
  instead. Header/footer links use the one `LANDING_SUPPORT_HREF` constant
  in [src/lib/support.ts](src/lib/support.ts) (public
  `client_reference_id=landing_celticbytes`, read from the current URL
  only, never stored). The provider boundary accepts only a bare
  `https://buy.stripe.com/<token>` URL, forwards a valid source verbatim
  and drops every other query parameter; amount and method are chosen on
  the hosted page, so the site needs no server, API key, or dependency.
  To replace the default link (optional): create a one-time Stripe Payment
  Link (“Customers choose what to pay”, EUR, e.g. 5 EUR suggested / 2 EUR
  minimum), test it in test mode, set
  `STRIPE_SUPPORT_PAYMENT_LINK` to its bare URL before building, and
  redeploy. The source reaches the Checkout Session as
  `client_reference_id` (≤200 ASCII characters, on
  `checkout.session.completed`); no dashboard reporting or webhooks are
  implemented. Contributions unlock no features or perks, and the page
  promises no availability, timing, or taxes.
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
  the home card logo stays 72 px. The source link opens the repository root.
  Each skill appears as a card pairing its invariant id with a one-line
  description translated in every language; the list includes
  `cb-app-screenshots`, which frames real captures locally and checks the
  interface pixel by pixel, and `cb-improve-llamacpp-config`, which benchmarks candidate llama.cpp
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
  [BackToTop](src/components/BackToTop.astro) appears in the right margin
  after scrolling down. Its ring tracks page progress. The button returns
  focus to the main region and uses the site's reduced-motion preference.
  Ducktor centers its download heading and compact source link. OpenAI Use,
  System Resources and CB Skills center their installation instructions and links.
- [src/components/](src/components/) contains the shared navigation, brand,
  theme and language controls, and home-page content. On narrow screens the
  Software popover anchors to the whole header, so its open menu starts
  below every header control instead of covering the theme and language
  buttons when the actions wrap onto a row of their own.
- [src/components/Carousel.astro](src/components/Carousel.astro) renders each
  home product carousel at full width. The back-to-top button stays clickable
  at 35% opacity where it overlaps a card row on mobile and desktop. Hover,
  press, keyboard focus and forced colors restore full opacity.
  Overflowing tracks fade at both edges, outside the
  centered card. The fade stays visible during and after a drag. It turns
  off for keyboard-visible card focus and in forced colors mode.
  The cards always sit centered:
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
  rule, an optional decorative icon slot and text-only title and message. Its
  `variant` prop only recolors the rule, icon and tint (the text keeps the
  normal text color): `default` (accent), `info` (blue), `success` (green),
  `warning` (orange) and `danger` (red), from the `--color-notice-*` tokens
  in [src/styles/global.scss](src/styles/global.scss). The Support page uses
  it for the single payment-data notice below its checkout intro (valid
  builds only) in the green `success` variant. The Ducktor page uses it for the two notices above its download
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
  which uses the active theme's accent color. Ducktor and cb-skills use
  the same button. All four pages share the localized “View the source
  code” label (`pluginLinks.project`).
- [src/components/Tooltip.astro](src/components/Tooltip.astro) adds a
  supplemental visual tooltip to an existing single control that already
  has its own accessible name: the bubble stays `aria-hidden` (and hidden
  without JavaScript), never the control's accessible description. Hover
  shows after 450 ms, keyboard focus
  immediately, the pointer may move onto the bubble, Escape dismisses
  without moving focus, one bubble is active at a time, and touch taps do
  not stick. Only the header uses it, on the support heart and the theme
  button; the support checkout CTA carries no tooltip — its accessible
  description is the visible checkout intro paragraph referenced through
  `aria-describedby`.
- [src/i18n/types.ts](src/i18n/types.ts) defines the translation contract and
  language union. [src/i18n/index.ts](src/i18n/index.ts) registers the dictionaries,
  language metadata and default language. These files are the source of truth
  for supported languages.
- Templates import `i18n` for the initial dictionary; browser code uses `t()` for
  the active language. Mark text-only elements with `data-i18n`, accessible
  labels with `data-i18n-aria-label`, image alt text with `data-i18n-alt` and
  form-field hints with `data-i18n-placeholder`: the static render already
  carries the initial-language copy, and the marker only rewrites the
  `placeholder` attribute, so a language switch never touches a typed value.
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
two path identifiers and the overwrite caution, the localized source link,
the masked Lucide mark following the theme on the page and the home card
(the drawing fills the responsive square up to the 250 px cap and stays
contained at 320 px, the
72 px card logo unchanged), and its Spanish
translation pass with the strong leaves surviving the reload), the contact
page (the LinkedIn channel with its external request intercepted so no
availability is claimed, the form's armed state, its no-JavaScript note,
the localized placeholder hints — the default-language static render, the
Spanish persistence after reload and the language-switch re-render leaving
the typed values untouched — the tab order that skips the honeypot, the
44 px targets without horizontal
overflow, both themes measured through the role tokens, the throttled-network
reveal with the cache disabled and the mocked delivery outcomes — sending
state with the fields locked read-only until completion, failure preserving
the inputs, throttled status, language-switch re-render and success clearing
the form; the message character counter — its initial zero in the active
language, the keyboard transition to maxlength with the overflow keystroke
blocked, muted below limit versus the `--color-text-limit` warning color
measured through role tokens and contrast-checked against the panel surface in
both themes, reset back to zero on acceptance and retention after failure —
plus no stale or visible counters without JavaScript), the contact endpoint against the real route with the mail configuration empty (404 for non-POST methods, 415
for non-JSON content types including multipart form posts, the generic 400
for every malformed payload, the 32 KiB cap with and without a declared
Content-Length, 403 for cross-site submissions and the fail-closed 503 with
rejected traffic never consuming the throttle budget), the real-send tests
against a configured server instance and the synthetic SMTP harness (fixed
envelope and subject, the visitor only as Reply-To (a plus-tagged
sub-domain address submitted through the real form), plain text only,
control-character normalization, the 2000-character boundary, the per-client
throttle, the 503 on delivery failure, the 503 without any transport send
when SMTP credentials are missing, and the authenticated delivery of every
captured message) plus a scan proving the built output carries no synthetic
contact data, the support page (keyboard journey from the footer and the header heart over
the tracked internal href, the branded Stripe checkout CTA as a text-only
link showing the exact localized label pinned per language (accessible
name = the label), accessible description taken from the visible
checkout intro with the new-tab warning pinned, the no-tooltip regression
around the CTA (the header tooltips keep working), the hoverless touch
context check, the 44 px target, the CTA label, accessible name,
payment-data notice copy and header heart tooltip text/accessible name
iterated over every language at the project viewports and at 320 px
(German also rechecked in the light theme at 320 px), Spanish persistence and the
320 px layout in both themes, the no-JavaScript fallback with no payment href and arbitrary
query input never forwarding anything but a valid attribution source), the
header heart link to it (accessible name, About → heart → theme tab order,
Enter navigation, pill sized to match the theme button with the 44 px hit
target preserved by hit test at 320 px, focus ring and icon contrast in
both themes, Spanish name persistence), the "configured Stripe checkout"
suite — runs normally against the shipped default link; build with the
synthetic fixture
`https://buy.stripe.com/test_synthetic` via
`STRIPE_SUPPORT_PAYMENT_LINK=https://buy.stripe.com/test_synthetic npm run build`
then run
`STRIPE_SUPPORT_PAYMENT_LINK=https://buy.stripe.com/test_synthetic npm run test:e2e -- --grep 'configured Stripe checkout'`
to exercise the override path (external source forwarded verbatim while
every other query parameter is dropped, the 200-character limit, the
internal landing entry arming the tracked reference, invalid/missing
sources omitted without reusing a previous one, a real CTA activation
(keyboard and pointer) opening the checkout in a new tab — intercepted at
every Stripe host with the originating tab kept on /support — the localized copy with
persistence, the no-JavaScript fallback with no payment href, and the
320 px layout in both themes) plus the fail-closed check run against the
exact invalid fixture `https://buy.stripe.com/test_synthetic?` (same
commands with that value: the payment area shows only the warning and no checkout
element exists), the header tooltips on the heart and the theme button
(the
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
