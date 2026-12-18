import crypto from 'node:crypto';
import { tool } from 'ai';
import { Firestore, Timestamp } from 'firebase-admin/firestore';
import { z } from 'zod';
import {
  advanceBillingDate,
  getCurrentMonthStart,
  parseIsoToTimestamp,
  serializeTimestamp,
} from './dates';
import { fetchSportsUpdate } from './sports';

export interface GuestLocalContext {
  monthlySpent?: number;
  monthlyBudgetLimit?: number;
  subscriptions?: Array<{
    id: string;
    name: string;
    amount: number;
    billing_cycle: 'monthly' | 'yearly';
    next_billing_date: string;
    payment_method: string;
    is_active: boolean;
    remind_days_before: number;
  }>;
  tasks?: Array<{
    id: string;
    title: string;
    scheduled_at: string;
    is_completed: boolean;
  }>;
  vaultItems?: Array<{
    id: string;
    title: string;
    summary: string;
    source_type: 'YouTube' | 'Article' | 'Note';
    source_url: string;
    tags: string[];
    created_at: string;
  }>;
}

export interface ToolContext {
  db?: Firestore | null;
  mode?: 'owner' | 'guest';
  guestContext?: GuestLocalContext;
}

function buildBudgetSummary(monthlySpent: number, monthlyLimit: number) {
  const usagePercent = monthlyLimit > 0 ? Math.round((monthlySpent / monthlyLimit) * 100) : 0;
  return {
    monthlySpent,
    monthlyLimit,
    usagePercent,
    isWarning: monthlyLimit > 0 && usagePercent >= 80,
  };
}

async function computeMonthlyBudgetStatus(
  ctx: ToolContext,
  limitOverride?: number
) {
  if (ctx.mode === 'guest' || !ctx.db) {
    const spent = ctx.guestContext?.monthlySpent ?? 0;
    const limit = limitOverride ?? ctx.guestContext?.monthlyBudgetLimit ?? 0;
    return buildBudgetSummary(spent, limit);
  }

  const db = ctx.db;
  const monthStart = getCurrentMonthStart();
  const [txSnap, prefSnap] = await Promise.all([
    db.collection('transactions').where('created_at', '>=', monthStart).get(),
    limitOverride !== undefined
      ? Promise.resolve(null)
      : db.collection('agent_memory').doc('preferences').get(),
  ]);

  let monthlySpent = 0;
  for (const doc of txSnap.docs) {
    const data = doc.data();
    if (data.status === 'confirmed' && data.type === 'expense' && typeof data.amount === 'number') {
      monthlySpent += data.amount;
    }
  }

  const prefData = prefSnap?.exists ? prefSnap.data() : undefined;
  const monthlyLimit =
    limitOverride ??
    (typeof prefData?.monthly_budget_limit === 'number' ? prefData.monthly_budget_limit : 0);

  return buildBudgetSummary(monthlySpent, monthlyLimit);
}

function parseMemoryValue(key: string, rawValue: string): unknown {
  if (key === 'monthly_budget_limit') {
    const num = Number(String(rawValue).replace(/[^\d.-]/g, ''));
    if (!Number.isNaN(num) && num >= 0) return num;
  }
  if (key === 'voice_enabled') {
    return rawValue === 'true';
  }
  if (key === 'favorite_teams') {
    try {
      return JSON.parse(rawValue);
    } catch {
      return { custom: [rawValue] };
    }
  }
  const trimmed = rawValue.trim();
  if (
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'))
  ) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return rawValue;
    }
  }
  return rawValue;
}

export function createAgentTools(ctx: ToolContext) {
  const isGuest = ctx.mode === 'guest' || !ctx.db;

  return {
    log_transaction: tool({
      description:
        'Catat transaksi pengeluaran atau pemasukan dan tampilkan Finance Card.',
      inputSchema: z.object({
        amount: z.number().positive().describe('Nominal transaksi dalam Rupiah (angka positif).'),
        type: z.enum(['expense', 'income']).describe('Jenis transaksi: expense atau income.'),
        category: z
          .string()
          .describe(
            'Kategori pengeluaran (Food & Drink, Transport, Bills, Shopping, Entertainment, Subscriptions, Other) atau pemasukan (Salary, Transfer Masuk, Freelance, Cashback, Refund, Lainnya).'
          ),
        payment_method: z
          .string()
          .describe('Metode pembayaran: QRIS, Cash, Transfer, atau E-Wallet.'),
        description: z.string().describe('Nama merchant atau deskripsi singkat transaksi.'),
        status: z
          .enum(['confirmed', 'pending'])
          .default('confirmed')
          .describe('Status transaksi; default confirmed untuk input chat langsung.'),
      }),
      execute: async (input) => {
        const createdAt = Timestamp.now();
        const docData = {
          amount: input.amount,
          type: input.type,
          category: input.category,
          payment_method: input.payment_method,
          description: input.description,
          status: input.status,
          raw_notification: '',
          created_at: createdAt,
        };

        let txId = `tx-${crypto.randomUUID()}`;
        if (!isGuest && ctx.db) {
          const docRef = await ctx.db.collection('transactions').add(docData);
          txId = docRef.id;
        }

        const prevSpent = ctx.guestContext?.monthlySpent ?? 0;
        const nextGuestSpent =
          input.type === 'expense' && input.status === 'confirmed'
            ? prevSpent + input.amount
            : prevSpent;
        const budgetSummary = isGuest
          ? buildBudgetSummary(nextGuestSpent, ctx.guestContext?.monthlyBudgetLimit ?? 0)
          : await computeMonthlyBudgetStatus(ctx);

        return {
          success: true,
          cardType: 'finance' as const,
          transaction: {
            id: txId,
            ...docData,
            created_at: createdAt.toDate().toISOString(),
          },
          budgetSummary,
        };
      },
    }),

    manage_subscription: tool({
      description:
        'Buat, tampilkan, ubah, atau toggle status tagihan langganan rutin dan hitung beban bulanan.',
      inputSchema: z.object({
        action: z
          .enum(['create', 'list', 'toggle', 'update', 'delete'])
          .describe('Aksi pada koleksi subscriptions.'),
        subscription_id: z
          .string()
          .optional()
          .describe('ID dokumen langganan jika diketahui (untuk toggle/update/delete).'),
        name: z.string().optional().describe('Nama layanan langganan (mis. Spotify Premium, Netflix).'),
        amount: z.number().positive().optional().describe('Nominal tagihan dalam Rupiah.'),
        billing_cycle: z
          .enum(['monthly', 'yearly'])
          .optional()
          .describe('Siklus tagihan: monthly atau yearly.'),
        next_billing_date: z
          .string()
          .optional()
          .describe('Tanggal jatuh tempo berikutnya dalam format ISO-8601.'),
        payment_method: z
          .string()
          .optional()
          .describe('Metode pembayaran yang digunakan (QRIS, E-Wallet, Transfer, Card).'),
        is_active: z.boolean().optional().describe('Status aktif langganan.'),
        remind_days_before: z
          .number()
          .int()
          .min(0)
          .max(30)
          .optional()
          .describe('Jumlah hari pengingat sebelum jatuh tempo (default 3).'),
      }),
      execute: async (input) => {
        if (isGuest || !ctx.db) {
          const localSubs = ctx.guestContext?.subscriptions ?? [];

          if (input.action === 'create') {
            const cycle = input.billing_cycle ?? 'monthly';
            const nextDateIso = input.next_billing_date
              ? parseIsoToTimestamp(input.next_billing_date).toDate().toISOString()
              : advanceBillingDate(new Date(), cycle).toISOString();
            return {
              success: true,
              cardType: 'subscription' as const,
              action: 'create',
              subscription: {
                id: `sub-${crypto.randomUUID()}`,
                name: input.name?.trim() || 'Langganan Baru',
                amount: input.amount ?? 0,
                billing_cycle: cycle,
                next_billing_date: nextDateIso,
                payment_method: input.payment_method || 'E-Wallet',
                is_active: input.is_active ?? true,
                remind_days_before: input.remind_days_before ?? 3,
              },
            };
          }

          if (input.action === 'list') {
            const nowMs = Date.now();
            const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
            let totalMonthlyFixedCost = 0;
            let upcomingCount = 0;
            for (const sub of localSubs) {
              if (!sub.is_active) continue;
              totalMonthlyFixedCost +=
                sub.billing_cycle === 'yearly' ? Math.round(sub.amount / 12) : sub.amount;
              const nextMs = new Date(sub.next_billing_date).getTime();
              if (nextMs >= nowMs - 24 * 60 * 60 * 1000 && nextMs <= nowMs + sevenDaysMs) {
                upcomingCount += 1;
              }
            }
            return {
              success: true,
              cardType: 'subscription' as const,
              action: 'list',
              subscriptions: localSubs,
              totalMonthlyFixedCost,
              upcomingCount,
            };
          }

          const search = (input.name ?? '').toLowerCase();
          const matched =
            localSubs.find((s) => s.id === input.subscription_id) ??
            localSubs.find((s) => search && s.name.toLowerCase().includes(search));

          if (!matched) {
            return {
              success: false,
              cardType: 'subscription' as const,
              action: input.action,
              message: `Langganan "${input.name ?? input.subscription_id ?? ''}" tidak ditemukan.`,
            };
          }

          if (input.action === 'delete') {
            return {
              success: true,
              cardType: 'subscription' as const,
              action: 'delete',
              deletedId: matched.id,
              name: matched.name,
            };
          }

          const updatedSub = {
            ...matched,
            name: input.name ?? matched.name,
            amount: input.amount ?? matched.amount,
            billing_cycle: input.billing_cycle ?? matched.billing_cycle,
            next_billing_date: input.next_billing_date ?? matched.next_billing_date,
            payment_method: input.payment_method ?? matched.payment_method,
            is_active:
              input.action === 'toggle'
                ? (input.is_active ?? !matched.is_active)
                : (input.is_active ?? matched.is_active),
            remind_days_before: input.remind_days_before ?? matched.remind_days_before,
          };

          return {
            success: true,
            cardType: 'subscription' as const,
            action: input.action,
            subscription: updatedSub,
          };
        }

        const col = ctx.db.collection('subscriptions');

        if (input.action === 'create') {
          const name = input.name?.trim() || 'Langganan Baru';
          const amount = input.amount ?? 0;
          const cycle = input.billing_cycle ?? 'monthly';
          const nextDate = input.next_billing_date
            ? parseIsoToTimestamp(input.next_billing_date)
            : Timestamp.fromDate(advanceBillingDate(new Date(), cycle));

          const newSub = {
            name,
            amount,
            billing_cycle: cycle,
            next_billing_date: nextDate,
            payment_method: input.payment_method || 'E-Wallet',
            is_active: input.is_active ?? true,
            remind_days_before: input.remind_days_before ?? 3,
          };

          const ref = await col.add(newSub);
          return {
            success: true,
            cardType: 'subscription' as const,
            action: 'create',
            subscription: {
              id: ref.id,
              ...newSub,
              next_billing_date: nextDate.toDate().toISOString(),
            },
          };
        }

        if (input.action === 'toggle' || input.action === 'update' || input.action === 'delete') {
          let targetDoc = input.subscription_id
            ? await col.doc(input.subscription_id).get()
            : null;

          if ((!targetDoc || !targetDoc.exists) && input.name) {
            const snap = await col.get();
            const search = input.name.toLowerCase();
            targetDoc =
              snap.docs.find((d) => String(d.data().name ?? '').toLowerCase().includes(search)) ??
              null;
          }

          if (!targetDoc || !targetDoc.exists) {
            return {
              success: false,
              cardType: 'subscription' as const,
              action: input.action,
              message: `Langganan "${input.name ?? input.subscription_id ?? ''}" tidak ditemukan.`,
            };
          }

          if (input.action === 'delete') {
            await targetDoc.ref.delete();
            return {
              success: true,
              cardType: 'subscription' as const,
              action: 'delete',
              deletedId: targetDoc.id,
              name: targetDoc.data()?.name,
            };
          }

          const current = targetDoc.data() ?? {};
          const updates: Record<string, unknown> = {};
          if (input.action === 'toggle') {
            updates.is_active = input.is_active ?? !Boolean(current.is_active);
          } else {
            if (input.name !== undefined) updates.name = input.name;
            if (input.amount !== undefined) updates.amount = input.amount;
            if (input.billing_cycle !== undefined) updates.billing_cycle = input.billing_cycle;
            if (input.next_billing_date !== undefined) {
              updates.next_billing_date = parseIsoToTimestamp(input.next_billing_date);
            }
            if (input.payment_method !== undefined) updates.payment_method = input.payment_method;
            if (input.is_active !== undefined) updates.is_active = input.is_active;
            if (input.remind_days_before !== undefined) {
              updates.remind_days_before = input.remind_days_before;
            }
          }

          await targetDoc.ref.update(updates);
          const merged = { ...current, ...updates };
          return {
            success: true,
            cardType: 'subscription' as const,
            action: input.action,
            subscription: {
              id: targetDoc.id,
              name: merged.name,
              amount: merged.amount,
              billing_cycle: merged.billing_cycle,
              payment_method: merged.payment_method,
              is_active: merged.is_active,
              remind_days_before: merged.remind_days_before ?? 3,
              next_billing_date: serializeTimestamp(merged.next_billing_date),
            },
          };
        }

        const snap = await col.orderBy('next_billing_date', 'asc').get();
        const nowMs = Date.now();
        const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

        let totalMonthlyFixedCost = 0;
        let upcomingCount = 0;

        const subscriptions = snap.docs.map((doc) => {
          const data = doc.data();
          const nextDateIso = serializeTimestamp(data.next_billing_date);
          const nextMs = new Date(nextDateIso).getTime();
          const amount = typeof data.amount === 'number' ? data.amount : 0;
          const isActive = Boolean(data.is_active);

          if (isActive) {
            totalMonthlyFixedCost +=
              data.billing_cycle === 'yearly' ? Math.round(amount / 12) : amount;
            if (nextMs >= nowMs - 24 * 60 * 60 * 1000 && nextMs <= nowMs + sevenDaysMs) {
              upcomingCount += 1;
            }
          }

          return {
            id: doc.id,
            name: String(data.name ?? ''),
            amount,
            billing_cycle: (data.billing_cycle === 'yearly' ? 'yearly' : 'monthly') as
              | 'monthly'
              | 'yearly',
            next_billing_date: nextDateIso,
            payment_method: String(data.payment_method ?? 'E-Wallet'),
            is_active: isActive,
            remind_days_before:
              typeof data.remind_days_before === 'number' ? data.remind_days_before : 3,
          };
        });

        return {
          success: true,
          cardType: 'subscription' as const,
          action: 'list',
          subscriptions,
          totalMonthlyFixedCost,
          upcomingCount,
        };
      },
    }),

    manage_task_schedule: tool({
      description:
        'Buat agenda/tugas baru dengan pengecekan bentrok jadwal, tandai selesai, atau tampilkan daftar jadwal.',
      inputSchema: z.object({
        action: z
          .enum(['create', 'complete', 'list', 'delete'])
          .describe('Aksi pada koleksi tasks_schedules.'),
        task_id: z.string().optional().describe('ID dokumen tugas jika diketahui.'),
        title: z.string().optional().describe('Judul agenda atau tugas.'),
        scheduled_at: z
          .string()
          .optional()
          .describe('Waktu jadwal dalam format ISO-8601 (mis. 2026-12-17T18:00:00+07:00).'),
        is_completed: z.boolean().optional().describe('Status selesai tugas.'),
      }),
      execute: async (input) => {
        if (isGuest || !ctx.db) {
          const localTasks = ctx.guestContext?.tasks ?? [];
          const thirtyMinMs = 30 * 60 * 1000;

          if (input.action === 'create') {
            const title = input.title?.trim() || 'Tugas Baru';
            const scheduledTs = parseIsoToTimestamp(input.scheduled_at);
            const targetMs = scheduledTs.toMillis();
            const conflicts = localTasks
              .filter((t) => !t.is_completed && Math.abs(new Date(t.scheduled_at).getTime() - targetMs) <= thirtyMinMs);

            return {
              success: true,
              cardType: 'schedule' as const,
              action: 'create',
              task: {
                id: `task-${crypto.randomUUID()}`,
                title,
                scheduled_at: scheduledTs.toDate().toISOString(),
                is_completed: false,
              },
              conflicts,
            };
          }

          if (input.action === 'list') {
            return {
              success: true,
              cardType: 'schedule' as const,
              action: 'list',
              tasks: localTasks.slice(0, 25),
            };
          }

          const search = (input.title ?? '').toLowerCase();
          const matched =
            localTasks.find((t) => t.id === input.task_id) ??
            localTasks.find((t) => search && t.title.toLowerCase().includes(search));

          if (!matched) {
            return {
              success: false,
              cardType: 'schedule' as const,
              action: input.action,
              message: `Tugas "${input.title ?? input.task_id ?? ''}" tidak ditemukan.`,
            };
          }

          if (input.action === 'delete') {
            return {
              success: true,
              cardType: 'schedule' as const,
              action: 'delete',
              deletedId: matched.id,
            };
          }

          return {
            success: true,
            cardType: 'schedule' as const,
            action: 'complete',
            task: {
              ...matched,
              is_completed: input.is_completed ?? true,
            },
          };
        }

        const col = ctx.db.collection('tasks_schedules');

        if (input.action === 'create') {
          const title = input.title?.trim() || 'Tugas Baru';
          const scheduledTs = parseIsoToTimestamp(input.scheduled_at);
          const targetMs = scheduledTs.toMillis();
          const thirtyMinMs = 30 * 60 * 1000;

          const conflictSnap = await col.where('is_completed', '==', false).get();

          const conflicts = conflictSnap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                title: String(data.title ?? ''),
                scheduledAtIso: serializeTimestamp(data.scheduled_at),
              };
            })
            .filter((item) => {
              const itemMs = new Date(item.scheduledAtIso).getTime();
              return Math.abs(itemMs - targetMs) <= thirtyMinMs;
            })
            .map((item) => ({
              id: item.id,
              title: item.title,
              scheduled_at: item.scheduledAtIso,
            }));

          const newTask = {
            title,
            scheduled_at: scheduledTs,
            is_completed: false,
          };
          const ref = await col.add(newTask);

          return {
            success: true,
            cardType: 'schedule' as const,
            action: 'create',
            task: {
              id: ref.id,
              title,
              scheduled_at: scheduledTs.toDate().toISOString(),
              is_completed: false,
            },
            conflicts,
          };
        }

        if (input.action === 'complete' || input.action === 'delete') {
          let targetDoc = input.task_id ? await col.doc(input.task_id).get() : null;

          if ((!targetDoc || !targetDoc.exists) && input.title) {
            const snap = await col.get();
            const search = input.title.toLowerCase();
            targetDoc =
              snap.docs.find((d) => String(d.data().title ?? '').toLowerCase().includes(search)) ??
              null;
          }

          if (!targetDoc || !targetDoc.exists) {
            return {
              success: false,
              cardType: 'schedule' as const,
              action: input.action,
              message: `Tugas "${input.title ?? input.task_id ?? ''}" tidak ditemukan.`,
            };
          }

          if (input.action === 'delete') {
            await targetDoc.ref.delete();
            return {
              success: true,
              cardType: 'schedule' as const,
              action: 'delete',
              deletedId: targetDoc.id,
            };
          }

          const completed = input.is_completed ?? true;
          await targetDoc.ref.update({ is_completed: completed });
          const data = targetDoc.data() ?? {};

          return {
            success: true,
            cardType: 'schedule' as const,
            action: 'complete',
            task: {
              id: targetDoc.id,
              title: String(data.title ?? ''),
              scheduled_at: serializeTimestamp(data.scheduled_at),
              is_completed: completed,
            },
          };
        }

        const snap = await col.orderBy('scheduled_at', 'asc').limit(25).get();
        const tasks = snap.docs.map((doc) => {
          const data = doc.data();
          return {
            id: doc.id,
            title: String(data.title ?? ''),
            scheduled_at: serializeTimestamp(data.scheduled_at),
            is_completed: Boolean(data.is_completed),
          };
        });

        return {
          success: true,
          cardType: 'schedule' as const,
          action: 'list',
          tasks,
        };
      },
    }),

    save_or_search_vault: tool({
      description:
        'Simpan rangkuman artikel, video YouTube, atau catatan riset ke knowledge_vault, atau cari arsip Vault.',
      inputSchema: z.object({
        action: z.enum(['save', 'search']).describe('Aksi: save atau search di knowledge_vault.'),
        title: z.string().optional().describe('Judul catatan atau artikel/video.'),
        summary: z.string().optional().describe('Ringkasan 3 poin inti riset atau catatan.'),
        source_type: z
          .enum(['YouTube', 'Article', 'Note'])
          .optional()
          .describe('Jenis sumber: YouTube, Article, atau Note.'),
        source_url: z.string().optional().describe('URL tautan asli jika ada.'),
        tags: z.array(z.string()).optional().describe('Daftar tag topik.'),
        query: z.string().optional().describe('Kata kunci pencarian saat action=search.'),
      }),
      execute: async (input) => {
        if (isGuest || !ctx.db) {
          if (input.action === 'save') {
            return {
              success: true,
              cardType: 'research' as const,
              action: 'save',
              item: {
                id: `vault-${crypto.randomUUID()}`,
                title: input.title?.trim() || 'Catatan Vault',
                summary: input.summary?.trim() || '',
                source_type: input.source_type ?? 'Note',
                source_url: input.source_url?.trim() || '',
                tags: input.tags ?? [],
                created_at: new Date().toISOString(),
              },
            };
          }

          const rawQuery = (input.query ?? input.title ?? '').trim().toLowerCase();
          const filterTags = (input.tags ?? []).map((t) => t.toLowerCase());
          const items = (ctx.guestContext?.vaultItems ?? [])
            .filter((item) => {
              if (!rawQuery && filterTags.length === 0) return true;
              const haystack = `${item.title} ${item.summary} ${item.tags.join(' ')}`.toLowerCase();
              const matchesQuery = !rawQuery || haystack.includes(rawQuery);
              const matchesTags =
                filterTags.length === 0 ||
                filterTags.some((t) => item.tags.some((it) => it.toLowerCase().includes(t)));
              return matchesQuery && matchesTags;
            })
            .slice(0, 10);

          return {
            success: true,
            cardType: 'research' as const,
            action: 'search',
            items,
          };
        }

        const col = ctx.db.collection('knowledge_vault');

        if (input.action === 'save') {
          const createdAt = Timestamp.now();
          const entry = {
            title: input.title?.trim() || 'Catatan Vault',
            summary: input.summary?.trim() || '',
            source_type: input.source_type ?? 'Note',
            source_url: input.source_url?.trim() || '',
            tags: input.tags ?? [],
            created_at: createdAt,
          };
          const ref = await col.add(entry);
          return {
            success: true,
            cardType: 'research' as const,
            action: 'save',
            item: {
              id: ref.id,
              ...entry,
              created_at: createdAt.toDate().toISOString(),
            },
          };
        }

        const snap = await col.orderBy('created_at', 'desc').limit(100).get();
        const rawQuery = (input.query ?? input.title ?? '').trim().toLowerCase();
        const filterTags = (input.tags ?? []).map((t) => t.toLowerCase());

        const items = snap.docs
          .map((doc) => {
            const data = doc.data();
            return {
              id: doc.id,
              title: String(data.title ?? ''),
              summary: String(data.summary ?? ''),
              source_type: (data.source_type ?? 'Note') as 'YouTube' | 'Article' | 'Note',
              source_url: String(data.source_url ?? ''),
              tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
              created_at: serializeTimestamp(data.created_at),
            };
          })
          .filter((item) => {
            if (!rawQuery && filterTags.length === 0) return true;
            const haystack = `${item.title} ${item.summary} ${item.tags.join(' ')}`.toLowerCase();
            const matchesQuery = !rawQuery || haystack.includes(rawQuery);
            const matchesTags =
              filterTags.length === 0 ||
              filterTags.some((t) => item.tags.some((it) => it.toLowerCase().includes(t)));
            return matchesQuery && matchesTags;
          })
          .slice(0, 10);

        return {
          success: true,
          cardType: 'research' as const,
          action: 'search',
          items,
        };
      },
    }),

    get_sports_update: tool({
      description:
        'Ambil skor pertandingan terbaru, klasemen, atau jadwal untuk NBA dan liga sepak bola utama.',
      inputSchema: z.object({
        sport: z.enum(['nba', 'football']).describe('Cabang olahraga: nba atau football.'),
        team_or_league: z
          .string()
          .describe('Nama tim atau liga (mis. Lakers, Arsenal, Premier League, Champions League).'),
        query_type: z
          .enum(['scores', 'standings', 'schedule'])
          .describe('Jenis informasi: scores, standings, atau schedule.'),
      }),
      execute: async (input) => {
        const result = await fetchSportsUpdate(input);
        return {
          success: result.available,
          cardType: 'scoreboard' as const,
          ...result,
        };
      },
    }),

    update_agent_memory: tool({
      description:
        'Perbarui preferensi jangka panjang dan pengaturan karakter di preferensi agen.',
      inputSchema: z.object({
        key: z
          .string()
          .describe(
            'Nama field preferensi: agent_name, persona_tone, user_greeting, avatar_uri, voice_enabled, favorite_teams, monthly_budget_limit, atau morning_briefing_time.'
          ),
        value: z
          .string()
          .describe(
            'Nilai baru dalam bentuk string. Untuk angka kirim mis. "3000000", boolean "true"/"false", atau objek/array kirim JSON string.'
          ),
      }),
      execute: async (input) => {
        const key = input.key.trim();
        const parsedValue = parseMemoryValue(key, input.value);

        if (!isGuest && ctx.db) {
          const prefRef = ctx.db.collection('agent_memory').doc('preferences');
          await prefRef.set(
            {
              [key]: parsedValue,
              updated_at: Timestamp.now(),
            },
            { merge: true }
          );
        }

        return {
          success: true,
          cardType: 'memory' as const,
          key,
          value: parsedValue,
        };
      },
    }),
  };
}
