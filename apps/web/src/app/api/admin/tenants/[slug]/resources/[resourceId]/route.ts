import {
  adminResourceSchema,
  updateResourceInputSchema
} from "@agenda-core/api";
import { ResourceNotFoundError } from "@agenda-core/core";
import { isValidUuid, updateTenantResource } from "@agenda-core/db";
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

interface AdminResourceRouteContext {
  params: Promise<{ slug: string; resourceId: string }>;
}

export async function PATCH(
  request: Request,
  context: AdminResourceRouteContext
) {
  try {
    assertSameOriginIfPresent(request);

    const { slug, resourceId } = await context.params;
    const session = await requireTenantAdminSession(slug, request);

    const normalizedResourceId = resourceId.trim();
    if (!isValidUuid(normalizedResourceId)) {
      throw new ResourceNotFoundError("No encontramos el recurso solicitado.");
    }

    const rawBody = await parseJsonBody(request);
    const input = updateResourceInputSchema.parse(rawBody);

    const updated = await updateTenantResource(getWebDb(), {
      tenantId: session.tenant.id,
      resourceId: normalizedResourceId,
      name: input.name,
      kind: input.kind,
      isActive: input.isActive
    });

    if (!updated) {
      throw new ResourceNotFoundError("No encontramos el recurso solicitado.");
    }

    const payload = adminResourceSchema.parse({
      id: updated.id,
      name: updated.name,
      kind: updated.kind,
      isActive: updated.isActive,
      createdAt: updated.createdAt.toISOString()
    });

    return jsonNoStore(payload, 200);
  } catch (error: unknown) {
    return apiErrorResponse(error);
  }
}
