import {
  guestDeleteSubscription,
  guestDeleteTask,
  guestDeleteTransaction,
  guestInsertTransaction,
  guestInsertVaultItem,
  guestSavePreferences,
  guestToggleSubscription,
  guestToggleTask,
  guestUpdateTransaction,
  guestUpsertSubscription,
  guestUpsertTask,
  resetAllGuestSqliteData,
} from './guest-sqlite';
import {
  addTaskLocal,
  addTransactionLocal,
  addVaultNoteLocal,
  deleteTransaction as firestoreDeleteTransaction,
  savePreferences as firestoreSavePreferences,
  toggleSubscriptionActive as firestoreToggleSubscription,
  toggleTaskComplete as firestoreToggleTask,
  updateTransaction as firestoreUpdateTransaction,
} from './firebase';
import { clearAllGuestMmkvData, getStoredAppMode } from './mmkv';
import {
  AgentPreferences,
  AppMode,
  ToolCardPayload,
  Transaction,
} from '@/types/nova';

type GuestChangeListener = () => void;
const guestListeners = new Set<GuestChangeListener>();

export function subscribeGuestDataChanges(listener: GuestChangeListener): () => void {
  guestListeners.add(listener);
  return () => {
    guestListeners.delete(listener);
  };
}

export function notifyGuestDataChanged() {
  for (const listener of guestListeners) {
    listener();
  }
}

function resolveMode(explicitMode?: AppMode | null): AppMode {
  return explicitMode ?? getStoredAppMode() ?? 'owner';
}

export async function repoAddTransaction(
  input: {
    amount: number;
    type: 'expense' | 'income';
    category: string;
    payment_method: string;
    description: string;
    status?: 'confirmed' | 'pending';
    raw_notification?: string;
  },
  mode?: AppMode | null
) {
  if (resolveMode(mode) === 'guest') {
    await guestInsertTransaction(input);
    notifyGuestDataChanged();
    return;
  }
  await addTransactionLocal(input);
}

export async function repoUpdateTransaction(
  id: string,
  updates: Partial<
    Pick<Transaction, 'amount' | 'type' | 'category' | 'payment_method' | 'description' | 'status'>
  >,
  mode?: AppMode | null
) {
  if (resolveMode(mode) === 'guest') {
    await guestUpdateTransaction(id, updates);
    notifyGuestDataChanged();
    return;
  }
  await firestoreUpdateTransaction(id, updates);
}

export async function repoDeleteTransaction(id: string, mode?: AppMode | null) {
  if (resolveMode(mode) === 'guest') {
    await guestDeleteTransaction(id);
    notifyGuestDataChanged();
    return;
  }
  await firestoreDeleteTransaction(id);
}

export async function repoAddTask(title: string, scheduledAt: Date, mode?: AppMode | null) {
  if (resolveMode(mode) === 'guest') {
    await guestUpsertTask({ title, scheduled_at: scheduledAt.toISOString(), is_completed: false });
    notifyGuestDataChanged();
    return;
  }
  await addTaskLocal(title, scheduledAt);
}

export async function repoToggleTask(id: string, nextCompleted: boolean, mode?: AppMode | null) {
  if (resolveMode(mode) === 'guest') {
    await guestToggleTask(id, nextCompleted);
    notifyGuestDataChanged();
    return;
  }
  await firestoreToggleTask(id, nextCompleted);
}

export async function repoToggleSubscription(id: string, nextActive: boolean, mode?: AppMode | null) {
  if (resolveMode(mode) === 'guest') {
    await guestToggleSubscription(id, nextActive);
    notifyGuestDataChanged();
    return;
  }
  await firestoreToggleSubscription(id, nextActive);
}

export async function repoAddVaultNote(
  input: {
    title: string;
    summary: string;
    source_type?: 'YouTube' | 'Article' | 'Note';
    source_url?: string;
    tags?: string[];
  },
  mode?: AppMode | null
) {
  if (resolveMode(mode) === 'guest') {
    await guestInsertVaultItem(input);
    notifyGuestDataChanged();
    return;
  }
  await addVaultNoteLocal(input);
}

export async function repoSavePreferences(
  updates: Partial<AgentPreferences>,
  mode?: AppMode | null
) {
  if (resolveMode(mode) === 'guest') {
    await guestSavePreferences(updates);
    notifyGuestDataChanged();
    return;
  }
  await firestoreSavePreferences(updates);
}

/**
 * Applies stateless tool call payloads returned by `/api/agent-action` directly to local SQLite/MMKV.
 */
export async function applyGuestToolCards(cards: ToolCardPayload[]) {
  if (cards.length === 0) return;

  for (const card of cards) {
    if (card.cardType === 'finance' && card.transaction) {
      await guestInsertTransaction(card.transaction);
    } else if (card.cardType === 'subscription') {
      if (card.action === 'delete' && card.deletedId) {
        await guestDeleteSubscription(card.deletedId);
      } else if (card.subscription) {
        await guestUpsertSubscription(card.subscription);
      }
    } else if (card.cardType === 'schedule') {
      if (card.action === 'delete' && card.deletedId) {
        await guestDeleteTask(card.deletedId);
      } else if (card.task) {
        await guestUpsertTask(card.task);
      }
    } else if (card.cardType === 'research' && card.action === 'save' && card.item) {
      await guestInsertVaultItem(card.item);
    } else if (card.cardType === 'memory' && card.key) {
      await guestSavePreferences({ [card.key]: card.value } as Partial<AgentPreferences>);
    }
  }

  notifyGuestDataChanged();
}

export async function resetAllGuestLocalState() {
  await resetAllGuestSqliteData();
  clearAllGuestMmkvData();
  notifyGuestDataChanged();
}
