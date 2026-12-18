import { AuthError } from './firebase-admin';

export interface GuestQuotaInfo {
  limit: number;
  used: number;
  remaining: number;
  day: string;
}

function getJakartaDayKey(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/**
 * In-memory per-device daily rate limiter for stateless Guest Mode endpoints.
 */
export class GuestRateLimiter {
  private readonly usage = new Map<string, { day: string; count: number }>();

  consume(deviceId: string, limit: number, now = new Date()): GuestQuotaInfo {
    const day = getJakartaDayKey(now);
    const key = `${deviceId}::${day}`;

    // Prune stale days to avoid unbounded memory growth on long-lived instances.
    for (const [entryKey, entry] of this.usage.entries()) {
      if (entry.day !== day) {
        this.usage.delete(entryKey);
      }
    }

    const current = this.usage.get(key) ?? { day, count: 0 };
    if (current.count >= limit) {
      throw new AuthError(
        `Kuota AI Guest Mode harian tercapai (${limit}/${limit}). Gunakan + Catat Offline untuk input lokal.`,
        429,
        'GUEST_RATE_LIMIT'
      );
    }

    const nextCount = current.count + 1;
    this.usage.set(key, { day, count: nextCount });

    return {
      limit,
      used: nextCount,
      remaining: Math.max(0, limit - nextCount),
      day,
    };
  }
}

export const defaultGuestRateLimiter = new GuestRateLimiter();

export function getGuestDailyLimit(): number {
  const raw = Number(process.env.GUEST_DAILY_LIMIT ?? 30);
  if (Number.isFinite(raw) && raw > 0) {
    return Math.floor(raw);
  }
  return 30;
}

export function verifyGuestRequest(
  request: Request,
  options?: { deviceId?: string; limiter?: GuestRateLimiter; consumeQuota?: boolean }
): { deviceId: string; quota: GuestQuotaInfo } {
  const expectedKey = process.env.GUEST_APP_KEY?.trim();
  if (!expectedKey) {
    throw new AuthError(
      'Server configuration error: missing environment variable GUEST_APP_KEY',
      500,
      'SERVER_MISCONFIGURED'
    );
  }

  const providedKey = request.headers.get('x-app-key')?.trim();
  if (!providedKey || providedKey !== expectedKey) {
    throw new AuthError('Invalid or missing x-app-key header', 401, 'INVALID_APP_KEY');
  }

  const deviceId = (
    request.headers.get('x-device-id') ??
    options?.deviceId ??
    ''
  ).trim();
  if (deviceId.length < 6) {
    throw new AuthError('Missing or invalid device_id for Guest Mode', 400, 'INVALID_DEVICE_ID');
  }

  const limit = getGuestDailyLimit();
  const limiter = options?.limiter ?? defaultGuestRateLimiter;
  const shouldConsume = options?.consumeQuota !== false;

  const quota = shouldConsume
    ? limiter.consume(deviceId, limit)
    : { limit, used: 0, remaining: limit, day: getJakartaDayKey() };

  return { deviceId, quota };
}
