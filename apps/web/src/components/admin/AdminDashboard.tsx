"use client";

import type {
  AdminBookingItem,
  AdminResource,
  AdminSchedule,
  AdminScheduleBlock,
  AdminService,
  AdminUser,
  PublicTenantResponse
} from "@agenda-core/api";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useRef,
  useState,
  type KeyboardEvent
} from "react";
import { formatAdminRoleLabel, parseApiErrorMessage } from "./admin-format";
import {
  AlertCircleIcon,
  CalendarIcon,
  ClockIcon,
  ExternalLinkIcon,
  LayersIcon,
  LogOutIcon
} from "./admin-icons";
import { AgendaPanel } from "./AgendaPanel";
import { CatalogPanel } from "./CatalogPanel";
import { SchedulesPanel } from "./SchedulesPanel";

export interface AdminDashboardProps {
  readonly tenant: PublicTenantResponse;
  readonly user: AdminUser;
  readonly todayIso: string;
  readonly initialFrom: string;
  readonly initialTo: string;
  readonly initialBookings: readonly AdminBookingItem[];
  readonly initialResources: readonly AdminResource[];
  readonly initialServices: readonly AdminService[];
  readonly initialSchedules: readonly AdminSchedule[];
  readonly initialBlocks: readonly AdminScheduleBlock[];
}

type AdminTabId = "agenda" | "catalog" | "schedules";

const TAB_ORDER: readonly AdminTabId[] = ["agenda", "catalog", "schedules"];

export function AdminDashboard({
  tenant,
  user,
  todayIso,
  initialFrom,
  initialTo,
  initialBookings,
  initialResources,
  initialServices,
  initialSchedules,
  initialBlocks
}: AdminDashboardProps) {
  const router = useRouter();

  const [activeTab, setActiveTab] = useState<AdminTabId>("agenda");
  const [resources, setResources] = useState<AdminResource[]>(() => [
    ...initialResources
  ]);
  const [services, setServices] = useState<AdminService[]>(() => [
    ...initialServices
  ]);
  const [schedules, setSchedules] = useState<AdminSchedule[]>(() => [
    ...initialSchedules
  ]);
  const [blocks, setBlocks] = useState<AdminScheduleBlock[]>(() => [
    ...initialBlocks
  ]);

  const [isLoggingOut, setIsLoggingOut] = useState<boolean>(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  const [liveAnnouncement, setLiveAnnouncement] = useState<string>("");
  const parityRef = useRef<boolean>(false);

  const tabRefs = useRef<Record<AdminTabId, HTMLButtonElement | null>>({
    agenda: null,
    catalog: null,
    schedules: null
  });

  const announce = useCallback((message: string) => {
    parityRef.current = !parityRef.current;
    setLiveAnnouncement(parityRef.current ? `${message}\u00A0` : message);
  }, []);

  const selectAndFocusTab = (tabId: AdminTabId) => {
    setActiveTab(tabId);
    const element = tabRefs.current[tabId];
    if (element) {
      element.focus();
      element.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  };

  const handleTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    currentTab: AdminTabId
  ) => {
    const currentIndex = TAB_ORDER.indexOf(currentTab);
    if (currentIndex === -1) {
      return;
    }

    if (event.key === "ArrowRight") {
      event.preventDefault();
      const nextTab = TAB_ORDER[(currentIndex + 1) % TAB_ORDER.length];
      if (nextTab) {
        selectAndFocusTab(nextTab);
      }
      return;
    }

    if (event.key === "ArrowLeft") {
      event.preventDefault();
      const prevTab =
        TAB_ORDER[(currentIndex - 1 + TAB_ORDER.length) % TAB_ORDER.length];
      if (prevTab) {
        selectAndFocusTab(prevTab);
      }
      return;
    }

    if (event.key === "Home") {
      event.preventDefault();
      selectAndFocusTab(TAB_ORDER[0] ?? "agenda");
      return;
    }

    if (event.key === "End") {
      event.preventDefault();
      selectAndFocusTab(TAB_ORDER[TAB_ORDER.length - 1] ?? "schedules");
    }
  };

  const handleLogout = async () => {
    setIsLoggingOut(true);
    setLogoutError(null);

    try {
      const response = await fetch("/api/admin/auth/logout", {
        method: "POST"
      });

      if (!response.ok) {
        const rawJson: unknown = await response.json().catch(() => null);
        setLogoutError(
          parseApiErrorMessage(
            rawJson,
            "No pudimos cerrar la sesión. Inténtalo de nuevo."
          )
        );
        setIsLoggingOut(false);
        return;
      }

      router.push("/admin/login");
      router.refresh();
    } catch {
      setLogoutError(
        "No pudimos conectar con el servidor para cerrar la sesión."
      );
      setIsLoggingOut(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-primary">
      <div
        aria-live="polite"
        aria-atomic="true"
        className="visually-hidden"
      >
        {liveAnnouncement}
      </div>

      <header className="border-b border-subtle bg-surface">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 pt-5 sm:px-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h1 className="truncate text-[1.75rem] font-bold leading-[1.2] tracking-[-0.025em] text-primary sm:text-[2rem]">
                {tenant.name}
              </h1>
              <p className="mt-1 text-[0.9375rem] text-muted">
                Panel operativo · {user.displayName} (
                {formatAdminRoleLabel(user.role)}) · {tenant.timezone}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href={`/${tenant.slug}`}
                className="ui-press touch-target inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-strong bg-surface px-3.5 py-2 text-[0.9375rem] font-medium text-primary hover:bg-subtle"
              >
                <ExternalLinkIcon size={17} />
                <span>Ver página pública</span>
              </Link>

              <button
                type="button"
                disabled={isLoggingOut}
                onClick={() => void handleLogout()}
                className="ui-press touch-target inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-strong bg-surface px-3.5 py-2 text-[0.9375rem] font-medium text-primary hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-60"
              >
                <LogOutIcon size={17} />
                <span>
                  {isLoggingOut ? "Cerrando sesión..." : "Cerrar sesión"}
                </span>
              </button>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Secciones del panel operativo"
            className="flex overflow-x-auto"
          >
            <button
              ref={(node) => {
                tabRefs.current.agenda = node;
              }}
              id="admin-tab-agenda"
              type="button"
              role="tab"
              aria-selected={activeTab === "agenda"}
              tabIndex={activeTab === "agenda" ? 0 : -1}
              onClick={() => {
                setActiveTab("agenda");
                tabRefs.current.agenda?.scrollIntoView({
                  block: "nearest",
                  inline: "nearest"
                });
              }}
              onKeyDown={(event) => handleTabKeyDown(event, "agenda")}
              className={`touch-target relative inline-flex min-h-[48px] flex-none items-center gap-2 whitespace-nowrap px-4 py-3 text-base font-semibold transition-colors ${
                activeTab === "agenda"
                  ? "text-accent after:absolute after:inset-x-0 after:bottom-0 after:border-b-[3px] after:border-accent"
                  : "text-muted hover:text-primary"
              }`}
            >
              <CalendarIcon size={18} />
              <span>Agenda</span>
            </button>

            <button
              ref={(node) => {
                tabRefs.current.catalog = node;
              }}
              id="admin-tab-catalog"
              type="button"
              role="tab"
              aria-selected={activeTab === "catalog"}
              tabIndex={activeTab === "catalog" ? 0 : -1}
              onClick={() => {
                setActiveTab("catalog");
                tabRefs.current.catalog?.scrollIntoView({
                  block: "nearest",
                  inline: "nearest"
                });
              }}
              onKeyDown={(event) => handleTabKeyDown(event, "catalog")}
              className={`touch-target relative inline-flex min-h-[48px] flex-none items-center gap-2 whitespace-nowrap px-4 py-3 text-base font-semibold transition-colors ${
                activeTab === "catalog"
                  ? "text-accent after:absolute after:inset-x-0 after:bottom-0 after:border-b-[3px] after:border-accent"
                  : "text-muted hover:text-primary"
              }`}
            >
              <LayersIcon size={18} />
              <span>Servicios y recursos</span>
            </button>

            <button
              ref={(node) => {
                tabRefs.current.schedules = node;
              }}
              id="admin-tab-schedules"
              type="button"
              role="tab"
              aria-selected={activeTab === "schedules"}
              tabIndex={activeTab === "schedules" ? 0 : -1}
              onClick={() => {
                setActiveTab("schedules");
                tabRefs.current.schedules?.scrollIntoView({
                  block: "nearest",
                  inline: "nearest"
                });
              }}
              onKeyDown={(event) => handleTabKeyDown(event, "schedules")}
              className={`touch-target relative inline-flex min-h-[48px] flex-none items-center gap-2 whitespace-nowrap px-4 py-3 text-base font-semibold transition-colors ${
                activeTab === "schedules"
                  ? "text-accent after:absolute after:inset-x-0 after:bottom-0 after:border-b-[3px] after:border-accent"
                  : "text-muted hover:text-primary"
              }`}
            >
              <ClockIcon size={18} />
              <span>Horarios y bloqueos</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {logoutError ? (
          <div
            role="alert"
            className="ui-reveal mb-5 flex items-start gap-3 rounded-xl border border-state-conflict-border bg-state-conflict-bg px-4 py-3.5 text-[0.9375rem] text-state-conflict"
          >
            <AlertCircleIcon size={18} className="mt-0.5 shrink-0" />
            <span>{logoutError}</span>
          </div>
        ) : null}

        <div
          id="admin-panel-agenda"
          role="tabpanel"
          aria-labelledby="admin-tab-agenda"
          hidden={activeTab !== "agenda"}
        >
          <div>
            <AgendaPanel
              tenantSlug={tenant.slug}
              timezone={tenant.timezone}
              todayIso={todayIso}
              initialFrom={initialFrom}
              initialTo={initialTo}
              initialBookings={initialBookings}
              resources={resources}
              onAnnounce={announce}
            />
          </div>
        </div>

        <div
          id="admin-panel-catalog"
          role="tabpanel"
          aria-labelledby="admin-tab-catalog"
          hidden={activeTab !== "catalog"}
        >
          <div>
            <CatalogPanel
              tenantSlug={tenant.slug}
              resources={resources}
              services={services}
              onResourcesChange={setResources}
              onServicesChange={setServices}
              onAnnounce={announce}
            />
          </div>
        </div>

        <div
          id="admin-panel-schedules"
          role="tabpanel"
          aria-labelledby="admin-tab-schedules"
          hidden={activeTab !== "schedules"}
        >
          <div>
            <SchedulesPanel
              tenantSlug={tenant.slug}
              timezone={tenant.timezone}
              todayIso={todayIso}
              resources={resources}
              schedules={schedules}
              blocks={blocks}
              onSchedulesChange={setSchedules}
              onBlocksChange={setBlocks}
              onAnnounce={announce}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
