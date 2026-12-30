import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { MovementForm, NewCustomerForm } from "@/components/credit-forms";
import { requireAdmin } from "@/lib/auth/admin";
import { creditKinds, searchCredit, type CreditCustomer, type CreditMovement } from "@/lib/credit";
import { listCreditCustomers, listCreditMovements } from "@/lib/data/credit";
import { formatChileDate } from "@/lib/dates";
import { clp } from "@/lib/shop";

export const metadata = { title: "Créditos de clientes", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function CreditsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const params = await searchParams, one = (key: string) => typeof params[key] === "string" ? params[key].trim().slice(0, 80) : "";
  const query = one("q"), selected = one("cliente");
  let customers: CreditCustomer[] = [], movements: CreditMovement[] = [], failed = false;
  try {
    customers = await listCreditCustomers();
    if (customers.some(customer => customer.id === selected)) movements = await listCreditMovements(selected);
  } catch { failed = true; }
  const customer = customers.find(item => item.id === selected), results = searchCredit(customers, query);
  const owed = customers.reduce((sum, item) => sum + item.balance, 0), active = customers.filter(item => item.balance > 0).length;

  return <div className="grid gap-6 p-4 sm:p-8">
    <header>{customer && <Link href="/admin/creditos" prefetch={false} className="mb-2 inline-flex items-center gap-1 text-sm font-semibold text-link hover:underline"><ArrowLeft aria-hidden="true" className="size-4" /> Todos los clientes</Link>}
      <h1 className="break-words text-4xl">{customer ? customer.name : "Créditos de clientes"}</h1>
      <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{customer ? customer.phone || "Sin teléfono" : "Carga aquí el crédito cuando compres singles. El cliente lo gasta en la caja con «Saldo a favor»."}</p></header>
    {failed ? <p role="alert" className="text-sm text-destructive">No se pudo cargar esta página. Puede faltar actualizar la base de datos.</p>
      : customer ? <>
        <p className="pdh-panel p-4"><span className="text-xs font-semibold text-muted-foreground">Saldo a favor</span><span className="block text-3xl font-bold tabular-nums">{clp(customer.balance)}</span></p>
        <section className="pdh-panel grid gap-4 p-5"><h2 className="text-xl">Cargar crédito</h2><MovementForm customerId={customer.id} kind="carga" />
          <details className="text-sm"><summary className="cursor-pointer font-semibold text-muted-foreground hover:text-foreground">Corregir: descontar saldo</summary><div className="mt-3"><MovementForm customerId={customer.id} kind="ajuste" /></div></details></section>
        <section className="grid gap-3"><h2 className="text-xl">Historial</h2><ul className="grid gap-2">
          {movements.map(item => <li key={item.id} className="pdh-panel flex flex-wrap items-start justify-between gap-2 p-4 text-sm">
            <span className="min-w-0"><b>{creditKinds[item.kind]}{item.saleNumber !== null && ` · Venta N° ${item.saleNumber}`}</b><span className="block break-words text-muted-foreground">{[formatChileDate(item.createdAt), item.userName, item.note].filter(Boolean).join(" · ")}</span></span>
            <b className="tabular-nums">{item.amount > 0 ? "+" : "−"}{clp(Math.abs(item.amount))}</b></li>)}</ul></section>
      </> : <>
        <dl className="grid gap-3 sm:grid-cols-2">
          <div className="pdh-panel p-4"><dt className="text-xs font-semibold text-muted-foreground">Total a favor de clientes</dt><dd className="mt-1 text-2xl font-bold tabular-nums">{clp(owed)}</dd></div>
          <div className="pdh-panel p-4"><dt className="text-xs font-semibold text-muted-foreground">Clientes con saldo</dt><dd className="mt-1 text-2xl font-bold tabular-nums">{active}</dd></div></dl>
        <details className="pdh-panel p-5" open={!customers.length}><summary className="cursor-pointer text-lg font-semibold">Agregar cliente nuevo</summary><div className="mt-4"><NewCustomerForm /></div></details>
        {customers.length > 0 && <section className="grid gap-3">
          <form method="get" className="flex gap-2"><input type="search" name="q" defaultValue={query} maxLength={80} placeholder="Buscar cliente" aria-label="Buscar cliente" className="h-11 min-w-0 flex-1 rounded-lg border border-input bg-background px-3" /><button className="pdh-button-secondary h-11 px-4">Buscar</button></form>
          <ul className="grid gap-2">{results.map(item => <li key={item.id}><Link href={`/admin/creditos?cliente=${item.id}`} prefetch={false} className="pdh-panel flex items-center justify-between gap-3 p-4 hover:border-primary">
            <span className="min-w-0"><b className="block break-words">{item.name}</b>{item.phone && <span className="text-sm text-muted-foreground">{item.phone}</span>}</span><b className={`shrink-0 tabular-nums ${item.balance ? "" : "text-muted-foreground"}`}>{clp(item.balance)}</b></Link></li>)}
            {!results.length && <li className="text-sm text-muted-foreground">No hay clientes con ese nombre.</li>}</ul></section>}
      </>}
  </div>;
}
