import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { instagramChatUrl } from "@/lib/contact";
import { termsDocument } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Términos y condiciones",
  description: "Condiciones de compra, preventas, envíos, cambios y devoluciones, torneos y cuentas de Mi Posada en la Posada del Hechicero, Valdivia.",
  alternates: { canonical: "/terminos-y-condiciones" },
};

export default function TermsPage() {
  return <LegalPage document={termsDocument} path="/terminos-y-condiciones" contactUrl={instagramChatUrl(process.env.NEXT_PUBLIC_INSTAGRAM_URL)} />;
}
