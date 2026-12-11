import type { SystemCapacity, SystemHealth, SystemHealthStatus } from "@lens/contracts";
import { Badge } from "@lens/ui/components/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@lens/ui/components/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@lens/ui/components/table";
import { WithTooltip } from "@lens/ui/components/with-tooltip";
import { cn } from "@lens/ui/lib/utils";
import {
  Activity,
  Danger as AlertCircle,
  HardDrive,
  Clock12 as Hourglass,
  LayersThree as Layers3,
  GridOne as Memory,
  Microchip as Cpu,
} from "@mynaui/icons-react";
import type { ReactNode } from "react";
import { ErrorAlert } from "../../../components/error-alert";
import { Page } from "../../../components/page";
import { SemanticStatusBadge } from "../../../components/semantic-status-badge";
import { LiveBadge } from "../../observability/components/live-badge";
import type { SystemHealthState } from "../hooks/use-system-health";

export function SystemHealthView({ state }: { state: SystemHealthState }) {
  if (!state.canManage) {
    return (
      <Page
        className="mx-auto max-w-7xl"
        title="System Health"
        description="Machine and service capacity for this Lens installation"
      >
        <Card>
          <CardContent className="flex items-center gap-3 p-6 text-base text-muted-foreground">
            <AlertCircle className="size-5" /> Owner or admin access is required.
          </CardContent>
        </Card>
      </Page>
    );
  }

  const value = state.value;
  return (
    <Page
      className="mx-auto max-w-7xl"
      title="System Health"
      description="Current machine capacity, storage, services, workers, and queues"
      action={
        <div className="flex items-center gap-3">
          {value ? <StatusBadge status={value.overall} /> : null}
          <LiveBadge interval={state.refreshInterval} onIntervalChange={state.setRefreshInterval} />
        </div>
      }
    >
      {state.health.isError ? <ErrorAlert error={state.health.error} /> : null}
      <SystemHealthBody value={value} isLoading={state.health.isLoading} />
    </Page>
  );
}

function SystemHealthBody({
  value,
  isLoading,
}: {
  value: SystemHealth | undefined;
  isLoading: boolean;
}) {
  if (!value && isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center gap-3 p-6 text-base text-muted-foreground">
          <Activity className="size-5 animate-pulse" /> Checking system health…
        </CardContent>
      </Card>
    );
  }

  if (!value) return null;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>{overallMessage(value)}</span>
        <span>Updated {new Date(value.sampledAt).toLocaleTimeString()}</span>
      </div>
      <MachineSection machine={value.machine} />
      <IngestionSection ingestion={value.ingestion} />
      <ServicesSection value={value} />
      <QueuesSection value={value} />
    </>
  );
}

function MachineSection({ machine }: { machine: SystemHealth["machine"] }) {
  const snapshot = machine.snapshot;
  const disks = snapshot ? (snapshot.disks ?? [snapshot.disk]) : [];
  return (
    <section className="grid gap-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-medium">Machine resources</h2>
          <p className="text-base text-muted-foreground">
            Live values from the Linux host collector
          </p>
        </div>
        <StatusBadge status={machine.status} />
      </div>
      {snapshot ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          {[
            <ResourceCard
              key="cpu"
              icon={<Cpu />}
              label="CPU"
              percent={snapshot.cpu.usagePercent}
              value={
                snapshot.cpu.usagePercent === null
                  ? "Sampling…"
                  : `${formatPercent(snapshot.cpu.usagePercent)}`
              }
              detail={
                <>
                  {snapshot.cpu.logicalCores} cores ·{" "}
                  <WithTooltip label="1-minute Linux CPU load average">
                    <span className="cursor-help underline decoration-dotted underline-offset-4">
                      load {snapshot.cpu.load1.toFixed(2)}
                    </span>
                  </WithTooltip>
                </>
              }
              status={cpuStatus(snapshot.cpu.usagePercent)}
              statusDescription="Warning at 85% CPU usage, critical at 95%."
            />,
            <CapacityCard
              key="ram"
              icon={<Memory />}
              label="RAM"
              capacity={snapshot.memory}
              kind="memory"
            />,
            <CapacityCard
              key="swap"
              icon={<Layers3 />}
              label="Swap"
              capacity={snapshot.swap}
              kind="informational"
            />,
            ...disks.map((disk) => (
              <CapacityCard
                key={`${disk.name ?? "Disk"}:${disk.path}`}
                icon={<HardDrive />}
                label={disk.name ?? (disk.path === "/" ? "Root disk" : "Disk")}
                capacity={disk}
                detailSuffix={disk.path}
                kind="disk"
              />
            )),
            <ResourceCard
              key="uptime"
              icon={<Hourglass />}
              label="Uptime"
              percent={null}
              value={formatUptime(snapshot.uptimeSeconds)}
              detail={`Sampled ${new Date(snapshot.sampledAt).toLocaleTimeString()}`}
              status="healthy"
            />,
          ].map((card, index, cards) => (
            <div
              key={card.key}
              className={cn("h-full", machineResourceCardClass(index, cards.length))}
            >
              {card}
            </div>
          ))}
        </div>
      ) : (
        <Card>
          <CardContent className="flex items-center gap-3 p-6 text-base text-muted-foreground">
            <AlertCircle className="size-5" />
            {machine.message ?? "Machine metrics are unavailable"}
          </CardContent>
        </Card>
      )}
    </section>
  );
}

function ServicesSection({ value }: { value: SystemHealth }) {
  const services = [
    { name: "API", detail: "This request", ...value.services.api },
    {
      name: "PostgreSQL",
      detail:
        value.services.postgres.databaseBytes === null
          ? "Database size unavailable"
          : `${formatBytes(value.services.postgres.databaseBytes)} database`,
      ...value.services.postgres,
    },
    {
      name: "ClickHouse",
      detail:
        value.services.clickhouse.databaseBytes === null
          ? "Database size unavailable"
          : `${formatBytes(value.services.clickhouse.databaseBytes)} Lens data`,
      ...value.services.clickhouse,
    },
    {
      name: "Redis",
      detail: formatRedisMemoryDetail(
        value.services.redis.usedMemoryBytes,
        value.services.redis.maxMemoryBytes,
      ),
      ...value.services.redis,
    },
    {
      name: "Worker",
      detail: `${value.services.worker.activeInstances} active instance${value.services.worker.activeInstances === 1 ? "" : "s"}`,
      latencyMs: null,
      ...value.services.worker,
    },
  ];
  return (
    <section className="grid gap-4">
      <div>
        <h2 className="font-medium">Lens services</h2>
        <p className="text-base text-muted-foreground">Dependencies and background processing</p>
      </div>
      <Card className="py-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Service</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Capacity</TableHead>
              <TableHead className="text-right">Latency</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {services.map((service) => (
              <TableRow key={service.name}>
                <TableCell className="font-medium">{service.name}</TableCell>
                <TableCell>
                  <StatusBadge status={service.status} />
                </TableCell>
                <TableCell>
                  <span className={cn(service.name === "ClickHouse" && "whitespace-nowrap")}>
                    {service.message ?? service.detail}
                    {service.name === "ClickHouse" && value.services.clickhouse.disks.length > 0 ? (
                      <span className="text-xs text-muted-foreground">
                        {" · "}
                        {value.services.clickhouse.disks
                          .map(
                            (disk) =>
                              `${disk.name}: ${formatBytes(disk.availableBytes)} free (${formatPercent(disk.usagePercent)} used)`,
                          )
                          .join(" · ")}
                      </span>
                    ) : null}
                  </span>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {service.latencyMs === null ? "—" : `${service.latencyMs.toFixed(1)} ms`}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </section>
  );
}

function IngestionSection({ ingestion }: { ingestion: SystemHealth["ingestion"] }) {
  const queue = ingestion.queue;
  return (
    <section className="grid gap-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-medium">Ingestion pipeline</h2>
          <p className="text-base text-muted-foreground">
            Telemetry acceptance, queue depth, and rejected requests
          </p>
        </div>
        <StatusBadge status={ingestion.status} />
      </div>
      {ingestion.message ? (
        <Card>
          <CardContent className="flex items-center gap-2 p-4 text-base text-muted-foreground">
            {ingestion.status === "healthy" ? null : <AlertCircle className="size-4 shrink-0" />}
            {ingestion.message}
          </CardContent>
        </Card>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <ResourceCard
          icon={<Activity />}
          label="Spans (last hour)"
          percent={null}
          value={
            ingestion.spansLastHour === null
              ? "Unavailable"
              : ingestion.spansLastHour.toLocaleString()
          }
          detail={`${(ingestion.spansLast24h ?? 0).toLocaleString()} in the last 24h`}
          status={ingestion.spansLastHour === 0 ? "warning" : "healthy"}
          statusDescription="Warning when zero spans have been ingested in the last hour."
        />
        <ResourceCard
          icon={<Layers3 />}
          label="Active projects (24h)"
          percent={null}
          value={
            ingestion.activeProjects24h === null
              ? "Unavailable"
              : ingestion.activeProjects24h.toLocaleString()
          }
          detail="Projects that sent telemetry"
          status="healthy"
        />
        <ResourceCard
          icon={<Hourglass />}
          label="Last event received"
          percent={null}
          value={formatLastEventValue(ingestion.staleSeconds, ingestion.lastEventAt)}
          detail={
            ingestion.staleSeconds === null
              ? "No telemetry has arrived yet"
              : `${formatAge(ingestion.staleSeconds)} ago`
          }
          status={lastEventStatus(ingestion.staleSeconds, ingestion.status)}
          statusDescription="Warning when no telemetry has arrived for 1 hour or more."
        />
        <ResourceCard
          icon={<Cpu />}
          label="Ingest queue"
          percent={null}
          value={queue ? queue.waiting.toLocaleString() : "Unavailable"}
          detail={
            queue
              ? `Oldest waiting ${queue.oldestWaitingSeconds === null ? "—" : formatAge(queue.oldestWaitingSeconds)} · ${queue.failed} failed`
              : "Queue metrics are unavailable"
          }
          status={ingestQueueStatus(queue)}
          statusDescription="Warning when oldest waiting job exceeds 1 minute, critical at 5 minutes."
        />
      </div>
      <Card className="py-0">
        <CardHeader className="pt-4">
          <CardTitle className="text-base">Rejected requests (last 24h)</CardTitle>
          <CardDescription>Per reason, across all ingestion endpoints</CardDescription>
        </CardHeader>
        <CardContent className="pb-4">
          {ingestion.rejected.length === 0 ? (
            <p className="text-base text-muted-foreground">No rejected ingestion requests.</p>
          ) : (
            <div className="grid gap-2">
              {ingestion.rejected.map((entry) => (
                <div
                  key={entry.reason}
                  className="flex items-center justify-between gap-3 text-base"
                >
                  <span className="font-mono text-xs">{entry.reason}</span>
                  <span className="tabular-nums">{entry.count.toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

function formatAge(seconds: number): string {
  if (seconds >= 86_400) return `${Math.floor(seconds / 86_400)}d`;

  if (seconds >= 3_600) return `${Math.floor(seconds / 3_600)}h`;

  if (seconds >= 60) return `${Math.floor(seconds / 60)}m`;

  return `${seconds}s`;
}

function QueuesSection({ value }: { value: SystemHealth }) {
  return (
    <section className="grid gap-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-medium">Queues</h2>
          <p className="text-base text-muted-foreground">Current BullMQ job counts</p>
        </div>
        <StatusBadge status={value.queueStatus.status} />
      </div>
      {value.queues.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-base text-muted-foreground">
            {value.queueStatus.message ?? "No queue metrics available"}
          </CardContent>
        </Card>
      ) : (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Queue</TableHead>
                <TableHead className="text-right">
                  <WithTooltip
                    label="Waiting"
                    description="Jobs queued and waiting for a worker to pick them up."
                  >
                    <span>Waiting</span>
                  </WithTooltip>
                </TableHead>
                <TableHead className="text-right">
                  <WithTooltip
                    label="Oldest waiting"
                    description="Age of the longest-waiting job currently in the queue."
                  >
                    <span>Oldest waiting</span>
                  </WithTooltip>
                </TableHead>
                <TableHead className="text-right">
                  <WithTooltip
                    label="Active"
                    description="Jobs currently being processed by a worker."
                  >
                    <span>Active</span>
                  </WithTooltip>
                </TableHead>
                <TableHead className="text-right">
                  <WithTooltip
                    label="Delayed"
                    description="Jobs scheduled to run later or waiting for retry backoff."
                  >
                    <span>Delayed</span>
                  </WithTooltip>
                </TableHead>
                <TableHead className="text-right">
                  <WithTooltip
                    label="Failed"
                    description="Jobs that exhausted all retry attempts and failed."
                  >
                    <span>Failed</span>
                  </WithTooltip>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {value.queues.map((queue) => (
                <TableRow key={queue.name}>
                  <TableCell className="font-medium">{queue.name}</TableCell>
                  <TableCell className="text-right tabular-nums">{queue.waiting}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {queue.oldestWaitingSeconds === null
                      ? "—"
                      : formatAge(queue.oldestWaitingSeconds)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{queue.active}</TableCell>
                  <TableCell className="text-right tabular-nums">{queue.delayed}</TableCell>
                  <TableCell className="text-right tabular-nums">{queue.failed}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </section>
  );
}

function machineResourceCardClass(index: number, count: number): string {
  const lastPairOnDesktop = count % 3 === 2 && index >= count - 2;
  const lastAloneOnDesktop = count % 3 === 1 && index === count - 1;
  const lastAloneOnTablet = count % 2 === 1 && index === count - 1;
  let desktopSpanClass = "lg:col-span-2";

  if (lastPairOnDesktop) {
    desktopSpanClass = "lg:col-span-3";
  } else if (lastAloneOnDesktop) {
    desktopSpanClass = "lg:col-span-2 lg:col-start-3";
  }

  return cn(lastAloneOnTablet && "sm:col-span-2", desktopSpanClass);
}

function capacityStatus(
  kind: "disk" | "informational" | "memory",
  usagePercent: number,
): SystemHealthStatus {
  if (kind === "disk") return diskStatus(usagePercent);

  if (kind === "memory") return memoryStatus(usagePercent);

  return "healthy";
}

function capacityStatusDescription(kind: "disk" | "informational" | "memory"): string {
  if (kind === "disk") return "Warning at 80% disk usage, critical at 90%.";

  if (kind === "memory") return "Warning at 80% RAM usage, critical at 90%.";

  return "Informational metric; swap usage does not trigger alerts.";
}

function CapacityCard({
  capacity,
  detailSuffix,
  icon,
  kind,
  label,
}: {
  capacity: SystemCapacity;
  detailSuffix?: string;
  icon: ReactNode;
  kind: "disk" | "informational" | "memory";
  label: string;
}) {
  return (
    <ResourceCard
      icon={icon}
      label={label}
      percent={capacity.usagePercent}
      value={formatPercent(capacity.usagePercent)}
      detail={`${formatBytes(capacity.usedBytes)} / ${formatBytes(capacity.totalBytes)}${detailSuffix ? ` · ${detailSuffix}` : ""}`}
      status={capacityStatus(kind, capacity.usagePercent)}
      statusDescription={capacityStatusDescription(kind)}
    />
  );
}

function ResourceCard({
  detail,
  icon,
  label,
  percent,
  status,
  statusDescription,
  value,
}: {
  detail: ReactNode;
  icon: ReactNode;
  label: string;
  percent: number | null;
  status: SystemHealthStatus;
  statusDescription?: string;
  value: string;
}) {
  return (
    <Card className="h-full">
      <CardHeader className="gap-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground">{icon}</span>
          {status === "healthy" ? null : (
            <StatusBadge status={status} compact description={statusDescription} />
          )}
        </div>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-xl tabular-nums">{value}</CardTitle>
      </CardHeader>
      <CardContent className="mt-auto grid gap-2">
        <div className="h-1.5">
          {percent === null ? null : (
            <div className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className={cn("h-full rounded-full transition-[width]", resourceBarClass(status))}
                style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
              />
            </div>
          )}
        </div>
        <span className="text-xs text-muted-foreground">{detail}</span>
      </CardContent>
    </Card>
  );
}

function StatusBadge({
  compact = false,
  description,
  status,
}: {
  compact?: boolean;
  description?: string;
  status: SystemHealthStatus;
}) {
  if (status === "healthy" && !compact) {
    return <SemanticStatusBadge tone="success">Healthy</SemanticStatusBadge>;
  }

  const badge = (
    <Badge
      variant="outline"
      className={cn(
        "capitalize",
        status === "healthy" && "border-status-success/40 text-status-success",
        status === "warning" && "border-status-warning/40 text-status-warning",
        status === "critical" && "border-status-error/40 text-status-error",
        (status === "unavailable" || status === "not_configured") && "text-muted-foreground",
      )}
    >
      {compact ? <span className="sr-only">{statusLabel(status)}</span> : statusLabel(status)}
      {compact ? (
        <span aria-hidden="true" className={cn("size-1.5 rounded-full", statusDotClass(status))} />
      ) : null}
    </Badge>
  );

  if (compact) {
    return (
      <WithTooltip label={statusLabel(status)} description={description}>
        {badge}
      </WithTooltip>
    );
  }

  return badge;
}

function statusLabel(status: SystemHealthStatus): string {
  if (status === "not_configured") return "Not configured";

  return `${status.charAt(0).toUpperCase()}${status.slice(1)}`;
}

function overallMessage(value: SystemHealth): string {
  if (value.overall === "critical") return "Immediate attention is required.";

  if (value.overall === "warning") return "One or more resources need attention.";

  return "All monitored systems are operating normally.";
}

function formatRedisMemoryDetail(
  usedMemoryBytes: number | null,
  maxMemoryBytes: number | null,
): string {
  if (usedMemoryBytes === null) return "Memory unavailable";

  if (maxMemoryBytes === null) {
    return `${formatBytes(usedMemoryBytes)} used · no configured limit`;
  }

  return `${formatBytes(usedMemoryBytes)} / ${formatBytes(maxMemoryBytes)}`;
}

function formatLastEventValue(staleSeconds: number | null, lastEventAt: string | null): string {
  if (staleSeconds === null) return "Never";

  if (lastEventAt) return new Date(lastEventAt).toLocaleTimeString();

  return "Unknown";
}

function lastEventStatus(
  staleSeconds: number | null,
  fallbackStatus: SystemHealthStatus,
): SystemHealthStatus {
  if (staleSeconds === null) return fallbackStatus;

  return staleSeconds >= 3_600 ? "warning" : "healthy";
}

function ingestQueueStatus(queue: SystemHealth["ingestion"]["queue"]): SystemHealthStatus {
  if (!queue || (queue.oldestWaitingSeconds ?? 0) < 60) return "healthy";

  if (queue.oldestWaitingSeconds !== null && queue.oldestWaitingSeconds >= 300) {
    return "critical";
  }

  return "warning";
}

function resourceBarClass(status: SystemHealthStatus): string {
  if (status === "critical") return "bg-status-error";

  if (status === "warning") return "bg-status-warning";

  return "bg-primary";
}

function statusDotClass(status: SystemHealthStatus): string {
  if (status === "healthy") return "bg-status-success";

  if (status === "warning") return "bg-status-warning";

  if (status === "critical") return "bg-status-error";

  return "bg-muted-foreground";
}

function cpuStatus(percent: number | null): SystemHealthStatus {
  if (percent === null) return "healthy";

  if (percent >= 95) return "critical";

  if (percent >= 85) return "warning";

  return "healthy";
}

function memoryStatus(percent: number): SystemHealthStatus {
  if (percent >= 90) return "critical";

  if (percent >= 80) return "warning";

  return "healthy";
}

function diskStatus(percent: number): SystemHealthStatus {
  if (percent >= 90) return "critical";

  if (percent >= 80) return "warning";

  return "healthy";
}

function formatPercent(value: number): string {
  return `${value.toFixed(value >= 10 ? 0 : 1)}%`;
}

function formatBytes(value: number): string {
  if (value <= 0) return "0 B";

  const units = ["B", "KiB", "MiB", "GiB", "TiB"];
  const index = Math.min(units.length - 1, Math.floor(Math.log(value) / Math.log(1024)));
  const amount = value / 1024 ** index;
  return `${amount.toFixed(amount >= 10 || index === 0 ? 0 : 1)} ${units[index]}`;
}

function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3_600);

  if (days > 0) return `${days}d ${hours}h`;

  const minutes = Math.floor((seconds % 3_600) / 60);
  return `${hours}h ${minutes}m`;
}
