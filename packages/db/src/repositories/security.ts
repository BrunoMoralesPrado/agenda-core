import {
  DomainError,
  TenantContextMissingError,
  type TenantNiche
} from "@agenda-core/core";
import { and, eq, isNull, sql } from "drizzle-orm";
import type { DbExecutor, DbTransaction } from "../client";
import {
  adminSessions,
  DB_COLOR_MODES,
  DB_THEME_IDS,
  legalConsents,
  type DbColorMode,
  type DbThemeId,
  type LegalConsent,
  type LegalConsentScope
} from "../schema";
import { isDbTransaction, isValidUuid, withTenant } from "../tenant";

export interface ConsumeRateLimitParams {
  readonly bucketKey: string;
  readonly maxHits: number;
  readonly windowSeconds: number;
}

export interface ConsumeRateLimitResult {
  readonly allowed: boolean;
  readonly remaining: number;
  readonly retryAfterSeconds: number;
}

export interface RegisterTenantAccountInput {
  readonly slug: string;
  readonly businessName: string;
  readonly niche: TenantNiche;
  readonly timezone?: string;
  readonly themeId?: DbThemeId;
  readonly colorMode?: DbColorMode;
  readonly email: string;
  readonly displayName: string;
  readonly passwordHash: string;
  readonly legalVersion: string;
  readonly ipHash?: string | null;
  readonly userAgentPreview?: string | null;
}

export interface RegisterTenantAccountResult {
  readonly tenantId: string;
  readonly userId: string;
}

export interface RecordLegalConsentInput {
  readonly id?: string;
  readonly tenantId: string;
  readonly userId?: string | null;
  readonly consentScope: LegalConsentScope;
  readonly legalVersion: string;
  readonly termsAcceptedAt?: Date;
  readonly privacyAcceptedAt?: Date;
  readonly ipHash?: string | null;
  readonly userAgentPreview?: string | null;
}

export interface UpdateTenantAppearanceInput {
  readonly tenantId: string;
  readonly themeId: DbThemeId;
  readonly colorMode: DbColorMode;
}

export interface RevokeAllUserSessionsInput {
  readonly tenantId: string;
  readonly userId: string;
  readonly revokedAt?: Date;
}

function normalizeString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function assertValidTenantId(tenantId: string): string {
  const normalized = normalizeString(tenantId);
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

export async function consumeRateLimit(
  executor: DbExecutor,
  params: ConsumeRateLimitParams
): Promise<ConsumeRateLimitResult> {
  const normalizedKey = normalizeString(params.bucketKey);
  if (normalizedKey.length === 0) {
    throw new DomainError(
      "Se requiere una clave de límite de frecuencia válida.",
      "INVALID_RATE_LIMIT_KEY",
      400
    );
  }

  if (!Number.isInteger(params.maxHits) || params.maxHits <= 0) {
    throw new DomainError(
      "El número máximo de intentos permitidos debe ser un entero positivo.",
      "INVALID_RATE_LIMIT_CONFIG",
      400
    );
  }

  if (!Number.isInteger(params.windowSeconds) || params.windowSeconds <= 0) {
    throw new DomainError(
      "La ventana del límite de frecuencia debe ser un entero positivo en segundos.",
      "INVALID_RATE_LIMIT_CONFIG",
      400
    );
  }

  const result = await executor.execute(
    sql`SELECT allowed, remaining, retry_after_seconds FROM public.consume_rate_limit(${normalizedKey}, ${params.maxHits}, ${params.windowSeconds})`
  );

  const row = result.rows[0] as
    | {
        allowed?: boolean | null;
        remaining?: number | string | null;
        retry_after_seconds?: number | string | null;
      }
    | undefined;

  if (!row) {
    throw new Error("No se obtuvo respuesta del control de frecuencia.");
  }

  return {
    allowed: Boolean(row.allowed),
    remaining: Math.max(0, Number(row.remaining ?? 0)),
    retryAfterSeconds: Math.max(0, Number(row.retry_after_seconds ?? 0))
  };
}

export async function registerTenantAccount(
  executor: DbExecutor,
  input: RegisterTenantAccountInput
): Promise<RegisterTenantAccountResult> {
  const normalizedSlug = normalizeString(input.slug).toLowerCase();
  const normalizedBusinessName = normalizeString(input.businessName);
  const normalizedTimezone =
    normalizeString(input.timezone) || "America/Mexico_City";
  const effectiveThemeId: DbThemeId = input.themeId ?? "lino-salvia";
  const effectiveColorMode: DbColorMode = input.colorMode ?? "light";
  const normalizedEmail = normalizeString(input.email).toLowerCase();
  const normalizedDisplayName = normalizeString(input.displayName);
  const normalizedPasswordHash = normalizeString(input.passwordHash);
  const normalizedLegalVersion = normalizeString(input.legalVersion);
  const normalizedIpHash =
    input.ipHash !== undefined && input.ipHash !== null
      ? normalizeString(input.ipHash) || null
      : null;
  const normalizedUserAgentPreview =
    input.userAgentPreview !== undefined && input.userAgentPreview !== null
      ? normalizeString(input.userAgentPreview).slice(0, 256) || null
      : null;

  const result = await executor.execute(
    sql`SELECT tenant_id, user_id FROM public.register_tenant_account(${normalizedSlug}, ${normalizedBusinessName}, ${input.niche}, ${normalizedTimezone}, ${effectiveThemeId}, ${effectiveColorMode}, ${normalizedEmail}, ${normalizedDisplayName}, ${normalizedPasswordHash}, ${normalizedLegalVersion}, ${normalizedIpHash}, ${normalizedUserAgentPreview})`
  );

  const row = result.rows[0] as
    | {
        tenant_id?: string | null;
        user_id?: string | null;
      }
    | undefined;

  if (!row || !row.tenant_id || !row.user_id) {
    throw new Error("No se devolvió la cuenta del negocio registrada.");
  }

  return {
    tenantId: row.tenant_id,
    userId: row.user_id
  };
}

export async function recordLegalConsent(
  executor: DbExecutor,
  input: RecordLegalConsentInput
): Promise<LegalConsent> {
  const normalizedLegalVersion = normalizeString(input.legalVersion);
  if (normalizedLegalVersion.length === 0) {
    throw new DomainError(
      "Se requiere indicar la versión legal aceptada.",
      "INVALID_LEGAL_VERSION",
      400
    );
  }

  const normalizedUserId =
    input.userId !== undefined && input.userId !== null
      ? normalizeString(input.userId) || null
      : null;

  const now = new Date();
  const termsAcceptedAt = input.termsAcceptedAt ?? now;
  const privacyAcceptedAt = input.privacyAcceptedAt ?? now;
  const ipHash =
    input.ipHash !== undefined && input.ipHash !== null
      ? normalizeString(input.ipHash) || null
      : null;
  const userAgentPreview =
    input.userAgentPreview !== undefined && input.userAgentPreview !== null
      ? normalizeString(input.userAgentPreview).slice(0, 256) || null
      : null;

  return runInTenantScope(
    executor,
    input.tenantId,
    async (tx, normalizedTenantId) => {
      const [created] = await tx
        .insert(legalConsents)
        .values({
          ...(input.id ? { id: input.id } : {}),
          tenantId: normalizedTenantId,
          userId: normalizedUserId,
          consentScope: input.consentScope,
          legalVersion: normalizedLegalVersion,
          termsAcceptedAt,
          privacyAcceptedAt,
          ipHash,
          userAgentPreview
        })
        .returning();

      if (!created) {
        throw new Error(
          "No se devolvió el registro de consentimiento legal creado."
        );
      }

      return created;
    }
  );
}

export async function updateTenantAppearance(
  executor: DbExecutor,
  input: UpdateTenantAppearanceInput
): Promise<boolean> {
  if (!(DB_THEME_IDS as readonly string[]).includes(input.themeId)) {
    throw new DomainError(
      "El tema visual seleccionado no es válido.",
      "INVALID_THEME_ID",
      400
    );
  }

  if (!(DB_COLOR_MODES as readonly string[]).includes(input.colorMode)) {
    throw new DomainError(
      "El modo de color seleccionado no es válido.",
      "INVALID_COLOR_MODE",
      400
    );
  }

  return runInTenantScope(
    executor,
    input.tenantId,
    async (tx, normalizedTenantId) => {
      const result = await tx.execute(
        sql`SELECT public.update_tenant_appearance(${normalizedTenantId}::uuid, ${input.themeId}, ${input.colorMode}) AS updated`
      );

      const row = result.rows[0] as { updated?: boolean | null } | undefined;
      return Boolean(row?.updated);
    }
  );
}

export async function revokeAllUserSessions(
  executor: DbExecutor,
  input: RevokeAllUserSessionsInput
): Promise<number> {
  const normalizedUserId = normalizeString(input.userId);
  const effectiveRevokedAt = input.revokedAt ?? new Date();

  return runInTenantScope(
    executor,
    input.tenantId,
    async (tx, normalizedTenantId) => {
      if (normalizedUserId.length === 0 || !isValidUuid(normalizedUserId)) {
        return 0;
      }

      const updated = await tx
        .update(adminSessions)
        .set({ revokedAt: effectiveRevokedAt })
        .where(
          and(
            eq(adminSessions.tenantId, normalizedTenantId),
            eq(adminSessions.userId, normalizedUserId),
            isNull(adminSessions.revokedAt)
          )
        )
        .returning({ id: adminSessions.id });

      return updated.length;
    }
  );
}
