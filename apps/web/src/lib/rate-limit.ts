import { RateLimitExceededError } from "@agenda-core/core";
import { hashIpAddress } from "@agenda-core/core/auth-server";
import { consumeRateLimit } from "@agenda-core/db";
import { getWebDb } from "./db";

const DEFAULT_RATE_LIMIT_SALT = "agenda-core-rl-v1";
const POSITIVE_INT_PATTERN = /^[1-9]\d*$/;
const MAX_CONFIGURABLE_HITS = 100_000;

export interface EnforceRateLimitParams {
  readonly request: Request;
  readonly scope: string;
  readonly identifier?: string;
  readonly maxHits: number;
  readonly windowSeconds: number;
}

export function extractClientIp(request: Request): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstHop = forwardedFor.split(",")[0]?.trim();
    if (firstHop && firstHop.length > 0) {
      return firstHop;
    }
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp && realIp.length > 0) {
    return realIp;
  }

  return "local";
}

export function resolveRateLimitSalt(): string {
  return process.env.RATE_LIMIT_SALT?.trim() || DEFAULT_RATE_LIMIT_SALT;
}

export function hashClientIp(request: Request): string {
  return hashIpAddress(extractClientIp(request), resolveRateLimitSalt());
}

export function resolveRateLimitMax(envName: string, fallback: number): number {
  const raw = process.env[envName]?.trim();
  if (!raw || !POSITIVE_INT_PATTERN.test(raw)) {
    return fallback;
  }

  const parsed = Number.parseInt(raw, 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    return fallback;
  }

  return Math.min(MAX_CONFIGURABLE_HITS, parsed);
}

export async function enforceRateLimit(
  params: EnforceRateLimitParams
): Promise<void> {
  if (process.env.DISABLE_RATE_LIMIT === "true") {
    return;
  }

  const salt = resolveRateLimitSalt();
  const ipHash = hashIpAddress(extractClientIp(params.request), salt);
  const normalizedIdentifier = params.identifier?.trim();
  const identifierSuffix =
    normalizedIdentifier && normalizedIdentifier.length > 0
      ? `:${hashIpAddress(normalizedIdentifier, salt).slice(0, 16)}`
      : "";

  const bucketKey = `${params.scope}:${ipHash}${identifierSuffix}`;
  const result = await consumeRateLimit(getWebDb(), {
    bucketKey,
    maxHits: params.maxHits,
    windowSeconds: params.windowSeconds
  });

  if (!result.allowed) {
    throw new RateLimitExceededError(Math.max(1, result.retryAfterSeconds));
  }
}
