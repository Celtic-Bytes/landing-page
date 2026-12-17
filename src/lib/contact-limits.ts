// Shared contact message limit — one source of truth for both surfaces.
// The value counts UTF-16 code units, exactly what HTML maxlength caps: an
// astral (non-BMP) character occupies two units in a string and against the
// cap alike. Imported by src/pages/contact.astro (textarea maxlength + hint
// copy placeholder) and src/lib/server/contact.ts (post-normalization
// validation); keeping both on one constant prevents client and endpoint
// from drifting apart on what counts as too long.

/** Maximum contact message length after normalization, in UTF-16 units. */
export const MESSAGE_MAX_LENGTH = 2000;
