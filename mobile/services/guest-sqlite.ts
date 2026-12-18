import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_PREFERENCES } from './firebase';
import {
  AgentPreferences,
  KnowledgeVaultItem,
  Subscription,
  TaskSchedule,
  Transaction,
} from '@/types/nova';

const FALLBACK_STORAGE_KEY = 'nova_guest_sqlite_fallback_v1';

export interface GuestSnapshot {
  transactions: Transaction[];
  pendingTransactions: Transaction[];
  subscriptions: Subscription[];
  tasks: TaskSchedule[];
  vaultItems: KnowledgeVaultItem[];
  preferences: AgentPreferences;
}

interface SqliteDbLike {
  execSync: (sql: string) => void;
  runSync: (sql: string, params?: unknown[]) => void;
  getAllSync: <T>(sql: string, params?: unknown[]) => T[];
  getFirstSync: <T>(sql: string, params?: unknown[]) => T | null;
}

let cachedDb: SqliteDbLike | null | undefined;

function getSqliteDb(): SqliteDbLike | null {
  if (cachedDb !== undefined) return cachedDb;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const sqlite = require('expo-sqlite') as {
      openDatabaseSync?: (name: string) => SqliteDbLike;
    };
    if (sqlite?.openDatabaseSync) {
      const db = sqlite.openDatabaseSync('nova_guest.db');
      db.execSync(`
        CREATE TABLE IF NOT EXISTS transactions (
          id TEXT PRIMARY KEY,
          amount REAL NOT NULL,
          type TEXT NOT NULL,
          category TEXT NOT NULL,
          payment_method TEXT NOT NULL,
          description TEXT NOT NULL,
          status TEXT NOT NULL,
          raw_notification TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS subscriptions (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          amount REAL NOT NULL,
          billing_cycle TEXT NOT NULL,
          next_billing_date TEXT NOT NULL,
          payment_method TEXT NOT NULL,
          is_active INTEGER NOT NULL,
          remind_days_before INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS tasks_schedules (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          scheduled_at TEXT NOT NULL,
          is_completed INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS knowledge_vault (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          summary TEXT NOT NULL,
          source_type TEXT NOT NULL,
          source_url TEXT NOT NULL,
          tags TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS agent_memory (
          id TEXT PRIMARY KEY,
          agent_name TEXT NOT NULL,
          persona_tone TEXT NOT NULL,
          user_greeting TEXT NOT NULL,
          avatar_uri TEXT NOT NULL,
          voice_enabled INTEGER NOT NULL,
          favorite_teams TEXT NOT NULL,
          monthly_budget_limit REAL NOT NULL,
          morning_briefing_time TEXT NOT NULL,
          pout_warning_enabled INTEGER NOT NULL
        );
      `);
      cachedDb = db;
      return db;
    }
  } catch {
    // Web / Node fallback
  }
  cachedDb = null;
  return null;
}

interface FallbackStoreData {
  transactions: Transaction[];
  subscriptions: Subscription[];
  tasks: TaskSchedule[];
  vaultItems: KnowledgeVaultItem[];
  preferences: AgentPreferences;
}

function emptyFallbackData(): FallbackStoreData {
  return {
    transactions: [],
    subscriptions: [],
    tasks: [],
    vaultItems: [],
    preferences: { ...DEFAULT_PREFERENCES, pout_warning_enabled: true },
  };
}

let memoryFallbackData: FallbackStoreData = emptyFallbackData();

async function readFallbackStore(): Promise<FallbackStoreData> {
  try {
    const raw = await AsyncStorage.getItem(FALLBACK_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FallbackStoreData>;
      memoryFallbackData = {
        transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
        subscriptions: Array.isArray(parsed.subscriptions) ? parsed.subscriptions : [],
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
        vaultItems: Array.isArray(parsed.vaultItems) ? parsed.vaultItems : [],
        preferences: {
          ...DEFAULT_PREFERENCES,
          pout_warning_enabled: true,
          ...(parsed.preferences ?? {}),
        },
      };
    }
  } catch {
    // Keep in-memory copy
  }
  return memoryFallbackData;
}

async function writeFallbackStore(next: FallbackStoreData): Promise<void> {
  memoryFallbackData = next;
  await AsyncStorage.setItem(FALLBACK_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
}

function makeLocalId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function safeJsonParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function loadGuestSnapshot(): Promise<GuestSnapshot> {
  const db = getSqliteDb();
  if (!db) {
    const store = await readFallbackStore();
    const sortedTx = [...store.transactions].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
    return {
      transactions: sortedTx,
      pendingTransactions: sortedTx.filter((t) => t.status === 'pending'),
      subscriptions: [...store.subscriptions].sort(
        (a, b) =>
          new Date(a.next_billing_date).getTime() - new Date(b.next_billing_date).getTime()
      ),
      tasks: [...store.tasks].sort(
        (a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime()
      ),
      vaultItems: [...store.vaultItems].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      ),
      preferences: store.preferences,
    };
  }

  const txRows = db.getAllSync<{
    id: string;
    amount: number;
    type: string;
    category: string;
    payment_method: string;
    description: string;
    status: string;
    raw_notification: string;
    created_at: string;
  }>('SELECT * FROM transactions ORDER BY created_at DESC');

  const transactions: Transaction[] = txRows.map((row) => ({
    id: row.id,
    amount: Number(row.amount),
    type: row.type === 'income' ? 'income' : 'expense',
    category: row.category,
    payment_method: row.payment_method,
    description: row.description,
    status: row.status === 'pending' ? 'pending' : 'confirmed',
    raw_notification: row.raw_notification,
    created_at: row.created_at,
  }));

  const subRows = db.getAllSync<{
    id: string;
    name: string;
    amount: number;
    billing_cycle: string;
    next_billing_date: string;
    payment_method: string;
    is_active: number;
    remind_days_before: number;
  }>('SELECT * FROM subscriptions ORDER BY next_billing_date ASC');

  const subscriptions: Subscription[] = subRows.map((row) => ({
    id: row.id,
    name: row.name,
    amount: Number(row.amount),
    billing_cycle: row.billing_cycle === 'yearly' ? 'yearly' : 'monthly',
    next_billing_date: row.next_billing_date,
    payment_method: row.payment_method,
    is_active: Boolean(row.is_active),
    remind_days_before: Number(row.remind_days_before ?? 3),
  }));

  const taskRows = db.getAllSync<{
    id: string;
    title: string;
    scheduled_at: string;
    is_completed: number;
  }>('SELECT * FROM tasks_schedules ORDER BY scheduled_at ASC');

  const tasks: TaskSchedule[] = taskRows.map((row) => ({
    id: row.id,
    title: row.title,
    scheduled_at: row.scheduled_at,
    is_completed: Boolean(row.is_completed),
  }));

  const vaultRows = db.getAllSync<{
    id: string;
    title: string;
    summary: string;
    source_type: string;
    source_url: string;
    tags: string;
    created_at: string;
  }>('SELECT * FROM knowledge_vault ORDER BY created_at DESC');

  const vaultItems: KnowledgeVaultItem[] = vaultRows.map((row) => ({
    id: row.id,
    title: row.title,
    summary: row.summary,
    source_type:
      row.source_type === 'YouTube' || row.source_type === 'Article' ? row.source_type : 'Note',
    source_url: row.source_url,
    tags: safeJsonParse<string[]>(row.tags, []),
    created_at: row.created_at,
  }));

  const prefRow = db.getFirstSync<{
    agent_name: string;
    persona_tone: string;
    user_greeting: string;
    avatar_uri: string;
    voice_enabled: number;
    favorite_teams: string;
    monthly_budget_limit: number;
    morning_briefing_time: string;
    pout_warning_enabled: number;
  }>('SELECT * FROM agent_memory WHERE id = ?', ['preferences']);

  const preferences: AgentPreferences = prefRow
    ? {
        agent_name: prefRow.agent_name,
        persona_tone:
          prefRow.persona_tone === 'cool_swag' || prefRow.persona_tone === 'casual_bestie'
            ? prefRow.persona_tone
            : 'chic_energetic',
        user_greeting: prefRow.user_greeting,
        avatar_uri: prefRow.avatar_uri,
        voice_enabled: Boolean(prefRow.voice_enabled),
        favorite_teams: safeJsonParse<Record<string, string[]>>(
          prefRow.favorite_teams,
          DEFAULT_PREFERENCES.favorite_teams
        ),
        monthly_budget_limit: Number(prefRow.monthly_budget_limit),
        morning_briefing_time: prefRow.morning_briefing_time,
        pout_warning_enabled: Boolean(prefRow.pout_warning_enabled ?? 1),
      }
    : { ...DEFAULT_PREFERENCES, pout_warning_enabled: true };

  return {
    transactions,
    pendingTransactions: transactions.filter((t) => t.status === 'pending'),
    subscriptions,
    tasks,
    vaultItems,
    preferences,
  };
}

export async function guestInsertTransaction(input: {
  id?: string;
  amount: number;
  type: 'expense' | 'income';
  category: string;
  payment_method: string;
  description: string;
  status?: 'confirmed' | 'pending';
  raw_notification?: string;
  created_at?: string;
}): Promise<Transaction> {
  const entry: Transaction = {
    id: input.id || makeLocalId('tx'),
    amount: input.amount,
    type: input.type,
    category: input.category,
    payment_method: input.payment_method,
    description: input.description,
    status: input.status ?? 'confirmed',
    raw_notification: input.raw_notification ?? '',
    created_at: input.created_at || new Date().toISOString(),
  };

  const db = getSqliteDb();
  if (!db) {
    const store = await readFallbackStore();
    store.transactions = [entry, ...store.transactions.filter((t) => t.id !== entry.id)];
    await writeFallbackStore(store);
    return entry;
  }

  db.runSync(
    `INSERT OR REPLACE INTO transactions
      (id, amount, type, category, payment_method, description, status, raw_notification, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      entry.id,
      entry.amount,
      entry.type,
      entry.category,
      entry.payment_method,
      entry.description,
      entry.status,
      entry.raw_notification ?? '',
      entry.created_at,
    ]
  );
  return entry;
}

export async function guestUpdateTransaction(
  id: string,
  updates: Partial<
    Pick<Transaction, 'amount' | 'type' | 'category' | 'payment_method' | 'description' | 'status'>
  >
) {
  const db = getSqliteDb();
  if (!db) {
    const store = await readFallbackStore();
    store.transactions = store.transactions.map((tx) =>
      tx.id === id ? { ...tx, ...updates } : tx
    );
    await writeFallbackStore(store);
    return;
  }

  const fields: string[] = [];
  const params: unknown[] = [];
  for (const [k, v] of Object.entries(updates)) {
    if (v !== undefined) {
      fields.push(`${k} = ?`);
      params.push(v);
    }
  }
  if (fields.length === 0) return;
  params.push(id);
  db.runSync(`UPDATE transactions SET ${fields.join(', ')} WHERE id = ?`, params);
}

export async function guestDeleteTransaction(id: string) {
  const db = getSqliteDb();
  if (!db) {
    const store = await readFallbackStore();
    store.transactions = store.transactions.filter((tx) => tx.id !== id);
    await writeFallbackStore(store);
    return;
  }
  db.runSync('DELETE FROM transactions WHERE id = ?', [id]);
}

export async function guestUpsertSubscription(sub: Omit<Subscription, 'id'> & { id?: string }) {
  const entry: Subscription = {
    ...sub,
    id: sub.id || makeLocalId('sub'),
  };
  const db = getSqliteDb();
  if (!db) {
    const store = await readFallbackStore();
    store.subscriptions = [entry, ...store.subscriptions.filter((s) => s.id !== entry.id)];
    await writeFallbackStore(store);
    return entry;
  }

  db.runSync(
    `INSERT OR REPLACE INTO subscriptions
      (id, name, amount, billing_cycle, next_billing_date, payment_method, is_active, remind_days_before)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      entry.id,
      entry.name,
      entry.amount,
      entry.billing_cycle,
      entry.next_billing_date,
      entry.payment_method,
      entry.is_active ? 1 : 0,
      entry.remind_days_before,
    ]
  );
  return entry;
}

export async function guestToggleSubscription(id: string, isActive: boolean) {
  const db = getSqliteDb();
  if (!db) {
    const store = await readFallbackStore();
    store.subscriptions = store.subscriptions.map((s) =>
      s.id === id ? { ...s, is_active: isActive } : s
    );
    await writeFallbackStore(store);
    return;
  }
  db.runSync('UPDATE subscriptions SET is_active = ? WHERE id = ?', [isActive ? 1 : 0, id]);
}

export async function guestDeleteSubscription(id: string) {
  const db = getSqliteDb();
  if (!db) {
    const store = await readFallbackStore();
    store.subscriptions = store.subscriptions.filter((s) => s.id !== id);
    await writeFallbackStore(store);
    return;
  }
  db.runSync('DELETE FROM subscriptions WHERE id = ?', [id]);
}

export async function guestUpsertTask(input: {
  id?: string;
  title: string;
  scheduled_at: string;
  is_completed?: boolean;
}): Promise<TaskSchedule> {
  const entry: TaskSchedule = {
    id: input.id || makeLocalId('task'),
    title: input.title,
    scheduled_at: input.scheduled_at,
    is_completed: Boolean(input.is_completed),
  };
  const db = getSqliteDb();
  if (!db) {
    const store = await readFallbackStore();
    store.tasks = [...store.tasks.filter((t) => t.id !== entry.id), entry];
    await writeFallbackStore(store);
    return entry;
  }
  db.runSync(
    'INSERT OR REPLACE INTO tasks_schedules (id, title, scheduled_at, is_completed) VALUES (?, ?, ?, ?)',
    [entry.id, entry.title, entry.scheduled_at, entry.is_completed ? 1 : 0]
  );
  return entry;
}

export async function guestToggleTask(id: string, nextCompleted: boolean) {
  const db = getSqliteDb();
  if (!db) {
    const store = await readFallbackStore();
    store.tasks = store.tasks.map((t) =>
      t.id === id ? { ...t, is_completed: nextCompleted } : t
    );
    await writeFallbackStore(store);
    return;
  }
  db.runSync('UPDATE tasks_schedules SET is_completed = ? WHERE id = ?', [
    nextCompleted ? 1 : 0,
    id,
  ]);
}

export async function guestDeleteTask(id: string) {
  const db = getSqliteDb();
  if (!db) {
    const store = await readFallbackStore();
    store.tasks = store.tasks.filter((t) => t.id !== id);
    await writeFallbackStore(store);
    return;
  }
  db.runSync('DELETE FROM tasks_schedules WHERE id = ?', [id]);
}

export async function guestInsertVaultItem(input: {
  id?: string;
  title: string;
  summary: string;
  source_type?: 'YouTube' | 'Article' | 'Note';
  source_url?: string;
  tags?: string[];
  created_at?: string;
}): Promise<KnowledgeVaultItem> {
  const entry: KnowledgeVaultItem = {
    id: input.id || makeLocalId('vault'),
    title: input.title,
    summary: input.summary,
    source_type: input.source_type ?? 'Note',
    source_url: input.source_url ?? '',
    tags: input.tags ?? [],
    created_at: input.created_at || new Date().toISOString(),
  };

  const db = getSqliteDb();
  if (!db) {
    const store = await readFallbackStore();
    store.vaultItems = [entry, ...store.vaultItems.filter((v) => v.id !== entry.id)];
    await writeFallbackStore(store);
    return entry;
  }

  db.runSync(
    `INSERT OR REPLACE INTO knowledge_vault
      (id, title, summary, source_type, source_url, tags, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      entry.id,
      entry.title,
      entry.summary,
      entry.source_type,
      entry.source_url,
      JSON.stringify(entry.tags),
      entry.created_at,
    ]
  );
  return entry;
}

export async function guestSavePreferences(updates: Partial<AgentPreferences>) {
  const snapshot = await loadGuestSnapshot();
  const merged: AgentPreferences = {
    ...snapshot.preferences,
    ...updates,
  };

  const db = getSqliteDb();
  if (!db) {
    const store = await readFallbackStore();
    store.preferences = merged;
    await writeFallbackStore(store);
    return merged;
  }

  db.runSync(
    `INSERT OR REPLACE INTO agent_memory
      (id, agent_name, persona_tone, user_greeting, avatar_uri, voice_enabled, favorite_teams, monthly_budget_limit, morning_briefing_time, pout_warning_enabled)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      'preferences',
      merged.agent_name,
      merged.persona_tone,
      merged.user_greeting,
      merged.avatar_uri,
      merged.voice_enabled ? 1 : 0,
      JSON.stringify(merged.favorite_teams),
      merged.monthly_budget_limit,
      merged.morning_briefing_time,
      merged.pout_warning_enabled === false ? 0 : 1,
    ]
  );
  return merged;
}

export async function resetAllGuestSqliteData() {
  const db = getSqliteDb();
  if (!db) {
    memoryFallbackData = emptyFallbackData();
    await AsyncStorage.removeItem(FALLBACK_STORAGE_KEY).catch(() => {});
    return;
  }

  db.execSync(`
    DELETE FROM transactions;
    DELETE FROM subscriptions;
    DELETE FROM tasks_schedules;
    DELETE FROM knowledge_vault;
    DELETE FROM agent_memory;
  `);
}
