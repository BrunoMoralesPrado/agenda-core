import {
  bookingResponseSchema,
  createBookingInputSchema
} from "@agenda-core/api";
import {
  formatInTimeZone,
  InvalidTimeSlotError,
  isTimeSlotWithinWorkingWindows,
  ResourceNotFoundError
} from "@agenda-core/core";
import {
  createBooking,
  getPublicTenantBySlug,
  getTenantServiceAndResource,
  listGroupOccupanciesForRange,
  listScheduleBlocksForRange,
  withTenant
} from "@agenda-core/db";
import { publishAvailabilityEvent } from "../../../../../lib/availability-events";
import { resolveEffectiveWorkingWindows } from "../../../../../lib/availability-service";
import { getWebDb } from "../../../../../lib/db";
import {
  apiErrorResponse,
  jsonNoStore,
  parseJsonBody,
  type TenantRouteContext
} from "../../../../../lib/http";
import {
  enforceRateLimit,
  resolveRateLimitMax
} from "../../../../../lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MS_PER_MINUTE = 60_000;
const PUBLIC_BOOKING_RATE_LIMIT_WINDOW_SECONDS = 600;

export async function POST(request: Request, context: TenantRouteContext) {
  try {
    await enforceRateLimit({
      request,
      scope: "public-booking",
      maxHits: resolveRateLimitMax("RATE_LIMIT_BOOKINGS_MAX", 120),
      windowSeconds: PUBLIC_BOOKING_RATE_LIMIT_WINDOW_SECONDS
    });

    const rawBody = await parseJsonBody(request);
    const input = createBookingInputSchema.parse(rawBody);

    const { slug } = await context.params;
    const db = getWebDb();
    const tenant = await getPublicTenantBySlug(db, slug);

    if (!tenant) {
      throw new ResourceNotFoundError("No encontramos ese negocio.");
    }

    const start = new Date(input.startAt);
    const end = new Date(input.endAt);

    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      end.getTime() <= start.getTime()
    ) {
      throw new InvalidTimeSlotError(
        "El horario indicado para la reserva no es válido."
      );
    }

    const { booking, shouldPublishSlotOccupied } = await withTenant(
      db,
      tenant.id,
      async (tx) => {
        const { service, resource } = await getTenantServiceAndResource(tx, {
          tenantId: tenant.id,
          serviceId: input.serviceId,
          resourceId: input.resourceId
        });

        const expectedDurationMs = service.durationMinutes * MS_PER_MINUTE;
        if (end.getTime() - start.getTime() !== expectedDurationMs) {
          throw new InvalidTimeSlotError(
            `La duración del horario debe coincidir exactamente con los ${service.durationMinutes} minutos del servicio.`
          );
        }

        const localDate = formatInTimeZone(start, tenant.timezone).date;
        const [effectiveWindows, scheduleBlocks] = await Promise.all([
          resolveEffectiveWorkingWindows(tx, {
            tenantId: tenant.id,
            resourceId: resource.id,
            date: localDate,
            timeZone: tenant.timezone
          }),
          listScheduleBlocksForRange(tx, {
            tenantId: tenant.id,
            resourceId: resource.id,
            rangeStart: start,
            rangeEnd: end
          })
        ]);

        const blockedRanges = scheduleBlocks.map((block) => ({
          start: block.start,
          end: block.end
        }));

        if (
          !isTimeSlotWithinWorkingWindows(
            { start, end },
            tenant.timezone,
            effectiveWindows,
            blockedRanges
          )
        ) {
          throw new InvalidTimeSlotError(
            "El horario seleccionado está fuera del horario laboral o se encuentra bloqueado."
          );
        }

        const createdBooking = await createBooking(tx, {
          tenantId: tenant.id,
          resourceId: resource.id,
          serviceId: service.id,
          mode: service.mode,
          timeSlot: { start, end },
          customerName: input.customerName,
          customerPhone: input.customerPhone,
          generalNote: input.generalNote ?? null
        });

        let slotOccupied = createdBooking.mode === "one_to_one";
        if (createdBooking.mode === "group") {
          const occupancies = await listGroupOccupanciesForRange(tx, {
            tenantId: tenant.id,
            resourceId: resource.id,
            serviceId: service.id,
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
          shouldPublishSlotOccupied: slotOccupied
        };
      }
    );

    const payload = bookingResponseSchema.parse({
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
      createdAt: booking.createdAt.toISOString()
    });

    if (shouldPublishSlotOccupied) {
      publishAvailabilityEvent({
        type: "slot_occupied",
        tenantSlug: tenant.slug,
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
