import type { SystemHealth } from "@lens/contracts";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../../lib/api";
import { useRefreshInterval } from "../../observability/hooks/use-stored-state";
import { refreshMilliseconds } from "../../observability/utils";
import { useProject } from "../../projects/hooks/use-project";
import { hasManageAccess } from "../../../utils/access";

export function useSystemHealth() {
  const { project } = useProject();
  const canManage = hasManageAccess(project.role);
  const [refreshInterval, setRefreshInterval] = useRefreshInterval("system-health", "10s");
  const health = useQuery({
    queryKey: ["system-health"],
    queryFn: () => api<SystemHealth>("/api/v1/system/health"),
    enabled: canManage,
    refetchInterval: refreshMilliseconds(refreshInterval),
    refetchIntervalInBackground: false,
  });
  return {
    canManage,
    health,
    refreshInterval,
    setRefreshInterval,
    value: health.data,
  };
}

export type SystemHealthState = ReturnType<typeof useSystemHealth>;
