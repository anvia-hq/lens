import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithRouter } from "../../../testing/render-with-router";
import type { ConnectState } from "../hooks/use-connect";
import type { ProjectSettingsState } from "../hooks/use-project-settings";
import { ConnectContent } from "./connect-content";
import { ProjectSettings } from "./project-settings";

const project = {
  id: "project-alpha",
  teamId: "anvia-lens",
  name: "Alpha",
  slug: "alpha",
  state: "active" as const,
  settings: { retentionDays: 30 as const },
  createdAt: "2026-08-06T00:00:00.000Z",
  updatedAt: "2026-08-06T00:00:00.000Z",
  role: "owner",
};

afterEach(cleanup);

describe("simple project pages", () => {
  it("keeps Connect focused on credentials and instrumentation", async () => {
    await renderWithRouter(
      <ConnectContent
        state={
          {
            copied: null,
            copy: vi.fn(),
            project,
            snippets: {
              environment: "ANVIA_LENS_BASE_URL=http://localhost",
              anvia: "new LensClient()",
              langfuse: "new LangfuseSpanProcessor()",
            },
          } as unknown as ConnectState
        }
      />,
      { initialEntry: "/project-alpha/connect" },
    );

    expect(screen.getByText("1. Add your credentials")).toBeTruthy();
    expect(screen.getByText("2. Add instrumentation")).toBeTruthy();
    expect(screen.queryByText("Connection checklist")).toBeNull();
    expect(screen.getByRole("heading", { name: "Connect" }).closest("header")?.className).toContain(
      "max-w-4xl",
    );
  });

  it("keeps Settings focused on keys and retention", async () => {
    await renderWithRouter(
      <ProjectSettings
        state={
          {
            createKey: { error: null, isPending: false, mutate: vi.fn() },
            deleteProject: { error: null, isPending: false, mutate: vi.fn() },
            keyName: "Development",
            keys: { data: { items: [] }, isPending: false },
            newKey: null,
            project,
            retention: "30",
            revokeKey: { isPending: false, mutate: vi.fn() },
            saveSettings: { error: null, isPending: false, isSuccess: false, mutate: vi.fn() },
            setKeyName: vi.fn(),
            setNewKey: vi.fn(),
            setRetention: vi.fn(),
          } as unknown as ProjectSettingsState
        }
      />,
      { initialEntry: "/project-alpha/settings" },
    );

    expect(screen.getByText("Ingestion keys")).toBeTruthy();
    expect(screen.queryByText("MCP access")).toBeNull();
    expect(screen.getByText("Data retention")).toBeTruthy();
    expect(screen.queryByText(/redaction/i)).toBeNull();
    expect(screen.queryByText("Project controls")).toBeNull();
    expect(
      screen.getByRole("heading", { name: "Project settings" }).closest("header")?.className,
    ).toContain("max-w-4xl");
    expect(screen.getByRole("button", { name: "Save retention" }).className).toContain("w-fit");
  });
});
