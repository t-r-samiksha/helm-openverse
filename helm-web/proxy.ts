import { NextResponse, type NextRequest } from "next/server";
import { accessFor, authorize } from "@/lib/auth";

// Every API request passes through here. Routes not explicitly opened to
// teammates in lib/auth.ts require a team lead.
export async function proxy(req: NextRequest) {
  const denied = await authorize(req, accessFor(req.nextUrl.pathname, req.method));
  return denied ?? NextResponse.next();
}

export const config = { matcher: "/api/:path*" };
