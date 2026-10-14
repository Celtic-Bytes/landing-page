// Thin wrapper around window.localStorage, namespaced so this app's keys
// never collide with other apps on the same origin.
const NAMESPACE = "celticbytes.";

export function getStoredValue(key: string): string | null {
  try {
    return window.localStorage.getItem(NAMESPACE + key);
  } catch {
    // Storage unavailable (private mode, blocked) — behave as "no value".
    return null;
  }
}

export function setStoredValue(key: string, value: string): void {
  try {
    window.localStorage.setItem(NAMESPACE + key, value);
  } catch {
    // Persisting is best-effort; the in-memory language still works for this visit.
  }
}

export function removeStoredValue(key: string): void {
  try {
    window.localStorage.removeItem(NAMESPACE + key);
  } catch {
    // Same as above.
  }
}
