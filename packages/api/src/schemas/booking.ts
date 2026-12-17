import {
  BOOKING_STATUSES,
  isValidIsoDate,
  SERVICE_MODES,
} from "@agenda-core/core";
import { z } from "zod";

const E164_PHONE_PATTERN = /^\+[1-9]\d{7,14}$/;
const DATE_ISO_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const CLINICAL_DATA_PATTERN =
  /\b(diagn[oó]stic[oa]s?|expediente(?:\s+cl[ií]nico)?|historia\s+cl[ií]nica|receta(?:\s+m[eé]dica)?|padecimientos?|enfermedad(?:es)?|s[ií]ntomas?|medicamentos?|f[aá]rmacos?|tratamiento\s+m[eé]dico)\b/iu;

const isoDateTimeSchema = z.string().datetime({
  offset: true,
  message: "La fecha y hora deben enviarse en formato ISO 8601 con zona horaria.",
});

const calendarDateSchema = z
  .string()
  .regex(DATE_ISO_PATTERN, "Indica la fecha en formato YYYY-MM-DD.")
  .refine(isValidIsoDate, {
    message: "La fecha seleccionada no existe en el calendario.",
  });

export const serviceModeSchema = z.enum(SERVICE_MODES);

export const bookingStatusSchema = z.enum(BOOKING_STATUSES);

export const generalNoteSchema = z
  .string()
  .trim()
  .max(160, "Escribe un motivo breve de máximo 160 caracteres.")
  .refine(
    (value) => value.length === 0 || !CLINICAL_DATA_PATTERN.test(value),
    {
      message:
        "Escribe solo el motivo general de la cita (por ejemplo, primera visita o seguimiento), sin incluir diagnósticos ni datos médicos.",
    },
  );

export const createBookingInputSchema = z
  .object({
    tenantId: z
      .string()
      .uuid("El identificador del negocio no es válido.")
      .optional(),
    resourceId: z
      .string()
      .uuid("Selecciona un especialista o espacio válido."),
    serviceId: z.string().uuid("Selecciona un servicio válido."),
    mode: serviceModeSchema.optional(),
    startAt: isoDateTimeSchema,
    endAt: isoDateTimeSchema,
    customerName: z
      .string()
      .trim()
      .min(2, "Escribe tu nombre para registrar la reserva.")
      .max(120, "El nombre no puede superar 120 caracteres."),
    customerPhone: z
      .string()
      .trim()
      .regex(
        E164_PHONE_PATTERN,
        "Ingresa un teléfono válido con código de país (por ejemplo, +525500000101).",
      ),
    generalNote: generalNoteSchema.optional(),
  })
  .refine((input) => Date.parse(input.endAt) > Date.parse(input.startAt), {
    message: "La hora de fin debe ser posterior a la hora de inicio.",
    path: ["endAt"],
  });

export const availabilityQuerySchema = z.object({
  serviceId: z.string().uuid("Selecciona un servicio válido."),
  resourceId: z
    .string()
    .uuid("Selecciona un especialista o espacio válido.")
    .optional(),
  date: calendarDateSchema,
});

export const bookingResponseSchema = z
  .object({
    id: z.string().uuid(),
    tenantId: z.string().uuid(),
    resourceId: z.string().uuid(),
    serviceId: z.string().uuid(),
    mode: serviceModeSchema,
    status: bookingStatusSchema,
    startAt: isoDateTimeSchema,
    endAt: isoDateTimeSchema,
    customerName: z.string().trim().min(1),
    customerPhone: z.string().trim().regex(E164_PHONE_PATTERN),
    generalNote: z.string().max(160).nullable().optional(),
    createdAt: isoDateTimeSchema,
  })
  .refine((booking) => Date.parse(booking.endAt) > Date.parse(booking.startAt), {
    message: "La hora de fin debe ser posterior a la hora de inicio.",
    path: ["endAt"],
  });

export const availabilityEventTypeSchema = z.enum([
  "slot_occupied",
  "slot_released",
  "booking_confirmed",
]);

export const availabilityEventSchema = z
  .object({
    type: availabilityEventTypeSchema,
    tenantSlug: z.string().trim().min(1),
    resourceId: z.string().uuid(),
    serviceId: z.string().uuid().optional(),
    startAt: isoDateTimeSchema,
    endAt: isoDateTimeSchema,
    emittedAt: isoDateTimeSchema,
  })
  .refine((event) => Date.parse(event.endAt) > Date.parse(event.startAt), {
    message: "La hora de fin del evento debe ser posterior a la hora de inicio.",
    path: ["endAt"],
  });

export const apiErrorResponseSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  details: z.unknown().optional(),
});

export type CreateBookingInput = z.infer<typeof createBookingInputSchema>;
export type AvailabilityQuery = z.infer<typeof availabilityQuerySchema>;
export type BookingResponse = z.infer<typeof bookingResponseSchema>;
export type AvailabilityEventType = z.infer<typeof availabilityEventTypeSchema>;
export type AvailabilityEvent = z.infer<typeof availabilityEventSchema>;
export type ApiErrorResponse = z.infer<typeof apiErrorResponseSchema>;
