import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueuedNotification } from '@/types/nova';

const QUEUE_STORAGE_KEY = 'nova_offline_notification_queue';

export async function getQueuedNotifications(): Promise<QueuedNotification[]> {
  try {
    const raw = await AsyncStorage.getItem(QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function enqueueOfflineNotification(
  item: Omit<QueuedNotification, 'id'>
): Promise<QueuedNotification> {
  const queue = await getQueuedNotifications();
  const entry: QueuedNotification = {
    ...item,
    id: `${item.timestamp}-${Math.random().toString(36).slice(2, 8)}`,
  };
  queue.push(entry);
  await AsyncStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(queue));
  return entry;
}

export async function flushOfflineNotifications(
  sendFn: (item: QueuedNotification) => Promise<void>
): Promise<{ flushed: number; remaining: number }> {
  const queue = await getQueuedNotifications();
  if (queue.length === 0) {
    return { flushed: 0, remaining: 0 };
  }

  const remaining: QueuedNotification[] = [];
  let flushed = 0;

  for (const item of queue) {
    try {
      await sendFn(item);
      flushed += 1;
    } catch {
      remaining.push(item);
    }
  }

  await AsyncStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(remaining));
  return { flushed, remaining: remaining.length };
}
