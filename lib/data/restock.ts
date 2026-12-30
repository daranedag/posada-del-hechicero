import "server-only";
import { listPosCatalog, listSalesInRange } from "@/lib/data/pos";
import { listCurrentCosts } from "@/lib/data/product-costs";
import { addDays, chileDay, parsePosFilter } from "@/lib/pos";
import { restockList, soldUnits, type RestockDays } from "@/lib/restock";

export async function getRestock(days: RestockDays, today = chileDay()) {
  const [catalog, sales, costs] = await Promise.all([listPosCatalog(), listSalesInRange(parsePosFilter({ desde: addDays(today, 1 - Number(days)), hasta: today })), listCurrentCosts()]);
  return restockList(catalog, soldUnits(sales), costs);
}
