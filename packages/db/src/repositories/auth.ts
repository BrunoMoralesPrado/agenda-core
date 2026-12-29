import { TenantContextMissingError } from "@agenda-core/core";
import { and, eq, isNull } from "drizzle-orm";
import { sql } from "drizzle-orm";
import type { DbExecutor, DbTransaction } from "../client";
import {
  adminSessions,
  tenants,
  tenantUsers,
  type AdminSession,
  type AdminUserRole,
  type TenantUser
} from "../schema";
import { isDbTransaction, isValidUuid, withTenant } from "../tenant";
import type { PublicTenant } from "./bookings";

export interface CreateTenantUserInput {
  readonly id?: string;
  readonly tenantId: string;
  readonly email: string;
  readonly displayName: string;
  readonly role?: AdminUserRole;
  readonly passwordHash: string;
  readonly isActive?: boolean;
}

export interface FindTenantUserByEmailParams {
  readonly tenantId: string;
  readonly email: string;
}

export interface GetActiveTenantUserByIdParams {
  readonly tenantId: string;
  readonly userId: string;
}

export interface CreateAdminSessionInput {
  readonly id?: string;
  readonly tenantId: string;
  readonly userId: string;
  readonly tokenHash: string;
  readonly expiresAt: Date;
}

export interface ResolvedAdminSession {
  readonly sessionId: string;
  readonly tenantId: string;
  readonly userId: string;
  readonly expiresAt: Date;
}

export interface RevokeAdminSessionInput {
  readonly tenantId: string;
  readonly sessionId: string;
  readonly revokedAt?: Date;
}

function normalizeEmail(rawEmail: string): string {
  return typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : "";
}

function assertValidTenantId(tenantId: string): string {
  const normalized = typeof tenantId === "string" ? tenantId.trim() : "";
  if (normalized.length === 0 || !isValidUuid(normalized)) {
    throw new TenantContextMissingError(
      "Se requiere un tenantId UUID válido para ejecutar consultas con aislamiento multi-tenant."
    );
  }
  return normalized;
}

async function runInTenantScope<T>(
  executor: DbExecutor,
  tenantId: string,
  fn: (tx: DbTransaction, normalizedTenantId: string) => Promise<T>
): Promise<T> {
  const normalizedTenantId = assertValidTenantId(tenantId);
  if (isDbTransaction(executor)) {
    return fn(executor, normalizedTenantId);
  }
  return withTenant(executor, normalizedTenantId, (tx) =>
    fn(tx, normalizedTenantId)
  );
}

export async function createTenantUser(
  executor: DbExecutor,
  input: CreateTenantUserInput
): Promise<TenantUser> {
  const normalizedEmail = normalizeEmail(input.email);
  const normalizedDisplayName = input.displayName.trim();

  return runInTenantScope(
    executor,
    input.tenantId,
    async (tx, normalizedTenantId) => {
      const [created] = await tx
        .insert(tenantUsers)
        .values({
          ...(input.id ? { id: input.id } : {}),
          tenantId: normalizedTenantId,
          email: normalizedEmail,
          displayName: normalizedDisplayName,
          role: input.role ?? "owner",
          passwordHash: input.passwordHash,
          isActive: input.isActive ?? true
        })
        .returning();

      if (!created) {
        throw new Error("No se devolvió el usuario del tenant creado.");
      }

      return created;
    }
  );
}

export async function findTenantUserByEmail(
  executor: DbExecutor,
  params: FindTenantUserByEmailParams
): Promise<TenantUser | null> {
  const normalizedEmail = normalizeEmail(params.email);

  return runInTenantScope(
    executor,
    params.tenantId,
    async (tx, normalizedTenantId) => {
      if (normalizedEmail.length === 0) {
        return null;
      }

      const [user] = await tx
        .select()
        .from(tenantUsers)
        .where(
          and(
            eq(tenantUsers.tenantId, normalizedTenantId),
            eq(tenantUsers.email, normalizedEmail)
          )
        )
        .limit(1);

      return user ?? null;
    }
  );
}

export async function getActiveTenantUserById(
  executor: DbExecutor,
  params: GetActiveTenantUserByIdParams
): Promise<TenantUser | null> {
  const normalizedUserId =
    typeof params.userId === "string" ? params.userId.trim() : "";

  return runInTenantScope(
    executor,
    params.tenantId,
    async (tx, normalizedTenantId) => {
      if (normalizedUserId.length === 0 || !isValidUuid(normalizedUserId)) {
        return null;
      }

      const [user] = await tx
        .select()
        .from(tenantUsers)
        .where(
          and(
            eq(tenantUsers.tenantId, normalizedTenantId),
            eq(tenantUsers.id, normalizedUserId),
            eq(tenantUsers.isActive, true)
          )
        )
        .limit(1);

      return user ?? null;
    }
  );
}

export async function createAdminSession(
  executor: DbExecutor,
  input: CreateAdminSessionInput
): Promise<AdminSession> {
  return runInTenantScope(
    executor,
    input.tenantId,
    async (tx, normalizedTenantId) => {
      const [created] = await tx
        .insert(adminSessions)
        .values({
          ...(input.id ? { id: input.id } : {}),
          tenantId: normalizedTenantId,
          userId: input.userId.trim(),
          tokenHash: input.tokenHash.trim(),
          expiresAt: input.expiresAt
        })
        .returning();

      if (!created) {
        throw new Error("No se devolvió la sesión administrativa creada.");
      }

      return created;
    }
  );
}

export async function resolveAdminSessionByTokenHash(
  executor: DbExecutor,
  tokenHash: string
): Promise<ResolvedAdminSession | null> {
  const normalizedTokenHash =
    typeof tokenHash === "string" ? tokenHash.trim() : "";
  if (normalizedTokenHash.length === 0) {
    return null;
  }

  const result = await executor.execute(
    sql`SELECT session_id, tenant_id, user_id, expires_at FROM public.resolve_admin_session_by_token_hash(${normalizedTokenHash})`
  );

  const row = result.rows[0] as
    | {
        session_id?: string | null;
        tenant_id?: string | null;
        user_id?: string | null;
        expires_at?: Date | string | null;
      }
    | undefined;

  if (
    !row ||
    !row.session_id ||
    !row.tenant_id ||
    !row.user_id ||
    !row.expires_at
  ) {
    return null;
  }

  const expiresAt =
    row.expires_at instanceof Date
      ? row.expires_at
      : new Date(String(row.expires_at));

  if (Number.isNaN(expiresAt.getTime())) {
    return null;
  }

  return {
    sessionId: row.session_id,
    tenantId: row.tenant_id,
    userId: row.user_id,
    expiresAt
  };
}

export async function revokeAdminSession(
  executor: DbExecutor,
  input: RevokeAdminSessionInput
): Promise<boolean> {
  const normalizedSessionId =
    typeof input.sessionId === "string" ? input.sessionId.trim() : "";
  const effectiveRevokedAt = input.revokedAt ?? new Date();

  return runInTenantScope(
    executor,
    input.tenantId,
    async (tx, normalizedTenantId) => {
      if (
        normalizedSessionId.length === 0 ||
        !isValidUuid(normalizedSessionId)
      ) {
        return false;
      }

      const updated = await tx
        .update(adminSessions)
        .set({ revokedAt: effectiveRevokedAt })
        .where(
          and(
            eq(adminSessions.tenantId, normalizedTenantId),
            eq(adminSessions.id, normalizedSessionId),
            isNull(adminSessions.revokedAt)
          )
        )
        .returning({ id: adminSessions.id });

      return updated.length > 0;
    }
  );
}

export async function getPublicTenantById(
  executor: DbExecutor,
  tenantId: string
): Promise<PublicTenant | null> {
  const normalizedId = typeof tenantId === "string" ? tenantId.trim() : "";
  if (normalizedId.length === 0 || !isValidUuid(normalizedId)) {
    return null;
  }

  const [tenant] = await executor
    .select({
      id: tenants.id,
      slug: tenants.slug,
      name: tenants.name,
      timezone: tenants.timezone,
      niche: tenants.niche,
      themeId: tenants.themeId,
      colorMode: tenants.colorMode
    })
    .from(tenants)
    .where(eq(tenants.id, normalizedId))
    .limit(1);

  return tenant ?? null;
}
