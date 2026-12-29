import { bookingResponseSchema } from "@agenda-core/api";
import { DomainError, ResourceNotFoundError } from "@agenda-core/core";
import {
  confirmBooking,
  getBookingById,
  isValidUuid,
  withTenant
} from "@agenda-core/db";
import {
  assertSameOriginIfPresent,
  requireTenantAdminSession
} from "../../../../../../../../lib/admin-auth";
import { publishAvailabilityEvent } from "../../../../../../../../lib/availability-events";
import { getWebDb } from "../../../../../../../../lib/db";
import { apiErrorResponse, jsonNoStore } from "../../../../../../../../lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface AdminBookingRouteContext {
  params: Promise<{ slug: string; bookingId: string }>;
}

export async function POST(
  request: Request,
  context: AdminBookingRouteContext
) {
  try {
    assertSameOriginIfPresent(request);

    const { slug, bookingId } = await context.params;
    const session = await requireTenantAdminSession(slug, request);

    const normalizedBookingId = bookingId.trim();
    if (!isValidUuid(normalizedBookingId)) {
      throw new ResourceNotFoundError("No encontramos la reserva solicitada.");
    }

    const booking = await withTenant(
      getWebDb(),
      session.tenant.id,
      async (tx) => {
        const existing = await getBookingById(tx, {
          tenantId: session.tenant.id,
          bookingId: normalizedBookingId
        });

        if (!existing) {
          throw new ResourceNotFoundError(
            "No encontramos la reserva solicitada."
          );
        }

        if (existing.status === "cancelled" || existing.status === "expired") {
          throw new DomainError(
            "No se puede confirmar una reserva cancelada o expirada.",
            "INVALID_BOOKING_STATUS",
            409
          );
        }

        const confirmed = await confirmBooking(tx, {
          tenantId: session.tenant.id,
          bookingId: normalizedBookingId
        });

        if (!confirmed) {
          throw new ResourceNotFoundError(
            "No encontramos la reserva solicitada."
          );
        }

        return confirmed;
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

    if (booking.status === "confirmed") {
      publishAvailabilityEvent({
        type: "booking_confirmed",
        tenantSlug: session.tenant.slug,
        resourceId: booking.resourceId,
        serviceId: booking.serviceId,
        startAt: booking.timeSlot.start.toISOString(),
        endAt: booking.timeSlot.end.toISOString(),
        emittedAt: new Date().toISOString()
      });
    }

    return jsonNoStore(payload, 200);
  } catch (error: unknown) {
    return apiErrorResponse(error);
  }
}
