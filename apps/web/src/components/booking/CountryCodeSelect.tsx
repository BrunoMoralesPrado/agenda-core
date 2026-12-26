"use client";

import {
  COUNTRY_CALLING_CODES,
  FREQUENT_COUNTRY_ISOS,
  getCountryByIso,
  type CountryCallingCode
} from "../../lib/country-calling-codes";
import { ChevronDownIcon } from "./icons";

export interface CountryCodeSelectProps {
  readonly id: string;
  readonly value: string;
  readonly onChange: (nextIso: string) => void;
  readonly disabled?: boolean;
  readonly hasError?: boolean;
}

const FREQUENT_COUNTRIES: readonly CountryCallingCode[] = (() => {
  const seen = new Set<string>();
  const list: CountryCallingCode[] = [];
  for (const iso of FREQUENT_COUNTRY_ISOS) {
    const country = getCountryByIso(iso);
    if (!seen.has(country.iso)) {
      seen.add(country.iso);
      list.push(country);
    }
  }
  return list;
})();

const FREQUENT_ISO_SET = new Set<string>(
  FREQUENT_COUNTRIES.map((country) => country.iso)
);

const REMAINING_COUNTRIES: readonly CountryCallingCode[] =
  COUNTRY_CALLING_CODES.filter(
    (country) => !FREQUENT_ISO_SET.has(country.iso)
  );

export function CountryCodeSelect({
  id,
  value,
  onChange,
  disabled = false,
  hasError = false
}: CountryCodeSelectProps) {
  const selectedCountry = getCountryByIso(value);

  return (
    <div
      className={`ui-press relative inline-flex min-h-[48px] shrink-0 items-center rounded-[var(--radius-sm)] border bg-surface px-3 py-2.5 text-base text-primary hover:border-accent has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus ${
        hasError ? "border-conflict" : "border-strong"
      } ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none inline-flex items-center gap-1.5 select-none"
      >
        <span className="text-xs font-bold tracking-wide text-muted">
          {selectedCountry.iso}
        </span>
        <span className="font-semibold text-primary tabular-nums">
          {selectedCountry.dialCode}
        </span>
        <ChevronDownIcon size={16} className="ml-0.5 shrink-0 text-muted" />
      </span>

      <select
        id={id}
        name="phoneCountry"
        value={selectedCountry.iso}
        disabled={disabled}
        autoComplete="tel-country-code"
        onChange={(event) => onChange(event.target.value)}
        className="touch-target peer absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
      >
        <optgroup label="Frecuentes">
          {FREQUENT_COUNTRIES.map((country) => (
            <option key={country.iso} value={country.iso}>
              {`${country.name} (${country.dialCode})`}
            </option>
          ))}
        </optgroup>
        <optgroup label="Todos los países">
          {REMAINING_COUNTRIES.map((country) => (
            <option key={country.iso} value={country.iso}>
              {`${country.name} (${country.dialCode})`}
            </option>
          ))}
        </optgroup>
      </select>
    </div>
  );
}
