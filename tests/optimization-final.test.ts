import assert from "node:assert/strict";
import { test } from "node:test";
import type { PoolClient } from "pg";
import { makeQuoteLoader, quoteDebounceMs, quoteReuseMs, type QuoteResponse } from "../lib/cart-quote-loader";
import { readQuoteRows, quoteCart } from "../lib/data/shop-quote";
import { getPublicEventOccurrence } from "../lib/events/data";
import { decodeSalesReport, reportSale, salesReportSql } from "../lib/data/pos-report";
import { salesScopeValues } from "../lib/data/pos-sales-sql";
import { restockSql } from "../lib/data/restock";
import { parsePosFilter, summarizePosSales, type PosSale } from "../lib/pos";
import { summarizeMargin } from "../lib/margin";
import { cartSchema, type CartItem } from "../lib/shop";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
const items: CartItem[] = Array.from({length:30}, (_,i) => ({ type: i<15 ? "product" : "pokemon-single", id:id(i), quantity:1 }));

test("quote: 30 mixed items use one read and approval locks only two ordered batches", async () => {
  const calls: { sql:string; values:unknown[] }[] = [];
  const client = { query: async (sql:string, values:unknown[]) => { calls.push({sql,values}); return {rows:[]}; } } as unknown as PoolClient;
  await readQuoteRows(client,items);
  assert.equal(calls.length,1); assert.match(calls[0].sql,/UNION ALL/); assert.doesNotMatch(calls[0].sql,/FOR UPDATE/);
  assert.deepEqual(calls[0].values.map(value => (value as string[]).length),[15,15]);
  calls.length=0; await readQuoteRows(client,items,true);
  assert.equal(calls.length,2); assert.match(calls[0].sql,/pdh_pokemon_singles[\s\S]*ORDER BY id FOR UPDATE/); assert.match(calls[1].sql,/pdh_products[\s\S]*ORDER BY id FOR UPDATE/);
});

test("quote: retains item order, live price, stock errors and missing products under reader role", async () => {
  const state=globalThis as typeof globalThis & {pdhPool?:unknown}; const before=state.pdhPool;
  const calls:string[]=[];
  state.pdhPool={connect:async()=>({query:async(sql:string)=>{calls.push(sql);return {rows:sql.includes("UNION ALL") ? [
    {type:"product",id:id(1),name:"Juego",price_clp:1000,stock:1,availability:"disponible",image_url:null},
    {type:"pokemon-single",id:id(2),name:"Carta",price_clp:500,stock:5,availability:"disponible",image_url:null,set_name:"Set",collector_number:"1",condition:"NM",language:"es",variant:"Normal"},
  ]:[]};},release(){}})};
  try {
    const quote=await quoteCart([{type:"pokemon-single",id:id(2),quantity:2},{type:"product",id:id(1),quantity:2},{type:"product",id:id(3),quantity:1}]);
    assert.deepEqual(quote.lines.map(l=>l.id),[id(2),id(1)]); assert.equal(quote.total,3000); assert.equal(quote.issues.length,2);
    assert.equal(quote.products?.length,3); assert.equal(calls.length,4); assert.equal(calls[1],"SET LOCAL ROLE pdh_reader");
  } finally {state.pdhPool=before;}
});

test("quote loader coalesces active requests and reuses only a short drawer estimate; checkout and refresh revalidate", async () => {
  let calls=0,time=100;
  const response:QuoteResponse={quote:{lines:[],issues:[],total:100},enabled:true,account:{name:"Test",email:"test@example.invalid"}};
  const loader=makeQuoteLoader(async()=>{calls++;return response;},()=>time);
  const a=loader.load("cart"), b=loader.load("cart");assert.equal(a,b);assert.equal(await a,response);assert.equal(calls,1);
  assert.equal(loader.display()?.account,null);assert.equal((await loader.load("cart",true)).account,null);assert.equal(calls,1);
  await loader.load("cart");assert.equal(calls,2);
  time+=quoteReuseMs;await loader.load("cart",true);assert.equal(calls,3);
  assert.ok(quoteDebounceMs>150);
});

test("quote loader does not publish an old response or cache a failure", async () => {
  const resolve:Record<string,(value:QuoteResponse)=>void>={};
  const value=(total:number):QuoteResponse=>({quote:{lines:[],issues:[],total},enabled:true,account:null});
  const signals:Record<string,AbortSignal>={};
  const loader=makeQuoteLoader((key,signal)=>{signals[key]=signal;return key==="bad"?Promise.reject(new Error("bad")):new Promise(r=>resolve[key]=r);});
  const old=loader.load("old"), latest=loader.load("new");assert.equal(signals.old.aborted,true);resolve.new(value(2));await latest;resolve.old(value(1));await old;
  assert.equal(loader.display()?.quote.total,2);await assert.rejects(loader.load("bad"));await assert.rejects(loader.load("bad"));
  assert.equal(loader.display()?.quote.total,2);
});

test("public event occurrence uses one joined query and returns no deleted occurrence",async()=>{
  const state=globalThis as typeof globalThis & {pdhPool?:unknown};const before=state.pdhPool;const calls:string[]=[];
  const event={id:id(1),starts_at:"2026-12-20T15:00:00Z",ends_at:"2026-12-20T16:00:00Z",status:"published",recurrence_days:null};
  state.pdhPool={connect:async()=>({query:async(sql:string)=>{calls.push(sql);return {rows:sql.includes("LEFT JOIN")?[{event,exception:{deleted:true}}]:[]};},release(){}})};
  try {assert.equal(await getPublicEventOccurrence(id(1),"2026-12-20"),null);assert.equal(calls.length,4);assert.equal(calls[1],"SET LOCAL ROLE pdh_reader");}
  finally{state.pdhPool=before;}
});

test("aggregate report maps totals, zero days, split payments and margins without requiring receipts",()=>{
  const filter=parsePosFilter({desde:"2026-12-19",hasta:"2026-12-21"});
  const sale:PosSale={id:id(1),number:1,created_at:"2026-12-20T15:00:00Z",seller_name:"",channel:"tienda",items:[{type:"product",id:id(2),name:"Juego",quantity:2,unit_price_clp:500,stock_taken:2}],subtotal_clp:1000,discount_clp:100,total_clp:900,payment_method:"efectivo",payments:[{method:"efectivo",amount:500},{method:"debito",amount:400}],receipt_number:"",note:"",status:"completed",voided_at:null,void_reason:""};
  const expected=summarizePosSales([sale],filter.from,filter.to), margin=summarizeMargin([sale],new Map([[id(2),[{from:"2026-12-21T00:00:00Z",cost:200}]]]));
  const {series,channels,products,payments,units,bucket:_,average:__,...totals}=expected;
  void _;void __;
  const row={totals:{...totals,sale_count:1},margin:{revenue:margin.revenue,cost:margin.cost,profit:margin.profit,unknown:margin.unknown},has_costs:true,units,
    products:products.map(p=>({...p,...margin.products.get(p.key)!,known:true})),payments,channels:[{channel:"tienda" as const,...channels.tienda}],series:series.filter(p=>p.count).map(({key,total,count})=>({key,total,count})),details:[]};
  const report=decodeSalesReport(row,filter);assert.deepEqual(report.summary,expected);assert.deepEqual(report.margin,margin);assert.equal(report.saleCount,1);assert.deepEqual(report.sales,[]);
  assert.match(salesReportSql,/LIMIT \$14::int OFFSET \$15::int/);assert.match(restockSql,/sum\(quantity\)/);
});

test("report filters keep local/online channel and split payment semantics; detailed CSV normalizes online rows",()=>{
  const base=parsePosFilter({desde:"2026-12-19",hasta:"2026-12-21"});
  assert.deepEqual(salesScopeValues({...base,payment:"mercadopago"}).slice(-2),[false,true]);
  assert.deepEqual(salesScopeValues({...base,seller:"Vendedor"}).slice(-2),[true,false]);
  const row=reportSale({id:id(1),order_id:id(1),channel:"online",number:"0",subtotal_clp:"1000",discount_clp:0,total_clp:"1000",created_at:"2026-12-20T15:00:00+00:00",items:[{type:"product",id:id(2),quantity:1,name:"Juego",unitPrice:1000}]});
  assert.equal(row.total_clp,1000);assert.equal(row.items[0].unit_price_clp,1000);assert.equal(row.order_id,id(1));
});

test("quote rejects duplicate UUIDs regardless of casing",()=>{
  const uuid="aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  assert.equal(cartSchema.safeParse([{type:"product",id:uuid,quantity:1},{type:"product",id:uuid.toUpperCase(),quantity:1}]).success,false);
});
