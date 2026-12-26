import type { AvailabilityEvent, AvailableSlot } from "@agenda-core/api";
import { describe, expect, it } from "vitest";
import {
  applyAvailabilityEvent,
  formatPriceMxn,
  getUpcomingLocalDates
} from "../src/lib/booking-format";
import {
  extractCountryAndLocalPhone,
  getMaxLocalPhoneDigits,
  sanitizeCustomerName,
  sanitizePhoneDigits
} from "../src/lib/booking-input";
import { validateBookingFields } from "../src/lib/booking-validation";
import {
  COUNTRY_CALLING_CODES,
  DEFAULT_COUNTRY_ISO,
  findCountryByPhonePrefix,
  getCountryByIso
} from "../src/lib/country-calling-codes";

const TZ_CDMX = "America/Mexico_City";
const RESOURCE_A = "11111111-1111-4111-8111-111111111111";
const RESOURCE_B = "22222222-2222-4222-8222-222222222222";
const TENANT_SLUG = "estudio-pulso-fitness";

function makeSlot(
  startAt: string,
  endAt: string,
  localStart: string,
  localEnd: string
): AvailableSlot {
  return { startAt, endAt, localStart, localEnd };
}

describe("formatPriceMxn", () => {
  it("formats whole pesos without decimal places", () => {
    expect(formatPriceMxn(45000)).toBe("$450");
    expect(formatPriceMxn(0)).toBe("$0");
    expect(formatPriceMxn(125000)).toBe("$1,250");
  });

  it("formats amounts with cents using two decimal places", () => {
    expect(formatPriceMxn(45050)).toBe("$450.50");
    expect(formatPriceMxn(9995)).toBe("$99.95");
  });
});

describe("getUpcomingLocalDates", () => {
  it("keeps the local CDMX date when UTC has already crossed midnight", () => {
    // 2026-12-26T04:30:00Z is 2026-12-25 22:30 in America/Mexico_City (UTC-6)
    const utcAfterMidnight = new Date("2026-12-26T04:30:00.000Z");
    const dates = getUpcomingLocalDates(TZ_CDMX, 7, utcAfterMidnight);

    expect(dates).toHaveLength(7);
    expect(dates[0]?.isoDate).toBe("2026-12-25");
    expect(dates[0]?.relativeLabel).toBe("Hoy");
    expect(dates[1]?.isoDate).toBe("2026-12-26");
    expect(dates[1]?.relativeLabel).toBe("Mañana");
    expect(dates[2]?.isoDate).toBe("2026-12-27");
    expect(dates[2]?.relativeLabel).toBeNull();
    expect(dates[6]?.isoDate).toBe("2026-12-31");
  });
});

describe("applyAvailabilityEvent", () => {
  // 2026-12-28 in CDMX (UTC-6):
  // 10:00-11:00 -> 16:00Z-17:00Z
  // 11:00-12:00 -> 17:00Z-18:00Z
  // 12:00-13:00 -> 18:00Z-19:00Z
  const slot10 = makeSlot(
    "2026-12-28T16:00:00.000Z",
    "2026-12-28T17:00:00.000Z",
    "10:00",
    "11:00"
  );
  const slot11 = makeSlot(
    "2026-12-28T17:00:00.000Z",
    "2026-12-28T18:00:00.000Z",
    "11:00",
    "12:00"
  );
  const slot12 = makeSlot(
    "2026-12-28T18:00:00.000Z",
    "2026-12-28T19:00:00.000Z",
    "12:00",
    "13:00"
  );

  it("removes an unselected slot on slot_occupied without marking selectedWasTaken", () => {
    const event: AvailabilityEvent = {
      type: "slot_occupied",
      tenantSlug: TENANT_SLUG,
      resourceId: RESOURCE_A,
      startAt: slot10.startAt,
      endAt: slot10.endAt,
      emittedAt: "2026-12-28T15:00:00.000Z"
    };

    const result = applyAvailabilityEvent({
      slots: [slot10, slot11, slot12],
      selectedSlot: slot11,
      event,
      currentResourceId: RESOURCE_A,
      currentDate: "2026-12-28",
      timeZone: TZ_CDMX
    });

    expect(result.nextSlots).toEqual([slot11, slot12]);
    expect(result.selectedWasTaken).toBe(false);
    expect(result.removedSlot).toEqual(slot10);
  });

  it("removes and flags selectedSlot when slot_occupied hits the chosen slot", () => {
    const event: AvailabilityEvent = {
      type: "slot_occupied",
      tenantSlug: TENANT_SLUG,
      resourceId: RESOURCE_A,
      startAt: slot10.startAt,
      endAt: slot10.endAt,
      emittedAt: "2026-12-28T15:00:00.000Z"
    };

    const result = applyAvailabilityEvent({
      slots: [slot10, slot11],
      selectedSlot: slot10,
      event,
      currentResourceId: RESOURCE_A,
      currentDate: "2026-12-28",
      timeZone: TZ_CDMX
    });

    expect(result.nextSlots).toEqual([slot11]);
    expect(result.selectedWasTaken).toBe(true);
    expect(result.removedSlot).toEqual(slot10);
  });

  it("removes an overlapping slot of a different duration", () => {
    // A 30-min booking at 10:30-11:00 overlaps the 60-min slot 10:00-11:00
    const event: AvailabilityEvent = {
      type: "slot_occupied",
      tenantSlug: TENANT_SLUG,
      resourceId: RESOURCE_A,
      startAt: "2026-12-28T16:30:00.000Z",
      endAt: "2026-12-28T17:00:00.000Z",
      emittedAt: "2026-12-28T15:00:00.000Z"
    };

    const result = applyAvailabilityEvent({
      slots: [slot10, slot11],
      selectedSlot: slot10,
      event,
      currentResourceId: RESOURCE_A,
      currentDate: "2026-12-28",
      timeZone: TZ_CDMX
    });

    expect(result.nextSlots).toEqual([slot11]);
    expect(result.selectedWasTaken).toBe(true);
    expect(result.removedSlot).toEqual(slot10);
  });

  it("ignores events for a different resource or a different date", () => {
    const otherResourceEvent: AvailabilityEvent = {
      type: "slot_occupied",
      tenantSlug: TENANT_SLUG,
      resourceId: RESOURCE_B,
      startAt: slot10.startAt,
      endAt: slot10.endAt,
      emittedAt: "2026-12-28T15:00:00.000Z"
    };

    const otherDateEvent: AvailabilityEvent = {
      type: "slot_occupied",
      tenantSlug: TENANT_SLUG,
      resourceId: RESOURCE_A,
      startAt: "2026-12-29T16:00:00.000Z",
      endAt: "2026-12-29T17:00:00.000Z",
      emittedAt: "2026-12-28T15:00:00.000Z"
    };

    const resOtherResource = applyAvailabilityEvent({
      slots: [slot10, slot11],
      selectedSlot: slot10,
      event: otherResourceEvent,
      currentResourceId: RESOURCE_A,
      currentDate: "2026-12-28",
      timeZone: TZ_CDMX
    });
    expect(resOtherResource.nextSlots).toEqual([slot10, slot11]);
    expect(resOtherResource.selectedWasTaken).toBe(false);
    expect(resOtherResource.removedSlot).toBeNull();

    const resOtherDate = applyAvailabilityEvent({
      slots: [slot10, slot11],
      selectedSlot: slot10,
      event: otherDateEvent,
      currentResourceId: RESOURCE_A,
      currentDate: "2026-12-28",
      timeZone: TZ_CDMX
    });
    expect(resOtherDate.nextSlots).toEqual([slot10, slot11]);
    expect(resOtherDate.selectedWasTaken).toBe(false);
    expect(resOtherDate.removedSlot).toBeNull();
  });
});

describe("validateBookingFields", () => {
  it("accepts a valid synthetic payload", () => {
    const errors = validateBookingFields({
      customerName: "Sofía Demo",
      customerPhone: "+52 55 0000 0101",
      generalNote: "Primera visita de evaluación general"
    });

    expect(errors).toEqual({});
  });

  it("rejects a short customer name", () => {
    const errors = validateBookingFields({
      customerName: "A",
      customerPhone: "+525500000102"
    });

    expect(errors.customerName).toBeDefined();
    expect(errors.customerPhone).toBeUndefined();
  });

  it("rejects an invalid phone number", () => {
    const errors = validateBookingFields({
      customerName: "Carlos Demo",
      customerPhone: "550000"
    });

    expect(errors.customerPhone).toBeDefined();
    expect(errors.customerName).toBeUndefined();
  });

  it("rejects digits in customer name with the expected message", () => {
    const errors = validateBookingFields({
      customerName: "Ana123 Demo",
      customerPhone: "+525500000104"
    });

    expect(errors.customerName).toBe(
      "Usa solo letras y espacios para tu nombre."
    );
    expect(errors.customerPhone).toBeUndefined();
  });

  it("rejects clinical or medical terms in generalNote", () => {
    const errors = validateBookingFields({
      customerName: "Lucía Demo",
      customerPhone: "+525500000103",
      generalNote: "Necesito revisión de diagnóstico y receta médica"
    });

    expect(errors.generalNote).toBeDefined();
    expect(errors.customerName).toBeUndefined();
    expect(errors.customerPhone).toBeUndefined();
  });
});

describe("COUNTRY_CALLING_CODES and findCountryByPhonePrefix", () => {
  it("contains at least 200 unique uppercase ISO-2 entries, MX/+52 default, and zero emojis", () => {
    expect(COUNTRY_CALLING_CODES.length).toBeGreaterThanOrEqual(200);
    expect(DEFAULT_COUNTRY_ISO).toBe("MX");
    expect(getCountryByIso(DEFAULT_COUNTRY_ISO)).toMatchObject({
      iso: "MX",
      dialCode: "+52"
    });

    const seenIsos = new Set<string>();
    const emojiPattern = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}]/u;

    for (const entry of COUNTRY_CALLING_CODES) {
      expect(entry.iso).toMatch(/^[A-Z]{2}$/);
      expect(seenIsos.has(entry.iso)).toBe(false);
      seenIsos.add(entry.iso);
      expect(entry.dialCode).toMatch(/^\+[1-9][0-9]{0,3}$/);
      expect(emojiPattern.test(entry.name)).toBe(false);
      expect(emojiPattern.test(entry.iso)).toBe(false);
      expect(emojiPattern.test(entry.dialCode)).toBe(false);
    }
  });

  it("resolves shared calling codes deterministically and honors fallbackIso", () => {
    expect(findCountryByPhonePrefix("+64 21 000 0101")?.country.iso).toBe("NZ");
    expect(findCountryByPhonePrefix("+7 900 000 0101")?.country.iso).toBe("RU");
    expect(findCountryByPhonePrefix("+1 202 555 0101")?.country.iso).toBe("US");
    expect(
      findCountryByPhonePrefix("+1 416 555 0101", "CA")?.country.iso
    ).toBe("CA");
  });
});

describe("phone and customer name input helpers", () => {
  it("enforces E.164 local digit budgets and strips non-digits", () => {
    expect(getMaxLocalPhoneDigits("+52")).toBe(13);
    expect(getMaxLocalPhoneDigits("+1")).toBe(14);
    expect(sanitizePhoneDigits("abc 55-0000-0101!@#", "+52")).toBe(
      "5500000101"
    );
    expect(sanitizePhoneDigits("12345678901234567890", "+52")).toHaveLength(13);
    expect(sanitizePhoneDigits("12345678901234567890", "+1")).toHaveLength(14);
  });

  it("extracts country ISO and local digits from international or local strings", () => {
    expect(extractCountryAndLocalPhone("+52 55 0000 0101")).toEqual({
      countryIso: "MX",
      localDigits: "5500000101"
    });
    expect(extractCountryAndLocalPhone("+34 600 000 101")).toEqual({
      countryIso: "ES",
      localDigits: "600000101"
    });
    expect(extractCountryAndLocalPhone("0052 55 0000 0101")).toEqual({
      countryIso: "MX",
      localDigits: "5500000101"
    });
    expect(extractCountryAndLocalPhone("55-0000-0101", "MX")).toEqual({
      countryIso: "MX",
      localDigits: "5500000101"
    });
  });

  it("sanitizes customer names keeping accents/ñ and collapsing spaces", () => {
    expect(sanitizeCustomerName("  Ana123!@#   María  Peña_99 ")).toBe(
      "Ana María Peña "
    );
    expect(sanitizeCustomerName("José   Ángel  Nuñez")).toBe(
      "José Ángel Nuñez"
    );
  });
});
