import * as ImageManipulator from 'expo-image-manipulator';
import { getFreshIdToken } from './firebase';
import { getOrCreateGuestDeviceId, saveGuestQuotaState } from './mmkv';
import {
  AgentPreferences,
  AppMode,
  ChatMessage,
  GuestQuotaState,
  KnowledgeVaultItem,
  PersonaTone,
  Subscription,
  TaskSchedule,
  ToolCardPayload,
} from '@/types/nova';

const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/+$/, '');
const GUEST_APP_KEY = (process.env.EXPO_PUBLIC_GUEST_APP_KEY ?? '').trim();

export class ApiRateLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ApiRateLimitError';
  }
}

export function isBackendConfigured(): boolean {
  return Boolean(API_URL);
}

/**
 * Compress receipt image locally to max width 1024px, JPEG 0.7 before sending to vision model.
 */
export async function compressReceiptImage(uri: string): Promise<{
  uri: string;
  base64: string;
}> {
  const result = await ImageManipulator.manipulateAsync(
    uri,
    [{ resize: { width: 1024 } }],
    {
      compress: 0.7,
      format: ImageManipulator.SaveFormat.JPEG,
      base64: true,
    }
  );

  return {
    uri: result.uri,
    base64: result.base64 ? `data:image/jpeg;base64,${result.base64}` : '',
  };
}

interface StreamChunk {
  type?: string;
  delta?: string;
  textDelta?: string;
  toolCallId?: string;
  toolName?: string;
  output?: unknown;
  errorText?: string;
}

function consumeSseBuffer(
  buffer: string,
  callbacks: {
    onText: (chunk: string) => void;
    onCard: (card: ToolCardPayload) => void;
    onErrorChunk: (msg: string) => void;
  }
): string {
  const lines = buffer.split('\n');
  const remainder = lines.pop() ?? '';

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line.startsWith('data:')) continue;
    const payload = line.slice('data:'.length).trim();
    if (!payload || payload === '[DONE]') continue;

    try {
      const parsed = JSON.parse(payload) as StreamChunk;
      if (parsed.type === 'text-delta') {
        const text = parsed.delta ?? parsed.textDelta ?? '';
        if (text) callbacks.onText(text);
      } else if (
        parsed.type === 'tool-output-available' &&
        parsed.output &&
        typeof parsed.output === 'object'
      ) {
        const out = parsed.output as ToolCardPayload;
        if ('cardType' in out) {
          callbacks.onCard(out);
        }
      } else if (parsed.type === 'error' && parsed.errorText) {
        callbacks.onErrorChunk(parsed.errorText);
      }
    } catch {
      // Ignore malformed/partial SSE JSON lines
    }
  }

  return remainder;
}

export async function sendChatToBackend(params: {
  messages: ChatMessage[];
  imageBase64?: string;
  personaTone: PersonaTone;
  agentName: string;
  onTextDelta?: (accumulatedText: string) => void;
  onCard?: (card: ToolCardPayload) => void;
}): Promise<{ text: string; cards: ToolCardPayload[] }> {
  if (!API_URL) {
    throw new Error('EXPO_PUBLIC_API_URL belum dikonfigurasi di .env.');
  }

  const token = await getFreshIdToken();
  const response = await fetch(`${API_URL}/api/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      messages: params.messages.map((m) => ({
        role: m.role,
        content: m.text,
      })),
      imageBase64: params.imageBase64,
      personaTone: params.personaTone,
      agentName: params.agentName,
      currentDateTime: new Date().toISOString(),
    }),
  });

  if (response.status === 429) {
    throw new ApiRateLimitError(
      'Kuota AI harian penuh (Error 429). Gunakan + Catat Offline untuk menyimpan ke cache lokal.'
    );
  }

  if (!response.ok) {
    const errorBody = await response.text().catch(() => '');
    throw new Error(errorBody || `Server mengembalikan status ${response.status}`);
  }

  let accumulatedText = '';
  const cards: ToolCardPayload[] = [];
  let streamErrorMessage: string | null = null;

  const handlers = {
    onText: (chunk: string) => {
      accumulatedText += chunk;
      params.onTextDelta?.(accumulatedText);
    },
    onCard: (card: ToolCardPayload) => {
      cards.push(card);
      params.onCard?.(card);
    },
    onErrorChunk: (msg: string) => {
      streamErrorMessage = msg;
    },
  };

  if (response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      buffer = consumeSseBuffer(buffer, handlers);
    }
    if (buffer.trim()) {
      consumeSseBuffer(`${buffer}\n`, handlers);
    }
  } else {
    const fullText = await response.text();
    consumeSseBuffer(`${fullText}\n`, handlers);
  }

  if (streamErrorMessage && !accumulatedText) {
    if (String(streamErrorMessage).includes('429')) {
      throw new ApiRateLimitError(streamErrorMessage);
    }
    throw new Error(streamErrorMessage);
  }

  return { text: accumulatedText.trim(), cards };
}

export async function sendGuestActionToBackend(params: {
  messages: ChatMessage[];
  imageBase64?: string;
  preferences: AgentPreferences;
  monthlySpent: number;
  pendingTransactionsCount: number;
  subscriptions: Subscription[];
  tasks: TaskSchedule[];
  vaultItems: KnowledgeVaultItem[];
}): Promise<{
  text: string;
  cards: ToolCardPayload[];
  blockedByGuardrail: boolean;
  quota?: GuestQuotaState;
}> {
  if (!API_URL) {
    throw new Error('EXPO_PUBLIC_API_URL belum dikonfigurasi di .env.');
  }

  const deviceId = getOrCreateGuestDeviceId();
  const response = await fetch(`${API_URL}/api/agent-action`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-app-key': GUEST_APP_KEY,
      'x-device-id': deviceId,
    },
    body: JSON.stringify({
      messages: params.messages.map((m) => ({
        role: m.role,
        content: m.text,
      })),
      deviceId,
      imageBase64: params.imageBase64,
      personaTone: params.preferences.persona_tone,
      agentName: params.preferences.agent_name,
      currentDateTime: new Date().toISOString(),
      localContext: {
        monthlySpent: params.monthlySpent,
        monthlyBudgetLimit: params.preferences.monthly_budget_limit,
        pendingTransactionsCount: params.pendingTransactionsCount,
        userGreeting: params.preferences.user_greeting,
        favoriteTeams: params.preferences.favorite_teams,
        morningBriefingTime: params.preferences.morning_briefing_time,
        subscriptions: params.subscriptions,
        tasks: params.tasks,
        vaultItems: params.vaultItems,
      },
    }),
  });

  if (response.status === 429) {
    throw new ApiRateLimitError(
      'Kuota AI harian Guest Mode penuh (Error 429). Gunakan + Catat Offline untuk input lokal.'
    );
  }

  if (!response.ok) {
    const errorBody = await response.text().catch(() => '');
    throw new Error(errorBody || `Server mengembalikan status ${response.status}`);
  }

  const data = (await response.json()) as {
    text: string;
    cards: ToolCardPayload[];
    blockedByGuardrail?: boolean;
    quota?: GuestQuotaState;
  };

  if (data.quota) {
    saveGuestQuotaState(data.quota);
  }

  return {
    text: data.text ?? '',
    cards: Array.isArray(data.cards) ? data.cards : [],
    blockedByGuardrail: Boolean(data.blockedByGuardrail),
    quota: data.quota,
  };
}

export async function sendParseNotificationToBackend(
  payload: {
    packageName: string;
    title: string;
    sanitizedText: string;
    timestamp: number;
  },
  mode: AppMode = 'owner'
): Promise<{
  isTransaction: boolean;
  status: 'pending' | 'confirmed' | 'duplicate' | 'ignored';
  transactionId?: string;
  autoMatchedSubscription?: string;
  extracted?: {
    amount: number;
    type: 'expense' | 'income';
    description: string;
    payment_method: string;
    category: string;
  };
}> {
  if (!API_URL) {
    throw new Error('EXPO_PUBLIC_API_URL belum dikonfigurasi.');
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (mode === 'guest') {
    headers['x-app-key'] = GUEST_APP_KEY;
    headers['x-device-id'] = getOrCreateGuestDeviceId();
  } else {
    const token = await getFreshIdToken();
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_URL}/api/parse-notification`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  if (response.status === 429) {
    throw new ApiRateLimitError('Kuota layanan AI penuh (429)');
  }

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  return response.json();
}
