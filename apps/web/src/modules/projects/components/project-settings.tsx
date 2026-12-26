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
import { Button, buttonVariants } from "@lens/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@lens/ui/components/card";
import { Field, FieldDescription, FieldLabel } from "@lens/ui/components/field";
import { Form } from "@lens/ui/components/form";
import { Input } from "@lens/ui/components/input";
import { SelectField } from "@lens/ui/components/select";
import { Spinner } from "@lens/ui/components/spinner";
import { WithTooltip } from "@lens/ui/components/with-tooltip";
import { ArrowRight, Check, Plus, Trash } from "@mynaui/icons-react";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { ErrorAlert } from "../../../components/error-alert";
import { Page } from "../../../components/page";
import type { ProjectSettingsState } from "../hooks/use-project-settings";
import { SecretReveal } from "./secret-reveal";
import { hasManageAccess } from "../../../utils/access";

export function ProjectSettings({ state }: { state: ProjectSettingsState }) {
  const {
    createKey,
    deleteProject,
    keyName,
    keys,
    newKey,
    project,
    retention,
    revokeKey,
    saveSettings,
    setKeyName,
    setNewKey,
    setRetention,
  } = state;
  const [keyToRevoke, setKeyToRevoke] = useState<{ id: string; name: string } | null>(null);
  const [deleteProjectOpen, setDeleteProjectOpen] = useState(false);
  const canManage = hasManageAccess(project.role);
  const activeKeys = keys.data?.items.filter((key) => !key.revokedAt) ?? [];

  return (
    <Page
      title="Project settings"
      description={`Manage ingestion access and data retention for ${project.name}.`}
      headerClassName="mx-auto w-full max-w-4xl"
      action={
        <Link
          className={buttonVariants({ variant: "outline" })}
          to="/$projectId/connect"
          params={{ projectId: project.id }}
        >
          Connect an app <ArrowRight />
        </Link>
      }
    >
      <div className="mx-auto grid w-full max-w-4xl gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Ingestion keys</CardTitle>
            <CardDescription>
              Applications use these project-scoped credentials to send telemetry.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <Form
              className="flex flex-col gap-2 sm:flex-row"
              onSubmit={(event) => {
                event.preventDefault();

                if (keyName.trim()) createKey.mutate();
              }}
            >
              <Input
                aria-label="Key name"
                className="w-full sm:flex-1"
                placeholder="Key name, e.g. Production"
                value={keyName}
                onChange={(event) => setKeyName(event.target.value)}
              />
              <Button type="submit" disabled={!keyName.trim() || createKey.isPending}>
                {createKey.isPending ? <Spinner /> : <Plus />}
                Create key
              </Button>
            </Form>

            {createKey.error ? <ErrorAlert error={createKey.error} /> : null}
            {newKey ? <SecretReveal credentials={newKey} onClose={() => setNewKey(null)} /> : null}

            <div className="overflow-hidden rounded-xl border">
              <IngestionKeysContent
                isPending={keys.isPending}
                activeKeys={activeKeys}
                onRevoke={setKeyToRevoke}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Data retention</CardTitle>
            <CardDescription>Choose how long this project keeps telemetry.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
              <Field className="w-full sm:flex-1">
                <FieldLabel htmlFor="retention">Retention period</FieldLabel>
                <SelectField
                  className="w-full"
                  id="retention"
                  value={retention}
                  onValueChange={(value) => setRetention(value)}
                  options={[
                    { value: "7", label: "7 days" },
                    { value: "30", label: "30 days" },
                    { value: "90", label: "90 days" },
                    { value: "unlimited", label: "Unlimited" },
                  ]}
                />
                <FieldDescription>Expired data is removed asynchronously.</FieldDescription>
              </Field>
              <Button
                className="w-fit shrink-0 sm:mt-6"
                disabled={saveSettings.isPending}
                onClick={() => saveSettings.mutate()}
              >
                {renderSaveRetentionIcon(saveSettings.isPending, saveSettings.isSuccess)}
                {saveSettings.isSuccess ? "Saved" : "Save retention"}
              </Button>
            </div>
            {saveSettings.error ? (
              <div>
                <ErrorAlert error={saveSettings.error} />
              </div>
            ) : null}
          </CardContent>
        </Card>

        {canManage ? (
          <Card className="border-destructive/40">
            <CardHeader>
              <CardTitle>Danger zone</CardTitle>
              <CardDescription>
                Delete this project and permanently remove its traces, keys, and settings.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                variant="destructive"
                disabled={deleteProject.isPending}
                onClick={() => setDeleteProjectOpen(true)}
              >
                <Trash /> Delete project
              </Button>
            </CardContent>
          </Card>
        ) : null}
      </div>

      <AlertDialog
        open={keyToRevoke !== null}
        onOpenChange={(open) => !open && setKeyToRevoke(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revoke this ingestion key?</AlertDialogTitle>
            <AlertDialogDescription>
              {keyToRevoke?.name} will stop working immediately.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({ variant: "destructive" })}
              disabled={revokeKey.isPending}
              onClick={() => {
                if (!keyToRevoke) return;

                revokeKey.mutate(keyToRevoke.id, { onSuccess: () => setKeyToRevoke(null) });
              }}
            >
              {revokeKey.isPending ? <Spinner /> : <Trash />}
              Revoke key
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog
        open={deleteProjectOpen}
        onOpenChange={(open) => {
          if (!open) setDeleteProjectOpen(false);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this project?</AlertDialogTitle>
            <AlertDialogDescription>
              Ingestion stops immediately and the worker permanently removes its traces, keys, and
              settings.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({ variant: "destructive" })}
              disabled={deleteProject.isPending}
              onClick={() => deleteProject.mutate()}
            >
              {deleteProject.isPending ? <Spinner /> : <Trash />}
              Delete project
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Page>
  );
}

function renderSaveRetentionIcon(isPending: boolean, isSuccess: boolean) {
  if (isPending) return <Spinner />;

  if (isSuccess) return <Check />;

  return null;
}

function IngestionKeysContent({
  isPending,
  activeKeys,
  onRevoke,
}: {
  isPending: boolean;
  activeKeys: Array<{
    id: string;
    name: string;
    publicKey: string;
    lastUsedAt: string | null;
  }>;
  onRevoke: (key: { id: string; name: string }) => void;
}) {
  if (isPending) {
    return (
      <div className="flex items-center gap-2 px-4 py-6 text-base text-muted-foreground">
        <Spinner /> Loading ingestion keys
      </div>
    );
  }

  if (activeKeys.length === 0) {
    return (
      <div className="px-4 py-8 text-center">
        <p className="text-base font-medium">No ingestion keys</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Create a key to connect your first application.
        </p>
      </div>
    );
  }

  return (
    <div className="divide-y">
      {activeKeys.map((key) => (
        <div className="flex items-center gap-3 px-4 py-3" key={key.id}>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="truncate text-base font-medium">{key.name}</span>
              <span className="text-xs text-muted-foreground">Active</span>
            </div>
            <p className="truncate font-mono text-xs text-muted-foreground">{key.publicKey}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Last used {formatKeyDate(key.lastUsedAt)}
            </p>
          </div>
          <WithTooltip label="Revoke ingestion key" description="Stops ingestion immediately.">
            <Button
              aria-label={`Revoke ${key.name}`}
              size="icon-sm"
              variant="ghost"
              onClick={() => onRevoke({ id: key.id, name: key.name })}
            >
              <Trash />
            </Button>
          </WithTooltip>
        </div>
      ))}
    </div>
  );
}

function formatKeyDate(value: string | null) {
  if (!value) return "never";

  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}
