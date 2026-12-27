import {
  OUTBOX_EVENT_STATUSES,
  OUTBOX_EVENT_TYPES,
  WHATSAPP_CHANNELS,
  WHATSAPP_DIRECTIONS,
  WHATSAPP_MESSAGE_STATUSES,
  WHATSAPP_REPLY_ACTIONS,
} from "@agenda-core/core";
import { z } from "zod";

export const outboxEventTypeSchema = z.enum(OUTBOX_EVENT_TYPES);
export const outboxEventStatusSchema = z.enum(OUTBOX_EVENT_STATUSES);
export const whatsappDirectionSchema = z.enum(WHATSAPP_DIRECTIONS);
export const whatsappChannelSchema = z.enum(WHATSAPP_CHANNELS);
export const whatsappMessageStatusSchema = z.enum(WHATSAPP_MESSAGE_STATUSES);
export const whatsappReplyActionSchema = z.enum(WHATSAPP_REPLY_ACTIONS);

export const whatsappWebhookQuerySchema = z.object({
  "hub.mode": z.string().trim().min(1, "Falta el parámetro hub.mode."),
  "hub.verify_token": z
    .string()
    .trim()
    .min(1, "Falta el parámetro hub.verify_token."),
  "hub.challenge": z
    .string()
    .trim()
    .min(1, "Falta el parámetro hub.challenge."),
});

export const whatsappInteractiveButtonReplySchema = z
  .object({
    id: z.string().min(1),
    title: z.string().min(1),
  })
  .passthrough();

export const whatsappInteractiveListReplySchema = z
  .object({
    id: z.string().min(1),
    title: z.string().min(1),
    description: z.string().optional(),
  })
  .passthrough();

export const whatsappInteractivePayloadSchema = z
  .object({
    type: z.string().optional(),
    button_reply: whatsappInteractiveButtonReplySchema.optional(),
    list_reply: whatsappInteractiveListReplySchema.optional(),
  })
  .passthrough();

export const whatsappInboundMessageSchema = z
  .object({
    id: z.string().min(1),
    from: z.string().min(1),
    timestamp: z.string().optional(),
    type: z.string().min(1).optional(),
    text: z
      .object({
        body: z.string(),
      })
      .passthrough()
      .optional(),
    button: z
      .object({
        text: z.string(),
        payload: z.string().optional(),
      })
      .passthrough()
      .optional(),
    interactive: whatsappInteractivePayloadSchema.optional(),
  })
  .passthrough();

export const whatsappContactSchema = z
  .object({
    wa_id: z.string().min(1).optional(),
    profile: z
      .object({
        name: z.string().optional(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();

export const whatsappStatusEventSchema = z
  .object({
    id: z.string().optional(),
    status: z.string().optional(),
    timestamp: z.string().optional(),
    recipient_id: z.string().optional(),
  })
  .passthrough();

export const whatsappWebhookMetadataSchema = z
  .object({
    display_phone_number: z.string().optional(),
    phone_number_id: z.string().trim().min(1),
  })
  .passthrough();

export const whatsappWebhookChangeValueSchema = z
  .object({
    messaging_product: z.string().optional(),
    metadata: whatsappWebhookMetadataSchema,
    contacts: z.array(whatsappContactSchema).optional(),
    messages: z.array(whatsappInboundMessageSchema).optional(),
    statuses: z.array(whatsappStatusEventSchema).optional(),
  })
  .passthrough();

export const whatsappWebhookChangeSchema = z
  .object({
    field: z.string().min(1),
    value: whatsappWebhookChangeValueSchema,
  })
  .passthrough();

export const whatsappWebhookEntrySchema = z
  .object({
    id: z.string().min(1),
    changes: z.array(whatsappWebhookChangeSchema),
  })
  .passthrough();

export const whatsappWebhookPayloadSchema = z
  .object({
    object: z.literal("whatsapp_business_account"),
    entry: z.array(whatsappWebhookEntrySchema),
  })
  .passthrough();

export const outboxJobPayloadSchema = z.object({
  eventId: z.string().uuid("El identificador del evento outbox no es válido."),
  tenantId: z.string().uuid("El identificador del negocio no es válido."),
  bookingId: z.string().uuid("El identificador de la reserva no es válido."),
  eventType: outboxEventTypeSchema,
  payload: z.record(z.string(), z.unknown()),
});

export type WhatsAppWebhookQuery = z.infer<typeof whatsappWebhookQuerySchema>;
export type WhatsAppInteractiveButtonReply = z.infer<
  typeof whatsappInteractiveButtonReplySchema
>;
export type WhatsAppInteractiveListReply = z.infer<
  typeof whatsappInteractiveListReplySchema
>;
export type WhatsAppInteractivePayload = z.infer<
  typeof whatsappInteractivePayloadSchema
>;
export type WhatsAppInboundMessage = z.infer<
  typeof whatsappInboundMessageSchema
>;
export type WhatsAppContact = z.infer<typeof whatsappContactSchema>;
export type WhatsAppStatusEvent = z.infer<typeof whatsappStatusEventSchema>;
export type WhatsAppWebhookMetadata = z.infer<
  typeof whatsappWebhookMetadataSchema
>;
export type WhatsAppWebhookChangeValue = z.infer<
  typeof whatsappWebhookChangeValueSchema
>;
export type WhatsAppWebhookChange = z.infer<typeof whatsappWebhookChangeSchema>;
export type WhatsAppWebhookEntry = z.infer<typeof whatsappWebhookEntrySchema>;
export type WhatsAppWebhookPayload = z.infer<
  typeof whatsappWebhookPayloadSchema
>;
export type OutboxJobPayload = z.infer<typeof outboxJobPayloadSchema>;
