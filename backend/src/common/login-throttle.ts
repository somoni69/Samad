/**
 * In-memory sign-in throttle: no Redis or queue is available, so a restarted API forgets the counters.
 * Enough to stop a script from walking staff emails or buyer phone numbers.
 */
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 10;

interface Entry {
  failures: number;
  firstFailure: number;
}

const entries = new Map<string, Entry>();

export function throttled(key: string): boolean {
  const entry = entries.get(key);
  if (!entry) return false;
  if (Date.now() - entry.firstFailure > WINDOW_MS) {
    entries.delete(key);
    return false;
  }
  return entry.failures >= MAX_FAILURES;
}

export function recordFailure(key: string): void {
  const entry = entries.get(key);
  if (!entry || Date.now() - entry.firstFailure > WINDOW_MS) {
    entries.set(key, { failures: 1, firstFailure: Date.now() });
    return;
  }
  entry.failures += 1;
}

export function clearFailures(key: string): void {
  entries.delete(key);
}
