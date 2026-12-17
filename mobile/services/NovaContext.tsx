import NetInfo from '@react-native-community/netinfo';
import { onAuthStateChanged, User } from 'firebase/auth';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { sendParseNotificationToBackend } from './api';
import {
  DEFAULT_PREFERENCES,
  OWNER_UID,
  getFirebaseAuth,
  isAuthorizedOwner,
  isFirebaseConfigured,
  logoutUser,
  subscribeCurrentMonthTransactions,
  subscribeKnowledgeVault,
  subscribePendingTransactions,
  subscribePreferences,
  subscribeSubscriptions,
  subscribeTasksSchedules,
} from './firebase';
import {
  attachNotificationActionListener,
  configureNotificationActions,
  scheduleSubscriptionReminders,
} from './notification';
import { flushOfflineNotifications, getQueuedNotifications } from './sync-queue';
import {
  AgentPreferences,
  AvatarMood,
  KnowledgeVaultItem,
  SportsUpdatePayload,
  Subscription,
  TaskSchedule,
  Transaction,
} from '@/types/nova';

interface NovaContextValue {
  user: User | null;
  authLoading: boolean;
  authError: string | null;
  isConfigured: boolean;
  isConnected: boolean;
  isSyncing: boolean;
  pendingSyncCount: number;
  isThinking: boolean;
  setIsThinking: (thinking: boolean) => void;
  avatarMood: AvatarMood;

  transactions: Transaction[];
  pendingTransactions: Transaction[];
  subscriptions: Subscription[];
  tasks: TaskSchedule[];
  vaultItems: KnowledgeVaultItem[];
  preferences: AgentPreferences;
  dataLoading: boolean;
  dataError: string | null;

  monthlySpent: number;
  budgetUsagePercent: number;
  upcomingBillsTotal: number;
  upcomingBillsCount: number;

  quickAddVisible: boolean;
  setQuickAddVisible: (v: boolean) => void;
  studioVisible: boolean;
  setStudioVisible: (v: boolean) => void;
  briefingVisible: boolean;
  setBriefingVisible: (v: boolean) => void;
  editingTransaction: Transaction | null;
  setEditingTransaction: (tx: Transaction | null) => void;
  selectedResearch: KnowledgeVaultItem | null;
  setSelectedResearch: (item: KnowledgeVaultItem | null) => void;
  selectedSports: SportsUpdatePayload | null;
  setSelectedSports: (sports: SportsUpdatePayload | null) => void;

  triggerManualSync: () => Promise<void>;
}

const NovaContext = createContext<NovaContextValue | null>(null);

export function NovaProvider({ children }: { children: React.ReactNode }) {
  const configured = isFirebaseConfigured();
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(configured);
  const [authError, setAuthError] = useState<string | null>(null);

  const [isConnected, setIsConnected] = useState<boolean>(true);
  const [appActive, setAppActive] = useState<boolean>(true);
  const [isThinking, setIsThinking] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [queuedCount, setQueuedCount] = useState<number>(0);

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [pendingTransactions, setPendingTransactions] = useState<Transaction[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [tasks, setTasks] = useState<TaskSchedule[]>([]);
  const [vaultItems, setVaultItems] = useState<KnowledgeVaultItem[]>([]);
  const [preferences, setPreferences] = useState<AgentPreferences>(DEFAULT_PREFERENCES);
  const [txPendingWrites, setTxPendingWrites] = useState<boolean>(false);
  const [taskPendingWrites, setTaskPendingWrites] = useState<boolean>(false);
  const [dataLoading, setDataLoading] = useState<boolean>(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [quickAddVisible, setQuickAddVisible] = useState(false);
  const [studioVisible, setStudioVisible] = useState(false);
  const [briefingVisible, setBriefingVisible] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [selectedResearch, setSelectedResearch] = useState<KnowledgeVaultItem | null>(null);
  const [selectedSports, setSelectedSports] = useState<SportsUpdatePayload | null>(null);

  const flushQueue = useCallback(async () => {
    const queued = await getQueuedNotifications();
    setQueuedCount(queued.length);
    if (queued.length === 0 || !isConnected || !user) return;

    setIsSyncing(true);
    try {
      const res = await flushOfflineNotifications(async (item) => {
        await sendParseNotificationToBackend({
          packageName: item.packageName,
          title: item.title,
          sanitizedText: item.sanitizedText,
          timestamp: item.timestamp,
        });
      });
      setQueuedCount(res.remaining);
    } finally {
      setIsSyncing(false);
    }
  }, [isConnected, user]);

  // Notification actions setup
  useEffect(() => {
    configureNotificationActions().catch(() => {});
    const sub = attachNotificationActionListener();
    return () => sub.remove();
  }, []);

  // Auth listener with single-owner enforcement
  useEffect(() => {
    if (!configured) {
      setAuthLoading(false);
      return;
    }

    const auth = getFirebaseAuth();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      if (nextUser && !isAuthorizedOwner(nextUser)) {
        const detectedUid = nextUser.uid;
        await logoutUser().catch(() => {});
        setUser(null);
        setAuthError(
          OWNER_UID === 'pending_uid'
            ? `Setup awal: salin User UID Anda (${detectedUid}) ke EXPO_PUBLIC_OWNER_UID di mobile/.env dan ALLOWED_USER_UID di Vercel.`
            : 'Akses ditolak: Akun Google ini bukan pemilik aplikasi (OWNER_UID).'
        );
      } else {
        setUser(nextUser);
        setAuthError(null);
      }
      setAuthLoading(false);
    });

    return unsub;
  }, [configured]);

  // Connectivity listener + auto-flush offline notification queue
  useEffect(() => {
    const unsub = NetInfo.addEventListener((state) => {
      const online = Boolean(state.isConnected && state.isInternetReachable !== false);
      setIsConnected(online);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (isConnected && user) {
      flushQueue().catch(() => {});
    }
  }, [isConnected, user, flushQueue]);

  // AppState listener to detach Firestore real-time listeners in background (One UI battery saver)
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      setAppActive(nextState === 'active');
    });
    return () => sub.remove();
  }, []);

  // Scoped Firestore listeners
  useEffect(() => {
    if (!configured || !user || !appActive) {
      return;
    }

    setDataLoading(true);
    setDataError(null);

    const handleErr = (err: Error) => {
      setDataError(err.message);
      setDataLoading(false);
    };

    const unsubTx = subscribeCurrentMonthTransactions((items, pending) => {
      setTransactions(items);
      setTxPendingWrites(pending);
      setDataLoading(false);
    }, handleErr);

    const unsubPending = subscribePendingTransactions(setPendingTransactions, handleErr);

    const unsubSubs = subscribeSubscriptions((items) => {
      setSubscriptions(items);
      scheduleSubscriptionReminders(items).catch(() => {});
    }, handleErr);

    const unsubTasks = subscribeTasksSchedules((items, pending) => {
      setTasks(items);
      setTaskPendingWrites(pending);
    }, handleErr);

    const unsubVault = subscribeKnowledgeVault(setVaultItems, handleErr);
    const unsubPrefs = subscribePreferences(setPreferences, handleErr);

    return () => {
      unsubTx();
      unsubPending();
      unsubSubs();
      unsubTasks();
      unsubVault();
      unsubPrefs();
    };
  }, [configured, user, appActive]);

  const monthlySpent = useMemo(
    () =>
      transactions
        .filter((t) => t.status === 'confirmed' && t.type === 'expense')
        .reduce((acc, t) => acc + t.amount, 0),
    [transactions]
  );

  const budgetUsagePercent = useMemo(() => {
    if (!preferences.monthly_budget_limit || preferences.monthly_budget_limit <= 0) return 0;
    return Math.round((monthlySpent / preferences.monthly_budget_limit) * 100);
  }, [monthlySpent, preferences.monthly_budget_limit]);

  const { upcomingBillsTotal, upcomingBillsCount, hasUrgentBill } = useMemo(() => {
    const now = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const threeDaysMs = 3 * 24 * 60 * 60 * 1000;
    let total = 0;
    let count = 0;
    let urgent = false;

    for (const sub of subscriptions) {
      if (!sub.is_active) continue;
      const due = new Date(sub.next_billing_date).getTime();
      if (due >= now - 24 * 60 * 60 * 1000 && due <= now + sevenDaysMs) {
        total += sub.amount;
        count += 1;
        if (due <= now + threeDaysMs) urgent = true;
      }
    }
    return { upcomingBillsTotal: total, upcomingBillsCount: count, hasUrgentBill: urgent };
  }, [subscriptions]);

  const avatarMood: AvatarMood = useMemo(() => {
    if (!isConnected) return 'sleepy';
    if (isThinking) return 'thinking';
    if (budgetUsagePercent >= 80 || hasUrgentBill) return 'warning';
    if (tasks.length > 0 && tasks.every((t) => t.is_completed)) return 'hype';
    return 'cheerful';
  }, [isConnected, isThinking, budgetUsagePercent, hasUrgentBill, tasks]);

  const pendingSyncCount = useMemo(() => {
    const localTx = transactions.filter((t) => t.pendingSync).length;
    const localTasks = tasks.filter((t) => t.pendingSync).length;
    return queuedCount + localTx + localTasks;
  }, [queuedCount, transactions, tasks]);

  const value = useMemo<NovaContextValue>(
    () => ({
      user,
      authLoading,
      authError,
      isConfigured: configured,
      isConnected,
      isSyncing: isSyncing || txPendingWrites || taskPendingWrites,
      pendingSyncCount,
      isThinking,
      setIsThinking,
      avatarMood,
      transactions,
      pendingTransactions,
      subscriptions,
      tasks,
      vaultItems,
      preferences,
      dataLoading,
      dataError,
      monthlySpent,
      budgetUsagePercent,
      upcomingBillsTotal,
      upcomingBillsCount,
      quickAddVisible,
      setQuickAddVisible,
      studioVisible,
      setStudioVisible,
      briefingVisible,
      setBriefingVisible,
      editingTransaction,
      setEditingTransaction,
      selectedResearch,
      setSelectedResearch,
      selectedSports,
      setSelectedSports,
      triggerManualSync: flushQueue,
    }),
    [
      user,
      authLoading,
      authError,
      configured,
      isConnected,
      isSyncing,
      txPendingWrites,
      taskPendingWrites,
      pendingSyncCount,
      isThinking,
      avatarMood,
      transactions,
      pendingTransactions,
      subscriptions,
      tasks,
      vaultItems,
      preferences,
      dataLoading,
      dataError,
      monthlySpent,
      budgetUsagePercent,
      upcomingBillsTotal,
      upcomingBillsCount,
      quickAddVisible,
      studioVisible,
      briefingVisible,
      editingTransaction,
      selectedResearch,
      selectedSports,
      flushQueue,
    ]
  );

  return <NovaContext.Provider value={value}>{children}</NovaContext.Provider>;
}

export function useNova() {
  const ctx = useContext(NovaContext);
  if (!ctx) {
    throw new Error('useNova must be used inside NovaProvider');
  }
  return ctx;
}
