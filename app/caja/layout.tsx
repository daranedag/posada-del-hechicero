import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Caja",
  robots: { index: false, follow: false },
  manifest: "/caja.webmanifest",
  appleWebApp: { capable: true, title: "Caja Posada" },
};
export const viewport: Viewport = { themeColor: "#1a1233" };

export default function PosLayout({ children }: { children: ReactNode }) {
  return children;
}
