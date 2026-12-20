# Project Instructions

Mostly static Astro site with strict TypeScript and SCSS and one server-rendered contact endpoint. Use npm only.

## Sources of Truth

- [README.md](README.md) owns setup, command descriptions and the architecture overview. Link to it instead of copying its inventories here.
- [package.json](package.json) owns scripts, runtime requirements and dependencies; the lockfile owns resolved versions.
- [src/pages/](src/pages/) owns routes and their current content. Inspect pages rather than assuming a page is still a placeholder.
- [src/pages/api/](src/pages/api/) and [src/lib/server/](src/lib/server/) own the server-rendered contact endpoint. The runtime mail configuration they read comes from environment variables documented in [README.md](README.md) by name only; never commit configuration values and keep request content, credentials and configuration out of logs, responses and errors.
- [src/i18n/types.ts](src/i18n/types.ts) owns the translation contract and language union. [src/i18n/index.ts](src/i18n/index.ts) owns registered languages and the default language. Do not duplicate language lists in documentation.
- [src/styles/global.scss](src/styles/global.scss) owns palette values and theme tokens. Do not copy color values into documentation.
- If these instructions disagree with the repository, report the mismatch and reconcile the affected documentation in the same change. Do not silently restore obsolete behavior to match an old description.

## Documentation Maintenance

- Before editing, identify which documented behavior the change affects. Documentation is part of the change, not a separate optional cleanup.
- When scripts, dependencies or runtime requirements change, update the README setup or commands as needed.
- When routes, navigation or page content change, check the README overview, links and browser tests. Remove any placeholder note that the change resolves.
- When i18n, themes, assets or architecture change, update the relevant guidance here and in the README. Change instructions only when the actual conventions change; do not add a running change log.
- Before finishing, inspect the changed-file list and relevant diff. Check each affected statement against the implementation, including previous edits in the working tree. Preserve unrelated user changes.
- Run `npm run docs:check` to catch undefined or undocumented npm commands and missing local Markdown link targets. It does not validate prose, external URLs or every aspect of behavior; a semantic review is still required.
- In the final response, state what documentation changed, or why no documentation update was needed, and report validation results and any remaining limitations.

## Validation

- See [README.md](README.md#commands) for all commands. Use `npm run verify` for code changes: types, production build, lint, formatting, documentation checks and browser tests must pass.
- For documentation-only changes, run `npm run docs:check` and `npm run format:check`.
- Browser tests live in [e2e/site.spec.ts](e2e/site.spec.ts); server and viewport settings live in [playwright.config.ts](playwright.config.ts). Extend existing tests when changing interactions rather than adding parallel test infrastructure.
- Changes to controls or i18n require checks for keyboard handling, accessible names, persistence, nested icons and mobile access. Compilation alone does not prove those behaviors.
- If a check cannot run, explain the blocker and what remains unverified. Never claim a check passed without running it.
- The Astro dev toolbar is development tooling, not part of the site. Do not try to fix or remove it as a site defect.
- The browser suite runs the preview server with every mail variable explicitly empty, so the contact endpoint is exercised in its fail-closed state; its real-send tests spawn their own configured server instance against the synthetic SMTP harness in [e2e/synthetic-smtp.ts](e2e/synthetic-smtp.ts) (throwaway certificates generated at runtime with the `openssl` CLI in a temp directory; synthetic SMTP credentials injected explicitly, never inherited from the environment). Tests must never send real mail or reuse a developer's SMTP configuration.

## Server Endpoint and Contact Form

- The site is mostly static: the only server-rendered route is `POST /api/contact` ([src/pages/api/contact.ts](src/pages/api/contact.ts) delegating to [src/lib/server/contact.ts](src/lib/server/contact.ts)), served by the [@astrojs/node](https://docs.astro.build/en/guides/integrations-guide/node/) adapter in standalone mode. Everything else prerenders to `dist/client/`; the server entry is `dist/server/entry.mjs`, started with `npm run start` after `npm run build`. The README owns the build layout, the runtime variable names and the deployment/proxy caveats — keep it in sync instead of restating them here.
- Preserve the endpoint's security contract on every change: JSON-only content type, the Origin-host same-origin check, the hard body cap, server-side validation of every field, the throttle before any SMTP work, generic error bodies with `no-store`, no CORS headers, verified implicit TLS on every configured port with certificate validation never disabled, mandatory SMTP credentials (both username and password required, no unauthenticated relay), and a fixed envelope where the visitor's address is only a Reply-To target. The message is plain text only.
- The contact form in [src/pages/contact.astro](src/pages/contact.astro) posts JSON to the endpoint; its status copy lives in the `contact.*` dictionary keys like all user-facing copy. Keep the no-JavaScript path meaningful: the submit button starts disabled, the localized `<noscript>` note explains the alternative, and the LinkedIn link works without any script.
- Keep the application-wide throttle active even when the per-client limit is delegated to the proxy. Follow the [deployment checks](README.md#dokploy-deployment) before enabling delegation. Never trust visitor-supplied forwarding headers in the application.
- Nothing the visitor submits is persisted or logged. Real SMTP credentials belong only in the deployment environment.

## Repository and Commits

- The repository is hosted on self-managed Forgejo, which remains the source of truth for the project and its tracking. GitHub is a planned push mirror; see [README.md](README.md#validation-and-documentation) for the destination. If CI is added, use Forgejo Actions under `.gitea/workflows/`; do not create GitHub workflows.
- Commits and pushes are exclusively the human developer's responsibility. Agents must never run `git commit` or `git push`. Leave changes in the working tree.
- When handing off a completed task that changes the repository, include a copy-ready Conventional Commit message: `<type>(<scope>): <description>`.

## Sensitive Data

- Use public or demo data and synthetic examples everywhere in the repository: screenshots, fixtures, tests and documentation must not contain non-public personal data, credentials, passwords, private identifiers or infrastructure details. Content published on purpose, such as the About biography and portrait and the public LinkedIn profile, is allowed.
- Keep secrets out of the repository, public assets and Git history, including generated outputs and local files inside the project. Real secrets belong in an external secret store or in local configuration outside the project; never write them to code, docs, commits, logs or reports.
- Before sharing changes, check staged and new files and assets for disclosures; if you find one, report only its location and category.

## i18n and Accessibility

- User-facing copy belongs in the language dictionaries, never hardcoded in components. Business identifiers such as brand names (for example `celticbytes`) are not translated. Documentation and code comments are in English.
- Templates import `i18n` from the central service for the initial dictionary selected by `DEFAULT_LANGUAGE`; the HTML `lang` uses that same constant. Do not import a specific language dictionary into components or pages.
- Browser code uses `t()` for the current language. `initI18n()` restores the stored choice or, when none is valid, detects the browser language (English fallback; detection is not persisted); `setLanguage()` applies and persists a manual choice. `i18n` is the initial dictionary, not a reactive object.
- Add translation keys to `Translations` and every registered dictionary. Use `data-i18n="section.key"` for text, `data-i18n-aria-label="section.key"` for accessible labels, `data-i18n-alt="section.key"` for image alt text (decorative empty alts carry no marker) and `data-i18n-placeholder="section.key"` for form-field placeholder hints. The placeholder marker is attribute-only: render the static copy from the initial `i18n` dictionary like the other markers, and a language switch rewrites only the `placeholder` attribute, never a typed value or text content.
- The home product carousels are composed of reusable pieces: [src/components/Carousel.astro](src/components/Carousel.astro) (generic slider) and [src/components/ProductCard.astro](src/components/ProductCard.astro) (copy-agnostic card: every visible string is a prop; the link carries no `aria-label` — its accessible name comes from the visible text — and `data-carousel-label` holds the short product name for the dots). [src/components/Products.astro](src/components/Products.astro) only composes them. The structure (apps per carousel, glide direction `left`/`right`, links, assets) lives in [src/lib/products.ts](src/lib/products.ts); the copy lives under the `products.*` dictionary keys. Adding a product means adding its id to the `ProductId` union and a tagline in every dictionary. The optional `ProductEntry.inDevelopment` flag renders the card's top status row: `Products` passes the shared `products.inDevelopment` copy to `ProductCard`'s `developmentStatus` prop (currently only Meovies sets it). The shared [src/components/DevelopmentRibbon.astro](src/components/DevelopmentRibbon.astro) owns the ribbon visuals (icon, stripes, colors) for both the card row and standalone page notices — the Meovies page warning reuses it with its local `meovies.warning` key — so restyle through that component instead of per-surface duplicates. [README.md](README.md) owns the full carousel behavior overview (glide, pause conditions, drag, focus and controls) — keep it in sync instead of restating behavior here. Changes must preserve keyboard operation, pointer/touch drag and the other input alternatives, and the dots' accessible labeling.
- `data-i18n` replaces text content. Put it on a text-only element, not a parent containing icons, links or other markup.
- Keep FAQ group IDs stable across dictionaries, and preserve the same group and question ordering because translation paths use array indexes.
- To add a language, update the union, create a dictionary satisfying `Translations`, register it in the service and add its self-hosted flag. See the [circle-flags gallery](https://kapowaz.github.io/circle-flags/) (MIT); do not use Unicode flag emoji because they do not render reliably on Windows Chromium.
- Preserve the language listbox semantics, selection state, focus handling and arrows/Home/End/Enter/Escape/Tab support. Preserve Software dropdown keyboard support and `aria-expanded`, including Escape from its button and links.
- Keep navigation destinations available on mobile; never hide the only access to a page without providing an alternative.

## Styling and Assets

- The shared page shell owns viewport height. Keep the footer in normal flow and let the main region fill unused space; avoid fixed footers and per-page viewport heights that ignore the header and footer.
- Build new site pages with [src/layouts/Base.astro](src/layouts/Base.astro) so they inherit the shared startup behavior. Keep the bounded reveal in that layout and keep each page readable without JavaScript. Use CSS for the initial layout, including static carousel centering, so JavaScript does not have to reposition elements when it starts.
- Reserve space for images and other media before they load: provide intrinsic `width` and `height` for images, or use CSS `aspect-ratio` when the container owns the layout. Keep lazy loading for offscreen media. When adding a page or a component that affects layout, check its initial render at mobile and desktop widths with the cache disabled and a throttled connection.
- Use scoped `<style lang="scss">`, BEM classes and role-based tokens (`var(--color-*)`, `var(--font-*)`). Literal theme values belong only in the global token definitions.
- Theme behavior lives in [src/lib/theme.ts](src/lib/theme.ts); persistence uses [src/lib/storage.ts](src/lib/storage.ts). Restore preferences through the existing services, not separate component state.
- The logo and Lucide theme images use CSS inversion for the opposite theme. Check both themes when modifying their assets or styles.
- The home hero shows the logo mark in the accent color by masking [public/assets/celticbytes-logo.svg](public/assets/celticbytes-logo.svg) onto an element with a `var(--color-accent)` background. That color is scoped to that position only: the file stays a white silhouette and the header logo keeps its inversion treatment.
- The favicon duplicates the logo mark paths. Keep [public/favicon.svg](public/favicon.svg) and [public/assets/celticbytes-logo.svg](public/assets/celticbytes-logo.svg) in sync when the mark changes.
- Localized assets paired with dictionary copy (currently the /support handwritten thank-you: one SVG per language in `src/assets/support-thanks/`, each writing exactly its language's `support.thanks` phrase) must stay aligned with the copy: regenerate the paired set from the approved source, ship the font license next to the assets, and pin the phrases in the e2e suite so a drift fails the tests. [README.md](README.md) owns the provenance and the alignment rule.
- Fonts are configured in [src/layouts/Base.astro](src/layouts/Base.astro). External fonts require network access; preserve fallbacks. They load with `display=optional` so a late font never swaps in after the startup gate reveals the page.

## Implementation Rules

- The user is a beginner with Astro. Warn them before implementing a request that introduces problems or conflicts with project conventions, explain why plainly and let them decide.
- Before non-trivial Astro API, routing or configuration decisions, consult the official current documentation through `Astro_docs` when available. Otherwise use the [official Astro documentation](https://docs.astro.build/en/getting-started/) and report any access limitation; do not invent unavailable MCP tools.
- Prefer TypeScript and avoid unjustified `any`. Use `unknown` for unvalidated data and narrow it before use.
- Keep dependencies minimal and prefer MIT or Apache-2.0 licenses. Run `npm audit` before adding dependencies and check the installation audit afterwards.
- Reuse existing services, components and tests. Avoid unrelated refactors, duplicate documentation and unnecessary files.
