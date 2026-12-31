import type { Metadata } from "next";
import { face } from "../components/landing/fonts";
import { SiteFooter, SiteHeader } from "../components/landing/Site";
import site from "../components/landing/landing.module.css";
import DocsNav from "./DocsNav";
import s from "./docs.module.css";

export const metadata: Metadata = { title: "Docs" };

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${site.page} ${face.variable}`}>
      <a href="#main" className={site.skip}>Skip to content</a>
      <div className={s.bar}><SiteHeader /></div>
      <div className={s.wrap}>
        <DocsNav />
        <main id="main" className={s.doc}>{children}</main>
      </div>
      <SiteFooter />
    </div>
  );
}
