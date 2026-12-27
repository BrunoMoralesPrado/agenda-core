import {
  TenantContextMissingError,
  type BookingStatus
} from "@agenda-core/core";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { DbExecutor, DbTransaction } from "../client";
import {
  bookings,
  tenantWhatsappConfigs,
  whatsappMessages,
  type Booking,
  type TenantWhatsappConfig,
  type WhatsappMessage,
  type WhatsappMessageChannel,
  type WhatsappMessageStatus
} from "../schema";
import { isDbTransaction, isValidUuid, withTenant } from "../tenant";

export interface ReserveTenantWhatsAppQuotaParams {
  readonly tenantId: string;
  readonly todayUtcDate?: string;
}

export interface ReserveTenantWhatsAppQuotaResult {
  readonly allowed: boolean;
  readonly config: TenantWhatsappConfig | null;
}

export interface UpsertTenantWhatsAppConfigInput {
  readonly tenantId: string;
  readonly phoneNumberId?: string | null;
  readonly displayPhoneE164?: string | null;
  readonly fallbackEmail?: string | null;
  readonly isVerified?: boolean;
  readonly dailyQuotaLimit?: number;
  readonly dailySentCount?: number;
  readonly quotaWindowDate?: string;
}

export interface RecordInboundWhatsAppMessageInput {
  readonly id?: string;
  readonly tenantId: string;
  readonly bookingId?: string | null;
  readonly wamid?: string | null;
  readonly channel?: WhatsappMessageChannel;
  readonly recipientPhone: string;
  readonly bodyPreview: string;
  readonly status?: WhatsappMessageStatus;
  readonly providerResponse?: Record<string, unknown> | null;
}

export interface RecordInboundWhatsAppMessageResult {
  readonly inserted: boolean;
  readonly message: WhatsappMessage | null;
}

export interface RecordOutboundWhatsAppMessageInput {
  readonly id?: string;
  readonly tenantId: string;
  readonly bookingId?: string | null;
  readonly wamid?: string | null;
  readonly channel: WhatsappMessageChannel;
  readonly recipientPhone: string;
  readonly bodyPreview: string;
  readonly status: WhatsappMessageStatus;
  readonly fallbackUrl?: string | null;
  readonly providerResponse?: Record<string, unknown> | null;
}

export interface FindLatestBookingByCustomerPhoneParams {
  readonly tenantId: string;
  readonly customerPhone: string;
  readonly statuses?: readonly BookingStatus[];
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

export async function resolveTenantIdByWhatsAppPhoneNumberId(
  executor: DbExecutor,
  phoneNumberId: string
): Promise<string | null> {
  const normalized =
    typeof phoneNumberId === "string" ? phoneNumberId.trim() : "";
  if (normalized.length === 0) {
    return null;
  }

  const result = await executor.execute(
    sql`SELECT public.resolve_tenant_by_whatsapp_phone_number_id(${normalized}) AS tenant_id`
  );
  const row = result.rows[0] as { tenant_id?: string | null } | undefined;
  return row?.tenant_id ?? null;
}

export async function getTenantWhatsAppConfig(
  executor: DbExecutor,
  tenantId: string
): Promise<TenantWhatsappConfig | null> {
  return runInTenantScope(
    executor,
    tenantId,
    async (tx, normalizedTenantId) => {
      const [config] = await tx
        .select()
        .from(tenantWhatsappConfigs)
        .where(eq(tenantWhatsappConfigs.tenantId, normalizedTenantId))
        .limit(1);

      return config ?? null;
    }
  );
}

export async function upsertTenantWhatsAppConfig(
  executor: DbExecutor,
  input: UpsertTenantWhatsAppConfigInput
): Promise<TenantWhatsappConfig> {
  return runInTenantScope(
    executor,
    input.tenantId,
    async (tx, normalizedTenantId) => {
      const now = new Date();
      const todayUtc = now.toISOString().slice(0, 10);

      const [config] = await tx
        .insert(tenantWhatsappConfigs)
        .values({
          tenantId: normalizedTenantId,
          phoneNumberId: input.phoneNumberId ?? null,
          displayPhoneE164: input.displayPhoneE164 ?? null,
          fallbackEmail: input.fallbackEmail ?? null,
          isVerified: input.isVerified ?? false,
          dailyQuotaLimit: input.dailyQuotaLimit ?? 100,
          dailySentCount: input.dailySentCount ?? 0,
          quotaWindowDate: input.quotaWindowDate ?? todayUtc,
          updatedAt: now
        })
        .onConflictDoUpdate({
          target: tenantWhatsappConfigs.tenantId,
          set: {
            ...(input.phoneNumberId !== undefined
              ? { phoneNumberId: input.phoneNumberId }
              : {}),
            ...(input.displayPhoneE164 !== undefined
              ? { displayPhoneE164: input.displayPhoneE164 }
              : {}),
            ...(input.fallbackEmail !== undefined
              ? { fallbackEmail: input.fallbackEmail }
              : {}),
            ...(input.isVerified !== undefined
              ? { isVerified: input.isVerified }
              : {}),
            ...(input.dailyQuotaLimit !== undefined
              ? { dailyQuotaLimit: input.dailyQuotaLimit }
              : {}),
            ...(input.dailySentCount !== undefined
              ? { dailySentCount: input.dailySentCount }
              : {}),
            ...(input.quotaWindowDate !== undefined
              ? { quotaWindowDate: input.quotaWindowDate }
              : {}),
            updatedAt: now
          }
        })
        .returning();

      if (!config) {
        throw new Error(
          "No se devolvió la configuración de WhatsApp del tenant."
        );
      }

      return config;
    }
  );
}

export async function reserveTenantWhatsAppQuota(
  executor: DbExecutor,
  params: ReserveTenantWhatsAppQuotaParams
): Promise<ReserveTenantWhatsAppQuotaResult> {
  const todayUtcDate =
    params.todayUtcDate?.trim() || new Date().toISOString().slice(0, 10);

  return runInTenantScope(
    executor,
    params.tenantId,
    async (tx, normalizedTenantId) => {
      const now = new Date();
      const [updated] = await tx
        .update(tenantWhatsappConfigs)
        .set({
          dailySentCount: sql`CASE WHEN ${tenantWhatsappConfigs.quotaWindowDate} < ${todayUtcDate} THEN 1 ELSE ${tenantWhatsappConfigs.dailySentCount} + 1 END`,
          quotaWindowDate: sql`CASE WHEN ${tenantWhatsappConfigs.quotaWindowDate} < ${todayUtcDate} THEN ${todayUtcDate} ELSE ${tenantWhatsappConfigs.quotaWindowDate} END`,
          updatedAt: now
        })
        .where(
          and(
            eq(tenantWhatsappConfigs.tenantId, normalizedTenantId),
            sql`(
              (${tenantWhatsappConfigs.quotaWindowDate} < ${todayUtcDate} AND ${tenantWhatsappConfigs.dailyQuotaLimit} > 0)
              OR
              (${tenantWhatsappConfigs.quotaWindowDate} = ${todayUtcDate} AND ${tenantWhatsappConfigs.dailySentCount} < ${tenantWhatsappConfigs.dailyQuotaLimit})
            )`
          )
        )
        .returning();

      if (updated) {
        return { allowed: true, config: updated };
      }

      // If quota_limit is 0 and window rolled forward, advance window date with daily_sent_count = 0
      const [rolledZeroLimit] = await tx
        .update(tenantWhatsappConfigs)
        .set({
          dailySentCount: 0,
          quotaWindowDate: todayUtcDate,
          updatedAt: now
        })
        .where(
          and(
            eq(tenantWhatsappConfigs.tenantId, normalizedTenantId),
            sql`${tenantWhatsappConfigs.quotaWindowDate} < ${todayUtcDate} AND ${tenantWhatsappConfigs.dailyQuotaLimit} = 0`
          )
        )
        .returning();

      if (rolledZeroLimit) {
        return { allowed: false, config: rolledZeroLimit };
      }

      const [existing] = await tx
        .select()
        .from(tenantWhatsappConfigs)
        .where(eq(tenantWhatsappConfigs.tenantId, normalizedTenantId))
        .limit(1);

      return { allowed: false, config: existing ?? null };
    }
  );
}

export async function recordInboundWhatsAppMessageIdempotent(
  executor: DbExecutor,
  input: RecordInboundWhatsAppMessageInput
): Promise<RecordInboundWhatsAppMessageResult> {
  return runInTenantScope(
    executor,
    input.tenantId,
    async (tx, normalizedTenantId) => {
      const normalizedWamid =
        typeof input.wamid === "string" && input.wamid.trim().length > 0
          ? input.wamid.trim()
          : null;

      const [insertedRow] = await tx
        .insert(whatsappMessages)
        .values({
          ...(input.id ? { id: input.id } : {}),
          tenantId: normalizedTenantId,
          bookingId: input.bookingId ?? null,
          wamid: normalizedWamid,
          direction: "inbound",
          channel: input.channel ?? "whatsapp_cloud",
          recipientPhone: input.recipientPhone.trim(),
          bodyPreview: input.bodyPreview,
          status: input.status ?? "received",
          fallbackUrl: null,
          providerResponse: input.providerResponse ?? null
        })
        .onConflictDoNothing({
          target: [whatsappMessages.tenantId, whatsappMessages.wamid],
          where: sql`${whatsappMessages.wamid} IS NOT NULL`
        })
        .returning();

      return {
        inserted: Boolean(insertedRow),
        message: insertedRow ?? null
      };
    }
  );
}

export async function recordOutboundWhatsAppMessage(
  executor: DbExecutor,
  input: RecordOutboundWhatsAppMessageInput
): Promise<WhatsappMessage> {
  return runInTenantScope(
    executor,
    input.tenantId,
    async (tx, normalizedTenantId) => {
      const normalizedWamid =
        typeof input.wamid === "string" && input.wamid.trim().length > 0
          ? input.wamid.trim()
          : null;

      const [created] = await tx
        .insert(whatsappMessages)
        .values({
          ...(input.id ? { id: input.id } : {}),
          tenantId: normalizedTenantId,
          bookingId: input.bookingId ?? null,
          wamid: normalizedWamid,
          direction: "outbound",
          channel: input.channel,
          recipientPhone: input.recipientPhone.trim(),
          bodyPreview: input.bodyPreview,
          status: input.status,
          fallbackUrl: input.fallbackUrl ?? null,
          providerResponse: input.providerResponse ?? null
        })
        .returning();

      if (!created) {
        throw new Error(
          "No se devolvió el registro de mensaje saliente de WhatsApp."
        );
      }

      return created;
    }
  );
}

export async function findLatestBookingByCustomerPhone(
  executor: DbExecutor,
  params: FindLatestBookingByCustomerPhoneParams
): Promise<Booking | null> {
  const normalizedPhone = params.customerPhone.trim();
  const statuses: readonly BookingStatus[] = params.statuses ?? [
    "pending",
    "confirmed"
  ];

  return runInTenantScope(
    executor,
    params.tenantId,
    async (tx, normalizedTenantId) => {
      if (normalizedPhone.length === 0 || statuses.length === 0) {
        return null;
      }

      const [booking] = await tx
        .select()
        .from(bookings)
        .where(
          and(
            eq(bookings.tenantId, normalizedTenantId),
            eq(bookings.customerPhone, normalizedPhone),
            inArray(bookings.status, [...statuses])
          )
        )
        .orderBy(
          sql`CASE WHEN upper(${bookings.timeSlot}) >= now() THEN 0 ELSE 1 END ASC`,
          sql`CASE WHEN upper(${bookings.timeSlot}) >= now() THEN EXTRACT(EPOCH FROM lower(${bookings.timeSlot})) ELSE NULL END ASC NULLS LAST`,
          sql`upper(${bookings.timeSlot}) DESC`,
          sql`${bookings.createdAt} DESC`
        )
        .limit(1);

      return booking ?? null;
    }
  );
}
