import type { Metadata } from "next";
import Link from "next/link";
import { ShipWheel } from "lucide-react";
import { face } from "../components/landing/fonts";
import Threads from "../components/landing/Threads";
import s from "../components/landing/landing.module.css";

export const metadata: Metadata = {
  title: "Welcome",
};

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${s.page} ${s.auth} ${face.variable}`}>
      <aside className={s.authSide}>
        <Threads />
        <Link href="/" className={s.logo}><ShipWheel size={26} aria-hidden />Helm</Link>
        <blockquote><mark className={s.mark}>“I&apos;ll have it ready by Friday.”</mark> Helm remembers who said it, and helps make it happen.</blockquote>
        <p>Where meetings turn into finished work.</p>
      </aside>
      <main className={s.authMain}>{children}</main>
    </div>
  );
}
