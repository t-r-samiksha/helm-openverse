import type { Metadata } from "next";
import "./globals.css";
import AppShell from "./components/AppShell";
import { face } from "./components/landing/fonts";

export const metadata: Metadata = {
  title: {
    default: "Helm | Where meetings turn into finished work",
    template: "Helm | %s",
  },
  description: "Helm finds what your team promised in a meeting, checks it against the exact words, and follows up until it is done.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${face.variable} h-full`}>
      <body className="min-h-full">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
