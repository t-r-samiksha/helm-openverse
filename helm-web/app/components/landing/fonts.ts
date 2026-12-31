import { Host_Grotesk } from "next/font/google";

/** Public pages only (landing, sign in): the app itself keeps its own fonts. */
export const face = Host_Grotesk({ variable: "--font-lp", subsets: ["latin"] });
