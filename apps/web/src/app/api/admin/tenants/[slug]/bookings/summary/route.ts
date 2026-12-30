import {
  adminBookingsSummaryQuerySchema,
  adminBookingsSummaryResponseSchema
} from "@agenda-core/api";
import { listTenantBookingsSummaryByYear } from "@agenda-core/db";
import { requireTenantAdminSession } from "../../../../../../../lib/admin-auth";
import { getWebDb } from "../../../../../../../lib/db";
import {
  apiErrorResponse,
  jsonNoStore,
  type TenantRouteContext
} from "../../../../../../../lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: TenantRouteContext) {
  try {
    const { slug } = await context.params;
    const session = await requireTenantAdminSession(slug, request);

    const { searchParams } = new URL(request.url);
    const rawYear = searchParams.get("year")?.trim();
    const rawResourceId = searchParams.get("resourceId")?.trim();

    const query = adminBookingsSummaryQuerySchema.parse({
      year: rawYear && rawYear.length > 0 ? rawYear : undefined,
      resourceId:
        rawResourceId && rawResourceId.length > 0 ? rawResourceId : undefined
    });

    const days = await listTenantBookingsSummaryByYear(getWebDb(), {
      tenantId: session.tenant.id,
      year: query.year,
      timeZone: session.tenant.timezone,
      resourceId: query.resourceId
    });

    const payload = adminBookingsSummaryResponseSchema.parse({
      tenantSlug: session.tenant.slug,
      timezone: session.tenant.timezone,
      year: query.year,
      days
    });

    return jsonNoStore(payload, 200);
  } catch (error: unknown) {
    return apiErrorResponse(error);
  }
}
