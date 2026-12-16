import { HomePageContent } from "@/components/home-page-content";

export const metadata = { alternates: { canonical: "/" }, robots: { index: false, follow: true } };
export const dynamic = "force-dynamic";

export default async function CalendarHome({ searchParams }: { searchParams: Promise<{ mes?: string | string[] }> }) {
  const { mes } = await searchParams;
  return <HomePageContent mes={mes} />;
}
