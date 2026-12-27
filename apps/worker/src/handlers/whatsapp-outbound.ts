import {
  getBookingById,
  markOutboxEventProcessed,
  type DbClient
} from "@agenda-core/db";
import type PgBoss from "pg-boss";
import { parseOutboxJobPayload, type OutboxJobPayload } from "../queues";
import {
  formatBookingWhatsAppMessage,
  loadTenantPresentationContext,
  type WhatsAppClient
} from "../whatsapp-client";

export interface WhatsAppOutboundHandlerDeps {
  readonly db: DbClient;
  readonly whatsappClient: WhatsAppClient;
  readonly now?: () => Date;
}

export function createWhatsAppOutboundHandler(
  deps: WhatsAppOutboundHandlerDeps
): PgBoss.WorkHandler<OutboxJobPayload> {
  const getNow = deps.now ?? (() => new Date());

  return async (jobs: PgBoss.Job<OutboxJobPayload>[]): Promise<void> => {
    for (const job of jobs) {
      const payload = parseOutboxJobPayload(job.data);
      const effectiveNow = getNow();

      const booking = await getBookingById(deps.db, {
        tenantId: payload.tenantId,
        bookingId: payload.bookingId
      });

      if (
        !booking ||
        (payload.eventType === "whatsapp_booking_confirmation" &&
          (booking.status === "cancelled" || booking.status === "expired"))
      ) {
        await markOutboxEventProcessed(deps.db, {
          tenantId: payload.tenantId,
          eventId: payload.eventId,
          processedAt: effectiveNow
        });
        continue;
      }

      const tenantContext = await loadTenantPresentationContext(
        deps.db,
        payload.tenantId
      );
      const templateKind =
        payload.eventType === "whatsapp_booking_cancelled"
          ? "booking_cancelled"
          : "booking_confirmation";

      const message = formatBookingWhatsAppMessage({
        kind: templateKind,
        booking,
        tenantName: tenantContext.name,
        timezone: tenantContext.timezone
      });

      await deps.whatsappClient.sendText({
        tenantId: payload.tenantId,
        bookingId: booking.id,
        customerPhone: booking.customerPhone,
        message
      });

      await markOutboxEventProcessed(deps.db, {
        tenantId: payload.tenantId,
        eventId: payload.eventId,
        processedAt: effectiveNow
      });
    }
  };
}
