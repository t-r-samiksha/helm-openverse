import type { Metadata } from "next";
import Link from "next/link";
import { body, display } from "../components/landing/fonts";
import s from "../components/landing/landing.module.css";

export const metadata: Metadata = {
  title: "Welcome",
};

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${s.page} ${s.auth} ${display.variable} ${body.variable}`}>
      <aside className={s.authSide}>
        <Link href="/" className={s.logo}><span aria-hidden>⎈</span> Helm</Link>
        <blockquote><mark className={s.mark}>“I&apos;ll have it ready by Friday.”</mark> Helm remembers who said it, and helps make it happen.</blockquote>
        <p>Where meetings turn into finished work.</p>
      </aside>
      <main className={s.authMain}>{children}</main>
    </div>
  );
}
