import { generateObject } from 'ai';
import { Timestamp } from 'firebase-admin/firestore';
import { z } from 'zod';
import { advanceBillingDate } from '@/lib/dates';
import { getAdminDb, verifyUserRequest } from '@/lib/firebase-admin';
import { getGeminiModel } from '@/lib/gemini';
import { verifyGuestRequest } from '@/lib/guest-auth';
import { handleRouteError, jsonError } from '@/lib/http';
import { withGeminiRetry } from '@/lib/retry';
import {
  mightBeTransactionNotification,
  sanitizeNotificationText,
} from '@/lib/sanitizer';

export const maxDuration = 30;

const parseNotificationRequestSchema = z.object({
  packageName: z.string().min(1),
  title: z.string().default(''),
  sanitizedText: z.string().min(1),
  timestamp: z.number().int().positive(),
});

const extractedNotificationSchema = z.object({
  isTransaction: z
    .boolean()
    .describe('True hanya jika notifikasi merupakan bukti pembayaran/transfer/QRIS nyata.'),
  amount: z
    .number()
    .nonnegative()
    .describe('Nominal transaksi dalam Rupiah (0 jika bukan transaksi).'),
  type: z.enum(['expense', 'income']).describe('expense untuk pembayaran/keluar, income untuk masuk.'),
  category: z
    .string()
    .describe(
      'Kategori pengeluaran (Food & Drink, Transport, Bills, Shopping, Entertainment, Subscriptions, Other) atau pemasukan (Salary, Transfer Masuk, Freelance, Cashback, Refund, Lainnya).'
    ),
  payment_method: z
    .string()
    .describe('Metode pembayaran: QRIS, Transfer, E-Wallet, atau Cash.'),
  description: z.string().describe('Nama merchant atau ringkasan transaksi.'),
  merchant: z.string().describe('Nama merchant/penerima/layanan jika ada, atau string kosong.'),
});

function inferPaymentMethod(packageName: string, text: string): string {
  const combined = `${packageName} ${text}`.toLowerCase();
  if (combined.includes('qris')) return 'QRIS';
  if (combined.includes('gopay')) return 'E-Wallet';
  if (combined.includes('ovo')) return 'E-Wallet';
  if (combined.includes('dana')) return 'E-Wallet';
  if (combined.includes('shopeepay')) return 'E-Wallet';
  if (combined.includes('bca') || combined.includes('mandiri')) return 'Transfer';
  return 'QRIS';
}

export async function POST(request: Request) {
  try {
    const hasBearer = Boolean(request.headers.get('authorization')?.startsWith('Bearer '));
    let isGuest = false;

    if (hasBearer) {
      await verifyUserRequest(request);
    } else {
      verifyGuestRequest(request, { consumeQuota: false });
      isGuest = true;
    }

    if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()) {
      return jsonError(
        500,
        'SERVER_MISCONFIGURED',
        'Missing GOOGLE_GENERATIVE_AI_API_KEY environment variable'
      );
    }

    const body = await request.json();
    const payload = parseNotificationRequestSchema.parse(body);

    const cleanTitle = sanitizeNotificationText(payload.title);
    const cleanText = sanitizeNotificationText(payload.sanitizedText);

    if (!mightBeTransactionNotification(cleanTitle, cleanText)) {
      return Response.json({
        isTransaction: false,
        status: 'ignored',
      });
    }

    const { object: extracted } = await withGeminiRetry(
      () =>
        generateObject({
          model: getGeminiModel(),
          schema: extractedNotificationSchema,
          maxRetries: 0,
          prompt: [
            'Ekstrak data transaksi keuangan dari notifikasi Android bank/e-wallet Indonesia berikut.',
            'Abaikan notifikasi promo, OTP, login, atau pengingat non-transaksi (set isTransaction=false).',
            `Package: ${payload.packageName}`,
            `Title: ${cleanTitle}`,
            `Text: ${cleanText}`,
          ].join('\n'),
        }),
      { maxRetries: 2, baseDelayMs: 2000 }
    );

    if (!extracted.isTransaction || extracted.amount <= 0) {
      return Response.json({
        isTransaction: false,
        status: 'ignored',
      });
    }

    const normalizedMethod =
      extracted.payment_method || inferPaymentMethod(payload.packageName, cleanText);
    const normalizedExtracted = {
      ...extracted,
      payment_method: normalizedMethod,
    };

    if (isGuest) {
      return Response.json({
        isTransaction: true,
        status: 'pending',
        extracted: normalizedExtracted,
      });
    }

    const db = getAdminDb();

    // Deduplicate identical amount within < 2 minutes
    const eventDate = new Date(payload.timestamp);
    const twoMinutesAgo = Timestamp.fromMillis(
      Math.min(Date.now(), payload.timestamp) - 2 * 60 * 1000
    );

    const recentSnap = await db
      .collection('transactions')
      .where('created_at', '>=', twoMinutesAgo)
      .get();

    const isDuplicate = recentSnap.docs.some((doc) => {
      const data = doc.data();
      return (
        typeof data.amount === 'number' &&
        data.amount === normalizedExtracted.amount
      );
    });

    if (isDuplicate) {
      return Response.json({
        isTransaction: true,
        status: 'duplicate',
        extracted: normalizedExtracted,
      });
    }

    // Auto-Match Subscription (PRD 3.4): if an active subscription due within ±3 days matches name & amount
    if (normalizedExtracted.type === 'expense') {
      const subSnap = await db
        .collection('subscriptions')
        .where('is_active', '==', true)
        .get();

      const threeDaysMs = 3 * 24 * 60 * 60 * 1000;
      const haystack = `${normalizedExtracted.merchant} ${normalizedExtracted.description} ${cleanText}`.toLowerCase();

      for (const subDoc of subSnap.docs) {
        const sub = subDoc.data();
        const subName = String(sub.name ?? '').toLowerCase();
        const subAmount = typeof sub.amount === 'number' ? sub.amount : 0;
        const nextBillingDate: Date = sub.next_billing_date?.toDate?.() ?? new Date(0);

        const nameMatches =
          subName.length >= 3 &&
          (haystack.includes(subName) ||
            subName.split(/\s+/).some((w) => w.length >= 4 && haystack.includes(w)));
        const amountMatches = subAmount > 0 && Math.abs(subAmount - normalizedExtracted.amount) <= Math.max(1000, subAmount * 0.05);
        const dateMatches = Math.abs(eventDate.getTime() - nextBillingDate.getTime()) <= threeDaysMs;

        if (nameMatches && amountMatches && dateMatches) {
          const createdAt = Timestamp.fromDate(eventDate);
          const txRef = await db.collection('transactions').add({
            amount: normalizedExtracted.amount,
            type: 'expense',
            category: 'Subscriptions',
            payment_method: normalizedMethod,
            description: String(sub.name),
            status: 'confirmed',
            raw_notification: cleanText,
            created_at: createdAt,
          });

          const cycle = sub.billing_cycle === 'yearly' ? 'yearly' : 'monthly';
          const updatedNextDate = Timestamp.fromDate(advanceBillingDate(nextBillingDate, cycle));
          await subDoc.ref.update({ next_billing_date: updatedNextDate });

          return Response.json({
            isTransaction: true,
            status: 'confirmed',
            autoMatchedSubscription: String(sub.name),
            transactionId: txRef.id,
            extracted: {
              ...normalizedExtracted,
              category: 'Subscriptions',
              description: String(sub.name),
            },
          });
        }
      }
    }

    const createdAt = Timestamp.fromDate(eventDate);
    const txRef = await db.collection('transactions').add({
      amount: normalizedExtracted.amount,
      type: normalizedExtracted.type,
      category: normalizedExtracted.category,
      payment_method: normalizedMethod,
      description: normalizedExtracted.description,
      status: 'pending',
      raw_notification: cleanText,
      created_at: createdAt,
    });

    return Response.json({
      isTransaction: true,
      status: 'pending',
      transactionId: txRef.id,
      extracted: normalizedExtracted,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
