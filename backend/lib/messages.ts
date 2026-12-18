import {
  AssistantModelMessage,
  ModelMessage,
  ToolSet,
  UIMessage,
  UserModelMessage,
  convertToModelMessages,
} from 'ai';

export const MAX_IMAGE_BASE64_LENGTH = 8 * 1024 * 1024; // ~6MB binary

export function parseBase64Image(raw: string): { data: string; mediaType: string } {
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

export function toModelMessages(rawMessages: unknown[], tools: ToolSet): ModelMessage[] {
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

export function attachReceiptImage(messages: ModelMessage[], imageBase64: string): ModelMessage[] {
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
