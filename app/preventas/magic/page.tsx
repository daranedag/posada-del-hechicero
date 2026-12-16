import { PreordersCatalog, preorderMetadata } from "@/components/preorders-catalog";

export const metadata = preorderMetadata("magic");
export const revalidate = 300;

export default function MagicPreordersPage() {
  return <PreordersCatalog scope="magic" />;
}
