/**
 * Base error for predictable business and domain rule violations.
 * Carries an explicit machine-readable code and HTTP status for boundary mapping.
 */
export class DomainError extends Error {
  public readonly code: string;
  public readonly httpStatus: number;

  public constructor(
    message: string,
    code: string,
    httpStatus: number,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = new.target.name;
    this.code = code;
    this.httpStatus = httpStatus;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export const DEFAULT_BOOKING_CONFLICT_MESSAGE =
  "Alguien apartó este horario hace unos segundos. Elige otro horario libre; tus datos siguen aquí.";

export class BookingConflictError extends DomainError {
  public constructor(
    message: string = DEFAULT_BOOKING_CONFLICT_MESSAGE,
    options?: ErrorOptions,
  ) {
    super(message, "BOOKING_CONFLICT", 409, options);
  }
}

export class TenantContextMissingError extends DomainError {
  public constructor(
    message: string = "Falta el identificador del negocio para ejecutar esta operación.",
    options?: ErrorOptions,
  ) {
    super(message, "TENANT_CONTEXT_MISSING", 403, options);
  }
}

export class InvalidTimeSlotError extends DomainError {
  public constructor(
    message: string = "El horario indicado no es válido.",
    options?: ErrorOptions,
  ) {
    super(message, "INVALID_TIME_SLOT", 400, options);
  }
}

export class ResourceNotFoundError extends DomainError {
  public constructor(
    message: string = "No encontramos el recurso solicitado.",
    options?: ErrorOptions,
  ) {
    super(message, "NOT_FOUND", 404, options);
  }
}

export class UnauthorizedError extends DomainError {
  public constructor(
    message: string = "Tu sesión no es válida o expiró. Inicia sesión de nuevo.",
    options?: ErrorOptions,
  ) {
    super(message, "UNAUTHORIZED", 401, options);
  }
}

export class ForbiddenError extends DomainError {
  public constructor(
    message: string = "No tienes permisos para acceder a este negocio.",
    options?: ErrorOptions,
  ) {
    super(message, "FORBIDDEN", 403, options);
  }
}

export const DEFAULT_RATE_LIMIT_EXCEEDED_MESSAGE =
  "Hiciste demasiados intentos seguidos. Espera un momento antes de volver a intentarlo.";

export class RateLimitExceededError extends DomainError {
  public readonly retryAfterSeconds: number;

  public constructor(
    retryAfterSeconds?: number,
    message?: string,
    options?: ErrorOptions,
  );
  public constructor(
    message: string,
    retryAfterSeconds?: number,
    options?: ErrorOptions,
  );
  public constructor(
    retryAfterOrMessage: number | string = 60,
    messageOrRetryAfter?: string | number,
    options?: ErrorOptions,
  ) {
    const rawRetryAfter =
      typeof retryAfterOrMessage === "number"
        ? retryAfterOrMessage
        : typeof messageOrRetryAfter === "number"
          ? messageOrRetryAfter
          : 60;
    const resolvedMessage =
      typeof retryAfterOrMessage === "string"
        ? retryAfterOrMessage
        : typeof messageOrRetryAfter === "string"
          ? messageOrRetryAfter
          : DEFAULT_RATE_LIMIT_EXCEEDED_MESSAGE;

    super(resolvedMessage, "RATE_LIMIT_EXCEEDED", 429, options);
    this.retryAfterSeconds = Number.isFinite(rawRetryAfter)
      ? Math.max(1, Math.ceil(rawRetryAfter))
      : 60;
  }
}
