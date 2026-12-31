"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import s from "./docs.module.css";

const GROUPS = [
  { name: "Use Helm", pages: [["/docs", "Getting started"], ["/docs/features", "All features"], ["/docs/integrations", "Integrations"]] },
  { name: "For your business", pages: [["/docs/use-cases", "Use cases"], ["/docs/security", "Security and privacy"], ["/docs/roadmap", "Roadmap"]] },
  { name: "Under the hood", pages: [["/docs/how-it-works", "How it works"]] },
];

export default function DocsNav() {
  const path = usePathname();
  return (
    <nav className={s.nav} aria-label="Docs">
      {GROUPS.map((g) => (
        <div key={g.name}>
          <p>{g.name}</p>
          {g.pages.map(([href, label]) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>{label}</Link>)}
        </div>
      ))}
    </nav>
  );
}
