import {
  adminResourceSchema,
  createResourceInputSchema
} from "@agenda-core/api";
import { createTenantResource, listTenantResources } from "@agenda-core/db";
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

export async function GET(request: Request, context: TenantRouteContext) {
  try {
    const { slug } = await context.params;
    const session = await requireTenantAdminSession(slug, request);

    const rows = await listTenantResources(getWebDb(), session.tenant.id);
    const resources = rows.map((row) =>
      adminResourceSchema.parse({
        id: row.id,
        name: row.name,
        kind: row.kind,
        isActive: row.isActive,
        createdAt: row.createdAt.toISOString()
      })
    );

    return jsonNoStore({ resources }, 200);
  } catch (error: unknown) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request, context: TenantRouteContext) {
  try {
    assertSameOriginIfPresent(request);

    const { slug } = await context.params;
    const session = await requireTenantAdminSession(slug, request);

    const rawBody = await parseJsonBody(request);
    const input = createResourceInputSchema.parse(rawBody);

    const created = await createTenantResource(getWebDb(), {
      tenantId: session.tenant.id,
      name: input.name,
      kind: input.kind,
      isActive: input.isActive
    });

    const payload = adminResourceSchema.parse({
      id: created.id,
      name: created.name,
      kind: created.kind,
      isActive: created.isActive,
      createdAt: created.createdAt.toISOString()
    });

    return jsonNoStore(payload, 201);
  } catch (error: unknown) {
    return apiErrorResponse(error);
  }
}
