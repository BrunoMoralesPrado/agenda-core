// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessShowcaseCarousel } from "../src/components/landing/BusinessShowcaseCarousel";
import { RegisterAccountForm } from "../src/components/legal/RegisterAccountForm";
import {
  ThemeProvider,
  useTheme
} from "../src/components/theme/ThemeProvider";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn()
  })
}));

function createMatchMediaMock(reducedMotion = false) {
  return vi.fn().mockImplementation((query: string) => ({
    matches:
      query === "(prefers-reduced-motion: reduce)" ? reducedMotion : false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn()
  }));
}

beforeEach(() => {
  vi.stubGlobal("matchMedia", createMatchMediaMock(false));
  if (!Element.prototype.scrollTo) {
    Element.prototype.scrollTo = vi.fn();
  }
});

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-color-mode");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("BusinessShowcaseCarousel UI", () => {
  it("renders 5 canonical multi-palette cards and 10 accessible clones, keeps Pilates active on click, avoids glued badge text on Indoor Cycling, and toggles Pausar/Reanudar", async () => {
    const user = userEvent.setup();

    render(
      <ThemeProvider>
        <BusinessShowcaseCarousel />
      </ThemeProvider>
    );

    const canonicalCards = Array.from(
      document.querySelectorAll<HTMLElement>(
        'article[data-carousel-slide="canonical"][data-theme]'
      )
    );
    expect(canonicalCards).toHaveLength(5);

    const themes = canonicalCards.map((card) => card.getAttribute("data-theme"));
    expect(themes).toEqual([
      "piedra-pino",
      "niebla-pizarra",
      "arcilla-cacao",
      "lino-salvia",
      "arena-olivo"
    ]);

    // 10 clones (5 before + 5 after) hidden from assistive tech and keyboard focus
    const cloneCards = Array.from(
      document.querySelectorAll<HTMLElement>('article[data-clone="true"]')
    );
    expect(cloneCards).toHaveLength(10);
    for (const clone of cloneCards) {
      expect(clone).toHaveAttribute("aria-hidden", "true");
      const cloneLinks = Array.from(clone.querySelectorAll("a"));
      expect(cloneLinks.length).toBeGreaterThan(0);
      for (const link of cloneLinks) {
        expect(link).toHaveAttribute("tabindex", "-1");
      }
    }

    // "Indoor Cycling" title must not contain "Cupo en vivo" glued or "..."
    const indoorCyclingCard = canonicalCards.find(
      (card) => card.getAttribute("data-theme") === "lino-salvia"
    );
    expect(indoorCyclingCard).toBeDefined();
    const indoorHeading = within(indoorCyclingCard!).getByRole("heading", {
      name: /Indoor Cycling/i
    });
    expect(indoorHeading.textContent?.trim()).toBe("Indoor Cycling");
    expect(indoorHeading.textContent).not.toContain("Cupo en vivo");
    expect(indoorHeading.textContent).not.toContain("...");

    // Quick switching via niche tabs including last tab "Pilates"
    const tabsGroup = screen.getByRole("group", {
      name: "Elegir rubro del carrusel"
    });
    const fitnessTab = within(tabsGroup).getByRole("button", {
      name: "Fitness"
    });
    const grupalesTab = within(tabsGroup).getByRole("button", {
      name: "Grupales"
    });
    const pilatesTab = within(tabsGroup).getByRole("button", {
      name: "Pilates"
    });

    expect(fitnessTab).toHaveAttribute("aria-pressed", "true");
    expect(pilatesTab).toHaveAttribute("aria-pressed", "false");

    await user.click(pilatesTab);

    expect(pilatesTab).toHaveAttribute("aria-pressed", "true");
    expect(grupalesTab).toHaveAttribute("aria-pressed", "false");
    expect(fitnessTab).toHaveAttribute("aria-pressed", "false");

    // Explicit Pausar / Reanudar toggle
    const pauseButton = screen.getByRole("button", { name: "Pausar" });
    expect(pauseButton).toHaveAttribute("aria-pressed", "false");

    await user.click(pauseButton);

    const resumeButton = screen.getByRole("button", { name: "Reanudar" });
    expect(resumeButton).toHaveAttribute("aria-pressed", "true");

    await user.click(resumeButton);

    expect(screen.getByRole("button", { name: "Pausar" })).toHaveAttribute(
      "aria-pressed",
      "false"
    );
  });
});

describe("RegisterAccountForm UI", () => {
  it("respects initialThemeId and initialNiche, syncs external useTheme() changes to the selected theme radio, and keeps both legal checkboxes unchecked by default", async () => {
    const user = userEvent.setup();

    function ExternalThemeControl() {
      const { setThemeId } = useTheme();
      return (
        <button
          type="button"
          onClick={() => setThemeId("lino-salvia")}
        >
          Cambiar a Lino Salvia
        </button>
      );
    }

    render(
      <ThemeProvider>
        <ExternalThemeControl />
        <RegisterAccountForm
          initialThemeId="arcilla-cacao"
          initialNiche="clinic"
        />
      </ThemeProvider>
    );

    const arcillaRadio = document.querySelector<HTMLInputElement>(
      'input[type="radio"][name="themeId"][value="arcilla-cacao"]'
    );
    const linoRadio = document.querySelector<HTMLInputElement>(
      'input[type="radio"][name="themeId"][value="lino-salvia"]'
    );
    const clinicRadio = document.querySelector<HTMLInputElement>(
      'input[type="radio"][name="niche"][value="clinic"]'
    );
    const fitnessRadio = document.querySelector<HTMLInputElement>(
      'input[type="radio"][name="niche"][value="fitness"]'
    );

    expect(arcillaRadio).not.toBeNull();
    expect(linoRadio).not.toBeNull();
    expect(clinicRadio).not.toBeNull();
    expect(fitnessRadio).not.toBeNull();

    expect(arcillaRadio).toBeChecked();
    expect(linoRadio).not.toBeChecked();
    expect(clinicRadio).toBeChecked();
    expect(fitnessRadio).not.toBeChecked();

    // Both legal checkboxes unchecked by default
    const acceptTermsCheckbox = document.getElementById(
      "register-accept-terms"
    ) as HTMLInputElement | null;
    const acceptPrivacyCheckbox = document.getElementById(
      "register-accept-privacy"
    ) as HTMLInputElement | null;

    expect(acceptTermsCheckbox).not.toBeNull();
    expect(acceptPrivacyCheckbox).not.toBeNull();
    expect(acceptTermsCheckbox).not.toBeChecked();
    expect(acceptPrivacyCheckbox).not.toBeChecked();

    // Sync from external useTheme() control to selected theme radio
    await user.click(
      screen.getByRole("button", { name: "Cambiar a Lino Salvia" })
    );

    await waitFor(() => {
      expect(linoRadio).toBeChecked();
      expect(arcillaRadio).not.toBeChecked();
    });
  });
});
