// Checkout adapter boundary for the support page: the page passes the
// configured payment-link value (unknown) and the parsed source reference
// (string | null); this module owns the provider-specific validation and
// mapping, so replacing the provider changes only this module — never the
// incoming contract or the components.
//
// Provider: hosted Stripe Payment Links ("Customers choose what to pay").
// The hosted page collects the amount and the payment method, so the site
// never handles those values or any payment details.

/**
 * The provider's outgoing parameter literal, defined here independently of
 * the site's incoming parameter ([support.ts](./support.ts)) so replacing
 * the provider never forces incoming-contract changes.
 */
const SOURCE_PARAM = "client_reference_id";

/** Bare hosted payment-link shape: the fixed prefix, nothing else. */
const PAYMENT_LINK_PREFIX = "https://buy.stripe.com/";

/**
 * Validates the configured hosted payment-link value as a bare exact URL:
 * the fixed `https://buy.stripe.com/` prefix plus a non-empty token of
 * ASCII letters, digits, underscore or hyphen (live and `test_` links).
 * The raw string is checked directly — no URL parsing — so ports,
 * credentials, query/fragment delimiters, encodings and dot segments can
 * never slip through normalization. Fails closed: missing or malformed
 * returns null and the page keeps its preview UI.
 */
export function getSupportCheckoutBase(rawValue: unknown): string | null {
  if (typeof rawValue !== "string") return null;
  if (!rawValue.startsWith(PAYMENT_LINK_PREFIX)) return null;
  const token = rawValue.slice(PAYMENT_LINK_PREFIX.length);
  if (token.length === 0) return null;
  if (/[^A-Za-z0-9_-]/.test(token)) return null;
  return rawValue;
}

/**
 * Builds the final checkout URL. The configured link is re-validated here
 * (unknown input), so an invalid base can never be returned even if a
 * caller forgets; a missing or malformed base fails closed to null. The
 * parsed source is appended as the outgoing parameter when present (case
 * preserved exactly) and omitted when null, so an unattributed checkout
 * never carries a guessed reference. No other incoming value can affect
 * the result; `URL` is used only to add the search parameter.
 */
export function getSupportCheckoutUrl(
  configuredLink: unknown,
  source: string | null,
): string | null {
  const base = getSupportCheckoutBase(configuredLink);
  if (base === null) return null;
  if (source === null) return base;
  const url = new URL(base);
  url.searchParams.set(SOURCE_PARAM, source);
  return url.href;
}
