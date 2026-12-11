import type { LensConfig } from "@lens/config";
import type { LensPostgres } from "@lens/db";
import { APIError } from "better-auth/api";
import {
  findFirstOrganization,
  findOidcAccount,
  findOldestUserMembership,
  findPendingInvitationByEmail,
  findUserEmailAndVerification,
  findUserMembership,
  provisionOidcMembership,
} from "./repository.js";

type OidcHookContext = { path?: string; request?: Request } | null;

type OidcAccess = {
  invitationId?: string;
  organizationId: string;
  role: "admin" | "member";
};

function isOidcCallback(context: OidcHookContext, providerId: string): boolean {
  const callbackPaths = [`/callback/${providerId}`, `/oauth2/callback/${providerId}`];

  if (context?.path !== undefined && callbackPaths.some((path) => context.path?.endsWith(path))) {
    return true;
  }

  if (context?.request === undefined) return false;

  const { pathname } = new URL(context.request.url);
  return callbackPaths.some((path) => pathname.endsWith(path));
}

export function oidcEmailDomain(email: string): string | undefined {
  const separator = email.lastIndexOf("@");

  if (separator <= 0 || separator === email.length - 1) return undefined;

  return email.slice(separator + 1).toLowerCase();
}

export function isOidcEmailAllowed(email: string, allowedDomains: string[]): boolean {
  const domain = oidcEmailDomain(email);
  return domain !== undefined && allowedDomains.includes(domain);
}

export async function isRecoverableOidcUser(
  db: LensPostgres,
  userId: string,
  providerId: string,
): Promise<boolean> {
  const existingMembership = await findUserMembership(db, userId);

  if (existingMembership !== undefined) return false;

  const oidcAccount = await findOidcAccount(db, userId, providerId);
  return oidcAccount !== undefined;
}

async function resolveOidcAccess(
  db: LensPostgres,
  email: string,
  config: LensConfig,
): Promise<OidcAccess | undefined> {
  const pendingInvitation = await findPendingInvitationByEmail(db, email.toLowerCase());

  if (pendingInvitation !== undefined) {
    return {
      invitationId: pendingInvitation.id,
      organizationId: pendingInvitation.organizationId,
      role: pendingInvitation.role === "admin" ? "admin" : "member",
    };
  }

  if (!config.OIDC_AUTO_PROVISION || !isOidcEmailAllowed(email, config.OIDC_ALLOWED_DOMAINS)) {
    return undefined;
  }

  const workspace = await findFirstOrganization(db);
  return workspace === undefined ? undefined : { organizationId: workspace.id, role: "member" };
}

const oidcDenied = () =>
  new APIError("FORBIDDEN", {
    code: "oidc_access_denied",
    message: "Your account is not approved for this Anvia Lens workspace",
  });

function requiresVerifiedOidcEmail(config: LensConfig, access: OidcAccess): boolean {
  return config.OIDC_REQUIRE_VERIFIED_EMAIL || access.invitationId === undefined;
}

const oidcEmailUnverified = () =>
  new APIError("FORBIDDEN", {
    code: "oidc_email_unverified",
    message: "The identity provider must verify your email address",
  });

export function oidcDatabaseHooks(db: LensPostgres, config: LensConfig) {
  const approvedAccess = new WeakMap<object, OidcAccess>();

  return {
    user: {
      create: {
        async before(user: { email: string; emailVerified: boolean }, context: OidcHookContext) {
          if (!isOidcCallback(context, config.OIDC_PROVIDER_ID)) return;

          const access = await resolveOidcAccess(db, user.email, config);

          if (access === undefined) throw oidcDenied();

          if (!user.emailVerified && requiresVerifiedOidcEmail(config, access)) {
            throw oidcEmailUnverified();
          }

          if (context !== null) approvedAccess.set(context, access);
        },
      },
    },
    session: {
      create: {
        async before(
          session: { userId: string; activeOrganizationId?: string | null },
          context: OidcHookContext,
        ) {
          if (!isOidcCallback(context, config.OIDC_PROVIDER_ID)) return;

          const existingMembership = await findOldestUserMembership(db, session.userId);

          if (existingMembership !== undefined) {
            if (context !== null) approvedAccess.delete(context);

            return {
              data: { ...session, activeOrganizationId: existingMembership.organizationId },
            };
          }

          const user = await findUserEmailAndVerification(db, session.userId);

          if (user === undefined) throw oidcDenied();

          const access =
            (context === null ? undefined : approvedAccess.get(context)) ??
            (await resolveOidcAccess(db, user.email, config));

          if (access === undefined) throw oidcDenied();

          if (!user.emailVerified && requiresVerifiedOidcEmail(config, access)) {
            throw oidcEmailUnverified();
          }

          const activeOrganizationId = await provisionOidcMembership(db, {
            userId: session.userId,
            organizationId: access.organizationId,
            role: access.role,
            invitationId: access.invitationId,
          });

          if (activeOrganizationId === undefined) throw oidcDenied();

          if (context !== null) approvedAccess.delete(context);

          return { data: { ...session, activeOrganizationId } };
        },
      },
    },
  };
}
