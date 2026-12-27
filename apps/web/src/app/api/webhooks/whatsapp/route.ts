import { createHash, timingSafeEqual } from "node:crypto";
import {
  whatsappWebhookPayloadSchema,
  whatsappWebhookQuerySchema,
  type AvailabilityEvent,
  type WhatsAppInboundMessage
} from "@agenda-core/api";
import {
  DomainError,
  parseWhatsAppReplyAction
} from "@agenda-core/core";
import { verifyWhatsAppSignature } from "@agenda-core/core/whatsapp-server";
import {
  cancelBooking,
  confirmBooking,
  findLatestBookingByCustomerPhone,
  listPublicTenants,
  recordInboundWhatsAppMessageIdempotent,
  resolveTenantIdByWhatsAppPhoneNumberId,
  withTenant,
  type PublicTenant
} from "@agenda-core/db";
import { publishAvailabilityEvent } from "../../../../lib/availability-events";
import { getWebDb } from "../../../../lib/db";
import {
  apiErrorResponse,
  jsonNoStore,
  NO_STORE_HEADERS
} from "../../../../lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function verifyTokenConstantTime(
  providedToken: string,
  expectedToken: string | undefined
): boolean {
  if (typeof expectedToken !== "string" || expectedToken.trim().length === 0) {
    return false;
  }

  const trimmedExpected = expectedToken.trim();
  const providedDigest = createHash("sha256")
    .update(providedToken, "utf8")
    .digest();
  const expectedDigest = createHash("sha256")
    .update(trimmedExpected, "utf8")
    .digest();

  const digestsMatch = timingSafeEqual(providedDigest, expectedDigest);
  return digestsMatch && providedToken.length === trimmedExpected.length;
}

function extractInboundMessageText(message: WhatsAppInboundMessage): string {
  return (
    message.text?.body ??
    message.button?.text ??
    message.interactive?.button_reply?.title ??
    message.interactive?.list_reply?.title ??
    ""
  );
}

function normalizeSenderPhoneE164(rawFrom: string): string {
  const trimmed = rawFrom.trim();
  return trimmed.startsWith("+") ? trimmed : `+${trimmed}`;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const query = whatsappWebhookQuerySchema.parse({
      "hub.mode": searchParams.get("hub.mode") ?? undefined,
      "hub.verify_token": searchParams.get("hub.verify_token") ?? undefined,
      "hub.challenge": searchParams.get("hub.challenge") ?? undefined
    });

    const expectedVerifyToken = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;
    if (
      query["hub.mode"] !== "subscribe" ||
      !verifyTokenConstantTime(query["hub.verify_token"], expectedVerifyToken)
    ) {
      throw new DomainError(
        "No se pudo verificar el token del webhook de WhatsApp.",
        "WEBHOOK_VERIFICATION_FAILED",
        403
      );
    }

    return new Response(query["hub.challenge"], {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        ...NO_STORE_HEADERS
      }
    });
  } catch (error: unknown) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const appSecret = process.env.WHATSAPP_APP_SECRET;

    if (!appSecret || appSecret.trim().length === 0) {
      throw new DomainError(
        "La recepción de webhooks de WhatsApp no está configurada.",
        "WHATSAPP_WEBHOOK_UNCONFIGURED",
        503
      );
    }

    const signatureHeader = request.headers.get("x-hub-signature-256");
    if (!verifyWhatsAppSignature(rawBody, signatureHeader, appSecret)) {
      throw new DomainError(
        "La firma del webhook de WhatsApp no es válida.",
        "INVALID_WEBHOOK_SIGNATURE",
        401
      );
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawBody);
    } catch (error: unknown) {
      throw new DomainError(
        "El cuerpo del webhook debe ser un JSON válido.",
        "VALIDATION_ERROR",
        400,
        { cause: error }
      );
    }

    const payload = whatsappWebhookPayloadSchema.parse(parsedJson);

    let processed = 0;
    let duplicates = 0;
    let ignored = 0;
    const pendingSseEvents: AvailabilityEvent[] = [];

    let publicTenantsById: Map<string, PublicTenant> | null = null;

    for (const entry of payload.entry) {
      for (const change of entry.changes) {
        const phoneNumberId = change.value.metadata.phone_number_id;
        const messages = change.value.messages;

        if (!phoneNumberId || !messages || messages.length === 0) {
          continue;
        }

        const db = getWebDb();
        const tenantId = await resolveTenantIdByWhatsAppPhoneNumberId(
          db,
          phoneNumberId
        );

        if (!tenantId) {
          ignored += messages.length;
          continue;
        }

        if (!publicTenantsById) {
          const tenants = await listPublicTenants(db);
          publicTenantsById = new Map(tenants.map((item) => [item.id, item]));
        }
        const publicTenant = publicTenantsById.get(tenantId) ?? null;

        for (const message of messages) {
          const text = extractInboundMessageText(message);
          const phoneE164 = normalizeSenderPhoneE164(message.from);

          const outcome = await withTenant(db, tenantId, async (tx) => {
            const inboundRecord = await recordInboundWhatsAppMessageIdempotent(
              tx,
              {
                tenantId,
                wamid: message.id,
                channel: "whatsapp_cloud",
                recipientPhone: phoneE164,
                bodyPreview: text.slice(0, 160),
                status: "received",
                providerResponse: message as Record<string, unknown>
              }
            );

            if (!inboundRecord.inserted) {
              return {
                duplicate: true as const,
                sseEvent: null
              };
            }

            const action = parseWhatsAppReplyAction(text);
            let sseEvent: AvailabilityEvent | null = null;

            if (action === "confirm") {
              const target = await findLatestBookingByCustomerPhone(tx, {
                tenantId,
                customerPhone: phoneE164,
                statuses: ["pending"]
              });

              if (target) {
                const confirmed = await confirmBooking(tx, {
                  tenantId,
                  bookingId: target.id
                });

                if (
                  confirmed &&
                  confirmed.status === "confirmed" &&
                  publicTenant
                ) {
                  sseEvent = {
                    type: "booking_confirmed",
                    tenantSlug: publicTenant.slug,
                    resourceId: confirmed.resourceId,
                    serviceId: confirmed.serviceId,
                    startAt: confirmed.timeSlot.start.toISOString(),
                    endAt: confirmed.timeSlot.end.toISOString(),
                    emittedAt: new Date().toISOString()
                  };
                }
              }
            } else if (action === "cancel") {
              const target = await findLatestBookingByCustomerPhone(tx, {
                tenantId,
                customerPhone: phoneE164,
                statuses: ["pending", "confirmed"]
              });

              if (target) {
                const cancelled = await cancelBooking(tx, {
                  tenantId,
                  bookingId: target.id
                });

                if (
                  cancelled &&
                  cancelled.status === "cancelled" &&
                  publicTenant
                ) {
                  sseEvent = {
                    type: "slot_released",
                    tenantSlug: publicTenant.slug,
                    resourceId: cancelled.resourceId,
                    serviceId: cancelled.serviceId,
                    startAt: cancelled.timeSlot.start.toISOString(),
                    endAt: cancelled.timeSlot.end.toISOString(),
                    emittedAt: new Date().toISOString()
                  };
                }
              }
            }

            return {
              duplicate: false as const,
              sseEvent
            };
          });

          if (outcome.duplicate) {
            duplicates += 1;
            continue;
          }

          processed += 1;
          if (outcome.sseEvent) {
            pendingSseEvents.push(outcome.sseEvent);
          }
        }
      }
    }

    for (const event of pendingSseEvents) {
      publishAvailabilityEvent(event);
    }

    return jsonNoStore(
      {
        received: true,
        processed,
        duplicates,
        ignored
      },
      200
    );
  } catch (error: unknown) {
    return apiErrorResponse(error);
  }
}
