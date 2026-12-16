// Server-side logic for the on-demand contact endpoint
// (src/pages/api/contact.ts). This module is imported only from the
// server-rendered route, never from client code. It reads the SMTP
// settings from process.env on every request and never returns them.
//
// Privacy: message content, visitor addresses and send errors are never
// persisted and never logged. Failures answer with generic statuses only.
//
// Security notes:
// - The request body is read through a hard byte cap even when no
//   Content-Length header is sent.
// - Cross-site browser submissions are rejected by comparing the Origin
//   header's host — never the scheme, because a TLS-terminating reverse
//   proxy makes the internal scheme http while the public one is https —
//   against the request's Host header. No CORS headers are emitted.
// - Every SMTP connection uses verified implicit TLS (no plaintext or
//   STARTTLS fallback) and requires authentication: both SMTP_USER and
//   SMTP_PASSWORD must be configured, so sending can never fall back to
//   an unauthenticated relay.
// - Forwarded headers (X-Forwarded-For/-Host/-Proto) are deliberately not
//   consulted: Astro only honours them when `allowedDomains` is
//   configured, which this site does not do, so the throttle keys off the
//   connection's remote address. Behind a reverse proxy every visitor
//   shares the proxy's address, so the 3-per-minute per-client limit is
//   shared across the whole site unless an operator explicitly delegates
//   that limit to a verified rate-limiting proxy. The global limit stays.

import nodemailer from "nodemailer";
import type { SendMailOptions, SMTPTransportOptions } from "nodemailer";

/** Hard cap for the request body in bytes (~32 KiB), JSON overhead included. */
const MAX_BODY_BYTES = 32 * 1024;

/** Maximum message length in characters after normalization. */
const MESSAGE_MAX_LENGTH = 5000;

/** Maximum email address length (RFC 5321, reverse-path limit). */
const EMAIL_MAX_LENGTH = 254;

/** Fixed subject; user input never reaches the subject or any header. */
const MAIL_SUBJECT = "New contact form message";

// Process-local throttle, applied before any SMTP work. Sliding windows in
// milliseconds; values are request counts per window.
const THROTTLE_WINDOW_MS = 60_000;
const THROTTLE_MAX_PER_CLIENT = 3;
const THROTTLE_MAX_GLOBAL = 30;
/** Bound on the throttle's memory: oldest tracked clients are evicted. */
const THROTTLE_MAX_TRACKED_CLIENTS = 4096;

// SMTP connection timeouts in milliseconds.
const SMTP_CONNECTION_TIMEOUT = 10_000;
const SMTP_GREETING_TIMEOUT = 10_000;
const SMTP_SOCKET_TIMEOUT = 15_000;

/** Local part per RFC 5321 dot-atom; `+` tags and friends are allowed. */
const LOCAL_PART_PATTERN =
  /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/;
/** One DNS label: alphanumeric, internal hyphens only, at most 63 chars. */
const DOMAIN_LABEL_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;

interface MailConfig {
  host: string;
  connectHost?: string;
  port: number;
  /** Both credentials are required: no unauthenticated relay. */
  user: string;
  pass: string;
  from: string;
  to: string;
}

/**
 * Strict check for a single, common email address: exactly one `@`,
 * printable ASCII only (no whitespace, control characters, quotes, commas
 * or angle brackets that could carry a second address or break out of a
 * header value), optional `+` tags in the local part, dotted domain with
 * an alphabetic TLD.
 */
function isSingleEmailAddress(value: string): boolean {
  if (value.length === 0 || value.length > EMAIL_MAX_LENGTH) {
    return false;
  }
  // Printable ASCII only; excludes space (0x20), all controls and DEL.
  if (!/^[\x21-\x7E]+$/.test(value)) {
    return false;
  }
  const atIndex = value.indexOf("@");
  if (atIndex < 1 || value.indexOf("@", atIndex + 1) !== -1) {
    return false;
  }
  const local = value.slice(0, atIndex);
  const domain = value.slice(atIndex + 1);
  if (local.length > 64 || !LOCAL_PART_PATTERN.test(local)) {
    return false;
  }
  const labels = domain.split(".");
  if (labels.length < 2) {
    return false;
  }
  for (const label of labels) {
    if (!DOMAIN_LABEL_PATTERN.test(label)) {
      return false;
    }
  }
  const tld = labels[labels.length - 1];
  if (!/^[A-Za-z]{2,63}$/.test(tld)) {
    return false;
  }
  return true;
}

/**
 * Normalize user text for plain-text delivery: unify line endings, strip
 * control characters that have no place in a message body (tab and
 * newline are kept), then trim. Accented characters and characters like
 * `<` are preserved as literal text — the message is sent as text/plain
 * only, never as HTML.
 */
function normalizeMessage(raw: string): string {
  const unified = raw.replace(/\r\n?/g, "\n");
  // C0 controls except tab (\u0009) and newline (\u000A), plus C1 and DEL.
  const stripped = unified.replace(
    // eslint-disable-next-line no-control-regex
    /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g,
    "",
  );
  return stripped.trim();
}

/**
 * Reads the mail configuration from the environment. Fails closed: any
 * missing or malformed value disables sending entirely (the endpoint then
 * answers 503) instead of guessing defaults or exposing infrastructure.
 * No value is ever returned to clients or logged.
 *
 * SMTP_USER and SMTP_PASSWORD are both required: a completely missing or
 * half-configured pair is rejected rather than silently falling back to an
 * unauthenticated relay.
 */
function loadMailConfig(env: NodeJS.ProcessEnv): MailConfig | null {
  const host = (env.SMTP_HOST ?? "").trim();
  const connectHost = env.SMTP_CONNECT_HOST?.trim() || undefined;
  const rawPort = (env.SMTP_PORT ?? "").trim();
  const user = (env.SMTP_USER ?? "").trim();
  const pass = env.SMTP_PASSWORD ?? "";
  const from = (env.CONTACT_FROM ?? "").trim();
  const to = (env.CONTACT_RECIPIENT ?? "").trim();

  if (!host || host.length > 253 || !/^[\w.-]+$/.test(host)) {
    return null;
  }
  if (
    connectHost &&
    (connectHost.length > 253 ||
      !connectHost
        .split(".")
        .every((label) => DOMAIN_LABEL_PATTERN.test(label)))
  ) {
    return null;
  }
  if (!/^\d{1,5}$/.test(rawPort)) {
    return null;
  }
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return null;
  }
  if (!isSingleEmailAddress(from) || !isSingleEmailAddress(to)) {
    return null;
  }
  if (user === "" || pass === "") {
    return null;
  }

  return {
    host,
    connectHost,
    port,
    user,
    pass,
    from,
    to,
  };
}

// Sliding-window throttle state. Process-local by design: nothing is
// persisted, and restarting the process resets the windows.
const throttleClients = new Map<string, number[]>();
let throttleGlobal: number[] = [];

/**
 * Sliding-window throttle applied before any SMTP work: at most
 * THROTTLE_MAX_PER_CLIENT requests per minute per client address and
 * THROTTLE_MAX_GLOBAL per minute across the whole process. Requests that
 * exceed a limit are not recorded, so rejected traffic cannot exhaust the
 * budget of honest clients.
 */
function checkThrottle(clientKey: string | undefined, now: number): boolean {
  const cutoff = now - THROTTLE_WINDOW_MS;
  throttleGlobal = throttleGlobal.filter((time) => time > cutoff);
  if (throttleGlobal.length >= THROTTLE_MAX_GLOBAL) {
    return false;
  }

  if (clientKey && process.env.CONTACT_EDGE_RATE_LIMIT !== "1") {
    const timestamps = (throttleClients.get(clientKey) ?? []).filter(
      (time) => time > cutoff,
    );
    if (timestamps.length >= THROTTLE_MAX_PER_CLIENT) {
      return false;
    }
    timestamps.push(now);
    // Bound memory: evict the oldest tracked client when the table is
    // full. The global limit still caps total sends, so an eviction can
    // at worst give one abusive client a fresh per-client window.
    if (
      timestamps.length === 1 &&
      throttleClients.size >= THROTTLE_MAX_TRACKED_CLIENTS
    ) {
      const oldest = throttleClients.keys().next();
      if (!oldest.done) {
        throttleClients.delete(oldest.value);
      }
    }
    throttleClients.set(clientKey, timestamps);
  }

  throttleGlobal.push(now);
  return true;
}

/** Builds a generic JSON error response; no request details included. */
function errorResponse(status: number, code: string): Response {
  return new Response(JSON.stringify({ error: code }), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

/**
 * Only `application/json` (optionally with parameters such as charset) is
 * accepted. The strict requirement also blocks classic HTML form posts,
 * which cannot set this content type.
 */
function isJsonContentType(request: Request): boolean {
  const header = request.headers.get("content-type");
  if (header === null) {
    return false;
  }
  const mimeType = header.split(";", 1)[0].trim().toLowerCase();
  return mimeType === "application/json";
}

/**
 * True for requests that must not be processed: cross-site browser
 * submissions. The Origin host is compared against the Host header —
 * hosts only, never schemes, because a TLS-terminating proxy changes the
 * scheme. Requests without an Origin come from non-browser clients and
 * are checked with Sec-Fetch-Site when present; both headers absent
 * means a non-browser client, which the JSON content-type requirement
 * already constrains.
 */
function isCrossSiteRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (origin !== null) {
    let originHost: string;
    try {
      originHost = new URL(origin).host;
    } catch {
      // Unparseable Origin (e.g. the literal "null") is not same-origin.
      return true;
    }
    const host = request.headers.get("host");
    if (host === null) {
      return true;
    }
    return originHost.toLowerCase() !== host.trim().toLowerCase();
  }
  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite !== null) {
    return secFetchSite !== "same-origin" && secFetchSite !== "none";
  }
  return false;
}

type BoundedBody =
  { ok: true; text: string } | { ok: false; response: Response };

/**
 * Reads the request body through the hard byte cap. A declared
 * Content-Length above the cap is rejected before reading; without the
 * header (chunked uploads) the cap applies while streaming. The remainder
 * of an oversize body is left to the platform to discard after the
 * response; nothing about the overflow is echoed to the client.
 */
async function readBoundedBody(request: Request): Promise<BoundedBody> {
  const body = request.body;
  if (body === null) {
    return { ok: false, response: errorResponse(400, "invalid_request") };
  }
  const contentLength = request.headers.get("content-length");
  if (contentLength !== null) {
    if (!/^\d+$/.test(contentLength.trim())) {
      return { ok: false, response: errorResponse(400, "invalid_request") };
    }
    if (Number(contentLength) > MAX_BODY_BYTES) {
      return { ok: false, response: errorResponse(413, "payload_too_large") };
    }
  }

  const reader = body.getReader();
  // A slow or stalled upload must not keep this reader alive indefinitely.
  const deadline = AbortSignal.timeout(15_000);
  const cancel = () => void reader.cancel().catch(() => {});
  deadline.addEventListener("abort", cancel, { once: true });
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (deadline.aborted) {
        return { ok: false, response: errorResponse(408, "request_timeout") };
      }
      if (done) {
        break;
      }
      if (value === undefined) {
        continue;
      }
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        return { ok: false, response: errorResponse(413, "payload_too_large") };
      }
      chunks.push(value);
    }
  } catch {
    // A broken or aborted upload is a malformed request; do not leak why.
    return { ok: false, response: errorResponse(400, "invalid_request") };
  } finally {
    deadline.removeEventListener("abort", cancel);
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return { ok: false, response: errorResponse(400, "invalid_request") };
  }
  return { ok: true, text };
}

type ParsedFields =
  { ok: true; email: string; message: string } | { ok: false };

/** The only payload keys accepted; anything else is rejected. */
const ALLOWED_KEYS: readonly string[] = ["email", "message", "website"];

/**
 * Validates the flat JSON payload: string `email` and `message`, optional
 * off-screen honeypot `website` that must be empty. Unknown keys, wrong
 * types, invalid addresses and blank or overlong messages are rejected
 * with a single generic failure — clients learn nothing about which rule
 * fired.
 */
function parsePayload(payload: unknown): ParsedFields {
  if (
    typeof payload !== "object" ||
    payload === null ||
    Array.isArray(payload)
  ) {
    return { ok: false };
  }
  const record = payload as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (!ALLOWED_KEYS.includes(key)) {
      return { ok: false };
    }
  }
  const { email, message, website } = record;
  if (typeof email !== "string" || typeof message !== "string") {
    return { ok: false };
  }
  // Honeypot: real users never fill the off-screen field, so a non-empty
  // value marks a bot and the request is rejected as invalid.
  if (
    website !== undefined &&
    (typeof website !== "string" || website !== "")
  ) {
    return { ok: false };
  }
  const trimmedEmail = email.trim();
  if (!isSingleEmailAddress(trimmedEmail)) {
    return { ok: false };
  }
  const normalizedMessage = normalizeMessage(message);
  if (
    normalizedMessage.length === 0 ||
    normalizedMessage.length > MESSAGE_MAX_LENGTH
  ) {
    return { ok: false };
  }
  return { ok: true, email: trimmedEmail, message: normalizedMessage };
}

export interface ContactRequestInfo {
  request: Request;
  /**
   * Connection remote address from Astro's clientAddress. Astro only
   * honours X-Forwarded-For when `allowedDomains` is configured, which
   * this site does not do, so this is the direct peer address. Treated as
   * optional: without it only the global throttle applies.
   */
  clientAddress?: string;
}

/**
 * Handles one POST to the contact endpoint. Returns 204 only when the
 * SMTP server accepted the message; 400/403/413/415/429/503 cover every
 * other outcome with generic bodies. Throws nothing: all expected and
 * unexpected failures inside become 5xx/4xx responses.
 */
export async function handleContactPost(
  info: ContactRequestInfo,
): Promise<Response> {
  const { request } = info;

  if (!isJsonContentType(request)) {
    return errorResponse(415, "unsupported_media_type");
  }
  if (isCrossSiteRequest(request)) {
    return errorResponse(403, "forbidden");
  }

  const body = await readBoundedBody(request);
  if (!body.ok) {
    return body.response;
  }

  let payload: unknown;
  try {
    payload = JSON.parse(body.text);
  } catch {
    return errorResponse(400, "invalid_request");
  }

  const fields = parsePayload(payload);
  if (!fields.ok) {
    return errorResponse(400, "invalid_request");
  }

  if (!checkThrottle(info.clientAddress, Date.now())) {
    return errorResponse(429, "too_many_requests");
  }

  const config = loadMailConfig(process.env);
  if (config === null) {
    return errorResponse(503, "service_unavailable");
  }

  try {
    const transport = nodemailer.createTransport({
      // Route over private DNS when configured, but always authenticate
      // the original SMTP service name, never the internal alias.
      host: config.connectHost ?? config.host,
      servername: config.connectHost ? config.host : undefined,
      port: config.port,
      // Verified implicit TLS on every configured port (production: 465):
      // the connection is TLS from the first byte, with certificate
      // validation left enabled. There is no plaintext or STARTTLS
      // fallback, so credentials and content never travel in the clear.
      secure: true,
      // Authentication is mandatory: loadMailConfig rejects any request
      // without both credentials, so this is always an authenticated
      // transport.
      auth: { user: config.user, pass: config.pass },
      tls: { minVersion: "TLSv1.2" },
      connectionTimeout: SMTP_CONNECTION_TIMEOUT,
      greetingTimeout: SMTP_GREETING_TIMEOUT,
      socketTimeout: SMTP_SOCKET_TIMEOUT,
    } satisfies SMTPTransportOptions);

    const message: SendMailOptions = {
      // Fixed, pre-validated sender and recipient; the visitor's address
      // is only a reply-to target and never the envelope sender.
      from: config.from,
      to: config.to,
      replyTo: fields.email,
      subject: MAIL_SUBJECT,
      // Normalized plain text only — no HTML, no attachments.
      text: fields.message,
      // Defense in depth: never resolve file paths or remote URLs while
      // building the message (there are no attachments or HTML here).
      disableFileAccess: true,
      disableUrlAccess: true,
    };
    await transport.sendMail(message);
  } catch {
    // Delivery or configuration failure: generic 503, nothing logged and
    // no error details leave the process.
    return errorResponse(503, "service_unavailable");
  }

  return new Response(null, {
    status: 204,
    headers: { "cache-control": "no-store" },
  });
}
