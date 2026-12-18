import AsyncStorage from '@react-native-async-storage/async-storage';
import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  GoogleAuthProvider,
  User,
  getAuth,
  signInWithCredential,
  signOut,
} from 'firebase/auth';
import {
  Firestore,
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  doc,
  getFirestore,
  initializeFirestore,
  limit,
  onSnapshot,
  orderBy,
  persistentLocalCache,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  AgentPreferences,
  KnowledgeVaultItem,
  Subscription,
  TaskSchedule,
  Transaction,
} from '@/types/nova';

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? '',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? '',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID ?? '',
};

export const OWNER_UID = (process.env.EXPO_PUBLIC_OWNER_UID ?? '').trim();

export function isFirebaseConfigured(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;

export function getFirebaseApp(): FirebaseApp {
  if (cachedApp) return cachedApp;
  cachedApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  return cachedApp;
}

export function getFirebaseAuth(): Auth {
  if (cachedAuth) return cachedAuth;
  cachedAuth = getAuth(getFirebaseApp());
  return cachedAuth;
}

export function getDb(): Firestore {
  if (cachedDb) return cachedDb;
  const app = getFirebaseApp();
  try {
    cachedDb = initializeFirestore(app, {
      localCache: persistentLocalCache(),
    });
  } catch {
    cachedDb = getFirestore(app);
  }
  return cachedDb;
}

export function isAuthorizedOwner(user: User | null): boolean {
  if (!user) return false;
  if (!OWNER_UID) return true;
  return user.uid === OWNER_UID;
}

export async function signInWithGoogleIdToken(idToken: string): Promise<User> {
  const auth = getFirebaseAuth();
  const credential = GoogleAuthProvider.credential(idToken);
  const result = await signInWithCredential(auth, credential);

  if (OWNER_UID && result.user.uid !== OWNER_UID) {
    await signOut(auth);
    throw new Error('Akun Google ini tidak memiliki akses OWNER_UID.');
  }

  return result.user;
}

export async function logoutUser(): Promise<void> {
  await signOut(getFirebaseAuth());
}

export async function getFreshIdToken(): Promise<string> {
  const user = getFirebaseAuth().currentUser;
  if (!user) {
    throw new Error('Sesi login belum aktif. Silakan masuk dengan akun Google Anda.');
  }
  return user.getIdToken();
}

function serializeTs(value: unknown): string {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate().toISOString();
  }
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

function getMonthStartTimestamp(): Timestamp {
  const now = new Date();
  return Timestamp.fromDate(new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0));
}

export const DEFAULT_PREFERENCES: AgentPreferences = {
  agent_name: 'Nova',
  persona_tone: 'chic_energetic',
  user_greeting: 'Kak',
  avatar_uri: '',
  voice_enabled: true,
  favorite_teams: { nba: ['Lakers'], football: ['Arsenal'] },
  monthly_budget_limit: 3000000,
  morning_briefing_time: '07:00',
};

const PREFS_CACHE_KEY = 'nova_preferences_cache';

export function subscribeCurrentMonthTransactions(
  onData: (items: Transaction[], hasPendingWrites: boolean) => void,
  onError: (error: Error) => void
) {
  const db = getDb();
  const q = query(
    collection(db, 'transactions'),
    where('created_at', '>=', getMonthStartTimestamp()),
    orderBy('created_at', 'desc')
  );

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const items: Transaction[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          amount: Number(data.amount ?? 0),
          type: data.type === 'income' ? 'income' : 'expense',
          category: String(data.category ?? 'Other'),
          payment_method: String(data.payment_method ?? 'QRIS'),
          description: String(data.description ?? ''),
          status: data.status === 'pending' ? 'pending' : 'confirmed',
          raw_notification: typeof data.raw_notification === 'string' ? data.raw_notification : '',
          created_at: serializeTs(data.created_at),
          pendingSync: d.metadata.hasPendingWrites,
        };
      });
      onData(items, snap.metadata.hasPendingWrites);
    },
    (err) => onError(err)
  );
}

export function subscribePendingTransactions(
  onData: (items: Transaction[]) => void,
  onError: (error: Error) => void
) {
  const db = getDb();
  // Query only by status to avoid requiring a custom Firestore composite index.
  const q = query(
    collection(db, 'transactions'),
    where('status', '==', 'pending')
  );

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const items: Transaction[] = snap.docs
        .map((d): Transaction => {
          const data = d.data();
          return {
            id: d.id,
            amount: Number(data.amount ?? 0),
            type: data.type === 'income' ? 'income' : 'expense',
            category: String(data.category ?? 'Other'),
            payment_method: String(data.payment_method ?? 'QRIS'),
            description: String(data.description ?? ''),
            status: 'pending',
            raw_notification:
              typeof data.raw_notification === 'string' ? data.raw_notification : '',
            created_at: serializeTs(data.created_at),
            pendingSync: d.metadata.hasPendingWrites,
          };
        })
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .slice(0, 30);
      onData(items);
    },
    (err) => onError(err)
  );
}

export function subscribeSubscriptions(
  onData: (items: Subscription[]) => void,
  onError: (error: Error) => void
) {
  const db = getDb();
  const q = query(collection(db, 'subscriptions'), orderBy('next_billing_date', 'asc'));

  return onSnapshot(
    q,
    (snap) => {
      const items: Subscription[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: String(data.name ?? ''),
          amount: Number(data.amount ?? 0),
          billing_cycle: data.billing_cycle === 'yearly' ? 'yearly' : 'monthly',
          next_billing_date: serializeTs(data.next_billing_date),
          payment_method: String(data.payment_method ?? 'E-Wallet'),
          is_active: Boolean(data.is_active),
          remind_days_before: Number(data.remind_days_before ?? 3),
        };
      });
      onData(items);
    },
    (err) => onError(err)
  );
}

export function subscribeTasksSchedules(
  onData: (items: TaskSchedule[], hasPendingWrites: boolean) => void,
  onError: (error: Error) => void
) {
  const db = getDb();
  const q = query(
    collection(db, 'tasks_schedules'),
    orderBy('scheduled_at', 'asc'),
    limit(40)
  );

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const items: TaskSchedule[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title ?? ''),
          scheduled_at: serializeTs(data.scheduled_at),
          is_completed: Boolean(data.is_completed),
          pendingSync: d.metadata.hasPendingWrites,
        };
      });
      onData(items, snap.metadata.hasPendingWrites);
    },
    (err) => onError(err)
  );
}

export function subscribeKnowledgeVault(
  onData: (items: KnowledgeVaultItem[]) => void,
  onError: (error: Error) => void
) {
  const db = getDb();
  const q = query(
    collection(db, 'knowledge_vault'),
    orderBy('created_at', 'desc'),
    limit(50)
  );

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const items: KnowledgeVaultItem[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title ?? ''),
          summary: String(data.summary ?? ''),
          source_type:
            data.source_type === 'YouTube' || data.source_type === 'Article'
              ? data.source_type
              : 'Note',
          source_url: String(data.source_url ?? ''),
          tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
          created_at: serializeTs(data.created_at),
          pendingSync: d.metadata.hasPendingWrites,
        };
      });
      onData(items);
    },
    (err) => onError(err)
  );
}

export function subscribePreferences(
  onData: (prefs: AgentPreferences) => void,
  onError: (error: Error) => void
) {
  const db = getDb();
  AsyncStorage.getItem(PREFS_CACHE_KEY)
    .then((raw) => {
      if (raw) {
        onData({ ...DEFAULT_PREFERENCES, ...JSON.parse(raw) });
      }
    })
    .catch(() => {});

  return onSnapshot(
    doc(db, 'agent_memory', 'preferences'),
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_PREFERENCES);
        return;
      }
      const merged = { ...DEFAULT_PREFERENCES, ...(snap.data() as Partial<AgentPreferences>) };
      AsyncStorage.setItem(PREFS_CACHE_KEY, JSON.stringify(merged)).catch(() => {});
      onData(merged);
    },
    (err) => onError(err)
  );
}

export async function addTransactionLocal(input: {
  amount: number;
  type: 'expense' | 'income';
  category: string;
  payment_method: string;
  description: string;
  status?: 'confirmed' | 'pending';
}) {
  const db = getDb();
  await addDoc(collection(db, 'transactions'), {
    amount: input.amount,
    type: input.type,
    category: input.category,
    payment_method: input.payment_method,
    description: input.description,
    status: input.status ?? 'confirmed',
    raw_notification: '',
    created_at: Timestamp.now(),
  });
}

export async function updateTransaction(
  id: string,
  updates: Partial<
    Pick<Transaction, 'amount' | 'type' | 'category' | 'payment_method' | 'description' | 'status'>
  >
) {
  const db = getDb();
  await updateDoc(doc(db, 'transactions', id), updates);
}

export async function deleteTransaction(id: string) {
  const db = getDb();
  await deleteDoc(doc(db, 'transactions', id));
}

export async function addTaskLocal(title: string, scheduledAt: Date) {
  const db = getDb();
  await addDoc(collection(db, 'tasks_schedules'), {
    title,
    scheduled_at: Timestamp.fromDate(scheduledAt),
    is_completed: false,
  });
}

export async function toggleTaskComplete(id: string, nextCompleted: boolean) {
  const db = getDb();
  await updateDoc(doc(db, 'tasks_schedules', id), { is_completed: nextCompleted });
}

export async function addVaultNoteLocal(input: {
  title: string;
  summary: string;
  source_type?: 'YouTube' | 'Article' | 'Note';
  source_url?: string;
  tags?: string[];
}) {
  const db = getDb();
  await addDoc(collection(db, 'knowledge_vault'), {
    title: input.title,
    summary: input.summary,
    source_type: input.source_type ?? 'Note',
    source_url: input.source_url ?? '',
    tags: input.tags ?? ['catatan'],
    created_at: Timestamp.now(),
  });
}

export async function toggleSubscriptionActive(id: string, nextActive: boolean) {
  const db = getDb();
  await updateDoc(doc(db, 'subscriptions', id), { is_active: nextActive });
}

export async function savePreferences(updates: Partial<AgentPreferences>) {
  const db = getDb();
  await setDoc(doc(db, 'agent_memory', 'preferences'), updates, { merge: true });
}
