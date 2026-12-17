import {
  BookingConflictError,
  type BookingStatus,
  type ServiceMode,
  type TenantNiche,
  type TimeSlot
} from "@agenda-core/core";
import { and, eq, sql } from "drizzle-orm";
import type { DbExecutor, DbTransaction } from "../client";
import { bookings, tenants, type Booking } from "../schema";
import { isDbTransaction, withTenant } from "../tenant";
import { serializeTstzRange } from "../types/tstzrange";

const PG_EXCLUSION_VIOLATION = "23P01";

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
}

export interface CancelBookingInput {
  readonly tenantId: string;
  readonly bookingId: string;
}

export interface PublicTenant {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly timezone: string;
  readonly niche: TenantNiche;
}

export async function createBooking(
  executor: DbExecutor,
  input: CreateBookingInput
): Promise<Booking> {
  serializeTstzRange(input.timeSlot);

  const insertBooking = async (tx: DbExecutor): Promise<Booking> => {
    const mode = input.mode ?? "one_to_one";
    if (mode === "one_to_one") {
      // Serialize 1:1 inserts per resource within the transaction to prevent cyclic
      // GiST ShareLock deadlocks (40P01) while keeping EXCLUDE USING gist as integrity source of truth.
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext(${input.tenantId}), hashtext(${input.resourceId}))`
      );
    }

    const [created] = await tx
      .insert(bookings)
      .values({
        ...(input.id ? { id: input.id } : {}),
        tenantId: input.tenantId,
        resourceId: input.resourceId,
        serviceId: input.serviceId,
        mode,
        timeSlot: input.timeSlot,
        status: input.status ?? "pending",
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        generalNote: input.generalNote ?? null
      })
      .returning();

    if (!created) {
      throw new Error("No se devolvió el registro de reserva creado.");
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
    const [updated] = await executor
      .update(bookings)
      .set({ status: "cancelled" })
      .where(eq(bookings.id, second))
      .returning();

    return updated ?? null;
  }

  const tenantId = typeof second === "string" ? second : second.tenantId;
  const bookingId = typeof second === "string" ? (third ?? "") : second.bookingId;

  const updateRow = async (tx: DbExecutor): Promise<Booking | null> => {
    const [updated] = await tx
      .update(bookings)
      .set({ status: "cancelled" })
      .where(and(eq(bookings.tenantId, tenantId), eq(bookings.id, bookingId)))
      .returning();

    return updated ?? null;
  };

  if (isDbTransaction(executor)) {
    return updateRow(executor);
  }

  return withTenant(executor, tenantId, (tx) => updateRow(tx));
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
      niche: tenants.niche
    })
    .from(tenants)
    .where(eq(tenants.slug, normalizedSlug))
    .limit(1);

  return tenant ?? null;
}
