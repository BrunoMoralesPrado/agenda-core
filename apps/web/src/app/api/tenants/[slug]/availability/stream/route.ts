import { ResourceNotFoundError } from "@agenda-core/core";
import { getPublicTenantBySlug } from "@agenda-core/db";
import { subscribeAvailabilityEvents } from "../../../../../../lib/availability-events";
import { getWebDb } from "../../../../../../lib/db";
import {
  apiErrorResponse,
  type TenantRouteContext
} from "../../../../../../lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEARTBEAT_INTERVAL_MS = 25_000;

const SSE_HEADERS = {
  "Content-Type": "text/event-stream; charset=utf-8",
  "Cache-Control": "no-cache, no-transform",
  Connection: "keep-alive",
  "X-Accel-Buffering": "no"
} as const;

export async function GET(request: Request, context: TenantRouteContext) {
  try {
    const { slug } = await context.params;
    const tenant = await getPublicTenantBySlug(getWebDb(), slug);

    if (!tenant) {
      throw new ResourceNotFoundError("No encontramos ese negocio.");
    }

    const encoder = new TextEncoder();
    let closed = false;
    let unsubscribe: (() => void) | undefined;
    let heartbeatTimer: ReturnType<typeof setInterval> | undefined;
    let streamController:
      | ReadableStreamDefaultController<Uint8Array>
      | undefined;

    const cleanup = (): void => {
      if (closed) {
        return;
      }
      closed = true;

      if (heartbeatTimer !== undefined) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = undefined;
      }

      if (unsubscribe) {
        const unsub = unsubscribe;
        unsubscribe = undefined;
        unsub();
      }

      request.signal.removeEventListener("abort", onAbort);

      if (streamController) {
        const ctrl = streamController;
        streamController = undefined;
        try {
          ctrl.close();
        } catch {
          // Stream may already be closed or cancelled by the reader.
        }
      }
    };

    const onAbort = (): void => {
      cleanup();
    };

    const safeEnqueue = (chunk: string): void => {
      if (closed || !streamController) {
        return;
      }

      try {
        streamController.enqueue(encoder.encode(chunk));
      } catch {
        cleanup();
      }
    };

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        streamController = controller;

        if (request.signal.aborted) {
          cleanup();
          return;
        }

        request.signal.addEventListener("abort", onAbort, { once: true });
        safeEnqueue(": connected\n\n");

        unsubscribe = subscribeAvailabilityEvents(tenant.slug, (event) => {
          safeEnqueue(
            `event: availability\ndata: ${JSON.stringify(event)}\n\n`
          );
        });

        heartbeatTimer = setInterval(() => {
          safeEnqueue(": heartbeat\n\n");
        }, HEARTBEAT_INTERVAL_MS);
        heartbeatTimer.unref?.();
      },
      cancel() {
        cleanup();
      }
    });

    return new Response(stream, {
      status: 200,
      headers: SSE_HEADERS
    });
  } catch (error: unknown) {
    return apiErrorResponse(error);
  }
}
