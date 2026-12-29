import type {
  BookingStatus,
  ResourceKind,
  ServiceMode,
  TenantNiche
} from "@agenda-core/core";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid
} from "drizzle-orm/pg-core";
import { tstzrange } from "./types/tstzrange";

export const OUTBOX_EVENT_TYPES = [
  "booking_reminder_24h",
  "booking_reminder_2h",
  "booking_expire_pending",
  "whatsapp_booking_confirmation",
  "whatsapp_booking_cancelled"
] as const;
export type OutboxEventType = (typeof OUTBOX_EVENT_TYPES)[number];

export const OUTBOX_EVENT_STATUSES = [
  "pending",
  "dispatched",
  "processed",
  "failed",
  "cancelled"
] as const;
export type OutboxEventStatus = (typeof OUTBOX_EVENT_STATUSES)[number];

export const WHATSAPP_MESSAGE_DIRECTIONS = ["inbound", "outbound"] as const;
export type WhatsappMessageDirection =
  (typeof WHATSAPP_MESSAGE_DIRECTIONS)[number];

export const WHATSAPP_MESSAGE_CHANNELS = [
  "whatsapp_cloud",
  "wa_me_fallback",
  "email_fallback"
] as const;
export type WhatsappMessageChannel = (typeof WHATSAPP_MESSAGE_CHANNELS)[number];

export const WHATSAPP_MESSAGE_STATUSES = [
  "received",
  "queued",
  "sent",
  "fallback",
  "failed",
  "ignored"
] as const;
export type WhatsappMessageStatus = (typeof WHATSAPP_MESSAGE_STATUSES)[number];

export const ADMIN_USER_ROLES = ["owner", "staff"] as const;
export type AdminUserRole = (typeof ADMIN_USER_ROLES)[number];

export const DB_THEME_IDS = [
  "lino-salvia",
  "niebla-pizarra",
  "piedra-pino",
  "arcilla-cacao",
  "arena-olivo",
  "marfil-marino",
  "bruma-petroleo",
  "papel-grafito"
] as const;
export type DbThemeId = (typeof DB_THEME_IDS)[number];

export const DB_COLOR_MODES = ["light", "dark", "system"] as const;
export type DbColorMode = (typeof DB_COLOR_MODES)[number];

export const LEGAL_CONSENT_SCOPES = [
  "account_registration",
  "public_booking_whatsapp"
] as const;
export type LegalConsentScope = (typeof LEGAL_CONSENT_SCOPES)[number];

export const tenants = pgTable(
  "tenants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    timezone: text("timezone").notNull().default("America/Mexico_City"),
    niche: text("niche").$type<TenantNiche>().notNull(),
    themeId: text("theme_id")
      .$type<DbThemeId>()
      .notNull()
      .default("lino-salvia"),
    colorMode: text("color_mode")
      .$type<DbColorMode>()
      .notNull()
      .default("light"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull()
  },
  (t) => [
    check("tenants_niche_check", sql`${t.niche} IN ('fitness', 'clinic')`),
    check(
      "tenants_theme_id_check",
      sql`${t.themeId} IN ('lino-salvia', 'niebla-pizarra', 'piedra-pino', 'arcilla-cacao', 'arena-olivo', 'marfil-marino', 'bruma-petroleo', 'papel-grafito')`
    ),
    check(
      "tenants_color_mode_check",
      sql`${t.colorMode} IN ('light', 'dark', 'system')`
    )
  ]
);

export const resources = pgTable(
  "resources",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    kind: text("kind").$type<ResourceKind>().notNull(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull()
  },
  (t) => [
    unique("resources_tenant_id_id_unique").on(t.tenantId, t.id),
    check("resources_kind_check", sql`${t.kind} IN ('specialist', 'room')`)
  ]
);

export const services = pgTable(
  "services",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    durationMinutes: integer("duration_minutes").notNull(),
    priceCents: integer("price_cents").notNull(),
    mode: text("mode").$type<ServiceMode>().notNull().default("one_to_one"),
    capacity: integer("capacity").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull()
  },
  (t) => [
    unique("services_tenant_id_id_unique").on(t.tenantId, t.id),
    check("services_duration_minutes_check", sql`${t.durationMinutes} > 0`),
    check("services_price_cents_check", sql`${t.priceCents} >= 0`),
    check(
      "services_mode_capacity_check",
      sql`(${t.mode} = 'one_to_one' AND ${t.capacity} = 1) OR (${t.mode} = 'group' AND ${t.capacity} > 1)`
    )
  ]
);

export const workingSchedules = pgTable(
  "working_schedules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    resourceId: uuid("resource_id"),
    dayOfWeek: integer("day_of_week").notNull(),
    startTime: text("start_time").notNull(),
    endTime: text("end_time").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull()
  },
  (t) => [
    foreignKey({
      name: "working_schedules_tenant_resource_fk",
      columns: [t.tenantId, t.resourceId],
      foreignColumns: [resources.tenantId, resources.id]
    }).onDelete("cascade"),
    index("working_schedules_tenant_resource_day_idx").on(
      t.tenantId,
      t.resourceId,
      t.dayOfWeek
    ),
    check(
      "working_schedules_day_of_week_check",
      sql`${t.dayOfWeek} BETWEEN 0 AND 6`
    ),
    check(
      "working_schedules_start_time_check",
      sql`${t.startTime} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`
    ),
    check(
      "working_schedules_end_time_check",
      sql`${t.endTime} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`
    ),
    check(
      "working_schedules_time_order_check",
      sql`${t.startTime} < ${t.endTime}`
    )
  ]
);

export const scheduleBlocks = pgTable(
  "schedule_blocks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    resourceId: uuid("resource_id"),
    blockSlot: tstzrange("block_slot").notNull(),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull()
  },
  (t) => [
    foreignKey({
      name: "schedule_blocks_tenant_resource_fk",
      columns: [t.tenantId, t.resourceId],
      foreignColumns: [resources.tenantId, resources.id]
    }).onDelete("cascade"),
    check(
      "schedule_blocks_slot_bounds_check",
      sql`NOT isempty(${t.blockSlot}) AND lower_inc(${t.blockSlot}) AND NOT upper_inc(${t.blockSlot})`
    )
  ]
);

export const groupSessions = pgTable(
  "group_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    resourceId: uuid("resource_id").notNull(),
    serviceId: uuid("service_id").notNull(),
    timeSlot: tstzrange("time_slot").notNull(),
    capacity: integer("capacity").notNull(),
    bookedCount: integer("booked_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull()
  },
  (t) => [
    unique("group_sessions_tenant_id_id_unique").on(t.tenantId, t.id),
    unique("group_sessions_slot_unique").on(
      t.tenantId,
      t.resourceId,
      t.serviceId,
      t.timeSlot
    ),
    foreignKey({
      name: "group_sessions_tenant_resource_fk",
      columns: [t.tenantId, t.resourceId],
      foreignColumns: [resources.tenantId, resources.id]
    }).onDelete("restrict"),
    foreignKey({
      name: "group_sessions_tenant_service_fk",
      columns: [t.tenantId, t.serviceId],
      foreignColumns: [services.tenantId, services.id]
    }).onDelete("restrict"),
    check(
      "group_sessions_time_slot_bounds_check",
      sql`NOT isempty(${t.timeSlot}) AND lower_inc(${t.timeSlot}) AND NOT upper_inc(${t.timeSlot})`
    ),
    check("group_sessions_capacity_check", sql`${t.capacity} > 1`),
    check(
      "group_sessions_booked_count_check",
      sql`${t.bookedCount} >= 0 AND ${t.bookedCount} <= ${t.capacity}`
    )
  ]
);

export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    resourceId: uuid("resource_id").notNull(),
    serviceId: uuid("service_id").notNull(),
    mode: text("mode").$type<ServiceMode>().notNull().default("one_to_one"),
    timeSlot: tstzrange("time_slot").notNull(),
    status: text("status")
      .$type<BookingStatus>()
      .notNull()
      .default("pending"),
    customerName: text("customer_name").notNull(),
    customerPhone: text("customer_phone").notNull(),
    generalNote: text("general_note"),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }),
    groupSessionId: uuid("group_session_id"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull()
  },
  (t) => [
    unique("bookings_tenant_id_id_unique").on(t.tenantId, t.id),
    foreignKey({
      name: "bookings_tenant_resource_fk",
      columns: [t.tenantId, t.resourceId],
      foreignColumns: [resources.tenantId, resources.id]
    }).onDelete("restrict"),
    foreignKey({
      name: "bookings_tenant_service_fk",
      columns: [t.tenantId, t.serviceId],
      foreignColumns: [services.tenantId, services.id]
    }).onDelete("restrict"),
    foreignKey({
      name: "bookings_tenant_group_session_fk",
      columns: [t.tenantId, t.groupSessionId],
      foreignColumns: [groupSessions.tenantId, groupSessions.id]
    }).onDelete("restrict"),
    check("bookings_mode_check", sql`${t.mode} IN ('one_to_one', 'group')`),
    check(
      "bookings_status_check",
      sql`${t.status} IN ('pending', 'confirmed', 'cancelled', 'expired')`
    )
  ]
);

export const outboxEvents = pgTable(
  "outbox_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    bookingId: uuid("booking_id"),
    eventType: text("event_type").$type<OutboxEventType>().notNull(),
    payload: jsonb("payload")
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    status: text("status")
      .$type<OutboxEventStatus>()
      .notNull()
      .default("pending"),
    runAt: timestamp("run_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    dispatchedAt: timestamp("dispatched_at", {
      withTimezone: true,
      mode: "date"
    }),
    processedAt: timestamp("processed_at", {
      withTimezone: true,
      mode: "date"
    }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull()
  },
  (t) => [
    unique("outbox_events_tenant_booking_event_unique").on(
      t.tenantId,
      t.bookingId,
      t.eventType
    ),
    foreignKey({
      name: "outbox_events_tenant_booking_fk",
      columns: [t.tenantId, t.bookingId],
      foreignColumns: [bookings.tenantId, bookings.id]
    }).onDelete("cascade"),
    check(
      "outbox_events_event_type_check",
      sql`${t.eventType} IN ('booking_reminder_24h', 'booking_reminder_2h', 'booking_expire_pending', 'whatsapp_booking_confirmation', 'whatsapp_booking_cancelled')`
    ),
    check(
      "outbox_events_status_check",
      sql`${t.status} IN ('pending', 'dispatched', 'processed', 'failed', 'cancelled')`
    ),
    check("outbox_events_attempts_check", sql`${t.attempts} >= 0`)
  ]
);

export const tenantWhatsappConfigs = pgTable(
  "tenant_whatsapp_configs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .unique()
      .references(() => tenants.id, { onDelete: "cascade" }),
    phoneNumberId: text("phone_number_id").unique(),
    displayPhoneE164: text("display_phone_e164"),
    fallbackEmail: text("fallback_email"),
    isVerified: boolean("is_verified").notNull().default(false),
    dailyQuotaLimit: integer("daily_quota_limit").notNull().default(100),
    dailySentCount: integer("daily_sent_count").notNull().default(0),
    quotaWindowDate: text("quota_window_date")
      .notNull()
      .default(sql`to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD')`),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull()
  },
  (t) => [
    check(
      "tenant_whatsapp_configs_daily_quota_limit_check",
      sql`${t.dailyQuotaLimit} >= 0`
    ),
    check(
      "tenant_whatsapp_configs_daily_sent_count_check",
      sql`${t.dailySentCount} >= 0`
    )
  ]
);

export const whatsappMessages = pgTable(
  "whatsapp_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    bookingId: uuid("booking_id"),
    wamid: text("wamid"),
    direction: text("direction").$type<WhatsappMessageDirection>().notNull(),
    channel: text("channel").$type<WhatsappMessageChannel>().notNull(),
    recipientPhone: text("recipient_phone").notNull(),
    bodyPreview: text("body_preview").notNull(),
    status: text("status").$type<WhatsappMessageStatus>().notNull(),
    fallbackUrl: text("fallback_url"),
    providerResponse: jsonb("provider_response").$type<Record<
      string,
      unknown
    > | null>(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull()
  },
  (t) => [
    foreignKey({
      name: "whatsapp_messages_tenant_booking_fk",
      columns: [t.tenantId, t.bookingId],
      foreignColumns: [bookings.tenantId, bookings.id]
    }).onDelete("set null"),
    check(
      "whatsapp_messages_direction_check",
      sql`${t.direction} IN ('inbound', 'outbound')`
    ),
    check(
      "whatsapp_messages_channel_check",
      sql`${t.channel} IN ('whatsapp_cloud', 'wa_me_fallback', 'email_fallback')`
    ),
    check(
      "whatsapp_messages_status_check",
      sql`${t.status} IN ('received', 'queued', 'sent', 'fallback', 'failed', 'ignored')`
    )
  ]
);

export const tenantUsers = pgTable(
  "tenant_users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    displayName: text("display_name").notNull(),
    role: text("role").$type<AdminUserRole>().notNull().default("owner"),
    passwordHash: text("password_hash").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull()
  },
  (t) => [
    unique("tenant_users_tenant_id_id_unique").on(t.tenantId, t.id),
    unique("tenant_users_tenant_id_email_unique").on(t.tenantId, t.email),
    check("tenant_users_role_check", sql`${t.role} IN ('owner', 'staff')`),
    check(
      "tenant_users_email_normalized_check",
      sql`${t.email} = lower(btrim(${t.email})) AND length(${t.email}) >= 5`
    )
  ]
);

export const adminSessions = pgTable(
  "admin_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", {
      withTimezone: true,
      mode: "date"
    }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull()
  },
  (t) => [
    foreignKey({
      name: "admin_sessions_tenant_user_fk",
      columns: [t.tenantId, t.userId],
      foreignColumns: [tenantUsers.tenantId, tenantUsers.id]
    }).onDelete("cascade"),
    index("admin_sessions_tenant_user_idx").on(t.tenantId, t.userId),
    index("admin_sessions_active_token_hash_idx")
      .on(t.tokenHash)
      .where(sql`${t.revokedAt} IS NULL`)
  ]
);

export const legalConsents = pgTable(
  "legal_consents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    userId: uuid("user_id"),
    consentScope: text("consent_scope").$type<LegalConsentScope>().notNull(),
    legalVersion: text("legal_version").notNull(),
    termsAcceptedAt: timestamp("terms_accepted_at", {
      withTimezone: true,
      mode: "date"
    }).notNull(),
    privacyAcceptedAt: timestamp("privacy_accepted_at", {
      withTimezone: true,
      mode: "date"
    }).notNull(),
    ipHash: text("ip_hash"),
    userAgentPreview: text("user_agent_preview"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull()
  },
  (t) => [
    foreignKey({
      name: "legal_consents_tenant_user_fk",
      columns: [t.tenantId, t.userId],
      foreignColumns: [tenantUsers.tenantId, tenantUsers.id]
    }).onDelete("set null"),
    index("legal_consents_tenant_created_at_idx").on(t.tenantId, t.createdAt),
    check(
      "legal_consents_scope_check",
      sql`${t.consentScope} IN ('account_registration', 'public_booking_whatsapp')`
    )
  ]
);

export const rateLimitBuckets = pgTable(
  "rate_limit_buckets",
  {
    bucketKey: text("bucket_key").primaryKey(),
    hitCount: integer("hit_count").notNull().default(1),
    windowStartedAt: timestamp("window_started_at", {
      withTimezone: true,
      mode: "date"
    })
      .defaultNow()
      .notNull(),
    expiresAt: timestamp("expires_at", {
      withTimezone: true,
      mode: "date"
    }).notNull()
  },
  (t) => [check("rate_limit_buckets_hit_count_check", sql`${t.hitCount} >= 0`)]
);

export type Tenant = typeof tenants.$inferSelect;
export type NewTenant = typeof tenants.$inferInsert;

export type Resource = typeof resources.$inferSelect;
export type NewResource = typeof resources.$inferInsert;

export type Service = typeof services.$inferSelect;
export type NewService = typeof services.$inferInsert;

export type WorkingSchedule = typeof workingSchedules.$inferSelect;
export type NewWorkingSchedule = typeof workingSchedules.$inferInsert;

export type ScheduleBlock = typeof scheduleBlocks.$inferSelect;
export type NewScheduleBlock = typeof scheduleBlocks.$inferInsert;

export type GroupSession = typeof groupSessions.$inferSelect;
export type NewGroupSession = typeof groupSessions.$inferInsert;

export type Booking = typeof bookings.$inferSelect;
export type NewBooking = typeof bookings.$inferInsert;

export type OutboxEvent = typeof outboxEvents.$inferSelect;
export type NewOutboxEvent = typeof outboxEvents.$inferInsert;

export type TenantWhatsappConfig = typeof tenantWhatsappConfigs.$inferSelect;
export type NewTenantWhatsappConfig = typeof tenantWhatsappConfigs.$inferInsert;
export type TenantWhatsAppConfig = TenantWhatsappConfig;
export type NewTenantWhatsAppConfig = NewTenantWhatsappConfig;

export type WhatsappMessage = typeof whatsappMessages.$inferSelect;
export type NewWhatsappMessage = typeof whatsappMessages.$inferInsert;
export type WhatsAppMessage = WhatsappMessage;
export type NewWhatsAppMessage = NewWhatsappMessage;

export type TenantUser = typeof tenantUsers.$inferSelect;
export type NewTenantUser = typeof tenantUsers.$inferInsert;

export type AdminSession = typeof adminSessions.$inferSelect;
export type NewAdminSession = typeof adminSessions.$inferInsert;

export type LegalConsent = typeof legalConsents.$inferSelect;
export type NewLegalConsent = typeof legalConsents.$inferInsert;

export type RateLimitBucket = typeof rateLimitBuckets.$inferSelect;
export type NewRateLimitBucket = typeof rateLimitBuckets.$inferInsert;
