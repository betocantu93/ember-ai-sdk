// Port of upstream vue/src/use-chat.test-d.ts (vercel/ai f6c4ee45), checked by `ember-tsc`.
// `expect-type` is not installed, so the checks are written as type assertions.
import type { UIMessage } from 'ai';
import { Chat, useChat, type ChatInit } from '#src/index.ts';

type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;
function expectTrue<_T extends true>(): void {}

const options = {
  throttle: 50,
} satisfies ChatInit<UIMessage>;

// expectTypeOf(options.throttle).toEqualTypeOf<number>();
expectTrue<Equal<typeof options.throttle, number>>();

// Never called: only type-checked.
export function typeChecks(owner: object): void {
  // useChat(options);
  useChat(owner, options);
  new Chat(options);

  // useChat(ref(options)) and useChat(() => options): Vue accepts a ref or getter and recreates
  // the chat when it changes. Ember has no reactive init; create a new Chat instead.
  // @ts-expect-error a getter is not a ChatInit
  useChat(owner, () => options);
}
