CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_time_slot_bounds_check"
  CHECK (NOT isempty("time_slot") AND lower_inc("time_slot") AND NOT upper_inc("time_slot"));
--> statement-breakpoint
ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_one_to_one_no_overlap"
  EXCLUDE USING gist (
    "tenant_id" WITH =,
    "resource_id" WITH =,
    "time_slot" WITH &&
  )
  WHERE ("status" IN ('pending', 'confirmed') AND "mode" = 'one_to_one');
--> statement-breakpoint
REVOKE ALL ON TABLE "tenants" FROM app_user;
--> statement-breakpoint
GRANT SELECT ("id", "slug", "name", "timezone", "niche") ON TABLE "tenants" TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "resources", "services", "bookings" TO app_user;
--> statement-breakpoint
ALTER TABLE "resources" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "resources" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_resources" ON "resources"
  AS PERMISSIVE
  FOR ALL
  TO app_user
  USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "services" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "services" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_services" ON "services"
  AS PERMISSIVE
  FOR ALL
  TO app_user
  USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "bookings" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "bookings" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "tenant_isolation_bookings" ON "bookings"
  AS PERMISSIVE
  FOR ALL
  TO app_user
  USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
