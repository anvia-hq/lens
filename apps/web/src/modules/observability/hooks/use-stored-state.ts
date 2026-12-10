/**
 * Observability re-export of the shared persistence hook.
 *
 * The hook lives in `@lens/ui/hooks/use-stored-state` so any workspace can persist a UI
 * preference with the same key namespace and the same first-render read.
 */
export {
  clearStoredValues,
  isBoolean,
  isNumber,
  isOneOf,
  isString,
  isStringArray,
  readStoredValue,
  storageKey,
  useStoredState,
  writeStoredValue,
  type Validator,
} from "@lens/ui/hooks/use-stored-state";

import { isOneOf, useStoredState } from "@lens/ui/hooks/use-stored-state";
import { type RefreshInterval, refreshIntervals } from "../types";

const isRefreshInterval = isOneOf(refreshIntervals);

/**
 * Auto-refresh cadence for one list page.
 *
 * Persisted because it is a per-person cost decision: on a busy project it turns a 5s poll into a
 * 30s one (or off), and re-picking it after every navigation made that choice pointless.
 */
export function useRefreshInterval(
  page: string,
  fallback: RefreshInterval,
): [RefreshInterval, (next: RefreshInterval) => void] {
  const [value, setValue] = useStoredState<RefreshInterval>(
    `refresh-interval:${page}`,
    fallback,
    isRefreshInterval,
  );
  return [value, setValue];
}
