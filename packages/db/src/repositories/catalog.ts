import {
  InvalidTimeSlotError,
  ResourceNotFoundError,
  TenantContextMissingError,
  type BookingStatus,
  type ExistingBookingInterval
} from "@agenda-core/core";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { DbExecutor, DbTransaction } from "../client";
import {
  bookings,
  resources,
  services,
  type Resource,
  type Service
} from "../schema";
import { isDbTransaction, isValidUuid, withTenant } from "../tenant";
import { getPublicTenantBySlug, type PublicTenant } from "./bookings";

const BLOCKING_BOOKING_STATUSES: BookingStatus[] = ["pending", "confirmed"];

export interface ListTenantResourcesOptions {
  readonly activeOnly?: boolean;
}

export interface TenantCatalog {
  readonly tenant: PublicTenant;
  readonly resources: Resource[];
  readonly services: Service[];
}

export interface GetTenantServiceAndResourceParams {
  readonly tenantId: string;
  readonly serviceId: string;
  readonly resourceId?: string;
}

export interface TenantServiceAndResource {
  readonly service: Service;
  readonly resource: Resource;
}

export interface ListBlockingBookingsForRangeParams {
  readonly tenantId: string;
  readonly resourceId: string;
  readonly rangeStart: Date;
  readonly rangeEnd: Date;
}

function normalizeString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function assertValidTenantId(tenantId: string): string {
  const normalizedTenantId = normalizeString(tenantId);
  if (normalizedTenantId.length === 0 || !isValidUuid(normalizedTenantId)) {
    throw new TenantContextMissingError(
      "Se requiere un tenantId UUID válido para ejecutar consultas con aislamiento multi-tenant."
    );
  }
  return normalizedTenantId;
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

export async function listTenantResources(
  executor: DbExecutor,
  tenantId: string,
  options?: ListTenantResourcesOptions
): Promise<Resource[]> {
  return runInTenantScope(executor, tenantId, async (tx, normalizedTenantId) => {
    const whereClause = options?.activeOnly
      ? and(
          eq(resources.tenantId, normalizedTenantId),
          eq(resources.isActive, true)
        )
      : eq(resources.tenantId, normalizedTenantId);

    return tx
      .select()
      .from(resources)
      .where(whereClause)
      .orderBy(asc(resources.name));
  });
}

export async function listTenantServices(
  executor: DbExecutor,
  tenantId: string
): Promise<Service[]> {
  return runInTenantScope(executor, tenantId, async (tx, normalizedTenantId) => {
    return tx
      .select()
      .from(services)
      .where(eq(services.tenantId, normalizedTenantId))
      .orderBy(asc(services.name));
  });
}

export async function getTenantCatalogBySlug(
  executor: DbExecutor,
  slug: string
): Promise<TenantCatalog | null> {
  const tenant = await getPublicTenantBySlug(executor, slug);
  if (!tenant) {
    return null;
  }

  return runInTenantScope(executor, tenant.id, async (tx, normalizedTenantId) => {
    const activeResources = await listTenantResources(tx, normalizedTenantId, {
      activeOnly: true
    });
    const tenantServices = await listTenantServices(tx, normalizedTenantId);

    return {
      tenant,
      resources: activeResources,
      services: tenantServices
    };
  });
}

export async function getTenantServiceAndResource(
  executor: DbExecutor,
  params: GetTenantServiceAndResourceParams
): Promise<TenantServiceAndResource> {
  return runInTenantScope(
    executor,
    params.tenantId,
    async (tx, normalizedTenantId) => {
      const normalizedServiceId = normalizeString(params.serviceId);
      if (
        normalizedServiceId.length === 0 ||
        !isValidUuid(normalizedServiceId)
      ) {
        throw new ResourceNotFoundError(
          "No encontramos el servicio solicitado."
        );
      }

      const normalizedResourceId =
        params.resourceId !== undefined
          ? normalizeString(params.resourceId)
          : undefined;
      if (
        normalizedResourceId !== undefined &&
        (normalizedResourceId.length === 0 || !isValidUuid(normalizedResourceId))
      ) {
        throw new ResourceNotFoundError(
          "No encontramos el recurso solicitado."
        );
      }

      const [service] = await tx
        .select()
        .from(services)
        .where(
          and(
            eq(services.tenantId, normalizedTenantId),
            eq(services.id, normalizedServiceId)
          )
        )
        .limit(1);

      if (!service) {
        throw new ResourceNotFoundError(
          "No encontramos el servicio solicitado."
        );
      }

      const [resource] =
        normalizedResourceId !== undefined
          ? await tx
              .select()
              .from(resources)
              .where(
                and(
                  eq(resources.tenantId, normalizedTenantId),
                  eq(resources.id, normalizedResourceId),
                  eq(resources.isActive, true)
                )
              )
              .limit(1)
          : await tx
              .select()
              .from(resources)
              .where(
                and(
                  eq(resources.tenantId, normalizedTenantId),
                  eq(resources.isActive, true)
                )
              )
              .orderBy(asc(resources.name))
              .limit(1);

      if (!resource) {
        throw new ResourceNotFoundError(
          "No encontramos el recurso solicitado."
        );
      }

      return { service, resource };
    }
  );
}

export async function listBlockingBookingsForRange(
  executor: DbExecutor,
  params: ListBlockingBookingsForRangeParams
): Promise<ExistingBookingInterval[]> {
  const { rangeStart, rangeEnd } = params;

  if (
    !(rangeStart instanceof Date) ||
    !(rangeEnd instanceof Date) ||
    Number.isNaN(rangeStart.getTime()) ||
    Number.isNaN(rangeEnd.getTime()) ||
    rangeStart.getTime() >= rangeEnd.getTime()
  ) {
    throw new InvalidTimeSlotError(
      "El rango de consulta debe tener una fecha de inicio anterior a la fecha de fin."
    );
  }

  return runInTenantScope(
    executor,
    params.tenantId,
    async (tx, normalizedTenantId) => {
      const normalizedResourceId = normalizeString(params.resourceId);
      if (
        normalizedResourceId.length === 0 ||
        !isValidUuid(normalizedResourceId)
      ) {
        return [];
      }

      const rows = await tx
        .select({
          timeSlot: bookings.timeSlot,
          status: bookings.status
        })
        .from(bookings)
        .where(
          and(
            eq(bookings.tenantId, normalizedTenantId),
            eq(bookings.resourceId, normalizedResourceId),
            inArray(bookings.status, BLOCKING_BOOKING_STATUSES),
            sql`${bookings.timeSlot} && tstzrange(${rangeStart.toISOString()}::timestamptz, ${rangeEnd.toISOString()}::timestamptz, '[)')`
          )
        )
        .orderBy(sql`lower(${bookings.timeSlot}) asc`);

      return rows.map((row) => ({
        start: row.timeSlot.start,
        end: row.timeSlot.end,
        status: row.status
      }));
    }
  );
}

export async function listOneToOneBlockingBookingsForRange(
  executor: DbExecutor,
  params: ListBlockingBookingsForRangeParams
): Promise<ExistingBookingInterval[]> {
  const { rangeStart, rangeEnd } = params;

  if (
    !(rangeStart instanceof Date) ||
    !(rangeEnd instanceof Date) ||
    Number.isNaN(rangeStart.getTime()) ||
    Number.isNaN(rangeEnd.getTime()) ||
    rangeStart.getTime() >= rangeEnd.getTime()
  ) {
    throw new InvalidTimeSlotError(
      "El rango de consulta debe tener una fecha de inicio anterior a la fecha de fin."
    );
  }

  return runInTenantScope(
    executor,
    params.tenantId,
    async (tx, normalizedTenantId) => {
      const normalizedResourceId = normalizeString(params.resourceId);
      if (
        normalizedResourceId.length === 0 ||
        !isValidUuid(normalizedResourceId)
      ) {
        return [];
      }

      const rows = await tx
        .select({
          timeSlot: bookings.timeSlot,
          status: bookings.status
        })
        .from(bookings)
        .where(
          and(
            eq(bookings.tenantId, normalizedTenantId),
            eq(bookings.resourceId, normalizedResourceId),
            eq(bookings.mode, "one_to_one"),
            inArray(bookings.status, BLOCKING_BOOKING_STATUSES),
            sql`${bookings.timeSlot} && tstzrange(${rangeStart.toISOString()}::timestamptz, ${rangeEnd.toISOString()}::timestamptz, '[)')`
          )
        )
        .orderBy(sql`lower(${bookings.timeSlot}) asc`);

      return rows.map((row) => ({
        start: row.timeSlot.start,
        end: row.timeSlot.end,
        status: row.status
      }));
    }
  );
}
