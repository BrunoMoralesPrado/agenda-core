import {
  adminServiceSchema,
  updateServiceInputSchema
} from "@agenda-core/api";
import { ResourceNotFoundError } from "@agenda-core/core";
import { isValidUuid, updateTenantService } from "@agenda-core/db";
import {
  assertSameOriginIfPresent,
  requireTenantAdminSession
} from "../../../../../../../lib/admin-auth";
import { getWebDb } from "../../../../../../../lib/db";
import {
  apiErrorResponse,
  jsonNoStore,
  parseJsonBody
} from "../../../../../../../lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface AdminServiceRouteContext {
  params: Promise<{ slug: string; serviceId: string }>;
}

export async function PATCH(
  request: Request,
  context: AdminServiceRouteContext
) {
  try {
    assertSameOriginIfPresent(request);

    const { slug, serviceId } = await context.params;
    const session = await requireTenantAdminSession(slug, request);

    const normalizedServiceId = serviceId.trim();
    if (!isValidUuid(normalizedServiceId)) {
      throw new ResourceNotFoundError("No encontramos el servicio solicitado.");
    }

    const rawBody = await parseJsonBody(request);
    const input = updateServiceInputSchema.parse(rawBody);

    const updated = await updateTenantService(getWebDb(), {
      tenantId: session.tenant.id,
      serviceId: normalizedServiceId,
      name: input.name,
      durationMinutes: input.durationMinutes,
      priceCents: input.priceCents,
      mode: input.mode,
      capacity: input.capacity
    });

    if (!updated) {
      throw new ResourceNotFoundError("No encontramos el servicio solicitado.");
    }

    const payload = adminServiceSchema.parse({
      id: updated.id,
      name: updated.name,
      durationMinutes: updated.durationMinutes,
      priceCents: updated.priceCents,
      mode: updated.mode,
      capacity: updated.capacity,
      createdAt: updated.createdAt.toISOString()
    });

    return jsonNoStore(payload, 200);
  } catch (error: unknown) {
    return apiErrorResponse(error);
  }
}
