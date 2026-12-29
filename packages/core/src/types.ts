export interface TimeSlot {
  readonly start: Date;
  readonly end: Date;
}

export const SERVICE_MODES = ["one_to_one", "group"] as const;
export type ServiceMode = (typeof SERVICE_MODES)[number];

export const BOOKING_STATUSES = [
  "pending",
  "confirmed",
  "cancelled",
  "expired",
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const TENANT_NICHES = ["fitness", "clinic"] as const;
export type TenantNiche = (typeof TENANT_NICHES)[number];

export const RESOURCE_KINDS = ["specialist", "room"] as const;
export type ResourceKind = (typeof RESOURCE_KINDS)[number];

export const ADMIN_USER_ROLES = ["owner", "staff"] as const;
export type AdminUserRole = (typeof ADMIN_USER_ROLES)[number];

export const OUTBOX_EVENT_TYPES = [
  "booking_reminder_24h",
  "booking_reminder_2h",
  "booking_expire_pending",
  "whatsapp_booking_confirmation",
  "whatsapp_booking_cancelled",
] as const;
export type OutboxEventType = (typeof OUTBOX_EVENT_TYPES)[number];

export const OUTBOX_EVENT_STATUSES = [
  "pending",
  "dispatched",
  "processed",
  "failed",
  "cancelled",
] as const;
export type OutboxEventStatus = (typeof OUTBOX_EVENT_STATUSES)[number];

export const WHATSAPP_DIRECTIONS = ["inbound", "outbound"] as const;
export type WhatsAppDirection = (typeof WHATSAPP_DIRECTIONS)[number];

export const WHATSAPP_CHANNELS = [
  "whatsapp_cloud",
  "wa_me_fallback",
  "email_fallback",
] as const;
export type WhatsAppChannel = (typeof WHATSAPP_CHANNELS)[number];

export const WHATSAPP_MESSAGE_STATUSES = [
  "received",
  "queued",
  "sent",
  "fallback",
  "failed",
  "ignored",
] as const;
export type WhatsAppMessageStatus = (typeof WHATSAPP_MESSAGE_STATUSES)[number];

export const WHATSAPP_REPLY_ACTIONS = ["confirm", "cancel", "unknown"] as const;
export type WhatsAppReplyAction = (typeof WHATSAPP_REPLY_ACTIONS)[number];

/**
 * Local daily working window expressed in 24-hour `HH:mm` strings.
 */
export interface WorkingWindow {
  readonly startTime: string;
  readonly endTime: string;
}

export interface ExistingBookingInterval {
  readonly start: Date;
  readonly end: Date;
  readonly status: BookingStatus;
}

export type GroupTimeSlot = TimeSlot & {
  readonly remainingSpots: number;
  readonly capacity: number;
};

export interface ExistingGroupOccupancy {
  readonly start: Date;
  readonly end: Date;
  readonly bookedCount: number;
  readonly capacity?: number;
}
