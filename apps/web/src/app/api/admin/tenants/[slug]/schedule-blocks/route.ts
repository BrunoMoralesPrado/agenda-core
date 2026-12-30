import {
  adminScheduleBlockSchema,
  createScheduleBlockInputSchema
} from "@agenda-core/api";
import { InvalidTimeSlotError, ResourceNotFoundError } from "@agenda-core/core";
import {
  createScheduleBlock,
  listTenantResources,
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

export async function POST(request: Request, context: TenantRouteContext) {
  try {
    assertSameOriginIfPresent(request);

    const { slug } = await context.params;
    const session = await requireTenantAdminSession(slug, request);

    const rawBody = await parseJsonBody(request);
    const input = createScheduleBlockInputSchema.parse(rawBody);

    const start = new Date(input.startAt);
    const end = new Date(input.endAt);
    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      end.getTime() <= start.getTime()
    ) {
      throw new InvalidTimeSlotError(
        "El intervalo del bloqueo de horario no es válido."
      );
    }

    const targetResourceId = input.resourceId ?? null;
    const normalizedReason =
      input.reason && input.reason.trim().length > 0
        ? input.reason.trim()
        : null;

    const created = await withTenant(
      getWebDb(),
      session.tenant.id,
      async (tx) => {
        if (targetResourceId !== null) {
          const tenantResources = await listTenantResources(
            tx,
            session.tenant.id
          );
          const ownsResource = tenantResources.some(
            (resource) => resource.id === targetResourceId
          );
          if (!ownsResource) {
            throw new ResourceNotFoundError(
              "No encontramos el recurso solicitado."
            );
          }
        }

        return createScheduleBlock(tx, {
          tenantId: session.tenant.id,
          resourceId: targetResourceId,
          blockSlot: { start, end },
          reason: normalizedReason
        });
      }
    );

    const payload = adminScheduleBlockSchema.parse({
      id: created.id,
      resourceId: created.resourceId,
      startAt: created.blockSlot.start.toISOString(),
      endAt: created.blockSlot.end.toISOString(),
      reason: created.reason
    });

    return jsonNoStore(payload, 201);
  } catch (error: unknown) {
    return apiErrorResponse(error);
  }
}
