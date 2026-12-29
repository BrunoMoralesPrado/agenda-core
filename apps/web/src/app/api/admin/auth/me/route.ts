import { adminSessionResponseSchema } from "@agenda-core/api";
import { UnauthorizedError } from "@agenda-core/core";
import { getAuthenticatedAdminSession } from "../../../../../lib/admin-auth";
import { apiErrorResponse, jsonNoStore } from "../../../../../lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const session = await getAuthenticatedAdminSession(request);
    if (!session) {
      throw new UnauthorizedError();
    }

    const payload = adminSessionResponseSchema.parse({
      user: session.user,
      tenant: session.tenant
    });

    return jsonNoStore(payload, 200);
  } catch (error: unknown) {
    return apiErrorResponse(error);
  }
}
