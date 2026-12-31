import { NextResponse, type NextRequest } from "next/server";
import { accessFor, authorize, getCaller } from "@/lib/auth";
import { WORKSPACE_HEADER } from "@/lib/db";
import { spendDemo } from "@/lib/demo";
import { demoCost } from "@/lib/demo-rules";

// Every API request passes through here. Routes not explicitly opened to
// teammates in lib/auth.ts require a team lead. It also stamps the request with
// the caller's workspace, which lib/db.ts uses to limit every database call.
export async function proxy(req: NextRequest) {
  const access = accessFor(req.nextUrl.pathname, req.method);
  const denied = await authorize(req, access);
  if (denied) return denied;

  const headers = new Headers(req.headers);
  headers.delete(WORKSPACE_HEADER); // never trust one sent from outside
  if (access !== "public") {
    const caller = await getCaller(req);
    if (caller?.isDemo) {
      const tooMuch = await spendDemo(demoCost(req.method, req.nextUrl.pathname) ?? 0);
      if (tooMuch) return tooMuch;
    }
    if (caller) headers.set(WORKSPACE_HEADER, caller.workspace);
  }
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: "/api/:path*" };
