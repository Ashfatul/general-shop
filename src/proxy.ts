import { NextResponse, type NextRequest } from "next/server";

const platformDomain =
  process.env.PLATFORM_DOMAIN?.trim().toLowerCase() || "localhost";

function hostnameFromAuthority(authority: string | null) {
  if (!authority || /[\s,/@?#\\]/.test(authority)) {
    return null;
  }

  try {
    return new URL(`http://${authority}`).hostname.toLowerCase().replace(/\.$/, "");
  } catch {
    return null;
  }
}

function isSystemHost(hostname: string) {
  return (
    hostname === platformDomain ||
    hostname === `www.${platformDomain}` ||
    (process.env.NODE_ENV !== "production" &&
      (hostname === "localhost" || hostname === "127.0.0.1"))
  );
}

export function proxy(request: NextRequest) {
  const hostname = hostnameFromAuthority(request.headers.get("host"));
  if (!hostname || isSystemHost(hostname)) {
    return NextResponse.next();
  }

  if (request.nextUrl.pathname === "/host-storefront") {
    return NextResponse.next();
  }

  if (request.nextUrl.pathname !== "/") {
    return new Response(null, {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const target = request.nextUrl.clone();
  target.pathname = "/host-storefront";
  target.search = "";
  return NextResponse.rewrite(target);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
