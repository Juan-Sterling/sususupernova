export interface RetryOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Detects Google Gemini / Vercel AI SDK rate-limit errors (HTTP 429 / RESOURCE_EXHAUSTED).
 */
export function isRateLimitError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }

  const visited = new Set<unknown>();
  const queue: unknown[] = [error];

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current || typeof current !== 'object' || visited.has(current)) {
      continue;
    }
    visited.add(current);

    const record = current as Record<string, unknown>;
    if (record.status === 429 || record.statusCode === 429) {
      return true;
    }

    if (typeof record.message === 'string') {
      const msg = record.message.toUpperCase();
      if (
        msg.includes('429') ||
        msg.includes('TOO MANY REQUESTS') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('QUOTA')
      ) {
        return true;
      }
    }

    if (record.cause) queue.push(record.cause);
    if (record.data) queue.push(record.data);
    if (record.response) queue.push(record.response);
    if (Array.isArray(record.errors)) {
      for (const nested of record.errors) {
        queue.push(nested);
      }
    }
  }

  return false;
}

/**
 * Retries an async Gemini operation on HTTP 429 using exponential backoff.
 * Default: max 2 retries starting at 2000ms (2s, then 4s).
 */
export async function withGeminiRetry<T>(
  operation: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const maxRetries = options.maxRetries ?? 2;
  const baseDelayMs = options.baseDelayMs ?? 2000;
  const sleep = options.sleep ?? defaultSleep;

  let attempt = 0;
  while (true) {
    try {
      return await operation();
    } catch (error) {
      if (!isRateLimitError(error) || attempt >= maxRetries) {
        throw error;
      }

      const delayMs = baseDelayMs * Math.pow(2, attempt);
      attempt += 1;
      await sleep(delayMs);
    }
  }
}
