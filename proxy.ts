import { NextResponse, type NextRequest } from "next/server";

import {
  SESSION_COOKIE_NAME,
  verifySignedSessionCookie,
} from "@/lib/auth/session-cookie";

const PROTECTED_API_PREFIXES = ["/api/overview", "/api/whatsapp"];

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const hasValidSignedCookie = Boolean(
    sessionCookie && verifySignedSessionCookie(sessionCookie)
  );

  if (PROTECTED_API_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    if (!hasValidSignedCookie) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.next();
  }

  if (pathname.startsWith("/dashboard")) {
    if (!hasValidSignedCookie) {
      const loginUrl = new URL("/login", request.url);
      const nextTarget = `${pathname}${search}`;
      if (nextTarget && nextTarget !== "/dashboard") {
        loginUrl.searchParams.set("next", nextTarget);
      }
      return NextResponse.redirect(loginUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/api/overview/:path*", "/api/whatsapp/:path*"],
};

