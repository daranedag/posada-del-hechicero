import type { Metadata } from "next";
import type { ReactNode } from "react";
import { connection } from "next/server";
import "./globals.css";
import "./site-templates.css";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { AnnouncementBar } from "@/components/announcement-bar";
import { JsonLd } from "@/components/json-ld";
import { FloatingContact } from "@/components/floating-contact";
import { storeJsonLd } from "@/lib/structured-data";
import { ThemeInitializer } from "@/components/theme-initializer";
import { getSiteAppearance } from "@/lib/data/site-appearance";
import { MiPosadaProvider } from "@/components/mi-posada/provider";
import { MetricoolTracker } from "@/components/metricool-tracker";
import { isMetricoolEnabled } from "@/lib/metricool";

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: "Posada del Hechicero | Juegos y comunidad en Valdivia",
    template: "%s | Posada del Hechicero",
  },
  description:
    "Posada del Hechicero: tienda WPN de juegos de mesa, TCG, singles y accesorios en Valdivia, Chile. Encuentra tu próxima partida.",
  openGraph: {
    title: "Posada del Hechicero",
    description: "Tu mesa te está esperando en Valdivia.",
    url: "./",
    locale: "es_CL",
    type: "website",
  },
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  await connection();
  const { activeTemplate, footerDescription } = await getSiteAppearance();
  return (
    <html lang="es" className="dark" data-theme="oscuro" data-site-template={activeTemplate} suppressHydrationWarning>
      <body>
        <ThemeInitializer />
        <AnnouncementBar />
        <MiPosadaProvider>
          <SiteHeader />
          <main className="w-full min-w-0 max-w-full flex-1">{children}</main>
        </MiPosadaProvider>
        <SiteFooter description={footerDescription} />
        <FloatingContact />
        <JsonLd data={storeJsonLd()} />
        {isMetricoolEnabled(process.env.VERCEL_ENV) && <MetricoolTracker />}
      </body>
    </html>
  );
}
