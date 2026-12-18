import NetInfo from '@react-native-community/netinfo';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { sendParseNotificationToBackend } from './api';
import { guestInsertTransaction } from './guest-sqlite';
import { getStoredAppMode } from './mmkv';
import { repoUpdateTransaction } from './repository';
import {
  DuplicateNotificationTracker,
  extractQuickAmount,
  isAllowedPaymentPackage,
  isTransactionKeywordMatch,
  sanitizeNotificationText,
} from './notification-sanitizer';
import { enqueueOfflineNotification } from './sync-queue';
import { formatRupiah } from '@/theme/tokens';
import { Subscription } from '@/types/nova';

const QRIS_CATEGORY_ID = 'NOVA_QRIS_CONFIRM';
const dedupTracker = new DuplicateNotificationTracker();

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function configureNotificationActions() {
  if (Platform.OS === 'web') return;

  await Notifications.setNotificationCategoryAsync(QRIS_CATEGORY_ID, [
    {
      identifier: 'CONFIRM_NOW',
      buttonTitle: 'Catat Sekarang',
      options: { opensAppToForeground: false },
    },
    {
      identifier: 'KEEP_VAULT',
      buttonTitle: 'Simpan di Vault',
      options: { opensAppToForeground: false },
    },
  ]);

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('nova-reminders', {
      name: 'Nova Pengingat & QRIS',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#F43F5E',
    });
  }
}

export function attachNotificationActionListener() {
  return Notifications.addNotificationResponseReceivedListener(async (response) => {
    const actionId = response.actionIdentifier;
    const data = response.notification.request.content.data as { transactionId?: string } | undefined;
    const txId = data?.transactionId;
    if (!txId) return;

    if (actionId === 'CONFIRM_NOW') {
      await repoUpdateTransaction(txId, { status: 'confirmed' }).catch(() => {});
    }
  });
}

/**
 * Schedules H-3 and H-0 reminders for active subscriptions.
 */
export async function scheduleSubscriptionReminders(subscriptions: Subscription[]) {
  if (Platform.OS === 'web') return;

  const existing = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    existing
      .filter((item) => item.content.data?.kind === 'subscription_reminder')
      .map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier))
  );

  const nowMs = Date.now();
  for (const sub of subscriptions) {
    if (!sub.is_active) continue;
    const dueDate = new Date(sub.next_billing_date);
    if (Number.isNaN(dueDate.getTime())) continue;

    const remindDays = sub.remind_days_before ?? 3;
    const h3Date = new Date(dueDate.getTime() - remindDays * 24 * 60 * 60 * 1000);
    h3Date.setHours(9, 0, 0, 0);

    if (h3Date.getTime() > nowMs) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: `Pengingat Tagihan H-${remindDays}`,
          body: `${sub.name} (${formatRupiah(sub.amount)}) jatuh tempo ${remindDays} hari lagi via ${sub.payment_method}.`,
          data: { kind: 'subscription_reminder', subscriptionId: sub.id },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: h3Date,
        },
      });
    }

    const h0Date = new Date(dueDate.getTime());
    h0Date.setHours(9, 0, 0, 0);
    if (h0Date.getTime() > nowMs) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Tagihan Jatuh Tempo Hari Ini',
          body: `${sub.name} (${formatRupiah(sub.amount)}) jatuh tempo hari ini.`,
          data: { kind: 'subscription_reminder', subscriptionId: sub.id },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: h0Date,
        },
      });
    }
  }
}

/**
 * Processes an incoming Android notification payload from NotificationListenerService.
 * Runs local pre-filtering, redaction, 2-minute deduplication, and online/offline routing.
 */
export async function handleIncomingPaymentNotification(raw: {
  app?: string;
  title?: string;
  text?: string;
  time?: string | number;
}) {
  const packageName = String(raw.app ?? '');
  const title = String(raw.title ?? '');
  const text = String(raw.text ?? '');
  const timestamp = typeof raw.time === 'number' ? raw.time : Date.now();

  if (!isAllowedPaymentPackage(packageName)) return;
  if (!isTransactionKeywordMatch(title, text)) return;

  const sanitizedText = sanitizeNotificationText(text);
  const amount = extractQuickAmount(sanitizedText);
  if (amount !== null && dedupTracker.isDuplicate(amount, timestamp)) {
    return;
  }

  const netState = await NetInfo.fetch();
  if (!netState.isConnected) {
    await enqueueOfflineNotification({
      packageName,
      title: sanitizeNotificationText(title),
      sanitizedText,
      timestamp,
    });
    return;
  }

  try {
    const mode = getStoredAppMode() ?? 'owner';
    const res = await sendParseNotificationToBackend(
      {
        packageName,
        title: sanitizeNotificationText(title),
        sanitizedText,
        timestamp,
      },
      mode
    );

    let txId = res.transactionId;
    if (mode === 'guest' && res.isTransaction && res.extracted) {
      const saved = await guestInsertTransaction({
        amount: res.extracted.amount,
        type: res.extracted.type ?? 'expense',
        category: res.extracted.category,
        payment_method: res.extracted.payment_method,
        description: res.extracted.description,
        status: 'pending',
        raw_notification: sanitizedText,
        created_at: new Date(timestamp).toISOString(),
      });
      txId = saved.id;
    }

    if (res.isTransaction && res.status === 'pending' && res.extracted && txId) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title:
            res.extracted.type === 'income'
              ? 'Pemasukan Terdeteksi'
              : 'Transaksi QRIS Terdeteksi',
          body: `${res.extracted.description} (${formatRupiah(res.extracted.amount)}) via ${res.extracted.payment_method}`,
          categoryIdentifier: QRIS_CATEGORY_ID,
          data: { transactionId: txId },
        },
        trigger: null,
      });
    }
  } catch {
    await enqueueOfflineNotification({
      packageName,
      title: sanitizeNotificationText(title),
      sanitizedText,
      timestamp,
    });
  }
}
