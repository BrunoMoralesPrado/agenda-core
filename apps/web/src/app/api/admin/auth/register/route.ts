import {
  adminRegisterInputSchema,
  adminSessionResponseSchema
} from "@agenda-core/api";
import { DomainError } from "@agenda-core/core";
import {
  generateSessionToken,
  hashPassword,
  hashSessionToken
} from "@agenda-core/core/auth-server";
import {
  createAdminSession,
  getActiveTenantUserById,
  getPgErrorCode,
  getPublicTenantById,
  registerTenantAccount,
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
import { CURRENT_LEGAL_VERSION } from "../../../../../lib/legal";
import {
  enforceRateLimit,
  hashClientIp,
  resolveRateLimitMax
} from "../../../../../lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const REGISTER_RATE_LIMIT_WINDOW_SECONDS = 3600;
const PG_UNIQUE_VIOLATION = "23505";

export async function POST(request: Request) {
  try {
    assertSameOriginIfPresent(request);

    await enforceRateLimit({
      request,
      scope: "admin-register",
      maxHits: resolveRateLimitMax("RATE_LIMIT_REGISTER_MAX", 5),
      windowSeconds: REGISTER_RATE_LIMIT_WINDOW_SECONDS
    });

    const rawBody = await parseJsonBody(request);
    const input = adminRegisterInputSchema.parse(rawBody);

    const passwordHash = hashPassword(input.password);
    const ipHash = hashClientIp(request);
    const userAgentPreview =
      request.headers.get("user-agent")?.trim().slice(0, 256) || null;

    const db = getWebDb();

    let registered: { tenantId: string; userId: string };
    try {
      registered = await registerTenantAccount(db, {
        slug: input.slug,
        businessName: input.businessName,
        niche: input.niche,
        timezone: input.timezone,
        themeId: input.themeId,
        colorMode: input.colorMode,
        email: input.email,
        displayName: input.displayName,
        passwordHash,
        legalVersion: CURRENT_LEGAL_VERSION,
        ipHash,
        userAgentPreview
      });
    } catch (error: unknown) {
      if (getPgErrorCode(error) === PG_UNIQUE_VIOLATION) {
        throw new DomainError(
          "Ese enlace de negocio ya está en uso. Prueba otro nombre.",
          "SLUG_TAKEN",
          409,
          { cause: error }
        );
      }
      throw error;
    }

    const rawToken = generateSessionToken();
    const tokenHash = hashSessionToken(rawToken);
    const expiresAt = new Date(Date.now() + ADMIN_SESSION_TTL_MS);

    const [createdUser, tenant] = await Promise.all([
      withTenant(db, registered.tenantId, async (tx) => {
        await createAdminSession(tx, {
          tenantId: registered.tenantId,
          userId: registered.userId,
          tokenHash,
          expiresAt
        });

        return getActiveTenantUserById(tx, {
          tenantId: registered.tenantId,
          userId: registered.userId
        });
      }),
      getPublicTenantById(db, registered.tenantId)
    ]);

    if (!createdUser || !tenant) {
      throw new Error(
        "La cuenta fue registrada pero no pudo resolverse la sesión inicial."
      );
    }

    const payload = adminSessionResponseSchema.parse({
      user: {
        id: createdUser.id,
        email: createdUser.email,
        displayName: createdUser.displayName,
        role: createdUser.role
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

    const response = jsonNoStore(payload, 201);
    response.headers.set(
      "Set-Cookie",
      buildAdminSessionCookie(rawToken, expiresAt)
    );
    return response;
  } catch (error: unknown) {
    return apiErrorResponse(error);
  }
}
