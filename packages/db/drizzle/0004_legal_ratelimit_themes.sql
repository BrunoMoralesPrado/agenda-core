ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "theme_id" text DEFAULT 'lino-salvia' NOT NULL;
--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "color_mode" text DEFAULT 'light' NOT NULL;
--> statement-breakpoint
ALTER TABLE "tenants" DROP CONSTRAINT IF EXISTS "tenants_theme_id_check";
--> statement-breakpoint
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_theme_id_check"
	CHECK ("theme_id" IN ('lino-salvia', 'niebla-pizarra', 'piedra-pino', 'arcilla-cacao', 'arena-olivo', 'marfil-marino', 'bruma-petroleo', 'papel-grafito'));
--> statement-breakpoint
ALTER TABLE "tenants" DROP CONSTRAINT IF EXISTS "tenants_color_mode_check";
--> statement-breakpoint
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_color_mode_check"
	CHECK ("color_mode" IN ('light', 'dark', 'system'));
--> statement-breakpoint
REVOKE ALL ON TABLE "tenants" FROM app_user;
--> statement-breakpoint
GRANT SELECT ("id", "slug", "name", "timezone", "niche", "theme_id", "color_mode") ON TABLE "tenants" TO app_user;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "legal_consents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action,
	"user_id" uuid,
	"consent_scope" text NOT NULL,
	"legal_version" text NOT NULL,
	"terms_accepted_at" timestamp with time zone NOT NULL,
	"privacy_accepted_at" timestamp with time zone NOT NULL,
	"ip_hash" text,
	"user_agent_preview" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "legal_consents_scope_check" CHECK ("consent_scope" IN ('account_registration', 'public_booking_whatsapp')),
	CONSTRAINT "legal_consents_tenant_user_fk" FOREIGN KEY ("tenant_id", "user_id") REFERENCES "public"."tenant_users"("tenant_id", "id") ON DELETE SET NULL ("user_id") ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "legal_consents_tenant_created_at_idx"
	ON "legal_consents" ("tenant_id", "created_at");
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "legal_consents" TO app_user;
--> statement-breakpoint
ALTER TABLE "legal_consents" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "legal_consents" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "tenant_isolation_legal_consents" ON "legal_consents";
--> statement-breakpoint
CREATE POLICY "tenant_isolation_legal_consents" ON "legal_consents"
	AS PERMISSIVE
	FOR ALL
	TO app_user
	USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
	WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "rate_limit_buckets" (
	"bucket_key" text PRIMARY KEY NOT NULL,
	"hit_count" integer DEFAULT 1 NOT NULL,
	"window_started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "rate_limit_buckets_hit_count_check" CHECK ("hit_count" >= 0)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "rate_limit_buckets_expires_at_idx"
	ON "rate_limit_buckets" ("expires_at");
--> statement-breakpoint
REVOKE ALL ON TABLE "rate_limit_buckets" FROM PUBLIC, app_user;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.consume_rate_limit(
	p_bucket_key text,
	p_max_hits integer,
	p_window_seconds integer
)
RETURNS TABLE (allowed boolean, remaining integer, retry_after_seconds integer)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
	v_key text := btrim(COALESCE(p_bucket_key, ''));
	v_now timestamptz;
	v_hit_count integer;
	v_expires_at timestamptz;
	v_allowed boolean;
	v_remaining integer;
	v_retry_after integer;
BEGIN
	IF v_key = '' THEN
		RAISE EXCEPTION 'Rate limit bucket_key is required' USING ERRCODE = '22023';
	END IF;

	IF p_max_hits IS NULL OR p_max_hits <= 0 THEN
		RAISE EXCEPTION 'Rate limit max_hits must be positive' USING ERRCODE = '22023';
	END IF;

	IF p_window_seconds IS NULL OR p_window_seconds <= 0 THEN
		RAISE EXCEPTION 'Rate limit window_seconds must be positive' USING ERRCODE = '22023';
	END IF;

	PERFORM pg_advisory_xact_lock(hashtext('rate_limit'), hashtext(v_key));
	v_now := clock_timestamp();

	SELECT b.hit_count, b.expires_at
	INTO v_hit_count, v_expires_at
	FROM public.rate_limit_buckets AS b
	WHERE b.bucket_key = v_key
	FOR UPDATE;

	IF NOT FOUND THEN
		v_expires_at := v_now + make_interval(secs => p_window_seconds);
		INSERT INTO public.rate_limit_buckets (bucket_key, hit_count, window_started_at, expires_at)
		VALUES (v_key, 1, v_now, v_expires_at);

		v_allowed := true;
		v_remaining := GREATEST(0, p_max_hits - 1);
		v_retry_after := 0;
	ELSIF v_expires_at <= v_now THEN
		v_expires_at := v_now + make_interval(secs => p_window_seconds);
		UPDATE public.rate_limit_buckets
		SET hit_count = 1,
			window_started_at = v_now,
			expires_at = v_expires_at
		WHERE bucket_key = v_key;

		v_allowed := true;
		v_remaining := GREATEST(0, p_max_hits - 1);
		v_retry_after := 0;
	ELSIF v_hit_count < p_max_hits THEN
		v_hit_count := v_hit_count + 1;
		UPDATE public.rate_limit_buckets
		SET hit_count = v_hit_count
		WHERE bucket_key = v_key;

		v_allowed := true;
		v_remaining := GREATEST(0, p_max_hits - v_hit_count);
		v_retry_after := 0;
	ELSE
		v_allowed := false;
		v_remaining := 0;
		v_retry_after := GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_expires_at - v_now)))::integer);
	END IF;

	RETURN QUERY SELECT v_allowed, v_remaining, v_retry_after;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.consume_rate_limit(text, integer, integer) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.consume_rate_limit(text, integer, integer) TO app_user;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.register_tenant_account(
	p_slug text,
	p_business_name text,
	p_niche text,
	p_timezone text,
	p_theme_id text,
	p_color_mode text,
	p_email text,
	p_display_name text,
	p_password_hash text,
	p_legal_version text,
	p_ip_hash text,
	p_user_agent_preview text
)
RETURNS TABLE (tenant_id uuid, user_id uuid)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
	v_slug text := lower(btrim(COALESCE(p_slug, '')));
	v_business_name text := btrim(COALESCE(p_business_name, ''));
	v_niche text := btrim(COALESCE(p_niche, ''));
	v_timezone text := COALESCE(NULLIF(btrim(COALESCE(p_timezone, '')), ''), 'America/Mexico_City');
	v_theme_id text := COALESCE(NULLIF(btrim(COALESCE(p_theme_id, '')), ''), 'lino-salvia');
	v_color_mode text := COALESCE(NULLIF(btrim(COALESCE(p_color_mode, '')), ''), 'light');
	v_email text := lower(btrim(COALESCE(p_email, '')));
	v_display_name text := btrim(COALESCE(p_display_name, ''));
	v_password_hash text := btrim(COALESCE(p_password_hash, ''));
	v_legal_version text := btrim(COALESCE(p_legal_version, ''));
	v_ip_hash text := NULLIF(btrim(COALESCE(p_ip_hash, '')), '');
	v_user_agent_preview text := NULLIF(left(btrim(COALESCE(p_user_agent_preview, '')), 256), '');
	v_prev_tenant_id text := COALESCE(current_setting('app.tenant_id', true), '');
	v_tenant_id uuid;
	v_user_id uuid;
	v_now timestamptz := now();
BEGIN
	IF length(v_slug) < 3
		OR length(v_slug) > 60
		OR v_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
		OR v_slug IN (
			'admin',
			'api',
			'registro',
			'privacidad',
			'terminos',
			'login',
			'logout',
			'offline',
			'manifest.webmanifest',
			'sw.js',
			'icons',
			'_next',
			'favicon.ico'
		)
	THEN
		RAISE EXCEPTION 'Invalid or reserved tenant slug' USING ERRCODE = '22023';
	END IF;

	IF length(v_business_name) < 2 OR length(v_business_name) > 120 THEN
		RAISE EXCEPTION 'Invalid business name' USING ERRCODE = '22023';
	END IF;

	IF v_niche NOT IN ('fitness', 'clinic') THEN
		RAISE EXCEPTION 'Invalid tenant niche' USING ERRCODE = '22023';
	END IF;

	IF v_theme_id NOT IN (
		'lino-salvia',
		'niebla-pizarra',
		'piedra-pino',
		'arcilla-cacao',
		'arena-olivo',
		'marfil-marino',
		'bruma-petroleo',
		'papel-grafito'
	) THEN
		RAISE EXCEPTION 'Invalid theme_id' USING ERRCODE = '22023';
	END IF;

	IF v_color_mode NOT IN ('light', 'dark', 'system') THEN
		RAISE EXCEPTION 'Invalid color_mode' USING ERRCODE = '22023';
	END IF;

	IF length(v_email) < 5
		OR position('@' in v_email) <= 1
		OR position('@' in v_email) = length(v_email)
	THEN
		RAISE EXCEPTION 'Invalid email' USING ERRCODE = '22023';
	END IF;

	IF length(v_display_name) < 2 OR length(v_display_name) > 120 THEN
		RAISE EXCEPTION 'Invalid display name' USING ERRCODE = '22023';
	END IF;

	IF v_password_hash = '' THEN
		RAISE EXCEPTION 'Password hash is required' USING ERRCODE = '22023';
	END IF;

	IF v_legal_version = '' THEN
		RAISE EXCEPTION 'Legal version is required' USING ERRCODE = '22023';
	END IF;

	INSERT INTO public.tenants (slug, name, timezone, niche, theme_id, color_mode)
	VALUES (v_slug, v_business_name, v_timezone, v_niche, v_theme_id, v_color_mode)
	RETURNING id INTO v_tenant_id;

	PERFORM set_config('app.tenant_id', v_tenant_id::text, true);

	INSERT INTO public.tenant_users (tenant_id, email, display_name, role, password_hash, is_active)
	VALUES (v_tenant_id, v_email, v_display_name, 'owner', v_password_hash, true)
	RETURNING id INTO v_user_id;

	INSERT INTO public.resources (tenant_id, name, kind, is_active)
	VALUES (v_tenant_id, 'Atención Principal', 'specialist', true);

	INSERT INTO public.services (tenant_id, name, duration_minutes, price_cents, mode, capacity)
	VALUES (v_tenant_id, 'Cita General', 60, 30000, 'one_to_one', 1);

	INSERT INTO public.working_schedules (tenant_id, resource_id, day_of_week, start_time, end_time, is_active)
	SELECT v_tenant_id, NULL, d, '09:00', '18:00', true
	FROM generate_series(1, 6) AS d;

	INSERT INTO public.legal_consents (
		tenant_id,
		user_id,
		consent_scope,
		legal_version,
		terms_accepted_at,
		privacy_accepted_at,
		ip_hash,
		user_agent_preview
	)
	VALUES (
		v_tenant_id,
		v_user_id,
		'account_registration',
		v_legal_version,
		v_now,
		v_now,
		v_ip_hash,
		v_user_agent_preview
	);

	PERFORM set_config('app.tenant_id', v_prev_tenant_id, true);

	RETURN QUERY SELECT v_tenant_id, v_user_id;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.register_tenant_account(text, text, text, text, text, text, text, text, text, text, text, text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.register_tenant_account(text, text, text, text, text, text, text, text, text, text, text, text) TO app_user;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.update_tenant_appearance(
	p_tenant_id uuid,
	p_theme_id text,
	p_color_mode text
)
RETURNS boolean
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
	v_raw_context text := NULLIF(btrim(COALESCE(current_setting('app.tenant_id', true), '')), '');
	v_context_tenant_id uuid;
BEGIN
	IF v_raw_context IS NULL THEN
		RAISE EXCEPTION 'Cross-tenant appearance update denied' USING ERRCODE = '42501';
	END IF;

	BEGIN
		v_context_tenant_id := v_raw_context::uuid;
	EXCEPTION WHEN invalid_text_representation THEN
		RAISE EXCEPTION 'Cross-tenant appearance update denied' USING ERRCODE = '42501';
	END;

	IF p_tenant_id IS NULL OR p_tenant_id <> v_context_tenant_id THEN
		RAISE EXCEPTION 'Cross-tenant appearance update denied' USING ERRCODE = '42501';
	END IF;

	IF p_theme_id IS NULL OR p_theme_id NOT IN (
		'lino-salvia',
		'niebla-pizarra',
		'piedra-pino',
		'arcilla-cacao',
		'arena-olivo',
		'marfil-marino',
		'bruma-petroleo',
		'papel-grafito'
	) THEN
		RAISE EXCEPTION 'Invalid theme_id' USING ERRCODE = '22023';
	END IF;

	IF p_color_mode IS NULL OR p_color_mode NOT IN ('light', 'dark', 'system') THEN
		RAISE EXCEPTION 'Invalid color_mode' USING ERRCODE = '22023';
	END IF;

	UPDATE public.tenants
	SET theme_id = p_theme_id,
		color_mode = p_color_mode
	WHERE id = p_tenant_id;

	RETURN FOUND;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.update_tenant_appearance(uuid, text, text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.update_tenant_appearance(uuid, text, text) TO app_user;
