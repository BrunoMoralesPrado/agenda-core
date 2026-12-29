import { ADMIN_USER_ROLES, type ServiceMode } from "@agenda-core/core";
import { z } from "zod";
import {
  bookingResponseObjectSchema,
  bookingStatusSchema,
  calendarDateSchema,
  isoDateTimeSchema,
  localTimeHmSchema,
  publicTenantSchema,
  resourceKindSchema,
  serviceModeSchema,
} from "./booking";

const MS_PER_UTC_DAY = 24 * 60 * 60 * 1000;
const MAX_ADMIN_BOOKINGS_RANGE_DAYS = 31;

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
