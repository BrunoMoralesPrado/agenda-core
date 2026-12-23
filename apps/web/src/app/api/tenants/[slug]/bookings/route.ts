import {
  bookingResponseSchema,
  createBookingInputSchema
} from "@agenda-core/api";
import {
  DomainError,
  InvalidTimeSlotError,
  ResourceNotFoundError
} from "@agenda-core/core";
import {
  createBooking,
  getPublicTenantBySlug,
  getTenantServiceAndResource,
  withTenant
} from "@agenda-core/db";
import { publishAvailabilityEvent } from "../../../../../lib/availability-events";
import { getWebDb } from "../../../../../lib/db";
import {
  apiErrorResponse,
  jsonNoStore,
  parseJsonBody,
  type TenantRouteContext
} from "../../../../../lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MS_PER_MINUTE = 60_000;

export async function POST(request: Request, context: TenantRouteContext) {
  try {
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

    const booking = await withTenant(db, tenant.id, async (tx) => {
      const { service, resource } = await getTenantServiceAndResource(tx, {
        tenantId: tenant.id,
        serviceId: input.serviceId,
        resourceId: input.resourceId
      });

      if (service.mode === "group") {
        throw new DomainError(
          "Las reservas grupales estarán disponibles próximamente.",
          "UNSUPPORTED_SERVICE_MODE",
          400
        );
      }

      const expectedDurationMs = service.durationMinutes * MS_PER_MINUTE;
      if (end.getTime() - start.getTime() !== expectedDurationMs) {
        throw new InvalidTimeSlotError(
          `La duración del horario debe coincidir exactamente con los ${service.durationMinutes} minutos del servicio.`
        );
      }

      return createBooking(tx, {
        tenantId: tenant.id,
        resourceId: resource.id,
        serviceId: service.id,
        mode: service.mode,
        timeSlot: { start, end },
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        generalNote: input.generalNote ?? null
      });
    });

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

    publishAvailabilityEvent({
      type: "slot_occupied",
      tenantSlug: tenant.slug,
      resourceId: booking.resourceId,
      serviceId: booking.serviceId,
      startAt: booking.timeSlot.start.toISOString(),
      endAt: booking.timeSlot.end.toISOString(),
      emittedAt: new Date().toISOString()
    });

    return jsonNoStore(payload, 201);
  } catch (error: unknown) {
    return apiErrorResponse(error);
  }
}
