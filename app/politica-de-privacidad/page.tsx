import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { instagramChatUrl } from "@/lib/contact";
import { privacyDocument } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Política de privacidad",
  description: "Qué datos personales recibe la Posada del Hechicero, para qué los usa, con quién los comparte y cómo ejercer tus derechos.",
  alternates: { canonical: "/politica-de-privacidad" },
};

export default function PrivacyPage() {
  return <LegalPage document={privacyDocument} path="/politica-de-privacidad" contactUrl={instagramChatUrl(process.env.NEXT_PUBLIC_INSTAGRAM_URL)} />;
}
