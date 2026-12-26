import type { SpanDetail } from "@lens/contracts";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../../lib/api";

export function useSpanDetail(
  projectId: string,
  traceId: string | undefined,
  spanId: string | undefined,
  options: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: ["trace-span", projectId, traceId, spanId],
    queryFn: ({ signal }) =>
      api<SpanDetail>(`/api/v1/projects/${projectId}/traces/${traceId}/spans/${spanId}`, {
        signal,
      }),
    enabled: traceId !== undefined && spanId !== undefined && (options.enabled ?? true),
    staleTime: 5 * 60 * 1_000,
  });
}
