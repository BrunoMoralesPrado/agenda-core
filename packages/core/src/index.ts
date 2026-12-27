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
  OUTBOX_EVENT_STATUSES,
  OUTBOX_EVENT_TYPES,
  RESOURCE_KINDS,
  SERVICE_MODES,
  TENANT_NICHES,
  WHATSAPP_CHANNELS,
  WHATSAPP_DIRECTIONS,
  WHATSAPP_MESSAGE_STATUSES,
  WHATSAPP_REPLY_ACTIONS,
  type BookingStatus,
  type ExistingBookingInterval,
  type ExistingGroupOccupancy,
  type GroupTimeSlot,
  type OutboxEventStatus,
  type OutboxEventType,
  type ResourceKind,
  type ServiceMode,
  type TenantNiche,
  type TimeSlot,
  type WhatsAppChannel,
  type WhatsAppDirection,
  type WhatsAppMessageStatus,
  type WhatsAppReplyAction,
  type WorkingWindow,
} from "./types";

export {
  DEFAULT_TIMEZONE,
  formatInTimeZone,
  getDayOfWeekInTimeZone,
  isValidIsoDate,
  localDateTimeToUtc,
} from "./timezone";

export {
  calculateAvailableGroupSlots,
  calculateAvailableSlots,
  DEFAULT_WORKING_WINDOW,
  isTimeSlotWithinWorkingWindows,
  slotsOverlap,
  type CalculateAvailableGroupSlotsParams,
  type CalculateAvailableSlotsParams,
} from "./slots";

export {
  buildWaMeFallbackUrl,
  computePendingBookingExpiresAt,
  DEFAULT_PENDING_EXPIRATION_MINUTES,
  parseWhatsAppReplyAction,
  verifyWhatsAppSignature,
} from "./whatsapp";
