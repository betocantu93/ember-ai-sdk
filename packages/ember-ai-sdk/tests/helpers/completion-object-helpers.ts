/**
 * Helpers for the ported completion / structured-object tests (svelte + vue adapters).
 */
import { destroy } from '@ember/destroyable';
import { setOwner } from '@ember/owner';
import type Owner from '@ember/owner';
import type { UIMessageChunk } from 'ai';

export function formatChunk(part: UIMessageChunk): string {
  return `data: ${JSON.stringify(part)}\n\n`;
}

/**
 * Vue's `effectScope()`: a parent for `useCompletion(scope, ...)` / `useObject(scope, ...)` that
 * belongs to `owner` (so instances share state like inside one app). `stop()` destroys it, which
 * runs the `use*` destructors (`scope.stop()`).
 */
export function effectScope(owner: Owner): { stop(): void } {
  const scope = {
    stop() {
      destroy(scope);
    },
  };
  setOwner(scope, owner);
  return scope;
}

/**
 * Vue's `watch(source, cb, { flush: 'sync' })` for a tracked property: wraps the property's
 * accessor on `target` so `callback` runs synchronously after every write.
 */
export function watchSync<T extends object, K extends keyof T>(
  target: T,
  key: K,
  callback: (value: T[K]) => void,
): void {
  let descriptor: PropertyDescriptor | undefined;
  for (
    let proto: object | null = target;
    proto !== null;
    proto = Object.getPrototypeOf(proto) as object | null
  ) {
    descriptor = Object.getOwnPropertyDescriptor(proto, key);
    if (descriptor !== undefined) break;
  }
  if (descriptor?.get === undefined || descriptor.set === undefined) {
    throw new Error(`watchSync: ${String(key)} is not an accessor`);
  }
  const { get, set } = descriptor;
  Object.defineProperty(target, key, {
    configurable: true,
    enumerable: descriptor.enumerable ?? false,
    get() {
      return get.call(this) as T[K];
    },
    set(value: T[K]) {
      set.call(this, value);
      callback(value);
    },
  });
}

/** `String(value)` as a template helper (`{{isLoading.toString()}}` / `{{error?.toString()}}`). */
export function str(value: unknown): string {
  return value === undefined || value === null ? '' : String(value);
}

/** `JSON.stringify` as a template helper (`undefined` renders as empty, like Vue). */
export function stringify(value: unknown): string | undefined {
  return JSON.stringify(value);
}

// type-level assertions (vitest's `expectTypeOf`; `expect-type` is not installed)

/** `true` when `X` and `Y` are identical types. */
export type Equal<X, Y> =
  (<T>() => T extends X ? 1 : 2) extends <T>() => T extends Y ? 1 : 2
    ? true
    : false;

/** Compile-time assertion: `assertType<Equal<A, B>>()`. No runtime effect. */
export function assertType<T extends true>(
  ..._: T extends true ? [] : [never]
): void {}
