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
