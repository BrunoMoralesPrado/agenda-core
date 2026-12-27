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

export interface BookingReminderHandlerDeps {
  readonly db: DbClient;
  readonly whatsappClient: WhatsAppClient;
  readonly now?: () => Date;
}

export function createBookingReminderHandler(
  deps: BookingReminderHandlerDeps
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
        booking.status === "cancelled" ||
        booking.status === "expired"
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
        payload.eventType === "booking_reminder_2h"
          ? "booking_reminder_2h"
          : "booking_reminder_24h";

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
