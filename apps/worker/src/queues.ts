import {
  outboxJobPayloadSchema,
  type OutboxJobPayload
} from "@agenda-core/api";
import type { OutboxEventType } from "@agenda-core/core";

export const OUTBOX_RELAY_QUEUE = "outbox-relay" as const;
export const BOOKING_REMINDERS_QUEUE = "booking-reminders" as const;
export const BOOKING_EXPIRATIONS_QUEUE = "booking-expirations" as const;
export const WHATSAPP_OUTBOUND_QUEUE = "whatsapp-outbound" as const;

export const WORKER_QUEUES = [
  OUTBOX_RELAY_QUEUE,
  BOOKING_REMINDERS_QUEUE,
  BOOKING_EXPIRATIONS_QUEUE,
  WHATSAPP_OUTBOUND_QUEUE
] as const;

export type WorkerQueueName = (typeof WORKER_QUEUES)[number];
export type DomainQueueName = Exclude<
  WorkerQueueName,
  typeof OUTBOX_RELAY_QUEUE
>;

export const OUTBOX_EVENT_QUEUE_MAP: Readonly<
  Record<OutboxEventType, DomainQueueName>
> = {
  booking_reminder_24h: BOOKING_REMINDERS_QUEUE,
  booking_reminder_2h: BOOKING_REMINDERS_QUEUE,
  booking_expire_pending: BOOKING_EXPIRATIONS_QUEUE,
  whatsapp_booking_confirmation: WHATSAPP_OUTBOUND_QUEUE,
  whatsapp_booking_cancelled: WHATSAPP_OUTBOUND_QUEUE
};

export function resolveQueueForEventType(
  eventType: OutboxEventType
): DomainQueueName {
  return OUTBOX_EVENT_QUEUE_MAP[eventType];
}

export function parseOutboxJobPayload(raw: unknown): OutboxJobPayload {
  return outboxJobPayloadSchema.parse(raw);
}

export { outboxJobPayloadSchema, type OutboxJobPayload };
