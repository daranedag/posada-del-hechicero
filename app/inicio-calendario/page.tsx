import { redirect } from "next/navigation";
import { validMonth } from "@/lib/events/calendar";

export const dynamic = "force-dynamic";

export default async function CalendarHome({ searchParams }: { searchParams: Promise<{ mes?: string | string[] }> }) {
  const { mes } = await searchParams;
  redirect(typeof mes === "string" && validMonth(mes) ? `/calendario?mes=${mes}#calendario` : "/calendario");
}
