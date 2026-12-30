import {
  tenantCatalogResponseSchema,
  type AvailableSlot
} from "@agenda-core/api";
import { formatInTimeZone } from "@agenda-core/core";
import {
  getPublicTenantBySlug,
  getTenantCatalogBySlug
} from "@agenda-core/db";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BookingExperience } from "../../components/booking/BookingExperience";
import { getAvailabilityForDate } from "../../lib/availability-service";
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
      niche: catalog.tenant.niche,
      themeId: catalog.tenant.themeId,
      colorMode: catalog.tenant.colorMode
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
    publicCatalog.services[0] ??
    null;
  const initialResource = publicCatalog.resources[0] ?? null;

  let initialSlots: AvailableSlot[] = [];

  if (initialService && initialResource) {
    const availability = await getAvailabilityForDate(db, {
      tenant: publicCatalog.tenant,
      service: initialService,
      resource: initialResource,
      date: initialDate
    });
    initialSlots = availability.slots;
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
