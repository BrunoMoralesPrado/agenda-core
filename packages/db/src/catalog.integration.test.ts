import { randomUUID } from "node:crypto";
import { ResourceNotFoundError } from "@agenda-core/core";
import { inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDbClient, type DbConnection } from "./client";
import { requireDatabaseMigrationUrl, requireDatabaseUrl } from "./env";
import {
  getTenantCatalogBySlug,
  getTenantServiceAndResource,
  listBlockingBookingsForRange
} from "./repositories/catalog";
import { bookings, resources, services, tenants } from "./schema";

interface CatalogTenantFixture {
  readonly tenantId: string;
  readonly slug: string;
  readonly activeResourceFirstId: string;
  readonly activeResourceSecondId: string;
  readonly inactiveResourceId: string;
  readonly serviceId: string;
}

async function expectResourceNotFound(promise: Promise<unknown>): Promise<void> {
  let caught: unknown;
  try {
    await promise;
  } catch (error: unknown) {
    caught = error;
  }

  expect(caught).toBeInstanceOf(ResourceNotFoundError);
  expect((caught as ResourceNotFoundError).httpStatus).toBe(404);
  expect((caught as ResourceNotFoundError).code).toBe("NOT_FOUND");
}

describe("PostgreSQL catalog and availability range queries", () => {
  let appConn: DbConnection;
  let adminConn: DbConnection;
  let tenantA: CatalogTenantFixture;
  let tenantB: {
    readonly tenantId: string;
    readonly slug: string;
    readonly resourceId: string;
    readonly serviceId: string;
  };

  beforeAll(async () => {
    appConn = createDbClient(requireDatabaseUrl(), { max: 5 });
    adminConn = createDbClient(requireDatabaseMigrationUrl(), { max: 5 });

    const suffix = randomUUID().slice(0, 8);

    tenantA = {
      tenantId: randomUUID(),
      slug: `test-catalog-a-${suffix}`,
      activeResourceFirstId: randomUUID(),
      activeResourceSecondId: randomUUID(),
      inactiveResourceId: randomUUID(),
      serviceId: randomUUID()
    };

    tenantB = {
      tenantId: randomUUID(),
      slug: `test-catalog-b-${suffix}`,
      resourceId: randomUUID(),
      serviceId: randomUUID()
    };

    await adminConn.db.insert(tenants).values([
      {
        id: tenantA.tenantId,
        slug: tenantA.slug,
        name: `Synthetic Catalog Studio A ${suffix}`,
        timezone: "America/Mexico_City",
        niche: "fitness"
      },
      {
        id: tenantB.tenantId,
        slug: tenantB.slug,
        name: `Synthetic Catalog Clinic B ${suffix}`,
        timezone: "America/Mexico_City",
        niche: "clinic"
      }
    ]);

    await adminConn.db.insert(resources).values([
      {
        id: tenantA.activeResourceSecondId,
        tenantId: tenantA.tenantId,
        name: "Beta Active Coach",
        kind: "specialist",
        isActive: true
      },
      {
        id: tenantA.activeResourceFirstId,
        tenantId: tenantA.tenantId,
        name: "Alpha Active Coach",
        kind: "specialist",
        isActive: true
      },
      {
        id: tenantA.inactiveResourceId,
        tenantId: tenantA.tenantId,
        name: "Inactive Coach",
        kind: "specialist",
        isActive: false
      },
      {
        id: tenantB.resourceId,
        tenantId: tenantB.tenantId,
        name: "Tenant B Specialist",
        kind: "specialist",
        isActive: true
      }
    ]);

    await adminConn.db.insert(services).values([
      {
        id: tenantA.serviceId,
        tenantId: tenantA.tenantId,
        name: "Synthetic Catalog Session A",
        durationMinutes: 60,
        priceCents: 45000,
        mode: "one_to_one",
        capacity: 1
      },
      {
        id: tenantB.serviceId,
        tenantId: tenantB.tenantId,
        name: "Synthetic Catalog Consultation B",
        durationMinutes: 60,
        priceCents: 60000,
        mode: "one_to_one",
        capacity: 1
      }
    ]);

    await adminConn.db.insert(bookings).values([
      {
        id: randomUUID(),
        tenantId: tenantA.tenantId,
        resourceId: tenantA.activeResourceFirstId,
        serviceId: tenantA.serviceId,
        mode: "one_to_one",
        timeSlot: {
          start: new Date("2027-06-10T09:00:00.000Z"),
          end: new Date("2027-06-10T10:00:00.000Z")
        },
        status: "confirmed",
        customerName: "Synthetic Confirmed",
        customerPhone: "+525500001001"
      },
      {
        id: randomUUID(),
        tenantId: tenantA.tenantId,
        resourceId: tenantA.activeResourceFirstId,
        serviceId: tenantA.serviceId,
        mode: "one_to_one",
        timeSlot: {
          start: new Date("2027-06-10T10:00:00.000Z"),
          end: new Date("2027-06-10T11:00:00.000Z")
        },
        status: "pending",
        customerName: "Synthetic Pending",
        customerPhone: "+525500001002"
      },
      {
        id: randomUUID(),
        tenantId: tenantA.tenantId,
        resourceId: tenantA.activeResourceFirstId,
        serviceId: tenantA.serviceId,
        mode: "one_to_one",
        timeSlot: {
          start: new Date("2027-06-10T09:30:00.000Z"),
          end: new Date("2027-06-10T10:30:00.000Z")
        },
        status: "cancelled",
        customerName: "Synthetic Cancelled",
        customerPhone: "+525500001003"
      },
      {
        id: randomUUID(),
        tenantId: tenantA.tenantId,
        resourceId: tenantA.activeResourceFirstId,
        serviceId: tenantA.serviceId,
        mode: "one_to_one",
        timeSlot: {
          start: new Date("2027-06-10T09:15:00.000Z"),
          end: new Date("2027-06-10T10:15:00.000Z")
        },
        status: "expired",
        customerName: "Synthetic Expired",
        customerPhone: "+525500001004"
      },
      {
        id: randomUUID(),
        tenantId: tenantA.tenantId,
        resourceId: tenantA.activeResourceFirstId,
        serviceId: tenantA.serviceId,
        mode: "one_to_one",
        timeSlot: {
          start: new Date("2027-06-10T11:00:00.000Z"),
          end: new Date("2027-06-10T12:00:00.000Z")
        },
        status: "confirmed",
        customerName: "Synthetic Contiguous",
        customerPhone: "+525500001005"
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

  describe("getTenantCatalogBySlug", () => {
    it("returns public tenant, active resources only, and services for an existing slug", async () => {
      const catalog = await getTenantCatalogBySlug(appConn.db, tenantA.slug);

      expect(catalog).not.toBeNull();
      expect(catalog?.tenant.id).toBe(tenantA.tenantId);
      expect(catalog?.tenant.slug).toBe(tenantA.slug);

      const resourceIds = catalog?.resources.map((r) => r.id) ?? [];
      expect(resourceIds).toEqual([
        tenantA.activeResourceFirstId,
        tenantA.activeResourceSecondId
      ]);
      expect(resourceIds).not.toContain(tenantA.inactiveResourceId);

      expect(catalog?.services).toHaveLength(1);
      expect(catalog?.services[0]?.id).toBe(tenantA.serviceId);
    });

    it("returns null for a non-existent slug", async () => {
      const catalog = await getTenantCatalogBySlug(
        appConn.db,
        `non-existent-slug-${randomUUID().slice(0, 8)}`
      );
      expect(catalog).toBeNull();
    });
  });

  describe("getTenantServiceAndResource", () => {
    it("resolves explicit resourceId and falls back to the first active resource when omitted", async () => {
      const explicit = await getTenantServiceAndResource(appConn.db, {
        tenantId: tenantA.tenantId,
        serviceId: tenantA.serviceId,
        resourceId: tenantA.activeResourceSecondId
      });
      expect(explicit.service.id).toBe(tenantA.serviceId);
      expect(explicit.resource.id).toBe(tenantA.activeResourceSecondId);

      const fallback = await getTenantServiceAndResource(appConn.db, {
        tenantId: tenantA.tenantId,
        serviceId: tenantA.serviceId
      });
      expect(fallback.service.id).toBe(tenantA.serviceId);
      expect(fallback.resource.id).toBe(tenantA.activeResourceFirstId);
    });

    it("throws ResourceNotFoundError (404) for cross-tenant service/resource, inactive resource, or invalid UUID", async () => {
      await expectResourceNotFound(
        getTenantServiceAndResource(appConn.db, {
          tenantId: tenantA.tenantId,
          serviceId: tenantB.serviceId,
          resourceId: tenantA.activeResourceFirstId
        })
      );

      await expectResourceNotFound(
        getTenantServiceAndResource(appConn.db, {
          tenantId: tenantA.tenantId,
          serviceId: tenantA.serviceId,
          resourceId: tenantB.resourceId
        })
      );

      await expectResourceNotFound(
        getTenantServiceAndResource(appConn.db, {
          tenantId: tenantA.tenantId,
          serviceId: tenantA.serviceId,
          resourceId: tenantA.inactiveResourceId
        })
      );

      await expectResourceNotFound(
        getTenantServiceAndResource(appConn.db, {
          tenantId: tenantA.tenantId,
          serviceId: "not-a-valid-uuid"
        })
      );

      await expectResourceNotFound(
        getTenantServiceAndResource(appConn.db, {
          tenantId: tenantA.tenantId,
          serviceId: tenantA.serviceId,
          resourceId: "not-a-valid-uuid"
        })
      );
    });
  });

  describe("listBlockingBookingsForRange", () => {
    it("returns only pending/confirmed overlapping bookings and ignores cancelled, expired, and contiguous bookings", async () => {
      const blocking = await listBlockingBookingsForRange(appConn.db, {
        tenantId: tenantA.tenantId,
        resourceId: tenantA.activeResourceFirstId,
        rangeStart: new Date("2027-06-10T09:00:00.000Z"),
        rangeEnd: new Date("2027-06-10T11:00:00.000Z")
      });

      expect(blocking).toHaveLength(2);
      expect(blocking.map((b) => b.status)).toEqual(["confirmed", "pending"]);
      expect(blocking[0]?.start.toISOString()).toBe("2027-06-10T09:00:00.000Z");
      expect(blocking[0]?.end.toISOString()).toBe("2027-06-10T10:00:00.000Z");
      expect(blocking[1]?.start.toISOString()).toBe("2027-06-10T10:00:00.000Z");
      expect(blocking[1]?.end.toISOString()).toBe("2027-06-10T11:00:00.000Z");
    });
  });
});
