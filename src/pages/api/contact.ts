import type { APIRoute } from "astro";
import { handleContactPost } from "../../lib/server/contact";

// Served on demand by the Node adapter from the built server
// (dist/server); the rest of the site stays fully static. The client
// address handed to the handler is the connection's remote address:
// Astro only honours X-Forwarded-For when `allowedDomains` is configured,
// which this site does not do.
export const prerender = false;

// POST only. Other methods have no handler, so Astro answers them with
// 404 before reaching this code.
export const POST: APIRoute = (context) =>
  handleContactPost({
    request: context.request,
    clientAddress: context.clientAddress,
  });
