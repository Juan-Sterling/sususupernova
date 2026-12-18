import { generateText, stepCountIs } from 'ai';
import { z } from 'zod';
import { createAgentTools } from '@/lib/agent-tools';
import { getGeminiModel } from '@/lib/gemini';
import { verifyGuestRequest } from '@/lib/guest-auth';
import { handleRouteError, jsonError } from '@/lib/http';
import {
  MAX_IMAGE_BASE64_LENGTH,
  attachReceiptImage,
  toModelMessages,
} from '@/lib/messages';
import { withGeminiRetry } from '@/lib/retry';
import { buildGuestGuardrailPrompt } from '@/lib/system-prompt';

export const maxDuration = 60;

const agentActionSchema = z.object({
  messages: z.array(z.any()).min(1, 'messages must contain at least one message'),
  deviceId: z.string().optional(),
  imageBase64: z.string().max(MAX_IMAGE_BASE64_LENGTH).optional(),
  personaTone: z.string().optional(),
  agentName: z.string().optional(),
  currentDateTime: z.string().optional(),
  localContext: z
    .object({
      monthlySpent: z.number().optional(),
      monthlyBudgetLimit: z.number().optional(),
      pendingTransactionsCount: z.number().optional(),
      userGreeting: z.string().optional(),
      favoriteTeams: z.record(z.any()).optional(),
      morningBriefingTime: z.string().optional(),
      subscriptions: z.array(z.any()).optional(),
      tasks: z.array(z.any()).optional(),
      vaultItems: z.array(z.any()).optional(),
    })
    .optional(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = agentActionSchema.parse(body);

    const { quota } = verifyGuestRequest(request, { deviceId: parsed.deviceId });

    if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()) {
      return jsonError(
        500,
        'SERVER_MISCONFIGURED',
        'Missing GOOGLE_GENERATIVE_AI_API_KEY environment variable'
      );
    }

    const localCtx = parsed.localContext;
    const tools = createAgentTools({
      mode: 'guest',
      guestContext: {
        monthlySpent: localCtx?.monthlySpent,
        monthlyBudgetLimit: localCtx?.monthlyBudgetLimit,
        subscriptions: localCtx?.subscriptions as never,
        tasks: localCtx?.tasks as never,
        vaultItems: localCtx?.vaultItems as never,
      },
    });

    let modelMessages = toModelMessages(parsed.messages, tools);
    if (parsed.imageBase64) {
      modelMessages = attachReceiptImage(modelMessages, parsed.imageBase64);
    }

    const system = buildGuestGuardrailPrompt({
      agentName: parsed.agentName,
      personaTone: parsed.personaTone,
      currentDateTime: parsed.currentDateTime,
      preferences: {
        agent_name: parsed.agentName,
        persona_tone: parsed.personaTone,
        user_greeting: localCtx?.userGreeting,
        monthly_budget_limit: localCtx?.monthlyBudgetLimit,
        favorite_teams: localCtx?.favoriteTeams as Record<string, string[] | string> | undefined,
        morning_briefing_time: localCtx?.morningBriefingTime,
      },
      monthlySpent: localCtx?.monthlySpent ?? 0,
      pendingTransactionsCount: localCtx?.pendingTransactionsCount ?? 0,
    });

    const result = await withGeminiRetry(
      () =>
        generateText({
          model: getGeminiModel(),
          system,
          messages: modelMessages,
          tools,
          stopWhen: stepCountIs(4),
          maxRetries: 0,
        }),
      { maxRetries: 2, baseDelayMs: 2000 }
    );

    const cards: Array<Record<string, unknown>> = [];
    for (const step of result.steps) {
      for (const toolResult of step.toolResults) {
        const out = toolResult.output;
        if (out && typeof out === 'object' && 'cardType' in out) {
          cards.push(out as Record<string, unknown>);
        }
      }
    }

    return Response.json({
      text: result.text.trim(),
      cards,
      blockedByGuardrail: cards.length === 0,
      quota,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
