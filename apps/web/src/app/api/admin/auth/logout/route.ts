import { revokeAdminSession } from "@agenda-core/db";
import {
  assertSameOriginIfPresent,
  buildClearedAdminSessionCookie,
  getAuthenticatedAdminSession
} from "../../../../../lib/admin-auth";
import { getWebDb } from "../../../../../lib/db";
import { apiErrorResponse, jsonNoStore } from "../../../../../lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOriginIfPresent(request);

    const session = await getAuthenticatedAdminSession(request);
    if (session) {
      await revokeAdminSession(getWebDb(), {
        tenantId: session.tenant.id,
        sessionId: session.sessionId
      });
    }

    const response = jsonNoStore({ ok: true as const }, 200);
    response.headers.set("Set-Cookie", buildClearedAdminSessionCookie());
    return response;
  } catch (error: unknown) {
    return apiErrorResponse(error);
  }
}
