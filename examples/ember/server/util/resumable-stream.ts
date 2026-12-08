/**
 * A small in-memory stand-in for the `resumable-stream` package (which upstream's `chat/resume`
 * example uses with redis), with the same two calls:
 *
 * - `createNewResumableStream(streamId, makeStream)` drains the (SSE) stream in the background and
 *   buffers every chunk under `streamId`;
 * - `resumeExistingStream(streamId)` returns a stream that replays the buffered chunks and then
 *   follows the live ones until the original stream ends. It returns `null` when the stream has
 *   already finished (the client then has the full message from the chat store) and `undefined`
 *   when there is no such stream.
 *
 * Where it works:
 * - `vite dev` (routes run in node): the registry lives in the dev server process, so a reload or a
 *   second tab resumes the live generation, as with redis.
 * - Static/browser builds (routes run in the page): the generation runs inside the page that sent
 *   the message. Within the same page session (navigating to another chat route and back, or a
 *   remounted `Chat`), the registry resumes the live stream. The buffer is also mirrored to
 *   localStorage, so another tab of the same origin can resume the stream (replay + follow while
 *   the producing tab is alive). A full reload kills the producing page and with it the generation:
 *   the reloaded page replays what was buffered before the reload, and the stream ends there
 *   (detected by a missing heartbeat), leaving a partial assistant message.
 */

const PREFIX = 'ember-ai-sdk-examples:resumable-stream:';
/** The producer writes a heartbeat this often while it is alive. */
const HEARTBEAT_MS = 1000;
/** A persisted stream whose heartbeat is older than this lost its producer (page reloaded or closed). */
const STALE_MS = 3000;
const POLL_MS = 50;

interface Entry {
  chunks: string[];
  done: boolean;
  listeners: Set<() => void>;
}

interface Persisted {
  chunks: string[];
  done: boolean;
  updatedAt: number;
}

const live = new Map<string, Entry>();

function storage(): Storage | undefined {
  try {
    return typeof window !== 'undefined' ? window.localStorage : undefined;
  } catch {
    return undefined;
  }
}

function persist(streamId: string, entry: Entry): void {
  try {
    const value: Persisted = {
      // a finished stream is not replayed (resume returns null), so drop its chunks
      chunks: entry.done ? [] : entry.chunks,
      done: entry.done,
      updatedAt: Date.now(),
    };
    storage()?.setItem(PREFIX + streamId, JSON.stringify(value));
  } catch {
    // quota or blocked storage: this page session only
  }
}

function readPersisted(streamId: string): Persisted | undefined {
  try {
    const raw = storage()?.getItem(PREFIX + streamId);
    return raw ? (JSON.parse(raw) as Persisted) : undefined;
  } catch {
    return undefined;
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Replay + follow a stream of this page session. */
function followLive(entry: Entry): ReadableStream<string> {
  let index = 0;
  return new ReadableStream<string>({
    async pull(controller) {
      while (index >= entry.chunks.length && !entry.done) {
        await new Promise<void>((resolve) => {
          const listener = () => {
            entry.listeners.delete(listener);
            resolve();
          };
          entry.listeners.add(listener);
        });
      }
      if (index < entry.chunks.length) {
        controller.enqueue(entry.chunks[index++]!);
      } else {
        controller.close();
      }
    },
  });
}

/** Replay + follow a stream produced by another page (another tab, or this tab before a reload). */
function followPersisted(streamId: string): ReadableStream<string> {
  let index = 0;
  return new ReadableStream<string>({
    async pull(controller) {
      for (;;) {
        const persisted = readPersisted(streamId);
        if (persisted === undefined) return controller.close();
        if (index < persisted.chunks.length) {
          return controller.enqueue(persisted.chunks[index++]!);
        }
        if (persisted.done || Date.now() - persisted.updatedAt > STALE_MS) {
          return controller.close();
        }
        await sleep(POLL_MS);
      }
    },
  });
}

export function createResumableStreamContext(_options: {
  /** Keeps a serverless function alive while the stream drains (Next's `after`). Not needed here. */
  waitUntil?: ((promise: Promise<unknown>) => void) | null;
}) {
  return {
    async createNewResumableStream(
      streamId: string,
      makeStream: () => ReadableStream<string>,
    ): Promise<ReadableStream<string> | null> {
      const entry: Entry = { chunks: [], done: false, listeners: new Set() };
      live.set(streamId, entry);
      persist(streamId, entry);

      const notify = () => {
        for (const listener of [...entry.listeners]) listener();
      };
      const heartbeat = storage() ? setInterval(() => persist(streamId, entry), HEARTBEAT_MS) : undefined;

      const drain = async () => {
        const reader = makeStream().getReader();
        try {
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            entry.chunks.push(value);
            persist(streamId, entry);
            notify();
          }
        } finally {
          entry.done = true;
          clearInterval(heartbeat);
          persist(streamId, entry);
          notify();
        }
      };
      const draining = drain().catch((error: unknown) => console.error(error));
      _options.waitUntil?.(draining);

      return followLive(entry);
    },

    async resumeExistingStream(streamId: string): Promise<ReadableStream<string> | null | undefined> {
      const entry = live.get(streamId);
      if (entry) return entry.done ? null : followLive(entry);
      const persisted = readPersisted(streamId);
      if (!persisted) return undefined;
      return persisted.done ? null : followPersisted(streamId);
    },
  };
}
