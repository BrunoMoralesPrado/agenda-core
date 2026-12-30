import { DomainError, RateLimitExceededError } from "@agenda-core/core";
import { ZodError } from "zod";
import type { ApiErrorResponse } from "./schemas/booking";

export interface ValidationIssueDetail {
  readonly path: string;
  readonly message: string;
}

export interface ApiErrorResult {
  readonly status: number;
  readonly body: ApiErrorResponse;
  readonly retryAfterSeconds?: number;
}

const SAFE_INTERNAL_ERROR_MESSAGE =
  "Ocurrió un problema inesperado al procesar tu solicitud. Intenta de nuevo en unos segundos.";

const VALIDATION_ERROR_MESSAGE =
  "Revisa los datos enviados; hay campos que necesitan corrección.";

/**
 * Translates domain, validation, and unexpected runtime errors into
 * safe HTTP status codes and structured JSON payloads without leaking internals.
 */
export function toApiError(error: unknown): ApiErrorResult {
  if (error instanceof RateLimitExceededError) {
    return {
      status: error.httpStatus,
      retryAfterSeconds: error.retryAfterSeconds,
      body: {
        code: error.code,
        message: error.message,
      },
    };
  }

  if (error instanceof DomainError) {
    return {
      status: error.httpStatus,
      body: {
        code: error.code,
        message: error.message,
      },
    };
  }

  if (error instanceof ZodError) {
    const details: ValidationIssueDetail[] = error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));

    return {
      status: 400,
      body: {
        code: "VALIDATION_ERROR",
        message: VALIDATION_ERROR_MESSAGE,
        details,
      },
    };
  }

  return {
    status: 500,
    body: {
      code: "INTERNAL_ERROR",
      message: SAFE_INTERNAL_ERROR_MESSAGE,
    },
  };
}
