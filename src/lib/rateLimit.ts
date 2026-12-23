interface WindowState {
  count: number;
  windowStart: number; // epoch ms when this window began
}

const WINDOW_MS = 10 * 60 * 1000; // 10 minutes

// Clicking "check draft" and live as-you-type checks get separate budgets. Live checks fire
// on every typing pause, so they need far more headroom, and they must not use up the
// manual budget (or the other way round).
export type RateBucket = "manual" | "live";
const MAX_REQUESTS: Record<RateBucket, number> = { manual: 20, live: 120 };

// In-memory — correct only because Railway runs one persistent process.
// Would need a Redis-backed store if this app ever scales to multiple instances.
const requestCounts = new Map<string, WindowState>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds?: number;
}

export function checkRateLimit(userId: string, bucket: RateBucket = "manual"): RateLimitResult {
  const now = Date.now();
  const key = `${bucket}:${userId}`;
  const max = MAX_REQUESTS[bucket];
  const existing = requestCounts.get(key);

  // No record yet, or the previous window has fully elapsed — start fresh.
  if (!existing || now - existing.windowStart >= WINDOW_MS) {
    requestCounts.set(key, { count: 1, windowStart: now });
    return { allowed: true, remaining: max - 1 };
  }

  if (existing.count >= max) {
    const retryAfterSeconds = Math.ceil((existing.windowStart + WINDOW_MS - now) / 1000);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  existing.count += 1;
  return { allowed: true, remaining: max - existing.count };
}
