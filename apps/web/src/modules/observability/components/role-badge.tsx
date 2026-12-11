import { Badge } from "@lens/ui/components/badge";
import { labelText } from "../utils/trace-detail";

function roleBadgeVariant(role: string) {
  if (role === "tool") return "destructive";

  if (role === "assistant") return "secondary";

  return "outline";
}

export function RoleBadge({ role }: { role: string }) {
  return <Badge variant={roleBadgeVariant(role)}>{labelText(role)}</Badge>;
}
