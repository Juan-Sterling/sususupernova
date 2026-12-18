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
import { guestInsertTransaction, loadGuestSnapshot } from './guest-sqlite';
import {
  getGuestQuotaState,
  hydrateStoredAppMode,
  setStoredAppMode,
  setStoredOnboardingCompleted,
} from './mmkv';
import {
  attachNotificationActionListener,
  configureNotificationActions,
  scheduleSubscriptionReminders,
} from './notification';
import {
  resetAllGuestLocalState,
  subscribeGuestDataChanges,
} from './repository';
import { flushOfflineNotifications, getQueuedNotifications } from './sync-queue';
import {
  AgentPreferences,
  AppMode,
  AvatarMood,
  GuestQuotaState,
  KnowledgeVaultItem,
  SportsUpdatePayload,
  Subscription,
  TaskSchedule,
  Transaction,
} from '@/types/nova';

interface NovaContextValue {
  appMode: AppMode | null;
  modeLoading: boolean;
  selectAppMode: (mode: AppMode | null) => void;
  resetGuestSession: () => Promise<void>;
  guestQuota: GuestQuotaState;
  refreshGuestQuota: () => void;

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
  monthlyIncome: number;
  netCashflow: number;
  remainingBudget: number;
  budgetUsagePercent: number;
  upcomingBillsTotal: number;
  upcomingBillsCount: number;

  quickAddVisible: boolean;
  setQuickAddVisible: (v: boolean) => void;
  studioVisible: boolean;
  setStudioVisible: (v: boolean) => void;
  briefingVisible: boolean;
  setBriefingVisible: (v: boolean) => void;
  pdfExportVisible: boolean;
  setPdfExportVisible: (v: boolean) => void;
  budgetLimitVisible: boolean;
  setBudgetLimitVisible: (v: boolean) => void;
  manageTeamsVisible: boolean;
  setManageTeamsVisible: (v: boolean) => void;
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
  const [appMode, setAppModeState] = useState<AppMode | null>(null);
  const [modeLoading, setModeLoading] = useState<boolean>(true);
  const [guestQuota, setGuestQuota] = useState<GuestQuotaState>(() => getGuestQuotaState());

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
  const [preferences, setPreferences] = useState<AgentPreferences>({
    ...DEFAULT_PREFERENCES,
    pout_warning_enabled: true,
  });
  const [txPendingWrites, setTxPendingWrites] = useState<boolean>(false);
  const [taskPendingWrites, setTaskPendingWrites] = useState<boolean>(false);
  const [dataLoading, setDataLoading] = useState<boolean>(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [quickAddVisible, setQuickAddVisible] = useState(false);
  const [studioVisible, setStudioVisible] = useState(false);
  const [briefingVisible, setBriefingVisible] = useState(false);
  const [pdfExportVisible, setPdfExportVisible] = useState(false);
  const [budgetLimitVisible, setBudgetLimitVisible] = useState(false);
  const [manageTeamsVisible, setManageTeamsVisible] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [selectedResearch, setSelectedResearch] = useState<KnowledgeVaultItem | null>(null);
  const [selectedSports, setSelectedSports] = useState<SportsUpdatePayload | null>(null);

  useEffect(() => {
    hydrateStoredAppMode()
      .then((savedMode) => {
        setAppModeState(savedMode);
      })
      .finally(() => setModeLoading(false));
  }, []);

  const selectAppMode = useCallback((nextMode: AppMode | null) => {
    setStoredAppMode(nextMode);
    setAppModeState(nextMode);
  }, []);

  const refreshGuestQuota = useCallback(() => {
    setGuestQuota(getGuestQuotaState());
  }, []);

  const resetGuestSession = useCallback(async () => {
    await resetAllGuestLocalState();
    setStoredOnboardingCompleted(false);
    setTransactions([]);
    setPendingTransactions([]);
    setSubscriptions([]);
    setTasks([]);
    setVaultItems([]);
    setPreferences({ ...DEFAULT_PREFERENCES, pout_warning_enabled: true });
    setGuestQuota(getGuestQuotaState());
    setAppModeState(null);
  }, []);

  const flushQueue = useCallback(async () => {
    const queued = await getQueuedNotifications();
    setQueuedCount(queued.length);
    if (queued.length === 0 || !isConnected || !appMode) return;
    if (appMode === 'owner' && !user) return;

    setIsSyncing(true);
    try {
      const res = await flushOfflineNotifications(async (item) => {
        const parsed = await sendParseNotificationToBackend(
          {
            packageName: item.packageName,
            title: item.title,
            sanitizedText: item.sanitizedText,
            timestamp: item.timestamp,
          },
          appMode
        );

        if (appMode === 'guest' && parsed.isTransaction && parsed.extracted) {
          await guestInsertTransaction({
            amount: parsed.extracted.amount,
            type: parsed.extracted.type ?? 'expense',
            category: parsed.extracted.category,
            payment_method: parsed.extracted.payment_method,
            description: parsed.extracted.description,
            status: 'pending',
            raw_notification: item.sanitizedText,
            created_at: new Date(item.timestamp).toISOString(),
          });
        }
      });
      setQueuedCount(res.remaining);
    } finally {
      setIsSyncing(false);
    }
  }, [isConnected, appMode, user]);

  useEffect(() => {
    configureNotificationActions().catch(() => {});
    const sub = attachNotificationActionListener();
    return () => sub.remove();
  }, []);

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

  useEffect(() => {
    const unsub = NetInfo.addEventListener((state) => {
      const online = Boolean(state.isConnected && state.isInternetReachable !== false);
      setIsConnected(online);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (isConnected && (appMode === 'guest' || (appMode === 'owner' && user))) {
      flushQueue().catch(() => {});
    }
  }, [isConnected, appMode, user, flushQueue]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      setAppActive(nextState === 'active');
    });
    return () => sub.remove();
  }, []);

  // Guest Mode: local SQLite/MMKV snapshot + reactive change listener
  useEffect(() => {
    if (appMode !== 'guest') return;

    let active = true;
    const reload = async () => {
      setDataLoading(true);
      try {
        const snap = await loadGuestSnapshot();
        if (!active) return;
        setTransactions(snap.transactions);
        setPendingTransactions(snap.pendingTransactions);
        setSubscriptions(snap.subscriptions);
        setTasks(snap.tasks);
        setVaultItems(snap.vaultItems);
        setPreferences(snap.preferences);
        setDataError(null);
        scheduleSubscriptionReminders(snap.subscriptions).catch(() => {});
      } catch (err) {
        if (active) {
          setDataError(err instanceof Error ? err.message : 'Gagal memuat database lokal.');
        }
      } finally {
        if (active) setDataLoading(false);
      }
    };

    void reload();
    const unsub = subscribeGuestDataChanges(() => {
      void reload();
    });

    return () => {
      active = false;
      unsub();
    };
  }, [appMode]);

  // Owner Mode: scoped Firestore real-time listeners (detached in background)
  useEffect(() => {
    if (appMode !== 'owner' || !configured || !user || !appActive) {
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
  }, [appMode, configured, user, appActive]);

  const { monthlySpent, monthlyIncome } = useMemo(() => {
    const now = new Date();
    const monthStartMs = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    let spent = 0;
    let income = 0;

    for (const tx of transactions) {
      if (tx.status !== 'confirmed') continue;
      const ms = new Date(tx.created_at).getTime();
      if (!Number.isNaN(ms) && ms < monthStartMs) continue;
      if (tx.type === 'income') {
        income += tx.amount;
      } else {
        spent += tx.amount;
      }
    }

    return { monthlySpent: spent, monthlyIncome: income };
  }, [transactions]);

  const netCashflow = monthlyIncome - monthlySpent;
  const remainingBudget = Math.max(0, (preferences.monthly_budget_limit || 0) - monthlySpent);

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
    const warnBudget = preferences.pout_warning_enabled !== false && budgetUsagePercent >= 80;
    if (warnBudget || hasUrgentBill) return 'warning';
    if (tasks.length > 0 && tasks.every((t) => t.is_completed)) return 'hype';
    return 'cheerful';
  }, [
    isConnected,
    isThinking,
    preferences.pout_warning_enabled,
    budgetUsagePercent,
    hasUrgentBill,
    tasks,
  ]);

  const pendingSyncCount = useMemo(() => {
    if (appMode === 'guest') return queuedCount;
    const localTx = transactions.filter((t) => t.pendingSync).length;
    const localTasks = tasks.filter((t) => t.pendingSync).length;
    return queuedCount + localTx + localTasks;
  }, [appMode, queuedCount, transactions, tasks]);

  const value = useMemo<NovaContextValue>(
    () => ({
      appMode,
      modeLoading,
      selectAppMode,
      resetGuestSession,
      guestQuota,
      refreshGuestQuota,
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
      monthlyIncome,
      netCashflow,
      remainingBudget,
      budgetUsagePercent,
      upcomingBillsTotal,
      upcomingBillsCount,
      quickAddVisible,
      setQuickAddVisible,
      studioVisible,
      setStudioVisible,
      briefingVisible,
      setBriefingVisible,
      pdfExportVisible,
      setPdfExportVisible,
      budgetLimitVisible,
      setBudgetLimitVisible,
      manageTeamsVisible,
      setManageTeamsVisible,
      editingTransaction,
      setEditingTransaction,
      selectedResearch,
      setSelectedResearch,
      selectedSports,
      setSelectedSports,
      triggerManualSync: flushQueue,
    }),
    [
      appMode,
      modeLoading,
      selectAppMode,
      resetGuestSession,
      guestQuota,
      refreshGuestQuota,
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
      monthlyIncome,
      netCashflow,
      remainingBudget,
      budgetUsagePercent,
      upcomingBillsTotal,
      upcomingBillsCount,
      quickAddVisible,
      studioVisible,
      briefingVisible,
      pdfExportVisible,
      budgetLimitVisible,
      manageTeamsVisible,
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
