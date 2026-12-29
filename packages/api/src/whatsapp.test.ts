import { describe, expect, it } from "vitest";
import {
  outboxEventTypeSchema,
  outboxJobPayloadSchema,
  whatsappWebhookPayloadSchema,
  whatsappWebhookQuerySchema,
} from "./index";

describe("whatsappWebhookQuerySchema", () => {
  it("accepts valid Meta webhook verification query parameters", () => {
    const parsed = whatsappWebhookQuerySchema.safeParse({
      "hub.mode": "subscribe",
      "hub.verify_token": "synthetic_verify_token_demo",
      "hub.challenge": "1158201444",
    });

    expect(parsed.success).toBe(true);
  });

  it("rejects missing or empty verification query parameters", () => {
    expect(
      whatsappWebhookQuerySchema.safeParse({
        "hub.mode": "subscribe",
        "hub.verify_token": "",
        "hub.challenge": "1158201444",
      }).success,
    ).toBe(false);

    expect(
      whatsappWebhookQuerySchema.safeParse({
        "hub.mode": "subscribe",
      }).success,
    ).toBe(false);
  });
});

describe("whatsappWebhookPayloadSchema", () => {
  const BASE_METADATA = {
    display_phone_number: "525500000900",
    phone_number_id: "100000000000001",
  };

  it("parses inbound text.body, button.text, interactive.button_reply, and interactive.list_reply messages", () => {
    const payload = {
      object: "whatsapp_business_account",
      entry: [
        {
          id: "900000000000001",
          changes: [
            {
              field: "messages",
              value: {
                messaging_product: "whatsapp",
                metadata: BASE_METADATA,
                contacts: [
                  {
                    profile: { name: "Persona Demo Uno" },
                    wa_id: "525500000101",
                  },
                ],
                messages: [
                  {
                    from: "525500000101",
                    id: "wamid.DEMO_TEXT_001",
                    timestamp: "1778800000",
                    type: "text",
                    text: { body: "CONFIRMAR" },
                  },
                  {
                    from: "525500000102",
                    id: "wamid.DEMO_BTN_002",
                    timestamp: "1778800001",
                    type: "button",
                    button: { text: "Confirmar", payload: "CONFIRM_BOOKING" },
                  },
                  {
                    from: "525500000103",
                    id: "wamid.DEMO_INTERACTIVE_BTN_003",
                    timestamp: "1778800002",
                    type: "interactive",
                    interactive: {
                      type: "button_reply",
                      button_reply: { id: "confirm", title: "CONFIRMAR" },
                    },
                  },
                  {
                    from: "525500000104",
                    id: "wamid.DEMO_INTERACTIVE_LIST_004",
                    timestamp: "1778800003",
                    type: "interactive",
                    interactive: {
                      type: "list_reply",
                      list_reply: {
                        id: "cancel",
                        title: "CANCELAR",
                        description: "Cancelar mi reserva",
                      },
                    },
                  },
                ],
              },
            },
          ],
        },
      ],
    };

    const parsed = whatsappWebhookPayloadSchema.safeParse(payload);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      const messages = parsed.data.entry[0]?.changes[0]?.value.messages;
      expect(messages).toHaveLength(4);
      expect(messages?.[0]?.text?.body).toBe("CONFIRMAR");
      expect(messages?.[1]?.button?.text).toBe("Confirmar");
      expect(messages?.[2]?.interactive?.button_reply?.title).toBe("CONFIRMAR");
      expect(messages?.[3]?.interactive?.list_reply?.title).toBe("CANCELAR");
    }
  });

  it("tolerates delivery/read statuses events without messages", () => {
    const statusPayload = {
      object: "whatsapp_business_account",
      entry: [
        {
          id: "900000000000001",
          changes: [
            {
              field: "messages",
              value: {
                messaging_product: "whatsapp",
                metadata: BASE_METADATA,
                statuses: [
                  {
                    id: "wamid.DEMO_OUT_001",
                    status: "delivered",
                    timestamp: "1778800100",
                    recipient_id: "525500000101",
                    conversation: { id: "conv_demo_001" },
                  },
                ],
              },
            },
          ],
        },
      ],
    };

    const parsed = whatsappWebhookPayloadSchema.safeParse(statusPayload);
    expect(parsed.success).toBe(true);
  });

  it("rejects non-WhatsApp object types or missing phone_number_id metadata", () => {
    expect(
      whatsappWebhookPayloadSchema.safeParse({
        object: "instagram",
        entry: [],
      }).success,
    ).toBe(false);

    expect(
      whatsappWebhookPayloadSchema.safeParse({
        object: "whatsapp_business_account",
        entry: [
          {
            id: "900000000000001",
            changes: [
              {
                field: "messages",
                value: {
                  metadata: { display_phone_number: "525500000900" },
                },
              },
            ],
          },
        ],
      }).success,
    ).toBe(false);
  });
});

describe("outboxEventTypeSchema & outboxJobPayloadSchema", () => {
  it("validates all supported outbox event types and job payloads", () => {
    const eventTypes = [
      "booking_reminder_24h",
      "booking_reminder_2h",
      "booking_expire_pending",
      "whatsapp_booking_confirmation",
      "whatsapp_booking_cancelled",
    ] as const;

    for (const eventType of eventTypes) {
      expect(outboxEventTypeSchema.safeParse(eventType).success).toBe(true);
    }

    const validJob = outboxJobPayloadSchema.safeParse({
      eventId: "11111111-1111-4111-8111-111111111111",
      tenantId: "22222222-2222-4222-8222-222222222222",
      bookingId: "33333333-3333-4333-8333-333333333333",
      eventType: "whatsapp_booking_confirmation",
      payload: {
        customerName: "Persona Demo Uno",
        customerPhone: "+525500000101",
      },
    });
    expect(validJob.success).toBe(true);
  });

  it("rejects malformed UUIDs, unknown eventType, or non-object payload", () => {
    expect(
      outboxJobPayloadSchema.safeParse({
        eventId: "not-a-uuid",
        tenantId: "22222222-2222-4222-8222-222222222222",
        bookingId: "33333333-3333-4333-8333-333333333333",
        eventType: "whatsapp_booking_confirmation",
        payload: {},
      }).success,
    ).toBe(false);

    expect(
      outboxJobPayloadSchema.safeParse({
        eventId: "11111111-1111-4111-8111-111111111111",
        tenantId: "22222222-2222-4222-8222-222222222222",
        bookingId: "33333333-3333-4333-8333-333333333333",
        eventType: "unknown_event",
        payload: {},
      }).success,
    ).toBe(false);

    expect(
      outboxJobPayloadSchema.safeParse({
        eventId: "11111111-1111-4111-8111-111111111111",
        tenantId: "22222222-2222-4222-8222-222222222222",
        bookingId: "33333333-3333-4333-8333-333333333333",
        eventType: "booking_expire_pending",
        payload: null,
      }).success,
    ).toBe(false);
  });
});
