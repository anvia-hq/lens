import { Avatar, AvatarFallback } from "@lens/ui/components/avatar";
import { Badge } from "@lens/ui/components/badge";
import { Button, ButtonPrimitive } from "@lens/ui/components/button";
import { Input } from "@lens/ui/components/input";
import { SelectField } from "@lens/ui/components/select";
import { Skeleton } from "@lens/ui/components/skeleton";
import { WithTooltip } from "@lens/ui/components/with-tooltip";
import { cn } from "@lens/ui/lib/utils";
import { Copy, Search, Trash, UserPlus as MailPlus, Users } from "@mynaui/icons-react";
import { useMemo, useState } from "react";
import type { MemberDirectory } from "../types";

type RoleFilter = "all" | "admin" | "member";

const ROLE_FILTERS: Array<{ id: RoleFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "admin", label: "Owners & admins" },
  { id: "member", label: "Members" },
];

function formatJoinedDate(iso: string): string {
  const date = new Date(iso);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function getInitials(name: string, email: string): string {
  const trimmed = name.trim();
  const parts = trimmed.split(/\s+/u).filter(Boolean);

  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}`.toUpperCase();
  }

  if (trimmed.length > 0) {
    return trimmed.slice(0, 2).toUpperCase();
  }

  return email.trim().slice(0, 2).toUpperCase() || "?";
}

export function MembersPanel(props: {
  directory: MemberDirectory | undefined;
  isLoading: boolean;
  isError?: boolean;
  isUpdatingRole: boolean;
  isCancelingInvitation: boolean;
  onUpdateRole: (input: { memberId: string; role: "admin" | "member" }) => void;
  onRemoveMember: (memberId: string) => void;
  onCopyInvitation: (invitationId: string) => void;
  onCancelInvitation: (invitationId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");

  const members = props.directory?.members ?? [];
  const canManage = props.directory?.canManage ?? false;
  const pendingInvitations = useMemo(
    () => (props.directory?.invitations ?? []).filter((item) => item.status === "pending"),
    [props.directory?.invitations],
  );

  const filteredMembers = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return members.filter((member) => {
      if (roleFilter === "admin" && member.role !== "owner" && member.role !== "admin") {
        return false;
      }

      if (roleFilter === "member" && member.role !== "member") {
        return false;
      }

      if (normalized === "") return true;

      return (
        member.name.toLowerCase().includes(normalized) ||
        member.email.toLowerCase().includes(normalized)
      );
    });
  }, [members, query, roleFilter]);

  function renderMembersBody() {
    if (props.isLoading) {
      return (
        <div className="divide-y divide-border/50">
          {["row-1", "row-2", "row-3"].map((key) => (
            <div key={key} className="flex items-center justify-between gap-4 px-5 py-3.5">
              <div className="flex items-center gap-3">
                <Skeleton className="size-9 rounded-full" />
                <div className="grid gap-1.5">
                  <Skeleton className="h-3.5 w-32" />
                  <Skeleton className="h-3 w-44" />
                </div>
              </div>
              <Skeleton className="h-7 w-24 rounded-md" />
            </div>
          ))}
        </div>
      );
    }

    if (props.isError && !props.directory) {
      return (
        <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
          <span className="flex size-10 items-center justify-center rounded-full border border-border bg-muted/50 text-muted-foreground">
            <Users className="size-4" />
          </span>
          <p className="text-sm font-medium text-foreground">Could not load members</p>
          <p className="text-xs text-muted-foreground">
            Refresh the page or check API connectivity to view workspace members.
          </p>
        </div>
      );
    }

    if (filteredMembers.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
          <span className="flex size-10 items-center justify-center rounded-full border border-border bg-muted/50 text-muted-foreground">
            <Users className="size-4" />
          </span>
          <p className="text-sm font-medium text-foreground">No matching members</p>
          <p className="text-xs text-muted-foreground">Try adjusting your search or role filter.</p>
        </div>
      );
    }

    return (
      <ul className="divide-y divide-border/50">
        {filteredMembers.map((item) => (
          <li
            key={item.id}
            className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-row-hover"
          >
            <div className="flex min-w-0 flex-1 items-center gap-3.5">
              <Avatar className="size-9 shrink-0">
                <AvatarFallback className="bg-muted text-xs font-medium text-foreground">
                  {getInitials(item.name, item.email)}
                </AvatarFallback>
              </Avatar>
              <div className="grid min-w-0 gap-0.5">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-medium text-foreground">{item.name}</span>
                  {item.isCurrentUser ? (
                    <Badge size="xs" variant="info-light" radius="full" className="px-1.5">
                      You
                    </Badge>
                  ) : null}
                </div>
                <span className="truncate text-xs text-muted-foreground">{item.email}</span>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-4">
              <span className="hidden w-36 text-right font-logo text-xs tabular-nums text-muted-foreground sm:inline">
                Joined {formatJoinedDate(item.createdAt)}
              </span>

              <div className="flex w-28 justify-end">
                {canManage && item.role !== "owner" ? (
                  <SelectField
                    aria-label={`Role for ${item.name || item.email}`}
                    size="sm"
                    className="w-28"
                    value={item.role}
                    disabled={props.isUpdatingRole}
                    onValueChange={(value) =>
                      props.onUpdateRole({
                        memberId: item.id,
                        role: value as "admin" | "member",
                      })
                    }
                    options={[
                      { value: "member", label: "Member" },
                      { value: "admin", label: "Admin" },
                    ]}
                  />
                ) : (
                  <Badge
                    variant={item.role === "owner" ? "invert-light" : "secondary"}
                    size="lg"
                    className="capitalize"
                  >
                    {item.role}
                  </Badge>
                )}
              </div>

              {canManage ? (
                <div className="flex w-7 justify-end">
                  {item.role !== "owner" && !item.isCurrentUser ? (
                    <WithTooltip label="Remove member" description="Revokes workspace access.">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove ${item.name}`}
                        className="text-muted-foreground hover:text-destructive"
                        onClick={() => props.onRemoveMember(item.id)}
                      >
                        <Trash className="size-3.5" />
                      </Button>
                    </WithTooltip>
                  ) : null}
                </div>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="grid gap-6">
      <section className="overflow-hidden rounded-xl border border-border/80 bg-card dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 px-5 py-3.5">
          <div className="relative min-w-56 flex-1 sm:max-w-xs">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              aria-label="Filter members"
              placeholder="Search by name or email..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="h-8 bg-background/70 pl-8 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center rounded-lg border border-border/80 bg-background/60 p-0.5">
              {ROLE_FILTERS.map((option) => {
                const active = roleFilter === option.id;
                return (
                  <ButtonPrimitive
                    key={option.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setRoleFilter(option.id)}
                    className={cn(
                      "cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
                      active
                        ? "bg-secondary text-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {option.label}
                  </ButtonPrimitive>
                );
              })}
            </div>

            <span className="font-logo text-xs tabular-nums text-muted-foreground">
              {filteredMembers.length} {filteredMembers.length === 1 ? "member" : "members"}
            </span>
          </div>
        </div>

        {renderMembersBody()}
      </section>

      {canManage && pendingInvitations.length > 0 ? (
        <section className="overflow-hidden rounded-xl border border-border/80 bg-card dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
          <header className="flex items-center justify-between gap-3 border-b border-border/60 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-medium text-foreground">Pending invitations</h2>
              <Badge
                size="xs"
                variant="warning-light"
                radius="full"
                className="px-1.5 tabular-nums"
              >
                {pendingInvitations.length}
              </Badge>
            </div>
            <span className="text-xs text-muted-foreground">
              Share each private link with the invitee to join
            </span>
          </header>

          <ul className="divide-y divide-border/50">
            {pendingInvitations.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-row-hover"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3.5">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-dashed border-border-strong bg-muted/40 text-muted-foreground">
                    <MailPlus className="size-4" />
                  </span>
                  <div className="grid min-w-0 gap-0.5">
                    <span className="truncate text-sm font-medium text-foreground">
                      {item.email}
                    </span>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="capitalize">{item.role ?? "member"}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-logo text-[11px] tabular-nums">
                        Expires {formatJoinedDate(item.expiresAt)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => props.onCopyInvitation(item.id)}
                  >
                    <Copy className="size-3.5" /> Copy link
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground hover:text-destructive"
                    disabled={props.isCancelingInvitation}
                    onClick={() => props.onCancelInvitation(item.id)}
                  >
                    Revoke
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
