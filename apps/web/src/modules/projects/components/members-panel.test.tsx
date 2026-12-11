import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MemberDirectory } from "../types";
import { MembersPanel } from "./members-panel";

afterEach(cleanup);

const directory: MemberDirectory = {
  organizationId: "org-1",
  role: "owner",
  canManage: true,
  members: [
    {
      id: "m-owner",
      userId: "u-1",
      name: "Alex Morgan",
      email: "alex@example.com",
      image: null,
      role: "owner",
      createdAt: "2026-01-12T00:00:00.000Z",
      isCurrentUser: true,
    },
    {
      id: "m-member",
      userId: "u-2",
      name: "Maya Chen",
      email: "maya@example.com",
      image: null,
      role: "member",
      createdAt: "2026-02-03T00:00:00.000Z",
      isCurrentUser: false,
    },
  ],
  invitations: [],
};

describe("MembersPanel", () => {
  it("filters by search and role while labeling each member role selector", () => {
    render(
      <MembersPanel
        directory={directory}
        isLoading={false}
        isUpdatingRole={false}
        isCancelingInvitation={false}
        onUpdateRole={vi.fn()}
        onRemoveMember={vi.fn()}
        onCopyInvitation={vi.fn()}
        onCancelInvitation={vi.fn()}
      />,
    );

    expect(screen.getByLabelText("Role for Maya Chen")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Remove Alex Morgan" })).toBeNull();
    expect(screen.getByRole("button", { name: "Remove Maya Chen" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Owners & admins" }));
    expect(screen.getByText("Alex Morgan")).toBeTruthy();
    expect(screen.queryByText("Maya Chen")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "All" }));
    fireEvent.change(screen.getByLabelText("Filter members"), { target: { value: "maya" } });
    expect(screen.getByText("Maya Chen")).toBeTruthy();
    expect(screen.queryByText("Alex Morgan")).toBeNull();
  });

  it("shows an error state when directory loading fails", () => {
    render(
      <MembersPanel
        directory={undefined}
        isLoading={false}
        isError
        isUpdatingRole={false}
        isCancelingInvitation={false}
        onUpdateRole={vi.fn()}
        onRemoveMember={vi.fn()}
        onCopyInvitation={vi.fn()}
        onCancelInvitation={vi.fn()}
      />,
    );

    expect(screen.getByText("Could not load members")).toBeTruthy();
  });
});
