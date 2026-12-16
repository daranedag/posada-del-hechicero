import assert from "node:assert/strict";
import { test } from "node:test";
import { createHmac } from "node:crypto";
import { canBuy, cartSchema, checkoutSchema, contractVersion, parseCart, quoteMatches } from "../lib/shop";
import { checkoutUrl, classifyRemote, mpResponse, orderSearchPath, paymentItems, selectOrderSearchResult, verifySignature } from "../lib/shop-payment";
import { safeCustomerReturn } from "../lib/mi-posada";
import { shouldTrackMetricoolPath } from "../lib/metricool";
import { availableFromPhysical, physicalStock } from "../lib/inventory";

const id = "3f2b8c1e-9a4d-4e2f-8b1a-0c9d8e7f6a5b";
const orderId = "df14cf62-4ddb-46ad-be76-b6a7d4bcb840";
const item = { type: "product" as const, id, quantity: 2 };
const base = { id: orderId, items: [item], expectedPrices: [5000], expectedNames: ["Juego"], expectedTotal: 10000, name: "Cliente prueba", email: "test@example.com", phone: "+56 9 9999 9999", registered: false, accepted: true, version: contractVersion };

test("Checkout Pro Orders omite códigos opcionales de artículo demasiado largos y reconoce currency", () => {
  const line = {...item, name:"Juego", unitPrice:5000};
  assert.deepEqual(paymentItems([line]), [{title:"Juego",quantity:2,unit_price:"5000"}]);
  const remote = {id:"ORDTSTABC", external_reference:orderId, status:"processed", total_amount:"10000", currency:"CLP"};
  assert.equal(mpResponse.parse(remote).currency_id,"CLP");
  assert.equal(mpResponse.parse({...remote,currency_id:"USD"}).currency_id,"invalid");
});

test("la búsqueda de órdenes usa la referencia y el intervalo del intento original, incluso para pedidos antiguos", () => {
  const now = Date.parse("2026-12-16T18:00:00Z");
  const attempt = "2026-10-01T10:00:00Z";
  const path = orderSearchPath(orderId, attempt, now)!;
  const url = new URL(path,"https://api.mercadopago.com");
  assert.equal(url.pathname,"/v1/orders");
  assert.equal(url.searchParams.get("external_reference"),orderId);
  assert.equal(url.searchParams.get("limit"),"20");
  assert.equal(url.searchParams.get("offset"),"0");
  assert.equal(url.searchParams.has("page_size"),false);
  assert.equal(url.searchParams.get("begin_date"),"2026-09-30T10:00:00.000Z");
  assert.equal(url.searchParams.get("end_date"),"2026-10-03T10:00:00.000Z");
  assert.equal(new URL(orderSearchPath(orderId,"2026-12-16T17:59:00Z",now)!,url).searchParams.get("end_date"),new Date(now).toISOString());
  assert.equal(orderSearchPath(orderId,"invalid",now),null);
  assert.equal(orderSearchPath(orderId,"2026-12-17T00:00:00Z",now),null);
});

test("solo una orden inequívoca puede recuperarse; ausencia, duplicados y respuestas inválidas no eligen ID", () => {
  const row = {id:"ORDTSTABC",external_reference:orderId};
  assert.deepEqual(selectOrderSearchResult({data:[row],paging:{total:1}},orderId),{kind:"found",id:row.id});
  assert.deepEqual(selectOrderSearchResult({data:[],paging:{total:0}},orderId),{kind:"none"});
  assert.deepEqual(selectOrderSearchResult({data:[row,{...row,id:"ORDOTHER"}]},orderId),{kind:"ambiguous"});
  assert.deepEqual(selectOrderSearchResult({data:[row],paging:{total_count:2}},orderId),{kind:"ambiguous"});
  assert.deepEqual(selectOrderSearchResult({data:[row],paging:{has_more:true}},orderId),{kind:"ambiguous"});
  assert.equal(selectOrderSearchResult({data:[],paging:{total:1}},orderId).kind,"invalid");
  assert.equal(selectOrderSearchResult({data:[{...row,external_reference:id}]},orderId).kind,"invalid");
  assert.equal(selectOrderSearchResult({data:[{...row,id:"/invalid"}]},orderId).kind,"invalid");
  assert.equal(selectOrderSearchResult({error:"unknown"},orderId).kind,"invalid");
});

test("la búsqueda admite la paginación del SDK de Orders con números como strings", () => {
  const row = {id:"ORDTSTABC",external_reference:orderId};
  const paging = {total:"1",total_pages:"1",offset:"0",limit:"20"};
  assert.deepEqual(selectOrderSearchResult({data:[row],paging},orderId),{kind:"found",id:row.id});
  assert.deepEqual(selectOrderSearchResult({data:[],paging:{...paging,total:"0",total_pages:"0"}},orderId),{kind:"none"});
  assert.deepEqual(selectOrderSearchResult({data:null,paging:{...paging,total:"0",total_pages:"0"}},orderId),{kind:"none"});
  assert.deepEqual(selectOrderSearchResult({paging:{total:"0"}},orderId),{kind:"none"});
  assert.equal(selectOrderSearchResult({data:null,paging:{total:"1"}},orderId).kind,"invalid");
  assert.equal(selectOrderSearchResult({data:null},orderId).kind,"invalid");
  assert.equal(selectOrderSearchResult({data:[row],paging:{...paging,total:"2"}},orderId).kind,"ambiguous");
  assert.equal(selectOrderSearchResult({data:[row],paging:{...paging,total_pages:"2"}},orderId).kind,"ambiguous");
  assert.equal(selectOrderSearchResult({data:[row],paging:{...paging,offset:"1"}},orderId).kind,"invalid");
  for (const total of [null,"",false,"1.5","-1","no válido"]) {
    assert.equal(selectOrderSearchResult({data:[],paging:{total}},orderId).kind,"invalid");
  }
});

test("una orden remota tardía después de cancelar excepcionalmente nunca vuelve a habilitar la entrega", () => {
  const local = {id:orderId,mp_order_id:null,mp_version:"0",total_clp:10000,status:"cancelled",stock_reserved:false,approved_at:"2026-12-16T17:00:00Z",no_payment_cancelled_at:"2026-12-16T18:00:00Z"};
  const remote = mpResponse.parse({id:"ORDTSTABC",external_reference:orderId,status:"created",total_amount:"10000",currency:"CLP",total_paid_amount:"0"});
  assert.equal(classifyRemote(local,remote),"review");
  assert.equal(classifyRemote(local,{...remote,status:"processed",status_detail:"accredited",total_paid_amount:10000}),"review");
  assert.equal(classifyRemote(local,{...remote,status:"canceled"}),"cancelled");
  assert.equal(classifyRemote(local,{...remote,status:"canceled",total_paid_amount:10000}),"review");
});

test("solo permite comprar productos publicados con stock conocido y precio positivo", () => {
  assert.equal(canBuy(5000, 2), true);
  for (const args of [[5000,null,"disponible"], [5000,0,"disponible"], [null,2,"disponible"], [0,2,"disponible"], [5000,2,"preventa"], [5000,2,"por_encargo"]] as const) {
    assert.equal(canBuy(args[0], args[1], args[2]), false);
  }
});
test("valida referencias y cantidades y rechaza duplicados", () => {
  assert.equal(cartSchema.safeParse([item]).success, true);
  assert.equal(cartSchema.safeParse([item,item]).success, false);
  assert.equal(cartSchema.safeParse([{...item,quantity: 0}]).success, false);
  assert.equal(cartSchema.safeParse([{...item,quantity: 1.5}]).success, false);
  assert.equal(cartSchema.safeParse([{...item,type:"invalid"}]).success, false);
  assert.deepEqual(parseCart("malformed"), []);
  assert.deepEqual(parseCart(JSON.stringify([item])), [item]);
});
test("requiere aceptación vigente y no admite cotizaciones alteradas", () => {
  const checkout = checkoutSchema.parse(base);
  assert.equal(checkoutSchema.safeParse({...base,accepted:false}).success,false);
  assert.equal(checkoutSchema.safeParse({...base,version:"old"}).success,false);
  const quote = { lines: [{ ...item, name:"Juego", unitPrice:5000, stock:3 }], total:10000, issues:[] };
  assert.equal(quoteMatches(quote,checkout),true);
  assert.equal(quoteMatches({...quote,issues:["stock"]},checkout),false);
  assert.equal(quoteMatches({...quote,total:12000},checkout),false);
  assert.equal(quoteMatches(quote,{...checkout,expectedPrices:[1]}),false);
  assert.equal(quoteMatches(quote,{...checkout,expectedNames:["Otro producto"]}),false);
});
test("webhook exige firma HMAC del identificador y solicitud", () => {
  const ts = "1796820000000", req = "request-id", remoteId = "ORDTSTABC", secret = "test-secret";
  const v1 = createHmac("sha256",secret).update(`id:${remoteId.toLowerCase()};request-id:${req};ts:${ts};`).digest("hex");
  const sig = `ts=${ts},v1=${v1}`;
  assert.equal(verifySignature(sig,req,remoteId,secret),true);
  assert.equal(verifySignature(sig,req,"ORDOTHER",secret),false);
  assert.equal(verifySignature(sig,req,remoteId,"other"),false);
  assert.equal(verifySignature(null,req,remoteId,secret),false);
  assert.equal(verifySignature(sig,null,remoteId,secret),false);
  assert.equal(verifySignature(sig,req,null,secret),false);
  assert.equal(verifySignature(sig,"different-request",remoteId,secret),false);
  assert.equal(verifySignature(`ts=${ts},v1=not-hex`,req,remoteId,secret),false);
  assert.equal(verifySignature(sig,req,remoteId,""),false);
});
test("Mercado Pago solo confirma pedidos aprobados, moneda CLP y monto íntegro", () => {
  const local = { id:orderId, mp_order_id:"ORDTSTABC", mp_version:"1", total_clp:10000, status:"awaiting_payment", stock_reserved:true, approved_at:"2026-12-09T00:00:00Z" };
  const remote = mpResponse.parse({id:"ORDTSTABC",external_reference:orderId,status:"processed",status_detail:"accredited",total_amount:"10000",total_paid_amount:"10000",currency_id:"CLP",version:2});
  assert.equal(classifyRemote(local,remote),"paid");
  assert.equal(classifyRemote({...local,status:"awaiting_approval",approved_at:null},remote),null);
  assert.equal(classifyRemote(local,{...remote,currency_id:"USD"}),"review");
  assert.equal(classifyRemote(local,{...remote,currency_id:undefined}),"review");
  assert.equal(classifyRemote(local,{...remote,total_paid_amount:9999}),"review");
  assert.equal(classifyRemote(local,{...remote,id:"ORDOTHER"}),null);
  assert.equal(classifyRemote(local,{...remote,version:0}),null);
  assert.equal(classifyRemote(local,{...remote,status:"canceled",total_paid_amount:0}),"cancelled");
  assert.equal(classifyRemote(local,{...remote,status:"canceled"}),"review");
  assert.equal(classifyRemote({...local,status:"paid"},{...remote,status:"created"}),null);
  assert.equal(classifyRemote({...local,status:"cancelled",stock_reserved:false},remote),"review");
});
test("el conteo físico incluye reservas y nunca las vuelve a poner a la venta", () => {
  assert.equal(availableFromPhysical(10,3),7);
  assert.equal(availableFromPhysical(3,3),0);
  assert.equal(physicalStock(7,3),10);
  assert.equal(availableFromPhysical(null,0),null);
  assert.equal(physicalStock(null,0),null);
  assert.throws(() => availableFromPhysical(null,3));
  assert.throws(() => availableFromPhysical(2,3));
  assert.throws(() => availableFromPhysical(2,-1));
  assert.throws(() => availableFromPhysical(2147483648,0));
});
test("una cancelación verificada libera solo pedidos sin pago incluso tras recuperar el ID", () => {
  const local = { id:orderId,mp_order_id:"ORDTSTABC",mp_version:"2",total_clp:10000,status:"review",stock_reserved:true,approved_at:"2026-12-09T00:00:00Z",paid_at:null };
  const remote = mpResponse.parse({id:"ORDTSTABC",external_reference:orderId,status:"canceled",total_amount:"10000",total_paid_amount:"0",currency_id:"CLP",version:3});
  assert.equal(classifyRemote(local,remote),"cancelled");
  assert.equal(classifyRemote({...local,paid_at:"2026-12-09T01:00:00Z"},remote),null);
  assert.equal(classifyRemote({...local,status:"cancelled",stock_reserved:false},remote),null);
  assert.equal(classifyRemote(local,{...remote,total_paid_amount:5000}),"review");
  assert.equal(classifyRemote(local,{...remote,total_amount:9999}),"review");
  assert.equal(classifyRemote(local,{...remote,id:"ORDOTHER"}),null);
  assert.equal(classifyRemote(local,{...remote,version:1}),null);
  assert.equal(classifyRemote({...local,mp_status:"charged_back"},remote),null);
  assert.equal(classifyRemote({...local,mp_status:"processed:partially_refunded"},remote),null);
});
test("solo acepta enlaces HTTPS de Mercado Pago y conserva privacidad de rutas", () => {
  assert.ok(checkoutUrl("https://www.mercadopago.cl/checkout/v1/redirection"));
  assert.equal(checkoutUrl("https://mercadopago.cl.evil.example/checkout"),null);
  assert.equal(checkoutUrl("http://mercadopago.cl/checkout"),null);
  assert.equal(checkoutUrl("https://mercadopago.cl@evil.example/checkout"),null);
  assert.equal(safeCustomerReturn("/carro"),"/carro");
  assert.equal(safeCustomerReturn("/compras"),"/compras");
  assert.equal(shouldTrackMetricoolPath("/carro"),false);
  assert.equal(shouldTrackMetricoolPath("/compras/"+orderId),false);
});
