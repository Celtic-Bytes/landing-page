// Canonical internal entry point and attribution-source parsing for the
// support page. The source is read from the current URL only — no referrer,
// cookie or storage — so a later direct visit stays unattributed and
// nothing is persisted.

/**
 * Query parameter carrying the attribution reference (the Stripe Payment
 * Links name is `client_reference_id`). The site's own value is a fixed,
 * public, non-personal identifier — not a secret and not authentication.
 */
const SUPPORT_SOURCE_PARAM = "client_reference_id";

/**
 * The one internal href every in-site entry link uses (header heart,
 * footer): the clean `/support` route plus the internal reference.
 */
export const LANDING_SUPPORT_HREF = `/support?${SUPPORT_SOURCE_PARAM}=landing_celticbytes`;

/**
 * Sources are 1–200 characters of ASCII letters, digits, underscore or
 * hyphen. Longer values are rejected, never truncated.
 */
const MAX_SOURCE_LENGTH = 200;

/**
 * Strict shape check: explicit length plus a disallowed-character scan, so
 * no anchored-regex subtlety accepts trailing whitespace or newlines. Case
 * is preserved exactly — no trimming or normalization.
 */
function isValidSupportSource(value: string): boolean {
  if (value.length < 1 || value.length > MAX_SOURCE_LENGTH) return false;
  return !/[^A-Za-z0-9_-]/.test(value);
}

/**
 * Reads the attribution source from a URL search string (for example
 * `window.location.search`). Accepts exactly one `client_reference_id`
 * value passing the shape check; anything else — missing, empty,
 * duplicate, whitespace/encoded injection or too long — is unattributed
 * (null). Other query parameters are never read.
 */
export function parseSupportSource(search: string): string | null {
  const values = new URLSearchParams(search).getAll(SUPPORT_SOURCE_PARAM);
  if (values.length !== 1) return null;
  const value = values[0];
  return isValidSupportSource(value) ? value : null;
}
