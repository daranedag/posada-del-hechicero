import { PreordersCatalog, preorderMetadata } from "@/components/preorders-catalog";

export const metadata = preorderMetadata("magic");
export const dynamic = "force-dynamic";

export default function MagicPreordersPage() {
  return <PreordersCatalog scope="magic" />;
}
