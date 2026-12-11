import { Alert, AlertDescription, AlertTitle } from "@lens/ui/components/alert";
import { Button } from "@lens/ui/components/button";
import { Field, FieldGroup, FieldLabel } from "@lens/ui/components/field";
import { Form } from "@lens/ui/components/form";
import { Input } from "@lens/ui/components/input";
import { Danger as AlertCircle, Check, Key } from "@mynaui/icons-react";
import { ErrorAlert } from "../../../components/error-alert";
import type { InvitationState } from "../hooks/use-invitation";
import { AuthShell } from "./auth-shell";

export function InvitationCard({ state }: { state: InvitationState }) {
  const detail = state.detail;

  if (detail === undefined) return null;

  const oidc = state.setup.data?.oidc;
  const passwordLoginEnabled = state.setup.data?.passwordLoginEnabled === true;

  return (
    <AuthShell
      sectionIndex="02"
      title={oidc && !passwordLoginEnabled ? "Join with company SSO" : "Create your account"}
      description={
        <>
          <strong className="font-medium text-foreground">{detail.email}</strong> was invited as a{" "}
          {detail.role ?? "member"}.
        </>
      }
      asideTitle={"See the run.\nImprove the next one."}
    >
      <div className="grid gap-4">
        {!state.actionable ? (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertTitle>Invitation unavailable</AlertTitle>
            <AlertDescription>
              This invitation is {state.expired ? "expired" : detail.status}.
            </AlertDescription>
          </Alert>
        ) : null}
        {state.error ? <ErrorAlert error={state.error} /> : null}
        {state.actionable && oidc ? (
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="w-full"
            disabled={state.isOidcSubmitting || state.claim.isPending}
            onClick={() => void state.signInWithOidc()}
          >
            <Key /> Continue with {oidc.displayName}
          </Button>
        ) : null}
        {state.actionable && oidc && passwordLoginEnabled ? (
          <div className="my-1 flex items-center gap-3 text-xs text-muted-foreground">
            <div className="h-px flex-1 bg-border" />
            <span>or create a password account</span>
            <div className="h-px flex-1 bg-border" />
          </div>
        ) : null}
        {state.actionable && passwordLoginEnabled ? (
          <Form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              state.submit();
            }}
          >
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="invitation-name">Name</FieldLabel>
                <Input
                  id="invitation-name"
                  className="h-9"
                  required
                  autoFocus
                  autoComplete="name"
                  value={state.name}
                  onChange={(event) => state.setName(event.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="invitation-password">Password</FieldLabel>
                <Input
                  id="invitation-password"
                  className="h-9"
                  required
                  minLength={8}
                  type="password"
                  autoComplete="new-password"
                  value={state.password}
                  onChange={(event) => state.setPassword(event.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="invitation-password-confirmation">Confirm password</FieldLabel>
                <Input
                  id="invitation-password-confirmation"
                  className="h-9"
                  required
                  minLength={8}
                  type="password"
                  autoComplete="new-password"
                  value={state.passwordConfirmation}
                  onChange={(event) => state.setPasswordConfirmation(event.target.value)}
                />
              </Field>
            </FieldGroup>
            {state.validationError ? (
              <Alert variant="destructive">
                <AlertCircle />
                <AlertDescription>{state.validationError}</AlertDescription>
              </Alert>
            ) : null}
            <Button
              type="submit"
              size="lg"
              className="mt-1 w-full"
              disabled={state.claim.isPending}
            >
              <Check /> Create account and join
            </Button>
          </Form>
        ) : null}
        {state.actionable && state.setup.isSuccess && !oidc && !passwordLoginEnabled ? (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertDescription>No invitation sign-in method is configured.</AlertDescription>
          </Alert>
        ) : null}
      </div>
    </AuthShell>
  );
}
