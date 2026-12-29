import { updateTenantAppearanceInputSchema } from "@agenda-core/api";
import { ResourceNotFoundError } from "@agenda-core/core";
import { updateTenantAppearance } from "@agenda-core/db";
import {
  assertSameOriginIfPresent,
  requireTenantAdminSession
} from "../../../../../../lib/admin-auth";
import { getWebDb } from "../../../../../../lib/db";
import {
  apiErrorResponse,
  jsonNoStore,
  parseJsonBody,
  type TenantRouteContext
} from "../../../../../../lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request, context: TenantRouteContext) {
  try {
    assertSameOriginIfPresent(request);

    const { slug } = await context.params;
    const session = await requireTenantAdminSession(slug, request);

    const rawBody = await parseJsonBody(request);
    const input = updateTenantAppearanceInputSchema.parse(rawBody);

    const updated = await updateTenantAppearance(getWebDb(), {
      tenantId: session.tenant.id,
      themeId: input.themeId,
      colorMode: input.colorMode
    });

    if (!updated) {
      throw new ResourceNotFoundError("No encontramos ese negocio.");
    }

    return jsonNoStore(
      {
        themeId: input.themeId,
        colorMode: input.colorMode
      },
      200
    );
  } catch (error: unknown) {
    return apiErrorResponse(error);
  }
}
