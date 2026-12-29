import { ForbiddenError, UnauthorizedError } from "@agenda-core/core";
import { hashSessionToken } from "@agenda-core/core/auth-server";
import {
  getActiveTenantUserById,
  getPublicTenantById,
  resolveAdminSessionByTokenHash
} from "@agenda-core/db";
import { cookies } from "next/headers";
import { getWebDb } from "./db";

export const ADMIN_SESSION_COOKIE_NAME = "agenda_admin_session";
export const ADMIN_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const MUTATION_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export interface AuthenticatedAdminContext {
  readonly sessionId: string;
  readonly expiresAt: Date;
  readonly user: {
    readonly id: string;
    readonly email: string;
    readonly displayName: string;
    readonly role: "owner" | "staff";
  };
  readonly tenant: {
    readonly id: string;
    readonly slug: string;
    readonly name: string;
    readonly timezone: string;
    readonly niche: "fitness" | "clinic";
  };
}

function extractCookieFromHeader(
  cookieHeader: string | null,
  cookieName: string
): string | null {
  if (!cookieHeader) {
    return null;
  }

  const segments = cookieHeader.split(";");
  for (const segment of segments) {
    const separatorIndex = segment.indexOf("=");
    if (separatorIndex <= 0) {
      continue;
    }

    const name = segment.slice(0, separatorIndex).trim();
    if (name !== cookieName) {
      continue;
    }

    const rawValue = segment.slice(separatorIndex + 1).trim();
    if (rawValue.length === 0) {
      return null;
    }

    try {
      return decodeURIComponent(rawValue);
    } catch {
      return rawValue;
    }
  }

  return null;
}

async function readRawSessionToken(request?: Request): Promise<string | null> {
  if (request) {
    return extractCookieFromHeader(
      request.headers.get("cookie"),
      ADMIN_SESSION_COOKIE_NAME
    );
  }

  const cookieStore = await cookies();
  const value = cookieStore.get(ADMIN_SESSION_COOKIE_NAME)?.value?.trim();
  return value && value.length > 0 ? value : null;
}

export async function getAuthenticatedAdminSession(
  request?: Request
): Promise<AuthenticatedAdminContext | null> {
  const rawToken = await readRawSessionToken(request);
  if (!rawToken) {
    return null;
  }

  const tokenHash = hashSessionToken(rawToken);
  const db = getWebDb();

  const resolvedSession = await resolveAdminSessionByTokenHash(db, tokenHash);
  if (
    !resolvedSession ||
    resolvedSession.expiresAt.getTime() <= Date.now()
  ) {
    return null;
  }

  const [user, tenant] = await Promise.all([
    getActiveTenantUserById(db, {
      tenantId: resolvedSession.tenantId,
      userId: resolvedSession.userId
    }),
    getPublicTenantById(db, resolvedSession.tenantId)
  ]);

  if (!user || !tenant) {
    return null;
  }

  return {
    sessionId: resolvedSession.sessionId,
    expiresAt: resolvedSession.expiresAt,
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
      niche: tenant.niche
    }
  };
}

export async function requireTenantAdminSession(
  slug: string,
  request?: Request
): Promise<AuthenticatedAdminContext> {
  const session = await getAuthenticatedAdminSession(request);
  if (!session) {
    throw new UnauthorizedError();
  }

  if (session.tenant.slug !== slug.trim()) {
    throw new ForbiddenError();
  }

  return session;
}

export function assertSameOriginIfPresent(request: Request): void {
  const method = request.method.toUpperCase();
  if (!MUTATION_METHODS.has(method)) {
    return;
  }

  const originHeader = request.headers.get("origin");
  if (originHeader === null) {
    return;
  }

  let parsedOrigin: string;
  let requestUrl: URL;
  try {
    parsedOrigin = new URL(originHeader).origin;
    requestUrl = new URL(request.url);
  } catch {
    throw new ForbiddenError("Solicitud rechazada por origen no válido.");
  }

  if (parsedOrigin === requestUrl.origin) {
    return;
  }

  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();
  const effectiveProtocol =
    forwardedProto && forwardedProto.length > 0
      ? `${forwardedProto.replace(/:$/u, "")}:`
      : requestUrl.protocol;

  const candidateHosts = [
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim(),
    request.headers.get("host")?.trim()
  ].filter((host): host is string => Boolean(host && host.length > 0));

  for (const host of candidateHosts) {
    try {
      const candidateOrigin = new URL(`${effectiveProtocol}//${host}`).origin;
      if (parsedOrigin === candidateOrigin) {
        return;
      }
    } catch {
      // Ignore malformed host header candidate and continue checking.
    }
  }

  throw new ForbiddenError("Solicitud rechazada por origen cruzado.");
}

export function buildAdminSessionCookie(
  rawToken: string,
  expiresAt: Date
): string {
  const maxAgeSeconds = Math.max(
    0,
    Math.floor((expiresAt.getTime() - Date.now()) / 1000)
  );
  const attributes = [
    `${ADMIN_SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax"
  ];

  if (process.env.NODE_ENV === "production") {
    attributes.push("Secure");
  }

  attributes.push(`Expires=${expiresAt.toUTCString()}`);
  attributes.push(`Max-Age=${maxAgeSeconds}`);

  return attributes.join("; ");
}

export function buildClearedAdminSessionCookie(): string {
  const attributes = [
    `${ADMIN_SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax"
  ];

  if (process.env.NODE_ENV === "production") {
    attributes.push("Secure");
  }

  attributes.push(`Expires=${new Date(0).toUTCString()}`);
  attributes.push("Max-Age=0");

  return attributes.join("; ");
}
