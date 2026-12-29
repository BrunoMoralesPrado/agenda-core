import {
  adminServiceSchema,
  createServiceInputSchema
} from "@agenda-core/api";
import { createTenantService, listTenantServices } from "@agenda-core/db";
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

    const rows = await listTenantServices(getWebDb(), session.tenant.id);
    const services = rows.map((row) =>
      adminServiceSchema.parse({
        id: row.id,
        name: row.name,
        durationMinutes: row.durationMinutes,
        priceCents: row.priceCents,
        mode: row.mode,
        capacity: row.capacity,
        createdAt: row.createdAt.toISOString()
      })
    );

    return jsonNoStore({ services }, 200);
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
    const input = createServiceInputSchema.parse(rawBody);

    const created = await createTenantService(getWebDb(), {
      tenantId: session.tenant.id,
      name: input.name,
      durationMinutes: input.durationMinutes,
      priceCents: input.priceCents,
      mode: input.mode,
      capacity: input.capacity
    });

    const payload = adminServiceSchema.parse({
      id: created.id,
      name: created.name,
      durationMinutes: created.durationMinutes,
      priceCents: created.priceCents,
      mode: created.mode,
      capacity: created.capacity,
      createdAt: created.createdAt.toISOString()
    });

    return jsonNoStore(payload, 201);
  } catch (error: unknown) {
    return apiErrorResponse(error);
  }
}
