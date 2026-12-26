import type { LensConfig } from "@lens/config";
import type { LensPostgres } from "@lens/db";
import { authSchema } from "@lens/db/schema";
import { APIError, type BetterAuthOptions, betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { genericOAuth, organization } from "better-auth/plugins";
import { createTransport } from "nodemailer";
import { isRecoverableOidcUser, oidcDatabaseHooks } from "./oidc.js";
import { createOidcTokenExchange } from "./oidc-token-auth.js";
import { invitationOnboarding } from "./onboarding.js";
import { findAnyUser, findUserByEmail } from "./repository.js";

function requiredOidcSetting(value: string | undefined, name: string): string {
  if (value === undefined) throw new Error(`${name} is required when OIDC is enabled`);

  return value;
}

function oidcPlugins(config: LensConfig) {
  if (!config.OIDC_ENABLED) return [];

  return [
    genericOAuth({
      config: [
        {
          providerId: config.OIDC_PROVIDER_ID,
          discoveryUrl: requiredOidcSetting(config.OIDC_DISCOVERY_URL, "OIDC_DISCOVERY_URL"),
          clientId: requiredOidcSetting(config.OIDC_CLIENT_ID, "OIDC_CLIENT_ID"),
          clientSecret: requiredOidcSetting(config.OIDC_CLIENT_SECRET, "OIDC_CLIENT_SECRET"),
          scopes: config.OIDC_SCOPES,
          pkce: true,
          requireIdTokenVerification: config.OIDC_REQUIRE_ISSUER_VALIDATION,
          accountSubject: ({ profile }) => profile.sub ?? profile.id ?? "",
          getToken: createOidcTokenExchange(config),
        },
      ],
    }),
  ];
}

function createMailer(config: LensConfig) {
  if (config.SMTP_HOST === undefined) return undefined;

  if (config.SMTP_USER === undefined) {
    return createTransport({
      host: config.SMTP_HOST,
      port: config.SMTP_PORT,
      secure: config.SMTP_SECURE,
    });
  }

  return createTransport({
    host: config.SMTP_HOST,
    port: config.SMTP_PORT,
    secure: config.SMTP_SECURE,
    auth: { user: config.SMTP_USER, pass: config.SMTP_PASSWORD },
  });
}

export async function isWorkspaceInitialized(db: LensPostgres): Promise<boolean> {
  const account = await findAnyUser(db);
  return account !== undefined;
}

export function createAuth(db: LensPostgres, config: LensConfig) {
  const mailer = createMailer(config);
  const send = async (message: { to: string; subject: string; text: string }) => {
    if (mailer === undefined) throw new Error("SMTP is not configured for password resets");

    await mailer.sendMail({ from: config.SMTP_FROM, ...message });
  };

  const options = {
    appName: "Anvia Lens",
    baseURL: config.PUBLIC_APP_URL,
    secret: config.BETTER_AUTH_SECRET,
    trustedOrigins: [config.WEB_ORIGIN],
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: authSchema,
      transaction: true,
    }),
    emailAndPassword: {
      enabled: config.PASSWORD_LOGIN_ENABLED,
      disableSignUp: true,
      requireEmailVerification: false,
      async sendResetPassword({ user, url }) {
        await send({
          to: user.email,
          subject: "Reset your Anvia Lens password",
          text: `Reset your Anvia Lens password: ${url}`,
        });
      },
    },
    plugins: [
      organization({
        allowUserToCreateOrganization: false,
        invitationExpiresIn: 60 * 60 * 24 * 7,
        organizationHooks: {
          async beforeCreateInvitation(data) {
            if (data.invitation.role !== "admin" && data.invitation.role !== "member") {
              throw new APIError("BAD_REQUEST", {
                message: "Role must be admin or member",
                code: "invalid_role",
              });
            }

            const existing = await findUserByEmail(db, data.invitation.email.toLowerCase());

            if (existing !== undefined) {
              const canRecover =
                config.OIDC_ENABLED &&
                (await isRecoverableOidcUser(db, existing.id, config.OIDC_PROVIDER_ID));

              if (canRecover) return;

              throw new APIError("CONFLICT", {
                message: "An account already exists for this email",
                code: "account_exists",
              });
            }
          },
        },
      }),
      invitationOnboarding({ passwordLoginEnabled: config.PASSWORD_LOGIN_ENABLED }),
      ...oidcPlugins(config),
    ],
  } satisfies BetterAuthOptions;

  if (config.OIDC_ENABLED) {
    Object.assign(options, {
      databaseHooks: oidcDatabaseHooks(db, config),
      account: {
        accountLinking: {
          trustedProviders: [config.OIDC_PROVIDER_ID],
          requireLocalEmailVerified: false,
        },
      },
    } satisfies Partial<BetterAuthOptions>);
  }

  return betterAuth(options);
}

export type LensAuth = ReturnType<typeof createAuth>;
