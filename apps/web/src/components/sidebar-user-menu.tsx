import { Avatar, AvatarFallback } from "@lens/ui/components/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@lens/ui/components/dropdown-menu";
import { Dots, Logout as LogOut } from "@mynaui/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import { signOutAndClearCache } from "../lib/auth";
import type { AuthenticatedUser } from "../types";

export function SidebarUserMenu({ user }: { user: AuthenticatedUser }) {
  const queryClient = useQueryClient();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Account menu"
        className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-sidebar-border/75 bg-card/50 px-2.5 py-2 text-left transition-colors outline-hidden hover:bg-sidebar-active/70 focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Avatar className="size-7 shrink-0">
          <AvatarFallback className="text-xs font-medium">
            {user.name.slice(0, 1).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
          {user.name}
        </span>
        <Dots className="size-4 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>

      <DropdownMenuContent side="top" align="start" sideOffset={8} className="min-w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="grid gap-0.5 py-1.5">
            <span className="truncate text-sm font-medium text-foreground">{user.name}</span>
            <span className="truncate text-xs font-normal text-muted-foreground">{user.email}</span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          className="gap-2 py-1.5"
          onClick={() => void signOutAndClearCache(queryClient)}
        >
          <LogOut className="size-4" />
          <span>Sign out</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
