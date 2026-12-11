import { Alert, AlertDescription } from "@lens/ui/components/alert";
import { Button } from "@lens/ui/components/button";
import { Field, FieldLabel } from "@lens/ui/components/field";
import { Form } from "@lens/ui/components/form";
import { Input } from "@lens/ui/components/input";
import { Danger as AlertCircle, ArrowRight, Key as KeyRound } from "@mynaui/icons-react";
import type { AuthFormState } from "../hooks/use-auth-form";
import { AuthShell } from "./auth-shell";

export function AuthForm({ state }: { state: AuthFormState }) {
  const oidc = state.mode === "login" ? state.setup.data?.oidc : null;
  const passwordLoginEnabled =
    state.mode === "bootstrap" || state.setup.data?.passwordLoginEnabled !== false;
  const isBootstrap = state.mode === "bootstrap";

  return (
    <AuthShell
      sectionIndex={isBootstrap ? "00" : "01"}
      title={isBootstrap ? "Create owner account" : "Welcome back"}
      description={
        isBootstrap
          ? "Create your owner profile to initialize Anvia Lens."
          : "Sign in to your Anvia Lens workspace."
      }
      asideTitle={
        isBootstrap ? "Own your traces.\nOwn everything." : "See the run.\nImprove the next one."
      }
    >
      <div className="grid gap-4">
        {oidc ? (
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="w-full"
            disabled={state.isOidcSubmitting || state.isSubmitting}
            onClick={() => void state.signInWithOidc()}
          >
            <KeyRound />
            Continue with {oidc.displayName}
          </Button>
        ) : null}
        {oidc && passwordLoginEnabled ? (
          <div className="my-1 flex items-center gap-3 text-xs text-muted-foreground">
            <div className="h-px flex-1 bg-border" />
            <span>or use your password</span>
            <div className="h-px flex-1 bg-border" />
          </div>
        ) : null}
        {state.error ? (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertDescription>{state.error}</AlertDescription>
          </Alert>
        ) : null}
        {passwordLoginEnabled ? (
          <Form className="grid gap-4" onSubmit={state.submit}>
            {isBootstrap ? (
              <Field>
                <FieldLabel htmlFor="auth-name">Name</FieldLabel>
                <Input
                  id="auth-name"
                  className="h-9"
                  required
                  value={state.name}
                  onChange={(event) => state.setName(event.target.value)}
                  autoComplete="name"
                  autoFocus
                  placeholder="Your name"
                />
              </Field>
            ) : null}
            <Field>
              <FieldLabel htmlFor="auth-email">Email</FieldLabel>
              <Input
                id="auth-email"
                className="h-9"
                required
                type="email"
                value={state.email}
                onChange={(event) => state.setEmail(event.target.value)}
                autoComplete="email"
                autoFocus={!isBootstrap}
                placeholder="you@example.com"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="auth-password">Password</FieldLabel>
              <Input
                id="auth-password"
                className="h-9"
                required
                minLength={8}
                type="password"
                value={state.password}
                onChange={(event) => state.setPassword(event.target.value)}
                autoComplete={isBootstrap ? "new-password" : "current-password"}
              />
            </Field>
            {isBootstrap ? (
              <Field>
                <FieldLabel htmlFor="auth-password-confirmation">Confirm password</FieldLabel>
                <Input
                  id="auth-password-confirmation"
                  className="h-9"
                  required
                  minLength={8}
                  type="password"
                  value={state.passwordConfirmation}
                  onChange={(event) => state.setPasswordConfirmation(event.target.value)}
                  autoComplete="new-password"
                />
              </Field>
            ) : null}
            <Button type="submit" size="lg" className="mt-1 w-full" disabled={state.isSubmitting}>
              {isBootstrap ? "Create owner account" : "Sign in"}
              <ArrowRight />
            </Button>
          </Form>
        ) : null}
        {!oidc && !passwordLoginEnabled ? (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertDescription>No sign-in method is configured.</AlertDescription>
          </Alert>
        ) : null}
      </div>
    </AuthShell>
  );
}
