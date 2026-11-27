import {DEFAULT_MODEL_ID} from '../config/models';
import type {ChatMessage, ChatSession} from '../types/chat';

export interface ExportedChatPayload {
  schemaVersion: 1;
  app: 'PocketMind';
  exportedAt: string;
  chat: {
    id: string;
    title: string;
    createdAt: number;
    updatedAt: number;
    modelId: string;
    messages: ChatMessage[];
  };
}

/**
 * Formats a chat session into a clean human-readable .txt transcript.
 */
export function exportChatAsTxt(session: ChatSession): string {
  const header = [
    `# ${session.title}`,
    `Exported: ${new Date().toISOString()}`,
    `Model: ${session.modelId}`,
    '---',
    '',
  ];

  const body = session.messages.map((msg) => {
    const speaker = msg.role === 'user' ? 'User' : 'Assistant';
    const time = new Date(msg.createdAt).toLocaleString();
    return `[${speaker}] (${time})\n${msg.content}\n`;
  });

  return [...header, ...body].join('\n');
}

/**
 * Formats a chat session into structured JSON for lossless re-import.
 */
export function exportChatAsJson(session: ChatSession): string {
  const payload: ExportedChatPayload = {
    schemaVersion: 1,
    app: 'PocketMind',
    exportedAt: new Date().toISOString(),
    chat: {
      id: session.id,
      title: session.title,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
      modelId: session.modelId,
      messages: session.messages,
    },
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Parses an imported .json or .txt file back into a valid ChatSession.
 * Generates a fresh session ID so importing never collides with existing chats.
 */
export function parseImportedChat(
  rawContent: string,
  filename: string,
): ChatSession {
  const trimmed = rawContent.trim();
  if (!trimmed) {
    throw new Error('The selected file is empty.');
  }

  const newId = `chat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const now = Date.now();

  if (filename.toLowerCase().endsWith('.json') || trimmed.startsWith('{')) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new Error('Invalid JSON format. Please select a valid PocketMind .json export.');
    }

    const record = parsed as Record<string, unknown>;
    const chatObj = (record.chat && typeof record.chat === 'object'
      ? record.chat
      : record) as Record<string, unknown>;

    if (!Array.isArray(chatObj.messages)) {
      throw new Error('JSON file does not contain a valid messages array.');
    }

    const messages: ChatMessage[] = chatObj.messages
      .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
      .map((m, idx): ChatMessage => ({
        id: typeof m.id === 'string' ? m.id : `msg-imp-${now}-${idx}`,
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: typeof m.content === 'string' ? m.content : String(m.content ?? ''),
        createdAt: typeof m.createdAt === 'number' ? m.createdAt : now + idx,
      }))
      .filter((m) => m.content.trim().length > 0);

    if (messages.length === 0) {
      throw new Error('No messages found in the imported JSON file.');
    }

    const rawTitle =
      typeof chatObj.title === 'string' && chatObj.title.trim()
        ? chatObj.title.trim()
        : filename.replace(/\.(json|txt)$/i, '') || 'Imported Chat';

    return {
      id: newId,
      title: rawTitle,
      createdAt: typeof chatObj.createdAt === 'number' ? chatObj.createdAt : now,
      updatedAt: now,
      modelId:
        typeof chatObj.modelId === 'string' ? chatObj.modelId : DEFAULT_MODEL_ID,
      messages,
      documents: [],
    };
  }

  // Parse .txt transcript (either exported PocketMind format or plain notes)
  const lines = trimmed.split(/\r?\n/);
  let title = filename.replace(/\.(txt|md)$/i, '') || 'Imported Transcript';
  const messages: ChatMessage[] = [];
  let currentRole: 'user' | 'assistant' | null = null;
  let buffer: string[] = [];

  const flush = () => {
    const content = buffer.join('\n').trim();
    if (currentRole && content) {
      messages.push({
        id: `msg-txt-${now}-${messages.length}`,
        role: currentRole,
        content,
        createdAt: now + messages.length,
      });
    }
    buffer = [];
  };

  for (const line of lines) {
    if (line.startsWith('# ') && messages.length === 0 && !currentRole) {
      title = line.slice(2).trim() || title;
      continue;
    }
    if (/^(Exported:|Model:|---)/.test(line) && !currentRole) {
      continue;
    }
    const marker = line.match(/^\[(User|Assistant)\]/i);
    if (marker) {
      flush();
      currentRole = marker[1].toLowerCase() === 'assistant' ? 'assistant' : 'user';
      continue;
    }
    buffer.push(line);
  }
  flush();

  // Fallback if plain text file without [User]/[Assistant] markers
  if (messages.length === 0) {
    messages.push({
      id: `msg-txt-${now}-0`,
      role: 'user',
      content: trimmed,
      createdAt: now,
    });
  }

  return {
    id: newId,
    title,
    createdAt: now,
    updatedAt: now,
    modelId: DEFAULT_MODEL_ID,
    messages,
    documents: [],
  };
}
