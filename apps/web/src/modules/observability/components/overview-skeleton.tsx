import { Skeleton } from "@lens/ui/components/skeleton";

export function OverviewSkeleton() {
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {["tokens", "cost", "efficiency", "models", "traces", "errors", "latency", "sessions"].map(
          (key) => (
            <Skeleton className="h-28 rounded-xl" key={key} />
          ),
        )}
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        {["token-chart", "throughput-chart", "latency-chart", "model-chart"].map((key) => (
          <Skeleton className="h-96 rounded-xl" key={key} />
        ))}
      </div>
    </div>
  );
}
