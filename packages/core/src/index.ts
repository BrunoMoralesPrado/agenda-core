export {
  BookingConflictError,
  DEFAULT_BOOKING_CONFLICT_MESSAGE,
  DomainError,
  InvalidTimeSlotError,
  ResourceNotFoundError,
  TenantContextMissingError,
} from "./errors";

export {
  BOOKING_STATUSES,
  RESOURCE_KINDS,
  SERVICE_MODES,
  TENANT_NICHES,
  type BookingStatus,
  type ExistingBookingInterval,
  type ResourceKind,
  type ServiceMode,
  type TenantNiche,
  type TimeSlot,
  type WorkingWindow,
} from "./types";

export {
  DEFAULT_TIMEZONE,
  formatInTimeZone,
  isValidIsoDate,
  localDateTimeToUtc,
} from "./timezone";

export {
  calculateAvailableSlots,
  DEFAULT_WORKING_WINDOW,
  slotsOverlap,
  type CalculateAvailableSlotsParams,
} from "./slots";
