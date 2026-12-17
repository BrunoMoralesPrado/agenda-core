export {
  apiErrorResponseSchema,
  availabilityEventSchema,
  availabilityEventTypeSchema,
  availabilityQuerySchema,
  bookingResponseSchema,
  bookingStatusSchema,
  createBookingInputSchema,
  generalNoteSchema,
  serviceModeSchema,
  type ApiErrorResponse,
  type AvailabilityEvent,
  type AvailabilityEventType,
  type AvailabilityQuery,
  type BookingResponse,
  type CreateBookingInput,
} from "./schemas/booking";

export {
  toApiError,
  type ApiErrorResult,
  type ValidationIssueDetail,
} from "./errors";
