const page="<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Eason · MoreTickets Price Watch</title><style>\n:root{color-scheme:dark;--bg:#101320;--card:#1b2032;--line:#353d56;--text:#f3f4fa;--muted:#b0bad2;--accent:#b4a4ff}*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at top,#252047 0,transparent 55%),var(--bg);color:var(--text);font:1rem/1.5 system-ui,sans-serif}main{max-width:1024px;margin:auto;padding:clamp(1rem,4vw,3rem)}header{padding:2rem 0 1.4rem}h1{font-size:clamp(2.25rem,7vw,4rem);line-height:1.04;margin:.25rem 0 .75rem;letter-spacing:-.055em}h2{margin:.2rem 0 .9rem}p{color:var(--muted);margin:.25rem 0 1rem}.eyebrow{font-size:.88rem;letter-spacing:.15em;color:var(--accent);font-weight:750;text-transform:uppercase}.card{background:var(--card);border:1px solid var(--line);border-radius:20px;padding:clamp(1rem,3vw,1.6rem);margin:0 0 1rem}.controls,.metrics{display:flex;flex-wrap:wrap;gap:.8rem 1.1rem}.controls label{flex:1;min-width:min(100%,205px);font-weight:650}select{display:block;width:100%;font:inherit;color:var(--text);background:#111627;border:1px solid #56607b;border-radius:10px;padding:.62rem;margin-top:.35rem}.metrics{margin:1.2rem 0}.metric{flex:1;min-width:95px;background:#13182a;padding:.65rem .8rem;border-radius:12px}.metric small{display:block;color:var(--muted);font-size:.875rem}.metric b{font-size:clamp(1.05rem,3vw,1.4rem);font-variant-numeric:tabular-nums}svg{width:100%;height:245px;display:block;overflow:visible}svg text{fill:var(--muted);font:14px system-ui}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}th,td{padding:.58rem .2rem;border-bottom:1px solid var(--line);text-align:left}th:last-child,td:last-child{text-align:right}a{color:var(--accent)}button{font:inherit;color:var(--accent);background:none;border:0;padding:.1rem 0;text-align:left;cursor:pointer}details{margin-top:1rem}summary{cursor:pointer;color:var(--accent)}footer{font-size:.9rem;color:var(--muted)}.album{overflow-wrap:anywhere}#status{margin-top:.75rem}.down{color:#a4efda}.up{color:#ffbdaf}@media(max-width:500px){header{padding-top:1rem}svg{height:215px}}\n</style></head><body><main><header><div class=\"eyebrow\">Recording Sessions · Hong Kong</div><h1>MoreTickets<br>Price Watch</h1><p>Follow Eason Chan’s starting prices by show and featured album.</p><p><a href=\"/detailed\">Detailed single-ticket prices by section</a></p></header>\n<section class=\"card\" aria-labelledby=\"track\"><h2 id=\"track\">Price trend</h2><div class=\"controls\"><label>Show &amp; featured album<select id=\"date\"></select></label><label>Time range<select id=\"range\"><option value=\"1\">Last 24 hours</option><option value=\"7\">Last 7 days</option><option value=\"all\">All recorded history</option></select></label></div><p id=\"status\" role=\"status\">Loading verified observations…</p><div class=\"metrics\"><div class=\"metric\"><small>Last observed</small><b id=\"latest\">—</b></div><div class=\"metric\"><small>Low in range</small><b id=\"low\">—</b></div><div class=\"metric\"><small>Change in range</small><b id=\"change\">—</b></div></div><svg id=\"chart\" role=\"img\" aria-label=\"Starting price over time\"></svg><details><summary>Recent observations</summary><table><thead><tr><th>Observed at (HKT)</th><th>Starting price</th></tr></thead><tbody id=\"rows\"></tbody></table></details></section>\n<section class=\"card\"><h2>All tracked shows</h2><table><thead><tr><th>Date &amp; album</th><th>Last observed</th></tr></thead><tbody id=\"all\"></tbody></table></section><footer>Prices are advertised “from” amounts in HKD, not checkout totals. Each dot is a verified observation; lines break when checks are more than 20 minutes apart. <a href=\"https://www.moretickets.com/show-detail/easonchan-hongkong-2026-concert?lang=en-US\">Open MoreTickets</a></footer></main>\n<script>\n'use strict';\nconst E=id=>document.getElementById(id), date=E('date'), range=E('range');\nlet albums={},latest={}, points=[];\nconst price=n=>Number.isFinite(n)?'HK$'+n.toLocaleString('en-HK')+'+':'—',tf=new Intl.DateTimeFormat('en-HK',{timeZone:'Asia/Hong_Kong',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}),df=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Hong_Kong',month:'short',day:'numeric',year:'numeric'});\nconst fmt=t=>tf.format(new Date(t));const show=d=>df.format(new Date(d));\nfunction el(tag,str){const n=document.createElement(tag);n.textContent=str;return n}\nfunction row(parent,left,right){const tr=document.createElement('tr'),td=document.createElement('td');if(typeof left==='string')td.textContent=left;else td.append(left);tr.append(td,el('td',right));parent.append(tr)}\nfunction svg(tag,attrs,txt){const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);if(txt)n.textContent=txt;return n}\nfunction draw(){const c=E('chart'),w=Math.max(290,Math.round(c.clientWidth)),h=c.clientHeight,l=66,r=w-12,t=15,b=h-30;c.setAttribute('viewBox','0 0 '+w+' '+h);c.replaceChildren();if(!points.length){c.append(svg('text',{x:l,y:46},'No observations in this range'));return}\nconst p=points.map(o=>o.price),tt=points.map(o=>Date.parse(o.observedAt));let lo=Math.min(...p),hi=Math.max(...p);if(hi===lo){lo-=10;hi+=10}const pad=Math.ceil((hi-lo)*.1);lo-=pad;hi+=pad;const x=i=>tt.length===1?(l+r)/2:l+(tt[i]-tt[0])/(tt.at(-1)-tt[0]||1)*(r-l),y=v=>b-(v-lo)/(hi-lo)*(b-t);\nfor(let i=0;i<=3;i++){const val=Math.round(lo+(hi-lo)*i/3),yy=y(val);c.append(svg('line',{x1:l,x2:r,y1:yy,y2:yy,stroke:'#353d56'}),svg('text',{x:l-6,y:yy+5,'text-anchor':'end'},val.toLocaleString('en-HK')));}\nlet path='';points.forEach((_,i)=>{path+=(i&&tt[i]-tt[i-1]<=1200000?' L':' M')+x(i)+','+y(p[i]);});c.append(svg('path',{d:path,stroke:'#b4a4ff','stroke-width':2.8,fill:'none'}));\nif(points.length<300)points.forEach((o,i)=>{const dot=svg('circle',{cx:x(i),cy:y(p[i]),r:points.length<25?3:1.8,fill:'#c7bbff'});dot.append(svg('title',{},fmt(o.observedAt)+' · '+price(o.price)));c.append(dot);});c.append(svg('text',{x:l,y:h-5},fmt(points[0].observedAt)));if(tt.length>1)c.append(svg('text',{x:r,y:h-5,'text-anchor':'end'},fmt(points.at(-1).observedAt)));c.setAttribute('aria-label',show(date.value)+' from '+price(p[0])+' to '+price(p.at(-1)));}\nasync function load(){const key=date.value+'|'+range.value;E('status').textContent='Loading observations…';try{const res=await fetch('/api/series?date='+encodeURIComponent(date.value)+'&days='+encodeURIComponent(range.value),{cache:'no-store'});if(!res.ok)throw Error();const data=await res.json();if(key!==date.value+'|'+range.value)return;points=data.points;const p=points.map(o=>o.price),last=latest[date.value];E('latest').textContent=price(last?.price);E('low').textContent=price(p.length?Math.min(...p):null);const diff=p.length>1?p.at(-1)-p[0]:null;const c=E('change');c.className=diff<0?'down':diff>0?'up':'';c.textContent=diff===null?'—':(diff<0?'−':diff>0?'+':'')+'HK$'+Math.abs(diff).toLocaleString('en-HK');E('rows').replaceChildren();points.slice(-40).reverse().forEach(o=>row(E('rows'),fmt(o.observedAt),price(o.price)));E('status').textContent=(p.length?p.length+' verified readings':'No readings in this range')+(last?' · Last observed '+fmt(last.observedAt)+' HKT':'');draw()}catch{if(key!==date.value+'|'+range.value)return;points=[];['latest','low','change'].forEach(id=>E(id).textContent='—');E('rows').replaceChildren();E('status').textContent='Could not load the price history. Refresh to retry.';draw()}}\nasync function boot(){try{const r=await fetch('/api/shows',{cache:'no-store'});if(!r.ok)throw Error();({albums,latest}=await r.json());const old=date.value;date.replaceChildren();E('all').replaceChildren();for(const [d,album] of Object.entries(albums)){const opt=el('option',show(d)+' · '+album);opt.value=d;date.append(opt);const button=el('button',show(d)+' · '+album);button.type='button';button.className='album';button.onclick=()=>{date.value=d;E('track').scrollIntoView();load();};row(E('all'),button,price(latest[d]?.price));}date.value=albums[old]?old:'2027-01-28';await load();}catch{E('status').textContent='Could not load the price watch. Refresh to retry.'}}\ndate.onchange=range.onchange=load;window.addEventListener('resize',draw);boot();setInterval(()=>{if(!document.hidden)boot();},60000);\n</script></body></html>\n";
const initial={"albums":{"2026-12-12":"《陳奕迅》","2026-12-13":"《與我常在》","2026-12-16":"《I Had A Great Time!》","2026-12-17":"《The Easy Ride》","2026-12-19":"《H3M》","2026-12-20":"《Taste the Atmosphere》、《Stranger Under My Skin》","2026-12-23":"《不想放手》","2026-12-24":"《4 A Change》、《幸福》、《新生活》","2026-12-26":"《黑・白・灰》","2026-12-27":"《Special Thanks To…》","2027-01-06":"《What’s Going On…?》","2027-01-07":"《認了吧》","2027-01-09":"《Life Continues…》、《Time Flies》","2027-01-10":"《Other Solidays?》","2027-01-23":"《天佑愛人》","2027-01-24":"《Listen To Eason Chan》","2027-01-27":"《Nothing Really Matters》","2027-01-28":"《怎麼樣》","2027-01-30":"《The Line-Up》","2027-01-31":"《Live For Today》","2027-02-12":"《打得火熱》","2027-02-13":"《It’s Me 反正是我》","2027-02-16":"《上五樓的快活》","2027-02-17":"《我的快樂時代》","2027-02-19":"《Shall We Dance? Shall We Talk!》","2027-02-20":"《U87》"},"history":[]};
const responseHeaders={'cache-control':'no-store','x-content-type-options':'nosniff'};
const json=(body,status=200)=>Response.json(body,{status,headers:responseHeaders});
function clean(input){
 if(!input||typeof input.observedAt!=='string'||!input.prices||Array.isArray(input.prices)||typeof input.prices!=='object')return null;
 const t=Date.parse(input.observedAt);
 if(!Number.isFinite(t)||t<Date.parse('2026-12-08T00:00:00Z')||t>Date.now()+300000)return null;
 const pairs=Object.entries(input.prices);
 if(!pairs.length||pairs.some(([d,p])=>!Object.hasOwn(initial.albums,d)||!Number.isSafeInteger(p)||p<1||p>1000000))return null;
 return {observedAt:new Date(t).toISOString(),prices:Object.fromEntries(pairs)};
}
function merge(rows){const combined=new Map(initial.history.map(o=>[o.observedAt,o]));for(const v of rows){let p;try{p=JSON.parse(v.prices)}catch{continue}combined.set(v.observed_at,{observedAt:v.observed_at,prices:p});}return [...combined.values()].sort((a,b)=>a.observedAt.localeCompare(b.observedAt))}
const app={async fetch(req,env){
 const u=new URL(req.url);
 try {
 if(req.method==='GET'&&u.pathname==='/detailed')return await detailPage(env);
 if(req.method==='GET'&&u.pathname.startsWith('/detailed/'))return await detailHistory(env,u.pathname);
 if(req.method==='POST'&&u.pathname==='/api/detailed-observations')return await saveDetails(req,env,u);
 if(req.method==='GET'&&u.pathname==='/')return new Response(page,{headers:{...responseHeaders,'content-type':'text/html; charset=utf-8','referrer-policy':'same-origin','x-frame-options':'SAMEORIGIN'}});
 if(req.method==='POST'&&u.pathname==='/api/observations'){
  if(req.headers.get('origin')&&req.headers.get('origin')!==u.origin)return json({error:'Unexpected origin'},403);
  if(!req.headers.get('content-type')?.startsWith('application/json'))return json({error:'Expected JSON'},415);
  const body=await req.text();if(body.length>100000)return json({error:'Batch too large'},413);
  let parsed;try{parsed=JSON.parse(body)}catch{return json({error:'Malformed JSON'},400)}
  const list=(Array.isArray(parsed)?parsed:[parsed]).map(clean);
  if(!list.length||list.length>200||list.some(x=>!x))return json({error:'Invalid observation batch'},400);
  const results=await env.DB.batch(list.map(o=>env.DB.prepare('INSERT OR IGNORE INTO observations (observed_at,prices) VALUES (?,?)').bind(o.observedAt,JSON.stringify(o.prices))));
  return json({received:list.length,inserted:results.reduce((a,o)=>a+(o.meta?.changes||0),0)});
 }
 if(req.method==='GET'&&u.pathname==='/api/shows'){
  const latest={};
  for(const o of initial.history)for(const [d,price] of Object.entries(o.prices))if(!latest[d]||latest[d].observedAt<o.observedAt)latest[d]={price,observedAt:o.observedAt};
  const rows=await env.DB.batch(Object.keys(initial.albums).map(d=>env.DB.prepare('SELECT observed_at, json_extract(prices, ?) AS price FROM observations WHERE json_extract(prices, ?) IS NOT NULL ORDER BY observed_at DESC LIMIT 1').bind('$."'+d+'"','$."'+d+'"')));
  Object.keys(initial.albums).forEach((d,i)=>{const o=rows[i]?.results?.[0];if(o&&(!latest[d]||latest[d].observedAt<o.observed_at))latest[d]={observedAt:o.observed_at,price:o.price};});
  return json({albums:initial.albums,latest});
 }
 if(req.method==='GET'&&u.pathname==='/api/series'){
  const date=u.searchParams.get('date'),days=u.searchParams.get('days');
  if(!Object.hasOwn(initial.albums,date)||!['1','7','all'].includes(days))return json({error:'Invalid show or range'},400);
  const since=days==='all'?'2026-12-08T05:00:00.000Z':new Date(Math.max(Date.parse('2026-12-08T05:00:00.000Z'),Date.now()-Number(days)*864e5)).toISOString();
  const result=await env.DB.prepare('SELECT observed_at, prices FROM observations WHERE observed_at>=? ORDER BY observed_at LIMIT 24000').bind(since).all();
  const points=merge(result?.results||[]).filter(o=>o.observedAt>=since&&Number.isFinite(o.prices[date])).map(o=>({observedAt:o.observedAt,price:o.prices[date]}));
  return json({points});
 }
 return json({error:'Not found'},404);
 }catch{return json({error:'Price history temporarily unavailable'},503)}
}};

const detailSections=['Stalls','Circle','Gallery'];
const safePrice=n=>Number.isSafeInteger(n)&&n>0&&n<=1000000;
function cleanDetail(o){
 if(!o||!Object.hasOwn(initial.albums,o.showDate)||o.currency!=='HKD'||o.quantity!==1||!safePrice(o.cheapestVisible))return null;
 if(!Number.isFinite(Date.parse(o.observedAt))||!Number.isFinite(Date.parse(o.scheduledFor))||Date.parse(o.observedAt)>Date.now()+300000)return null;
 let source;try{source=new URL(o.source)}catch{return null}
 if(source.origin!=='https://www.moretickets.com'||source.pathname!=='/pick-seat')return null;
 const sectionMin={};
 for(const k of detailSections){const v=o.sectionMin?.[k];if(v&&safePrice(v.price)&&v.price>=o.cheapestVisible)sectionMin[k]={price:v.price,row:typeof v.row==='string'&&/^[A-Z0-9 -]{1,12}$/i.test(v.row)?v.row:null};}
 const cards=cleanListings(o);
 for(const c of cards.listings??[]){const m=c.section.match(/^(Stalls|Circle|Gallery)\b(?:[（(]Row [^）)]*[）)])?\s*([A-Z0-9 -]{1,12})?$/i);if(!m||c.price<o.cheapestVisible)continue;const key=detailSections.find(k=>k.toLowerCase()===m[1].toLowerCase());if(key&&(!sectionMin[key]||c.price<sectionMin[key].price))sectionMin[key]={price:c.price,row:m[2]||null};}
 return {showDate:o.showDate,observedAt:new Date(o.observedAt).toISOString(),scheduledFor:new Date(o.scheduledFor).toISOString(),source:source.href,quantity:1,currency:'HKD',listingCount:Number.isSafeInteger(o.listingCount)&&o.listingCount>0?o.listingCount:null,cheapestVisible:o.cheapestVisible,sectionMin,...cards};
}
const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const hkPrice=p=>'HK$'+p.toLocaleString('en-HK');
const hkTime=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Hong_Kong',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const showDateFmt=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Hong_Kong',weekday:'short',day:'numeric',month:'short',year:'numeric'});
async function detailPage(env){
 const result=await env.DB.prepare('SELECT data FROM (SELECT data, ROW_NUMBER() OVER (PARTITION BY show_date ORDER BY observed_at DESC, scheduled_for DESC) AS rank FROM detailed_observations) WHERE rank=1').bind().all();
 const details={};for(const v of result.results??[]){try{const o=cleanDetail(JSON.parse(v.data));if(o)details[o.showDate]=o}catch{}}
 const cards=Object.entries(initial.albums).map(([d,album])=>{
  const o=details[d],title=esc(showDateFmt.format(new Date(d)));
  const prices=o?'<p class="price">'+hkPrice(o.cheapestVisible)+' <small>lowest visible</small></p><dl>'+detailSections.map(k=>{const v=o.sectionMin[k];return '<div><dt>'+k+'</dt><dd>'+(v?hkPrice(v.price)+(v.row?' <small>Row '+esc(v.row)+'</small>':''):'—')+'</dd></div>'}).join('')+'</dl><p class="stamp">'+esc(hkTime.format(new Date(o.observedAt)))+' HKT'+(o.listingCount?' · '+o.listingCount+' listings':'')+'</p><a href="'+esc(o.source)+'">View MoreTickets listings</a>':'<p class="stamp">No detailed price recorded yet.</p>';
  return '<section class="card" data-show="'+d+'"><h2><a href="/detailed/'+d+'">'+title+'</a></h2><p>'+esc(album)+'</p>'+prices+'<p><a href="/detailed/'+d+'">Snapshot history</a></p></section>';
 }).join('');
 return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Detailed MoreTickets Prices</title><style>body{color-scheme:dark;margin:0;background:#101320;color:#f3f4fa;font:1rem/1.5 system-ui,sans-serif}main{max-width:990px;margin:auto;padding:clamp(1rem,4vw,2.25rem)}a{color:#c7bbff}h1{font-size:clamp(1.9rem,6vw,3rem);line-height:1.1}h2{font-size:1rem;margin:0}.stamp,small{color:#b0bad2}small,.stamp{font-size:.875rem}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),1fr));gap:1rem}.card{background:#1b2032;border:1px solid #353d56;border-radius:16px;padding:1rem}.card p{margin:.4rem 0}.price{font-size:1.3rem;font-weight:700}.price small{font-weight:400}dl{margin:.55rem 0}dl div{display:flex;justify-content:space-between;gap:.5rem;padding:.31rem 0;border-top:1px solid #353d56}dd{margin:0;text-align:right}dd small{white-space:nowrap}</style></head><body><main><a href="/">Starting-price trends</a><h1>Detailed ticket prices</h1><p>All 26 shows · 1 ticket · '+Object.keys(details).length+' of 26 checked</p><p class="stamp">Each show is scheduled for a check every 15 minutes. Prices are the lowest visible listing prices in HKD before checkout fees. A dash means no qualifying price was seen for that section.</p><div class="grid">'+cards+'</div></main></body></html>',{headers:{...responseHeaders,'content-type':'text/html; charset=utf-8','referrer-policy':'same-origin','x-frame-options':'SAMEORIGIN'}});
}
async function saveDetails(req,env,u){
 if(req.headers.get('origin')&&req.headers.get('origin')!==u.origin)return json({error:'Unexpected origin'},403);
 if(!req.headers.get('content-type')?.startsWith('application/json'))return json({error:'Expected JSON'},415);
 const body=await req.text();if(body.length>100000)return json({error:'Batch too large'},413);
 let parsed;try{parsed=JSON.parse(body)}catch{return json({error:'Malformed JSON'},400)}
 if(!Array.isArray(parsed)||!parsed.length||parsed.length>100)return json({error:'Invalid detail batch'},400);
 const list=parsed.map(cleanDetail);if(list.some(x=>!x))return json({error:'Invalid detail batch'},400);
 const rows=await env.DB.batch(list.map(o=>env.DB.prepare('INSERT OR IGNORE INTO detailed_observations (show_date, scheduled_for, observed_at, data) VALUES (?, ?, ?, ?)').bind(o.showDate,o.scheduledFor,o.observedAt,JSON.stringify(o))));
 return json({received:list.length,inserted:rows.reduce((a,o)=>a+(o.meta?.changes||0),0)});
}

const visibleText=v=>typeof v==='string'&&!/@|https?:|\b\d{8,}\b/i.test(v)?v.replace(/[\x00-\x1f]/g,' ').trim().slice(0,160):'';
function cleanListings(o){
 if(!Array.isArray(o.listings)||!o.listings.length||o.listings.length>500)return {};
 const fields=['section','seat','ticketType','delivery','seller','flags'];
 const listings=o.listings.filter(x=>safePrice(x?.price)).map(x=>({price:x.price,...Object.fromEntries(fields.map(k=>[k,visibleText(x[k])])),id:visibleText(x.id)}));
 if(!listings.length)return {};
 return {listings,complete:o.complete===true&&listings.length===o.listings.length&&listings.length===o.listingCount};
}
const histFields=['section','seat','ticketType','seller','delivery','flags'];
function compareListings(prior,next){
 if(!prior?.complete||!next?.complete)return null;
 const exact=c=>JSON.stringify([c.id,c.price,...histFields.filter(k=>k!=='flags').map(k=>c[k])]), old=prior.listings.map(c=>({...c,matched:false})), unmatched=[];
 for(const a of next.listings){const match=old.find(b=>!b.matched&&exact(a)===exact(b));if(match)match.matched=true;else unmatched.push(a);}
 const changed=[],added=[];
 for(const a of unmatched){const candidates=a.id?old.filter(b=>!b.matched&&a.id===b.id):[];if(candidates.length===1&&unmatched.filter(b=>b.id===a.id).length===1){const b=candidates[0];b.matched=true;changed.push([b,a]);}else added.push(a);}
 return {added,removed:old.filter(x=>!x.matched),changed};
}
const histTime=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Hong_Kong',year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
const stamp=o=>histTime.format(new Date(o.observedAt))+' HKT';
const slotPath=s=>encodeURIComponent(s);
function detailResponse(title,content){
 return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><style>body{color-scheme:dark;margin:0;background:#101320;color:#f3f4fa;font:1rem/1.5 system-ui,sans-serif}main{max-width:995px;margin:auto;padding:clamp(1rem,4vw,2rem)}h1{line-height:1.15}a{color:#c7bbff}.muted,small{color:#b0bad2}.card{background:#1b2032;border:1px solid #353d56;border-radius:14px;padding:1rem;margin:1rem 0}.list{padding-left:1.4rem}.list li{margin:.6rem 0}.scroll{overflow:auto}table{border-collapse:collapse;width:100%;font-size:.94rem}th,td{text-align:left;padding:.55rem;vertical-align:top;border-bottom:1px solid #353d56}td{min-width:90px}.up{color:#ff9ba0}.down{color:#8ce6b7}</style></head><body><main><a href="/detailed">All detailed shows</a>'+content+'</main></body></html>',{headers:{...responseHeaders,'content-type':'text/html; charset=utf-8','referrer-policy':'same-origin','x-frame-options':'SAMEORIGIN'}});
}
function showCard(c){return [c.section,c.seat,hkPrice(c.price),c.seller&&'Seller '+c.seller,c.delivery].filter(Boolean).map(esc).join(' · ');}
function drawDiff(diff){
 if(!diff)return '<p class="muted">A complete previous snapshot is needed to compare listings.</p>';
 let counts=diff.added.length+' appeared · '+diff.removed.length+' disappeared · '+diff.changed.length+' matched listings changed';
 if(!diff.added.length&&!diff.removed.length&&!diff.changed.length)return '<p>No listing or price changes detected.</p>';
 return '<p>'+counts+'</p>'+[['Appeared',diff.added],['Disappeared',diff.removed]].filter(x=>x[1].length).map(([s,l])=>'<h3>'+s+'</h3><ul class="list">'+l.map(c=>'<li>'+showCard(c)+'</li>').join('')+'</ul>').join('')+(diff.changed.length?'<h3>Matched changes</h3><ul class="list">'+diff.changed.map(([a,b])=>'<li>'+showCard(a)+' → '+showCard(b)+(a.price!==b.price?' '+(b.price>a.price?'📈':'📉'):'')+'</li>').join('')+'</ul>':'');
}
async function detailHistory(env,path){
 const [,prefix,day,kind,value,extra]=path.split('/');
 if(extra||!Object.hasOwn(initial.albums,day)||kind&&!['before','snapshot'].includes(kind)||Boolean(kind)!==Boolean(value))return json({error:'Invalid show or time'},404);
 let time=null;if(value){try{time=new Date(decodeURIComponent(value)).toISOString()}catch{return json({error:'Invalid time'},404)}}
 const album=initial.albums[day],head='<h1>'+esc(showDateFmt.format(new Date(day)))+'</h1><p>'+esc(album)+' · 1 ticket</p>';
 const read=async(sql,...args)=>(await env.DB.prepare(sql).bind(...args).all()).results??[];
 if(kind==='snapshot'){
  const rows=await read('SELECT data FROM detailed_observations WHERE show_date=? AND scheduled_for<=? ORDER BY scheduled_for DESC LIMIT 2',day,time);
  const current=rows[0]&&cleanDetail(JSON.parse(rows[0].data)),previous=rows[1]&&cleanDetail(JSON.parse(rows[1].data));
  if(!current||current.scheduledFor!==time)return json({error:'Snapshot not found'},404);
  let delta='';if(previous){const change=current.cheapestVisible-previous.cheapestVisible;delta='<p>Lowest visible: '+hkPrice(previous.cheapestVisible)+' → '+hkPrice(current.cheapestVisible)+(change?' · '+(change>0?'📈 +':'📉 −')+hkPrice(Math.abs(change)):' · unchanged')+'</p>';}
  const table=current.listings?.length?'<div class="scroll"><table><thead><tr>'+['Section / row','Seat','HK$ per ticket','Seller','Ticket type','Delivery','Notes'].map(k=>'<th scope="col">'+k+'</th>').join('')+'</tr></thead><tbody>'+current.listings.map(c=>'<tr>'+[c.section,c.seat,hkPrice(c.price),c.seller,c.ticketType,c.delivery,c.flags].map(v=>'<td>'+esc(v||'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':'<p>Only the price summary was saved for this older check.</p>';
  return detailResponse('Ticket snapshot',head+'<p><a href="/detailed/'+day+'">Back to snapshot history</a></p><h2>'+esc(stamp(current))+'</h2><p class="muted">'+(current.listings?.length??0)+' listing cards saved'+(current.listingCount?' of '+current.listingCount+' shown':'')+' · '+(current.complete?'complete for this view':'not a complete listing capture')+' · before checkout fees. Seller and seat are shown only when disclosed.</p><section class="card"><h2>Since the previous snapshot</h2>'+delta+drawDiff(compareListings(previous,current))+'<p class="muted">Without a stable listing ID, a change appears as a card appearing or disappearing. It may be a reprice, edit or delisting rather than a sale.</p></section>'+table);
 }
 const rows=kind==='before'?await read('SELECT data FROM detailed_observations WHERE show_date=? AND scheduled_for<? ORDER BY scheduled_for DESC LIMIT 81',day,time):await read('SELECT data FROM detailed_observations WHERE show_date=? ORDER BY scheduled_for DESC LIMIT 81',day);
 const records=rows.map(x=>{try{return cleanDetail(JSON.parse(x.data))}catch{return null}}).filter(Boolean);
 const entries=records.slice(0,80).map((o,i)=>{const p=records[i+1],diff=compareListings(p,o),delta=p?o.cheapestVisible-p.cheapestVisible:null;
  return '<li><a href="/detailed/'+day+'/snapshot/'+slotPath(o.scheduledFor)+'">'+esc(stamp(o))+'</a> · '+hkPrice(o.cheapestVisible)+(delta?' '+(delta>0?'📈 +':'📉 −')+hkPrice(Math.abs(delta)):'')+(diff?' · '+diff.added.length+' appeared, '+diff.removed.length+' disappeared, '+diff.changed.length+' changed':'')+'</li>';
 }).join('');
 return detailResponse('Ticket snapshot history',head+'<h2>Snapshot history</h2><p>Open a check time to see the listing cards captured then and what changed since the prior check.</p>'+(entries?'<ol class="list">'+entries+'</ol>':'<p>No detailed observations recorded yet.</p>')+(records.length>80?'<p><a href="/detailed/'+day+'/before/'+slotPath(records[79].scheduledFor)+'">Older snapshots</a></p>':''));
}

const hostname="eason-moretickets-dashboard.pages.dev";
const reject=(status,text)=>new Response(text,{status,headers:{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
export default {async fetch(req,env){const u=new URL(req.url); if(u.hostname!==hostname)return reject(404,"Use the dashboard’s main URL."); if(req.method!=="GET")return reject(405,"This dashboard is read-only."); if(!env.DB)return reject(503,"Dashboard database unavailable."); return app.fetch(req,env);}};
