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
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid
} from "drizzle-orm/pg-core";
import { tstzrange } from "./types/tstzrange";

export const tenants = pgTable(
  "tenants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    timezone: text("timezone").notNull().default("America/Mexico_City"),
    niche: text("niche").$type<TenantNiche>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull()
  },
  (t) => [
    check("tenants_niche_check", sql`${t.niche} IN ('fitness', 'clinic')`)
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
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull()
  },
  (t) => [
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
    check("bookings_mode_check", sql`${t.mode} IN ('one_to_one', 'group')`),
    check(
      "bookings_status_check",
      sql`${t.status} IN ('pending', 'confirmed', 'cancelled', 'expired')`
    )
  ]
);

export type Tenant = typeof tenants.$inferSelect;
export type NewTenant = typeof tenants.$inferInsert;

export type Resource = typeof resources.$inferSelect;
export type NewResource = typeof resources.$inferInsert;

export type Service = typeof services.$inferSelect;
export type NewService = typeof services.$inferInsert;

export type Booking = typeof bookings.$inferSelect;
export type NewBooking = typeof bookings.$inferInsert;
