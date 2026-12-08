/**
 * Helpers for the ported `chat.svelte.test.ts` (tests/unit/chat-test.ts).
 */
import type { UIMessageChunk } from 'ai';
import { matches, plain, waitFor, type Mock } from './expect.ts';

export function formatChunk(part: UIMessageChunk): string {
  return `data: ${JSON.stringify(part)}\n\n`;
}

export function createFileList(...files: File[]): FileList {
  // file lists are really hard to create :(
  const input = document.createElement('input');
  input.setAttribute('type', 'file');
  input.setAttribute('name', 'file-upload');
  input.multiple = true;
  const fileList = Object.create(input.files) as FileList &
    Record<number, File>;
  for (let i = 0; i < files.length; i++) {
    fileList[i] = files[i]!;
  }
  Object.defineProperty(fileList, 'length', { value: files.length });
  return fileList;
}

/** `promiseWithResolvers` from @ai-sdk/svelte's utils. */
export function promiseWithResolvers<T>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
} {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function isMatcher(value: object): boolean {
  return Object.getOwnPropertySymbols(value).length > 0;
}

/**
 * vitest `toStrictEqual` (and inline snapshots, which print `undefined` keys): like `matches`, but
 * keys whose value is `undefined` must be present on both sides.
 */
export function strictMatches(actual: unknown, expected: unknown): boolean {
  if (expected !== null && typeof expected === 'object') {
    if (isMatcher(expected)) return matches(actual, expected);
    if (Array.isArray(expected)) {
      return (
        Array.isArray(actual) &&
        actual.length === expected.length &&
        expected.every((item, index) => strictMatches(actual[index], item))
      );
    }
    // no prototype check: reactive messages and parts are `trackedObject` proxies, whose
    // prototype is `TrackedObject.prototype` (DESIGN.md section 3, a deliberate difference)
    if (actual === null || typeof actual !== 'object' || Array.isArray(actual))
      return false;
    const expectedKeys = Object.keys(expected).sort();
    const actualKeys = Object.keys(actual).sort();
    if (expectedKeys.join('\0') !== actualKeys.join('\0')) return false;
    return expectedKeys.every((key) =>
      strictMatches(
        (actual as Record<string, unknown>)[key],
        (expected as Record<string, unknown>)[key],
      ),
    );
  }
  if (typeof expected === 'number' && Number.isNaN(expected))
    return Number.isNaN(actual);
  return actual === expected;
}

/** Plain copy that keeps `undefined` values visible in QUnit diffs. */
function show(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(show);
  if (value !== null && typeof value === 'object') {
    if (isMatcher(value)) return '<matcher>';
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value)) {
      const item = (value as Record<string, unknown>)[key];
      out[key] = item === undefined ? '<undefined>' : show(item);
    }
    return out;
  }
  return value;
}

/** `expect(actual).toStrictEqual(expected)` / `toMatchInlineSnapshot(...)`. */
export function assertStrictMatches(
  assert: Assert,
  actual: unknown,
  expected: unknown,
  message?: string,
): void {
  const ok = strictMatches(actual, expected);
  assert.pushResult({
    result: ok,
    actual: show(actual),
    expected: ok ? show(actual) : show(expected),
    message: message ?? 'strictly matches',
  });
}

/**
 * `await vi.waitFor(() => expect(getActual()).toStrictEqual(expected))` (or `toEqual` with
 * `strict: false`): waits for the match, then records one assertion (with a diff on timeout).
 */
export async function waitForMatch(
  assert: Assert,
  getActual: () => unknown,
  expected: unknown,
  { strict = true, message }: { strict?: boolean; message?: string } = {},
): Promise<void> {
  const test = strict ? strictMatches : matches;
  let ok = true;
  try {
    await waitFor(() => test(getActual(), expected));
  } catch {
    ok = false;
  }
  const actual = getActual();
  assert.pushResult({
    result: ok,
    actual: strict ? show(actual) : plain(actual),
    expected: ok ? (strict ? show(actual) : plain(actual)) : show(expected),
    message: message ?? 'eventually matches',
  });
}

/** `expect(mock).toHaveBeenCalledExactlyOnceWith(...args)` (vitest `equals`, so `toEqual` semantics). */
export function assertCalledExactlyOnceWith(
  assert: Assert,
  mock: Mock,
  ...args: unknown[]
): void {
  assert.strictEqual(mock.mock.calls.length, 1, 'called exactly once');
  const call = mock.mock.calls[0] ?? [];
  const ok = matches(call, args);
  assert.pushResult({
    result: ok,
    actual: plain(call),
    expected: ok ? plain(call) : show(args),
    message: 'called with',
  });
}
