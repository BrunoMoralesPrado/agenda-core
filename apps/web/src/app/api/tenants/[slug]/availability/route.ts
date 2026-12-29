import {
  availabilityQuerySchema,
  availabilityResponseSchema
} from "@agenda-core/api";
import { ResourceNotFoundError } from "@agenda-core/core";
import { getPublicTenantBySlug } from "@agenda-core/db";
import { resolveServiceResourceAndAvailability } from "../../../../../lib/availability-service";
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

    const { service, resource, slots } =
      await resolveServiceResourceAndAvailability(db, {
        tenant,
        serviceId: query.serviceId,
        resourceId: query.resourceId,
        date: query.date
      });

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
