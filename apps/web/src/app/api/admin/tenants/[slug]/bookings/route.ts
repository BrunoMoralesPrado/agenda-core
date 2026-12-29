import {
  adminBookingItemSchema,
  adminBookingsQuerySchema,
  adminBookingsResponseSchema,
  adminCreateBookingInputSchema
} from "@agenda-core/api";
import {
  DomainError,
  formatInTimeZone,
  InvalidTimeSlotError,
  localDateTimeToUtc
} from "@agenda-core/core";
import {
  createBooking,
  getTenantServiceAndResource,
  listGroupOccupanciesForRange,
  listTenantBookingsForRange,
  withTenant
} from "@agenda-core/db";
import {
  assertSameOriginIfPresent,
  requireTenantAdminSession
} from "../../../../../../lib/admin-auth";
import { publishAvailabilityEvent } from "../../../../../../lib/availability-events";
import { addDaysToIsoDate } from "../../../../../../lib/booking-format";
import { getWebDb } from "../../../../../../lib/db";
import {
  apiErrorResponse,
  jsonNoStore,
  parseJsonBody,
  type TenantRouteContext
} from "../../../../../../lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MS_PER_MINUTE = 60_000;

export async function GET(request: Request, context: TenantRouteContext) {
  try {
    const { slug } = await context.params;
    const session = await requireTenantAdminSession(slug, request);

    const { searchParams } = new URL(request.url);
    const rawStatus = searchParams.get("status")?.trim();
    const rawResourceId = searchParams.get("resourceId")?.trim();

    const query = adminBookingsQuerySchema.parse({
      from: searchParams.get("from") ?? "",
      to: searchParams.get("to") ?? "",
      status: rawStatus && rawStatus.length > 0 ? rawStatus : undefined,
      resourceId:
        rawResourceId && rawResourceId.length > 0 ? rawResourceId : undefined
    });

    const tz = session.tenant.timezone;
    const rangeStart = localDateTimeToUtc(query.from, "00:00", tz);
    const rangeEnd = localDateTimeToUtc(
      addDaysToIsoDate(query.to, 1),
      "00:00",
      tz
    );

    const rows = await listTenantBookingsForRange(getWebDb(), {
      tenantId: session.tenant.id,
      rangeStart,
      rangeEnd,
      status: query.status,
      resourceId: query.resourceId
    });

    const bookings = rows.map((row) => {
      const localStartParts = formatInTimeZone(row.timeSlot.start, tz);
      const localEndParts = formatInTimeZone(row.timeSlot.end, tz);

      return {
        id: row.id,
        tenantId: row.tenantId,
        resourceId: row.resourceId,
        serviceId: row.serviceId,
        mode: row.mode,
        status: row.status,
        startAt: row.timeSlot.start.toISOString(),
        endAt: row.timeSlot.end.toISOString(),
        customerName: row.customerName,
        customerPhone: row.customerPhone,
        generalNote: row.generalNote,
        createdAt: row.createdAt.toISOString(),
        resourceName: row.resourceName,
        serviceName: row.serviceName,
        serviceDurationMinutes: row.serviceDurationMinutes,
        localDate: localStartParts.date,
        localStart: localStartParts.time,
        localEnd: localEndParts.time,
        expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null
      };
    });

    const payload = adminBookingsResponseSchema.parse({
      tenantSlug: session.tenant.slug,
      timezone: tz,
      from: query.from,
      to: query.to,
      bookings
    });

    return jsonNoStore(payload, 200);
  } catch (error: unknown) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request, context: TenantRouteContext) {
  try {
    assertSameOriginIfPresent(request);

    const { slug } = await context.params;
    const session = await requireTenantAdminSession(slug, request);

    const rawBody = await parseJsonBody(request);
    const input = adminCreateBookingInputSchema.parse(rawBody);

    const start = new Date(input.startAt);
    const end = new Date(input.endAt);

    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      end.getTime() <= start.getTime()
    ) {
      throw new InvalidTimeSlotError(
        "El horario indicado para la cita no es válido."
      );
    }

    const db = getWebDb();
    const { booking, service, resource, shouldPublishSlotOccupied } =
      await withTenant(db, session.tenant.id, async (tx) => {
        const resolved = await getTenantServiceAndResource(tx, {
          tenantId: session.tenant.id,
          serviceId: input.serviceId,
          resourceId: input.resourceId
        });

        if (
          resolved.service.mode !== "one_to_one" &&
          resolved.service.mode !== "group"
        ) {
          throw new DomainError(
            "La modalidad del servicio seleccionado no es válida.",
            "INVALID_SERVICE_MODE",
            400
          );
        }

        const expectedDurationMs =
          resolved.service.durationMinutes * MS_PER_MINUTE;
        if (end.getTime() - start.getTime() !== expectedDurationMs) {
          throw new InvalidTimeSlotError(
            `La duración del horario debe coincidir exactamente con los ${resolved.service.durationMinutes} minutos del servicio.`
          );
        }

        const createdBooking = await createBooking(tx, {
          tenantId: session.tenant.id,
          resourceId: resolved.resource.id,
          serviceId: resolved.service.id,
          mode: resolved.service.mode,
          status: input.status ?? "confirmed",
          timeSlot: { start, end },
          customerName: input.customerName,
          customerPhone: input.customerPhone,
          generalNote: input.generalNote ?? null
        });

        let slotOccupied = createdBooking.mode === "one_to_one";
        if (createdBooking.mode === "group") {
          const occupancies = await listGroupOccupanciesForRange(tx, {
            tenantId: session.tenant.id,
            resourceId: resolved.resource.id,
            serviceId: resolved.service.id,
            rangeStart: start,
            rangeEnd: end
          });

          const currentSession = occupancies.find(
            (occupancy) =>
              occupancy.id === createdBooking.groupSessionId ||
              (occupancy.start.getTime() === start.getTime() &&
                occupancy.end.getTime() === end.getTime())
          );

          slotOccupied =
            currentSession !== undefined &&
            currentSession.bookedCount >= currentSession.capacity;
        }

        return {
          booking: createdBooking,
          service: resolved.service,
          resource: resolved.resource,
          shouldPublishSlotOccupied: slotOccupied
        };
      });

    const tz = session.tenant.timezone;
    const localStartParts = formatInTimeZone(booking.timeSlot.start, tz);
    const localEndParts = formatInTimeZone(booking.timeSlot.end, tz);

    const payload = adminBookingItemSchema.parse({
      id: booking.id,
      tenantId: booking.tenantId,
      resourceId: booking.resourceId,
      serviceId: booking.serviceId,
      mode: booking.mode,
      status: booking.status,
      startAt: booking.timeSlot.start.toISOString(),
      endAt: booking.timeSlot.end.toISOString(),
      customerName: booking.customerName,
      customerPhone: booking.customerPhone,
      generalNote: booking.generalNote,
      createdAt: booking.createdAt.toISOString(),
      resourceName: resource.name,
      serviceName: service.name,
      serviceDurationMinutes: service.durationMinutes,
      localDate: localStartParts.date,
      localStart: localStartParts.time,
      localEnd: localEndParts.time,
      expiresAt: booking.expiresAt ? booking.expiresAt.toISOString() : null
    });

    if (shouldPublishSlotOccupied) {
      publishAvailabilityEvent({
        type: "slot_occupied",
        tenantSlug: session.tenant.slug,
        resourceId: booking.resourceId,
        serviceId: booking.serviceId,
        startAt: booking.timeSlot.start.toISOString(),
        endAt: booking.timeSlot.end.toISOString(),
        emittedAt: new Date().toISOString()
      });
    }

    return jsonNoStore(payload, 201);
  } catch (error: unknown) {
    return apiErrorResponse(error);
  }
}
