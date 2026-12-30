import {
  BOOKING_STATUSES,
  COLOR_MODES,
  isValidIsoDate,
  RESOURCE_KINDS,
  SERVICE_MODES,
  TENANT_NICHES,
  THEME_IDS,
} from "@agenda-core/core";
import { z } from "zod";

export const E164_PHONE_PATTERN = /^\+[1-9]\d{7,14}$/;
const DATE_ISO_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const LOCAL_TIME_HM_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const CLINICAL_DATA_PATTERN =
  /\b(diagn[oó]stic[oa]s?|expediente(?:\s+cl[ií]nico)?|historia\s+cl[ií]nica|receta(?:\s+m[eé]dica)?|padecimientos?|enfermedad(?:es)?|s[ií]ntomas?|medicamentos?|f[aá]rmacos?|tratamiento\s+m[eé]dico)\b/iu;

export const isoDateTimeSchema = z.string().datetime({
  offset: true,
  message: "La fecha y hora deben enviarse en formato ISO 8601 con zona horaria.",
});

export const calendarDateSchema = z
  .string()
  .regex(DATE_ISO_PATTERN, "Indica la fecha en formato YYYY-MM-DD.")
  .refine(isValidIsoDate, {
    message: "La fecha seleccionada no existe en el calendario.",
  });

export const localTimeHmSchema = z
  .string()
  .regex(LOCAL_TIME_HM_PATTERN, "La hora local debe tener el formato HH:mm.");

export const tenantNicheSchema = z.enum(TENANT_NICHES);

export const themeIdSchema = z.enum(THEME_IDS);

export const colorModeSchema = z.enum(COLOR_MODES);

export const resourceKindSchema = z.enum(RESOURCE_KINDS);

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

export const bookingResponseObjectSchema = z.object({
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
});

export const bookingResponseSchema = bookingResponseObjectSchema.refine(
  (booking) => Date.parse(booking.endAt) > Date.parse(booking.startAt),
  {
    message: "La hora de fin debe ser posterior a la hora de inicio.",
    path: ["endAt"],
  },
);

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

export const publicTenantSchema = z.object({
  id: z.string().uuid(),
  slug: z.string().trim().min(1),
  name: z.string().trim().min(1),
  timezone: z.string().trim().min(1),
  niche: tenantNicheSchema,
  themeId: themeIdSchema.optional(),
  colorMode: colorModeSchema.optional(),
});

export const publicResourceSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1),
  kind: resourceKindSchema,
});

export const publicServiceSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1),
  durationMinutes: z.number().int().positive(),
  priceCents: z.number().int().nonnegative(),
  mode: serviceModeSchema,
  capacity: z.number().int().positive(),
});

export const tenantCatalogResponseSchema = z.object({
  tenant: publicTenantSchema,
  resources: z.array(publicResourceSchema),
  services: z.array(publicServiceSchema),
});

export const availableSlotSchema = z
  .object({
    startAt: isoDateTimeSchema,
    endAt: isoDateTimeSchema,
    localStart: localTimeHmSchema,
    localEnd: localTimeHmSchema,
    remainingSpots: z.number().int().positive().optional(),
    capacity: z.number().int().positive().optional(),
  })
  .refine((slot) => Date.parse(slot.endAt) > Date.parse(slot.startAt), {
    message: "La hora de fin debe ser posterior a la hora de inicio.",
    path: ["endAt"],
  });

export const workingScheduleSchema = z
  .object({
    id: z.string().uuid("El identificador del horario no es válido.").optional(),
    resourceId: z
      .string()
      .uuid("Selecciona un especialista o espacio válido.")
      .nullable()
      .optional(),
    dayOfWeek: z
      .number()
      .int("El día de la semana debe ser un número entero.")
      .min(0, "El día de la semana debe estar entre 0 y 6.")
      .max(6, "El día de la semana debe estar entre 0 y 6."),
    startTime: localTimeHmSchema,
    endTime: localTimeHmSchema,
    isActive: z.boolean(),
  })
  .refine((schedule) => schedule.startTime < schedule.endTime, {
    message: "La hora de cierre debe ser posterior a la hora de apertura.",
    path: ["endTime"],
  });

export const scheduleBlockSchema = z
  .object({
    id: z.string().uuid("El identificador del bloqueo no es válido.").optional(),
    resourceId: z
      .string()
      .uuid("Selecciona un especialista o espacio válido.")
      .nullable()
      .optional(),
    startAt: isoDateTimeSchema,
    endAt: isoDateTimeSchema,
    reason: z
      .string()
      .trim()
      .max(240, "El motivo del bloqueo no puede superar 240 caracteres.")
      .nullable()
      .optional(),
  })
  .refine((block) => Date.parse(block.endAt) > Date.parse(block.startAt), {
    message: "La hora de fin del bloqueo debe ser posterior a la hora de inicio.",
    path: ["endAt"],
  });

export const availabilityResponseSchema = z.object({
  tenantSlug: z.string().trim().min(1),
  timezone: z.string().trim().min(1),
  date: calendarDateSchema,
  serviceId: z.string().uuid(),
  resourceId: z.string().uuid(),
  durationMinutes: z.number().int().positive(),
  slots: z.array(availableSlotSchema),
});

export type CreateBookingInput = z.infer<typeof createBookingInputSchema>;
export type AvailabilityQuery = z.infer<typeof availabilityQuerySchema>;
export type BookingResponse = z.infer<typeof bookingResponseSchema>;
export type AvailabilityEventType = z.infer<typeof availabilityEventTypeSchema>;
export type AvailabilityEvent = z.infer<typeof availabilityEventSchema>;
export type ApiErrorResponse = z.infer<typeof apiErrorResponseSchema>;
export type PublicTenantResponse = z.infer<typeof publicTenantSchema>;
export type PublicResource = z.infer<typeof publicResourceSchema>;
export type PublicService = z.infer<typeof publicServiceSchema>;
export type TenantCatalogResponse = z.infer<typeof tenantCatalogResponseSchema>;
export type AvailableSlot = z.infer<typeof availableSlotSchema>;
export type WorkingSchedule = z.infer<typeof workingScheduleSchema>;
export type ScheduleBlock = z.infer<typeof scheduleBlockSchema>;
export type AvailabilityResponse = z.infer<typeof availabilityResponseSchema>;
