import { PreordersCatalog, preorderMetadata } from "@/components/preorders-catalog";

export const metadata = preorderMetadata();
export const dynamic = "force-dynamic";

export default function PreordersPage() {
  return <PreordersCatalog />;
}
