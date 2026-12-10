import type { QueryClient } from "@tanstack/react-query";
import { organizationClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import { clearStoredValues } from "@lens/ui/hooks/use-stored-state";

export const authClient = createAuthClient({
  plugins: [organizationClient()],
});

/**
 * Signs out and drops every cached query plus this browser's UI preferences, so the next person on
 * this machine never inherits the previous user's persisted filters, columns, or view modes.
 */
export async function signOutAndClearCache(queryClient: QueryClient): Promise<void> {
  try {
    await authClient.signOut();
  } finally {
    queryClient.clear();
    clearStoredValues();
  }
}
