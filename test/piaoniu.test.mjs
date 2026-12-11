import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { DatabaseSync } from 'node:sqlite';
const read=(p)=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const worker=(await import('data:text/javascript;base64,'+Buffer.from(read('public/_worker.js')).toString('base64'))).default;
const host='https://eason-moretickets-dashboard.pages.dev';
const d='2026-12-23', slot='2026-12-10T02:51:00.000Z', obs='2026-12-10T02:51:30.000Z';
function bind(db){return{prepare(sql){assert.match(sql,/^(?:SELECT|WITH)\b/i);return{bind(...p){return{all:async()=>({results:db.prepare(sql).all(...p)})};}};},batch:q=>Promise.all(q.map(x=>x.all()))};}
function fixture(){
 const db=new DatabaseSync(':memory:');
 db.exec(read('migrations/0001_history.sql')+read('migrations/0002_detailed.sql'));
 db.exec('CREATE TABLE piaoniu_price_observations (show_date TEXT, quantity INTEGER, observed_at TEXT, cny_cents INTEGER, fx_date TEXT, eur_cny REAL, eur_hkd REAL, face_hkd INTEGER, PRIMARY KEY(show_date,quantity,observed_at))');
 db.exec(read('migrations/0007_piaoniu_corrections.sql'));
 const put=db.prepare('INSERT INTO piaoniu_price_observations (show_date,quantity,observed_at,cny_cents,fx_date,eur_cny,eur_hkd) VALUES (?,?,?,?,?,?,?)');
 put.run(d,1,'2026-12-10T02:20:00.000Z',280000,'2026-12-09',7.2617,8.5164);
 put.run(d,1,'2026-12-10T03:11:44.566Z',308000,'2026-12-09',7.2617,8.5164);
 put.run(d,2,'2026-12-10T03:11:44.870Z',328500,'2026-12-09',7.2617,8.5164);
 put.run('2026-12-24',1,'2026-12-10T03:11:00.000Z',440000,'2026-12-09',7.2617,8.5164);
 db.exec("UPDATE piaoniu_price_observations SET face_hkd=CASE WHEN quantity=1 THEN 980 ELSE 1280 END");
 const row={showDate:d,scheduledFor:slot,observedAt:obs,source:'https://www.moretickets.com/pick-seat?sessionId=fixture',quantity:1,currency:'HKD',listingCount:1,cheapestVisible:5500,complete:true,listings:[{section:'Stalls A',seat:'Seat1',seller:'Fixture',price:5500,ticketType:'Physical Ticket'}]};
 db.prepare('INSERT INTO detailed_observations VALUES (?,?,?,?)').run(d,slot,obs,JSON.stringify(row));
 return {DB:bind(db)};
}
async function req(path,env,method='GET'){return worker.fetch(new Request(host+path,{method}),env);}
test('Piaoniu quotes preserve RMB and convert per ticket, without changing MoreTickets listings',async(t)=>{
 t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-10T03:20:00.000Z')});
 const x=await (await req('/api/show-detail?date='+d,fixture())).json();
 assert.deepEqual(x.piaoniuPrices.map(o=>[o.source,o.quantity,o.cnyCents,o.estimatedHkd,o.fxDate]),[['piaoniu',1,308000,3612,'2026-12-09'],['piaoniu',2,328500,3853,'2026-12-09']]);
 assert.deepEqual(x.allListings.map(c=>c.price),[5500]);
 assert.equal(x.current.cheapestVisible,5500);
});
test('historical rows do not borrow a future observed quote or another date',async()=>{
 const j=await (await req('/api/show-detail?date='+d+'&slot='+encodeURIComponent(slot),fixture())).json();
 assert.deepEqual(j.piaoniuPrices.map(x=>[x.quantity,x.cnyCents]),[[1,280000]]);
});
test('the existing listings table renders a source row and public write stays disabled',async()=>{
 const env=fixture(),html=await (await req('/',env)).text();
 assert.match(html,/票牛/);assert.match(html,/隨機 \(.*priceExact/);assert.match(html,/data-source="piaoniu"/);
 assert.match(html,/不保證連座/);assert.doesNotMatch(html,/id="piaoniuSection"/);
 assert.equal((await req('/api/piaoniu',env,'POST')).status,405);
});
test('the D1 migration permits idempotence and rejects invalid quotes and later FX observations',()=>{
 const db=new DatabaseSync(':memory:');db.exec(read('migrations/0004_piaoniu.sql'));
 const put=db.prepare('INSERT OR IGNORE INTO piaoniu_price_observations VALUES (?,?,?,?,?,?,?)');
 const p=[d,1,'2026-12-10T03:11:44.566Z',308000,'2026-12-09',7.2617,8.5164];
 assert.equal(put.run(...p).changes,1);assert.equal(put.run(...p).changes,0);
 assert.equal(put.run(d,3,p[2],308000,p[4],7.2617,8.5164).changes,0);
 assert.equal(put.run(d,2,p[2],0,p[4],7.2617,8.5164).changes,0);
 assert.equal(put.run(d,2,p[2],308000,'2026-12-11',7.2617,8.5164).changes,0);
 assert.equal(put.run(d,2,'2026-12-23T12:00:00.000Z',308000,p[4],7.2617,8.5164).changes,0);
});
test('Piaoniu appears in the notes column of the existing live listings table',async()=>{
 const text=await (await req('/',fixture())).text();
 assert.ok(text.includes('<td style="color:var(--text-secondary)">票牛</td>'));
});
test('each compared quote uses the normal one-price cell and random seating with no RMB markup',async()=>{
 const html=await(await req('/',fixture())).text();
 const main=html.match(/  function piaoniuQuoteEntries\([\s\S]*?(?=\n  function renderTabs\()/)?.[0];
 assert.ok(main,'the quote row builder is present');
 const fn=vm.runInNewContext(main+'\n ((quotes, quantity, inSnapshot) => piaoniuQuoteEntries(quotes, quantity).map(q => renderPiaoniuRow(q, inSnapshot)).join(""))',{
   esc:s=>String(s??''),priceExact:n=>'HK$'+n.toLocaleString('en-HK'),fmtFullTime:x=>String(x||'')
 });
 const quotes=[{quantity:1,estimatedHkd:3612,cnyCents:308000,fxDate:'2026-12-09'},{quantity:2,estimatedHkd:3853,cnyCents:328500,fxDate:'2026-12-09'}];
 const a=fn(quotes,0,false);
 assert.equal((a.match(/<tr data-source="piaoniu">/g)||[]).length,2);
 assert.equal((a.match(/<td>隨機<\/td><td>—<\/td>/g)||[]).length,2);
 assert.match(a,/HK\$3,612/);assert.match(a,/HK\$3,853/);
 assert.doesNotMatch(a,/¥|RMB|人民幣|3080|3285/);
 assert.equal((fn([{...quotes[0]},{...quotes[0],quantity:2}],0,false).match(/<tr data-source="piaoniu">/g)||[]).length,1);
 assert.doesNotMatch(fn(quotes,1,false),/3,853/);
 assert.match(fn(quotes,2,false),/2 張不保證連座/);
 assert.equal((a.match(/>票牛<\/td>/g)||[]).length,2);
});
test('Piaoniu prices take their place in either normal price sort rather than always at the end',async()=>{
 const html=await(await req('/',fixture())).text();
 const block=html.match(/  function piaoniuQuoteEntries\([\s\S]*?(?=\n  function renderTabs\()/)?.[0];
 assert.ok(block,'Piaoniu entries and comparator are present');
 const {piaoniuQuoteEntries,sortTicketRows}=vm.runInNewContext(block+'\n({piaoniuQuoteEntries,sortTicketRows})');
 const quotes=piaoniuQuoteEntries([{quantity:1,estimatedHkd:3612,cnyCents:308000},{quantity:2,estimatedHkd:3853,cnyCents:328500}],0);
 const merged=[{price:3900},{price:3500},{price:3800}].concat(quotes);
 assert.equal(Array.from(sortTicketRows(merged,'price-asc'),c=>c.price).join(','),'3500,3612,3800,3853,3900');
 assert.equal(Array.from(sortTicketRows(merged,'price-desc'),c=>c.price).join(','),'3900,3853,3800,3612,3500');
 assert.match(html,/sortTicketRows\(filtered\.concat\(piaoniuEntries\), state\.listingSort\)/);
});
test('dashboard starting prices and trends choose the lowest eligible observed HKD quote across marketplaces',async(t)=>{
 t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-10T04:00:00.000Z')});
 const env=fixtureWithOverview();
 const series=await (await req('/api/series?date='+d+'&days=all',env)).json();
 assert.ok(series.points.length>=4);
 assert.ok(series.points.some(p=>p.source==='piaoniu'&&p.price===3612));
 assert.deepEqual([series.points.at(-1).source,series.points.at(-1).price],['moretickets',3000]);
 const o=await (await req('/api/shows',env)).json();
 assert.equal(o.latest[d].price,3000);
 assert.deepEqual([o.latest['2026-12-24'].source,o.latest['2026-12-24'].price],['piaoniu',5160]);
 assert.equal(o.stats24h[d].close,3000);
});
function fixtureWithOverview(){
 const db0=fixture().DB;
 const db=new DatabaseSync(':memory:');db.exec(read('migrations/0001_history.sql'));
 db.prepare('INSERT INTO observations VALUES (?,?)').run('2026-12-10T03:10:00.000Z',JSON.stringify({[d]:5000}));
 db.prepare('INSERT INTO observations VALUES (?,?)').run('2026-12-10T03:15:00.000Z',JSON.stringify({[d]:3000}));
 const mt=bind(db);
 return {DB:{prepare(sql){return (/\bFROM observations\b/i.test(sql)?mt:db0).prepare(sql);},batch:p=>Promise.all(p.map(x=>x.all()))}};
}
test('random-seat rows show the actual HKD face tier without relabeling the sale price',async(t)=>{
 t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-10T03:20:00.000Z')});
 const env=fixture(); const detail=await(await req('/api/show-detail?date='+d,env)).json();
 assert.deepEqual(detail.piaoniuPrices.map(x=>[x.quantity,x.faceHkd]),[[1,980],[2,1280]]);
 const html=await(await req('/',env)).text();
 const main=html.match(/  function piaoniuQuoteEntries\([\s\S]*?(?=\n  function renderTabs\()/)?.[0];
 const fn=vm.runInNewContext(main+'\n ((quotes, quantity, inSnapshot) => piaoniuQuoteEntries(quotes, quantity).map(q => renderPiaoniuRow(q, inSnapshot)).join(""))',{esc:x=>String(x??''),priceExact:x=>'HK$'+x.toLocaleString('en-HK'),fmtFullTime:x=>String(x||'')});
 const h=fn(detail.piaoniuPrices,0,false);
 assert.match(h,/<td>隨機 \(HK\$980\)<\/td>/);
 assert.match(h,/<td>隨機 \(HK\$1,280\)<\/td>/);
 assert.match(h,/HK\$3,612/);
 const distinct=fn([{quantity:1,cnyCents:300000,estimatedHkd:3518,faceHkd:980},{quantity:2,cnyCents:300000,estimatedHkd:3518,faceHkd:1280}],0,false);
 assert.equal((distinct.match(/<tr data-source="piaoniu">/g)||[]).length,2);
});
