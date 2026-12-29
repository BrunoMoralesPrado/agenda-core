import {
  adminBookingItemSchema,
  adminResourceSchema,
  adminScheduleBlockSchema,
  adminScheduleSchema,
  adminServiceSchema,
  adminUserSchema,
  publicTenantSchema
} from "@agenda-core/api";
import { formatInTimeZone, localDateTimeToUtc } from "@agenda-core/core";
import {
  listAllWorkingSchedules,
  listTenantBookingsForRange,
  listTenantResources,
  listTenantServices,
  listUpcomingScheduleBlocks,
  withTenant
} from "@agenda-core/db";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminDashboard } from "../../../components/admin/AdminDashboard";
import {
  addDaysToIsoDate,
  getWeekBoundsFromDate
} from "../../../components/admin/admin-format";
import { LockIcon } from "../../../components/admin/admin-icons";
import { getAuthenticatedAdminSession } from "../../../lib/admin-auth";
import { getWebDb } from "../../../lib/db";

export const dynamic = "force-dynamic";

interface TenantAdminPageProps {
  readonly params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params
}: TenantAdminPageProps): Promise<Metadata> {
  const [{ slug }, session] = await Promise.all([
    params,
    getAuthenticatedAdminSession()
  ]);

  if (!session || session.tenant.slug !== slug.trim()) {
    return {
      title: {
        absolute: "Panel operativo | Agenda Core"
      }
    };
  }

  return {
    title: {
      absolute: `${session.tenant.name} — Panel operativo | Agenda Core`
    },
    description: `Administración de agenda, catálogo y horarios de ${session.tenant.name}.`
  };
}

export default async function TenantAdminPage({
  params
}: TenantAdminPageProps) {
  const { slug: rawSlug } = await params;
  const slug = rawSlug.trim();
  const session = await getAuthenticatedAdminSession();

  if (!session) {
    redirect(`/admin/login?tenant=${encodeURIComponent(slug)}`);
  }

  if (session.tenant.slug !== slug) {
    return (
      <div className="flex min-h-dvh flex-col bg-canvas text-primary">
        <header className="border-b border-subtle bg-canvas">
          <div className="mx-auto flex w-full max-w-xl items-center justify-between px-4 py-4 sm:px-6">
            <Link
              href="/"
              className="touch-target inline-flex items-center gap-2.5 rounded-xl pr-2"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-soft text-accent">
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.75}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  focusable="false"
                >
                  <rect x="3.5" y="4.5" width="17" height="16" rx="2.5" />
                  <path d="M8 2.75v3.5" />
                  <path d="M16 2.75v3.5" />
                  <path d="M3.5 9.5h17" />
                  <path d="M8.5 14l2.25 2.25L15.5 11.5" />
                </svg>
              </span>
              <span className="text-base font-semibold tracking-tight text-primary">
                Agenda Core
              </span>
            </Link>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-10 sm:px-6">
          <section
            aria-labelledby="forbidden-tenant-heading"
            className="ui-enter flex flex-col gap-5 rounded-2xl border border-subtle bg-surface p-6 sm:p-7"
          >
            <div className="flex items-start gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-state-conflict-border bg-state-conflict-bg text-state-conflict">
                <LockIcon size={20} />
              </span>
              <div>
                <h1
                  id="forbidden-tenant-heading"
                  className="text-[1.5rem] font-bold leading-[1.25] tracking-[-0.02em] text-primary sm:text-[1.75rem]"
                >
                  Acceso restringido a este negocio
                </h1>
                <p className="mt-2 max-w-[55ch] text-base leading-[1.55] text-muted">
                  Tu sesión actual pertenece a{" "}
                  <span className="font-semibold text-primary">
                    {session.tenant.name}
                  </span>{" "}
                  y no tiene permisos para abrir ni consultar el panel de otro
                  negocio (código 403).
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <Link
                href={`/${session.tenant.slug}/admin`}
                className="ui-press touch-target inline-flex min-h-[48px] flex-1 items-center justify-center rounded-xl bg-accent px-4 py-2.5 text-center text-base font-semibold text-accent-contrast hover:bg-accent-hover"
              >
                Ir al panel de {session.tenant.name}
              </Link>
              <Link
                href={`/admin/login?switch=1&tenant=${encodeURIComponent(slug)}`}
                className="ui-press touch-target inline-flex min-h-[48px] flex-1 items-center justify-center rounded-xl border border-strong bg-surface px-4 py-2.5 text-center text-base font-medium text-primary hover:bg-subtle"
              >
                Cambiar de cuenta
              </Link>
            </div>
          </section>
        </main>
      </div>
    );
  }

  const db = getWebDb();
  const now = new Date();
  const todayIso = formatInTimeZone(now, session.tenant.timezone).date;
  const { monday: initialFrom, sunday: initialTo } = getWeekBoundsFromDate(
    todayIso,
    session.tenant.timezone
  );

  const rangeStart = localDateTimeToUtc(
    initialFrom,
    "00:00",
    session.tenant.timezone
  );
  const rangeEnd = localDateTimeToUtc(
    addDaysToIsoDate(initialTo, 1),
    "00:00",
    session.tenant.timezone
  );

  const {
    rawBookings,
    rawResources,
    rawServices,
    rawSchedules,
    rawBlocks
  } = await withTenant(db, session.tenant.id, async (tx) => {
    const [
      bookingsRows,
      resourcesRows,
      servicesRows,
      schedulesRows,
      blocksRows
    ] = await Promise.all([
      listTenantBookingsForRange(tx, {
        tenantId: session.tenant.id,
        rangeStart,
        rangeEnd
      }),
      listTenantResources(tx, session.tenant.id),
      listTenantServices(tx, session.tenant.id),
      listAllWorkingSchedules(tx, { tenantId: session.tenant.id }),
      listUpcomingScheduleBlocks(tx, {
        tenantId: session.tenant.id,
        from: now
      })
    ]);

    return {
      rawBookings: bookingsRows,
      rawResources: resourcesRows,
      rawServices: servicesRows,
      rawSchedules: schedulesRows,
      rawBlocks: blocksRows
    };
  });

  const tenant = publicTenantSchema.parse(session.tenant);
  const user = adminUserSchema.parse(session.user);

  const initialBookings = rawBookings.map((booking) => {
    const localStartParts = formatInTimeZone(
      booking.timeSlot.start,
      session.tenant.timezone
    );
    const localEndParts = formatInTimeZone(
      booking.timeSlot.end,
      session.tenant.timezone
    );

    return adminBookingItemSchema.parse({
      id: booking.id,
      tenantId: booking.tenantId,
      resourceId: booking.resourceId,
      serviceId: booking.serviceId,
      mode: booking.mode,
      status: booking.status,
      startAt: booking.timeSlot.start.toISOString(),
      endAt: booking.timeSlot.end.toISOString(),
      customerName: booking.customerName,
      customerPhone: booking.customerPhone,
      generalNote: booking.generalNote ?? null,
      createdAt: booking.createdAt.toISOString(),
      resourceName: booking.resourceName,
      serviceName: booking.serviceName,
      serviceDurationMinutes: booking.serviceDurationMinutes,
      localDate: localStartParts.date,
      localStart: localStartParts.time,
      localEnd: localEndParts.time,
      expiresAt: booking.expiresAt ? booking.expiresAt.toISOString() : null
    });
  });

  const initialResources = rawResources.map((resource) =>
    adminResourceSchema.parse({
      id: resource.id,
      name: resource.name,
      kind: resource.kind,
      isActive: resource.isActive,
      createdAt: resource.createdAt.toISOString()
    })
  );

  const initialServices = rawServices.map((service) =>
    adminServiceSchema.parse({
      id: service.id,
      name: service.name,
      durationMinutes: service.durationMinutes,
      priceCents: service.priceCents,
      mode: service.mode,
      capacity: service.capacity,
      createdAt: service.createdAt.toISOString()
    })
  );

  const initialSchedules = rawSchedules.map((schedule) =>
    adminScheduleSchema.parse({
      id: schedule.id,
      resourceId: schedule.resourceId,
      dayOfWeek: schedule.dayOfWeek,
      startTime: schedule.startTime,
      endTime: schedule.endTime,
      isActive: schedule.isActive
    })
  );

  const initialBlocks = rawBlocks.map((block) =>
    adminScheduleBlockSchema.parse({
      id: block.id,
      resourceId: block.resourceId,
      startAt: block.blockSlot.start.toISOString(),
      endAt: block.blockSlot.end.toISOString(),
      reason: block.reason ?? null
    })
  );

  return (
    <AdminDashboard
      tenant={tenant}
      user={user}
      todayIso={todayIso}
      initialFrom={initialFrom}
      initialTo={initialTo}
      initialBookings={initialBookings}
      initialResources={initialResources}
      initialServices={initialServices}
      initialSchedules={initialSchedules}
      initialBlocks={initialBlocks}
    />
  );
}
