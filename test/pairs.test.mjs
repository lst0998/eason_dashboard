import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
const read=(p)=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const code=read('public/_worker.js');
const worker=(await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))).default;
const url='https://eason-moretickets-dashboard.pages.dev';
const day='2026-12-12', slot='2026-12-08T08:30:00.000Z', observed='2026-12-08T08:30:02.000Z',old='2026-12-08T05:00:00.000Z';
const listing={price:3600,section:'Gallery（Row AA-HH） FF',seat:'Seat25-26',ticketType:'Physical Ticket',seller:'fixture@example.com',id:'',delivery:'On the Event Day',flags:'Best Price'};
const source='https://www.moretickets.com/pick-seat?sessionId=fixture';
const record={showDate:day,scheduledFor:slot,observedAt:observed,source,quantity:2,adjacent:true,currency:'HKD',listingCount:1,listings:[listing],complete:true};
function mock(db){return{prepare:sql=>{assert.match(sql,/^SELECT/i);return{bind:(...params)=>({all:async()=>({results:db.prepare(sql).all(...params)})})};},batch:async q=>Promise.all(q.map(s=>s.all()))};}
function pairEnv(){
 const db=new DatabaseSync(':memory:');db.exec(read('pairs-migrations/0001_pairs.sql'));
 db.prepare('INSERT INTO pair_observations VALUES (?,?,?,?)').run(day,slot,observed,JSON.stringify(record));
 return {db,env:{DB:{},PAIRS_DB:mock(db)}};
}
const load=(p,env,method='GET')=>worker.fetch(new Request(url+p,{method}),env);
test('public explorer links to pairs', async()=>{const r=await load('/',{DB:{}});assert.equal(r.status,200);assert.match(await r.text(),/href="\/pairs"/);});
test('pair index shows all 26 dates and the exact per-ticket amount',async()=>{
 const {env}=pairEnv(), r=await load('/pairs',env);const h=await r.text();assert.equal(r.status,200);assert.match(h,/1 \/ 26 場已查/);assert.match(h,/26/);assert.match(h,/HK\$3,600/);assert.doesNotMatch(h,/HK\$7,200/);assert.match(h,/2 張相連座位/);assert.equal([...h.matchAll(/data-show-date="/g)].length,26);
});
test('pair history links to complete pair captures, strips contact-like fields',async()=>{
 const {env}=pairEnv();const r=await load('/pairs/'+day,env);assert.equal(r.status,200);assert.match(await r.text(),new RegExp(encodeURIComponent(slot)));
 const snap=await load('/pairs/'+day+'/snapshot/'+encodeURIComponent(slot),env);const text=await snap.text();assert.equal(snap.status,200);assert.match(text,/25-26 號/);assert.match(text,/HK\$3,600/);assert.doesNotMatch(text,/HK\$7,200/);assert.doesNotMatch(text,/fixture@example/);
});
test('records with no listings are kept distinct from missed checks and no public POST is allowed',async()=>{
 const {db,env}=pairEnv();const none='2026-12-13';const o={...record,showDate:none,listingCount:0,listings:[]};
 db.prepare('INSERT INTO pair_observations VALUES (?,?,?,?)').run(none,slot,observed,JSON.stringify(o));
 const r=await load('/pairs/'+none+'/snapshot/'+encodeURIComponent(slot),env);
 assert.match(await r.text(),/未見連位門票/);
 assert.equal((await load('/pairs',env,'POST')).status,405);
 assert.equal((await load('/pairs/'+day+'/snapshot/nope',env)).status,404);
 const missing=await load('/pairs/2026-12-16',env);assert.match(await missing.text(),/尚未有連位快照/);
});
test('pair database refuses pre-cutoff observations',()=>{
 const {db}=pairEnv();db.prepare('INSERT INTO pair_observations VALUES (?,?,?,?)').run(day,old,'2026-12-08T04:59:59.999Z','{}');
 assert.equal(db.prepare('SELECT count(*) AS n FROM pair_observations').get().n,1);
});
test('single view marks offers missing from a fresh complete pair view',async()=>{
 const {db,env}=pairEnv(), singles = new DatabaseSync(':memory:');
 for(const name of ['0001_history.sql','0002_detailed.sql'])singles.exec(read('migrations/'+name));
 const candidate={...listing,id:'only-single',seat:'Seat1',section:'Stalls（Row A-S） O'};
 const both={...listing,id:'same'};
 const ambiguous={...candidate,id:'',section:'HKD 1280',seat:'Random'};
 db.prepare('UPDATE pair_observations SET data=? WHERE show_date=?').run(JSON.stringify({...record,listings:[both]}),day);
 singles.prepare('INSERT INTO detailed_observations VALUES (?,?,?,?)').run(day,slot,observed,JSON.stringify({...record,quantity:1,listingCount:3,listings:[candidate,both,ambiguous],cheapestVisible:3600}));
 env.DB=mock(singles);
 const result=await (await load('/api/show-detail?date='+day,env)).json();
 assert.equal(result.pairs.listingCount, 1);
 assert.deepEqual(result.current.listings.map(x=>!!x.singleOnly),[true,false,true]);
 db.prepare('UPDATE pair_observations SET data=? WHERE show_date=?').run(JSON.stringify({...record,observedAt:'2026-12-08T07:45:00.000Z',listings:[both]}),day);
 const stale=await (await load('/api/show-detail?date='+day,env)).json();
 assert.ok(stale.current.listings.every(x=>!x.singleOnly));
 const h=await (await load('/',env)).text();
 assert.ok(h.includes('single-only-row')&&h.includes('data-qty'));
});
test('All tickets is the default list and shared offers appear once without inventing overlap',async()=>{
 const {db,env}=pairEnv(), singles=new DatabaseSync(':memory:');
 for(const name of ['0001_history.sql','0002_detailed.sql'])singles.exec(read('migrations/'+name));
 const shared={...listing,id:'shared',seat:'Seat11-12',seller:'Sample'};
 const exact={...listing,id:'',seat:'Seat14-15',seller:''};
 const indistinguishable={...exact,seat:'Random',section:'HKD 1280'};
 const onlySingle={...exact,seat:'Seat3',section:'Stalls（Row A-S） O'};
 const onlyPair={...exact,seat:'Seat19-20',price:4100};
 const sing=[shared,exact,indistinguishable,indistinguishable,onlySingle];
 const pairs=[{...shared,price:3900},exact,indistinguishable,onlyPair];
 singles.prepare('INSERT INTO detailed_observations VALUES (?,?,?,?)').run(day,slot,observed,JSON.stringify({...record,quantity:1,listingCount:sing.length,listings:sing,cheapestVisible:3600}));
 db.prepare('UPDATE pair_observations SET data=? WHERE show_date=?').run(JSON.stringify({...record,listingCount:pairs.length,listings:pairs}),day);
 env.DB=mock(singles);
 const {allListings}=await (await load('/api/show-detail?date='+day,env)).json();
 assert.equal(allListings.length,5);
 assert.equal(allListings.find(x=>x.seat==='Seat3').singleOnly,true);
 const both=allListings.find(x=>x.id==='shared');
 assert.deepEqual([both.singleCount,both.pairCount,both.singlePrice,both.pairPrice,both.mergeKind],[1,1,3600,3900,'id']);
 const details=allListings.find(x=>x.seat==='Seat14-15');
 assert.deepEqual([details.singleCount,details.pairCount,details.mergeKind],[1,1,'details']);
 const group=allListings.find(x=>x.seat==='Random');
 assert.deepEqual([group.singleCount,group.pairCount,group.mergeKind,group.singleOnly],[2,1,'group',false]);
 const h=await (await load('/',env)).text();
 assert.ok(h.includes('listingQuantity: 0')&&h.includes('全部門票'));
});
test('single-ticket rows use an amber class and plain Notes text, without a badge',async()=>{
 const {env}=pairEnv();
 const html=await (await load('/',env)).text();
 assert.ok(html.includes('single-only-row')&&html.includes("'單張'"));
 assert.ok(html.includes('esc(localTicketText(rowNotes ||'));
 assert.ok(!html.includes('single-only-badge')&&!html.includes('Seen in 1-ticket view'));
});
test('the explorer price cell is one plain per-ticket amount in every quantity view',async()=>{
 const {env}=pairEnv(), html=await (await load('/',env)).text();
 assert.ok(html.includes('<th class="num-right">票價</th>'));
 assert.ok(html.includes('港幣每張票價，未計結帳費用。'));
 assert.ok(!html.includes(' for 1')&&!html.includes('priceExact(2 * item.'));
});
test('all dashboard HTML routes use the warm beige theme and Hong Kong Traditional Chinese',async()=>{
 const {env}=pairEnv();
 const emptyDb=new DatabaseSync(':memory:');
 for(const file of ['0001_history.sql','0002_detailed.sql'])emptyDb.exec(read('migrations/'+file));
 env.DB=mock(emptyDb);
 for(const route of ['/', '/detailed', '/detailed/'+day, '/pairs', '/pairs/'+day, '/pairs/'+day+'/snapshot/'+encodeURIComponent(slot)]) {
   const r=await load(route,env);const h=await r.text();
   assert.equal(r.status,200,route);
   assert.ok(h.includes('<html lang="zh-HK">'),route+' language');
   assert.ok(h.includes('--bg: #f5efe5') && h.includes('color-scheme: light'),route+' theme');
   assert.ok(!h.includes('radial-gradient('),route+' no gradients');
   assert.ok(h.includes('場次一覽')||h.includes('連位紀錄'),route+' navigation');
 }
});

test('snapshot quantity selector keeps the two histories separate and opens an exact pair snapshot', async()=>{
 const {db,env}=pairEnv(), singles=new DatabaseSync(':memory:');
 for(const name of ['0001_history.sql','0002_detailed.sql'])singles.exec(read('migrations/'+name));
 const pairCard={...listing,seller:'',id:'gallery-pair',section:'Gallery（Row A-L） C',seat:'Seat14-15',price:6500};
 const pair={...record,listings:[pairCard],cheapestVisible:6500};
 db.prepare('UPDATE pair_observations SET data=? WHERE show_date=?').run(JSON.stringify(pair),day);
 const pairSlot='2026-12-08T09:00:00.000Z', pairAt='2026-12-08T09:00:02.000Z';
 const pairLatest={...pair,scheduledFor:pairSlot,observedAt:pairAt,cheapestVisible:7000,listings:[{...pairCard,price:7000}]};
 db.prepare('INSERT INTO pair_observations VALUES (?,?,?,?)').run(day,pairSlot,pairAt,JSON.stringify(pairLatest));
 const single={...record,quantity:1,listingCount:1,listings:[{...listing,price:7500}],cheapestVisible:7500};
 singles.prepare('INSERT INTO detailed_observations VALUES (?,?,?,?)').run(day,slot,observed,JSON.stringify(single));
 env.DB=mock(singles);
 const main=await (await load('/',env)).text();
 assert.match(main,/data-snapshot-qty/);
 const summary=await (await load('/api/show-detail?date='+day,env)).json();
 assert.deepEqual(summary.history.map(x=>x.cheapestVisible),[7500]);
 assert.deepEqual(summary.pairHistory.map(x=>x.cheapestVisible),[7000,6500]);
 assert.equal(summary.pairHistory[0].delta,500);
 const r=await load('/api/show-detail?date='+day+'&quantity=2&slot='+encodeURIComponent(pairSlot),env);
 assert.equal(r.status,200);
 const v=await r.json();
 assert.equal(v.current.quantity,2);
 assert.equal(v.current.cheapestVisible,7000);
 assert.equal(v.previous.cheapestVisible,6500);
 assert.equal(v.diff.changed.length,1);
 assert.equal(v.prevSlot,slot);
 assert.equal(v.nextSlot,null);
 const singleView=await (await load('/api/show-detail?date='+day+'&slot='+encodeURIComponent(slot),env)).json();
 assert.equal(singleView.current.quantity,1);
 assert.equal(singleView.current.cheapestVisible,7500);
 const singleHtml=await (await load('/detailed/'+day+'/snapshot/'+encodeURIComponent(slot),env)).text();
 assert.match(singleHtml,/單張最低價/);
 const pairHtml=await (await load('/pairs/'+day+'/snapshot/'+encodeURIComponent(pairSlot),env)).text();
 assert.match(pairHtml,/連位最低價（每張）/);
});
