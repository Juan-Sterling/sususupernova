export type AppMode = 'owner' | 'guest';
export type PersonaTone = 'chic_energetic' | 'cool_swag' | 'casual_bestie';
export type AvatarMood = 'cheerful' | 'thinking' | 'warning' | 'hype' | 'sleepy';
export type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'custom';

export type ExpenseCategory =
  | 'Food & Drink'
  | 'Transport'
  | 'Bills'
  | 'Shopping'
  | 'Entertainment'
  | 'Subscriptions'
  | 'Other';

export type IncomeCategory =
  | 'Salary'
  | 'Transfer Masuk'
  | 'Freelance'
  | 'Cashback'
  | 'Refund'
  | 'Lainnya';

export type TransactionCategory = ExpenseCategory | IncomeCategory;

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Food & Drink',
  'Transport',
  'Bills',
  'Shopping',
  'Entertainment',
  'Subscriptions',
  'Other',
];

export const INCOME_CATEGORIES: IncomeCategory[] = [
  'Salary',
  'Transfer Masuk',
  'Freelance',
  'Cashback',
  'Refund',
  'Lainnya',
];

export type PaymentMethod = 'QRIS' | 'Cash' | 'Transfer' | 'E-Wallet';

export const PAYMENT_METHODS: PaymentMethod[] = ['QRIS', 'Cash', 'Transfer', 'E-Wallet'];

export interface Transaction {
  id: string;
  amount: number;
  type: 'expense' | 'income';
  category: string;
  payment_method: string;
  description: string;
  status: 'confirmed' | 'pending';
  raw_notification?: string;
  created_at: string;
  pendingSync?: boolean;
}

export interface Subscription {
  id: string;
  name: string;
  amount: number;
  billing_cycle: 'monthly' | 'yearly';
  next_billing_date: string;
  payment_method: string;
  is_active: boolean;
  remind_days_before: number;
}

export interface TaskSchedule {
  id: string;
  title: string;
  scheduled_at: string;
  is_completed: boolean;
  pendingSync?: boolean;
}

export interface KnowledgeVaultItem {
  id: string;
  title: string;
  summary: string;
  source_type: 'YouTube' | 'Article' | 'Note';
  source_url: string;
  tags: string[];
  created_at: string;
  pendingSync?: boolean;
}

export interface AgentPreferences {
  agent_name: string;
  persona_tone: PersonaTone;
  user_greeting: string;
  avatar_uri: string;
  voice_enabled: boolean;
  favorite_teams: Record<string, string[]>;
  monthly_budget_limit: number;
  morning_briefing_time: string;
  pout_warning_enabled?: boolean;
}

export interface GuestQuotaState {
  limit: number;
  used: number;
  remaining: number;
  day: string;
}

export interface SportsMatch {
  id: string;
  homeTeam: string;
  awayTeam: string;
  homeAbbr: string;
  awayAbbr: string;
  homeScore: string;
  awayScore: string;
  status: 'LIVE' | 'FINAL' | 'SCHEDULED';
  statusDetail: string;
  startTime: string;
  summaryStats?: string;
}

export interface SportsStanding {
  rank: number;
  team: string;
  abbr: string;
  played?: number;
  wins: number;
  draws?: number;
  losses: number;
  points?: number;
  record: string;
}

export interface SportsUpdatePayload {
  available: boolean;
  sport: 'nba' | 'football';
  league: string;
  query_type: 'scores' | 'standings' | 'schedule';
  query: string;
  matches: SportsMatch[];
  standings?: SportsStanding[];
  fetchedAt: string;
  message?: string;
}

export type ToolCardPayload =
  | {
      cardType: 'finance';
      transaction: Transaction;
      budgetSummary?: {
        monthlySpent: number;
        monthlyLimit: number;
        usagePercent: number;
        isWarning: boolean;
      };
    }
  | {
      cardType: 'subscription';
      action: string;
      subscription?: Subscription;
      subscriptions?: Subscription[];
      totalMonthlyFixedCost?: number;
      upcomingCount?: number;
      deletedId?: string;
    }
  | {
      cardType: 'schedule';
      action: string;
      task?: TaskSchedule;
      tasks?: TaskSchedule[];
      conflicts?: Array<{ id: string; title: string; scheduled_at: string }>;
      deletedId?: string;
    }
  | {
      cardType: 'research';
      action: string;
      item?: KnowledgeVaultItem;
      items?: KnowledgeVaultItem[];
    }
  | {
      cardType: 'scoreboard';
      sport: 'nba' | 'football';
      league: string;
      query_type: 'scores' | 'standings' | 'schedule';
      matches: SportsMatch[];
      standings?: SportsStanding[];
      fetchedAt: string;
      message?: string;
    }
  | {
      cardType: 'memory';
      key: string;
      value: unknown;
    };

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  imageUri?: string;
  cards?: ToolCardPayload[];
  isError?: boolean;
}

export interface QueuedNotification {
  id: string;
  packageName: string;
  title: string;
  sanitizedText: string;
  timestamp: number;
}
