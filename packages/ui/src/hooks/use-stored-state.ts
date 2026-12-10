import { useCallback, useEffect, useRef, useState } from "react";

/** Shared namespace and prefix for every persisted UI preference. */
const STORAGE_PREFIX = "lens:ui:";
const STORAGE_EVENT = "storage";

export type Validator<T> = (value: unknown) => value is T;

export function isBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}

export function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

export function isString(value: unknown): value is string {
  return typeof value === "string";
}

export function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** Validator for a closed set of string literals, used by mode and interval preferences. */
export function isOneOf<T extends string>(values: readonly T[]): Validator<T> {
  return (value: unknown): value is T =>
    typeof value === "string" && (values as readonly string[]).includes(value);
}

export function storageKey(key: string): string {
  return `${STORAGE_PREFIX}${key}`;
}

/**
 * Read a persisted preference. Invalid or unavailable storage returns `fallback`, so a corrupt
 * entry can never break first paint.
 */
export function readStoredValue<T>(key: string, fallback: T, isValid: Validator<T>): T {
  try {
    const raw = window.localStorage.getItem(storageKey(key));
    if (raw === null) return fallback;
    const value: unknown = JSON.parse(raw);
    return isValid(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

export function writeStoredValue<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(storageKey(key), JSON.stringify(value));
  } catch {
    // Storage can be unavailable (private mode, quota); the preference then lasts this session only.
  }
}

/**
 * Remove every entry this hook wrote, used when signing out.
 */
export function clearStoredValues(): void {
  try {
    const keys: string[] = [];
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (key !== null && key.startsWith(STORAGE_PREFIX)) keys.push(key);
    }
    for (const key of keys) window.localStorage.removeItem(key);
  } catch {
    // Ignore unavailable storage.
  }
}

/**
 * `useState` that persists a UI preference (`panel collapsed`, `columns`, `view mode`) in
 * localStorage.
 *
 * - The stored value is read synchronously on first render, so the layout never paints the default
 *   and then jumps.
 * - The updater accepts a value or a functional update, matching `useState`.
 * - Other tabs are followed through the `storage` event, so two open tabs cannot silently diverge.
 * - `reset()` restores the fallback and clears the entry.
 */
export function useStoredState<T>(
  key: string,
  fallback: T,
  isValid: Validator<T>,
): [T, (next: T | ((current: T) => T)) => void, () => void] {
  const [value, setValue] = useState<T>(() => readStoredValue(key, fallback, isValid));
  // The fallback is usually an inline literal, so keep its identity stable across renders.
  const fallbackRef = useRef(fallback);
  fallbackRef.current = fallback;
  const update = useCallback(
    (next: T | ((current: T) => T)) => {
      setValue((current) => {
        const resolved = typeof next === "function" ? (next as (current: T) => T)(current) : next;
        writeStoredValue(key, resolved);
        return resolved;
      });
    },
    [key],
  );
  const reset = useCallback(() => {
    setValue(fallbackRef.current);
    try {
      window.localStorage.removeItem(storageKey(key));
    } catch {
      // Ignore unavailable storage.
    }
  }, [key]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== storageKey(key)) return;
      if (event.newValue === null) {
        setValue(fallbackRef.current);
        return;
      }
      try {
        const parsed: unknown = JSON.parse(event.newValue);
        setValue(isValid(parsed) ? parsed : fallbackRef.current);
      } catch {
        setValue(fallbackRef.current);
      }
    };
    window.addEventListener(STORAGE_EVENT, onStorage);
    return () => window.removeEventListener(STORAGE_EVENT, onStorage);
  }, [isValid, key]);

  return [value, update, reset];
}
