import type { Metadata } from "next";
import { Space_Grotesk, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import AppShell from "./components/AppShell";

// Display — page/section titles, wordmark, big numbers with character.
const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

// Body / UI — the dense-dashboard workhorse.
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

// Data / instrument readout — numbers, trust scores, timestamps, ids.
const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Helm | Where meetings turn into finished work",
    template: "Helm | %s",
  },
  description: "Helm finds what your team promised in a meeting, checks it against the exact words, and follows up until it is done.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${inter.variable} ${jetbrainsMono.variable} h-full antialiased dark`}
    >
      <body className="min-h-full">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
