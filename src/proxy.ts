import { NextResponse, type NextRequest } from "next/server";

// Optimistic auth gate: only checks that a session cookie exists. Every API route verifies
// the session properly; this just keeps signed-out visitors on the login screen.
const PUBLIC = ["/login", "/offline"];

function hasSession(req: NextRequest) {
  return req.cookies
    .getAll()
    .some((c) => c.name.startsWith("authjs.session-token") || c.name.startsWith("__Secure-authjs.session-token"));
}

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const signedIn = hasSession(req);
  const isPublic = PUBLIC.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (!signedIn && !isPublic) {
    const url = new URL("/login", req.url);
    if (pathname !== "/" || search) url.searchParams.set("callbackUrl", pathname + search);
    return NextResponse.redirect(url);
  }
  if (signedIn && pathname === "/login" && !req.nextUrl.searchParams.has("error")) {
    return NextResponse.redirect(new URL("/", req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    // Pages only: skip API, Next internals, the service worker, manifest and static files.
    "/((?!api|_next/static|_next/image|sw\\.js|manifest\\.webmanifest|icons/|favicon\\.ico|.*\\.(?:png|svg|jpg|jpeg|webp|ico|txt|xml|json)$).*)",
  ],
};
