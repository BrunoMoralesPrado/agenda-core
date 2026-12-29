CREATE TABLE IF NOT EXISTS "working_schedules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action,
	"resource_id" uuid,
	"day_of_week" integer NOT NULL,
	"start_time" text NOT NULL,
	"end_time" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "working_schedules_day_of_week_check" CHECK ("day_of_week" BETWEEN 0 AND 6),
	CONSTRAINT "working_schedules_start_time_check" CHECK ("start_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
	CONSTRAINT "working_schedules_end_time_check" CHECK ("end_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
	CONSTRAINT "working_schedules_time_order_check" CHECK ("start_time" < "end_time"),
	CONSTRAINT "working_schedules_tenant_resource_fk" FOREIGN KEY ("tenant_id","resource_id") REFERENCES "public"."resources"("tenant_id","id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "working_schedules_tenant_resource_day_idx"
	ON "working_schedules" ("tenant_id", "resource_id", "day_of_week");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "schedule_blocks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action,
	"resource_id" uuid,
	"block_slot" "tstzrange" NOT NULL,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "schedule_blocks_slot_bounds_check" CHECK (NOT isempty("block_slot") AND lower_inc("block_slot") AND NOT upper_inc("block_slot")),
	CONSTRAINT "schedule_blocks_tenant_resource_fk" FOREIGN KEY ("tenant_id","resource_id") REFERENCES "public"."resources"("tenant_id","id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "schedule_blocks_tenant_slot_gist_idx"
	ON "schedule_blocks" USING gist ("tenant_id", "block_slot");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "group_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action,
	"resource_id" uuid NOT NULL,
	"service_id" uuid NOT NULL,
	"time_slot" "tstzrange" NOT NULL,
	"capacity" integer NOT NULL,
	"booked_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "group_sessions_tenant_id_id_unique" UNIQUE ("tenant_id", "id"),
	CONSTRAINT "group_sessions_slot_unique" UNIQUE ("tenant_id", "resource_id", "service_id", "time_slot"),
	CONSTRAINT "group_sessions_time_slot_bounds_check" CHECK (NOT isempty("time_slot") AND lower_inc("time_slot") AND NOT upper_inc("time_slot")),
	CONSTRAINT "group_sessions_capacity_check" CHECK ("capacity" > 1),
	CONSTRAINT "group_sessions_booked_count_check" CHECK ("booked_count" >= 0 AND "booked_count" <= "capacity"),
	CONSTRAINT "group_sessions_tenant_resource_fk" FOREIGN KEY ("tenant_id","resource_id") REFERENCES "public"."resources"("tenant_id","id") ON DELETE restrict ON UPDATE no action,
	CONSTRAINT "group_sessions_tenant_service_fk" FOREIGN KEY ("tenant_id","service_id") REFERENCES "public"."services"("tenant_id","id") ON DELETE restrict ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "group_sessions_tenant_resource_slot_gist_idx"
	ON "group_sessions" USING gist ("tenant_id", "resource_id", "time_slot");
--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "expires_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "group_session_id" uuid;
--> statement-breakpoint
DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint WHERE conname = 'bookings_tenant_id_id_unique'
	) THEN
		ALTER TABLE "bookings"
			ADD CONSTRAINT "bookings_tenant_id_id_unique" UNIQUE ("tenant_id", "id");
	END IF;
END
$$;
--> statement-breakpoint
DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM pg_constraint WHERE conname = 'bookings_tenant_group_session_fk'
	) THEN
		ALTER TABLE "bookings"
			ADD CONSTRAINT "bookings_tenant_group_session_fk"
			FOREIGN KEY ("tenant_id", "group_session_id")
			REFERENCES "public"."group_sessions"("tenant_id", "id")
			ON DELETE restrict ON UPDATE no action;
	END IF;
END
$$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "bookings_pending_expires_at_idx"
	ON "bookings" ("tenant_id", "expires_at")
	WHERE "status" = 'pending' AND "expires_at" IS NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "outbox_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action,
	"booking_id" uuid,
	"event_type" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"run_at" timestamp with time zone DEFAULT now() NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"dispatched_at" timestamp with time zone,
	"processed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "outbox_events_tenant_booking_event_unique" UNIQUE ("tenant_id", "booking_id", "event_type"),
	CONSTRAINT "outbox_events_event_type_check" CHECK ("event_type" IN ('booking_reminder_24h', 'booking_reminder_2h', 'booking_expire_pending', 'whatsapp_booking_confirmation', 'whatsapp_booking_cancelled')),
	CONSTRAINT "outbox_events_status_check" CHECK ("status" IN ('pending', 'dispatched', 'processed', 'failed', 'cancelled')),
	CONSTRAINT "outbox_events_attempts_check" CHECK ("attempts" >= 0),
	CONSTRAINT "outbox_events_tenant_booking_fk" FOREIGN KEY ("tenant_id","booking_id") REFERENCES "public"."bookings"("tenant_id","id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "outbox_events_pending_run_at_idx"
	ON "outbox_events" ("tenant_id", "run_at")
	WHERE "status" = 'pending';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tenant_whatsapp_configs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action,
	"phone_number_id" text,
	"display_phone_e164" text,
	"fallback_email" text,
	"is_verified" boolean DEFAULT false NOT NULL,
	"daily_quota_limit" integer DEFAULT 100 NOT NULL,
	"daily_sent_count" integer DEFAULT 0 NOT NULL,
	"quota_window_date" text DEFAULT to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD') NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tenant_whatsapp_configs_tenant_id_unique" UNIQUE ("tenant_id"),
	CONSTRAINT "tenant_whatsapp_configs_phone_number_id_unique" UNIQUE ("phone_number_id"),
	CONSTRAINT "tenant_whatsapp_configs_daily_quota_limit_check" CHECK ("daily_quota_limit" >= 0),
	CONSTRAINT "tenant_whatsapp_configs_daily_sent_count_check" CHECK ("daily_sent_count" >= 0)
);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.resolve_tenant_by_whatsapp_phone_number_id(p_phone_number_id text)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
	SELECT tenant_id
	FROM public.tenant_whatsapp_configs
	WHERE phone_number_id = p_phone_number_id
	LIMIT 1;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.resolve_tenant_by_whatsapp_phone_number_id(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.resolve_tenant_by_whatsapp_phone_number_id(text) TO app_user;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "whatsapp_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action,
	"booking_id" uuid,
	"wamid" text,
	"direction" text NOT NULL,
	"channel" text NOT NULL,
	"recipient_phone" text NOT NULL,
	"body_preview" text NOT NULL,
	"status" text NOT NULL,
	"fallback_url" text,
	"provider_response" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "whatsapp_messages_direction_check" CHECK ("direction" IN ('inbound', 'outbound')),
	CONSTRAINT "whatsapp_messages_channel_check" CHECK ("channel" IN ('whatsapp_cloud', 'wa_me_fallback', 'email_fallback')),
	CONSTRAINT "whatsapp_messages_status_check" CHECK ("status" IN ('received', 'queued', 'sent', 'fallback', 'failed', 'ignored')),
	CONSTRAINT "whatsapp_messages_tenant_booking_fk" FOREIGN KEY ("tenant_id","booking_id") REFERENCES "public"."bookings"("tenant_id","id") ON DELETE set null ("booking_id") ON UPDATE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "whatsapp_messages_tenant_wamid_unique_idx"
	ON "whatsapp_messages" ("tenant_id", "wamid")
	WHERE "wamid" IS NOT NULL;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
	"working_schedules",
	"schedule_blocks",
	"group_sessions",
	"outbox_events",
	"tenant_whatsapp_configs",
	"whatsapp_messages"
TO app_user;
--> statement-breakpoint
ALTER TABLE "working_schedules" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "working_schedules" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "tenant_isolation_working_schedules" ON "working_schedules";
--> statement-breakpoint
CREATE POLICY "tenant_isolation_working_schedules" ON "working_schedules"
	AS PERMISSIVE
	FOR ALL
	TO app_user
	USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
	WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "schedule_blocks" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "schedule_blocks" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "tenant_isolation_schedule_blocks" ON "schedule_blocks";
--> statement-breakpoint
CREATE POLICY "tenant_isolation_schedule_blocks" ON "schedule_blocks"
	AS PERMISSIVE
	FOR ALL
	TO app_user
	USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
	WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "group_sessions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "group_sessions" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "tenant_isolation_group_sessions" ON "group_sessions";
--> statement-breakpoint
CREATE POLICY "tenant_isolation_group_sessions" ON "group_sessions"
	AS PERMISSIVE
	FOR ALL
	TO app_user
	USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
	WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "outbox_events" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "outbox_events" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "tenant_isolation_outbox_events" ON "outbox_events";
--> statement-breakpoint
CREATE POLICY "tenant_isolation_outbox_events" ON "outbox_events"
	AS PERMISSIVE
	FOR ALL
	TO app_user
	USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
	WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "tenant_whatsapp_configs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "tenant_whatsapp_configs" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "tenant_isolation_tenant_whatsapp_configs" ON "tenant_whatsapp_configs";
--> statement-breakpoint
CREATE POLICY "tenant_isolation_tenant_whatsapp_configs" ON "tenant_whatsapp_configs"
	AS PERMISSIVE
	FOR ALL
	TO app_user
	USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
	WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "whatsapp_messages" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "whatsapp_messages" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "tenant_isolation_whatsapp_messages" ON "whatsapp_messages";
--> statement-breakpoint
CREATE POLICY "tenant_isolation_whatsapp_messages" ON "whatsapp_messages"
	AS PERMISSIVE
	FOR ALL
	TO app_user
	USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
	WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
