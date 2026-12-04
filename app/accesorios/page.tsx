import { redirect } from "next/navigation";
import { productCatalogs } from "@/lib/board-games";

export default function AccessoriesCatalogPage() {
  redirect(productCatalogs.accesorios.href);
}
