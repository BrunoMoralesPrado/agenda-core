// @vitest-environment jsdom

import type {
  AvailabilityEvent,
  AvailableSlot,
  BookingResponse,
  TenantCatalogResponse
} from "@agenda-core/api";
import "@testing-library/jest-dom/vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BookingExperience } from "../src/components/booking/BookingExperience";
import {
  ThemeProvider,
  useTheme
} from "../src/components/theme/ThemeProvider";

const TENANT_ID = "11111111-1111-4111-8111-111111111111";
const SERVICE_1_ID = "22222222-2222-4222-8222-222222222222";
const SERVICE_GROUP_ID = "33333333-3333-4333-8333-333333333333";
const RESOURCE_1_ID = "44444444-4444-4444-8444-444444444444";
const BOOKING_ID = "55555555-5555-4555-8555-555555555555";

const INITIAL_DATE = "2026-12-28";

const MOCK_CATALOG: TenantCatalogResponse = {
  tenant: {
    id: TENANT_ID,
    slug: "estudio-pulso-fitness",
    name: "Estudio Pulso Fitness",
    niche: "fitness",
    timezone: "America/Mexico_City"
  },
  services: [
    {
      id: SERVICE_1_ID,
      name: "Sesión Personalizada 1:1",
      durationMinutes: 60,
      priceCents: 45000,
      mode: "one_to_one",
      capacity: 1
    },
    {
      id: SERVICE_GROUP_ID,
      name: "Clase Grupal Funcional",
      durationMinutes: 50,
      priceCents: 22000,
      mode: "group",
      capacity: 12
    }
  ],
  resources: [
    {
      id: RESOURCE_1_ID,
      name: "Coach Valeria Demo",
      kind: "specialist"
    }
  ]
};

const SLOT_10: AvailableSlot = {
  startAt: "2026-12-28T16:00:00.000Z",
  endAt: "2026-12-28T17:00:00.000Z",
  localStart: "10:00",
  localEnd: "11:00"
};

const SLOT_11: AvailableSlot = {
  startAt: "2026-12-28T17:00:00.000Z",
  endAt: "2026-12-28T18:00:00.000Z",
  localStart: "11:00",
  localEnd: "12:00"
};

const SLOT_12: AvailableSlot = {
  startAt: "2026-12-28T18:00:00.000Z",
  endAt: "2026-12-28T19:00:00.000Z",
  localStart: "12:00",
  localEnd: "13:00"
};

const INITIAL_SLOTS: AvailableSlot[] = [SLOT_10, SLOT_11, SLOT_12];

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
    const bucket = this.listeners.get(type) ?? new Set<EventListener>();
    bucket.add(listener);
    this.listeners.set(type, bucket);
  }

  removeEventListener(type: string, listener: EventListener): void {
    this.listeners.get(type)?.delete(listener);
  }

  close(): void {
    this.closed = true;
  }

  emitOpen(): void {
    const event = new Event("open");
    this.listeners.get("open")?.forEach((fn) => fn(event));
  }

  emitAvailability(payload: AvailabilityEvent): void {
    const event = new MessageEvent("availability", {
      data: JSON.stringify(payload)
    });
    this.listeners.get("availability")?.forEach((fn) => fn(event));
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

function renderExperience() {
  return render(
    <BookingExperience
      catalog={MOCK_CATALOG}
      initialDate={INITIAL_DATE}
      initialServiceId={SERVICE_1_ID}
      initialResourceId={RESOURCE_1_ID}
      initialSlots={INITIAL_SLOTS}
    />
  );
}

beforeEach(() => {
  MockEventSource.instances = [];
  vi.stubGlobal("EventSource", MockEventSource);
  vi.stubGlobal("fetch", vi.fn());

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
});

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-color-mode");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("BookingExperience UI", () => {
  it("renders business header, enabled individual & group service radios with mode badges, initial slots, and no premature errors", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.mocked(fetch);

    const groupSlot: AvailableSlot = {
      startAt: "2026-12-28T16:00:00.000Z",
      endAt: "2026-12-28T16:50:00.000Z",
      localStart: "10:00",
      localEnd: "10:50",
      remainingSpots: 4,
      capacity: 12
    };

    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        tenantSlug: MOCK_CATALOG.tenant.slug,
        date: INITIAL_DATE,
        timezone: MOCK_CATALOG.tenant.timezone,
        serviceId: SERVICE_GROUP_ID,
        resourceId: RESOURCE_1_ID,
        durationMinutes: 50,
        slots: [groupSlot]
      })
    );

    renderExperience();

    expect(screen.getAllByText("Estudio Pulso Fitness").length).toBeGreaterThan(
      0
    );

    const individualRadio = screen.getByRole("radio", {
      name: /Sesión Personalizada 1:1/i
    });
    const groupRadio = screen.getByRole("radio", {
      name: /Clase Grupal Funcional/i
    });

    expect(individualRadio).toBeChecked();
    expect(individualRadio).toBeEnabled();
    expect(groupRadio).toBeEnabled();
    expect(screen.queryByText("Próximamente")).not.toBeInTheDocument();

    // Verify mode badges on service options
    const main = screen.getByRole("main");
    expect(
      within(main).getByText(/Clase grupal · hasta 12 lugares/i)
    ).toBeInTheDocument();

    expect(screen.getByRole("button", { name: "10:00" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "11:00" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "12:00" })).toBeInTheDocument();

    const nameInput = screen.getByLabelText("Tu nombre");
    const countrySelect = screen.getByLabelText("Código de país");
    const phoneInput = screen.getByLabelText("Teléfono");
    const noteInput = screen.getByLabelText("Motivo general o nota (opcional)");

    expect(countrySelect).toHaveValue("MX");
    expect(nameInput).toHaveAttribute("aria-invalid", "false");
    expect(phoneInput).toHaveAttribute("aria-invalid", "false");
    expect(noteInput).toHaveAttribute("aria-invalid", "false");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    // Select group service and verify live remainingSpots / capacity
    await user.click(groupRadio);
    expect(groupRadio).toBeChecked();

    await waitFor(() => {
      expect(within(main).getByText(/4\/12|4 de 12|4 lugares/i)).toBeInTheDocument();
    });
  });

  it("selects a slot, validates empty submit with focus and aria attributes, and clears error immediately on valid input", async () => {
    const user = userEvent.setup();
    renderExperience();

    const slot10Btn = screen.getByRole("button", { name: "10:00" });
    await user.click(slot10Btn);
    expect(slot10Btn).toHaveAttribute("aria-pressed", "true");

    await user.click(screen.getByRole("button", { name: "Confirmar reserva" }));

    const nameInput = screen.getByLabelText("Tu nombre");
    expect(nameInput).toHaveFocus();
    expect(nameInput).toHaveAttribute("aria-invalid", "true");
    expect(nameInput).toHaveAttribute("aria-describedby", "customer-name-error");
    expect(document.getElementById("customer-name-error")).toBeInTheDocument();

    await user.type(nameInput, "Sofía Demo");
    expect(nameInput).toHaveAttribute("aria-invalid", "false");
    expect(
      document.getElementById("customer-name-error")
    ).not.toBeInTheDocument();
  });

  it("handles live SSE slot_occupied by removing the taken slot, showing role=alert, and preserving all typed fields", async () => {
    const user = userEvent.setup();
    renderExperience();

    const nameInput = screen.getByLabelText("Tu nombre");
    const phoneInput = screen.getByLabelText("Teléfono");
    const noteInput = screen.getByLabelText("Motivo general o nota (opcional)");

    await user.type(nameInput, "Andrea Demo");
    await user.type(phoneInput, "5500000201");
    await user.type(noteInput, "Primera sesión de fuerza");
    await user.click(screen.getByRole("button", { name: "10:00" }));

    const sse = MockEventSource.instances[0];
    expect(sse).toBeDefined();

    act(() => {
      sse?.emitOpen();
      sse?.emitAvailability({
        type: "slot_occupied",
        tenantSlug: MOCK_CATALOG.tenant.slug,
        resourceId: RESOURCE_1_ID,
        startAt: SLOT_10.startAt,
        endAt: SLOT_10.endAt,
        emittedAt: "2026-12-28T15:10:00.000Z"
      });
    });

    expect(
      screen.queryByRole("button", { name: "10:00" })
    ).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      /El horario de las 10:00 se ocupó hace un momento/i
    );

    expect(nameInput).toHaveValue("Andrea Demo");
    expect(phoneInput).toHaveValue("5500000201");
    expect(noteInput).toHaveValue("Primera sesión de fuerza");
  });

  it("does not show a false slot-taken alert when own SSE slot_occupied arrives during POST in flight or after 201", async () => {
    const user = userEvent.setup();
    let resolvePost: ((res: Response) => void) | null = null;

    const fetchMock = vi.mocked(fetch);
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          resolvePost = resolve;
        })
    );

    renderExperience();

    await user.click(screen.getByRole("button", { name: "10:00" }));
    await user.type(screen.getByLabelText("Tu nombre"), "Mateo Demo");
    await user.type(screen.getByLabelText("Teléfono"), "5500000202");

    await user.click(screen.getByRole("button", { name: "Confirmar reserva" }));

    const sse = MockEventSource.instances[0];
    const ownEvent: AvailabilityEvent = {
      type: "slot_occupied",
      tenantSlug: MOCK_CATALOG.tenant.slug,
      resourceId: RESOURCE_1_ID,
      startAt: SLOT_10.startAt,
      endAt: SLOT_10.endAt,
      emittedAt: "2026-12-28T15:11:00.000Z"
    };

    // Emit SSE while POST is in flight
    act(() => {
      sse?.emitAvailability(ownEvent);
    });

    expect(
      screen.queryByText(/se ocupó hace un momento/i)
    ).not.toBeInTheDocument();

    const createdBooking: BookingResponse = {
      id: BOOKING_ID,
      tenantId: TENANT_ID,
      serviceId: SERVICE_1_ID,
      resourceId: RESOURCE_1_ID,
      mode: "one_to_one",
      startAt: SLOT_10.startAt,
      endAt: SLOT_10.endAt,
      customerName: "Mateo Demo",
      customerPhone: "+525500000202",
      generalNote: null,
      status: "confirmed",
      createdAt: "2026-12-28T15:11:01.000Z"
    };

    act(() => {
      resolvePost?.(jsonResponse(createdBooking, 201));
    });

    await screen.findByRole("heading", {
      name: "Tu reserva quedó registrada"
    });

    // Emit SSE again after 201 confirmation
    act(() => {
      sse?.emitAvailability(ownEvent);
    });

    expect(
      screen.queryByText(/se ocupó hace un momento/i)
    ).not.toBeInTheDocument();
  });

  it("recovers optimistically from 409 Conflict, refreshes availability, preserves user inputs, and completes with 201 on another slot", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.mocked(fetch);

    const createdBooking: BookingResponse = {
      id: BOOKING_ID,
      tenantId: TENANT_ID,
      serviceId: SERVICE_1_ID,
      resourceId: RESOURCE_1_ID,
      mode: "one_to_one",
      startAt: SLOT_11.startAt,
      endAt: SLOT_11.endAt,
      customerName: "Elena Demo",
      customerPhone: "+525500000203",
      generalNote: "Sesión de seguimiento",
      status: "confirmed",
      createdAt: "2026-12-28T15:15:00.000Z"
    };

    fetchMock
      // 1) POST /bookings -> 409 Conflict
      .mockResolvedValueOnce(
        jsonResponse(
          {
            code: "BOOKING_CONFLICT",
            message: "Ese horario acaba de ser reservado por otra persona."
          },
          409
        )
      )
      // 2) GET /availability -> refreshed slots excluding 10:00
      .mockResolvedValueOnce(
        jsonResponse(
          {
            tenantSlug: MOCK_CATALOG.tenant.slug,
            date: INITIAL_DATE,
            timezone: MOCK_CATALOG.tenant.timezone,
            serviceId: SERVICE_1_ID,
            resourceId: RESOURCE_1_ID,
            durationMinutes: 60,
            slots: [SLOT_11, SLOT_12]
          },
          200
        )
      )
      // 3) POST /bookings on 11:00 -> 201 Created
      .mockResolvedValueOnce(jsonResponse(createdBooking, 201));

    renderExperience();

    const nameInput = screen.getByLabelText("Tu nombre");
    const countrySelect = screen.getByLabelText("Código de país");
    const phoneInput = screen.getByLabelText("Teléfono");
    const noteInput = screen.getByLabelText("Motivo general o nota (opcional)");

    await user.click(screen.getByRole("button", { name: "10:00" }));
    await user.type(nameInput, "Elena Demo");
    await user.type(phoneInput, "5500000203");
    await user.type(noteInput, "Sesión de seguimiento");

    await user.click(screen.getByRole("button", { name: "Confirmar reserva" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/Ese horario acaba de ocuparse/i);

    await waitFor(() => {
      expect(
        screen.queryByRole("button", { name: "10:00" })
      ).not.toBeInTheDocument();
    });

    expect(nameInput).toHaveValue("Elena Demo");
    expect(countrySelect).toHaveValue("MX");
    expect(phoneInput).toHaveValue("5500000203");
    expect(noteInput).toHaveValue("Sesión de seguimiento");

    await user.click(screen.getByRole("button", { name: "11:00" }));
    await user.click(screen.getByRole("button", { name: "Confirmar reserva" }));

    await screen.findByRole("heading", {
      name: "Tu reserva quedó registrada"
    });
    const main = screen.getByRole("main");
    expect(within(main).getByText(/11:00 – 12:00/)).toBeInTheDocument();
  });

  it("shows confirmation summary on 201 Created and resets cleanly on Hacer otra reserva", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.mocked(fetch);

    const createdBooking: BookingResponse = {
      id: BOOKING_ID,
      tenantId: TENANT_ID,
      serviceId: SERVICE_1_ID,
      resourceId: RESOURCE_1_ID,
      mode: "one_to_one",
      startAt: SLOT_12.startAt,
      endAt: SLOT_12.endAt,
      customerName: "Diego Demo",
      customerPhone: "+525500000204",
      generalNote: "Evaluación inicial",
      status: "confirmed",
      createdAt: "2026-12-28T15:20:00.000Z"
    };

    fetchMock
      .mockResolvedValueOnce(jsonResponse(createdBooking, 201))
      .mockResolvedValueOnce(
        jsonResponse(
          {
            tenantSlug: MOCK_CATALOG.tenant.slug,
            date: INITIAL_DATE,
            timezone: MOCK_CATALOG.tenant.timezone,
            serviceId: SERVICE_1_ID,
            resourceId: RESOURCE_1_ID,
            durationMinutes: 60,
            slots: [SLOT_10, SLOT_11]
          },
          200
        )
      );

    renderExperience();

    await user.click(screen.getByRole("button", { name: "12:00" }));
    await user.type(screen.getByLabelText("Tu nombre"), "Diego Demo");
    await user.type(screen.getByLabelText("Teléfono"), "5500000204");
    await user.type(
      screen.getByLabelText("Motivo general o nota (opcional)"),
      "Evaluación inicial"
    );

    await user.click(screen.getByRole("button", { name: "Confirmar reserva" }));

    await screen.findByRole("heading", {
      name: "Tu reserva quedó registrada"
    });
    const main = screen.getByRole("main");
    expect(within(main).getByText("55555555")).toBeInTheDocument();
    expect(
      within(main).getByText("Sesión Personalizada 1:1")
    ).toBeInTheDocument();
    expect(within(main).getByText("Coach Valeria Demo")).toBeInTheDocument();
    expect(within(main).getByText(/Diego Demo/)).toBeInTheDocument();
    expect(within(main).getByText(/\+525500000204/)).toBeInTheDocument();
    expect(within(main).getByText("Evaluación inicial")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Hacer otra reserva" })
    );

    const nameInput = await screen.findByLabelText("Tu nombre");
    expect(nameInput).toHaveValue("");
    expect(screen.getByLabelText("Teléfono")).toHaveValue("");
    expect(
      screen.getByLabelText("Motivo general o nota (opcional)")
    ).toHaveValue("");
    expect(nameInput).toHaveAttribute("aria-invalid", "false");
  });

  it("sanitizes name and phone inputs while typing", async () => {
    const user = userEvent.setup();
    renderExperience();

    const nameInput = screen.getByLabelText("Tu nombre");
    const phoneInput = screen.getByLabelText("Teléfono");

    await user.type(nameInput, "Ana123!@# María");
    await user.type(phoneInput, "abc55-0000!0101xyz");

    expect(nameInput).toHaveValue("Ana María");
    expect(phoneInput).toHaveValue("5500000101");
  });

  it("composes E.164 phone from selected country ES (+34) on POST", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.mocked(fetch);

    const createdBooking: BookingResponse = {
      id: BOOKING_ID,
      tenantId: TENANT_ID,
      serviceId: SERVICE_1_ID,
      resourceId: RESOURCE_1_ID,
      mode: "one_to_one",
      startAt: SLOT_10.startAt,
      endAt: SLOT_10.endAt,
      customerName: "Lucía Demo",
      customerPhone: "+34600000101",
      generalNote: null,
      status: "confirmed",
      createdAt: "2026-12-28T15:25:00.000Z"
    };

    fetchMock.mockResolvedValueOnce(jsonResponse(createdBooking, 201));

    renderExperience();

    await user.click(screen.getByRole("button", { name: "10:00" }));
    await user.type(screen.getByLabelText("Tu nombre"), "Lucía Demo");
    await user.selectOptions(screen.getByLabelText("Código de país"), "ES");
    await user.type(screen.getByLabelText("Teléfono"), "600000101");
    await user.click(screen.getByRole("button", { name: "Confirmar reserva" }));

    await screen.findByRole("heading", {
      name: "Tu reserva quedó registrada"
    });

    const postCall = fetchMock.mock.calls[0];
    expect(postCall).toBeDefined();
    const requestInit = postCall?.[1];
    const sentBody = JSON.parse(String(requestInit?.body)) as {
      customerPhone: string;
    };
    expect(sentBody.customerPhone).toBe("+34600000101");
  });

  it("auto-switches country on full international paste and preserves country on partial local paste", async () => {
    const user = userEvent.setup();
    renderExperience();

    const countrySelect = screen.getByLabelText("Código de país");
    const phoneInput = screen.getByLabelText("Teléfono") as HTMLInputElement;

    expect(countrySelect).toHaveValue("MX");

    // 1) Full international paste -> switches country to ES and populates local digits
    fireEvent.paste(phoneInput, {
      clipboardData: {
        getData: () => "+34 600 000 101"
      }
    });

    expect(countrySelect).toHaveValue("ES");
    expect(phoneInput).toHaveValue("600000101");

    // 2) Reset to MX with existing digits and paste "0012" without selecting all
    await user.selectOptions(countrySelect, "MX");
    await user.clear(phoneInput);
    await user.type(phoneInput, "551234");
    phoneInput.setSelectionRange(6, 6);

    fireEvent.paste(phoneInput, {
      clipboardData: {
        getData: () => "0012"
      }
    });

    expect(countrySelect).toHaveValue("MX");
    expect(phoneInput).toHaveValue("5512340012");
  });

  it("navigates months in MonthCalendarPicker, selects a future date, and opens/closes the ¿Cómo reservar? help dialog", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.mocked(fetch);

    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        tenantSlug: MOCK_CATALOG.tenant.slug,
        date: "2027-01-05",
        timezone: MOCK_CATALOG.tenant.timezone,
        serviceId: SERVICE_1_ID,
        resourceId: RESOURCE_1_ID,
        durationMinutes: 60,
        slots: [
          {
            startAt: "2027-01-05T16:00:00.000Z",
            endAt: "2027-01-05T17:00:00.000Z",
            localStart: "10:00",
            localEnd: "11:00"
          }
        ]
      })
    );

    renderExperience();

    // 1) MonthCalendarPicker: navigate from Diciembre 2026 -> Enero 2027 and pick Jan 5
    expect(screen.getByText("Diciembre 2026")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Mes siguiente" }));
    expect(screen.getByText("Enero 2027")).toBeInTheDocument();

    const jan5Button = document.querySelector<HTMLButtonElement>(
      'button[data-iso-date="2027-01-05"]'
    );
    expect(jan5Button).not.toBeNull();
    await user.click(jan5Button!);

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([url]) =>
          String(url).includes("date=2027-01-05")
        )
      ).toBe(true);
    });

    // 2) Help dialog "? ¿Cómo reservar?"
    const helpBtn = screen.getByRole("button", { name: /cómo reservar/i });
    await user.click(helpBtn);

    const openDialog = document.querySelector("dialog[open]");
    expect(openDialog).not.toBeNull();
    expect(
      within(openDialog as HTMLElement).getByRole("heading", {
        name: /Cómo apartar tu lugar/i
      })
    ).toBeInTheDocument();

    await user.click(
      within(openDialog as HTMLElement).getByRole("button", {
        name: /Entendido, volver a la agenda/i
      })
    );
    expect(document.querySelector("dialog[open]")).toBeNull();
  });

  it("ThemeProvider regression (HIGH #1): preserves applyTenantDefault('niebla-pizarra', 'dark') when localStorage is empty", async () => {
    const store = new Map<string, string>();
    const memoryStorage: Storage = {
      get length() {
        return store.size;
      },
      clear: () => store.clear(),
      getItem: (key: string) => store.get(key) ?? null,
      key: (index: number) => Array.from(store.keys())[index] ?? null,
      removeItem: (key: string) => {
        store.delete(key);
      },
      setItem: (key: string, value: string) => {
        store.set(key, value);
      }
    };
    vi.stubGlobal("localStorage", memoryStorage);

    function TenantThemeConsumer() {
      const { applyTenantDefault } = useTheme();
      useEffect(() => {
        applyTenantDefault("niebla-pizarra", "dark");
      }, [applyTenantDefault]);
      return <div>Tenant theme consumer</div>;
    }

    render(
      <ThemeProvider>
        <TenantThemeConsumer />
      </ThemeProvider>
    );

    await waitFor(() => {
      expect(document.documentElement.getAttribute("data-theme")).toBe(
        "niebla-pizarra"
      );
      expect(document.documentElement.getAttribute("data-color-mode")).toBe(
        "dark"
      );
    });
  });

  it("portals ThemeSwitcher desktop region panel directly under document.body and outside <aside>", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "matchMedia",
      vi.fn().mockImplementation((query: string) => ({
        matches: query === "(min-width: 640px)",
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn()
      }))
    );

    renderExperience();

    const aside = document.querySelector("aside");
    expect(aside).not.toBeNull();

    const themeTrigger = within(aside as HTMLElement).getByRole("button", {
      name: /Tema visual:/i
    });
    await user.click(themeTrigger);

    const panel = await screen.findByRole("region", {
      name: "Selector de paleta y modo de luz"
    });
    expect(panel.parentElement).toBe(document.body);
    expect((aside as HTMLElement).contains(panel)).toBe(false);
  });

  it("renders the legal footer ('Agenda operada con Agenda Core') inside <footer> outside <aside> and keeps the sticky aside wrapper without lg:overflow-y-auto", () => {
    renderExperience();

    const aside = document.querySelector("aside");
    const footer = document.querySelector("footer");

    expect(aside).not.toBeNull();
    expect(footer).not.toBeNull();
    expect(footer).toHaveTextContent(/Agenda operada con\s+Agenda Core/i);
    expect((aside as HTMLElement).contains(footer)).toBe(false);

    const stickyWrapper = (aside as HTMLElement).firstElementChild;
    expect(stickyWrapper).not.toBeNull();
    expect(stickyWrapper).not.toHaveClass("lg:overflow-y-auto");
    expect(
      (aside as HTMLElement).querySelector(".lg\\:overflow-y-auto")
    ).toBeNull();
  });
});
