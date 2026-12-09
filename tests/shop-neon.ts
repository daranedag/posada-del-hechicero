import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { queryDatabase, withDatabaseTransaction } from "../lib/db/server";
import { approveOrder, declineOrder, findOrder, quoteCart, requestOrder } from "../lib/data/shop";
import { applyRemote, sendDecision, startPayment } from "../lib/mercado-pago";
import { checkoutSchema, contractVersion, type CartItem } from "../lib/shop";

// Explicit isolation is required. Do not use the site's normal database.
if (!process.env.PDH_SHOP_TEST_HOST || !process.env.DATABASE_URL || new URL(process.env.DATABASE_URL).hostname !== process.env.PDH_SHOP_TEST_HOST)
  throw new Error("Configura PDH_SHOP_TEST_HOST y DATABASE_URL de la rama aislada.");

const product = randomUUID(), single = randomUUID(), user = randomUUID(), admin = randomUUID();
const ids = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
const account = { id:user, name:"Cliente prueba", email:"cliente@example.invalid" };
const guest = { guestHash:"a".repeat(64), identity:null };
const logged = { guestHash:"b".repeat(64), identity:account };
const refs: CartItem[] = [{type:"product",id:product,quantity:2},{type:"pokemon-single",id:single,quantity:1}];
const stock = async () => (await queryDatabase("admin","SELECT stock FROM public.pdh_products WHERE id=$1",[product])).rows[0].stock;
const payload = async (id:string, registered=false, items=refs) => {
  const quote = await quoteCart(items);
  return checkoutSchema.parse({id,registered,items,expectedTotal:quote.total,expectedPrices:quote.lines.map(line=>line.unitPrice),expectedNames:quote.lines.map(line=>line.name),name:account.name,email:account.email,phone:"+56 9 1234 5678",accepted:true,version:contractVersion});
};
const originalFetch = globalThis.fetch;
let mpCalls = 0;
const emails: {subject:string;text:string}[] = [];
process.env.MERCADO_PAGO_ACCESS_TOKEN = "mock-token";
process.env.RESEND_API_KEY = "mock-token";
process.env.PDH_ORDER_FROM_EMAIL = "Posada <ventas@example.invalid>";
process.env.NEXT_PUBLIC_APP_URL = "https://example.invalid";
globalThis.fetch = async (input, init) => {
  const url = String(input);
  if (url === "https://api.mercadopago.com/v1/orders") {
    mpCalls++;
    const body = JSON.parse(String(init?.body));
    assert.equal(body.expiration_time,"P1D");
    assert.equal(body.processing_mode,"manual");
    assert.equal(body.total_amount,"10500");
    assert.equal(new Headers(init?.headers).get("X-Idempotency-Key"),body.external_reference);
    return Response.json({id:"ORDTST"+body.external_reference.replace(/-/g,""),external_reference:body.external_reference,status:"created",total_amount:body.total_amount,currency_id:"CLP",checkout_url:"https://www.mercadopago.cl/checkout/v1/mock",version:1});
  }
  if (url === "https://api.resend.com/emails") {
    emails.push(JSON.parse(String(init?.body)));
    return Response.json({id:"mock-email"});
  }
  throw new Error("Las pruebas no pueden llamar servicios externos.");
};

async function main() {
  try {
    await withDatabaseTransaction("admin",async client=>{
      for (const id of [user,admin]) await client.query("INSERT INTO public.pdh_users(id,email,email_verified) VALUES ($1,$2,true)",[id,id+"@example.invalid"]);
      await client.query("INSERT INTO public.pdh_products(id,slug,name,category,description,price_clp,availability,stock,status) VALUES ($1,$2,'Juego prueba','board-game','Fixture',5000,'disponible',3,'published')",[product,"fixture-"+product]);
      await client.query("INSERT INTO public.pdh_pokemon_singles(id,name,set_name,collector_number,language,condition,price_clp,stock,status) VALUES ($1,'Carta prueba','Set','123','es','NM',500,2,'published')",[single]);
    });
    const input = await payload(ids[0]);
    const first = await requestOrder(input,guest);
    assert.equal(first.status,"awaiting_approval"); assert.equal(first.stock_reserved,false); assert.equal(await stock(),3);
    await startPayment(first); assert.equal(mpCalls,0);
    assert.equal((await requestOrder(input,guest)).id,first.id);
    assert.equal(await findOrder(first.id,logged),undefined);
    assert.equal((await findOrder(first.id,guest))?.id,first.id);
    const second = await requestOrder(await payload(ids[1],true),logged);
    assert.equal(second.user_id,user);
    assert.equal(await findOrder(second.id,guest),undefined);
    // Both clients requested the same 2 units; only one admin approval can reserve them.
    const approvals = await Promise.allSettled([approveOrder(first.id,admin),approveOrder(second.id,admin)]);
    assert.equal(approvals.filter(a=>a.status==="fulfilled").length,1);
    assert.equal(await stock(),1);
    const approved = approvals.find(a=>a.status==="fulfilled")!.value;
    const rejected = approved.id===first.id?second:first;
    await assert.rejects(approveOrder(rejected.id,admin),/Cambió/);
    await sendDecision(await declineOrder(rejected.id,admin,"Stock insuficiente."));
    assert.ok(emails[0].text.includes("No se ha realizado ningún cargo"));
    const awaiting = await startPayment(approved);
    assert.equal(awaiting.status,"awaiting_payment"); assert.equal(mpCalls,1);
    assert.ok(emails[1].text.includes("https://www.mercadopago.cl/checkout/v1/mock"));
    assert.ok(emails[1].text.includes("2 × Juego prueba"));
    const remote = {id:awaiting.mp_order_id!,external_reference:awaiting.id,total_amount:10500,currency_id:"CLP",version:2};
    await applyRemote({...remote,status:"canceled"});
    await applyRemote({...remote,status:"canceled"});
    assert.equal(await stock(),3);
    const next = await requestOrder(await payload(ids[2],true),logged);
    const paidOrder = await startPayment(await approveOrder(next.id,admin));
    const paidRemote = {id:paidOrder.mp_order_id!,external_reference:paidOrder.id,total_amount:10500,total_paid_amount:10500,currency_id:"CLP",version:2,status:"processed",status_detail:"accredited"};
    await applyRemote(paidRemote);
    await applyRemote(paidRemote);
    const paid = await findOrder(next.id,logged);
    assert.equal(paid?.status,"paid"); assert.ok(paid?.receipt_sent_at);
    assert.equal(emails.filter(m=>m.subject.includes("Confirmación de compra")).length,1);
    assert.equal(await stock(),1);
    await assert.rejects(queryDatabase("public","SELECT * FROM public.pdh_orders"));
    console.log("Neon: pedidos invitados/registrados, aprobación manual, concurrencia de stock, rechazo, correo de pago, cancelación idempotente, pago confirmado, comprobante y RLS verificados; MP y Resend simulados.");
  } finally {
    globalThis.fetch = originalFetch;
    await withDatabaseTransaction("admin",async client=>{
      await client.query("DELETE FROM public.pdh_orders WHERE id=ANY($1::uuid[])",[ids]);
      await client.query("DELETE FROM public.pdh_products WHERE id=$1",[product]);
      await client.query("DELETE FROM public.pdh_pokemon_singles WHERE id=$1",[single]);
      await client.query("DELETE FROM public.pdh_users WHERE id=ANY($1::uuid[])",[[user,admin]]);
    });
  }
}
main().catch(error=>{console.error("Falló la prueba aislada:",error instanceof Error ? error.message : "Error");process.exitCode=1});
