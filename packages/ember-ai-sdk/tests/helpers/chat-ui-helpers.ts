/**
 * Helpers for the ported upstream UI tests (vue `use-chat.ui.test.ts`, `chat.vue.ui.test.tsx`):
 * the counterparts of `setup-test-component.ts`, `screen.getByTestId`, `userEvent.upload`,
 * `vi.useFakeTimers()` and Vue's `useChat(() => init)` (a chat that is recreated when its init
 * changes).
 */
import { cached } from '@glimmer/tracking';
import { registerDestructor } from '@ember/destroyable';
import { find, render, triggerEvent } from '@ember/test-helpers';
import type { UIMessage, UIMessageChunk } from 'ai';
import { Chat, type ChatInit } from '#src/index.ts';

export function formatChunk(part: UIMessageChunk): string {
  return `data: ${JSON.stringify(part)}\n\n`;
}

/** `screen.getByTestId('x')` selector. */
export function testId(id: string): string {
  return `[data-testid="${id}"]`;
}

/** `screen.queryByTestId('x')?.textContent` */
export function textOf(id: string): string | null | undefined {
  return find(testId(id))?.textContent;
}

/**
 * `setupTestComponent(TestComponent)`: render the component before each test of the module.
 * Call after `setupRenderingTest(hooks)`; teardown (upstream `cleanup()`) is done by it.
 */
export function setupTestComponent(
  hooks: NestedHooks,
  TestComponent: object,
): void {
  hooks.beforeEach(async function () {
    await render(TestComponent);
  });
}

/** A real `FileList` (as the browser gives a file input). */
export function createFileList(...files: File[]): FileList {
  const dataTransfer = new DataTransfer();
  for (const file of files) dataTransfer.items.add(file);
  return dataTransfer.files;
}

/**
 * `userEvent.upload(input, file)`: select files on a file input and fire `change`.
 * (`triggerEvent(input, 'change', { files })` only accepts an array, which it installs as
 * `input.files` as is; `chat.sendMessage({ files })` needs a real `FileList`.)
 */
export async function upload(
  selector: string,
  ...files: File[]
): Promise<void> {
  const input = find(selector) as HTMLInputElement;
  input.files = createFileList(...files);
  await triggerEvent(input, 'change');
}

// template helpers

export function stringify(value: unknown, indent?: number): string {
  return JSON.stringify(value, null, indent);
}

/** `error?.toString()` */
export function errorText(error: unknown): string {
  return error == null ? '' : String(error);
}

/** The text parts of a message, joined. */
export function getText(message: UIMessage | undefined): string | undefined {
  return message?.parts
    .map((part) => (part.type === 'text' ? part.text : ''))
    .join('');
}

/** `{{ m.role === 'user' ? 'User: ' : 'AI: ' }} {{ text }}` */
export function messageLabel(message: UIMessage): string {
  return `${message.role === 'user' ? 'User: ' : 'AI: '}${getText(message)}`;
}

export function at<T>(array: readonly T[], index: number): T | undefined {
  return array[index];
}

export function eq(a: unknown, b: unknown): boolean {
  return a === b;
}

// timers

const realSetTimeout = globalThis.setTimeout;
const realClearTimeout = globalThis.clearTimeout;

/** Let pending microtasks and real macrotasks run (does not advance fake timers). */
export function tick(): Promise<void> {
  return new Promise((resolve) => realSetTimeout(resolve, 0));
}

export interface FakeClock {
  /** `vi.advanceTimersByTimeAsync(ms)` */
  advanceTimersByTimeAsync(ms: number): Promise<void>;
  /** `vi.useRealTimers()` */
  uninstall(): void;
}

/**
 * `vi.useFakeTimers()` for `setTimeout`/`clearTimeout`. `@ember/test-helpers` and QUnit keep the
 * real timers (captured when they load), so `render`/`settled` still work while it is installed.
 */
export function useFakeTimers(): FakeClock {
  let now = 0;
  let nextId = 1;
  const timers = new Map<
    number,
    { at: number; callback: (...args: unknown[]) => void; args: unknown[] }
  >();

  globalThis.setTimeout = ((
    callback: (...args: unknown[]) => void,
    delay?: number,
    ...args: unknown[]
  ) => {
    const id = nextId++;
    timers.set(id, {
      at: now + Math.max(0, Number(delay) || 0),
      callback,
      args,
    });
    return id;
  }) as unknown as typeof setTimeout;
  globalThis.clearTimeout = (id: number | undefined) => {
    if (id != null) timers.delete(id);
  };

  return {
    async advanceTimersByTimeAsync(ms: number) {
      const target = now + ms;
      for (;;) {
        await tick();
        let next:
          | [
              number,
              {
                at: number;
                callback: (...args: unknown[]) => void;
                args: unknown[];
              },
            ]
          | undefined;
        for (const entry of timers) {
          if (
            entry[1].at <= target &&
            (next === undefined || entry[1].at < next[1].at)
          )
            next = entry;
        }
        if (next === undefined) break;
        timers.delete(next[0]);
        now = next[1].at;
        next[1].callback(...next[1].args);
      }
      now = target;
      await tick();
    },
    uninstall() {
      globalThis.setTimeout = realSetTimeout;
      globalThis.clearTimeout = realClearTimeout;
      timers.clear();
    },
  };
}

/** Upstream `waitForCondition`: poll a condition for up to 100 ticks, without advancing timers. */
export async function waitForCondition(
  condition: () => boolean,
): Promise<void> {
  for (let index = 0; index < 100; index++) {
    await Promise.resolve();
    await tick();
    if (condition()) return;
  }
  throw new Error('Condition was not met');
}

// reactive init

/**
 * The Ember counterpart of Vue's `useChat(() => init)`: `chat` is a new `Chat` whenever a tracked
 * value read by `init` changes. The previous chat is disposed (its pending publications are
 * cancelled), and the current one is disposed with `parent`.
 */
export class ReactiveChat<UI_MESSAGE extends UIMessage = UIMessage> {
  #init: () => ChatInit<UI_MESSAGE>;
  #current: Chat<UI_MESSAGE> | undefined;

  constructor(init: () => ChatInit<UI_MESSAGE>) {
    this.#init = init;
  }

  @cached
  get chat(): Chat<UI_MESSAGE> {
    const init = this.#init();
    void this.#current?.dispose();
    this.#current = new Chat<UI_MESSAGE>(init);
    return this.#current;
  }

  dispose(): void {
    void this.#current?.dispose();
  }
}

export function useReactiveChat<UI_MESSAGE extends UIMessage = UIMessage>(
  parent: object,
  init: () => ChatInit<UI_MESSAGE>,
): ReactiveChat<UI_MESSAGE> {
  const reactive = new ReactiveChat<UI_MESSAGE>(init);
  registerDestructor(parent, () => reactive.dispose());
  return reactive;
}
