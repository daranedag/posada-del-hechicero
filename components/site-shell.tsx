"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { AnnouncementBar } from "@/components/announcement-bar";
import { SiteHeader } from "@/components/site-header";
import { MiPosadaProvider } from "@/components/mi-posada/provider";
import { FloatingContact } from "@/components/floating-contact";

export function SiteShell({ children, footer, publicExtras }: { children: ReactNode; footer: ReactNode; publicExtras: ReactNode }) {
  const pathname = usePathname();
  const admin = pathname === "/admin" || pathname.startsWith("/admin/") || pathname === "/caja" || pathname.startsWith("/caja/");
  return <>
    <a href="#contenido-principal" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-md focus:bg-card focus:p-3 focus:text-foreground">Saltar al contenido principal</a>
    {admin ? children : <>
      <AnnouncementBar />
      <MiPosadaProvider>
        <SiteHeader />
        <main id="contenido-principal" tabIndex={-1} className="w-full min-w-0 max-w-full flex-1">{children}</main>
      </MiPosadaProvider>
      {footer}
      <FloatingContact />
      {publicExtras}
    </>}
  </>;
}
