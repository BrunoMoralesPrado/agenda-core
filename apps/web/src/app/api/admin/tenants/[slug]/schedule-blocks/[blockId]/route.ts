import { ResourceNotFoundError } from "@agenda-core/core";
import { deleteScheduleBlock, isValidUuid } from "@agenda-core/db";
import {
  assertSameOriginIfPresent,
  requireTenantAdminSession
} from "../../../../../../../lib/admin-auth";
import { getWebDb } from "../../../../../../../lib/db";
import { apiErrorResponse, jsonNoStore } from "../../../../../../../lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface AdminScheduleBlockRouteContext {
  params: Promise<{ slug: string; blockId: string }>;
}

export async function DELETE(
  request: Request,
  context: AdminScheduleBlockRouteContext
) {
  try {
    assertSameOriginIfPresent(request);

    const { slug, blockId } = await context.params;
    const session = await requireTenantAdminSession(slug, request);

    const normalizedBlockId = blockId.trim();
    if (!isValidUuid(normalizedBlockId)) {
      throw new ResourceNotFoundError(
        "No encontramos el bloqueo de horario solicitado."
      );
    }

    const deleted = await deleteScheduleBlock(getWebDb(), {
      tenantId: session.tenant.id,
      blockId: normalizedBlockId
    });

    if (!deleted) {
      throw new ResourceNotFoundError(
        "No encontramos el bloqueo de horario solicitado."
      );
    }

    return jsonNoStore({ deleted: true as const }, 200);
  } catch (error: unknown) {
    return apiErrorResponse(error);
  }
}
