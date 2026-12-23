import { toApiError, type ApiErrorResponse } from "@agenda-core/api";
import { DomainError } from "@agenda-core/core";
import { NextResponse } from "next/server";

export interface TenantRouteContext {
  params: Promise<{ slug: string }>;
}

export const NO_STORE_HEADERS = {
  "Cache-Control": "no-store"
} as const;

export function jsonNoStore<T>(data: T, status = 200): NextResponse<T> {
  return NextResponse.json(data, {
    status,
    headers: NO_STORE_HEADERS
  });
}

export function apiErrorResponse(
  error: unknown
): NextResponse<ApiErrorResponse> {
  const { status, body } = toApiError(error);
  return NextResponse.json(body, {
    status,
    headers: NO_STORE_HEADERS
  });
}

export async function parseJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch (error: unknown) {
    throw new DomainError(
      "El cuerpo de la solicitud debe ser un JSON válido.",
      "VALIDATION_ERROR",
      400,
      { cause: error }
    );
  }
}
