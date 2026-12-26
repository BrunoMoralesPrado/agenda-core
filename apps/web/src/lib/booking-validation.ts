import {
  createBookingInputSchema,
  generalNoteSchema
} from "@agenda-core/api";
import { isValidCustomerNameCharacters } from "./booking-input";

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

export const INVALID_CUSTOMER_NAME_CHARS_MESSAGE =
  "Usa solo letras y espacios para tu nombre.";
export const INVALID_CUSTOMER_PHONE_MESSAGE =
  "Ingresa un número de teléfono válido (solo números, sin incluir el código de país).";

export function normalizePhoneForValidation(raw: string): string {
  return raw.trim().replace(/[\s\-()]+/g, "");
}

export function validateBookingFields(
  values: BookingFieldValues
): BookingFieldErrors {
  const errors: BookingFieldErrors = {};

  const trimmedName = values.customerName.trim();
  if (trimmedName.length > 0 && !isValidCustomerNameCharacters(trimmedName)) {
    errors.customerName = INVALID_CUSTOMER_NAME_CHARS_MESSAGE;
  } else {
    const nameResult = customerNameFieldSchema.safeParse(trimmedName);
    if (!nameResult.success) {
      errors.customerName =
        nameResult.error.issues[0]?.message ??
        "Escribe tu nombre para registrar la reserva.";
    }
  }

  const normalizedPhone = normalizePhoneForValidation(values.customerPhone);
  const phoneResult = customerPhoneFieldSchema.safeParse(normalizedPhone);
  if (!phoneResult.success) {
    errors.customerPhone = INVALID_CUSTOMER_PHONE_MESSAGE;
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
