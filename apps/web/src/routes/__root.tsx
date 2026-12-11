import { Activity } from "@mynaui/icons-react";
import { createRootRoute, Outlet, useRouterState } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { FullPageMessage } from "../components/full-page-message";
import { useAuthForm } from "../modules/auth/hooks/use-auth-form";
import { useAuthSession } from "../modules/auth/hooks/use-auth-session";

const AuthenticatedApp = lazy(() =>
  import("../components/app-shell").then((module) => ({ default: module.AuthenticatedApp })),
);
const AuthForm = lazy(() =>
  import("../modules/auth/components/auth-form").then((module) => ({ default: module.AuthForm })),
);

export const Route = createRootRoute({ component: AppRoot });

function AppRoot() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const session = useAuthSession();

  if (pathname.startsWith("/accept-invitation/")) return <Outlet />;

  if (session.isPending) return <FullPageMessage icon={<Activity />} text="Opening Anvia Lens" />;

  if (!session.data) return <AuthPage />;

  return (
    <Suspense fallback={<FullPageMessage icon={<Activity />} text="Opening Anvia Lens" />}>
      <AuthenticatedApp user={session.data.user} />
    </Suspense>
  );
}

function AuthPage() {
  const state = useAuthForm();

  if (state.setup.isLoading)
    return <FullPageMessage icon={<Activity />} text="Checking Anvia Lens setup" />;

  if (state.setup.isError)
    return <FullPageMessage icon={<Activity />} text="Unable to check Anvia Lens setup" />;

  return (
    <Suspense fallback={<FullPageMessage icon={<Activity />} text="Checking Anvia Lens setup" />}>
      <AuthForm state={state} />
    </Suspense>
  );
}
