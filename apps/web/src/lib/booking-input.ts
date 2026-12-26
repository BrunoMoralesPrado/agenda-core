import {
  DEFAULT_COUNTRY_ISO,
  findCountryByPhonePrefix,
  getCountryByIso
} from "./country-calling-codes";

const PHONE_INSERTION_PATTERN = /^[0-9]+$/;
const NAME_INSERTION_PATTERN = /^[\p{L}\p{M} ]+$/u;
const VALID_CUSTOMER_NAME_PATTERN = /^[\p{L}\p{M}]+(?: [\p{L}\p{M}]+)*$/u;

export function getMaxLocalPhoneDigits(dialCode: string): number {
  return Math.max(4, 15 - dialCode.replace(/\D/g, "").length);
}

export function sanitizePhoneDigits(raw: string, dialCode: string): string {
  return raw
    .replace(/[^0-9]/g, "")
    .slice(0, getMaxLocalPhoneDigits(dialCode));
}

export function composeE164Phone(
  dialCode: string,
  localDigits: string
): string {
  const sanitizedLocal = sanitizePhoneDigits(localDigits, dialCode);
  if (sanitizedLocal.length === 0) {
    return "";
  }
  const dialDigits = dialCode.replace(/[^0-9]/g, "");
  if (dialDigits.length === 0) {
    return "";
  }
  return `+${dialDigits}${sanitizedLocal}`;
}

export function extractCountryAndLocalPhone(
  raw: string,
  fallbackIso: string = DEFAULT_COUNTRY_ISO
): { countryIso: string; localDigits: string } {
  const fallbackCountry = getCountryByIso(fallbackIso);
  const matched = findCountryByPhonePrefix(raw, fallbackCountry.iso);

  if (matched) {
    return {
      countryIso: matched.country.iso,
      localDigits: sanitizePhoneDigits(
        matched.localDigits,
        matched.country.dialCode
      )
    };
  }

  return {
    countryIso: fallbackCountry.iso,
    localDigits: sanitizePhoneDigits(raw, fallbackCountry.dialCode)
  };
}

export function sanitizeCustomerName(raw: string, maxLength = 120): string {
  const safeMaxLength = Math.max(0, maxLength);
  return raw
    .replace(/\s+/g, " ")
    .replace(/[^\p{L}\p{M} ]/gu, "")
    .replace(/ {2,}/g, " ")
    .replace(/^ +/, "")
    .slice(0, safeMaxLength);
}

export function isValidCustomerNameCharacters(value: string): boolean {
  return VALID_CUSTOMER_NAME_PATTERN.test(value.trim());
}

export function isAllowedPhoneInsertion(data: string): boolean {
  return PHONE_INSERTION_PATTERN.test(data);
}

export function isAllowedNameInsertion(data: string): boolean {
  return NAME_INSERTION_PATTERN.test(data);
}
