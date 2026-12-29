// @vitest-environment jsdom

import type {
  AdminBookingItem,
  AdminResource,
  AdminSchedule,
  AdminScheduleBlock,
  AdminService,
  AdminUser,
  PublicTenantResponse
} from "@agenda-core/api";
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminDashboard } from "../src/components/admin/AdminDashboard";
import { AdminLoginForm } from "../src/components/admin/AdminLoginForm";

const mockPush = vi.fn();
const mockRefresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    refresh: mockRefresh
  })
}));

class MockEventSource {
  static instances: MockEventSource[] = [];

  readonly url: string;
  closed = false;
  private listeners = new Map<string, Set<EventListener>>();

  constructor(url: string | URL) {
    this.url = String(url);
    MockEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: EventListener): void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(listener);
  }

  removeEventListener(type: string, listener: EventListener): void {
    this.listeners.get(type)?.delete(listener);
  }

  close(): void {
    this.closed = true;
  }
}

const TENANT_ID = "11111111-1111-4111-8111-111111111111";
const USER_ID = "22222222-2222-4222-8222-222222222222";
const RESOURCE_ID = "33333333-3333-4333-8333-333333333333";
const SERVICE_ID = "44444444-4444-4444-8444-444444444444";
const BOOKING_ID = "55555555-5555-4555-8555-555555555555";
const SCHEDULE_ID = "66666666-6666-4666-8666-666666666666";
const NEW_SERVICE_ID = "77777777-7777-4777-8777-777777777777";
const NEW_BLOCK_ID = "88888888-8888-4888-8888-888888888888";

const MOCK_TENANT: PublicTenantResponse = {
  id: TENANT_ID,
  slug: "estudio-pulso-demo",
  name: "Estudio Pulso Demo",
  niche: "fitness",
  timezone: "America/Mexico_City"
};

const MOCK_USER: AdminUser = {
  id: USER_ID,
  email: "admin@demo.example",
  displayName: "Ana Demo",
  role: "owner"
};

const MOCK_RESOURCES: AdminResource[] = [
  {
    id: RESOURCE_ID,
    name: "Coach Valeria Demo",
    kind: "specialist",
    isActive: true,
    createdAt: "2026-07-01T10:00:00.000Z"
  }
];

const MOCK_SERVICES: AdminService[] = [
  {
    id: SERVICE_ID,
    name: "Entrenamiento 1 a 1",
    durationMinutes: 60,
    priceCents: 45000,
    mode: "one_to_one",
    capacity: 1,
    createdAt: "2026-07-01T10:00:00.000Z"
  }
];

const MOCK_BOOKINGS: AdminBookingItem[] = [
  {
    id: BOOKING_ID,
    tenantId: TENANT_ID,
    resourceId: RESOURCE_ID,
    serviceId: SERVICE_ID,
    mode: "one_to_one",
    status: "pending",
    startAt: "2026-07-15T16:00:00.000Z",
    endAt: "2026-07-15T17:00:00.000Z",
    customerName: "Carlos Demo",
    customerPhone: "+525500001234",
    generalNote: "Primera sesión",
    createdAt: "2026-07-14T10:00:00.000Z",
    resourceName: "Coach Valeria Demo",
    serviceName: "Entrenamiento 1 a 1",
    serviceDurationMinutes: 60,
    localDate: "2026-07-15",
    localStart: "10:00",
    localEnd: "11:00",
    expiresAt: "2026-07-15T15:00:00.000Z"
  }
];

const MOCK_SCHEDULES: AdminSchedule[] = [
  {
    id: SCHEDULE_ID,
    resourceId: null,
    dayOfWeek: 3,
    startTime: "09:00",
    endTime: "18:00",
    isActive: true
  }
];

const MOCK_BLOCKS: AdminScheduleBlock[] = [];

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

describe("Admin UI components", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    mockPush.mockReset();
    mockRefresh.mockReset();
    fetchMock.mockReset();
    MockEventSource.instances = [];

    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("EventSource", MockEventSource);

    if (!HTMLDialogElement.prototype.showModal) {
      HTMLDialogElement.prototype.showModal = function showModal(
        this: HTMLDialogElement
      ) {
        this.setAttribute("open", "");
      };
    }

    if (!HTMLDialogElement.prototype.close) {
      HTMLDialogElement.prototype.close = function close(
        this: HTMLDialogElement
      ) {
        this.removeAttribute("open");
        this.dispatchEvent(new Event("close"));
      };
    }

    if (!Element.prototype.scrollIntoView) {
      Element.prototype.scrollIntoView = vi.fn();
    }
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  describe("AdminLoginForm", () => {
    it("muestra validación progresiva, alerta role=alert ante 401 y navega a /<slug>/admin tras login exitoso", async () => {
      const user = userEvent.setup();

      render(
        <AdminLoginForm
          tenants={[MOCK_TENANT]}
          initialTenantSlug={MOCK_TENANT.slug}
        />
      );

      // 1. Progressive validation on submit with empty fields
      await user.click(screen.getByRole("button", { name: /iniciar sesión/i }));
      expect(
        screen.getByText("Escribe tu correo electrónico.")
      ).toBeInTheDocument();
      expect(screen.getByText("Escribe tu contraseña.")).toBeInTheDocument();
      expect(fetchMock).not.toHaveBeenCalled();

      // 2. Fill credentials and simulate 401 response
      const emailInput = screen.getByLabelText("Correo electrónico");
      const passwordInput = screen.getByLabelText("Contraseña");

      await user.type(emailInput, "admin@demo.example");
      await user.type(passwordInput, "WrongPass123!");

      fetchMock.mockResolvedValueOnce(
        jsonResponse(
          {
            error: {
              code: "UNAUTHORIZED",
              message: "Correo, negocio o contraseña incorrectos."
            }
          },
          401
        )
      );

      await user.click(screen.getByRole("button", { name: /iniciar sesión/i }));

      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent(
        "Correo, negocio o contraseña incorrectos."
      );

      // 3. Successful login navigates to /<slug>/admin
      fetchMock.mockResolvedValueOnce(
        jsonResponse(
          {
            user: MOCK_USER,
            tenant: MOCK_TENANT
          },
          200
        )
      );

      await user.clear(passwordInput);
      await user.type(passwordInput, "CorrectPass123!");
      await user.click(screen.getByRole("button", { name: /iniciar sesión/i }));

      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith(`/${MOCK_TENANT.slug}/admin`);
      });

      expect(fetchMock).toHaveBeenLastCalledWith(
        "/api/admin/auth/login",
        expect.objectContaining({
          method: "POST"
        })
      );
      expect(mockRefresh).toHaveBeenCalled();
    });
  });

  describe("AdminDashboard", () => {
    it("permite cambiar pestañas, cambiar Día/Semana, confirmar y cancelar reserva con dialog nativo, crear servicio y crear bloqueo", async () => {
      const user = userEvent.setup();

      fetchMock.mockImplementation(async (input, init) => {
        const url = typeof input === "string" ? input : input.toString();
        const method = (init?.method ?? "GET").toUpperCase();

        if (
          method === "GET" &&
          url.includes(`/api/admin/tenants/${MOCK_TENANT.slug}/bookings`)
        ) {
          return jsonResponse({
            tenantSlug: MOCK_TENANT.slug,
            timezone: MOCK_TENANT.timezone,
            from: "2026-07-13",
            to: "2026-07-19",
            bookings: MOCK_BOOKINGS
          });
        }

        if (
          method === "POST" &&
          url.endsWith(`/bookings/${BOOKING_ID}/confirm`)
        ) {
          return jsonResponse({
            id: BOOKING_ID,
            tenantId: TENANT_ID,
            resourceId: RESOURCE_ID,
            serviceId: SERVICE_ID,
            mode: "one_to_one",
            status: "confirmed",
            startAt: "2026-07-15T16:00:00.000Z",
            endAt: "2026-07-15T17:00:00.000Z",
            customerName: "Carlos Demo",
            customerPhone: "+525500001234",
            generalNote: "Primera sesión",
            createdAt: "2026-07-14T10:00:00.000Z"
          });
        }

        if (
          method === "POST" &&
          url.endsWith(`/bookings/${BOOKING_ID}/cancel`)
        ) {
          return jsonResponse({
            id: BOOKING_ID,
            tenantId: TENANT_ID,
            resourceId: RESOURCE_ID,
            serviceId: SERVICE_ID,
            mode: "one_to_one",
            status: "cancelled",
            startAt: "2026-07-15T16:00:00.000Z",
            endAt: "2026-07-15T17:00:00.000Z",
            customerName: "Carlos Demo",
            customerPhone: "+525500001234",
            generalNote: "Primera sesión",
            createdAt: "2026-07-14T10:00:00.000Z"
          });
        }

        if (
          method === "POST" &&
          url.endsWith(`/api/admin/tenants/${MOCK_TENANT.slug}/services`)
        ) {
          return jsonResponse(
            {
              id: NEW_SERVICE_ID,
              name: "Masaje Deportivo Demo",
              durationMinutes: 50,
              priceCents: 55000,
              mode: "one_to_one",
              capacity: 1,
              createdAt: "2026-07-15T12:00:00.000Z"
            },
            201
          );
        }

        if (
          method === "POST" &&
          url.endsWith(`/api/admin/tenants/${MOCK_TENANT.slug}/schedule-blocks`)
        ) {
          return jsonResponse(
            {
              id: NEW_BLOCK_ID,
              resourceId: null,
              startAt: "2026-07-16T16:00:00.000Z",
              endAt: "2026-07-16T18:00:00.000Z",
              reason: "Mantenimiento de estudio"
            },
            201
          );
        }

        return jsonResponse({ error: { code: "NOT_FOUND", message: "Not found" } }, 404);
      });

      render(
        <AdminDashboard
          tenant={MOCK_TENANT}
          user={MOCK_USER}
          todayIso="2026-07-15"
          initialFrom="2026-07-15"
          initialTo="2026-07-15"
          initialBookings={MOCK_BOOKINGS}
          initialResources={MOCK_RESOURCES}
          initialServices={MOCK_SERVICES}
          initialSchedules={MOCK_SCHEDULES}
          initialBlocks={MOCK_BLOCKS}
        />
      );

      // 1. Agenda tab: switch Día -> Semana
      const weekBtn = screen.getByRole("button", { name: "Semana" });
      await user.click(weekBtn);

      await waitFor(() => {
        expect(
          fetchMock.mock.calls.some(([url]) =>
            String(url).includes("/bookings?from=")
          )
        ).toBe(true);
      });

      // 2. Confirm booking
      const confirmButtons = screen.getAllByRole("button", {
        name: /confirmar/i
      });
      expect(confirmButtons.length).toBeGreaterThan(0);
      await user.click(confirmButtons[0]!);

      await waitFor(() => {
        expect(
          fetchMock.mock.calls.some(
            ([url, init]) =>
              String(url).endsWith(`/bookings/${BOOKING_ID}/confirm`) &&
              (init?.method ?? "GET").toUpperCase() === "POST"
          )
        ).toBe(true);
      });

      // 3. Cancel booking via native <dialog>
      const cancelButtons = screen.getAllByRole("button", {
        name: /cancelar/i
      });
      expect(cancelButtons.length).toBeGreaterThan(0);
      await user.click(cancelButtons[0]!);

      const dialog = document.querySelector("dialog[open]");
      expect(dialog).not.toBeNull();
      const confirmCancelBtn = within(dialog as HTMLElement).getByRole(
        "button",
        { name: /sí, cancelar cita/i }
      );
      await user.click(confirmCancelBtn);

      await waitFor(() => {
        expect(
          fetchMock.mock.calls.some(
            ([url, init]) =>
              String(url).endsWith(`/bookings/${BOOKING_ID}/cancel`) &&
              (init?.method ?? "GET").toUpperCase() === "POST"
          )
        ).toBe(true);
      });

      // 4. Switch to "Servicios y recursos" tab and create a service
      await user.click(
        screen.getByRole("tab", { name: /servicios y recursos/i })
      );

      const catalogPanel = document.getElementById("admin-panel-catalog")!;
      expect(catalogPanel).not.toHaveAttribute("hidden");

      const serviceNameInput = catalogPanel.querySelector(
        "#service-name-input"
      ) as HTMLInputElement;
      const serviceDurationInput = catalogPanel.querySelector(
        "#service-duration-input"
      ) as HTMLInputElement;
      const servicePriceInput = catalogPanel.querySelector(
        "#service-price-input"
      ) as HTMLInputElement;

      await user.clear(serviceNameInput);
      await user.type(serviceNameInput, "Masaje Deportivo Demo");
      await user.clear(serviceDurationInput);
      await user.type(serviceDurationInput, "50");
      await user.clear(servicePriceInput);
      await user.type(servicePriceInput, "550");

      await user.click(
        within(catalogPanel).getByRole("button", { name: /crear servicio/i })
      );

      await waitFor(() => {
        expect(
          fetchMock.mock.calls.some(
            ([url, init]) =>
              String(url).endsWith(
                `/api/admin/tenants/${MOCK_TENANT.slug}/services`
              ) && (init?.method ?? "GET").toUpperCase() === "POST"
          )
        ).toBe(true);
      });

      // 5. Switch to "Horarios y bloqueos" tab and create a schedule block
      await user.click(
        screen.getByRole("tab", { name: /horarios y bloqueos/i })
      );

      const schedulesPanel = document.getElementById("admin-panel-schedules")!;
      expect(schedulesPanel).not.toHaveAttribute("hidden");

      const blockReasonInput = schedulesPanel.querySelector(
        "#block-reason-input"
      ) as HTMLInputElement;
      await user.type(blockReasonInput, "Mantenimiento de estudio");

      const submitBlockBtn = within(schedulesPanel).getByRole("button", {
        name: /registrar bloqueo/i
      });
      await user.click(submitBlockBtn);

      await waitFor(() => {
        expect(
          fetchMock.mock.calls.some(
            ([url, init]) =>
              String(url).endsWith(
                `/api/admin/tenants/${MOCK_TENANT.slug}/schedule-blocks`
              ) && (init?.method ?? "GET").toUpperCase() === "POST"
          )
        ).toBe(true);
      });
    });
  });
});
