import {
  availabilityQuerySchema,
  availabilityResponseSchema
} from "@agenda-core/api";
import {
  calculateAvailableSlots,
  DEFAULT_WORKING_WINDOW,
  formatInTimeZone,
  localDateTimeToUtc,
  ResourceNotFoundError
} from "@agenda-core/core";
import {
  getPublicTenantBySlug,
  getTenantServiceAndResource,
  listBlockingBookingsForRange,
  withTenant
} from "@agenda-core/db";
import { getWebDb } from "../../../../../lib/db";
import {
  apiErrorResponse,
  jsonNoStore,
  type TenantRouteContext
} from "../../../../../lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: TenantRouteContext) {
  try {
    const { searchParams } = new URL(request.url);
    const query = availabilityQuerySchema.parse({
      date: searchParams.get("date") ?? undefined,
      serviceId: searchParams.get("serviceId") ?? undefined,
      resourceId: searchParams.get("resourceId") ?? undefined
    });

    const { slug } = await context.params;
    const db = getWebDb();
    const tenant = await getPublicTenantBySlug(db, slug);

    if (!tenant) {
      throw new ResourceNotFoundError("No encontramos ese negocio.");
    }

    const { service, resource, existingBookings } = await withTenant(
      db,
      tenant.id,
      async (tx) => {
        const resolved = await getTenantServiceAndResource(tx, {
          tenantId: tenant.id,
          serviceId: query.serviceId,
          resourceId: query.resourceId
        });

        const rangeStart = localDateTimeToUtc(
          query.date,
          DEFAULT_WORKING_WINDOW.startTime,
          tenant.timezone
        );
        const rangeEnd = localDateTimeToUtc(
          query.date,
          DEFAULT_WORKING_WINDOW.endTime,
          tenant.timezone
        );

        const blockingBookings = await listBlockingBookingsForRange(tx, {
          tenantId: tenant.id,
          resourceId: resolved.resource.id,
          rangeStart,
          rangeEnd
        });

        return {
          service: resolved.service,
          resource: resolved.resource,
          existingBookings: blockingBookings
        };
      }
    );

    const availableSlots = calculateAvailableSlots({
      date: query.date,
      timeZone: tenant.timezone,
      window: DEFAULT_WORKING_WINDOW,
      durationMinutes: service.durationMinutes,
      existingBookings
    });

    const slots = availableSlots.map((slot) => ({
      startAt: slot.start.toISOString(),
      endAt: slot.end.toISOString(),
      localStart: formatInTimeZone(slot.start, tenant.timezone).time,
      localEnd: formatInTimeZone(slot.end, tenant.timezone).time
    }));

    const payload = availabilityResponseSchema.parse({
      tenantSlug: tenant.slug,
      timezone: tenant.timezone,
      date: query.date,
      serviceId: service.id,
      resourceId: resource.id,
      durationMinutes: service.durationMinutes,
      slots
    });

    return jsonNoStore(payload, 200);
  } catch (error: unknown) {
    return apiErrorResponse(error);
  }
}
