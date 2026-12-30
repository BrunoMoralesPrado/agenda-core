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
import {
  DEFAULT_COLOR_MODE,
  DEFAULT_THEME_ID,
  type ColorMode,
  type ThemeId
} from "@agenda-core/core";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode
} from "react";
import { BrandLogo } from "../brand/BrandLogo";
import { InstallAppButton } from "../pwa/InstallAppButton";
import { useTheme } from "../theme/ThemeProvider";
import { formatAdminRoleLabel, parseApiErrorMessage } from "./admin-format";
import {
  AlertCircleIcon,
  CalendarIcon,
  ClockIcon,
  ExternalLinkIcon,
  HelpCircleIcon,
  LayersIcon,
  LogOutIcon,
  PaletteIcon,
  ShieldDevicesIcon
} from "./admin-icons";
import { AdminHelpDialog, type AdminHelpTopicId } from "./AdminHelpDialog";
import { AgendaPanel } from "./AgendaPanel";
import { AppearancePanel } from "./AppearancePanel";
import { CatalogPanel } from "./CatalogPanel";
import { ConfirmActionDialog } from "./ConfirmActionDialog";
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

type AdminTabId = "agenda" | "catalog" | "schedules" | "appearance";

interface AdminTabMeta {
  readonly id: AdminTabId;
  readonly label: string;
  readonly mobileLabel: string;
  readonly icon: ReactNode;
}

const TAB_ITEMS: readonly AdminTabMeta[] = [
  {
    id: "agenda",
    label: "Mi Agenda",
    mobileLabel: "Mi Agenda",
    icon: <CalendarIcon size={18} />
  },
  {
    id: "catalog",
    label: "Servicios y espacios",
    mobileLabel: "Servicios",
    icon: <LayersIcon size={18} />
  },
  {
    id: "schedules",
    label: "Horarios y bloqueos",
    mobileLabel: "Horarios",
    icon: <ClockIcon size={18} />
  },
  {
    id: "appearance",
    label: "Apariencia y enlace",
    mobileLabel: "Apariencia",
    icon: <PaletteIcon size={18} />
  }
];

const TAB_ORDER: readonly AdminTabId[] = [
  "agenda",
  "catalog",
  "schedules",
  "appearance"
];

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
  const { applyTenantDefault } = useTheme();

  // Aplicar tema predeterminado del negocio al montar el estudio
  useEffect(() => {
    applyTenantDefault(tenant.themeId, tenant.colorMode);
  }, [applyTenantDefault, tenant.colorMode, tenant.themeId]);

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

  const [savedThemeId, setSavedThemeId] = useState<ThemeId>(
    tenant.themeId ?? DEFAULT_THEME_ID
  );
  const [savedColorMode, setSavedColorMode] = useState<ColorMode>(
    tenant.colorMode ?? DEFAULT_COLOR_MODE
  );

  // Ayuda paso a paso
  const [isHelpOpen, setIsHelpOpen] = useState<boolean>(false);
  const [helpTopic, setHelpTopic] = useState<AdminHelpTopicId>("manual-booking");

  // Cierre de sesión actual y cierre global de todas las sesiones
  const [isLoggingOut, setIsLoggingOut] = useState<boolean>(false);
  const [isLogoutAllConfirmOpen, setIsLogoutAllConfirmOpen] =
    useState<boolean>(false);
  const [isLoggingOutAll, setIsLoggingOutAll] = useState<boolean>(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  const [liveAnnouncement, setLiveAnnouncement] = useState<string>("");
  const parityRef = useRef<boolean>(false);

  const tabRefs = useRef<Record<AdminTabId, HTMLButtonElement | null>>({
    agenda: null,
    catalog: null,
    schedules: null,
    appearance: null
  });

  const announce = useCallback((message: string) => {
    parityRef.current = !parityRef.current;
    setLiveAnnouncement(parityRef.current ? `${message}\u00A0` : message);
  }, []);

  const openHelp = useCallback((topic: AdminHelpTopicId = "manual-booking") => {
    setHelpTopic(topic);
    setIsHelpOpen(true);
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

    if (event.key === "ArrowDown" || event.key === "ArrowRight") {
      event.preventDefault();
      const nextTab = TAB_ORDER[(currentIndex + 1) % TAB_ORDER.length];
      if (nextTab) {
        selectAndFocusTab(nextTab);
      }
      return;
    }

    if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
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
      selectAndFocusTab(TAB_ORDER[TAB_ORDER.length - 1] ?? "appearance");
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

  const handleLogoutAllSessions = async () => {
    setIsLoggingOutAll(true);
    setLogoutError(null);

    try {
      const response = await fetch("/api/admin/auth/logout-all", {
        method: "POST"
      });

      if (!response.ok) {
        const rawJson: unknown = await response.json().catch(() => null);
        setLogoutError(
          parseApiErrorMessage(
            rawJson,
            "No pudimos cerrar las sesiones activas en este momento."
          )
        );
        setIsLoggingOutAll(false);
        setIsLogoutAllConfirmOpen(false);
        return;
      }

      setIsLogoutAllConfirmOpen(false);
      router.push("/admin/login");
      router.refresh();
    } catch {
      setLogoutError(
        "No pudimos conectar con el servidor para cerrar todas las sesiones."
      );
      setIsLoggingOutAll(false);
      setIsLogoutAllConfirmOpen(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-primary lg:flex-row">
      <div
        aria-live="polite"
        aria-atomic="true"
        className="visually-hidden"
      >
        {liveAnnouncement}
      </div>

      {/* Bloque 1 — Lomo izquierdo de control (bg-spine text-spine-ink, barra compacta superior en móvil) */}
      <aside
        aria-label="Lomo de control del negocio"
        className="flex flex-col border-b border-subtle bg-spine text-spine-ink lg:sticky lg:top-0 lg:h-dvh lg:w-[17rem] lg:shrink-0 lg:justify-between lg:overflow-y-auto lg:border-b-0 lg:border-r xl:w-[18rem]"
      >
        <div className="flex flex-col gap-4 px-4 py-4 sm:px-5 lg:py-6">
          {/* Fila superior: BrandLogo con medalla de alto contraste sobre --bg-spine + acciones rápidas en móvil */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <Link
              href="/"
              aria-label="Agenda Core — Ir a la portada"
              className="ui-press inline-flex items-center rounded-xl border border-subtle bg-surface px-3 py-1.5 text-primary"
            >
              <BrandLogo size="sm" />
            </Link>

            <button
              type="button"
              onClick={() => openHelp("manual-booking")}
              className="ui-press touch-target inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-subtle bg-surface px-3 py-1.5 text-[0.8125rem] font-semibold text-primary lg:hidden"
            >
              <HelpCircleIcon size={16} className="text-accent" />
              <span>? Ayuda</span>
            </button>
          </div>

          {/* Identidad del negocio (único h1 de la página) y rol del usuario */}
          <div className="border-t border-white/15 pt-3.5">
            <h1 className="text-[1.375rem] font-bold leading-[1.2] tracking-[-0.02em] text-spine-ink sm:text-[1.5rem]">
              {tenant.name}
            </h1>
            <p className="mt-1 text-[0.875rem] leading-snug text-spine-muted">
              {user.displayName} ·{" "}
              <strong className="font-semibold text-spine-ink">
                {formatAdminRoleLabel(user.role)}
              </strong>
            </p>
            <p className="mt-0.5 text-[0.75rem] text-spine-muted">
              Zona horaria: {tenant.timezone}
            </p>
          </div>

          {/* Pestañas tipo separadores de cuaderno (escritorio lg+) */}
          <div
            role="tablist"
            aria-orientation="vertical"
            aria-label="Secciones del cuaderno operativo"
            className="hidden flex-col gap-1.5 pt-2 lg:flex"
          >
            {TAB_ITEMS.map((tab) => {
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(node) => {
                    tabRefs.current[tab.id] = node;
                  }}
                  id={`admin-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  aria-controls={`admin-panel-${tab.id}`}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() => setActiveTab(tab.id)}
                  onKeyDown={(event) => handleTabKeyDown(event, tab.id)}
                  className={`ui-press touch-target relative flex min-h-[48px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-[0.9375rem] font-semibold ${
                    isSelected
                      ? "bg-surface text-primary"
                      : "text-spine-ink hover:bg-white/10"
                  }`}
                >
                  {isSelected ? (
                    <span
                      aria-hidden="true"
                      className="h-5 w-1 shrink-0 rounded-full bg-marker"
                    />
                  ) : null}
                  <span className={isSelected ? "text-accent" : "text-spine-muted"}>
                    {tab.icon}
                  </span>
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Barra compacta de acciones rápidas en móvil (< lg) */}
          <div className="flex flex-wrap items-center gap-2 border-t border-white/15 pt-3 lg:hidden">
            <Link
              href={`/${tenant.slug}`}
              className="ui-press inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-subtle bg-surface px-3 py-1.5 text-[0.8125rem] font-semibold text-primary"
            >
              <ExternalLinkIcon size={15} className="text-accent" />
              <span>Ver página pública</span>
            </Link>

            <InstallAppButton
              showAlways
              label="Instalar app"
              className="min-h-[42px] text-[0.8125rem]"
            />

            <button
              type="button"
              disabled={isLoggingOut || isLoggingOutAll}
              onClick={() => setIsLogoutAllConfirmOpen(true)}
              className="ui-press inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/25 px-3 py-1.5 text-[0.8125rem] font-medium text-spine-ink hover:bg-white/10 disabled:opacity-60"
            >
              <ShieldDevicesIcon size={15} />
              <span>Cerrar todas las sesiones</span>
            </button>

            <button
              type="button"
              disabled={isLoggingOut || isLoggingOutAll}
              onClick={() => void handleLogout()}
              className="ui-press inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/25 px-3 py-1.5 text-[0.8125rem] font-medium text-spine-ink hover:bg-white/10 disabled:opacity-60"
            >
              <LogOutIcon size={15} />
              <span>{isLoggingOut ? "Salir..." : "Cerrar sesión"}</span>
            </button>
          </div>
        </div>

        {/* Pie persistente del lomo en escritorio (lg+) */}
        <div className="hidden flex-col gap-2 border-t border-white/15 px-4 py-5 lg:flex">
          <button
            type="button"
            onClick={() => openHelp("manual-booking")}
            className="ui-press touch-target flex min-h-[46px] w-full items-center gap-2.5 rounded-xl border border-subtle bg-surface px-3.5 py-2 text-left text-[0.875rem] font-semibold text-primary hover:bg-subtle"
          >
            <HelpCircleIcon size={17} className="shrink-0 text-accent" />
            <span>? Ayuda paso a paso</span>
          </button>

          <InstallAppButton
            showAlways
            label="Instalar app"
            className="w-full justify-start px-3.5"
          />

          <Link
            href={`/${tenant.slug}`}
            className="ui-press touch-target flex min-h-[46px] w-full items-center gap-2.5 rounded-xl border border-white/25 px-3.5 py-2 text-[0.875rem] font-medium text-spine-ink hover:bg-white/10"
          >
            <ExternalLinkIcon size={16} className="shrink-0 text-spine-muted" />
            <span>Ver página pública</span>
          </Link>

          <div className="mt-1 flex flex-col gap-1.5 border-t border-white/15 pt-3">
            <button
              type="button"
              disabled={isLoggingOut || isLoggingOutAll}
              onClick={() => setIsLogoutAllConfirmOpen(true)}
              className="ui-press touch-target flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[0.8125rem] font-medium text-spine-muted hover:bg-white/10 hover:text-spine-ink disabled:cursor-not-allowed disabled:opacity-60"
            >
              <ShieldDevicesIcon size={16} className="shrink-0" />
              <span>Cerrar todas las sesiones</span>
            </button>

            <button
              type="button"
              disabled={isLoggingOut || isLoggingOutAll}
              onClick={() => void handleLogout()}
              className="ui-press touch-target flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[0.875rem] font-semibold text-spine-ink hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <LogOutIcon size={16} className="shrink-0 text-spine-muted" />
              <span>
                {isLoggingOut ? "Cerrando sesión..." : "Cerrar sesión"}
              </span>
            </button>
          </div>
        </div>
      </aside>

      {/* Lienzo derecho del Estudio (Bloque 2 + Bloque 3 en Mi Agenda, o pestaña activa) */}
      <main className="min-w-0 flex-1 px-4 pb-24 pt-5 sm:px-6 lg:px-7 lg:py-6 xl:px-8">
        <div className="mx-auto w-full max-w-[84rem]">
          {logoutError ? (
            <div
              role="alert"
              className="ui-reveal mb-5 flex items-start gap-3 rounded-xl border border-state-conflict-border bg-state-conflict-bg px-4 py-3.5 text-[0.9375rem] text-state-conflict"
            >
              <AlertCircleIcon size={18} className="mt-0.5 shrink-0" />
              <span>{logoutError}</span>
            </div>
          ) : null}

          <section
            id="admin-panel-agenda"
            role="tabpanel"
            aria-label="Mi Agenda"
            hidden={activeTab !== "agenda"}
          >
            <AgendaPanel
              tenantSlug={tenant.slug}
              tenantName={tenant.name}
              timezone={tenant.timezone}
              todayIso={todayIso}
              initialFrom={initialFrom}
              initialTo={initialTo}
              initialBookings={initialBookings}
              resources={resources}
              services={services}
              blocks={blocks}
              onOpenHelp={openHelp}
              onAnnounce={announce}
            />
          </section>

          <section
            id="admin-panel-catalog"
            role="tabpanel"
            aria-label="Servicios y espacios"
            hidden={activeTab !== "catalog"}
          >
            <CatalogPanel
              tenantSlug={tenant.slug}
              resources={resources}
              services={services}
              onResourcesChange={setResources}
              onServicesChange={setServices}
              onAnnounce={announce}
            />
          </section>

          <section
            id="admin-panel-schedules"
            role="tabpanel"
            aria-label="Horarios y bloqueos"
            hidden={activeTab !== "schedules"}
          >
            <SchedulesPanel
              tenantSlug={tenant.slug}
              timezone={tenant.timezone}
              todayIso={todayIso}
              resources={resources}
              schedules={schedules}
              blocks={blocks}
              onSchedulesChange={setSchedules}
              onBlocksChange={setBlocks}
              onOpenHelp={openHelp}
              onAnnounce={announce}
            />
          </section>

          <section
            id="admin-panel-appearance"
            role="tabpanel"
            aria-label="Apariencia y enlace"
            hidden={activeTab !== "appearance"}
          >
            <AppearancePanel
              tenant={tenant}
              savedThemeId={savedThemeId}
              savedColorMode={savedColorMode}
              onAppearanceSaved={(nextTheme, nextMode) => {
                setSavedThemeId(nextTheme);
                setSavedColorMode(nextMode);
              }}
              onOpenHelp={openHelp}
              onAnnounce={announce}
            />
          </section>
        </div>
      </main>

      {/* Barra inferior compacta de pestañas en móvil (< lg) */}
      <nav
        aria-label="Secciones principales del panel"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-subtle bg-spine px-2 py-1.5 text-spine-ink lg:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-4 gap-1">
          {TAB_ITEMS.map((tab) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={isSelected ? "page" : undefined}
                onClick={() => setActiveTab(tab.id)}
                className={`ui-press flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1 text-[0.75rem] font-semibold ${
                  isSelected
                    ? "bg-surface text-primary"
                    : "text-spine-muted hover:text-spine-ink"
                }`}
              >
                <span className={isSelected ? "text-accent" : ""}>
                  {tab.icon}
                </span>
                <span className="truncate">{tab.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Guía de ayuda paso a paso */}
      <AdminHelpDialog
        open={isHelpOpen}
        initialTopic={helpTopic}
        onClose={() => setIsHelpOpen(false)}
      />

      {/* Confirmación nativa antes de cerrar todas las sesiones */}
      <ConfirmActionDialog
        open={isLogoutAllConfirmOpen}
        title="¿Cerrar sesión en todos tus dispositivos?"
        description="Se cerrará tu sesión actual y cualquier otra sesión abierta en teléfonos, tabletas o computadoras de este usuario. Tendrás que volver a escribir tu contraseña para entrar."
        confirmLabel="Sí, cerrar todas las sesiones"
        cancelLabel="Cancelar"
        tone="danger"
        isPending={isLoggingOutAll}
        onConfirm={() => void handleLogoutAllSessions()}
        onCancel={() => {
          if (!isLoggingOutAll) {
            setIsLogoutAllConfirmOpen(false);
          }
        }}
      />
    </div>
  );
}
