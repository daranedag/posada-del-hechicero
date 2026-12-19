import type { Metadata } from "next";
import { CalendarPageContent } from "@/components/home-page-content";

export const metadata: Metadata = {
  title: "Calendario de eventos",
  description: "Consulta torneos, ligas y actividades de la Posada del Hechicero en Valdivia.",
  alternates: { canonical: "/calendario" },
};
export const dynamic = "force-dynamic";

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ mes?: string | string[] }> }) {
  const { mes } = await searchParams;
  return <CalendarPageContent mes={mes} />;
}
