import {
  BookingConflictError,
  DomainError,
  ResourceNotFoundError,
  TenantContextMissingError,
  type BookingStatus,
  type ServiceMode,
  type TenantNiche,
  type TimeSlot
} from "@agenda-core/core";
import { and, asc, eq, inArray, isNull, lte, or, sql } from "drizzle-orm";
import type { DbExecutor, DbTransaction } from "../client";
import {
  bookings,
  groupSessions,
  outboxEvents,
  services,
  tenants,
  type Booking,
  type DbColorMode,
  type DbThemeId,
  type NewOutboxEvent
} from "../schema";
import { isDbTransaction, isValidUuid, withTenant } from "../tenant";
import { serializeTstzRange } from "../types/tstzrange";

const PG_EXCLUSION_VIOLATION = "23P01";
const DEFAULT_PENDING_EXPIRATION_MS = 30 * 60_000;
const REMINDER_24H_OFFSET_MS = 24 * 60 * 60_000;
const REMINDER_2H_OFFSET_MS = 2 * 60 * 60_000;

export const GROUP_CAPACITY_EXHAUSTED_MESSAGE =
  "Esta clase grupal ya alcanzó su cupo máximo. Elige otro horario libre.";

export function getPgErrorCode(error: unknown): string | undefined {
  let current: unknown = error;
  for (
    let depth = 0;
    depth < 5 && current !== null && typeof current === "object";
    depth += 1
  ) {
    if ("code" in current && typeof current.code === "string") {
      return current.code;
    }
    current = "cause" in current ? current.cause : undefined;
  }
  return undefined;
}

export interface CreateBookingInput {
  readonly id?: string;
  readonly tenantId: string;
  readonly resourceId: string;
  readonly serviceId: string;
  readonly timeSlot: TimeSlot;
  readonly mode?: ServiceMode;
  readonly status?: BookingStatus;
  readonly customerName: string;
  readonly customerPhone: string;
  readonly generalNote?: string | null;
  readonly expiresAt?: Date | null;
  readonly enqueueOutbox?: boolean;
  readonly now?: Date;
}

export interface CancelBookingInput {
  readonly tenantId: string;
  readonly bookingId: string;
}

export interface ConfirmBookingInput {
  readonly tenantId: string;
  readonly bookingId: string;
}

export interface ExpirePendingBookingInput {
  readonly tenantId: string;
  readonly bookingId: string;
  readonly now?: Date;
}

export interface ExpirePendingBookingResult {
  readonly booking: Booking | null;
  readonly transitioned: boolean;
}

export interface GetBookingByIdInput {
  readonly tenantId: string;
  readonly bookingId: string;
}

export interface PublicTenant {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly timezone: string;
  readonly niche: TenantNiche;
  readonly themeId: DbThemeId;
  readonly colorMode: DbColorMode;
}

function assertValidTenantUuid(tenantId: string): string {
  const normalized = typeof tenantId === "string" ? tenantId.trim() : "";
  if (normalized.length === 0 || !isValidUuid(normalized)) {
    throw new TenantContextMissingError(
      "Se requiere un tenantId UUID válido para ejecutar consultas con aislamiento multi-tenant."
    );
  }
  return normalized;
}

async function runInTenantTx<T>(
  executor: DbExecutor,
  tenantId: string,
  fn: (tx: DbExecutor, normalizedTenantId: string) => Promise<T>
): Promise<T> {
  const normalizedTenantId = assertValidTenantUuid(tenantId);
  if (isDbTransaction(executor)) {
    return fn(executor, normalizedTenantId);
  }
  return withTenant(executor, normalizedTenantId, (tx) =>
    fn(tx, normalizedTenantId)
  );
}

export async function createBooking(
  executor: DbExecutor,
  input: CreateBookingInput
): Promise<Booking> {
  const serializedSlot = serializeTstzRange(input.timeSlot);

  const insertBooking = async (tx: DbExecutor): Promise<Booking> => {
    const mode: ServiceMode = input.mode ?? "one_to_one";
    const status: BookingStatus = input.status ?? "pending";
    const now = input.now ?? new Date();

    // Serialize both 1:1 and group bookings per (tenantId, resourceId) inside the transaction
    // to prevent cross-mode race conditions and cyclic GiST ShareLock deadlocks (40P01).
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(${input.tenantId}), hashtext(${input.resourceId}))`
    );

    let groupSessionId: string | null = null;

    if (mode === "one_to_one") {
      const overlappingGroupSessions = await tx
        .select({ id: groupSessions.id })
        .from(groupSessions)
        .where(
          and(
            eq(groupSessions.tenantId, input.tenantId),
            eq(groupSessions.resourceId, input.resourceId),
            sql`${groupSessions.bookedCount} > 0`,
            sql`${groupSessions.timeSlot} && tstzrange(${input.timeSlot.start.toISOString()}::timestamptz, ${input.timeSlot.end.toISOString()}::timestamptz, '[)')`
          )
        )
        .limit(1);

      if (overlappingGroupSessions.length > 0) {
        throw new BookingConflictError();
      }
    } else {
      const [service] = await tx
        .select({
          id: services.id,
          mode: services.mode,
          capacity: services.capacity
        })
        .from(services)
        .where(
          and(
            eq(services.tenantId, input.tenantId),
            eq(services.id, input.serviceId)
          )
        )
        .limit(1);

      if (!service) {
        throw new ResourceNotFoundError(
          "No encontramos el servicio solicitado."
        );
      }

      if (service.mode !== "group" || service.capacity <= 1) {
        throw new DomainError(
          "El servicio seleccionado no admite reservas grupales.",
          "INVALID_SERVICE_MODE",
          400
        );
      }

      const overlappingOneToOne = await tx
        .select({ id: bookings.id })
        .from(bookings)
        .where(
          and(
            eq(bookings.tenantId, input.tenantId),
            eq(bookings.resourceId, input.resourceId),
            eq(bookings.mode, "one_to_one"),
            inArray(bookings.status, ["pending", "confirmed"]),
            sql`${bookings.timeSlot} && tstzrange(${input.timeSlot.start.toISOString()}::timestamptz, ${input.timeSlot.end.toISOString()}::timestamptz, '[)')`
          )
        )
        .limit(1);

      if (overlappingOneToOne.length > 0) {
        throw new BookingConflictError();
      }

      const overlappingOtherGroupSession = await tx
        .select({ id: groupSessions.id })
        .from(groupSessions)
        .where(
          and(
            eq(groupSessions.tenantId, input.tenantId),
            eq(groupSessions.resourceId, input.resourceId),
            sql`${groupSessions.bookedCount} > 0`,
            sql`${groupSessions.timeSlot} && tstzrange(${input.timeSlot.start.toISOString()}::timestamptz, ${input.timeSlot.end.toISOString()}::timestamptz, '[)')`,
            sql`NOT (${groupSessions.serviceId} = ${input.serviceId}::uuid AND ${groupSessions.timeSlot} = ${serializedSlot}::tstzrange)`
          )
        )
        .limit(1);

      if (overlappingOtherGroupSession.length > 0) {
        throw new BookingConflictError();
      }

      await tx
        .insert(groupSessions)
        .values({
          tenantId: input.tenantId,
          resourceId: input.resourceId,
          serviceId: input.serviceId,
          timeSlot: input.timeSlot,
          capacity: service.capacity,
          bookedCount: 0
        })
        .onConflictDoNothing({
          target: [
            groupSessions.tenantId,
            groupSessions.resourceId,
            groupSessions.serviceId,
            groupSessions.timeSlot
          ]
        });

      const [session] = await tx
        .update(groupSessions)
        .set({
          bookedCount: sql`${groupSessions.bookedCount} + 1`
        })
        .where(
          and(
            eq(groupSessions.tenantId, input.tenantId),
            eq(groupSessions.resourceId, input.resourceId),
            eq(groupSessions.serviceId, input.serviceId),
            sql`${groupSessions.timeSlot} = ${serializedSlot}::tstzrange`,
            sql`${groupSessions.bookedCount} < ${groupSessions.capacity}`
          )
        )
        .returning();

      if (!session) {
        throw new BookingConflictError(GROUP_CAPACITY_EXHAUSTED_MESSAGE);
      }

      groupSessionId = session.id;
    }

    const resolvedExpiresAt =
      input.expiresAt !== undefined
        ? input.expiresAt
        : status === "pending"
          ? new Date(
              Math.min(
                now.getTime() + DEFAULT_PENDING_EXPIRATION_MS,
                Math.max(now.getTime(), input.timeSlot.start.getTime())
              )
            )
          : null;

    const [created] = await tx
      .insert(bookings)
      .values({
        ...(input.id ? { id: input.id } : {}),
        tenantId: input.tenantId,
        resourceId: input.resourceId,
        serviceId: input.serviceId,
        mode,
        timeSlot: input.timeSlot,
        status,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        generalNote: input.generalNote ?? null,
        expiresAt: resolvedExpiresAt,
        groupSessionId
      })
      .returning();

    if (!created) {
      throw new Error("No se devolvió el registro de reserva creado.");
    }

    if (input.enqueueOutbox !== false) {
      const basePayload: Record<string, unknown> = {
        bookingId: created.id,
        tenantId: created.tenantId,
        resourceId: created.resourceId,
        serviceId: created.serviceId,
        customerName: created.customerName,
        customerPhone: created.customerPhone,
        startAt: created.timeSlot.start.toISOString(),
        endAt: created.timeSlot.end.toISOString(),
        mode: created.mode
      };

      const eventsToInsert: NewOutboxEvent[] = [
        {
          tenantId: created.tenantId,
          bookingId: created.id,
          eventType: "whatsapp_booking_confirmation",
          payload: basePayload,
          status: "pending",
          runAt: now
        }
      ];

      if (status === "pending" && resolvedExpiresAt) {
        eventsToInsert.push({
          tenantId: created.tenantId,
          bookingId: created.id,
          eventType: "booking_expire_pending",
          payload: {
            ...basePayload,
            expiresAt: resolvedExpiresAt.toISOString()
          },
          status: "pending",
          runAt: resolvedExpiresAt
        });
      }

      const reminder24hAt = new Date(
        created.timeSlot.start.getTime() - REMINDER_24H_OFFSET_MS
      );
      if (reminder24hAt.getTime() > now.getTime()) {
        eventsToInsert.push({
          tenantId: created.tenantId,
          bookingId: created.id,
          eventType: "booking_reminder_24h",
          payload: basePayload,
          status: "pending",
          runAt: reminder24hAt
        });
      }

      const reminder2hAt = new Date(
        created.timeSlot.start.getTime() - REMINDER_2H_OFFSET_MS
      );
      if (reminder2hAt.getTime() > now.getTime()) {
        eventsToInsert.push({
          tenantId: created.tenantId,
          bookingId: created.id,
          eventType: "booking_reminder_2h",
          payload: basePayload,
          status: "pending",
          runAt: reminder2hAt
        });
      }

      await tx.insert(outboxEvents).values(eventsToInsert).onConflictDoNothing({
        target: [
          outboxEvents.tenantId,
          outboxEvents.bookingId,
          outboxEvents.eventType
        ]
      });
    }

    return created;
  };

  try {
    if (isDbTransaction(executor)) {
      return await insertBooking(executor);
    }

    return await withTenant(executor, input.tenantId, (tx) => insertBooking(tx));
  } catch (error: unknown) {
    if (getPgErrorCode(error) === PG_EXCLUSION_VIOLATION) {
      throw new BookingConflictError(undefined, { cause: error });
    }
    throw error;
  }
}

async function applyPostCancelEffects(
  tx: DbExecutor,
  transitionedBooking: Booking
): Promise<void> {
  if (transitionedBooking.groupSessionId !== null) {
    await tx
      .update(groupSessions)
      .set({
        bookedCount: sql`GREATEST(${groupSessions.bookedCount} - 1, 0)`
      })
      .where(
        and(
          eq(groupSessions.tenantId, transitionedBooking.tenantId),
          eq(groupSessions.id, transitionedBooking.groupSessionId)
        )
      );
  }

  await tx
    .update(outboxEvents)
    .set({ status: "cancelled" })
    .where(
      and(
        eq(outboxEvents.tenantId, transitionedBooking.tenantId),
        eq(outboxEvents.bookingId, transitionedBooking.id),
        eq(outboxEvents.status, "pending")
      )
    );
}

export async function cancelBooking(
  executor: DbExecutor,
  input: CancelBookingInput
): Promise<Booking | null>;
export async function cancelBooking(
  tx: DbTransaction,
  bookingId: string
): Promise<Booking | null>;
export async function cancelBooking(
  executor: DbExecutor,
  tenantId: string,
  bookingId: string
): Promise<Booking | null>;
export async function cancelBooking(
  executor: DbExecutor,
  second: CancelBookingInput | string,
  third?: string
): Promise<Booking | null> {
  if (typeof second === "string" && third === undefined) {
    const bookingId = second.trim();
    if (!isValidUuid(bookingId)) {
      return null;
    }

    const [updated] = await executor
      .update(bookings)
      .set({ status: "cancelled" })
      .where(
        and(
          eq(bookings.id, bookingId),
          inArray(bookings.status, ["pending", "confirmed"])
        )
      )
      .returning();

    if (updated) {
      await applyPostCancelEffects(executor, updated);
      return updated;
    }

    const [existing] = await executor
      .select()
      .from(bookings)
      .where(eq(bookings.id, bookingId))
      .limit(1);

    return existing ?? null;
  }

  const tenantId = typeof second === "string" ? second : second.tenantId;
  const rawBookingId =
    typeof second === "string" ? (third ?? "") : second.bookingId;
  const bookingId = rawBookingId.trim();

  return runInTenantTx(executor, tenantId, async (tx, normalizedTenantId) => {
    if (!isValidUuid(bookingId)) {
      return null;
    }

    const [updated] = await tx
      .update(bookings)
      .set({ status: "cancelled" })
      .where(
        and(
          eq(bookings.tenantId, normalizedTenantId),
          eq(bookings.id, bookingId),
          inArray(bookings.status, ["pending", "confirmed"])
        )
      )
      .returning();

    if (updated) {
      await applyPostCancelEffects(tx, updated);
      return updated;
    }

    const [existing] = await tx
      .select()
      .from(bookings)
      .where(
        and(
          eq(bookings.tenantId, normalizedTenantId),
          eq(bookings.id, bookingId)
        )
      )
      .limit(1);

    return existing ?? null;
  });
}

export async function confirmBooking(
  executor: DbExecutor,
  input: ConfirmBookingInput
): Promise<Booking | null> {
  const bookingId = input.bookingId.trim();

  return runInTenantTx(
    executor,
    input.tenantId,
    async (tx, normalizedTenantId) => {
      if (!isValidUuid(bookingId)) {
        return null;
      }

      const [updated] = await tx
        .update(bookings)
        .set({ status: "confirmed" })
        .where(
          and(
            eq(bookings.tenantId, normalizedTenantId),
            eq(bookings.id, bookingId),
            eq(bookings.status, "pending")
          )
        )
        .returning();

      if (updated) {
        await tx
          .update(outboxEvents)
          .set({ status: "cancelled" })
          .where(
            and(
              eq(outboxEvents.tenantId, normalizedTenantId),
              eq(outboxEvents.bookingId, updated.id),
              eq(outboxEvents.eventType, "booking_expire_pending"),
              eq(outboxEvents.status, "pending")
            )
          );
        return updated;
      }

      const [existing] = await tx
        .select()
        .from(bookings)
        .where(
          and(
            eq(bookings.tenantId, normalizedTenantId),
            eq(bookings.id, bookingId)
          )
        )
        .limit(1);

      return existing ?? null;
    }
  );
}

export async function expirePendingBooking(
  executor: DbExecutor,
  input: ExpirePendingBookingInput
): Promise<ExpirePendingBookingResult> {
  const bookingId = input.bookingId.trim();
  const effectiveNow = input.now ?? new Date();

  return runInTenantTx(
    executor,
    input.tenantId,
    async (tx, normalizedTenantId) => {
      if (!isValidUuid(bookingId)) {
        return { booking: null, transitioned: false };
      }

      const [updated] = await tx
        .update(bookings)
        .set({ status: "expired" })
        .where(
          and(
            eq(bookings.tenantId, normalizedTenantId),
            eq(bookings.id, bookingId),
            eq(bookings.status, "pending"),
            or(
              isNull(bookings.expiresAt),
              lte(bookings.expiresAt, effectiveNow)
            )
          )
        )
        .returning();

      if (updated) {
        if (updated.groupSessionId !== null) {
          await tx
            .update(groupSessions)
            .set({
              bookedCount: sql`GREATEST(${groupSessions.bookedCount} - 1, 0)`
            })
            .where(
              and(
                eq(groupSessions.tenantId, normalizedTenantId),
                eq(groupSessions.id, updated.groupSessionId)
              )
            );
        }

        await tx
          .update(outboxEvents)
          .set({ status: "cancelled" })
          .where(
            and(
              eq(outboxEvents.tenantId, normalizedTenantId),
              eq(outboxEvents.bookingId, updated.id),
              eq(outboxEvents.status, "pending"),
              inArray(outboxEvents.eventType, [
                "booking_reminder_24h",
                "booking_reminder_2h",
                "booking_expire_pending"
              ])
            )
          );

        return { booking: updated, transitioned: true };
      }

      const [existing] = await tx
        .select()
        .from(bookings)
        .where(
          and(
            eq(bookings.tenantId, normalizedTenantId),
            eq(bookings.id, bookingId)
          )
        )
        .limit(1);

      return { booking: existing ?? null, transitioned: false };
    }
  );
}

export async function getBookingById(
  executor: DbExecutor,
  tenantId: string,
  bookingId: string
): Promise<Booking | null>;
export async function getBookingById(
  executor: DbExecutor,
  input: GetBookingByIdInput
): Promise<Booking | null>;
export async function getBookingById(
  executor: DbExecutor,
  second: string | GetBookingByIdInput,
  third?: string
): Promise<Booking | null> {
  const tenantId = typeof second === "string" ? second : second.tenantId;
  const rawBookingId =
    typeof second === "string" ? (third ?? "") : second.bookingId;
  const bookingId = rawBookingId.trim();

  return runInTenantTx(executor, tenantId, async (tx, normalizedTenantId) => {
    if (!isValidUuid(bookingId)) {
      return null;
    }

    const [booking] = await tx
      .select()
      .from(bookings)
      .where(
        and(
          eq(bookings.tenantId, normalizedTenantId),
          eq(bookings.id, bookingId)
        )
      )
      .limit(1);

    return booking ?? null;
  });
}

export async function getPublicTenantBySlug(
  executor: DbExecutor,
  slug: string
): Promise<PublicTenant | null> {
  const normalizedSlug = slug.trim();
  if (normalizedSlug.length === 0) {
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
    .where(eq(tenants.slug, normalizedSlug))
    .limit(1);

  return tenant ?? null;
}

export async function listPublicTenants(
  executor: DbExecutor
): Promise<PublicTenant[]> {
  return executor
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
    .orderBy(asc(tenants.slug));
}
