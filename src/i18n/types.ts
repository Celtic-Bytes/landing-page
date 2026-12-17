// The single shared shape every language file must satisfy.
// Adding a key here makes the build fail until every language file provides it.
export type Language = "en" | "es" | "fr" | "it" | "de";

export interface Translations {
  meta: {
    /** Site title, kept as the home page's browser title. */
    title: string;
    /** Site description, kept as the home page's meta description. */
    description: string;
    /**
     * One concise, distinct meta description per non-home page, keyed by
     * page. Routes declare their key through Base.astro's `descriptionKey`
     * prop; the home page keeps `description`. Every claim must stay
     * traceable to the page's own content.
     */
    pageDescriptions: {
      about: string;
      contact: string;
      faq: string;
      meovies: string;
      ducktor: string;
      openaiUse: string;
      systemResources: string;
      cbSkills: string;
      support: string;
    };
  };
  nav: {
    home: string;
    main: string;
    language: string;
    software: string;
    meovies: string;
    ducktor: string;
    /**
     * Accessible label of the icon-only heart link in the shared header:
     * it must name the destination's purpose so the link works without a
     * visible text label (WCAG 4.1.2 / 2.4.6).
     */
    support: string;
  };
  /** Bypass blocks (WCAG 2.4.1): the link that skips past the header. */
  skip: {
    /** Visible text of the "skip to main content" link. */
    target: string;
  };
  hero: {
    title: string;
    lead: string;
  };
  /** Home page product carousels; the structure lives in src/lib/products.ts. */
  products: {
    /** Heading of the "free with ads" carousel. */
    adsTitle: string;
    /** Heading of the "free, open source and ad-free" carousel. */
    ossTitle: string;
    /** Badge label: free of charge. */
    free: string;
    /** Badge label: funded by advertising. */
    withAds: string;
    /** Badge label: open source. */
    openSource: string;
    /** Badge label: software for developers. */
    forDevelopers: string;
    /** Status ribbon label: product under active development (rendered by
     * ProductCard's optional `developmentStatus`, not as a badge). */
    inDevelopment: string;
    /** Link text on every product card. */
    seeDetails: string;
    /** Placeholder shown on cards that have no screenshot yet. */
    noScreenshot: string;
    /** Accessible label of the dots group of a carousel. */
    dotsAria: string;
    /** Visible label of the carousel's explicit pause toggle. */
    pauseLabel: string;
    /** Short taglines shown on the home page cards, keyed by product id. */
    meovies: { tagline: string };
    ducktor: { tagline: string };
    openaiUse: { tagline: string };
    systemResources: { tagline: string };
    cbSkills: { tagline: string };
  };
  meovies: {
    title: string;
    /**
     * Segments of the opening sentence, rendered in order. `free` and
     * `noTelemetry` are wrapped in `<strong>` for emphasis.
     */
    description: {
      lead: string;
      free: string;
      mid: string;
      noTelemetry: string;
      tail: string;
    };
    /** Eye-catching banner at the top of the page while Meovies is under construction. */
    warning: string;
    /** Short note about the current state and supported platforms. */
    status: string;
    /** Heading of the download section. */
    downloadTitle: string;
    /** Label shown in the download section while no build is available. */
    unavailable: string;
    /** Explanation shown next to the "unavailable" label. */
    unavailableText: string;
    features: { title: string; text: string }[];
  };
  ducktor: {
    title: string;
    /**
     * Segments of the opening paragraphs, rendered in order. `free`,
     * `openSource` and `offline` are wrapped in `<strong>` for emphasis;
     * the other segments connect the emphasized words.
     */
    description: {
      /** First paragraph: what Ducktor is. */
      intro: string;
      /** Second paragraph, around the three emphasized words. */
      freeLead: string;
      free: string;
      joinerFree: string;
      openSource: string;
      mid: string;
      offline: string;
      tail: string;
      /** Sentence introducing the short list of extra features. */
      featuresLead: string;
      /** Short examples of extra features, in stable display order. */
      examples: string[];
      /** Final paragraph of the intro block. */
      closing: string;
    };
    /**
     * Visible captions under the app screenshots, in stable display order
     * (Translator tab, then Spelling tab).
     */
    screenshots: string[];
    /** Small note under the screenshots: they may be slightly outdated. */
    screenshotDisclaimer: string;
    /** Heading of the download section. */
    downloadTitle: string;
    /**
     * One entry per platform, in stable display order (Linux, Windows,
     * macOS). `packages` lists every downloadable package of the current
     * release for that platform.
     */
    platforms: {
      name: string;
      packages: {
        /** Visible button label: file extension, plus "(portable)" when it applies. */
        label: string;
        /** Accessible name of the button. */
        ariaLabel: string;
      }[];
    }[];
    source: string;
    features: { title: string; text: string }[];
    /** Short note about the current state and supported platforms. */
    status: string;
    /**
     * The two informational notices shown directly above the download
     * section, in stable display order (translation models, then alpha).
     * The alpha notice reuses `status` as its message.
     */
    notices: {
      /** Notice: translation quality depends on the downloaded models. */
      models: { title: string; text: string };
      /** Notice: the application is still in alpha. */
      alpha: { title: string };
    };
  };
  /**
   * Shared labels used by both plugin pages. `opencode` is the invariant
   * brand label of the single brand link in each page intro; `project` is
   * the label of the single GitHub repository CTA in each install section.
   */
  pluginLinks: {
    /** Invariant brand label of the brand link: "Opencode". */
    opencode: string;
    /** Visible label of the plugin repository link. */
    project: string;
  };
  /**
   * OpenAI Use (Opencode plugin) page. The screenshots show the official
   * Opencode UI, so the captions stay descriptive and avoid product claims
   * beyond the plugin's README.
   */
  openaiUse: {
    title: string;
    /**
     * Segments of the opening block, rendered in order: three paragraphs
     * and a list of the three display modes. `intro.name`, `license.free`
     * and `license.openSource` are wrapped in `<strong>` for emphasis; the
     * other fragments connect them, keeping spaces and punctuation stable.
     */
    description: {
      /**
       * First paragraph: what the plugin is, around the emphasized name
       * and the single brand link.
       */
      intro: {
        /** Emphasized product name, wrapped in `<strong>`. */
        name: string;
        /** Text-only segment before the linked brand word. */
        beforeOpencode: string;
        /** Text-only segment after the linked brand word. */
        afterOpencode: string;
      };
      /** Second paragraph, around the two emphasized words. */
      license: {
        /** Text before the first emphasized word. */
        lead: string;
        /** First emphasized word (free), wrapped in `<strong>`. */
        free: string;
        /** Text between the emphasized words. */
        joiner: string;
        /** Second emphasized word (open source), wrapped in `<strong>`. */
        openSource: string;
        /** Closing punctuation after the emphasized words. */
        rest: string;
      };
      /** Third paragraph: introduces the list of display modes. */
      modesLead: string;
      /** The three display modes, in stable display order. */
      modes: {
        /** Full screen: the data with a progress bar in the sidebar panel. */
        fullscreen: string;
        /** Condensed: the data above the composer when the sidebar is hidden. */
        condensed: string;
        /**
         * Command mode, split before and after the inline `/openai-use`
         * command, which is rendered as real code and never translated.
         */
        command: { before: string; after: string };
      };
    };
    /**
     * The two informational notices shown beneath the description, in
     * stable display order (compatibility first, then alpha).
     */
    notices: {
      /** Notice: the minimum required Opencode version. */
      compatibility: { title: string; text: string };
      /** Notice: the plugin is still in alpha. */
      alpha: { title: string; text: string };
    };
    /**
     * Visible captions under the screenshots, in stable display order
     * (session sidebar, condensed window, /openai-use usage window).
     */
    screenshots: string[];
    /**
     * Short note next to the first (sidebar) screenshot: what the sidebar
     * shows and how its display language is chosen.
     */
    sidebarNote: string;
    /** Small note under the screenshots: they may be slightly outdated. */
    screenshotDisclaimer: string;
    features: { title: string; text: string }[];
    /** Heading of the install section. */
    installTitle: string;
    /** Short explanation shown above the install command. */
    installLead: string;
  };
  /**
   * System Resources (Opencode plugin) page. The screenshots show the
   * official Opencode terminal interface, so the captions stay descriptive
   * and avoid product claims beyond the plugin's README.
   */
  systemResources: {
    /**
     * Full page title, used in the nav menu, as the page H1 and on the
     * home card; it embeds the invariant brand suffix "(Opencode Plugin)".
     */
    title: string;
    /**
     * Segments of the opening block, rendered in order: two paragraphs
     * and a list of the two display forms. `intro.name`, `license.free`
     * and `license.openSource` are wrapped in `<strong>` for emphasis;
     * the other fragments connect them, keeping spaces and punctuation
     * stable.
     */
    description: {
      /**
       * First paragraph: what the plugin is, around the emphasized name
       * and the single brand link.
       */
      intro: {
        /** Emphasized product name, wrapped in `<strong>`. */
        name: string;
        /** Text-only segment before the linked brand word. */
        beforeOpencode: string;
        /** Text-only segment after the linked brand word. */
        afterOpencode: string;
      };
      /** Second paragraph, around the two emphasized words. */
      license: {
        /** Text before the first emphasized word. */
        lead: string;
        /** First emphasized word (free), wrapped in `<strong>`. */
        free: string;
        /** Text between the emphasized words. */
        joiner: string;
        /** Second emphasized word (open source), wrapped in `<strong>`. */
        openSource: string;
        /** Closing punctuation after the emphasized words. */
        rest: string;
      };
      /** Paragraph introducing the list of display forms. */
      displayLead: string;
      /** The two display forms, in stable display order. */
      displays: {
        /** Sidebar panel: wide terminals. */
        sidebar: string;
        /** Compact line: narrow terminals with the sidebar hidden. */
        condensed: string;
      };
    };
    /**
     * The informational notices beneath the description, in stable display
     * order (compatibility, then alpha, then bug reports), shown side by
     * side on one row.
     */
    notices: {
      /** Notice: the plugin renders in the Opencode terminal interface only. */
      compatibility: { title: string; text: string };
      /** Notice: the plugin is still in alpha. */
      alpha: { title: string; text: string };
      /** Notice: bugs are possible across hardware; report them on GitHub. */
      bugs: { title: string; text: string };
    };
    /**
     * Visible captions under the screenshots, in stable display order
     * (sidebar panel, then compact line).
     */
    screenshots: string[];
    features: { title: string; text: string }[];
    /** Heading of the install section. */
    installTitle: string;
    /** Short explanation shown above the install command. */
    installLead: string;
    /**
     * Note about applying the installation, split before and after the
     * inline `/reload` command, which is rendered as real code and never
     * translated.
     */
    reloadNote: { before: string; after: string };
  };
  /**
   * cb-skills page: the portable Agent Skills package and its two Opencode
   * agent definitions. Skill and agent ids, shell commands and filesystem
   * paths are verbatim identifiers rendered by the page and never
   * translated; every surrounding visible string lives here.
   */
  cbSkills: {
    /**
     * Page title, used in the nav menu, as the page H1, in the browser title
     * and — as the same invariant string from `src/lib/products.ts` — on the
     * home carousel card and its dot. Displayed brand name: "Celticbytes
     * skills" in every language.
     */
    title: string;
    /**
     * Hero copy, two paragraphs. The first is plain text. The second splits
     * around the two emphasized words `free` and `openSource`, which render
     * as `<strong>` leaves; the other fields connect them and `after`
     * carries the compatibility sentence that closes the paragraph.
     */
    description: {
      /** First paragraph: what the package is (plain text). */
      intro: string;
      /** Second paragraph, around the two emphasized words. */
      summary: {
        /** Text before the first emphasized word (free). */
        beforeFree: string;
        /** First emphasized word (free), wrapped in `<strong>`. */
        free: string;
        /** Text between the emphasized words. */
        between: string;
        /** Second emphasized word (open source), wrapped in `<strong>`. */
        openSource: string;
        /** Closing text after the emphasized words, period included. */
        after: string;
      };
    };
    /** Heading of the skills section. */
    skillsTitle: string;
    /** Sentence introducing the list of skills. */
    skillsLead: string;
    /**
     * One entry per skill, in the stable display order of the skill ids
     * declared by the cb-skills page, which owns that list; keep this
     * array index-aligned with it when skills are added or reordered.
     */
    skills: { description: string }[];
    /** Heading of the agents section. */
    agentsTitle: string;
    /**
     * Lead paragraphs introducing the two agent definitions, rendered in
     * order before the agent cards: the pair workflow, a concrete
     * remote-planning/local-execution example and the requirement to
     * install both agents.
     */
    agentsLead: { workflow: string; example: string; pair: string };
    /**
     * One entry per agent, in the stable display order of the agent ids
     * declared by the page (coordinator, local-worker).
     */
    agents: { description: string }[];
    /** Heading of the install section. */
    installTitle: string;
    /** Short explanation above the install commands (Node.js requirement). */
    installLead: string;
    /** Label of the "install every skill" command block. */
    installAllLabel: string;
    /** Label of the "install a single skill" command block. */
    installOneLabel: string;
    /** Heading of the agent install summary. */
    agentsInstallTitle: string;
    /**
     * Agent install summary, rendered as three paragraphs: the first and
     * the last are plain text, the middle one wraps the invariant inline
     * code elements `.opencode/agents/` and `~/.config/opencode/agents/`,
     * in that order.
     */
    agentsInstall: {
      /** First paragraph: manual copying into the harness agents folder. */
      lead: string;
      /** Middle paragraph, before the project path code element. */
      projectIntro: string;
      /** Middle paragraph, between the two path code elements. */
      projectJoiner: string;
      /** Middle paragraph, after the global path code element. */
      globalTail: string;
      /** Last paragraph: both agents are needed by each other. */
      pairNote: string;
      /**
       * Concise caution rendered below the note: copying the agent files
       * must never silently overwrite files that already exist at the
       * destination.
       */
      caution: string;
    };
    /** Visible label of the repository README call-to-action. */
    readmeLabel: string;
  };
  faq: {
    title: string;
    /** Accessible label of the question index at the top of the page. */
    toc: string;
    /** Fixed "back to the index" link at the bottom of the page. */
    backToIndex: string;
    groups: {
      /** Stable, non-translated id used to build anchor links. */
      id: string;
      title: string;
      items: { question: string; answer: string }[];
    }[];
  };
  about: {
    /** Accessible label (alt) of the portrait photo. */
    portraitAlt: string;
    /**
     * Segments of the first full paragraph of the biography, rendered around
     * the inline brand wordmark: `beforeBrand` + wordmark + `afterBrand`.
     */
    intro: {
      beforeBrand: string;
      afterBrand: string;
    };
    /**
     * Biography paragraphs rendered in order below the portrait; the
     * greeting stays at index 0 and the first full paragraph lives in
     * `intro`. The fixed five-element tuple keeps every dictionary in sync.
     */
    paragraphs: readonly [string, string, string, string, string];
    /** Closing prompt shown above the contact button. */
    contactPrompt: string;
  };
  contact: {
    /** Lead paragraph of the contact page, inviting a message. */
    lead: string;
    /** Visible label of the LinkedIn link. */
    linkedIn: string;
    /** Screen-reader-only note that the LinkedIn link opens in a new tab. */
    opensInNewTab: string;
    /** Heading of the contact form section below the LinkedIn link. */
    formTitle: string;
    /** Visible label of the email field. */
    emailLabel: string;
    /**
     * Placeholder hint of the email field, shown until the visitor types.
     * Rendered statically from the initial dictionary and re-rendered on a
     * language switch by the `data-i18n-placeholder` marker, which only
     * rewrites the placeholder attribute: typed values are never touched.
     */
    emailPlaceholder: string;
    /** Visible label of the message field. */
    messageLabel: string;
    /** Placeholder hint of the message field (same rules as `emailPlaceholder`). */
    messagePlaceholder: string;
    /** Static fallback hint for no-JavaScript visitors; its ``{max}`` placeholder is substituted from MESSAGE_MAX_LENGTH (src/lib/contact-limits.ts). */
    messageHint: string;
    /**
     * Unit word of the live message counter below the message field. The
     * page script renders it as "<length>/<maxlength> <unit>" (for example
     * "2000 caracteres"), updates it while typing and re-renders it on a
     * language switch; this key is only that unit word, never the whole line.
     */
    messageCountUnit: string;
    /**
     * Label of the off-screen honeypot field. The field's wrapper is
     * aria-hidden and the input is not tabbable, so real visitors never
     * see or reach it; the label keeps the markup honest for inspection.
     */
    websiteLabel: string;
    /** Visible label of the submit button. */
    submit: string;
    /**
     * Note rendered inside <noscript>: the form needs JavaScript to send,
     * while the LinkedIn link above stays usable without it.
     */
    noscriptNote: string;
    /** Live-region status while the request is in flight. */
    statusSending: string;
    /** Live-region status for a request the server rejects as invalid. */
    statusInvalid: string;
    /** Live-region status when the rate limit answered 429. */
    statusThrottled: string;
    /** Live-region status for a send failure (503 or network error). */
    statusFailed: string;
    /** Live-region status after the server accepted the message (204). */
    statusSuccess: string;
  };
  /**
   * Support page (/support): voluntary contributions shared by every
   * celticbytes app and website, with two build-time modes. Default (no
   * valid `STRIPE_SUPPORT_PAYMENT_LINK`): preview only — the construction
   * ribbon (`warning`), the preview notice, the amount/method groups and
   * the disabled CTA (`contribute`, `ctaStatus`) render; see the README.
   * Configured: the preview is not rendered — `checkoutIntro` explains
   * the hosted payment page, `contribute` labels the checkout link, and
   * `checkoutUnavailable` is the no-JavaScript fallback. The copy never
   * promises payment methods, availability, timing or taxes.
   */
  support: {
    /** Page title: the page H1 and the browser title. */
    title: string;
    /** Introduction paragraph below the H1. */
    intro: string;
    /** Voluntary/no-benefits statement under the introduction. */
    voluntary: string;
    /**
     * Standalone construction warning (DevelopmentRibbon), rendered while
     * contributions cannot be made yet: it must say the page is under
     * construction and contributions cannot be made yet.
     */
    warning: string;
    /**
     * Static notice rendered before the choices: payments are not enabled
     * yet, so the amount and method choices are only a preview. It carries
     * no placeholder copy and no money details.
     */
    previewNotice: string;
    /** Legend (accessible group name) of the amount radio group. */
    amountsTitle: string;
    /** Label of the "other" amount radio, which reveals the custom input. */
    otherAmount: string;
    /** Visible label of the custom amount input. */
    customAmountLabel: string;
    /**
     * Hint under the custom amount input: the minimum amount and the
     * accepted decimal separators. The currency stays the invariant EUR.
     */
    customHint: string;
    /**
     * Error shown for an invalid custom amount (blank, nonnumeric,
     * exponent notation, below the minimum or more than two fractional
     * digits); linked to the input through aria-describedby and
     * aria-invalid, and announced politely (aria-live on a mounted
     * element, no status role) when it appears on blur.
     */
    customError: string;
    /** Legend (accessible group name) of the payment-method radio group. */
    methodsTitle: string;
    /**
     * Payment-method labels: card, PayPal and bank transfer. Preview names
     * only — they name no processor brand and imply no confirmed
     * availability.
     */
    methods: { card: string; paypal: string; transfer: string };
    /**
     * Contribution CTA label: the disabled button in preview mode, the
     * visible text (and accessible name) of the checkout link when
     * configured.
     */
    contribute: string;
    /**
     * Status near the CTA (preview mode only): nothing is charged and
     * nothing navigates.
     */
    ctaStatus: string;
    /**
     * Configured mode only: the amount and the method are chosen on the
     * provider's secure payment page. Names no processor brand.
     */
    checkoutIntro: string;
    /**
     * Configured mode only: the no-JavaScript fallback shown until the
     * checkout link can be armed.
     */
    checkoutUnavailable: string;
  };
  footer: {
    copyright: string;
    about: string;
    faq: string;
    contact: string;
    support: string;
  };
  theme: {
    /** Accessible label of the toggle while in dark mode. */
    toggleToLight: string;
    /** Accessible label of the toggle while in light mode. */
    toggleToDark: string;
    /**
     * Supplemental visual tooltip on the theme button: a stable label
     * naming the action generically ("Change theme"), because the
     * button's own accessible name keeps the dynamic
     * toggleToLight/toggleToDark label and remains the announced one.
     */
    change: string;
  };
}

/** Keys of `meta.pageDescriptions`: one per non-home route. */
export type PageDescriptionKey = keyof Translations["meta"]["pageDescriptions"];
