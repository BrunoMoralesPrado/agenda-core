import { NextResponse, type NextRequest } from "next/server";

const ADMIN_SESSION_COOKIE_NAME = "agenda_admin_session";
const PRIVATE_NO_STORE_CACHE_CONTROL = "no-store, private";

function safeDecodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export function middleware(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl;
  const segments = pathname.split("/").filter(Boolean);

  const isTenantAdminPage =
    segments.length >= 2 &&
    segments[1] === "admin" &&
    segments[0] !== "admin" &&
    segments[0] !== "api";

  if (isTenantAdminPage) {
    const rawSlug = segments[0] ?? "";
    const slug = safeDecodeSegment(rawSlug).trim();
    const sessionToken = request.cookies
      .get(ADMIN_SESSION_COOKIE_NAME)
      ?.value?.trim();

    if (!sessionToken && slug.length > 0 && slug !== "admin") {
      const loginUrl = new URL(
        `/admin/login?tenant=${encodeURIComponent(slug)}`,
        request.url
      );
      const redirectResponse = NextResponse.redirect(loginUrl);
      redirectResponse.headers.set(
        "Cache-Control",
        PRIVATE_NO_STORE_CACHE_CONTROL
      );
      return redirectResponse;
    }
  }

  const response = NextResponse.next();
  response.headers.set("Cache-Control", PRIVATE_NO_STORE_CACHE_CONTROL);
  return response;
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/api/admin/:path*",
    "/:slug/admin",
    "/:slug/admin/:path*"
  ]
};
