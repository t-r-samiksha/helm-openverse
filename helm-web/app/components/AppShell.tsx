"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import MobileBottomNav from "./MobileBottomNav";
import { labelForPath } from "./nav";
import { loadWorkspace } from "../lib/project";
import dynamic from "next/dynamic";

const Landing = dynamic(() => import("./landing/Landing"));

/** Routes that render WITHOUT the app chrome (no sidebar/topbar). */
const AUTH_ROUTES = ["/login", "/signup", "/docs"];

function isAuthRoute(pathname: string) {
  return AUTH_ROUTES.some((r) => pathname === r || pathname.startsWith(r + "/"));
}

/**
 * App-wide chrome + auth guard. Wraps every page in the root layout.
 * - Auth pages (/login, /signup) render bare (full-screen, no nav).
 * - All other pages get the Sidebar + Topbar and require a session;
 *   unauthenticated users are redirected to /login.
 * - "/" is the landing page for visitors and the dashboard once signed in.
 */
export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const authRoute = isAuthRoute(pathname);
  const home = pathname === "/";

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [authed, setAuthed] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [readyFor, setReadyFor] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  // Resolve the current session and keep it in sync.
  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setAuthed(!!data.session);
      setUserId(data.session?.user.id ?? null);
      setAuthChecked(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setAuthed(!!session);
      setUserId(session?.user.id ?? null);
      setAuthChecked(true);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  // Every page needs to know which workspace it is showing.
  useEffect(() => {
    if (!userId) return;
    let active = true;
    loadWorkspace(userId).then(() => active && setReadyFor(userId), () => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [userId]);

  // Redirect unauthenticated users away from protected pages.
  useEffect(() => {
    if (authChecked && !authed && !authRoute && !home) {
      router.replace("/login");
    }
  }, [authChecked, authed, authRoute, home, router]);

  // Keep the browser tab title in sync with the current page (Phase 6.4).
  useEffect(() => {
    if (typeof document === "undefined" || pathname.startsWith("/docs")) return;
    document.title = authRoute
      ? `Helm | ${pathname.startsWith("/signup") ? "Create account" : "Sign in"}`
      : home && !authed
        ? "Helm | Where meetings turn into finished work"
        : `Helm | ${labelForPath(pathname)}`;
  }, [pathname, authRoute, home, authed]);

  // Auth pages: render bare.
  if (authRoute) {
    return <>{children}</>;
  }

  // Protected pages: wait for the auth check, then guard.
  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-400">
        Loading Helm…
      </div>
    );
  }

  if (!authed && home) return <Landing />;

  if (!authed) {
    // Redirect is in-flight; render nothing to avoid a flash of content.
    return <div className="min-h-screen bg-slate-950" />;
  }

  if (readyFor !== userId) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-950 text-slate-400" role="status">
        {failed ? (
          <>
            Could not open your workspace. Check your connection.
            <button onClick={() => window.location.reload()} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Try again</button>
          </>
        ) : "Opening your workspace..."}
      </div>
    );
  }

  return (
    <div key={userId} className="flex h-screen overflow-hidden bg-slate-950 text-slate-100">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onMenu={() => setSidebarOpen(true)} />
        {/* pb-16 on mobile keeps content clear of the bottom nav */}
        <main className="flex-1 overflow-y-auto pb-16 md:pb-0">{children}</main>
      </div>
      <MobileBottomNav onMore={() => setSidebarOpen(true)} />
    </div>
  );
}
