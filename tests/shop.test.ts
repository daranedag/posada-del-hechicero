import assert from "node:assert/strict";
import { test } from "node:test";
import { createHmac } from "node:crypto";
import { canBuy, cancellationInProgress, cartSchema, checkoutContactSchema, checkoutSchema, contractVersion, orderTitle, parseCart, paymentRejected, quoteMatches, sameOrderRequest } from "../lib/shop";
import { createOrderAccess, orderTrackingUrl, verifyOrderAccess, recoveryDuration } from "../lib/order-access";
import { orderStatusView, orderMilestones, type OrderStatusInput } from "../lib/order-status";
import { checkoutUrl, classifyRemote, linkExpired, mpResponse, orderSearchPath, paymentItems, selectOrderSearchResult, verifySignature } from "../lib/shop-payment";
import { safeCustomerReturn } from "../lib/mi-posada";
import { shouldTrackMetricoolPath } from "../lib/metricool";
import { availableFromPhysical, physicalStock } from "../lib/inventory";
import { lifecycleEmail, orderEmail } from "../lib/order-email";
import { brand } from "../lib/brand";
import { cartEstimate } from "../lib/cart-estimate";
import { shopClientIp, shopLimitHash, shopLimits } from "../lib/shop-rate-limit";

const id = "3f2b8c1e-9a4d-4e2f-8b1a-0c9d8e7f6a5b";
const orderId = "df14cf62-4ddb-46ad-be76-b6a7d4bcb840";
const item = { type: "product" as const, id, quantity: 2 };

test("los montos ausentes o inválidos no se interpretan como cero cobrado", () => {
  const base = {id:"ORDTSTABC",external_reference:orderId,status:"canceled",total_amount:"10000"};
  const local = {id:orderId,mp_order_id:"ORDTSTABC",mp_version:"0",total_clp:10000,status:"awaiting_payment",stock_reserved:true,approved_at:"2026-12-17T10:00:00Z"};
  for (const value of [undefined, null]) {
    const remote = mpResponse.parse({...base,total_paid_amount:value});
    assert.equal(remote.total_paid_amount,undefined);
    assert.equal(classifyRemote(local,remote),"review");
    assert.equal(classifyRemote(local,{...remote,status:"failed"},Date.parse("2026-12-26")),"review");
  }
  for (const value of ["", " ", false, -1, "NaN", "0e0", []]) {
    assert.equal(mpResponse.safeParse({...base,total_paid_amount:value}).success,false);
    assert.equal(mpResponse.safeParse({...base,total_amount:value}).success,false);
  }
  assert.equal(classifyRemote(local,mpResponse.parse({...base,total_paid_amount:"0.00"})),"cancelled");
  assert.equal(selectOrderSearchResult({data:[]},orderId).kind,"invalid");
  assert.equal(selectOrderSearchResult({data:[],paging:{}},orderId).kind,"invalid");
  assert.equal(selectOrderSearchResult({data:[],paging:{total:0}},orderId).kind,"none");
});

test("los límites de compras usan identificadores privados y cabeceras confiables", () => {
  const headers = new Headers({"x-forwarded-for":"203.0.113.1","x-vercel-forwarded-for":"192.0.2.1"});
  assert.equal(shopClientIp(headers,true),"192.0.2.1");
  assert.equal(shopClientIp(headers,false),"unknown");
  assert.equal(shopClientIp(new Headers({"x-forwarded-for":"203.0.113.1"}),true),"unknown");
  assert.equal(shopClientIp(new Headers({"x-vercel-forwarded-for":"2001:0db8:0:0::1"}),true),"2001:db8:0:0::/64");
  assert.equal(shopClientIp(new Headers({"x-vercel-forwarded-for":"2001:db8::abcd"}),true),"2001:db8:0:0::/64");
  assert.equal(shopClientIp(new Headers({"x-vercel-forwarded-for":"::ffff:192.0.2.1"}),true),"192.0.2.1");
  const hash = shopLimitHash("confirm-email"," Test@Example.com ","secret");
  assert.match(hash,/^[a-f0-9]{64}$/);
  assert.equal(hash,shopLimitHash("confirm-email","test@example.com","secret"));
  assert.notEqual(hash,shopLimitHash("confirm-ip","test@example.com","secret"));
  assert.notEqual(hash,shopLimitHash("confirm-email","test@example.com","other"));
  assert.throws(() => shopLimitHash("confirm-email","test@example.com",""));
  assert.equal(shopLimits["confirm-email"].limit,5);
});

test("el carro conserva los datos visibles al cambiar cantidades mientras se verifica", () => {
  const quote = { lines: [{ ...item, name: "Juego", unitPrice: 5000, stock: 4 }], total: 10000, issues: [], products: [{ type: item.type, id, name: "Juego", image: "/juego.jpg", href: "/producto/juego", stock: 4, issue: null }] };
  const result = cartEstimate([{ ...item, quantity: 3 }], quote);
  assert.equal(result.rows[0].line?.name, "Juego");
  assert.equal(result.rows[0].product?.image, "/juego.jpg");
  assert.equal(result.rows[0].item.quantity, 3);
  assert.equal(result.total, 15000);
  assert.equal(result.complete, true);
  assert.equal(quote.total, 10000);
  assert.equal(cartEstimate([], quote).total, 0);
});

test("el carro no presenta una estimación completa si hay artículos aún sin cotizar", () => {
  const quote = { lines: [{ ...item, name: "Juego", unitPrice: 5000, stock: 4 }], total: 10000, issues: [] };
  const unknown = { ...item, id: orderId, quantity: 1 };
  const result = cartEstimate([item, unknown], quote);
  assert.equal(result.complete, false);
  assert.equal(result.rows[1].line, undefined);
  assert.equal(cartEstimate([item]).complete, false);
});
const base = { id: orderId, items: [item], expectedPrices: [5000], expectedNames: ["Juego"], expectedTotal: 10000, name: "Cliente prueba", email: "test@example.com", phone: "+56 9 9999 9999", registered: false, accepted: true, version: contractVersion };

test("un reintento solo recupera el pedido si coincide el contenido y los datos originales", () => {
  const input = checkoutSchema.parse(base);
  const order = { user_id: null, customer_name: input.name, customer_email: input.email, customer_phone: input.phone, items: [{ ...item, name: "Juego", unitPrice: 5000, stock: 4 }], total_clp: 10000, terms_version: contractVersion };
  assert.equal(sameOrderRequest(order, input, null, input.email), true);
  for (const changes of [{ name: "Otro cliente" }, { phone: "123456789" }, { expectedPrices: [6000] }, { expectedNames: ["Otro juego"] }, { expectedTotal: 20000 }, { items: [{ ...item, quantity: 1 }] }]) {
    assert.equal(sameOrderRequest(order, { ...input, ...changes }, null, input.email), false);
  }
  assert.equal(sameOrderRequest(order, input, null, "other@example.com"), false);
  assert.equal(sameOrderRequest(order, { ...input, registered: true }, id, input.email), false);
});

const emailOrder = {
  id: orderId, customer_name: "Cliente <prueba>", customer_email: "test@example.com", customer_phone: "+56 9 9999 9999",
  items: [{ ...item, name: "Juego & expansión", unitPrice: 5000, stock: 4 }], total_clp: 10000,
  pickup_details: "Retiro en tienda", decision_note: "Sin stock <confirmado>", accepted_at: "2026-12-16T10:00:00Z",
  paid_at: "2026-12-16T11:00:00Z", terms_version: contractVersion, terms_snapshot: "Condiciones originales\nTexto <legal> & detalles",
};

test("el contacto del checkout usa las mismas reglas que la confirmación", () => {
  assert.equal(checkoutContactSchema.safeParse(base).success, true);
  for (const changes of [{ name: " " }, { email: "no-email" }, { phone: "(  )   " }]) {
    assert.equal(checkoutContactSchema.safeParse({...base,...changes}).success, false);
    assert.equal(checkoutSchema.safeParse({...base,...changes}).success, false);
  }
});

test("el enlace recupera solo un pedido invitado, no admite alteraciones y vence", () => {
  const secret = "order-test-secret-32-characters-long";
  const date = "2026-12-16T10:00:00Z", now = Date.parse(date) / 1000;
  const token = createOrderAccess(orderId,date,secret)!;
  assert.deepEqual(verifyOrderAccess(token,secret,now),{id:orderId,expires:now+recoveryDuration});
  assert.equal(verifyOrderAccess(token.replace(orderId,id),secret,now),null);
  assert.equal(verifyOrderAccess(token,secret+"x",now),null);
  assert.equal(verifyOrderAccess(token,secret,now+recoveryDuration),null);
  assert.equal(createOrderAccess(orderId,date,"short"),null);
  const guestLink = new URL(orderTrackingUrl({id:orderId,user_id:null,created_at:date},"https://example.com",secret)!);
  assert.equal(guestLink.pathname,`/compras/${orderId}`);
  assert.equal(guestLink.search,"");
  assert.equal(guestLink.hash,`#acceso=${token}`);
  assert.equal(new URL(orderTrackingUrl({id:orderId,user_id:id,created_at:date},"https://example.com",secret)!).hash,"");
  assert.equal(orderTrackingUrl({id:orderId,user_id:null,created_at:date},"http://example.com",secret),undefined);
  assert.ok(orderEmail("request",emailOrder,undefined,guestLink.href).text.includes(guestLink.href));
  assert.ok(orderEmail("request",emailOrder,undefined,guestLink.href).html.includes(guestLink.href));
  assert.ok(!lifecycleEmail("cancel-admin",emailOrder,undefined,guestLink.href).html.includes(token));
});

test("seguimiento solo permite pagar una orden aprobada con reserva y enlace vigente", () => {
  const now = Date.parse("2026-12-16T12:00:00Z");
  const state: OrderStatusInput = {status:"awaiting_payment",fulfilled_at:null,customer_cancel_requested_at:null,customer_cancel_denied_at:null,cancellation_requested_at:null,refund_started_at:null,payment_create_started_at:"2026-12-16T10:00:00Z",approved_at:"2026-12-16T09:00:00Z",decision_sent_at:"2026-12-16T10:01:00Z",mp_order_id:"mock-id",paid_at:null,stock_reserved:true,mp_checkout_url:"https://www.mercadopago.cl/checkout"};
  assert.equal(orderStatusView(state,now).paymentUrl,state.mp_checkout_url);
  assert.equal(orderStatusView({...state,decision_sent_at:null},now).paymentUrl,null);
  assert.equal(orderStatusView({...state,mp_order_id:null},now).paymentUrl,null);
  for(const fields of [{stock_reserved:false},{approved_at:null},{status:"pending"},{status:"paid"},{status:"review"},{status:"cancelled"},{status:"refunded"},{mp_checkout_url:"https://example.com"},{customer_cancel_requested_at:"2026-12-16T11:00:00Z"},{refund_started_at:"2026-12-16T11:00:00Z"},{cancellation_requested_at:"2026-12-16T11:00:00Z"},{paid_at:"2026-12-16T11:00:00Z"}]) assert.equal(orderStatusView({...state,...fields},now).paymentUrl,null);
  assert.equal(orderStatusView(state,now+86400000).paymentUrl,null);
  assert.equal(orderStatusView({...state,status:"paid",fulfilled_at:"2026-12-16T11:00:00Z"},now).group,"cerrados");
  assert.equal(orderStatusView({...state,status:"awaiting_approval"},now).group,"seguimiento");
  assert.deepEqual(orderMilestones({...state,created_at:"2026-12-16T08:00:00Z",cancelled_at:null,refund_confirmed_at:null}).map(event=>event.label),["Solicitud recibida","Pedido aprobado","Enlace de pago enviado"]);
});

test("los seis correos de compra incluyen el diseño de marca, texto alternativo y estado correspondiente", () => {
  const kinds = ["request", "approval_pending", "approved", "declined", "cancelled", "receipt"] as const;
  const statuses = ["Pendiente de aprobación", "Enlace de pago pendiente", "Listo para pagar", "Pedido rechazado", "Pedido cancelado", "Pago confirmado"];
  for (const [index, kind] of kinds.entries()) {
    const { html, text, subject } = orderEmail(kind, emailOrder, "https://www.mercadopago.cl/checkout?x=1&y=2");
    assert.ok(subject.length > 0);
    assert.ok(html.includes(statuses[index]));
    assert.ok(html.includes(`https://${brand.website}/images/logo.png`));
    assert.ok(html.includes(`alt="${brand.name}"`));
    for (const token of ["#0F0A24", "#E2B860", "Inter", "Archivo Black", emailOrder.id, "Cliente &lt;prueba&gt;"]) assert.ok(html.includes(token), `${kind}: ${token}`);
    assert.ok(text.includes(emailOrder.id));
    assert.ok(text.includes(emailOrder.customer_name));
    assert.equal(html.includes("Pagar con Mercado Pago"), kind === "approved");
    if (kind !== "approved") assert.ok(!html.includes("https://www.mercadopago.cl/checkout"));
  }
});

test("el contenido dinámico de los correos se escapa y solo se permite un enlace de pago válido", () => {
  const approved = orderEmail("approved", emailOrder, "https://www.mercadopago.cl/checkout?x=1&y=2");
  assert.ok(approved.html.includes("Juego &amp; expansión"));
  assert.ok(approved.html.includes('href="https://www.mercadopago.cl/checkout?x=1&amp;y=2"'));
  assert.ok(approved.text.includes("https://www.mercadopago.cl/checkout?x=1&y=2"));
  assert.ok(approved.html.includes("24 horas"));
  for (const url of ["javascript:alert(1)", "https://mercadopago.cl.evil.example/checkout", "http://mercadopago.cl/"]) assert.throws(() => orderEmail("approved", emailOrder, url));
  const cancelled = orderEmail("cancelled", emailOrder);
  assert.ok(cancelled.html.includes("Sin stock &lt;confirmado&gt;"));
  assert.ok(!cancelled.html.includes("Sin stock <confirmado>"));
  assert.ok(!cancelled.html.includes("Juego &amp; expansión"));
});

test("el recibo HTML conserva datos de la compra y las condiciones originales aceptadas", () => {
  const { html, text } = orderEmail("receipt", emailOrder);
  for (const value of [brand.legalName, brand.rut, emailOrder.customer_email, emailOrder.customer_phone, emailOrder.accepted_at, emailOrder.paid_at, emailOrder.terms_version, brand.hours]) {
    assert.ok(html.includes(value));
    assert.ok(text.includes(value));
  }
  assert.ok(html.includes("Condiciones originales<br>Texto &lt;legal&gt; &amp; detalles"));
  assert.ok(text.includes(emailOrder.terms_snapshot));
});

test("las notificaciones de cancelación y reembolso no emiten enlaces de pago y distinguen gestión de confirmación", () => {
  const notices = ["cancel-request","cancel-admin","cancel-denied","cancel-confirmed","refund-started","refund-confirmed"] as const;
  for (const notice of notices) {
    const mail=lifecycleEmail(notice,emailOrder,"Motivo <prueba>");
    assert.ok(mail.html.includes("Motivo &lt;prueba&gt;"));
    assert.ok(mail.text.includes(emailOrder.id));
    assert.ok(!mail.html.includes("Pagar con Mercado Pago"));
  }
  assert.ok(lifecycleEmail("refund-started",emailOrder).text.includes("todavía no podemos confirmar"));
  assert.ok(lifecycleEmail("refund-confirmed",emailOrder).text.includes("Monto reembolsado"));
});

test("solo una orden con reembolso total inequívoco en CLP se considera reembolsada", () => {
  const local={id:orderId,mp_order_id:"ORDTEST",mp_version:"1",total_clp:10000,status:"paid",stock_reserved:true,approved_at:"2026-12-16T10:00:00Z",paid_at:"2026-12-16T11:00:00Z"};
  const remote={id:"ORDTEST",external_reference:orderId,total_amount:10000,currency_id:"CLP",status:"refunded",status_detail:"refunded",version:2};
  assert.equal(classifyRemote(local,remote),"refunded");
  assert.equal(classifyRemote(local,{...remote,status_detail:undefined}),"review");
  assert.equal(classifyRemote(local,{...remote,currency_id:undefined}),"review");
  assert.equal(classifyRemote(local,{...remote,status:"processed",status_detail:"partially_refunded"}),"review");
});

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

test("webhook accepts literal-ID HMAC only with explicit preview compatibility", () => {
  const ts = "1796820000000", req = "request-id", remoteId = "ORDTSTABC", secret = "test-secret";
  const literal = `ts=${ts},v1=${createHmac("sha256",secret).update(`id:${remoteId};request-id:${req};ts:${ts};`).digest("hex")}`;
  assert.equal(verifySignature(literal,req,remoteId,secret),false);
  assert.equal(verifySignature(literal,req,remoteId,secret,true),true);
  assert.equal(verifySignature(literal,req,"ORDOTHER",secret,true),false);
  assert.equal(verifySignature(literal,req,remoteId,"wrong-secret",true),false);
  assert.equal(verifySignature(literal,"different-request",remoteId,secret,true),false);
  assert.equal(verifySignature(null,req,remoteId,secret,true),false);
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

const rejectionLocal = { id:orderId, mp_order_id:"ORDTSTABC", mp_version:"1", total_clp:10000, status:"awaiting_payment", stock_reserved:true, approved_at:"2026-12-17T10:00:00Z" };
const rejectionRemote = mpResponse.parse({ id:"ORDTSTABC", external_reference:orderId, status:"failed", status_detail:"failed", total_amount:"10000", total_paid_amount:"0", currency:"CLP", created_date:"2026-12-17T10:05:00.000Z", version:2 });
test("una tarjeta rechazada que admite reintento sigue esperando pago, no en verificación", () => {
  const now = Date.parse("2026-12-17T11:00:00Z");
  assert.equal(classifyRemote(rejectionLocal,{...rejectionRemote,status:"action_required",status_detail:"waiting_retry"},now),"awaiting_payment");
  assert.equal(classifyRemote({...rejectionLocal,status:"pending"},{...rejectionRemote,status:"action_required",status_detail:"waiting_retry"},now),"awaiting_payment");
  assert.equal(classifyRemote(rejectionLocal,{...rejectionRemote,status:"processing",status_detail:"in_process"},now),"pending");
});
test("un pago fallido solo se cancela cuando el enlace de 24 horas ya venció y no hay cobro", () => {
  assert.equal(classifyRemote(rejectionLocal,rejectionRemote,Date.parse("2026-12-18T10:30:00Z")),"awaiting_payment");
  const later = Date.parse("2026-12-18T11:06:00Z");
  assert.equal(classifyRemote(rejectionLocal,rejectionRemote,later),"cancelled");
  assert.equal(classifyRemote(rejectionLocal,{...rejectionRemote,total_paid_amount:10000},later),"review");
  assert.equal(classifyRemote(rejectionLocal,{...rejectionRemote,status:"processing"},later),"pending");
});
test("sin fecha de creación remota se espera el plazo máximo posible desde la aprobación", () => {
  assert.equal(linkExpired("2026-12-17T10:00:00Z",undefined,Date.parse("2026-12-19T10:30:00Z")),false);
  assert.equal(linkExpired("2026-12-17T10:00:00Z",undefined,Date.parse("2026-12-19T11:00:00Z")),true);
  assert.equal(linkExpired("2026-12-17T10:00:00Z","fecha inválida",Date.parse("2026-12-18T20:00:00Z")),false);
  assert.equal(linkExpired(null,undefined,Date.parse("2027-12-19T11:00:00Z")),false);
});
test("el cliente ve un pago rechazado como tal y no como una espera", () => {
  for (const mp_status of ["failed:failed","failed:rejected_by_issuer","action_required:waiting_retry"]) {
    assert.equal(paymentRejected({status:"awaiting_payment",mp_status}),true);
    assert.equal(orderTitle({status:"awaiting_payment",mp_status}),"Pago rechazado");
  }
  assert.equal(orderTitle({status:"awaiting_payment",mp_status:"created:created"}),"Esperando pago");
  assert.equal(orderTitle({status:"cancelled",mp_status:"failed:failed"}),"Pedido cancelado / pago no completado");
  assert.equal(orderTitle({status:"pending",mp_status:"processing:in_process"}),"Pago en verificación");
});
test("un pedido ya reembolsado no muestra una cancelación en curso", () => {
  const order = {status:"awaiting_payment",cancellation_requested_at:"2026-12-17T10:00:00Z",stock_reserved:true,fulfilled_at:null};
  assert.equal(cancellationInProgress(order),true);
  assert.equal(cancellationInProgress({...order,status:"refunded"}),false);
  assert.equal(cancellationInProgress({...order,cancellation_requested_at:null}),false);
  assert.equal(cancellationInProgress({...order,stock_reserved:false}),false);
});
test("todos los asuntos de correo identifican el número corto del pedido", () => {
  const number = orderId.slice(0,8).toUpperCase();
  for (const kind of ["request","approval_pending","approved","declined","cancelled","receipt"] as const)
    assert.ok(orderEmail(kind,emailOrder,"https://www.mercadopago.cl/checkout?x=1").subject.includes(number),kind);
  for (const kind of ["cancel-request","cancel-admin","cancel-denied","cancel-confirmed","refund-started","refund-confirmed"] as const)
    assert.ok(lifecycleEmail(kind,emailOrder).subject.includes(number),kind);
});

test("un pago rechazado vigente ofrece reintentar y uno vencido ya no", () => {
  const now = Date.parse("2026-12-17T12:00:00Z");
  const order: OrderStatusInput = {status:"awaiting_payment",mp_status:"action_required:waiting_retry",fulfilled_at:null,customer_cancel_requested_at:null,customer_cancel_denied_at:null,cancellation_requested_at:null,refund_started_at:null,payment_create_started_at:"2026-12-17T10:00:00Z",approved_at:"2026-12-17T10:00:00Z",paid_at:null,stock_reserved:true,mp_checkout_url:"https://www.mercadopago.cl/checkout/v1/mock",decision_sent_at:"2026-12-17T10:00:00Z",mp_order_id:"ORDTST"};
  const view = orderStatusView(order,now);
  assert.equal(view.title,"Pago rechazado");
  assert.equal(view.group,"accion");
  assert.equal(view.paymentUrl,order.mp_checkout_url);
  assert.equal(orderStatusView(order,now+86400000).title,"Enlace de pago vencido");
  assert.equal(orderStatusView({...order,mp_status:"created:created"},now).title,"Pedido aprobado · listo para pagar");
  assert.equal(orderStatusView({...order,cancellation_requested_at:"2026-12-17T11:00:00Z"},now).title,"Cancelación en revisión");
});
