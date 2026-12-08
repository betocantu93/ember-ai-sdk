import { tracked } from '@glimmer/tracking';
import { trackedArray } from '@ember/reactive/collections';
import {
  AbstractChat,
  type ChatInit as BaseChatInit,
  type ChatState,
  type ChatStatus,
  type CreateUIMessage,
  type UIMessage,
} from 'ai';
import {
  patchMessage,
  toPlain,
  toReactiveMessage,
} from './reactive-message.ts';

export type { CreateUIMessage, UIMessage };

export type ChatInit<UI_MESSAGE extends UIMessage = UIMessage> =
  BaseChatInit<UI_MESSAGE> & {
    /**
     * Throttle wait time in milliseconds for publishing message updates to the
     * UI. Positive values enable throttling: the first update renders at once,
     * later ones are coalesced until the interval ends, and the final message
     * is always published before the status becomes `ready` or `error`.
     * Stream processing and callbacks still run for every chunk.
     * Defaults to undefined (every chunk is published). Same as `throttle` in
     * `@ai-sdk/vue`'s `useChat` and `experimental_throttle` in `@ai-sdk/react`.
     */
    throttle?: number;

    /**
     * Resume an ongoing stream for this chat id when the chat is created (React's `resume`
     * option). Calls `resumeStream()` in a microtask, so it is safe in a getter or constructor
     * that runs during render. Requires a transport with `reconnectToStream`.
     */
    resume?: boolean;

    /** @deprecated React's name for `throttle`; use `throttle`. */
    experimental_throttle?: number;
  };

/**
 * `ChatState` for Ember (DESIGN.md section 3).
 *
 * `AbstractChat` reads and writes `messages`, a plain array that is always current (it keeps the
 * stream's own mutable message objects, like the other adapters). The UI reads `published`: a
 * tracked array of reactive messages that is patched key by key from the plain array, so a
 * streamed token dirties only the text of the part it belongs to.
 */
export class EmberChatState<
  UI_MESSAGE extends UIMessage,
> implements ChatState<UI_MESSAGE> {
  #messages: UI_MESSAGE[];
  #sources: UI_MESSAGE[] = [];
  #dirty = new Set<number>();
  #throttleWaitMs: number | undefined;
  #timeout: ReturnType<typeof setTimeout> | undefined;
  #pending = false;
  #active = true;

  /** The reactive view of the messages, read by `chat.messages`. */
  @tracked published: UI_MESSAGE[];
  @tracked private _status: ChatStatus = 'ready';
  @tracked error: Error | undefined = undefined;
  @tracked experimental_queuedMessages: UI_MESSAGE[] = [];

  constructor(messages: UI_MESSAGE[] = [], throttleWaitMs?: number) {
    this.#messages = [...messages];
    this.#throttleWaitMs =
      throttleWaitMs != null &&
      Number.isFinite(throttleWaitMs) &&
      throttleWaitMs > 0
        ? throttleWaitMs
        : undefined;
    // built directly (not through #publish, which reads then writes tracked state) so a Chat can
    // be created during render, e.g. in a getter
    this.published = trackedArray(
      this.#messages.map((message) => toReactiveMessage(message)),
    );
    this.#sources = [...this.#messages];
  }

  get status(): ChatStatus {
    return this._status;
  }

  set status(status: ChatStatus) {
    // terminal states must never become observable before the final message
    if (status === 'ready' || status === 'error') this.#flush();
    this._status = status;
  }

  get messages(): UI_MESSAGE[] {
    return this.#messages;
  }

  set messages(messages: UI_MESSAGE[]) {
    const previous = this.#messages;
    // the published view must not alias the caller's array
    this.#messages = [...messages];
    for (let index = 0; index < messages.length; index++) {
      if (messages[index] !== previous[index]) this.#dirty.add(index);
    }
    this.#schedule();
  }

  pushMessage = (message: UI_MESSAGE) => {
    this.#messages.push(message);
    this.#dirty.add(this.#messages.length - 1);
    this.#schedule();
  };

  popMessage = () => {
    this.#messages.pop();
    this.#schedule();
  };

  replaceMessage = (index: number, message: UI_MESSAGE) => {
    this.#messages[index] = message;
    this.#dirty.add(index);
    this.#schedule();
  };

  snapshot = <T>(thing: T): T => toPlain(thing);

  /** Whether the published messages have every update (false while a throttled update waits). */
  get synced(): boolean {
    return !this.#pending && this.#dirty.size === 0;
  }

  /** Publish pending (throttled) updates now. */
  flush(): void {
    if (this.#active) this.#flush();
  }

  /** Stop publishing (called when the owner of a `useChat` is destroyed). */
  dispose(): void {
    this.#active = false;
    this.#pending = false;
    this.#dirty.clear();
    if (this.#timeout != null) {
      clearTimeout(this.#timeout);
      this.#timeout = undefined;
    }
  }

  #schedule(): void {
    if (!this.#active) return;
    if (this.#throttleWaitMs == null) {
      this.#publish();
      return;
    }
    if (this.#timeout == null) {
      // publish the leading update at once, coalesce the rest until the interval ends
      this.#publish();
      this.#timeout = setTimeout(this.#intervalEnd, this.#throttleWaitMs);
    } else {
      this.#pending = true;
    }
  }

  #intervalEnd = () => {
    this.#timeout = undefined;
    if (!this.#active || !this.#pending) return;
    this.#pending = false;
    this.#publish();
    this.#timeout = setTimeout(this.#intervalEnd, this.#throttleWaitMs);
  };

  #flush(): void {
    if (this.#timeout != null) {
      clearTimeout(this.#timeout);
      this.#timeout = undefined;
    }
    if (
      this.#pending ||
      this.#dirty.size > 0 ||
      this.#sources.length !== this.#messages.length
    ) {
      this.#pending = false;
      this.#publish();
    }
  }

  #publish(): void {
    if (!this.#active) return;
    const source = this.#messages;
    const published = this.published;

    // a structural change (messages removed or reordered) replaces the array in one write;
    // appends and in-place updates keep it, so `{{#each}}` over it is not invalidated per token
    let structural = source.length < published.length;
    const next: UI_MESSAGE[] = new Array<UI_MESSAGE>(source.length);
    for (let index = 0; index < source.length; index++) {
      const message = source[index]!;
      const current = published[index];
      const changed =
        this.#dirty.has(index) || this.#sources[index] !== message;
      if (current === undefined) {
        next[index] = toReactiveMessage(message);
      } else if (!changed) {
        next[index] = current;
      } else if (patchMessage(current, message)) {
        next[index] = current;
      } else {
        next[index] = toReactiveMessage(message);
        structural = true;
      }
    }

    this.#sources = [...source];
    this.#dirty.clear();

    if (structural) {
      this.published = trackedArray(next);
    } else if (next.length > published.length) {
      published.push(...next.slice(published.length));
    }
  }
}

/**
 * The Ember chat: `AbstractChat` from `ai` with tracked state.
 *
 * ```ts
 * chat = new Chat({ transport: new DefaultChatTransport({ api: '/api/chat' }) });
 * ```
 *
 * Read `chat.messages`, `chat.status` and `chat.error` in templates; they update as the response
 * streams, one part at a time. Use `useChat(this, init)` to stop the chat when its owner is
 * destroyed.
 */
export class Chat<
  UI_MESSAGE extends UIMessage = UIMessage,
> extends AbstractChat<UI_MESSAGE> {
  #state: EmberChatState<UI_MESSAGE>;

  constructor({
    throttle,
    experimental_throttle,
    resume,
    ...init
  }: ChatInit<UI_MESSAGE> = {}) {
    const state = new EmberChatState<UI_MESSAGE>(
      init.messages,
      throttle ?? experimental_throttle,
    );
    super({ ...init, state });
    this.#state = state;

    // regenerate() is the one AbstractChat method that reads the public `messages` (by the
    // internal index): publish pending throttled updates first so both lists agree
    const regenerate = this.regenerate;
    this.regenerate = (options) => {
      state.flush();
      return regenerate(options);
    };

    if (resume) {
      queueMicrotask(() => void this.resumeStream());
    }

    const dispose = this.dispose;
    /** Stops active work, releases the transport and stops updating the UI. */
    this.dispose = async () => {
      state.dispose();
      await dispose();
    };
  }

  /**
   * Stop updating the UI and abort the active request, without closing the transport (it may be
   * shared). `useChat` calls this when its parent is destroyed; `dispose()` also closes the
   * transport.
   */
  detach(): void {
    this.#state.dispose();
    void this.stop();
  }

  /** The messages, as reactive objects. Treat them as read-only; assign `chat.messages` to change them. */
  override get messages(): UI_MESSAGE[] {
    return this.#state.published;
  }

  override set messages(messages: UI_MESSAGE[]) {
    super.messages = messages;
  }

  override get lastMessage(): UI_MESSAGE | undefined {
    const published = this.#state.published.at(-1);
    // AbstractChat decides on the parts of the last message; while a throttled update waits,
    // only the internal message is current
    return this.#state.synced ? published : this.#state.messages.at(-1);
  }
}
