// Structure of the home page product carousels. This module owns only the
// non-translated structure — which apps belong to each carousel, their
// links and assets. All visible copy (section titles, taglines, badge
// labels) lives in the i18n dictionaries under `products.*`, keyed by the
// stable ids defined here.

/** Stable product ids; also the i18n key for each tagline (`products.<id>.tagline`). */
export type ProductId =
  "meovies" | "ducktor" | "openaiUse" | "systemResources" | "cbSkills";

/** Badge labels available in the dictionaries (`products.<key>`). */
export type BadgeKey = "free" | "withAds" | "openSource" | "forDevelopers";

export interface ProductEntry {
  id: ProductId;
  /** App name — a proper noun, not translated. */
  name: string;
  /** In-site link to the product page. */
  href: string;
  /** Logo shown on the left side of the card. */
  logo: string;
  /**
   * Optional second logo for the opposite theme (used when one file per
   * background is required, e.g. the official Opencode logo). Shown over
   * `logo` when the light theme is active.
   */
  logoAlt?: string;
  /** Intrinsic logo dimensions (for the aspect-ratio hint); default 72×72. */
  logoWidth?: number;
  logoHeight?: number;
  /**
   * Render `logo` as a CSS-masked accent silhouette instead of a plain
   * `<img>` (the file is an icon outline, not a ready logo). Use for
   * icon-only products without their own brand color.
   */
  logoMask?: boolean;
  /** Screenshot shown on the right side of the card; null until it exists. */
  screenshot: string | null;
  /**
   * When false and `screenshot` is null, the card omits the right column
   * (placeholder) entirely and uses a two-column layout. Default: true
   * (show the placeholder).
   */
  showScreenshotPlaceholder?: boolean;
  badges: BadgeKey[];
  /**
   * Product is under active development: the home card renders the shared
   * "in development" status ribbon (copy from `products.inDevelopment`)
   * instead of a badge. Optional; no card shows it by default.
   */
  inDevelopment?: boolean;
}

export interface ProductSection {
  /** "ads" = free with ads, "oss" = free, open source and ad-free. */
  id: "ads" | "oss";
  /**
   * Visual glide direction of this section's carousel. Only the direction
   * of motion changes: card order, tab order and dot order stay as authored.
   */
  direction: "left" | "right";
  products: ProductEntry[];
}

export const productSections: ProductSection[] = [
  {
    id: "ads",
    direction: "right",
    products: [
      {
        id: "meovies",
        name: "Meovies",
        href: "/meovies",
        logo: "/assets/meovies.svg",
        // No screenshot yet — the card shows a placeholder instead.
        screenshot: null,
        badges: ["free", "withAds"],
        // Under active development: the card shows the status ribbon.
        inDevelopment: true,
      },
    ],
  },
  {
    id: "oss",
    direction: "left",
    products: [
      {
        id: "ducktor",
        name: "Ducktor",
        href: "/ducktor",
        logo: "/assets/ducktor.svg",
        screenshot: "/assets/ducktor-translate.png",
        badges: ["free", "openSource"],
      },
      {
        id: "openaiUse",
        name: "OpenAI Use (Opencode plugin)",
        href: "/openai-use",
        // Official Opencode logo (unchanged, 4:5): one file per background,
        // switched by the site theme in ProductCard.
        logo: "/assets/opencode-logo-transparent-dark.svg",
        logoAlt: "/assets/opencode-logo-transparent-light.svg",
        logoWidth: 240,
        logoHeight: 300,
        screenshot: "/assets/openai-use-sidepanel.png",
        badges: ["free", "openSource", "forDevelopers"],
      },
      {
        id: "systemResources",
        name: "System Resources (Opencode Plugin)",
        href: "/system-resources",
        // Same official Opencode logo pair as OpenAI Use; this plugin is
        // also an Opencode terminal plugin.
        logo: "/assets/opencode-logo-transparent-dark.svg",
        logoAlt: "/assets/opencode-logo-transparent-light.svg",
        logoWidth: 240,
        logoHeight: 300,
        screenshot: "/assets/system-resources-sidepanel.png",
        badges: ["free", "openSource", "forDevelopers"],
      },
      {
        id: "cbSkills",
        name: "Celticbytes skills",
        href: "/cb-skills",
        // Lucide "Brain Circuit" icon (ISC), vendored with its license.
        logo: "/assets/brain-circuit.svg",
        logoMask: true,
        screenshot: null,
        showScreenshotPlaceholder: false,
        badges: ["free", "openSource", "forDevelopers"],
      },
    ],
  },
];
