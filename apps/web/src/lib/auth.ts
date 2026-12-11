import type { QueryClient } from "@tanstack/react-query";
import { organizationClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import { clearStoredValues } from "@lens/ui/hooks/use-stored-state";

export const authClient = createAuthClient({
  plugins: [organizationClient()],
});

export async function signOutAndClearCache(
  queryClient: QueryClient,
  signOut: () => Promise<unknown> = () => authClient.signOut(),
): Promise<void> {
  try {
    await signOut();
  } finally {
    queryClient.clear();
    clearStoredValues();
  }
}
