import {
  adminSchedulesResponseSchema,
  replaceWorkingSchedulesInputSchema
} from "@agenda-core/api";
import { DomainError } from "@agenda-core/core";
import {
  isValidUuid,
  listAllWorkingSchedules,
  listUpcomingScheduleBlocks,
  replaceWorkingSchedules,
  withTenant
} from "@agenda-core/db";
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

function resolveResourceScopeParam(
  searchParams: URLSearchParams
): string | null | undefined {
  if (!searchParams.has("resourceId")) {
    return undefined;
  }

  const rawValue = searchParams.get("resourceId")?.trim() ?? "";
  if (rawValue.length === 0) {
    return undefined;
  }

  if (rawValue === "null" || rawValue === "global") {
    return null;
  }

  if (!isValidUuid(rawValue)) {
    throw new DomainError(
      "Selecciona un especialista o espacio válido.",
      "VALIDATION_ERROR",
      400
    );
  }

  return rawValue;
}

export async function GET(request: Request, context: TenantRouteContext) {
  try {
    const { slug } = await context.params;
    const session = await requireTenantAdminSession(slug, request);

    const { searchParams } = new URL(request.url);
    const resourceIdScope = resolveResourceScopeParam(searchParams);

    const { scheduleRows, blockRows } = await withTenant(
      getWebDb(),
      session.tenant.id,
      async (tx) => {
        const [schedulesResult, blocksResult] = await Promise.all([
          listAllWorkingSchedules(tx, {
            tenantId: session.tenant.id,
            resourceId: resourceIdScope
          }),
          listUpcomingScheduleBlocks(tx, {
            tenantId: session.tenant.id,
            resourceId: resourceIdScope
          })
        ]);

        return {
          scheduleRows: schedulesResult,
          blockRows: blocksResult
        };
      }
    );

    const payload = adminSchedulesResponseSchema.parse({
      schedules: scheduleRows.map((row) => ({
        id: row.id,
        resourceId: row.resourceId,
        dayOfWeek: row.dayOfWeek,
        startTime: row.startTime,
        endTime: row.endTime,
        isActive: row.isActive
      })),
      blocks: blockRows.map((row) => ({
        id: row.id,
        resourceId: row.resourceId,
        startAt: row.blockSlot.start.toISOString(),
        endAt: row.blockSlot.end.toISOString(),
        reason: row.reason
      }))
    });

    return jsonNoStore(payload, 200);
  } catch (error: unknown) {
    return apiErrorResponse(error);
  }
}

export async function PUT(request: Request, context: TenantRouteContext) {
  try {
    assertSameOriginIfPresent(request);

    const { slug } = await context.params;
    const session = await requireTenantAdminSession(slug, request);

    const rawBody = await parseJsonBody(request);
    const input = replaceWorkingSchedulesInputSchema.parse(rawBody);
    const targetResourceId = input.resourceId ?? null;

    const { updatedSchedules, blockRows } = await withTenant(
      getWebDb(),
      session.tenant.id,
      async (tx) => {
        const replaced = await replaceWorkingSchedules(tx, {
          tenantId: session.tenant.id,
          resourceId: targetResourceId,
          items: input.items
        });

        const blocks = await listUpcomingScheduleBlocks(tx, {
          tenantId: session.tenant.id,
          resourceId: targetResourceId
        });

        return {
          updatedSchedules: replaced,
          blockRows: blocks
        };
      }
    );

    const payload = adminSchedulesResponseSchema.parse({
      schedules: updatedSchedules.map((row) => ({
        id: row.id,
        resourceId: row.resourceId,
        dayOfWeek: row.dayOfWeek,
        startTime: row.startTime,
        endTime: row.endTime,
        isActive: row.isActive
      })),
      blocks: blockRows.map((row) => ({
        id: row.id,
        resourceId: row.resourceId,
        startAt: row.blockSlot.start.toISOString(),
        endAt: row.blockSlot.end.toISOString(),
        reason: row.reason
      }))
    });

    return jsonNoStore(payload, 200);
  } catch (error: unknown) {
    return apiErrorResponse(error);
  }
}
