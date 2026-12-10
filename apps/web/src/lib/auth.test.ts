// @vitest-environment happy-dom

import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { signOutMock } = vi.hoisted(() => ({
  signOutMock: vi.fn(),
}));

vi.mock("better-auth/react", () => ({
  createAuthClient: () => ({
    signOut: signOutMock,
  }),
}));

import { signOutAndClearCache } from "./auth";

beforeEach(() => window.localStorage.clear());

describe("signOutAndClearCache", () => {
  it("clears cached queries after sign-out resolves or rejects", async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(["projects"], [{ id: "p-1" }]);

    signOutMock.mockResolvedValueOnce(undefined);
    await signOutAndClearCache(queryClient);
    expect(signOutMock).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryData(["projects"])).toBeUndefined();

    queryClient.setQueryData(["projects"], [{ id: "p-2" }]);
    signOutMock.mockRejectedValueOnce(new Error("network failure"));
    await expect(signOutAndClearCache(queryClient)).rejects.toThrow("network failure");
    expect(queryClient.getQueryData(["projects"])).toBeUndefined();
  });

  it("drops this browser's persisted UI preferences and nothing else", async () => {
    const queryClient = new QueryClient();
    window.localStorage.setItem("lens:ui:filter-panel-collapsed:traces", "true");
    window.localStorage.setItem("lens:ui:refresh-interval:traces", '"30s"');
    window.localStorage.setItem("unrelated-key", "keep");

    signOutMock.mockResolvedValueOnce(undefined);
    await signOutAndClearCache(queryClient);

    expect(window.localStorage.getItem("lens:ui:filter-panel-collapsed:traces")).toBeNull();
    expect(window.localStorage.getItem("lens:ui:refresh-interval:traces")).toBeNull();
    expect(window.localStorage.getItem("unrelated-key")).toBe("keep");
  });
});
