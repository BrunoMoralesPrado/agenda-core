import {
  createBookingInputSchema,
  generalNoteSchema
} from "@agenda-core/api";

export type BookingFieldName =
  | "customerName"
  | "customerPhone"
  | "generalNote";

export interface BookingFieldValues {
  readonly customerName: string;
  readonly customerPhone: string;
  readonly generalNote?: string;
}

export type BookingFieldErrors = Partial<Record<BookingFieldName, string>>;

const bookingFieldShape = createBookingInputSchema.innerType().shape;
const customerNameFieldSchema = bookingFieldShape.customerName;
const customerPhoneFieldSchema = bookingFieldShape.customerPhone;

export function normalizePhoneForValidation(raw: string): string {
  return raw.trim().replace(/[\s\-()]+/g, "");
}

export function validateBookingFields(
  values: BookingFieldValues
): BookingFieldErrors {
  const errors: BookingFieldErrors = {};

  const nameResult = customerNameFieldSchema.safeParse(values.customerName);
  if (!nameResult.success) {
    errors.customerName =
      nameResult.error.issues[0]?.message ??
      "Escribe tu nombre para registrar la reserva.";
  }

  const normalizedPhone = normalizePhoneForValidation(values.customerPhone);
  const phoneResult = customerPhoneFieldSchema.safeParse(normalizedPhone);
  if (!phoneResult.success) {
    errors.customerPhone =
      phoneResult.error.issues[0]?.message ??
      "Ingresa un teléfono válido con código de país (por ejemplo, +525500000101).";
  }

  if (values.generalNote !== undefined) {
    const noteResult = generalNoteSchema.safeParse(values.generalNote);
    if (!noteResult.success) {
      errors.generalNote =
        noteResult.error.issues[0]?.message ??
        "Escribe un motivo breve de máximo 160 caracteres.";
    }
  }

  return errors;
}
