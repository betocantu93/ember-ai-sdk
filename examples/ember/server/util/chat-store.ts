// Port of examples/ai-e2e-next/util/chat-store.ts
//
// Upstream keeps chats and stream ids in `.chats/<id>.json` and `.streams/<id>.json` (node `fs`).
// The example routes also run in the browser (static builds), so this store is isomorphic: an
// in-memory Map, mirrored to localStorage when it exists so a chat survives a page reload in the
// browser. Under `vite dev` (node) the Map lives as long as the dev server.
import { generateId, type UIMessage } from 'ai';

// example implementation for demo purposes
// in a real app, you would save the chat to a database
// and use the id from the database entry

// Treat chat IDs as opaque tokens before using them as storage keys.
const chatIdRegex = /^[A-Za-z0-9_-]+$/;

const PREFIX = 'ember-ai-sdk-examples';
const memory = new Map<string, string>();

function storage(): Storage | undefined {
  try {
    return typeof window !== 'undefined' ? window.localStorage : undefined;
  } catch {
    return undefined; // blocked (private mode, sandboxed iframe)
  }
}

function read(key: string): string | undefined {
  try {
    const stored = storage()?.getItem(key);
    if (stored != null) return stored;
  } catch {
    // fall back to memory
  }
  return memory.get(key);
}

function write(key: string, value: string): void {
  memory.set(key, value);
  try {
    storage()?.setItem(key, value);
  } catch {
    // quota or blocked storage: memory only
  }
}

export async function createChat(): Promise<string> {
  const id = generateId();
  write(getChatKey(id), '[]');
  return id;
}

export async function saveChat({
  chatId,
  messages,
}: {
  chatId: string;
  messages: UIMessage[];
}): Promise<void> {
  write(getChatKey(chatId), JSON.stringify(messages, null, 2));
}

export async function appendMessageToChat({
  chatId,
  message,
}: {
  chatId: string;
  message: UIMessage;
}): Promise<void> {
  const messages = await loadChat(chatId);
  messages.push(message);
  write(getChatKey(chatId), JSON.stringify(messages, null, 2));
}

export async function loadChat(id: string): Promise<UIMessage[]> {
  return JSON.parse(read(getChatKey(id)) ?? '[]') as UIMessage[];
}

export async function appendStreamId({
  chatId,
  streamId,
}: {
  chatId: string;
  streamId: string;
}) {
  const streams = await loadStreams(chatId);
  streams.push(streamId);
  write(getStreamsKey(chatId), JSON.stringify(streams, null, 2));
}

export async function loadStreams(chatId: string): Promise<string[]> {
  return JSON.parse(read(getStreamsKey(chatId)) ?? '[]') as string[];
}

function getChatKey(id: string): string {
  return `${PREFIX}:chats:${checkId(id)}`;
}

function getStreamsKey(id: string): string {
  return `${PREFIX}:streams:${checkId(id)}`;
}

function checkId(id: string): string {
  if (!chatIdRegex.test(id)) {
    throw new Error('Invalid chat ID');
  }
  return id;
}
