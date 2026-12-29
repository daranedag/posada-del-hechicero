import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { queryDatabase, withDatabaseTransaction } from "../lib/db/server";
import { approveOrder, declineOrder, denyCustomerCancellation, findOrder, fulfillOrder, quoteCart, requestCustomerCancellation, requestOrder } from "../lib/data/shop";
import { applyRemote, cancelApprovedOrder, cancelMissingOrder, cancelWithoutPaymentOrder, refreshOrderPayment, refundPaidOrder, restockVerifiedRefund, searchExistingPayment, sendCancellationNotice, sendDecision, sendLifecycleNotices, sendRequestConfirmation, startPayment } from "../lib/mercado-pago";
import type { RemoteOrder } from "../lib/shop-payment";
import { checkoutSchema, contractVersion, type CartItem } from "../lib/shop";

// Explicit isolation is required. Do not use the site's normal database.
if (!process.env.PDH_SHOP_TEST_HOST || !process.env.DATABASE_URL || new URL(process.env.DATABASE_URL).hostname !== process.env.PDH_SHOP_TEST_HOST)
  throw new Error("Configura PDH_SHOP_TEST_HOST y DATABASE_URL de la rama aislada.");

const product = randomUUID(), single = randomUUID(), user = randomUUID(), admin = randomUUID();
const ids = Array.from({length:13},()=>randomUUID());
const account = { id:user, name:"Cliente prueba", email:"cliente@example.invalid" };
const guest = { guestHash:"a".repeat(64), identity:null, recoveredId:null };
const logged = { guestHash:"b".repeat(64), identity:account, recoveredId:null };
const refs: CartItem[] = [{type:"product",id:product,quantity:2},{type:"pokemon-single",id:single,quantity:1}];
const stock = async () => (await queryDatabase("admin","SELECT stock FROM public.pdh_products WHERE id=$1",[product])).rows[0].stock;
const inventory = async () => (await queryDatabase("admin","SELECT stock,reserved_stock FROM public.pdh_products WHERE id=$1",[product])).rows[0];
const payload = async (id:string, registered=false, items=refs) => {
  const quote = await quoteCart(items);
  return checkoutSchema.parse({id,registered,items,expectedTotal:quote.total,expectedPrices:quote.lines.map(line=>line.unitPrice),expectedNames:quote.lines.map(line=>line.name),name:account.name,email:account.email,phone:"+56 9 1234 5678",accepted:true,version:contractVersion});
};
const originalFetch = globalThis.fetch;
let mpCalls = 0;
let lostCreateResponse = false;
let refundCalls = 0;
let lostRefundResponse = false;
let searchMode: "normal" | "empty" | "duplicate" = "normal";
const remoteOrders = new Map<string,RemoteOrder>();
const emails: {subject:string;text:string}[] = [];
process.env.MERCADO_PAGO_ACCESS_TOKEN = "mock-token";
process.env.RESEND_API_KEY = "mock-token";
process.env.PDH_ORDER_FROM_EMAIL = "Posada <ventas@example.invalid>";
process.env.NEXT_PUBLIC_APP_URL = "https://example.invalid";
globalThis.fetch = async (input, init) => {
  const url = String(input);
  if (url.startsWith("https://api.mercadopago.com/v1/orders?")) {
    assert.equal(init?.method,"GET");
    const params = new URL(url).searchParams;
    assert.ok(params.get("begin_date") && params.get("end_date"));
    const matches = [...remoteOrders.values()].filter(remote => remote.external_reference === params.get("external_reference"));
    const data = searchMode === "empty" ? [] : searchMode === "duplicate" ? [...matches,...matches.map(row=>({...row,id:row.id+"DUP"}))] : matches;
    assert.equal(params.get("limit"),"20");
    assert.equal(params.get("offset"),"0");
    return Response.json({data: data.length ? data : null,paging:{total:String(data.length),total_pages:data.length ? "1" : "0",offset:"0",limit:"20"}});
  }
  if (url === "https://api.mercadopago.com/v1/orders") {
    mpCalls++;
    const body = JSON.parse(String(init?.body));
    assert.equal(body.expiration_time,"P1D");
    assert.equal(body.processing_mode,"manual");
    assert.equal(body.capture_mode,"automatic_async");
    assert.ok(body.items.every((item: {external_code?:string}) => !item.external_code || item.external_code.length <= 30));
    assert.equal(body.total_amount,"10500");
    assert.equal(new Headers(init?.headers).get("X-Idempotency-Key"),body.external_reference);
    const remote: RemoteOrder = {id:"ORDTST"+body.external_reference.replace(/-/g,""),external_reference:body.external_reference,status:"created",total_amount:Number(body.total_amount),total_paid_amount:0,currency_id:"CLP",checkout_url:"https://www.mercadopago.cl/checkout/v1/mock",version:1};
    if (!remoteOrders.has(remote.id)) remoteOrders.set(remote.id,remote);
    if (lostCreateResponse) { lostCreateResponse = false; throw new Error("Simulated connection timeout after create"); }
    return Response.json(remoteOrders.get(remote.id));
  }
  const mpPath = url.match(/^https:\/\/api\.mercadopago\.com\/v1\/orders\/([A-Za-z0-9_-]+)(\/cancel|\/refund)?$/);
  if (mpPath) {
    const remote = remoteOrders.get(mpPath[1]);
    if (!remote) return Response.json({errors:[{code:"order_not_found"}]},{status:404});
    if (mpPath[2] === "/refund") {
      refundCalls++; assert.equal(init?.method,"POST"); assert.deepEqual(JSON.parse(String(init.body)),{});
      assert.equal(new Headers(init.headers).get("X-Idempotency-Key"),`pdh-full-refund-${remote.external_reference}`);
      assert.equal(remote.status,"processed"); remote.status="refunded"; remote.status_detail="refunded"; remote.version=(remote.version??0)+1;
      if(lostRefundResponse) { lostRefundResponse=false; throw new Error("Simulated timeout after refund"); }
      return Response.json({id:remote.id,status:"refunded"},{status:201});
    }
    if (mpPath[2] === "/cancel") {
      assert.equal(init?.method,"POST"); assert.ok(new Headers(init.headers).has("X-Idempotency-Key"));
      if (remote.status !== "created") return new Response(null,{status:409});
      remote.status = "canceled"; remote.status_detail = "canceled"; remote.total_paid_amount = 0; remote.version = (remote.version ?? 0)+1;
    }
    return Response.json(remote);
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
    await sendRequestConfirmation(first);
    await sendRequestConfirmation(first);
    assert.equal(emails.length,1);
    assert.ok(emails[0].text.includes("pendiente de aprobación"));
    assert.ok((await findOrder(first.id,guest))?.request_sent_at);
    await startPayment(first); assert.equal(mpCalls,0);
    assert.equal((await requestOrder(input,guest)).id,first.id);
    assert.equal(await findOrder(first.id,logged),undefined);
    assert.equal((await findOrder(first.id,guest))?.id,first.id);
    const second = await requestOrder(await payload(ids[1],true),logged);
    assert.equal(second.user_id,user);
    assert.equal(await findOrder(second.id,guest),undefined);
    assert.equal((await findOrder(first.id,{...guest,guestHash:null,recoveredId:first.id}))?.id,first.id);
    assert.equal(await findOrder(second.id,{...guest,guestHash:null,recoveredId:first.id}),undefined);
    assert.equal(await findOrder(second.id,{...guest,guestHash:null,recoveredId:second.id}),undefined);
    // Both clients requested the same 2 units; only one admin approval can reserve them.
    const beforeVersion = (await queryDatabase("admin","SELECT xmin FROM public.pdh_products WHERE id=$1",[product])).rows[0].xmin;
    const approvals = await Promise.allSettled([approveOrder(first.id,admin),approveOrder(second.id,admin)]);
    assert.equal(approvals.filter(a=>a.status==="fulfilled").length,1);
    assert.equal(await stock(),1);
    assert.deepEqual(await inventory(),{stock:1,reserved_stock:2});
    assert.equal((await queryDatabase("admin","UPDATE public.pdh_products SET stock=3 WHERE id=$1 AND xmin=$2",[product,beforeVersion])).rowCount,0);
    await assert.rejects(queryDatabase("admin","DELETE FROM public.pdh_products WHERE id=$1",[product]),/PDH_STOCK_RESERVED/);
    await assert.rejects(queryDatabase("admin","DELETE FROM public.pdh_pokemon_singles WHERE id=$1",[single]),/PDH_STOCK_RESERVED/);
    const approved = approvals.find(a=>a.status==="fulfilled")!.value;
    const rejected = approved.id===first.id?second:first;
    await assert.rejects(approveOrder(rejected.id,admin),/Cambió/);
    await sendDecision(await declineOrder(rejected.id,admin,"Stock insuficiente."));
    assert.ok(emails[1].text.includes("No se ha realizado ningún cargo"));
    const awaiting = await startPayment(approved);
    assert.equal(awaiting.status,"awaiting_payment"); assert.equal(mpCalls,1);
    assert.ok(awaiting.payment_create_started_at);
    assert.ok(emails[2].text.includes("https://www.mercadopago.cl/checkout/v1/mock"));
    assert.ok(emails[2].text.includes("2 × Juego prueba"));
    const remote = {id:awaiting.mp_order_id!,external_reference:awaiting.id,total_amount:10500,currency_id:"CLP",version:2};
    assert.equal((await applyRemote({...remote,status:"canceled"}))?.status,"review");
    assert.deepEqual(await inventory(),{stock:1,reserved_stock:2});
    await applyRemote({...remote,status:"canceled",total_paid_amount:0});
    await applyRemote({...remote,status:"canceled",total_paid_amount:0});
    assert.equal(await stock(),3);
    assert.deepEqual(await inventory(),{stock:3,reserved_stock:0});
    const next = await requestOrder(await payload(ids[2],true),logged);
    const paidOrder = await startPayment(await approveOrder(next.id,admin));
    const paidRemote = {id:paidOrder.mp_order_id!,external_reference:paidOrder.id,total_amount:10500,total_paid_amount:10500,currency_id:"CLP",version:2,status:"processed",status_detail:"accredited"};
    await applyRemote(paidRemote);
    await applyRemote(paidRemote);
    const paid = await findOrder(next.id,logged);
    assert.equal(paid?.status,"paid"); assert.ok(paid?.receipt_sent_at);
    assert.equal(emails.filter(m=>m.subject.includes("Confirmación de compra")).length,1);
    assert.equal(await stock(),1);
    assert.equal((await inventory()).reserved_stock,2);
    await fulfillOrder(next.id);
    assert.deepEqual(await inventory(),{stock:1,reserved_stock:0});
    assert.equal(await fulfillOrder(next.id),undefined);
    // Replenish synthetic physical stock after the delivery.
    await queryDatabase("admin","UPDATE public.pdh_products SET stock=stock+2 WHERE id=$1",[product]);
    await queryDatabase("admin","UPDATE public.pdh_pokemon_singles SET stock=stock+1 WHERE id=$1",[single]);
    const unstarted = await approveOrder((await requestOrder(await payload(ids[3]),guest)).id,admin);
    await cancelApprovedOrder(unstarted.id,"No se creó pago.");
    assert.deepEqual(await inventory(),{stock:3,reserved_stock:0});
    const beforeCalls = mpCalls;
    await startPayment(unstarted); // stale approval must not start a new remote order
    assert.equal(mpCalls,beforeCalls);
    const uncertain = await approveOrder((await requestOrder(await payload(ids[4]),guest)).id,admin);
    lostCreateResponse = true;
    await assert.rejects(startPayment(uncertain),/No se recibió respuesta/);
    assert.ok((await findOrder(uncertain.id,guest))?.approval_pending_sent_at);
    assert.ok(emails.some(mail=>mail.subject.includes("Enlace de pago pendiente")));
    assert.deepEqual(await inventory(),{stock:1,reserved_stock:2});
    await assert.rejects(cancelApprovedOrder(uncertain.id,"Cancelar tras error de conexión."),/Recupera su ID/);
    const reviewing = (await findOrder(uncertain.id,guest))!;
    assert.equal(reviewing.status,"review"); assert.ok(reviewing.payment_create_started_at); assert.ok(reviewing.cancellation_requested_at);
    assert.deepEqual(await inventory(),{stock:1,reserved_stock:2});
    const remoteId = "ORDTST"+uncertain.id.replace(/-/g,"");
    const callsBeforeSearch = mpCalls;
    searchMode = "empty";
    await assert.rejects(searchExistingPayment(reviewing),/No encontramos/);
    searchMode = "duplicate";
    await assert.rejects(searchExistingPayment(reviewing),/varias órdenes/);
    assert.equal((await findOrder(uncertain.id,guest))?.mp_order_id,null);
    assert.deepEqual(await inventory(),{stock:1,reserved_stock:2});
    searchMode = "normal";
    const recovered = await searchExistingPayment(reviewing);
    assert.equal(recovered.mp_order_id,remoteId);
    assert.equal(mpCalls,callsBeforeSearch);
    const sent = emails.length;
    await sendDecision(recovered); assert.equal(emails.length,sent); // no payment link after cancellation requested
    await cancelApprovedOrder(recovered.id,"Cancelar orden recuperada.");
    assert.deepEqual(await inventory(),{stock:3,reserved_stock:0});
    const toRefund = await startPayment(await approveOrder((await requestOrder(await payload(ids[5]),guest)).id,admin));
    const fullReference = remoteOrders.get(toRefund.mp_order_id!)!;
    fullReference.status = "processed"; fullReference.status_detail = "accredited"; fullReference.total_paid_amount = 10500; fullReference.version = 2;
    await applyRemote(fullReference);
    fullReference.status="refunded"; fullReference.status_detail="refunded"; fullReference.version=3;
    const refunded = (await applyRemote(fullReference))!;
    assert.deepEqual(await inventory(),{stock:1,reserved_stock:2});
    await restockVerifiedRefund(refunded);
    assert.deepEqual(await inventory(),{stock:3,reserved_stock:0});
    const exceptional = await approveOrder((await requestOrder(await payload(ids[6]),guest)).id,admin);
    lostCreateResponse = true;
    await assert.rejects(startPayment(exceptional),/No se recibió respuesta/);
    // Simulate a cancellation request already more than one minute old.
    await queryDatabase("admin","UPDATE public.pdh_orders SET cancellation_requested_at=now()-interval '2 minutes',status='review' WHERE id=$1",[exceptional.id]);
    const manual = (await findOrder(exceptional.id,guest))!;
    const noPaymentNote = "No se pudo crear el pago", evidence = "Verificación independiente de prueba";
    await assert.rejects(queryDatabase("admin","UPDATE public.pdh_orders SET status='cancelled',stock_reserved=false WHERE id=$1",[manual.id]),/PDH_UNVERIFIED_PAYMENT_CANCELLATION/);
    await assert.rejects(cancelWithoutPaymentOrder(manual,admin,noPaymentNote,evidence),/búsqueda vacía/);
    assert.deepEqual(await inventory(),{stock:1,reserved_stock:2});
    searchMode = "empty";
    const manuallyCancelled = await cancelWithoutPaymentOrder(manual,admin,noPaymentNote,evidence);
    assert.equal(manuallyCancelled.status,"cancelled");
    assert.equal(manuallyCancelled.no_payment_cancelled_by,admin);
    assert.equal(manuallyCancelled.no_payment_evidence,evidence);
    assert.ok((await findOrder(manual.id,guest))?.cancellation_sent_at);
    await sendCancellationNotice(manuallyCancelled);
    assert.equal(emails.filter(mail=>mail.subject.includes("Tu pedido fue cancelado") && mail.text.includes(manuallyCancelled.id)).length,1);
    assert.deepEqual(await inventory(),{stock:3,reserved_stock:0});
    await assert.rejects(cancelWithoutPaymentOrder(manuallyCancelled,admin,noPaymentNote,evidence));
    searchMode = "normal";
    const late = remoteOrders.get("ORDTST"+manual.id.replace(/-/g,""))!;
    assert.equal((await applyRemote(late))?.status,"review");
    assert.deepEqual(await inventory(),{stock:3,reserved_stock:0});
    const pre = await requestOrder(await payload(ids[7]),guest);
    await assert.rejects(requestCustomerCancellation(pre.id,logged,"Prueba"));
    assert.equal((await requestCustomerCancellation(pre.id,guest,"Ya no lo necesito")).status,"cancelled");
    await sendLifecycleNotices(pre.id); await sendLifecycleNotices(pre.id);
    assert.equal(emails.filter(mail=>mail.subject.includes("Tu pedido fue cancelado") && mail.text.includes(pre.id)).length,1);
    assert.deepEqual(await inventory(),{stock:3,reserved_stock:0});
    const pendingCancel = await approveOrder((await requestOrder(await payload(ids[8]),guest)).id,admin);
    await requestCustomerCancellation(pendingCancel.id,guest,"Cancelar solicitud aprobada");
    const count = mpCalls; await startPayment(pendingCancel); assert.equal(mpCalls,count);
    await sendLifecycleNotices(pendingCancel.id); await sendLifecycleNotices(pendingCancel.id);
    assert.equal(emails.filter(mail=>mail.subject.includes("Nueva solicitud de cancelación") && mail.text.includes(pendingCancel.id)).length,1);
    await denyCustomerCancellation(pendingCancel.id,admin,"Coordinar con la tienda");
    await sendLifecycleNotices(pendingCancel.id);
    assert.ok(emails.some(mail=>mail.subject.includes("Respuesta a tu solicitud") && mail.text.includes(pendingCancel.id)));
    await cancelApprovedOrder(pendingCancel.id,"Cancelar de común acuerdo",admin);
    assert.deepEqual(await inventory(),{stock:3,reserved_stock:0});
    const refundTarget = await startPayment(await approveOrder((await requestOrder(await payload(ids[9]),guest)).id,admin));
    const refundRemote = remoteOrders.get(refundTarget.mp_order_id!)!;
    refundRemote.status="processed"; refundRemote.status_detail="accredited"; refundRemote.total_paid_amount=10500; refundRemote.version=2;
    await applyRemote(refundRemote);
    await requestCustomerCancellation(refundTarget.id,guest,"Solicito devolución total");
    assert.equal(await fulfillOrder(refundTarget.id),undefined);
    lostRefundResponse=true;
    const attempts=await Promise.allSettled([refundPaidOrder(refundTarget.id,admin,"Reembolso total"),refundPaidOrder(refundTarget.id,admin,"Reembolso total")]);
    assert.ok(attempts.some(result=>result.status==="fulfilled")); assert.equal(refundCalls,1);
    const confirmedRefund=(await findOrder(refundTarget.id,guest))!;
    assert.equal(confirmedRefund.status,"refunded"); assert.ok(confirmedRefund.refund_confirmed_at); assert.ok(confirmedRefund.refund_started_by); assert.ok(confirmedRefund.refund_sent_at);
    assert.deepEqual(await inventory(),{stock:1,reserved_stock:2});
    await assert.rejects(refundPaidOrder(refundTarget.id,admin,"Otro reembolso")); assert.equal(refundCalls,1);
    await restockVerifiedRefund(confirmedRefund); assert.deepEqual(await inventory(),{stock:3,reserved_stock:0});
    // A link issued N hours ago. The immutable attempt date is written only once.
    const aged = async (index:number, hours:number) => {
      const order = await approveOrder((await requestOrder(await payload(ids[index]),{guestHash:"c".repeat(64),identity:null,recoveredId:null})).id,admin);
      const remoteId = "ORDTST"+order.id.replace(/-/g,"");
      await queryDatabase("admin",`UPDATE public.pdh_orders SET status='awaiting_payment',approved_at=now()-make_interval(hours=>$2),payment_create_started_at=now()-make_interval(hours=>$2),
        mp_order_id=$3,mp_checkout_url='https://www.mercadopago.cl/checkout/v1/mock',mp_status='created:created',decision_sent_at=now() WHERE id=$1`,[order.id,hours,remoteId]);
      return {id:order.id,remoteId,agedGuest:{guestHash:"c".repeat(64),identity:null,recoveredId:null}};
    };
    // Fixtures only: reuse the scarce synthetic stock for the next case.
    const discard = async (id:string) => {
      await queryDatabase("admin","UPDATE public.pdh_orders SET status='refunded',mp_status='refunded:refunded' WHERE id=$1",[id]);
      await queryDatabase("admin","UPDATE public.pdh_orders SET stock_reserved=false WHERE id=$1",[id]);
      await queryDatabase("admin","DELETE FROM public.pdh_orders WHERE id=$1",[id]);
    };
    const failed = await aged(10,23);
    remoteOrders.set(failed.remoteId,{id:failed.remoteId,external_reference:failed.id,status:"failed",status_detail:"failed",total_amount:10500,total_paid_amount:0,currency_id:"CLP",version:2,created_date:new Date(Date.now()-23*3600_000).toISOString()});
    await assert.rejects(cancelApprovedOrder(failed.id,"Cancelar pago fallido",admin),/venza/);
    assert.deepEqual(await inventory(),{stock:1,reserved_stock:2});
    // The database refuses the release by itself before the link can have expired.
    await assert.rejects(queryDatabase("admin","UPDATE public.pdh_orders SET status='cancelled',stock_reserved=false,mp_status='failed:failed' WHERE id=$1",[failed.id]),/PDH_UNVERIFIED_PAYMENT_CANCELLATION/);
    await discard(failed.id);
    const expired = await aged(10,26);
    remoteOrders.get(expired.remoteId)!.created_date=new Date(Date.now()-26*3600_000).toISOString();
    await refreshOrderPayment((await findOrder(expired.id,expired.agedGuest))!);
    const released = (await findOrder(expired.id,expired.agedGuest))!;
    assert.equal(released.status,"cancelled"); assert.equal(released.stock_reserved,false); assert.equal(released.mp_status,"failed:failed");
    assert.deepEqual(await inventory(),{stock:3,reserved_stock:0});
    // A payment that appears afterwards never revives the order.
    const lateFailed = remoteOrders.get(expired.remoteId)!;
    assert.equal((await applyRemote({...lateFailed,status:"processed",status_detail:"accredited",total_paid_amount:10500,version:3}))?.status,"review");
    assert.deepEqual(await inventory(),{stock:3,reserved_stock:0});
    // Mercado Pago no longer knows the order: hold the stock until an admin verifies it.
    const missing = await aged(11,60);
    await refreshOrderPayment((await findOrder(missing.id,missing.agedGuest))!);
    const unknown = (await findOrder(missing.id,missing.agedGuest))!;
    assert.equal(unknown.status,"review"); assert.equal(unknown.stock_reserved,true);
    await assert.rejects(cancelMissingOrder(unknown,admin,"Enlace vencido",evidence),/solicita la cancelación/);
    await assert.rejects(cancelApprovedOrder(missing.id,"Enlace vencido",admin),/ya no encuentra/);
    const requested = (await findOrder(missing.id,missing.agedGuest))!;
    await assert.rejects(cancelMissingOrder(requested,admin,"Enlace vencido",evidence),/Espera un minuto/);
    await assert.rejects(queryDatabase("admin","UPDATE public.pdh_orders SET status='cancelled',stock_reserved=false WHERE id=$1",[missing.id]),/PDH_UNVERIFIED_PAYMENT_CANCELLATION/);
    await discard(missing.id);
    const recent = await aged(11,30);
    await queryDatabase("admin","UPDATE public.pdh_orders SET status='review',cancellation_requested_at=now()-interval '2 minutes' WHERE id=$1",[recent.id]);
    await assert.rejects(cancelMissingOrder((await findOrder(recent.id,recent.agedGuest))!,admin,"Enlace vencido",evidence),/48 horas/);
    await discard(recent.id);
    await aged(11,60);
    await queryDatabase("admin","UPDATE public.pdh_orders SET status='review',cancellation_requested_at=now()-interval '2 minutes' WHERE id=$1",[missing.id]);
    const old = (await findOrder(missing.id,missing.agedGuest))!;
    // A readable remote order, or any search match, blocks the exceptional release.
    remoteOrders.set(missing.remoteId,{...lateFailed,id:missing.remoteId,external_reference:missing.id});
    await assert.rejects(cancelMissingOrder(old,admin,"Enlace vencido",evidence),/todavía existe/);
    remoteOrders.delete(missing.remoteId);
    remoteOrders.set("ORDOTHER",{...lateFailed,id:"ORDOTHER",external_reference:missing.id});
    await assert.rejects(cancelMissingOrder(old,admin,"Enlace vencido",evidence),/búsqueda vacía/);
    remoteOrders.delete("ORDOTHER");
    assert.deepEqual(await inventory(),{stock:1,reserved_stock:2});
    const closed = await cancelMissingOrder(old,admin,"Enlace vencido",evidence);
    assert.equal(closed.status,"cancelled"); assert.equal(closed.no_payment_cancelled_by,admin); assert.equal(closed.mp_order_id,missing.remoteId);
    assert.deepEqual(await inventory(),{stock:3,reserved_stock:0});
    // Envío por pagar: se guarda el destino y el cobro sigue siendo solo por los productos (10500 en el mock).
    const shipper = {...guest,guestHash:"e".repeat(64)};
    const shipping = {courier:"starken",destination:"sucursal",rut:"12.345.678-5",region:"Los Lagos",comuna:"Osorno",address:"Sucursal Osorno"} as const;
    const withShipping = {...await payload(ids[12]),shipping};
    const shipped = await requestOrder(withShipping,shipper);
    assert.equal(shipped.delivery_method,"shipping"); assert.deepEqual(shipped.shipping,shipping); assert.equal(shipped.total_clp,10500);
    assert.equal((await requestOrder(withShipping,shipper)).id,shipped.id);
    await assert.rejects(requestOrder({...withShipping,shipping:null},shipper),/otros datos/);
    await sendRequestConfirmation(shipped);
    assert.match(emails.at(-1)!.text,/Envío por pagar/);
    await assert.rejects(queryDatabase("admin","UPDATE public.pdh_orders SET shipping=NULL WHERE id=$1",[shipped.id]),/pdh_orders_shipping_check/);
    await startPayment(await approveOrder(shipped.id,admin));
    await discard(shipped.id);
    await assert.rejects(queryDatabase("public","SELECT * FROM public.pdh_orders"));
    console.log("Neon: aprobación, concurrencia, límites físicos, eliminación protegida, creación incierta, recuperación, cancelación, entrega, reembolso y RLS verificados; MP y Resend simulados.");
  } finally {
    globalThis.fetch = originalFetch;
    await withDatabaseTransaction("admin",async client=>{
      // Test fixtures only: an assertion may fail while a mock order is held.
      await client.query("UPDATE public.pdh_orders SET status='refunded',mp_status='refunded:refunded' WHERE id=ANY($1::uuid[]) AND stock_reserved AND fulfilled_at IS NULL AND paid_at IS NOT NULL",[ids]);
      await client.query("UPDATE public.pdh_orders SET stock_reserved=false WHERE id=ANY($1::uuid[]) AND stock_reserved AND fulfilled_at IS NULL AND status='refunded'",[ids]);
      await client.query("UPDATE public.pdh_orders SET status='cancelled',stock_reserved=false,mp_order_id=COALESCE(mp_order_id,'ORDTST'||replace(id::text,'-','')),mp_status='canceled:canceled' WHERE id=ANY($1::uuid[]) AND stock_reserved AND fulfilled_at IS NULL AND paid_at IS NULL",[ids]);
      await client.query("DELETE FROM public.pdh_orders WHERE id=ANY($1::uuid[])",[ids]);
      await client.query("DELETE FROM public.pdh_products WHERE id=$1",[product]);
      await client.query("DELETE FROM public.pdh_pokemon_singles WHERE id=$1",[single]);
      await client.query("DELETE FROM public.pdh_users WHERE id=ANY($1::uuid[])",[[user,admin]]);
    });
  }
}
main().catch(error=>{console.error("Falló la prueba aislada:",error instanceof Error ? error.message : "Error");process.exitCode=1});
