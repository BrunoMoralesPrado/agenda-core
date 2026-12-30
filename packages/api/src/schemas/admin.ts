import {
  ADMIN_USER_ROLES,
  DEFAULT_TIMEZONE,
  type ServiceMode,
} from "@agenda-core/core";
import { z } from "zod";
import {
  bookingResponseObjectSchema,
  bookingStatusSchema,
  calendarDateSchema,
  colorModeSchema,
  E164_PHONE_PATTERN,
  generalNoteSchema,
  isoDateTimeSchema,
  localTimeHmSchema,
  publicTenantSchema,
  resourceKindSchema,
  serviceModeSchema,
  tenantNicheSchema,
  themeIdSchema,
} from "./booking";

const MS_PER_UTC_DAY = 24 * 60 * 60 * 1000;
const MAX_ADMIN_BOOKINGS_RANGE_DAYS = 31;
const TENANT_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PASSWORD_LETTER_PATTERN = /\p{L}/u;
const PASSWORD_DIGIT_PATTERN = /\d/;

export const RESERVED_TENANT_SLUGS = [
  "admin",
  "api",
  "registro",
  "privacidad",
  "terminos",
  "login",
  "logout",
  "offline",
  "manifest.webmanifest",
  "sw.js",
  "icons",
  "_next",
  "favicon.ico",
] as const;

const RESERVED_TENANT_SLUG_SET: ReadonlySet<string> = new Set(
  RESERVED_TENANT_SLUGS,
);

function isValidIanaTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("es-MX", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

function hasValidServiceCapacityInvariant(
  mode: ServiceMode,
  capacity: number,
): boolean {
  return (
    (mode === "one_to_one" && capacity === 1) ||
    (mode === "group" && capacity > 1)
  );
}

export const adminUserRoleSchema = z.enum(ADMIN_USER_ROLES);

export const adminLoginInputSchema = z.object({
  tenantSlug: z
    .string()
    .trim()
    .min(1, "Ingresa el identificador del negocio."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Ingresa un correo electrónico válido."),
  password: z
    .string()
    .min(1, "Ingresa tu contraseña.")
    .max(128, "La contraseña no puede superar 128 caracteres."),
});

export const adminUserSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  displayName: z.string().min(1),
  role: adminUserRoleSchema,
});

export const adminSessionResponseSchema = z.object({
  user: adminUserSchema,
  tenant: publicTenantSchema,
});

export const adminBookingsQuerySchema = z
  .object({
    from: calendarDateSchema,
    to: calendarDateSchema,
    status: bookingStatusSchema.optional(),
    resourceId: z
      .string()
      .uuid("Selecciona un especialista o espacio válido.")
      .optional(),
  })
  .refine((query) => query.to >= query.from, {
    message: "La fecha final debe ser igual o posterior a la fecha inicial.",
    path: ["to"],
  })
  .refine(
    (query) => {
      const fromMs = Date.parse(`${query.from}T00:00:00Z`);
      const toMs = Date.parse(`${query.to}T00:00:00Z`);
      if (Number.isNaN(fromMs) || Number.isNaN(toMs) || toMs < fromMs) {
        return true;
      }
      const diffDays = Math.round((toMs - fromMs) / MS_PER_UTC_DAY);
      return diffDays <= MAX_ADMIN_BOOKINGS_RANGE_DAYS;
    },
    {
      message: "El rango de consulta no puede superar 31 días.",
      path: ["to"],
    },
  );

export const adminBookingItemSchema = bookingResponseObjectSchema
  .extend({
    resourceName: z.string(),
    serviceName: z.string(),
    serviceDurationMinutes: z.number().int().positive(),
    localDate: calendarDateSchema,
    localStart: localTimeHmSchema,
    localEnd: localTimeHmSchema,
    expiresAt: isoDateTimeSchema.nullable(),
  })
  .refine(
    (booking) => Date.parse(booking.endAt) > Date.parse(booking.startAt),
    {
      message: "La hora de fin debe ser posterior a la hora de inicio.",
      path: ["endAt"],
    },
  );

export const adminBookingsResponseSchema = z.object({
  tenantSlug: z.string().trim().min(1),
  timezone: z.string().trim().min(1),
  from: calendarDateSchema,
  to: calendarDateSchema,
  bookings: z.array(adminBookingItemSchema),
});

const resourceNameSchema = z
  .string()
  .trim()
  .min(2, "Escribe un nombre de al menos 2 caracteres.")
  .max(120, "El nombre no puede superar 120 caracteres.");

export const createResourceInputSchema = z.object({
  name: resourceNameSchema,
  kind: resourceKindSchema,
  isActive: z.boolean().optional(),
});

export const updateResourceInputSchema = z
  .object({
    name: resourceNameSchema.optional(),
    kind: resourceKindSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (input) =>
      input.name !== undefined ||
      input.kind !== undefined ||
      input.isActive !== undefined,
    {
      message: "Indica al menos un campo para actualizar el recurso.",
    },
  );

const serviceNameSchema = z
  .string()
  .trim()
  .min(2, "Escribe un nombre de al menos 2 caracteres.")
  .max(120, "El nombre no puede superar 120 caracteres.");

const serviceDurationMinutesSchema = z
  .number()
  .int("La duración debe ser un número entero en minutos.")
  .min(5, "La duración mínima es de 5 minutos.")
  .max(480, "La duración máxima es de 480 minutos.");

const servicePriceCentsSchema = z
  .number()
  .int("El precio debe expresarse en centavos enteros.")
  .min(0, "El precio no puede ser negativo.");

const serviceCapacitySchema = z
  .number()
  .int("El cupo debe ser un número entero.")
  .min(1, "El cupo mínimo es 1 persona.")
  .max(200, "El cupo máximo es 200 personas.");

export const createServiceInputSchema = z
  .object({
    name: serviceNameSchema,
    durationMinutes: serviceDurationMinutesSchema,
    priceCents: servicePriceCentsSchema,
    mode: serviceModeSchema,
    capacity: serviceCapacitySchema,
  })
  .refine(
    (input) => hasValidServiceCapacityInvariant(input.mode, input.capacity),
    {
      message:
        "Los servicios individuales requieren cupo igual a 1 y los servicios grupales requieren cupo mayor a 1.",
      path: ["capacity"],
    },
  );

export const updateServiceInputSchema = z
  .object({
    name: serviceNameSchema.optional(),
    durationMinutes: serviceDurationMinutesSchema.optional(),
    priceCents: servicePriceCentsSchema.optional(),
    mode: serviceModeSchema.optional(),
    capacity: serviceCapacitySchema.optional(),
  })
  .refine(
    (input) =>
      input.name !== undefined ||
      input.durationMinutes !== undefined ||
      input.priceCents !== undefined ||
      input.mode !== undefined ||
      input.capacity !== undefined,
    {
      message: "Indica al menos un campo para actualizar el servicio.",
    },
  )
  .refine(
    (input) => {
      if (input.mode !== undefined && input.capacity !== undefined) {
        return hasValidServiceCapacityInvariant(input.mode, input.capacity);
      }
      return true;
    },
    {
      message:
        "Los servicios individuales requieren cupo igual a 1 y los servicios grupales requieren cupo mayor a 1.",
      path: ["capacity"],
    },
  );

export const replaceWorkingScheduleItemSchema = z
  .object({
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

export const replaceWorkingSchedulesInputSchema = z.object({
  resourceId: z
    .string()
    .uuid("Selecciona un especialista o espacio válido.")
    .nullable()
    .optional(),
  items: z.array(replaceWorkingScheduleItemSchema),
});

export const createScheduleBlockInputSchema = z
  .object({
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
      .max(160, "El motivo del bloqueo no puede superar 160 caracteres.")
      .nullable()
      .optional(),
  })
  .refine((block) => Date.parse(block.endAt) > Date.parse(block.startAt), {
    message: "La hora de fin del bloqueo debe ser posterior a la hora de inicio.",
    path: ["endAt"],
  });

export const adminResourceSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1),
  kind: resourceKindSchema,
  isActive: z.boolean(),
  createdAt: isoDateTimeSchema,
});

export const adminServiceSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1),
  durationMinutes: z.number().int().positive(),
  priceCents: z.number().int().nonnegative(),
  mode: serviceModeSchema,
  capacity: z.number().int().positive(),
  createdAt: isoDateTimeSchema,
});

export const adminScheduleSchema = z.object({
  id: z.string().uuid(),
  resourceId: z.string().uuid().nullable(),
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: localTimeHmSchema,
  endTime: localTimeHmSchema,
  isActive: z.boolean(),
});

export const adminScheduleBlockSchema = z.object({
  id: z.string().uuid(),
  resourceId: z.string().uuid().nullable(),
  startAt: isoDateTimeSchema,
  endAt: isoDateTimeSchema,
  reason: z.string().nullable(),
});

export const adminSchedulesResponseSchema = z.object({
  schedules: z.array(adminScheduleSchema),
  blocks: z.array(adminScheduleBlockSchema),
});

export const adminRegisterInputSchema = z.object({
  businessName: z
    .string()
    .trim()
    .min(2, "Escribe el nombre de tu negocio (mínimo 2 caracteres).")
    .max(120, "El nombre del negocio no puede superar 120 caracteres."),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "El identificador del enlace debe tener al menos 3 caracteres.")
    .max(60, "El identificador del enlace no puede superar 60 caracteres.")
    .regex(
      TENANT_SLUG_PATTERN,
      "Usa solo letras minúsculas, números y guiones intermedios (por ejemplo, mi-consultorio).",
    )
    .refine((slug) => !RESERVED_TENANT_SLUG_SET.has(slug), {
      message:
        "Este identificador está reservado por el sistema. Elige otro para tu negocio.",
    }),
  niche: tenantNicheSchema,
  timezone: z
    .string()
    .trim()
    .min(1, "Selecciona una zona horaria válida.")
    .refine(isValidIanaTimeZone, {
      message: "Selecciona una zona horaria válida.",
    })
    .default(DEFAULT_TIMEZONE),
  displayName: z
    .string()
    .trim()
    .min(2, "Escribe tu nombre (mínimo 2 caracteres).")
    .max(120, "Tu nombre no puede superar 120 caracteres."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Ingresa un correo electrónico válido."),
  password: z
    .string()
    .min(10, "La contraseña debe tener al menos 10 caracteres.")
    .max(128, "La contraseña no puede superar 128 caracteres.")
    .refine(
      (value) =>
        PASSWORD_LETTER_PATTERN.test(value) &&
        PASSWORD_DIGIT_PATTERN.test(value),
      {
        message: "La contraseña debe incluir al menos una letra y un número.",
      },
    ),
  acceptTerms: z.literal(true, {
    errorMap: () => ({
      message:
        "Debes aceptar los términos y condiciones para crear tu cuenta.",
    }),
  }),
  acceptPrivacy: z.literal(true, {
    errorMap: () => ({
      message: "Debes aceptar el aviso de privacidad para crear tu cuenta.",
    }),
  }),
  themeId: themeIdSchema.optional(),
  colorMode: colorModeSchema.optional(),
});

export const adminCreateBookingInputSchema = z
  .object({
    resourceId: z
      .string()
      .uuid("Selecciona un especialista o espacio válido."),
    serviceId: z.string().uuid("Selecciona un servicio válido."),
    startAt: isoDateTimeSchema,
    endAt: isoDateTimeSchema,
    customerName: z
      .string()
      .trim()
      .min(2, "Escribe el nombre de la persona para registrar la cita.")
      .max(120, "El nombre no puede superar 120 caracteres."),
    customerPhone: z
      .string()
      .trim()
      .regex(
        E164_PHONE_PATTERN,
        "Ingresa un teléfono válido con código de país (por ejemplo, +525500000101).",
      ),
    generalNote: generalNoteSchema.optional(),
    status: z.enum(["pending", "confirmed"]).optional(),
  })
  .refine((input) => Date.parse(input.endAt) > Date.parse(input.startAt), {
    message: "La hora de fin debe ser posterior a la hora de inicio.",
    path: ["endAt"],
  });

export const adminBookingsSummaryQuerySchema = z.object({
  year: z.coerce
    .number({
      invalid_type_error: "Indica un año válido entre 2020 y 2100.",
    })
    .int("El año debe ser un número entero.")
    .min(2020, "El año mínimo de consulta es 2020.")
    .max(2100, "El año máximo de consulta es 2100."),
  resourceId: z
    .string()
    .uuid("Selecciona un especialista o espacio válido.")
    .optional(),
});

export const adminBookingsSummaryDaySchema = z.object({
  date: calendarDateSchema,
  totalCount: z.number().int().nonnegative(),
  confirmedCount: z.number().int().nonnegative(),
  pendingCount: z.number().int().nonnegative(),
  cancelledCount: z.number().int().nonnegative(),
  hasBlock: z.boolean(),
});

export const adminBookingsSummaryResponseSchema = z.object({
  tenantSlug: z.string().trim().min(1),
  timezone: z.string().trim().min(1),
  year: z.number().int().min(2020).max(2100),
  days: z.array(adminBookingsSummaryDaySchema),
});

export const updateTenantAppearanceInputSchema = z.object({
  themeId: themeIdSchema,
  colorMode: colorModeSchema,
});

export type AdminLoginInput = z.infer<typeof adminLoginInputSchema>;
export type AdminUser = z.infer<typeof adminUserSchema>;
export type AdminSessionResponse = z.infer<typeof adminSessionResponseSchema>;
export type AdminBookingsQuery = z.infer<typeof adminBookingsQuerySchema>;
export type AdminBookingItem = z.infer<typeof adminBookingItemSchema>;
export type AdminBookingsResponse = z.infer<typeof adminBookingsResponseSchema>;
export type CreateResourceInput = z.infer<typeof createResourceInputSchema>;
export type UpdateResourceInput = z.infer<typeof updateResourceInputSchema>;
export type CreateServiceInput = z.infer<typeof createServiceInputSchema>;
export type UpdateServiceInput = z.infer<typeof updateServiceInputSchema>;
export type ReplaceWorkingScheduleItem = z.infer<
  typeof replaceWorkingScheduleItemSchema
>;
export type ReplaceWorkingSchedulesInput = z.infer<
  typeof replaceWorkingSchedulesInputSchema
>;
export type CreateScheduleBlockInput = z.infer<
  typeof createScheduleBlockInputSchema
>;
export type AdminResource = z.infer<typeof adminResourceSchema>;
export type AdminService = z.infer<typeof adminServiceSchema>;
export type AdminSchedule = z.infer<typeof adminScheduleSchema>;
export type AdminScheduleBlock = z.infer<typeof adminScheduleBlockSchema>;
export type AdminSchedulesResponse = z.infer<
  typeof adminSchedulesResponseSchema
>;
export type AdminRegisterInput = z.infer<typeof adminRegisterInputSchema>;
export type AdminCreateBookingInput = z.infer<
  typeof adminCreateBookingInputSchema
>;
export type AdminBookingsSummaryQuery = z.infer<
  typeof adminBookingsSummaryQuerySchema
>;
export type AdminBookingsSummaryDay = z.infer<
  typeof adminBookingsSummaryDaySchema
>;
export type AdminBookingsSummaryResponse = z.infer<
  typeof adminBookingsSummaryResponseSchema
>;
export type UpdateTenantAppearanceInput = z.infer<
  typeof updateTenantAppearanceInputSchema
>;
