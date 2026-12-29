import {
  adminBookingsQuerySchema,
  adminBookingsResponseSchema
} from "@agenda-core/api";
import { formatInTimeZone, localDateTimeToUtc } from "@agenda-core/core";
import { listTenantBookingsForRange } from "@agenda-core/db";
import { requireTenantAdminSession } from "../../../../../../lib/admin-auth";
import { addDaysToIsoDate } from "../../../../../../lib/booking-format";
import { getWebDb } from "../../../../../../lib/db";
import {
  apiErrorResponse,
  jsonNoStore,
  type TenantRouteContext
} from "../../../../../../lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: TenantRouteContext) {
  try {
    const { slug } = await context.params;
    const session = await requireTenantAdminSession(slug, request);

    const { searchParams } = new URL(request.url);
    const rawStatus = searchParams.get("status")?.trim();
    const rawResourceId = searchParams.get("resourceId")?.trim();

    const query = adminBookingsQuerySchema.parse({
      from: searchParams.get("from") ?? "",
      to: searchParams.get("to") ?? "",
      status: rawStatus && rawStatus.length > 0 ? rawStatus : undefined,
      resourceId:
        rawResourceId && rawResourceId.length > 0 ? rawResourceId : undefined
    });

    const tz = session.tenant.timezone;
    const rangeStart = localDateTimeToUtc(query.from, "00:00", tz);
    const rangeEnd = localDateTimeToUtc(
      addDaysToIsoDate(query.to, 1),
      "00:00",
      tz
    );

    const rows = await listTenantBookingsForRange(getWebDb(), {
      tenantId: session.tenant.id,
      rangeStart,
      rangeEnd,
      status: query.status,
      resourceId: query.resourceId
    });

    const bookings = rows.map((row) => {
      const localStartParts = formatInTimeZone(row.timeSlot.start, tz);
      const localEndParts = formatInTimeZone(row.timeSlot.end, tz);

      return {
        id: row.id,
        tenantId: row.tenantId,
        resourceId: row.resourceId,
        serviceId: row.serviceId,
        mode: row.mode,
        status: row.status,
        startAt: row.timeSlot.start.toISOString(),
        endAt: row.timeSlot.end.toISOString(),
        customerName: row.customerName,
        customerPhone: row.customerPhone,
        generalNote: row.generalNote,
        createdAt: row.createdAt.toISOString(),
        resourceName: row.resourceName,
        serviceName: row.serviceName,
        serviceDurationMinutes: row.serviceDurationMinutes,
        localDate: localStartParts.date,
        localStart: localStartParts.time,
        localEnd: localEndParts.time,
        expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null
      };
    });

    const payload = adminBookingsResponseSchema.parse({
      tenantSlug: session.tenant.slug,
      timezone: tz,
      from: query.from,
      to: query.to,
      bookings
    });

    return jsonNoStore(payload, 200);
  } catch (error: unknown) {
    return apiErrorResponse(error);
  }
}
