import type { Metadata } from "next";
import { Instrument_Sans } from "next/font/google";
import { cookies } from "next/headers";
import { THEME_COOKIE, themeOf } from "@/lib/theme";
import "./globals.css";

const sans = Instrument_Sans({ subsets: ["latin", "latin-ext"], variable: "--font" });
export const metadata: Metadata = { title: "Kart Teslimat Operasyonları, Freya vaka demosu", description: "Sentetik veriyle çalışan demo" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr" className={sans.variable} data-theme={themeOf((await cookies()).get(THEME_COOKIE)?.value)}>
      <body>{children}</body>
    </html>
  );
}
