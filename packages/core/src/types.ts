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
