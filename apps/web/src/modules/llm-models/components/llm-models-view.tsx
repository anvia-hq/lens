import type { CostRecalculation, LlmModel } from "@lens/contracts";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@lens/ui/components/alert-dialog";
import { Badge } from "@lens/ui/components/badge";
import { Button } from "@lens/ui/components/button";
import { Calendar } from "@lens/ui/components/calendar";
import { Card, CardContent } from "@lens/ui/components/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@lens/ui/components/dialog";
import { Field, FieldGroup, FieldLabel } from "@lens/ui/components/field";
import { Form } from "@lens/ui/components/form";
import { Input } from "@lens/ui/components/input";
import { SelectField } from "@lens/ui/components/select";
import { Spinner } from "@lens/ui/components/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@lens/ui/components/table";
import { WithTooltip } from "@lens/ui/components/with-tooltip";
import { Math as Calculator, Pencil, Plus, TrashTwo as Trash2 } from "@mynaui/icons-react";
import { useEffect, useState } from "react";
import { EmptyState } from "../../../components/empty-state";
import { ErrorAlert } from "../../../components/error-alert";
import { Page } from "../../../components/page";
import type { LlmModelsState, ModelPriceInput } from "../hooks/use-llm-models";

type DateSelection = { from: Date | undefined; to?: Date };

export function LlmModelsView({ state }: { state: LlmModelsState }) {
  const [editing, setEditing] = useState<LlmModel | "new" | null>(null);
  const [deleting, setDeleting] = useState<LlmModel | null>(null);
  const [recalculateOpen, setRecalculateOpen] = useState(false);
  const items = state.models.data?.items ?? [];
  const hasConfiguredPrice = items.some((item) => item.id !== null);
  const hasActiveRecalculation = state.recalculations.data?.hasActiveRecalculation === true;
  const recalculateDisabled = !hasConfiguredPrice || hasActiveRecalculation;
  const recalculateDisabledReason = hasActiveRecalculation
    ? "A recalculation job is already running"
    : "Configure at least one model price first";
  const recalculateButton = (
    <Button
      variant="outline"
      size="sm"
      disabled={recalculateDisabled}
      onClick={() => setRecalculateOpen(true)}
    >
      <Calculator /> Recalculate
    </Button>
  );
  const error =
    state.models.error ??
    state.recalculations.error ??
    state.createPrice.error ??
    state.updatePrice.error ??
    state.deletePrice.error ??
    state.recalculate.error;
  return (
    <Page
      className="mx-auto max-w-7xl"
      title="Cost Settings"
      description="Configure organization-wide USD pricing per million tokens."
      action={
        <div className="flex items-center gap-2">
          {recalculateDisabled ? (
            <WithTooltip label="Recalculate unavailable" description={recalculateDisabledReason}>
              <span className="inline-flex">{recalculateButton}</span>
            </WithTooltip>
          ) : (
            recalculateButton
          )}
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus /> Add model
          </Button>
        </div>
      }
    >
      {error ? <ErrorAlert error={error} /> : null}
      <section className="grid gap-4">
        <div>
          <h2 className="font-medium">Model pricing</h2>
          <p className="text-base text-muted-foreground">
            Configured prices override costs reported by telemetry for matching model names.
          </p>
        </div>
        <Card className="py-0">
          <CardContent className="px-0">
            <ModelPricingContent
              isLoading={state.models.isLoading}
              items={items}
              onEdit={setEditing}
              onDelete={setDeleting}
            />
          </CardContent>
        </Card>
      </section>

      <RecalculationHistory runs={state.recalculations.data?.recalculations ?? []} />
      <PriceDialog
        item={editing}
        pending={state.createPrice.isPending || state.updatePrice.isPending}
        onOpenChange={(open) => {
          if (!open) {
            setEditing(null);
            state.createPrice.reset();
            state.updatePrice.reset();
          }
        }}
        onSubmit={(input) => {
          if (editing !== null && editing !== "new" && editing.id !== null) {
            state.updatePrice.mutate(
              { ...input, id: editing.id },
              { onSuccess: () => setEditing(null) },
            );
          } else {
            state.createPrice.mutate(input, { onSuccess: () => setEditing(null) });
          }
        }}
      />
      <RecalculationDialog
        open={recalculateOpen}
        pending={state.recalculate.isPending}
        onOpenChange={setRecalculateOpen}
        onSubmit={(range) =>
          state.recalculate.mutate(range, { onSuccess: () => setRecalculateOpen(false) })
        }
      />
      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this model price?</AlertDialogTitle>
            <AlertDialogDescription>
              Existing historical costs stay unchanged. Future telemetry for this model will keep
              its reported cost until pricing is configured again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={state.deletePrice.isPending}
              onClick={() => {
                if (deleting?.id) {
                  state.deletePrice.mutate(deleting.id, { onSuccess: () => setDeleting(null) });
                }
              }}
            >
              Remove price
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Page>
  );
}

function ModelPricingContent({
  isLoading,
  items,
  onEdit,
  onDelete,
}: {
  isLoading: boolean;
  items: LlmModel[];
  onEdit: (item: LlmModel) => void;
  onDelete: (item: LlmModel) => void;
}) {
  if (isLoading) {
    return (
      <div className="grid min-h-36 place-items-center">
        <Spinner />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <EmptyState
        icon={<Calculator />}
        title="No models found"
        text="Add a model now or ingest telemetry to discover model names automatically."
      />
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Model</TableHead>
          <TableHead>Input / 1M</TableHead>
          <TableHead>Cached input / 1M</TableHead>
          <TableHead>Output / 1M</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => {
          const configured = item.id !== null;
          return (
            <TableRow key={item.model}>
              <TableCell className="font-mono font-medium">{item.model}</TableCell>
              <TableCell>{formatRate(item.inputPricePerMillion)}</TableCell>
              <TableCell>
                {configured && item.cachedInputPricePerMillion === null
                  ? "Uses input rate"
                  : formatRate(item.cachedInputPricePerMillion)}
              </TableCell>
              <TableCell>{formatRate(item.outputPricePerMillion)}</TableCell>
              <TableCell>
                <div className="flex gap-1.5">
                  <WithTooltip
                    label={configured ? "Configured pricing" : "Unconfigured pricing"}
                    description={
                      configured
                        ? "Overrides telemetry-reported costs for matching model names."
                        : "Uses telemetry-reported costs until pricing is configured."
                    }
                  >
                    <Badge variant={configured ? "secondary" : "outline"}>
                      {configured ? "Configured" : "Unconfigured"}
                    </Badge>
                  </WithTooltip>
                  {item.observed ? (
                    <WithTooltip
                      label="Observed in telemetry"
                      description="Discovered automatically from ingested telemetry."
                    >
                      <Badge variant="outline">Observed</Badge>
                    </WithTooltip>
                  ) : null}
                </div>
              </TableCell>
              <TableCell>
                <div className="flex justify-end gap-1">
                  <WithTooltip label={configured ? "Edit pricing" : "Configure pricing"}>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`${configured ? "Edit" : "Configure"} ${item.model}`}
                      onClick={() => onEdit(item)}
                    >
                      <Pencil />
                    </Button>
                  </WithTooltip>
                  {item.id ? (
                    <WithTooltip
                      label="Remove pricing"
                      description="Reverts to telemetry-reported costs."
                    >
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove ${item.model} pricing`}
                        onClick={() => onDelete(item)}
                      >
                        <Trash2 />
                      </Button>
                    </WithTooltip>
                  ) : null}
                </div>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

function PriceDialog(props: {
  item: LlmModel | "new" | null;
  pending: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: ModelPriceInput) => void;
}) {
  const [model, setModel] = useState("");
  const [input, setInput] = useState("");
  const [cached, setCached] = useState("");
  const [output, setOutput] = useState("");
  useEffect(() => {
    if (props.item === null) return;

    setModel(props.item === "new" ? "" : props.item.model);
    setInput(props.item === "new" ? "" : String(props.item.inputPricePerMillion ?? ""));
    setCached(props.item === "new" ? "" : String(props.item.cachedInputPricePerMillion ?? ""));
    setOutput(props.item === "new" ? "" : String(props.item.outputPricePerMillion ?? ""));
  }, [props.item]);
  const configured = props.item !== null && props.item !== "new" && props.item.id !== null;
  const lockedModel = props.item !== null && props.item !== "new";
  return (
    <Dialog open={props.item !== null} onOpenChange={props.onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{configured ? "Edit model price" : "Configure model price"}</DialogTitle>
          <DialogDescription>Prices are in USD per one million tokens.</DialogDescription>
        </DialogHeader>
        <Form
          id="model-price-form"
          onSubmit={(event) => {
            event.preventDefault();
            props.onSubmit({
              model: model.trim(),
              inputPricePerMillion: Number(input),
              cachedInputPricePerMillion: cached.trim() === "" ? null : Number(cached),
              outputPricePerMillion: Number(output),
            });
          }}
        >
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="model-name">Model name</FieldLabel>
              <Input
                id="model-name"
                required
                autoFocus
                disabled={lockedModel}
                value={model}
                placeholder="gpt-5.2"
                onChange={(event) => setModel(event.target.value)}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-3">
              <PriceField
                id="input-price"
                label="Input"
                value={input}
                onChange={setInput}
                required
              />
              <PriceField
                id="cached-price"
                label="Cached input"
                value={cached}
                onChange={setCached}
              />
              <PriceField
                id="output-price"
                label="Output"
                value={output}
                onChange={setOutput}
                required
              />
            </div>
          </FieldGroup>
        </Form>
        <DialogFooter showCloseButton>
          <Button form="model-price-form" type="submit" disabled={props.pending}>
            {props.pending ? <Spinner /> : null} Save price
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PriceField(props: {
  id: string;
  label: string;
  value: string;
  required?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <Field>
      <FieldLabel htmlFor={props.id}>{props.label}</FieldLabel>
      <Input
        id={props.id}
        type="number"
        min="0"
        step="any"
        required={props.required}
        value={props.value}
        placeholder={props.required ? "0.00" : "Uses input"}
        onChange={(event) => props.onChange(event.target.value)}
      />
    </Field>
  );
}

function RecalculationDialog(props: {
  open: boolean;
  pending: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (range: { from?: string; to?: string }) => void;
}) {
  const [scope, setScope] = useState<"all" | "range">("all");
  const [range, setRange] = useState<DateSelection>({ from: undefined });
  const completeRange = range.from !== undefined && range.to !== undefined;
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Recalculate model costs</DialogTitle>
          <DialogDescription>
            This queues a background worker job and overwrites reported costs for configured models.
          </DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="recalculation-scope">Scope</FieldLabel>
            <SelectField
              id="recalculation-scope"
              className="w-full"
              value={scope}
              onValueChange={(value) => setScope(value as "all" | "range")}
              options={[
                { value: "all", label: "All history" },
                { value: "range", label: "Date range" },
              ]}
            />
          </Field>
          {scope === "range" ? (
            <Field>
              <FieldLabel>Date range</FieldLabel>
              <div className="w-fit rounded-lg border">
                <Calendar
                  mode="range"
                  selected={range}
                  onSelect={(value) => setRange(value ?? { from: undefined })}
                  disabled={{ after: new Date() }}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                {completeRange
                  ? `${range.from?.toLocaleDateString()} – ${range.to?.toLocaleDateString()}`
                  : "Select a start and end date."}
              </p>
            </Field>
          ) : null}
        </FieldGroup>
        <DialogFooter showCloseButton>
          <Button
            disabled={props.pending || (scope === "range" && !completeRange)}
            onClick={() => {
              if (scope === "all") return props.onSubmit({});

              if (!range.from || !range.to) return;

              props.onSubmit({
                from: localDayStart(range.from).toISOString(),
                to: localDayAfter(range.to).toISOString(),
              });
            }}
          >
            {props.pending ? <Spinner /> : <Calculator />} Queue recalculation
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RecalculationHistory({ runs }: { runs: CostRecalculation[] }) {
  return (
    <section className="grid gap-4">
      <div>
        <h2 className="font-medium">Recent recalculations</h2>
        <p className="text-base text-muted-foreground">
          The ten most recent background pricing runs.
        </p>
      </div>
      <Card className="py-0">
        <CardContent className="px-0">
          {runs.length === 0 ? (
            <p className="px-4 py-8 text-center text-base text-muted-foreground">
              No recalculations yet.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Status</TableHead>
                  <TableHead>Scope</TableHead>
                  <TableHead>Requested by</TableHead>
                  <TableHead>Result</TableHead>
                  <TableHead>Created</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {runs.map((run) => (
                  <TableRow key={run.id}>
                    <TableCell>
                      <RunBadge run={run} />
                    </TableCell>
                    <TableCell>{formatRunScope(run)}</TableCell>
                    <TableCell>{run.requestedBy.name}</TableCell>
                    <TableCell>{renderRunResult(run)}</TableCell>
                    <TableCell>{new Date(run.createdAt).toLocaleString()}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

function renderRunResult(run: CostRecalculation) {
  if (run.status === "completed") {
    return `${run.affectedSpans ?? 0} spans · ${run.affectedTraces ?? 0} traces`;
  }

  if (run.status === "failed") {
    if (run.error) {
      return (
        <WithTooltip label="Recalculation error" description={run.error}>
          <span className="text-destructive">{run.error}</span>
        </WithTooltip>
      );
    }

    return <span className="text-destructive">Failed</span>;
  }

  return "—";
}

function runBadgeVariant(status: CostRecalculation["status"]) {
  if (status === "failed") return "destructive";

  if (status === "completed") return "secondary";

  return "outline";
}

function RunBadge({ run }: { run: CostRecalculation }) {
  return (
    <Badge variant={runBadgeVariant(run.status)}>
      {run.status === "running" ? <Spinner className="size-3" /> : null}
      {run.status}
    </Badge>
  );
}

function formatRate(value: number | null): string {
  return value === null
    ? "—"
    : `$${value.toLocaleString(undefined, { maximumFractionDigits: 12 })}`;
}

function formatRunScope(run: CostRecalculation): string {
  if (run.from === null || run.to === null) return "All history";

  const inclusiveEnd = new Date(new Date(run.to).getTime() - 1);
  return `${new Date(run.from).toLocaleDateString()} – ${inclusiveEnd.toLocaleDateString()}`;
}

function localDayStart(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function localDayAfter(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
}
