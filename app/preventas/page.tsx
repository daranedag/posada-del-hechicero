import { PreordersCatalog, preorderMetadata } from "@/components/preorders-catalog";

export const metadata = preorderMetadata();
export const revalidate = 300;

export default function PreordersPage() {
  return <PreordersCatalog />;
}
