/**
 * Small helpers for the ported upstream tests: vitest's `vi.fn()`, `vi.waitFor`,
 * `expect.objectContaining` / `expect.any` matching, translated to QUnit.
 */
import { waitUntil } from '@ember/test-helpers';

export interface Mock<ARGS extends unknown[] = any[], RET = any> {
  (...args: ARGS): RET;
  mock: { calls: ARGS[]; results: RET[] };
  mockImplementation(impl: (...args: ARGS) => RET): Mock<ARGS, RET>;
  mockClear(): void;
}

/** `vi.fn()` */
export function fn<ARGS extends unknown[] = any[], RET = any>(
  impl?: (...args: ARGS) => RET,
): Mock<ARGS, RET> {
  let implementation = impl;
  const mock = ((...args: ARGS) => {
    mock.mock.calls.push(args);
    const result = implementation?.(...args) as RET;
    mock.mock.results.push(result);
    return result;
  }) as Mock<ARGS, RET>;
  mock.mock = { calls: [], results: [] };
  mock.mockImplementation = (next) => {
    implementation = next;
    return mock;
  };
  mock.mockClear = () => {
    mock.mock = { calls: [], results: [] };
  };
  return mock;
}

/** `vi.waitFor(() => expect(...))`: retry a check until it stops throwing (or returns true). */
export async function waitFor(
  check: () => unknown,
  timeout = 2000,
): Promise<void> {
  let lastError: unknown;
  try {
    await waitUntil(
      () => {
        try {
          const result = check();
          return result !== false;
        } catch (error) {
          lastError = error;
          return false;
        }
      },
      { timeout },
    );
  } catch {
    throw lastError instanceof Error
      ? lastError
      : new Error('waitFor timed out');
  }
}

/** Throwing equality for use inside `waitFor`. */
export function check(condition: boolean, message = 'check failed'): void {
  if (!condition) throw new Error(message);
}

const ANY = Symbol('any');
const CONTAINING = Symbol('containing');

/** `expect.any(Constructor)` */
export function any(ctor: unknown): unknown {
  return { [ANY]: ctor };
}

/** `expect.objectContaining({...})` */
export function objectContaining(expected: Record<string, unknown>): unknown {
  return { [CONTAINING]: expected };
}

/** Deep match with support for `any()` and `objectContaining()`. Plain JSON compare otherwise. */
export function matches(actual: unknown, expected: unknown): boolean {
  if (expected !== null && typeof expected === 'object') {
    if (ANY in expected) {
      const ctor = (expected as Record<symbol, unknown>)[ANY];
      if (ctor === String) return typeof actual === 'string';
      if (ctor === Number) return typeof actual === 'number';
      if (ctor === Function) return typeof actual === 'function';
      if (ctor === Object) return actual !== null && typeof actual === 'object';
      return actual instanceof (ctor as new () => unknown);
    }
    if (CONTAINING in expected) {
      const subset = (expected as Record<symbol, Record<string, unknown>>)[
        CONTAINING
      ]!;
      return (
        actual !== null &&
        typeof actual === 'object' &&
        Object.keys(subset).every((key) =>
          matches((actual as Record<string, unknown>)[key], subset[key]),
        )
      );
    }
    if (Array.isArray(expected)) {
      return (
        Array.isArray(actual) &&
        actual.length === expected.length &&
        expected.every((item, index) => matches(actual[index], item))
      );
    }
    if (actual === null || typeof actual !== 'object') return false;
    const expectedKeys = Object.keys(expected).filter(
      (key) => (expected as Record<string, unknown>)[key] !== undefined,
    );
    const actualKeys = Object.keys(actual).filter(
      (key) => (actual as Record<string, unknown>)[key] !== undefined,
    );
    if (expectedKeys.length !== actualKeys.length) return false;
    return expectedKeys.every((key) =>
      matches(
        (actual as Record<string, unknown>)[key],
        (expected as Record<string, unknown>)[key],
      ),
    );
  }
  if (typeof expected === 'number' && Number.isNaN(expected))
    return Number.isNaN(actual);
  return actual === expected;
}

/** Plain copy for readable assertion diffs (proxies → plain objects). */
export function plain<T>(value: T): T {
  return value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);
}

/** `expect(actual).toEqual(expected)` with matcher support, as a QUnit assertion. */
export function assertMatches(
  assert: Assert,
  actual: unknown,
  expected: unknown,
  message?: string,
): void {
  const ok = matches(actual, expected);
  assert.pushResult({
    result: ok,
    actual: plain(actual),
    expected: ok ? plain(actual) : expected,
    message: message ?? 'matches',
  });
}
