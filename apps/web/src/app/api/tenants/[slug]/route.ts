import { tenantCatalogResponseSchema } from "@agenda-core/api";
import { ResourceNotFoundError } from "@agenda-core/core";
import { getTenantCatalogBySlug } from "@agenda-core/db";
import { getWebDb } from "../../../../lib/db";
import {
  apiErrorResponse,
  jsonNoStore,
  type TenantRouteContext
} from "../../../../lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: TenantRouteContext) {
  try {
    const { slug } = await context.params;
    const catalog = await getTenantCatalogBySlug(getWebDb(), slug);

    if (!catalog) {
      throw new ResourceNotFoundError("No encontramos ese negocio.");
    }

    const payload = tenantCatalogResponseSchema.parse({
      tenant: {
        id: catalog.tenant.id,
        slug: catalog.tenant.slug,
        name: catalog.tenant.name,
        timezone: catalog.tenant.timezone,
        niche: catalog.tenant.niche
      },
      resources: catalog.resources.map((resource) => ({
        id: resource.id,
        name: resource.name,
        kind: resource.kind
      })),
      services: catalog.services.map((service) => ({
        id: service.id,
        name: service.name,
        durationMinutes: service.durationMinutes,
        priceCents: service.priceCents,
        mode: service.mode,
        capacity: service.capacity
      }))
    });

    return jsonNoStore(payload, 200);
  } catch (error: unknown) {
    return apiErrorResponse(error);
  }
}
