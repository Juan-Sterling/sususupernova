import assert from 'node:assert/strict';
import test from 'node:test';
import { Timestamp } from 'firebase-admin/firestore';
import { createAgentTools } from '../lib/agent-tools';
import { AuthError, verifyUserRequest } from '../lib/firebase-admin';
import { GuestRateLimiter, verifyGuestRequest } from '../lib/guest-auth';
import { isRateLimitError, withGeminiRetry } from '../lib/retry';
import {
  mightBeTransactionNotification,
  sanitizeNotificationText,
} from '../lib/sanitizer';
import { buildGuestGuardrailPrompt, buildSystemPrompt } from '../lib/system-prompt';

// Minimal in-memory Firestore mock for tool unit tests
function createMockDb(seed: Record<string, Record<string, Record<string, unknown>>> = {}) {
  const store: Record<string, Record<string, Record<string, unknown>>> = structuredClone(seed);
  let seq = 1;

  function makeDocSnapshot(colName: string, id: string, data: Record<string, unknown> | undefined) {
    return {
      id,
      exists: Boolean(data),
      data: () => data,
      ref: {
        id,
        update: async (updates: Record<string, unknown>) => {
          store[colName][id] = { ...(store[colName][id] ?? {}), ...updates };
        },
        delete: async () => {
          delete store[colName][id];
        },
        set: async (dataToSet: Record<string, unknown>, opts?: { merge?: boolean }) => {
          store[colName] ??= {};
          store[colName][id] = opts?.merge
            ? { ...(store[colName][id] ?? {}), ...dataToSet }
            : dataToSet;
        },
      },
    };
  }

  function makeCollection(colName: string) {
    store[colName] ??= {};
    const buildQuery = (filters: Array<(d: Record<string, unknown>) => boolean> = [], limitCount?: number) => ({
      where(field: string, op: string, val: unknown) {
        const nextFilters = [
          ...filters,
          (doc: Record<string, unknown>) => {
            const v = doc[field];
            if (op === '==') return v === val;
            if (op === '>=' && v instanceof Timestamp && val instanceof Timestamp) {
              return v.toMillis() >= val.toMillis();
            }
            return true;
          },
        ];
        return buildQuery(nextFilters, limitCount);
      },
      orderBy() {
        return buildQuery(filters, limitCount);
      },
      limit(n: number) {
        return buildQuery(filters, n);
      },
      async get() {
        let entries = Object.entries(store[colName]).filter(([, data]) =>
          filters.every((fn) => fn(data))
        );
        if (limitCount !== undefined) {
          entries = entries.slice(0, limitCount);
        }
        const docs = entries.map(([id, data]) => makeDocSnapshot(colName, id, data));
        return { docs, size: docs.length, empty: docs.length === 0 };
      },
    });

    return {
      ...buildQuery(),
      doc(id: string) {
        return {
          id,
          get: async () => makeDocSnapshot(colName, id, store[colName][id]),
          set: async (dataToSet: Record<string, unknown>, opts?: { merge?: boolean }) => {
            store[colName][id] = opts?.merge
              ? { ...(store[colName][id] ?? {}), ...dataToSet }
              : dataToSet;
          },
        };
      },
      async add(data: Record<string, unknown>) {
        const id = `doc-${seq++}`;
        store[colName][id] = data;
        return { id };
      },
    };
  }

  return {
    store,
    collection: (name: string) => makeCollection(name),
  };
}

test('sanitizeNotificationText redacts 10-16 digit account numbers and balance while keeping amount', () => {
  const raw =
    'Pembayaran QRIS berhasil ke Kopi Kenangan Rp 25.000 dari rek 12345678901234. Saldo akhir: Rp 1.250.000';
  const clean = sanitizeNotificationText(raw);

  assert.equal(clean.includes('12345678901234'), false);
  assert.equal(clean.includes('1.250.000'), false);
  assert.equal(clean.includes('Rp 25.000'), true);
  assert.equal(clean.includes('[REKENING_DISENSOR]'), true);
  assert.equal(clean.includes('[SALDO_DISENSOR]'), true);
});

test('mightBeTransactionNotification filters OTP/promo and allows QRIS', () => {
  assert.equal(
    mightBeTransactionNotification('myBCA', 'Kode OTP Anda 839201. Jangan berikan kode ke siapapun.'),
    false
  );
  assert.equal(
    mightBeTransactionNotification('GoPay', 'Pembayaran QRIS Rp 18.000 ke Warteg Pesona berhasil'),
    true
  );
});

test('withGeminiRetry retries twice with exponential backoff on 429', async () => {
  const delays: number[] = [];
  let calls = 0;

  const result = await withGeminiRetry(
    async () => {
      calls += 1;
      if (calls < 3) {
        const err = new Error('429 Too Many Requests');
        (err as Error & { statusCode: number }).statusCode = 429;
        throw err;
      }
      return 'ok';
    },
    {
      maxRetries: 2,
      baseDelayMs: 2000,
      sleep: async (ms) => {
        delays.push(ms);
      },
    }
  );

  assert.equal(result, 'ok');
  assert.equal(calls, 3);
  assert.deepEqual(delays, [2000, 4000]);
  assert.equal(isRateLimitError({ status: 429 }), true);
  assert.equal(isRateLimitError({ status: 400, message: 'Bad Request' }), false);
});

test('buildSystemPrompt includes persona tone, agent name, and budget warning >= 80%', () => {
  const prompt = buildSystemPrompt({
    agentName: 'Nova',
    personaTone: 'cool_swag',
    currentDateTime: '2026-12-17T14:00:00+07:00',
    preferences: {
      monthly_budget_limit: 1000000,
      favorite_teams: { nba: ['Lakers'] },
    },
    monthlySpent: 850000,
  });

  assert.match(prompt, /Nova/);
  assert.match(prompt, /Cool & Swag/);
  assert.match(prompt, /PERINGATAN BUDGET/);
  assert.match(prompt, /Lakers/);
});

test('verifyUserRequest rejects missing Authorization header with 401', async () => {
  const prevAllowed = process.env.ALLOWED_USER_UID;
  process.env.ALLOWED_USER_UID = 'owner-uid-123';

  try {
    const req = new Request('https://example.com/api/chat', { method: 'POST' });
    await assert.rejects(
      () => verifyUserRequest(req),
      (err: unknown) => err instanceof AuthError && err.status === 401
    );
  } finally {
    if (prevAllowed === undefined) {
      delete process.env.ALLOWED_USER_UID;
    } else {
      process.env.ALLOWED_USER_UID = prevAllowed;
    }
  }
});

test('Agent Tools execute log_transaction, manage_subscription, manage_task_schedule, save_or_search_vault, and update_agent_memory', async () => {
  const mockDb = createMockDb({
    agent_memory: {
      preferences: { monthly_budget_limit: 100000 },
    },
  });

  const tools = createAgentTools({ db: mockDb as never });

  // 1. log_transaction
  const txRes = await tools.log_transaction.execute!(
    {
      amount: 85000,
      type: 'expense',
      category: 'Food & Drink',
      payment_method: 'QRIS',
      description: 'Kopi Kenangan',
      status: 'confirmed',
    },
    { toolCallId: 'tc1', messages: [] }
  );
  assert.equal((txRes as { budgetSummary: { isWarning: boolean } }).budgetSummary.isWarning, true);

  // 2. manage_subscription
  await tools.manage_subscription.execute!(
    {
      action: 'create',
      name: 'Spotify Premium',
      amount: 27500,
      billing_cycle: 'monthly',
      next_billing_date: '2026-12-25T00:00:00+07:00',
      payment_method: 'E-Wallet',
    },
    { toolCallId: 'tc2', messages: [] }
  );
  const subList = (await tools.manage_subscription.execute!(
    { action: 'list' },
    { toolCallId: 'tc3', messages: [] }
  )) as { totalMonthlyFixedCost: number; subscriptions: unknown[] };
  assert.equal(subList.totalMonthlyFixedCost, 27500);
  assert.equal(subList.subscriptions.length, 1);

  // 3. manage_task_schedule with conflict detection
  await tools.manage_task_schedule.execute!(
    {
      action: 'create',
      title: 'Sync database',
      scheduled_at: '2026-12-17T18:00:00+07:00',
    },
    { toolCallId: 'tc4', messages: [] }
  );
  const conflictTask = (await tools.manage_task_schedule.execute!(
    {
      action: 'create',
      title: 'Meeting bentrok',
      scheduled_at: '2026-12-17T18:15:00+07:00',
    },
    { toolCallId: 'tc5', messages: [] }
  )) as { conflicts: unknown[] };
  assert.equal(conflictTask.conflicts.length, 1);

  // 4. save_or_search_vault
  await tools.save_or_search_vault.execute!(
    {
      action: 'save',
      title: 'Setup Cloudflare R2',
      summary: '1. Zero egress fee\n2. S3 compatible\n3. Free tier 10GB',
      source_type: 'Article',
      source_url: 'https://developers.cloudflare.com/r2/',
      tags: ['cloudflare', 'storage'],
    },
    { toolCallId: 'tc6', messages: [] }
  );
  const vaultSearch = (await tools.save_or_search_vault.execute!(
    { action: 'search', query: 'cloudflare' },
    { toolCallId: 'tc7', messages: [] }
  )) as { items: unknown[] };
  assert.equal(vaultSearch.items.length, 1);

  // 5. update_agent_memory
  await tools.update_agent_memory.execute!(
    {
      key: 'favorite_teams',
      value: JSON.stringify({ nba: ['Lakers'], football: ['Arsenal'] }),
    },
    { toolCallId: 'tc8', messages: [] }
  );
  assert.deepEqual(mockDb.store.agent_memory.preferences.favorite_teams, {
    nba: ['Lakers'],
    football: ['Arsenal'],
  });
});

test('Guest mode auth enforces x-app-key and per-device daily rate limit', () => {
  const prevKey = process.env.GUEST_APP_KEY;
  process.env.GUEST_APP_KEY = 'secret-guest-key';
  const limiter = new GuestRateLimiter();

  try {
    const missingKeyReq = new Request('https://example.com/api/agent-action', {
      method: 'POST',
      headers: { 'x-device-id': 'device-abc-123' },
    });
    assert.throws(
      () => verifyGuestRequest(missingKeyReq, { limiter }),
      (err: unknown) => err instanceof AuthError && err.status === 401
    );

    const validReq = new Request('https://example.com/api/agent-action', {
      method: 'POST',
      headers: {
        'x-app-key': 'secret-guest-key',
        'x-device-id': 'device-abc-123',
      },
    });
    const first = verifyGuestRequest(validReq, { limiter });
    assert.equal(first.quota.used, 1);

    const strictLimiter = new GuestRateLimiter();
    strictLimiter.consume('device-xyz-999', 1);
    assert.throws(
      () => strictLimiter.consume('device-xyz-999', 1),
      (err: unknown) => err instanceof AuthError && err.status === 429
    );
  } finally {
    if (prevKey === undefined) {
      delete process.env.GUEST_APP_KEY;
    } else {
      process.env.GUEST_APP_KEY = prevKey;
    }
  }
});

test('Guest mode tools execute statelessly without Firestore and buildGuestGuardrailPrompt includes guardrail', async () => {
  const prompt = buildGuestGuardrailPrompt({
    agentName: 'Nova',
    personaTone: 'chic_energetic',
  });
  assert.match(prompt, /STRICT GUARDRAIL GUEST MODE/);

  const tools = createAgentTools({
    mode: 'guest',
    guestContext: {
      monthlySpent: 1850000,
      monthlyBudgetLimit: 3000000,
    },
  });

  const res = (await tools.log_transaction.execute!(
    {
      amount: 500000,
      type: 'income',
      category: 'Freelance',
      payment_method: 'Transfer',
      description: 'Transfer Masuk Freelance',
      status: 'confirmed',
    },
    { toolCallId: 'guest-tx-1', messages: [] }
  )) as {
    success: boolean;
    transaction: { type: string; category: string; amount: number };
    budgetSummary: { monthlySpent: number };
  };

  assert.equal(res.success, true);
  assert.equal(res.transaction.type, 'income');
  assert.equal(res.transaction.category, 'Freelance');
  assert.equal(res.budgetSummary.monthlySpent, 1850000);
});

test('mightBeTransactionNotification recognizes income transfer notifications', () => {
  assert.equal(
    mightBeTransactionNotification('myBCA', 'Transfer masuk Rp 250.000 berhasil diterima'),
    true
  );
  assert.equal(
    mightBeTransactionNotification('GoPay', 'Top up berhasil Rp 100.000'),
    true
  );
});
