import {
  adminLoginInputSchema,
  adminSessionResponseSchema
} from "@agenda-core/api";
import { UnauthorizedError } from "@agenda-core/core";
import {
  generateSessionToken,
  hashSessionToken,
  verifyDummyPassword,
  verifyPassword
} from "@agenda-core/core/auth-server";
import {
  createAdminSession,
  findTenantUserByEmail,
  getPublicTenantBySlug,
  withTenant
} from "@agenda-core/db";
import {
  ADMIN_SESSION_TTL_MS,
  assertSameOriginIfPresent,
  buildAdminSessionCookie
} from "../../../../../lib/admin-auth";
import { getWebDb } from "../../../../../lib/db";
import {
  apiErrorResponse,
  jsonNoStore,
  parseJsonBody
} from "../../../../../lib/http";
import {
  enforceRateLimit,
  resolveRateLimitMax
} from "../../../../../lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const INVALID_CREDENTIALS_MESSAGE =
  "Correo, negocio o contraseña incorrectos.";
const LOGIN_RATE_LIMIT_WINDOW_SECONDS = 900;

function extractCandidateEmail(rawBody: unknown): string | undefined {
  if (
    typeof rawBody === "object" &&
    rawBody !== null &&
    "email" in rawBody &&
    typeof rawBody.email === "string"
  ) {
    const normalized = rawBody.email.trim().toLowerCase();
    return normalized.length > 0 ? normalized : undefined;
  }
  return undefined;
}

export async function POST(request: Request) {
  try {
    assertSameOriginIfPresent(request);

    const rawBody = await parseJsonBody(request);
    await enforceRateLimit({
      request,
      scope: "admin-login",
      identifier: extractCandidateEmail(rawBody),
      maxHits: resolveRateLimitMax("RATE_LIMIT_LOGIN_MAX", 10),
      windowSeconds: LOGIN_RATE_LIMIT_WINDOW_SECONDS
    });

    const input = adminLoginInputSchema.parse(rawBody);

    const db = getWebDb();
    const tenant = await getPublicTenantBySlug(db, input.tenantSlug);

    if (!tenant) {
      verifyDummyPassword(input.password);
      throw new UnauthorizedError(INVALID_CREDENTIALS_MESSAGE);
    }

    const { user, rawToken, expiresAt } = await withTenant(
      db,
      tenant.id,
      async (tx) => {
        const candidateUser = await findTenantUserByEmail(tx, {
          tenantId: tenant.id,
          email: input.email
        });

        if (!candidateUser || !candidateUser.isActive) {
          verifyDummyPassword(input.password);
          throw new UnauthorizedError(INVALID_CREDENTIALS_MESSAGE);
        }

        if (!verifyPassword(input.password, candidateUser.passwordHash)) {
          throw new UnauthorizedError(INVALID_CREDENTIALS_MESSAGE);
        }

        const sessionToken = generateSessionToken();
        const tokenHash = hashSessionToken(sessionToken);
        const sessionExpiresAt = new Date(Date.now() + ADMIN_SESSION_TTL_MS);

        await createAdminSession(tx, {
          tenantId: tenant.id,
          userId: candidateUser.id,
          tokenHash,
          expiresAt: sessionExpiresAt
        });

        return {
          user: candidateUser,
          rawToken: sessionToken,
          expiresAt: sessionExpiresAt
        };
      }
    );

    const payload = adminSessionResponseSchema.parse({
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        role: user.role
      },
      tenant: {
        id: tenant.id,
        slug: tenant.slug,
        name: tenant.name,
        timezone: tenant.timezone,
        niche: tenant.niche,
        themeId: tenant.themeId,
        colorMode: tenant.colorMode
      }
    });

    const response = jsonNoStore(payload, 200);
    response.headers.set(
      "Set-Cookie",
      buildAdminSessionCookie(rawToken, expiresAt)
    );
    return response;
  } catch (error: unknown) {
    return apiErrorResponse(error);
  }
}
