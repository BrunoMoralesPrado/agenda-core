import {
  availabilityEventSchema,
  type AvailabilityEvent
} from "@agenda-core/api";
import {
  expirePendingBooking,
  markOutboxEventProcessed,
  type DbClient,
  type DbConnection
} from "@agenda-core/db";
import type PgBoss from "pg-boss";
import { parseOutboxJobPayload, type OutboxJobPayload } from "../queues";
import { loadTenantPresentationContext } from "../whatsapp-client";

const AVAILABILITY_NOTIFY_CHANNEL = "agenda_availability_events";

export interface BookingExpirationHandlerDeps {
  readonly db: DbClient;
  readonly pool?: Pick<DbConnection["pool"], "query">;
  readonly now?: () => Date;
}

export function createBookingExpirationHandler(
  deps: BookingExpirationHandlerDeps
): PgBoss.WorkHandler<OutboxJobPayload> {
  const getNow = deps.now ?? (() => new Date());

  return async (jobs: PgBoss.Job<OutboxJobPayload>[]): Promise<void> => {
    for (const job of jobs) {
      const payload = parseOutboxJobPayload(job.data);
      const effectiveNow = getNow();

      const result = await expirePendingBooking(deps.db, {
        tenantId: payload.tenantId,
        bookingId: payload.bookingId,
        now: effectiveNow
      });

      if (result.transitioned && result.booking && deps.pool) {
        try {
          const tenantContext = await loadTenantPresentationContext(
            deps.db,
            payload.tenantId
          );
          const candidateEvent: AvailabilityEvent = {
            type: "slot_released",
            tenantSlug: tenantContext.slug,
            resourceId: result.booking.resourceId,
            serviceId: result.booking.serviceId,
            startAt: result.booking.timeSlot.start.toISOString(),
            endAt: result.booking.timeSlot.end.toISOString(),
            emittedAt: effectiveNow.toISOString()
          };
          const validatedEvent = availabilityEventSchema.parse(candidateEvent);
          await deps.pool.query("SELECT pg_notify($1, $2)", [
            AVAILABILITY_NOTIFY_CHANNEL,
            JSON.stringify(validatedEvent)
          ]);
        } catch {
          // Best-effort notification: failure to emit pg_notify must never abort expiration processing.
        }
      }

      await markOutboxEventProcessed(deps.db, {
        tenantId: payload.tenantId,
        eventId: payload.eventId,
        processedAt: effectiveNow
      });
    }
  };
}
