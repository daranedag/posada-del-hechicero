import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import "./site-templates.css";
import { SiteFooter } from "@/components/site-footer";
import { SiteShell } from "@/components/site-shell";
import { JsonLd } from "@/components/json-ld";
import { storeJsonLd } from "@/lib/structured-data";
import { ThemeInitializer } from "@/components/theme-initializer";
import { getSiteAppearance } from "@/lib/data/site-appearance";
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
  const { activeTemplate, footerDescription } = await getSiteAppearance();
  return (
    <html lang="es" className="dark" data-theme="oscuro" data-site-template={activeTemplate} suppressHydrationWarning>
      <body>
        <ThemeInitializer />
        <SiteShell
          footer={<SiteFooter description={footerDescription} />}
          publicExtras={<>
            <JsonLd data={storeJsonLd()} />
            {isMetricoolEnabled(process.env.VERCEL_ENV) && <MetricoolTracker />}
          </>}
        >{children}</SiteShell>
      </body>
    </html>
  );
}
