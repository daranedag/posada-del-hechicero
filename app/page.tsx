import { HomePageContent } from "@/components/home-page-content";

export const metadata = { alternates: { canonical: "/" } };
export const revalidate = 300;

export default function Home() {
  return <HomePageContent />;
}
