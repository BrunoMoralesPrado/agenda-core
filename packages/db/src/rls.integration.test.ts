import { randomUUID } from "node:crypto";
import { eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDbClient, type DbConnection } from "./client";
import { requireDatabaseMigrationUrl, requireDatabaseUrl } from "./env";
import { getPgErrorCode, getPublicTenantBySlug } from "./repositories/bookings";
import { bookings, resources, services, tenants } from "./schema";
import { withTenant } from "./tenant";

interface SyntheticTenantFixture {
  readonly tenantId: string;
  readonly slug: string;
  readonly resourceId: string;
  readonly serviceId: string;
  readonly bookingId: string;
}

async function expectPgErrorCode(
  promise: Promise<unknown>,
  expectedCode: string
): Promise<void> {
  let caught: unknown;
  try {
    await promise;
  } catch (error: unknown) {
    caught = error;
  }

  expect(caught).toBeDefined();
  expect(getPgErrorCode(caught)).toBe(expectedCode);
}

describe("PostgreSQL RLS multi-tenant isolation", () => {
  let appConn: DbConnection;
  let adminConn: DbConnection;
  let tenantA: SyntheticTenantFixture;
  let tenantB: SyntheticTenantFixture;

  beforeAll(async () => {
    appConn = createDbClient(requireDatabaseUrl(), { max: 5 });
    adminConn = createDbClient(requireDatabaseMigrationUrl(), { max: 5 });

    const suffix = randomUUID().slice(0, 8);
    const tenantAId = randomUUID();
    const tenantBId = randomUUID();
    const resourceAId = randomUUID();
    const resourceBId = randomUUID();
    const serviceAId = randomUUID();
    const serviceBId = randomUUID();
    const bookingAId = randomUUID();
    const bookingBId = randomUUID();

    tenantA = {
      tenantId: tenantAId,
      slug: `test-rls-a-${suffix}`,
      resourceId: resourceAId,
      serviceId: serviceAId,
      bookingId: bookingAId
    };

    tenantB = {
      tenantId: tenantBId,
      slug: `test-rls-b-${suffix}`,
      resourceId: resourceBId,
      serviceId: serviceBId,
      bookingId: bookingBId
    };

    await adminConn.db.insert(tenants).values([
      {
        id: tenantA.tenantId,
        slug: tenantA.slug,
        name: `Synthetic Studio A ${suffix}`,
        timezone: "America/Mexico_City",
        niche: "fitness"
      },
      {
        id: tenantB.tenantId,
        slug: tenantB.slug,
        name: `Synthetic Clinic B ${suffix}`,
        timezone: "America/Mexico_City",
        niche: "clinic"
      }
    ]);

    await adminConn.db.insert(resources).values([
      {
        id: tenantA.resourceId,
        tenantId: tenantA.tenantId,
        name: "Synthetic Coach A",
        kind: "specialist"
      },
      {
        id: tenantB.resourceId,
        tenantId: tenantB.tenantId,
        name: "Synthetic Specialist B",
        kind: "specialist"
      }
    ]);

    await adminConn.db.insert(services).values([
      {
        id: tenantA.serviceId,
        tenantId: tenantA.tenantId,
        name: "Synthetic Session A",
        durationMinutes: 60,
        priceCents: 45000,
        mode: "one_to_one",
        capacity: 1
      },
      {
        id: tenantB.serviceId,
        tenantId: tenantB.tenantId,
        name: "Synthetic Consultation B",
        durationMinutes: 60,
        priceCents: 60000,
        mode: "one_to_one",
        capacity: 1
      }
    ]);

    await adminConn.db.insert(bookings).values([
      {
        id: tenantA.bookingId,
        tenantId: tenantA.tenantId,
        resourceId: tenantA.resourceId,
        serviceId: tenantA.serviceId,
        mode: "one_to_one",
        timeSlot: {
          start: new Date("2027-05-10T10:00:00.000Z"),
          end: new Date("2027-05-10T11:00:00.000Z")
        },
        status: "confirmed",
        customerName: "Synthetic Customer A",
        customerPhone: "+525500000001"
      },
      {
        id: tenantB.bookingId,
        tenantId: tenantB.tenantId,
        resourceId: tenantB.resourceId,
        serviceId: tenantB.serviceId,
        mode: "one_to_one",
        timeSlot: {
          start: new Date("2027-05-10T10:00:00.000Z"),
          end: new Date("2027-05-10T11:00:00.000Z")
        },
        status: "confirmed",
        customerName: "Synthetic Customer B",
        customerPhone: "+525500000002"
      }
    ]);
  });

  afterAll(async () => {
    if (adminConn && tenantA && tenantB) {
      const testTenantIds = [tenantA.tenantId, tenantB.tenantId];
      await adminConn.db
        .delete(bookings)
        .where(inArray(bookings.tenantId, testTenantIds));
      await adminConn.db
        .delete(tenants)
        .where(inArray(tenants.id, testTenantIds));
    }

    await Promise.all([appConn?.pool.end(), adminConn?.pool.end()]);
  });

  it("connects as unprivileged app_user without superuser or bypassrls", async () => {
    const result = await appConn.db.execute(
      sql`SELECT current_user AS current_user, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`
    );

    expect(result.rows).toHaveLength(1);
    const row = result.rows[0] as {
      current_user: string;
      rolsuper: boolean;
      rolbypassrls: boolean;
    };
    expect(row.current_user).toBe("app_user");
    expect(row.rolsuper).toBe(false);
    expect(row.rolbypassrls).toBe(false);
  });

  it("isolates SELECT inside withTenant(A) so only Tenant A rows are visible", async () => {
    await withTenant(appConn.db, tenantA.tenantId, async (tx) => {
      const visibleResources = await tx.select().from(resources);
      const visibleServices = await tx.select().from(services);
      const visibleBookings = await tx.select().from(bookings);

      expect(visibleResources).toHaveLength(1);
      expect(visibleResources[0]?.id).toBe(tenantA.resourceId);
      expect(visibleResources.some((r) => r.tenantId === tenantB.tenantId)).toBe(
        false
      );

      expect(visibleServices).toHaveLength(1);
      expect(visibleServices[0]?.id).toBe(tenantA.serviceId);
      expect(visibleServices.some((s) => s.tenantId === tenantB.tenantId)).toBe(
        false
      );

      expect(visibleBookings).toHaveLength(1);
      expect(visibleBookings[0]?.id).toBe(tenantA.bookingId);
      expect(visibleBookings.some((b) => b.tenantId === tenantB.tenantId)).toBe(
        false
      );
    });
  });

  it("prevents cross-tenant UPDATE and DELETE against Tenant B from withTenant(A)", async () => {
    await withTenant(appConn.db, tenantA.tenantId, async (tx) => {
      const updatedBookings = await tx
        .update(bookings)
        .set({ customerName: "Tampered Name" })
        .where(eq(bookings.id, tenantB.bookingId))
        .returning();

      const deletedBookings = await tx
        .delete(bookings)
        .where(eq(bookings.id, tenantB.bookingId))
        .returning();

      expect(updatedBookings).toHaveLength(0);
      expect(deletedBookings).toHaveLength(0);
    });

    const [bookingB] = await adminConn.db
      .select()
      .from(bookings)
      .where(eq(bookings.id, tenantB.bookingId));

    expect(bookingB).toBeDefined();
    expect(bookingB?.customerName).toBe("Synthetic Customer B");
    expect(bookingB?.status).toBe("confirmed");
  });

  it("rejects cross-tenant INSERT (tenantId = B inside withTenant(A)) with SQLSTATE 42501", async () => {
    await expectPgErrorCode(
      withTenant(appConn.db, tenantA.tenantId, async (tx) => {
        await tx.insert(bookings).values({
          tenantId: tenantB.tenantId,
          resourceId: tenantB.resourceId,
          serviceId: tenantB.serviceId,
          mode: "one_to_one",
          timeSlot: {
            start: new Date("2027-05-10T14:00:00.000Z"),
            end: new Date("2027-05-10T15:00:00.000Z")
          },
          status: "pending",
          customerName: "Cross Tenant Attempt",
          customerPhone: "+525500000099"
        });
      }),
      "42501"
    );
  });

  it("fails closed outside withTenant: SELECT returns 0 rows and INSERT fails with 42501", async () => {
    const selectedResources = await appConn.db.select().from(resources);
    const selectedServices = await appConn.db.select().from(services);
    const selectedBookings = await appConn.db.select().from(bookings);

    expect(selectedResources).toHaveLength(0);
    expect(selectedServices).toHaveLength(0);
    expect(selectedBookings).toHaveLength(0);

    await expectPgErrorCode(
      appConn.db.insert(bookings).values({
        tenantId: tenantA.tenantId,
        resourceId: tenantA.resourceId,
        serviceId: tenantA.serviceId,
        mode: "one_to_one",
        timeSlot: {
          start: new Date("2027-05-10T16:00:00.000Z"),
          end: new Date("2027-05-10T17:00:00.000Z")
        },
        status: "pending",
        customerName: "No Context Attempt",
        customerPhone: "+525500000098"
      }),
      "42501"
    );
  });

  it("allows getPublicTenantBySlug for app_user while blocking INSERT/UPDATE/DELETE on tenants with 42501", async () => {
    const publicTenant = await getPublicTenantBySlug(appConn.db, tenantA.slug);
    expect(publicTenant).not.toBeNull();
    expect(publicTenant?.id).toBe(tenantA.tenantId);
    expect(publicTenant?.slug).toBe(tenantA.slug);

    await expectPgErrorCode(
      appConn.db.insert(tenants).values({
        slug: `unauthorized-tenant-${randomUUID().slice(0, 8)}`,
        name: "Unauthorized Tenant",
        timezone: "America/Mexico_City",
        niche: "fitness"
      }),
      "42501"
    );

    await expectPgErrorCode(
      appConn.db
        .update(tenants)
        .set({ name: "Hijacked Tenant" })
        .where(eq(tenants.id, tenantA.tenantId)),
      "42501"
    );

    await expectPgErrorCode(
      appConn.db.delete(tenants).where(eq(tenants.id, tenantA.tenantId)),
      "42501"
    );
  });

  it("enforces composite foreign key (23503) even as admin when mixing tenantA with tenantB resource", async () => {
    await expectPgErrorCode(
      adminConn.db.insert(bookings).values({
        tenantId: tenantA.tenantId,
        resourceId: tenantB.resourceId,
        serviceId: tenantA.serviceId,
        mode: "one_to_one",
        timeSlot: {
          start: new Date("2027-05-10T18:00:00.000Z"),
          end: new Date("2027-05-10T19:00:00.000Z")
        },
        status: "pending",
        customerName: "Composite FK Violation",
        customerPhone: "+525500000097"
      }),
      "23503"
    );
  });
});
