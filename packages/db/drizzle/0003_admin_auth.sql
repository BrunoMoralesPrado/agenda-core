CREATE TABLE IF NOT EXISTS "tenant_users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action,
	"email" text NOT NULL,
	"display_name" text NOT NULL,
	"role" text DEFAULT 'owner' NOT NULL,
	"password_hash" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tenant_users_tenant_id_id_unique" UNIQUE ("tenant_id", "id"),
	CONSTRAINT "tenant_users_tenant_id_email_unique" UNIQUE ("tenant_id", "email"),
	CONSTRAINT "tenant_users_role_check" CHECK ("role" IN ('owner', 'staff')),
	CONSTRAINT "tenant_users_email_normalized_check" CHECK ("email" = lower(btrim("email")) AND length("email") >= 5)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "admin_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_sessions_token_hash_unique" UNIQUE ("token_hash"),
	CONSTRAINT "admin_sessions_tenant_user_fk" FOREIGN KEY ("tenant_id","user_id") REFERENCES "public"."tenant_users"("tenant_id","id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "admin_sessions_tenant_user_idx"
	ON "admin_sessions" ("tenant_id", "user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "admin_sessions_active_token_hash_idx"
	ON "admin_sessions" ("token_hash")
	WHERE "revoked_at" IS NULL;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.resolve_admin_session_by_token_hash(p_token_hash text)
RETURNS TABLE (session_id uuid, tenant_id uuid, user_id uuid, expires_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
	SELECT id, tenant_id, user_id, expires_at
	FROM public.admin_sessions
	WHERE token_hash = p_token_hash
		AND revoked_at IS NULL
		AND expires_at > now()
	LIMIT 1;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.resolve_admin_session_by_token_hash(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.resolve_admin_session_by_token_hash(text) TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "tenant_users" TO app_user;
--> statement-breakpoint
ALTER TABLE "tenant_users" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "tenant_users" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "tenant_isolation_tenant_users" ON "tenant_users";
--> statement-breakpoint
CREATE POLICY "tenant_isolation_tenant_users" ON "tenant_users"
	AS PERMISSIVE
	FOR ALL
	TO app_user
	USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
	WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "admin_sessions" TO app_user;
--> statement-breakpoint
ALTER TABLE "admin_sessions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "admin_sessions" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "tenant_isolation_admin_sessions" ON "admin_sessions";
--> statement-breakpoint
CREATE POLICY "tenant_isolation_admin_sessions" ON "admin_sessions"
	AS PERMISSIVE
	FOR ALL
	TO app_user
	USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
	WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
