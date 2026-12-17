import {
  AssistantModelMessage,
  ModelMessage,
  UIMessage,
  UserModelMessage,
  convertToModelMessages,
  stepCountIs,
  streamText,
} from 'ai';
import { z } from 'zod';
import { createAgentTools } from '@/lib/agent-tools';
import { getCurrentMonthStart } from '@/lib/dates';
import { getAdminDb, verifyUserRequest } from '@/lib/firebase-admin';
import { getGeminiModel } from '@/lib/gemini';
import { handleRouteError, jsonError } from '@/lib/http';
import { isRateLimitError } from '@/lib/retry';
import { AgentPreferences, buildSystemPrompt } from '@/lib/system-prompt';

export const maxDuration = 60;

const MAX_IMAGE_BASE64_LENGTH = 8 * 1024 * 1024; // ~6MB binary

const chatRequestSchema = z.object({
  messages: z.array(z.any()).min(1, 'messages must contain at least one message'),
  imageBase64: z.string().max(MAX_IMAGE_BASE64_LENGTH).optional(),
  personaTone: z.string().optional(),
  agentName: z.string().optional(),
  currentDateTime: z.string().optional(),
});

function parseBase64Image(raw: string): { data: string; mediaType: string } {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(raw.trim());
  if (match) {
    return {
      mediaType: match[1],
      data: match[2],
    };
  }
  return {
    mediaType: 'image/jpeg',
    data: raw.trim(),
  };
}

function isUIMessageArray(messages: unknown[]): messages is UIMessage[] {
  return messages.some(
    (m) => m && typeof m === 'object' && Array.isArray((m as { parts?: unknown }).parts)
  );
}

function toModelMessages(
  rawMessages: unknown[],
  tools: ReturnType<typeof createAgentTools>
): ModelMessage[] {
  if (isUIMessageArray(rawMessages)) {
    return convertToModelMessages(rawMessages, { tools });
  }

  return rawMessages
    .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
    .map((m): ModelMessage => {
      const role =
        m.role === 'assistant' || m.role === 'system' || m.role === 'user'
          ? m.role
          : 'user';
      const content =
        typeof m.content === 'string'
          ? m.content
          : Array.isArray(m.content)
            ? m.content
            : String(m.text ?? '');

      if (role === 'system') {
        return { role: 'system', content: typeof content === 'string' ? content : '' };
      }
      if (role === 'assistant') {
        return {
          role: 'assistant',
          content: content as AssistantModelMessage['content'],
        };
      }
      return {
        role: 'user',
        content: content as UserModelMessage['content'],
      };
    });
}

function attachReceiptImage(messages: ModelMessage[], imageBase64: string): ModelMessage[] {
  const { data, mediaType } = parseBase64Image(imageBase64);
  if (!data) return messages;

  const updated = [...messages];
  for (let i = updated.length - 1; i >= 0; i -= 1) {
    const msg = updated[i];
    if (msg.role === 'user') {
      const existingParts = Array.isArray(msg.content)
        ? msg.content
        : [{ type: 'text' as const, text: String(msg.content || 'Tolong baca struk ini.') }];

      updated[i] = {
        role: 'user',
        content: [
          ...existingParts,
          {
            type: 'image' as const,
            image: data,
            mediaType,
          },
        ],
      };
      return updated;
    }
  }

  updated.push({
    role: 'user',
    content: [
      { type: 'text', text: 'Tolong ekstrak transaksi dari gambar struk ini.' },
      { type: 'image', image: data, mediaType },
    ],
  });
  return updated;
}

async function loadPromptContext() {
  const db = getAdminDb();
  const monthStart = getCurrentMonthStart();

  try {
    const [prefSnap, txSnap, pendingSnap] = await Promise.all([
      db.collection('agent_memory').doc('preferences').get(),
      db.collection('transactions').where('created_at', '>=', monthStart).get(),
      db.collection('transactions').where('status', '==', 'pending').get(),
    ]);

    let monthlySpent = 0;
    for (const doc of txSnap.docs) {
      const data = doc.data();
      if (data.status === 'confirmed' && data.type === 'expense' && typeof data.amount === 'number') {
        monthlySpent += data.amount;
      }
    }

    return {
      db,
      preferences: (prefSnap.exists ? prefSnap.data() : null) as AgentPreferences | null,
      monthlySpent,
      pendingTransactionsCount: pendingSnap.size,
    };
  } catch {
    return {
      db,
      preferences: null,
      monthlySpent: 0,
      pendingTransactionsCount: 0,
    };
  }
}

export async function POST(request: Request) {
  try {
    await verifyUserRequest(request);

    if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()) {
      return jsonError(
        500,
        'SERVER_MISCONFIGURED',
        'Missing GOOGLE_GENERATIVE_AI_API_KEY environment variable'
      );
    }

    const body = await request.json();
    const parsed = chatRequestSchema.parse(body);

    const { db, preferences, monthlySpent, pendingTransactionsCount } = await loadPromptContext();
    const tools = createAgentTools({ db });

    let modelMessages = toModelMessages(parsed.messages, tools);
    if (parsed.imageBase64) {
      modelMessages = attachReceiptImage(modelMessages, parsed.imageBase64);
    }

    const system = buildSystemPrompt({
      agentName: parsed.agentName,
      personaTone: parsed.personaTone,
      currentDateTime: parsed.currentDateTime,
      preferences,
      monthlySpent,
      pendingTransactionsCount,
    });

    const result = streamText({
      model: getGeminiModel(),
      system,
      messages: modelMessages,
      tools,
      stopWhen: stepCountIs(5),
      maxRetries: 2,
    });

    return result.toUIMessageStreamResponse({
      onError: (error) => {
        console.error('[api/chat] stream error:', error);
        if (isRateLimitError(error)) {
          return 'Kuota layanan AI sedang penuh sementara. Coba sebentar lagi atau catat dulu lewat tombol + Catat Offline ya!';
        }
        return 'Maaf, asisten sedang mengalami kendala memproses permintaan. Silakan coba beberapa saat lagi.';
      },
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
