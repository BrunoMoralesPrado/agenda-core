import {
  tenantCatalogResponseSchema,
  type AvailableSlot
} from "@agenda-core/api";
import {
  calculateAvailableSlots,
  DEFAULT_WORKING_WINDOW,
  formatInTimeZone,
  localDateTimeToUtc
} from "@agenda-core/core";
import {
  getPublicTenantBySlug,
  getTenantCatalogBySlug,
  listBlockingBookingsForRange,
  withTenant
} from "@agenda-core/db";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BookingExperience } from "../../components/booking/BookingExperience";
import { getWebDb } from "../../lib/db";

export const dynamic = "force-dynamic";

interface TenantBookingPageProps {
  readonly params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params
}: TenantBookingPageProps): Promise<Metadata> {
  const { slug } = await params;
  const tenant = await getPublicTenantBySlug(getWebDb(), slug);

  if (!tenant) {
    return {
      title: {
        absolute: "No encontramos este negocio | Agenda Core"
      }
    };
  }

  return {
    title: {
      absolute: `${tenant.name} — Reserva tu horario | Agenda Core`
    },
    description: `Consulta horarios disponibles en tiempo real y confirma tu reserva en ${tenant.name}.`
  };
}

export default async function TenantBookingPage({
  params
}: TenantBookingPageProps) {
  const { slug } = await params;
  const db = getWebDb();
  const catalog = await getTenantCatalogBySlug(db, slug);

  if (!catalog) {
    notFound();
  }

  const publicCatalog = tenantCatalogResponseSchema.parse({
    tenant: {
      id: catalog.tenant.id,
      slug: catalog.tenant.slug,
      name: catalog.tenant.name,
      timezone: catalog.tenant.timezone,
      niche: catalog.tenant.niche
    },
    resources: catalog.resources.map((resource) => ({
      id: resource.id,
      name: resource.name,
      kind: resource.kind
    })),
    services: catalog.services.map((service) => ({
      id: service.id,
      name: service.name,
      durationMinutes: service.durationMinutes,
      priceCents: service.priceCents,
      mode: service.mode,
      capacity: service.capacity
    }))
  });

  const initialDate = formatInTimeZone(
    new Date(),
    publicCatalog.tenant.timezone
  ).date;
  const initialService =
    publicCatalog.services.find((service) => service.mode === "one_to_one") ??
    null;
  const initialResource = publicCatalog.resources[0] ?? null;

  let initialSlots: AvailableSlot[] = [];

  if (initialService && initialResource) {
    const rangeStart = localDateTimeToUtc(
      initialDate,
      DEFAULT_WORKING_WINDOW.startTime,
      publicCatalog.tenant.timezone
    );
    const rangeEnd = localDateTimeToUtc(
      initialDate,
      DEFAULT_WORKING_WINDOW.endTime,
      publicCatalog.tenant.timezone
    );

    const existingBookings = await withTenant(
      db,
      publicCatalog.tenant.id,
      async (tx) =>
        listBlockingBookingsForRange(tx, {
          tenantId: publicCatalog.tenant.id,
          resourceId: initialResource.id,
          rangeStart,
          rangeEnd
        })
    );

    const availableSlots = calculateAvailableSlots({
      date: initialDate,
      timeZone: publicCatalog.tenant.timezone,
      window: DEFAULT_WORKING_WINDOW,
      durationMinutes: initialService.durationMinutes,
      existingBookings
    });

    initialSlots = availableSlots.map((slot) => ({
      startAt: slot.start.toISOString(),
      endAt: slot.end.toISOString(),
      localStart: formatInTimeZone(slot.start, publicCatalog.tenant.timezone)
        .time,
      localEnd: formatInTimeZone(slot.end, publicCatalog.tenant.timezone).time
    }));
  }

  return (
    <BookingExperience
      catalog={publicCatalog}
      initialDate={initialDate}
      initialServiceId={initialService?.id ?? null}
      initialResourceId={initialResource?.id ?? null}
      initialSlots={initialSlots}
    />
  );
}
