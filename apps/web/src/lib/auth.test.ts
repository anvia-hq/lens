import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signOutAndClearCache } from "./auth";

beforeEach(() => window.localStorage.clear());

describe("signOutAndClearCache", () => {
  it("clears cached queries after sign-out resolves or rejects", async () => {
    const signOut = vi.fn<() => Promise<unknown>>();
    const queryClient = new QueryClient();
    queryClient.setQueryData(["projects"], [{ id: "p-1" }]);

    signOut.mockResolvedValueOnce(undefined);
    await signOutAndClearCache(queryClient, signOut);
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryData(["projects"])).toBeUndefined();

    queryClient.setQueryData(["projects"], [{ id: "p-2" }]);
    signOut.mockRejectedValueOnce(new Error("network failure"));
    await expect(signOutAndClearCache(queryClient, signOut)).rejects.toThrow("network failure");
    expect(queryClient.getQueryData(["projects"])).toBeUndefined();
  });

  it("drops this browser's persisted UI preferences, saved filters, and legacy keys and nothing else", async () => {
    const signOut = vi.fn<() => Promise<unknown>>().mockResolvedValueOnce(undefined);
    const queryClient = new QueryClient();
    window.localStorage.setItem("lens:ui:filter-panel-collapsed:traces", "true");
    window.localStorage.setItem("lens:ui:refresh-interval:traces", '"30s"');
    window.localStorage.setItem("lens:filters:v1:proj-1:traces", '{"range":"7d"}');
    window.localStorage.setItem("lens:filters:v1:table:proj-1:traces", '{"pageSize":50}');
    window.localStorage.setItem("lens-ui-theme", "dark");
    window.localStorage.setItem("lens-trace-detail-layout-v1", '{"split":40}');
    window.localStorage.setItem("unrelated-key", "keep");

    await signOutAndClearCache(queryClient, signOut);

    expect(window.localStorage.getItem("lens:ui:filter-panel-collapsed:traces")).toBeNull();
    expect(window.localStorage.getItem("lens:ui:refresh-interval:traces")).toBeNull();
    expect(window.localStorage.getItem("lens:filters:v1:proj-1:traces")).toBeNull();
    expect(window.localStorage.getItem("lens:filters:v1:table:proj-1:traces")).toBeNull();
    expect(window.localStorage.getItem("lens-ui-theme")).toBeNull();
    expect(window.localStorage.getItem("lens-trace-detail-layout-v1")).toBeNull();
    expect(window.localStorage.getItem("unrelated-key")).toBe("keep");
  });
});
