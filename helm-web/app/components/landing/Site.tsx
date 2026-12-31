"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu, ShipWheel, X } from "lucide-react";
import s from "./landing.module.css";

const NAV = [["/#product", "Product"], ["/docs/use-cases", "Use cases"], ["/docs/integrations", "Integrations"], ["/#pricing", "Pricing"], ["/docs", "Docs"]];
const FOOTER = [["/docs", "Getting started"], ["/docs/features", "Features"], ["/docs/how-it-works", "How it works"], ["/docs/security", "Security"], ["/docs/roadmap", "Roadmap"]];

const Logo = () => <Link href="/" className={s.logo}><ShipWheel size={26} aria-hidden />Helm</Link>;

export function SiteHeader() {
  const [menu, setMenu] = useState(false);
  return (
      <header className={s.header}>
        <div>
          <Logo />
          <nav className={s.nav} data-open={menu} aria-label="Main" onClick={() => setMenu(false)}>
            {NAV.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
          </nav>
          <Link href="/login" className={s.signin}>Sign in</Link>
          <Link href="/signup" className={s.primary}>Create account</Link>
          <button type="button" className={s.menu} aria-label={menu ? "Close menu" : "Open menu"} aria-expanded={menu} onClick={() => setMenu(!menu)}>
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </header>
  );
}

export function SiteFooter() {
  return (
      <footer className={s.footer}>
        <Logo />
        <nav aria-label="Footer">
          {FOOTER.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
          <a href="https://github.com/t-r-samiksha/helm-openverse">GitHub</a>
        </nav>
      </footer>
  );
}
