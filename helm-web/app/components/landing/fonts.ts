import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google";

/** Public pages only (landing, sign in): the app itself keeps its own fonts. */
export const display = Bricolage_Grotesque({ variable: "--font-lp-display", subsets: ["latin"] });
export const body = Instrument_Sans({ variable: "--font-lp-body", subsets: ["latin"] });
