import {
  buildWaMeFallbackUrl,
  DEFAULT_TIMEZONE,
  formatInTimeZone,
  type BookingStatus
} from "@agenda-core/core";
import {
  getTenantWhatsAppConfig,
  listPublicTenants,
  recordOutboundWhatsAppMessage,
  reserveTenantWhatsAppQuota,
  type Booking,
  type DbExecutor,
  type WhatsappMessage
} from "@agenda-core/db";

export interface WhatsAppHttpResponse {
  readonly ok: boolean;
  readonly status: number;
  text(): Promise<string>;
}

export type WhatsAppTransport = (
  url: string,
  init: RequestInit
) => Promise<WhatsAppHttpResponse>;

export interface WhatsAppClientOptions {
  readonly db: DbExecutor;
  readonly transport?: WhatsAppTransport;
  readonly accessToken?: string;
  readonly apiVersion?: string;
  readonly now?: () => Date;
}

export interface SendWhatsAppTextParams {
  readonly tenantId: string;
  readonly bookingId?: string | null;
  readonly customerPhone: string;
  readonly message: string;
}

export interface SendWhatsAppTextResult {
  readonly channel: "whatsapp_cloud" | "wa_me_fallback";
  readonly status: "sent" | "fallback";
  readonly wamid: string | null;
  readonly fallbackUrl: string | null;
  readonly record: WhatsappMessage;
}

export interface TenantPresentationContext {
  readonly name: string;
  readonly slug: string;
  readonly timezone: string;
}

export type OutboundTemplateKind =
  | "booking_confirmation"
  | "booking_cancelled"
  | "booking_reminder_24h"
  | "booking_reminder_2h";

export interface FormatBookingMessageParams {
  readonly kind: OutboundTemplateKind;
  readonly booking: Pick<
    Booking,
    "customerName" | "status" | "timeSlot"
  >;
  readonly tenantName: string;
  readonly timezone: string;
}

const DEFAULT_WHATSAPP_API_VERSION = "v21.0";

function sanitizePlainText(input: string): string {
  // Strip emoji / pictographic code points to guarantee plain text messages.
  return input
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function formatBookingWhatsAppMessage(
  params: FormatBookingMessageParams
): string {
  const safeTimezone = params.timezone.trim() || DEFAULT_TIMEZONE;
  let formattedSlot: { date: string; time: string };
  try {
    formattedSlot = formatInTimeZone(params.booking.timeSlot.start, safeTimezone);
  } catch {
    formattedSlot = formatInTimeZone(
      params.booking.timeSlot.start,
      DEFAULT_TIMEZONE
    );
  }

  const customerName = sanitizePlainText(params.booking.customerName) || "cliente";
  const tenantName = sanitizePlainText(params.tenantName) || "nuestro centro";
  const { date, time } = formattedSlot;
  const bookingStatus: BookingStatus = params.booking.status;

  switch (params.kind) {
    case "booking_confirmation": {
      if (bookingStatus === "confirmed") {
        return `Hola ${customerName}, tu reserva en ${tenantName} para el ${date} a las ${time} quedo confirmada. Si necesitas cancelar, responde CANCELAR.`;
      }
      return `Hola ${customerName}, recibimos tu solicitud de reserva en ${tenantName} para el ${date} a las ${time}. Responde CONFIRMAR para asegurar tu horario o CANCELAR para liberar el lugar.`;
    }
    case "booking_cancelled":
      return `Hola ${customerName}, tu reserva en ${tenantName} programada para el ${date} a las ${time} fue cancelada.`;
    case "booking_reminder_24h":
      return `Hola ${customerName}, te recordamos tu reserva en ${tenantName} programada para el ${date} a las ${time}. Si no podras asistir, responde CANCELAR para liberar el horario.`;
    case "booking_reminder_2h":
      return `Hola ${customerName}, te recordamos que tu reserva en ${tenantName} es hoy ${date} a las ${time}. Si necesitas confirmar o cancelar, responde CONFIRMAR o CANCELAR.`;
  }
}

export async function loadTenantPresentationContext(
  db: DbExecutor,
  tenantId: string
): Promise<TenantPresentationContext> {
  const publicTenants = await listPublicTenants(db);
  const tenant = publicTenants.find((item) => item.id === tenantId);

  return {
    name: tenant?.name ?? "Agenda",
    slug: tenant?.slug ?? "agenda",
    timezone: tenant?.timezone ?? DEFAULT_TIMEZONE
  };
}

function parseProviderBody(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  if (trimmed.length === 0) {
    return {};
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return { raw: parsed };
  } catch {
    return { rawText: trimmed };
  }
}

function extractWamid(providerBody: Record<string, unknown>): string | null {
  const messages = providerBody["messages"];
  if (!Array.isArray(messages) || messages.length === 0) {
    return null;
  }
  const first: unknown = messages[0];
  if (first !== null && typeof first === "object" && "id" in first) {
    const id = (first as { id?: unknown }).id;
    if (typeof id === "string" && id.trim().length > 0) {
      return id.trim();
    }
  }
  return null;
}

export interface WhatsAppClient {
  sendText(params: SendWhatsAppTextParams): Promise<SendWhatsAppTextResult>;
}

export function createWhatsAppClient(
  options: WhatsAppClientOptions
): WhatsAppClient {
  const transport: WhatsAppTransport =
    options.transport ?? ((url, init) => fetch(url, init));
  const getNow = options.now ?? (() => new Date());

  return {
    async sendText(
      params: SendWhatsAppTextParams
    ): Promise<SendWhatsAppTextResult> {
      const cleanMessage = sanitizePlainText(params.message);
      const fallbackUrl = buildWaMeFallbackUrl(
        params.customerPhone,
        cleanMessage
      );

      const config = await getTenantWhatsAppConfig(options.db, params.tenantId);
      const resolvedAccessToken = (
        options.accessToken ?? process.env["WHATSAPP_ACCESS_TOKEN"]
      )?.trim();

      const recordFallback = async (
        reason: string
      ): Promise<SendWhatsAppTextResult> => {
        const record = await recordOutboundWhatsAppMessage(options.db, {
          tenantId: params.tenantId,
          bookingId: params.bookingId ?? null,
          wamid: null,
          channel: "wa_me_fallback",
          recipientPhone: params.customerPhone,
          bodyPreview: cleanMessage,
          status: "fallback",
          fallbackUrl,
          providerResponse: { reason }
        });

        return {
          channel: "wa_me_fallback",
          status: "fallback",
          wamid: null,
          fallbackUrl,
          record
        };
      };

      if (!config?.isVerified || !config.phoneNumberId) {
        return recordFallback("tenant_unverified_or_missing_phone_number_id");
      }

      if (!resolvedAccessToken) {
        return recordFallback("missing_whatsapp_access_token");
      }

      const todayUtcDate = getNow().toISOString().slice(0, 10);
      const quota = await reserveTenantWhatsAppQuota(options.db, {
        tenantId: params.tenantId,
        todayUtcDate
      });

      if (!quota.allowed) {
        return recordFallback("daily_quota_exhausted");
      }

      const apiVersion =
        (
          options.apiVersion ??
          process.env["WHATSAPP_API_VERSION"] ??
          DEFAULT_WHATSAPP_API_VERSION
        ).trim() || DEFAULT_WHATSAPP_API_VERSION;

      const endpoint = `https://graph.facebook.com/${apiVersion}/${encodeURIComponent(config.phoneNumberId)}/messages`;
      const recipientDigits = params.customerPhone.replace(/\D/g, "");

      let response: WhatsAppHttpResponse;
      try {
        response = await transport(endpoint, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resolvedAccessToken}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to: recipientDigits,
            type: "text",
            text: {
              preview_url: false,
              body: cleanMessage
            }
          })
        });
      } catch (networkError: unknown) {
        const errorMessage =
          networkError instanceof Error
            ? networkError.message
            : String(networkError);
        await recordOutboundWhatsAppMessage(options.db, {
          tenantId: params.tenantId,
          bookingId: params.bookingId ?? null,
          wamid: null,
          channel: "whatsapp_cloud",
          recipientPhone: params.customerPhone,
          bodyPreview: cleanMessage,
          status: "failed",
          fallbackUrl,
          providerResponse: { error: errorMessage }
        });
        throw new Error(
          `Error de red al enviar mensaje a WhatsApp Cloud API: ${errorMessage}`
        );
      }

      const rawBody = await response.text();
      const providerBody = parseProviderBody(rawBody);

      if (!response.ok) {
        await recordOutboundWhatsAppMessage(options.db, {
          tenantId: params.tenantId,
          bookingId: params.bookingId ?? null,
          wamid: null,
          channel: "whatsapp_cloud",
          recipientPhone: params.customerPhone,
          bodyPreview: cleanMessage,
          status: "failed",
          fallbackUrl,
          providerResponse: {
            httpStatus: response.status,
            body: providerBody
          }
        });
        throw new Error(
          `WhatsApp Cloud API devolvio estado HTTP ${response.status}.`
        );
      }

      const wamid = extractWamid(providerBody);
      const record = await recordOutboundWhatsAppMessage(options.db, {
        tenantId: params.tenantId,
        bookingId: params.bookingId ?? null,
        wamid,
        channel: "whatsapp_cloud",
        recipientPhone: params.customerPhone,
        bodyPreview: cleanMessage,
        status: "sent",
        fallbackUrl: null,
        providerResponse: providerBody
      });

      return {
        channel: "whatsapp_cloud",
        status: "sent",
        wamid,
        fallbackUrl: null,
        record
      };
    }
  };
}
