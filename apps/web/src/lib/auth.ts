import { clearStoredValues } from "@lens/ui/hooks/use-stored-state";
import type { QueryClient } from "@tanstack/react-query";
import { organizationClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

const FILTER_STORAGE_PREFIX = "lens:filters:v1";
const LEGACY_STORAGE_KEYS = ["lens-ui-theme", "lens-trace-detail-layout-v1"] as const;

export const authClient = createAuthClient({
  plugins: [organizationClient()],
});

function clearSavedFiltersAndLegacyKeys(): void {
  try {
    const keys: string[] = [];
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);

      if (key !== null && key.startsWith(FILTER_STORAGE_PREFIX)) keys.push(key);
    }
    for (const key of keys) window.localStorage.removeItem(key);
    for (const key of LEGACY_STORAGE_KEYS) window.localStorage.removeItem(key);
  } catch {}
}

export async function signOutAndClearCache(
  queryClient: QueryClient,
  signOut: () => Promise<unknown> = () => authClient.signOut(),
): Promise<void> {
  try {
    await signOut();
  } finally {
    queryClient.clear();
    clearStoredValues();
    clearSavedFiltersAndLegacyKeys();
  }
}
