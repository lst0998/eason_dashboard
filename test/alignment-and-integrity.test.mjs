import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';

const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const worker = (await import('data:text/javascript;base64,' + Buffer.from(read('public/_worker.js')).toString('base64'))).default;
const host = 'https://eason-moretickets-dashboard.pages.dev';

function wrapDb(db, allowedRe = /^(?:SELECT|WITH)\b/i) {
  return {
    prepare(sql) {
      assert.match(sql, allowedRe);
      return {
        bind(...params) {
          return { all: async () => ({ results: db.prepare(sql).all(...params) }) };
        }
      };
    },
    batch: (stmts) => Promise.all(stmts.map((s) => s.all()))
  };
}

function buildEnv() {
  const db = new DatabaseSync(':memory:');
  const pairsDb = new DatabaseSync(':memory:');
  for (const m of [
    'migrations/0001_history.sql',
    'migrations/0002_detailed.sql',
    'migrations/0003_public_retention.sql',
    'migrations/0004_piaoniu.sql',
    'migrations/0005_piaoniu_time_index.sql',
    'migrations/0006_piaoniu_face_tier.sql',
    'migrations/0007_piaoniu_corrections.sql'
  ]) {
    db.exec(read(m));
  }
  pairsDb.exec(read('pairs-migrations/0001_pairs.sql'));
  return {
    db,
    pairsDb,
    env: { DB: wrapDb(db), PAIRS_DB: wrapDb(pairsDb, /^SELECT\b/i) }
  };
}

const get = (path, env) => worker.fetch(new Request(host + path), env);

test('live /api/show-detail expires stale Piaoniu quotes on the same 60-minute window as the chart', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-11T04:00:00.000Z') });
  const { db, env } = buildEnv();
  const d = '2026-12-23';
  const slot = '2026-12-11T03:01:00.000Z';
  const snapObs = '2026-12-11T03:03:48.000Z';
  const obsAt = '2026-12-11T03:55:59.000Z';

  db.prepare('INSERT INTO observations VALUES (?, ?)').run(obsAt, JSON.stringify({ [d]: 3600 }));
  db.prepare('INSERT INTO detailed_observations VALUES (?, ?, ?, ?)').run(
    d, slot, snapObs,
    JSON.stringify({
      showDate: d, scheduledFor: slot, observedAt: snapObs,
      source: 'https://www.moretickets.com/pick-seat?sessionId=x',
      quantity: 1, currency: 'HKD', listingCount: 1, cheapestVisible: 3600, complete: true,
      listings: [{ section: 'Gallery A', seat: 'Seat1', price: 3600, ticketType: 'Physical Ticket' }]
    })
  );
  // Stale 13h old quote for q=1 (must expire) and fresh 30m old quote for q=2 (must remain)
  const insPn = db.prepare('INSERT INTO piaoniu_price_observations VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  insPn.run(d, 1, '2026-12-10T14:58:48.967Z', 286000, '2026-12-10', 7.2617, 8.5164, 980);
  insPn.run(d, 2, '2026-12-11T03:30:00.000Z', 320000, '2026-12-10', 7.2617, 8.5164, 1280);

  const detail = await (await get('/api/show-detail?date=' + d, env)).json();
  assert.deepEqual(detail.piaoniuPrices.map((q) => q.quantity), [2]);

  // If q=2 was 65m before latest observations (even if <60m from snapshot), it must also expire
  db.prepare('DELETE FROM piaoniu_price_observations WHERE quantity = 2').run();
  insPn.run(d, 2, '2026-12-11T02:50:00.000Z', 280000, '2026-12-10', 7.2617, 8.5164, 1280);
  const expiredDetail = await (await get('/api/show-detail?date=' + d, env)).json();
  assert.deepEqual(expiredDetail.piaoniuPrices, []);
});

test('a paused watch expires live market quotes without changing old snapshots or the historical chart', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-11T04:00:00.000Z') });
  const { db, env } = buildEnv();
  const d = '2026-12-23', slot = '2026-12-11T02:45:00.000Z', obs = '2026-12-11T02:47:00.000Z';
  db.prepare('INSERT INTO observations VALUES (?, ?)').run(obs, JSON.stringify({ [d]: 3600 }));
  db.prepare('INSERT INTO detailed_observations VALUES (?, ?, ?, ?)').run(d, slot, obs, JSON.stringify({
    showDate: d, scheduledFor: slot, observedAt: obs, source: 'https://www.moretickets.com/pick-seat',
    quantity: 1, currency: 'HKD', listingCount: 1, cheapestVisible: 3600, complete: true,
    listings: [{ section: 'Gallery A', price: 3600 }]
  }));
  db.prepare('INSERT INTO piaoniu_price_observations VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
    d, 1, '2026-12-11T02:40:00.000Z', 280000, '2026-12-10', 7.2617, 8.5164, 980);
  const live = await (await get('/api/show-detail?date=' + d, env)).json();
  assert.deepEqual(live.piaoniuPrices, []);
  const overview = await (await get('/api/shows', env)).json();
  assert.equal(overview.latest[d].price, 3600);
  assert.equal(overview.latest[d].source, 'moretickets');
  const snapshot = await (await get('/api/show-detail?date=' + d + '&slot=' + encodeURIComponent(slot), env)).json();
  assert.equal(snapshot.piaoniuPrices[0].estimatedHkd, 3284);
  assert.equal(snapshot.lowestPrice, 3284);
  assert.equal((await (await get('/api/series?date=' + d + '&days=1', env)).json()).points.at(-1).price, 3284);
});

test('/api/series supports all, 1, and 2 quantity views aligned 1-to-1 with snapshots and coalesces sub-second Piaoniu bursts', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-11T04:00:00.000Z') });
  const { db, pairsDb, env } = buildEnv();
  const d = '2026-12-12';
  const slot1 = '2026-12-11T02:46:00.000Z';
  const obs1 = '2026-12-11T02:48:00.000Z';
  const slot2 = '2026-12-11T03:01:00.000Z';
  const obs2 = '2026-12-11T03:02:00.000Z';
  const src = 'https://www.moretickets.com/pick-seat?sessionId=s';

  // Overall observations reflect 2-ticket MoreTickets price (3500) even though 1-ticket snapshot is 3585
  db.prepare('INSERT INTO observations VALUES (?, ?)').run(obs1, JSON.stringify({ [d]: 3500 }));
  db.prepare('INSERT INTO observations VALUES (?, ?)').run(obs2, JSON.stringify({ [d]: 3500 }));

  const insDet = db.prepare('INSERT INTO detailed_observations VALUES (?, ?, ?, ?)');
  insDet.run(d, slot1, obs1, JSON.stringify({
    showDate: d, scheduledFor: slot1, observedAt: obs1, source: src, quantity: 1, currency: 'HKD',
    listingCount: 1, cheapestVisible: 3585, complete: true, listings: [{ section: 'Gallery A', price: 3585 }]
  }));
  insDet.run(d, slot2, obs2, JSON.stringify({
    showDate: d, scheduledFor: slot2, observedAt: obs2, source: src, quantity: 1, currency: 'HKD',
    listingCount: 1, cheapestVisible: 3585, complete: true, listings: [{ section: 'Gallery A', price: 3585 }]
  }));

  // Pair snapshot 1 has 3500 listing (without explicit cheapestVisible); pair snapshot 2 has 0 listings (sold out)
  const insPair = pairsDb.prepare('INSERT INTO pair_observations VALUES (?, ?, ?, ?)');
  insPair.run(d, slot1, obs1, JSON.stringify({
    showDate: d, scheduledFor: slot1, observedAt: obs1, source: src, quantity: 2, adjacent: true, currency: 'HKD',
    listingCount: 1, complete: true, listings: [{ section: 'Gallery A', seat: 'Seat1-2', price: 3500 }]
  }));
  insPair.run(d, slot2, obs2, JSON.stringify({
    showDate: d, scheduledFor: slot2, observedAt: obs2, source: src, quantity: 2, adjacent: true, currency: 'HKD',
    listingCount: 0, complete: true, listings: []
  }));

  // Piaoniu q=1 (3485) and q=2 (3421) recorded 308ms apart at 02:55:00
  const insPn = db.prepare('INSERT INTO piaoniu_price_observations VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  insPn.run(d, 1, '2026-12-11T02:55:00.102Z', 296900, '2026-12-10', 7.2617, 8.5164, 1280);
  insPn.run(d, 2, '2026-12-11T02:55:00.410Z', 291500, '2026-12-10', 7.2617, 8.5164, 1280);

  // 1) Overall series: burst coalesced into 1 point (3 points total: obs1=3500, burst=3419 q2, obs2=3419 q2)
  const sAll = await (await get('/api/series?date=' + d + '&days=1', env)).json();
  assert.equal(sAll.quantity, 'all');
  assert.equal(sAll.points.length, 3);
  assert.deepEqual(sAll.points.map((p) => [p.price, p.source, p.quantity ?? null]), [
    [3500, 'moretickets', null],
    [3419, 'piaoniu', 2],
    [3419, 'piaoniu', 2]
  ]);
  assert.equal(sAll.points[1].observedAt, '2026-12-11T02:55:00.410Z');
  assert.equal(sAll.points[1].sourceObservedAt, '2026-12-11T02:55:00.410Z');

  // Quantity charts contain actual snapshots, not independent marketplace quote ticks.
  const s1 = await (await get('/api/series?date=' + d + '&days=1&quantity=1', env)).json();
  assert.equal(s1.quantity, '1');
  assert.deepEqual(s1.points.map((p) => [p.observedAt, p.price, p.source, p.quantity, p.snapshotSlot]), [
    [obs1, 3585, 'moretickets', 1, slot1],
    [obs2, 3482, 'piaoniu', 1, slot2]
  ]);
  assert.equal(s1.points[1].sourceObservedAt, '2026-12-11T02:55:00.102Z');

  const s2 = await (await get('/api/series?date=' + d + '&days=1&quantity=2', env)).json();
  assert.equal(s2.quantity, '2');
  assert.deepEqual(s2.points.map((p) => [p.observedAt, p.price, p.source, p.quantity, p.snapshotSlot]), [
    [obs1, 3500, 'moretickets', 2, slot1],
    [obs2, 3419, 'piaoniu', 2, slot2]
  ]);
  assert.equal(s2.points[1].sourceObservedAt, '2026-12-11T02:55:00.410Z');

  // Each plotted value is the minimum in the exact archive frame opened on that point.
  for (const point of [...s1.points, ...s2.points]) {
    const snap = await (await get('/api/show-detail?date=' + d + '&quantity=' + point.quantity +
      '&slot=' + encodeURIComponent(point.snapshotSlot), env)).json();
    assert.equal(snap.current.observedAt, point.observedAt);
    assert.equal(snap.lowestPrice, point.price);
    assert.equal(snap.lowestSource, point.source);
  }

  // A confirmed empty pair view breaks the chart even when the next point arrives within an hour.
  db.prepare('DELETE FROM piaoniu_price_observations').run();
  const slot3 = '2026-12-11T03:16:00.000Z', obs3 = '2026-12-11T03:17:00.000Z';
  insPair.run(d, slot3, obs3, JSON.stringify({
    showDate: d, scheduledFor: slot3, observedAt: obs3, source: src, quantity: 2, adjacent: true, currency: 'HKD',
    listingCount: 1, complete: true, listings: [{ section: 'Gallery A', seat: 'Seat1-2', price: 3700 }]
  }));
  const stopped = await (await get('/api/series?date=' + d + '&days=1&quantity=2', env)).json();
  assert.deepEqual(stopped.points.map((p) => [p.price, p.snapshotSlot, !!p.breakBefore]), [
    [3500, slot1, false],
    [3700, slot3, true]
  ]);

  // Invalid quantity rejected with 400
  assert.equal((await get('/api/series?date=' + d + '&days=1&quantity=3', env)).status, 400);
});

test('snapshot summaries, SSR timelines, and SSR snapshot pages align with matched Piaoniu quotes and render 最低價 + face-tier search', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-11T04:00:00.000Z') });
  const { db, pairsDb, env } = buildEnv();
  const d = '2027-02-17';
  const slot1 = '2026-12-11T02:56:00.000Z';
  const obs1 = '2026-12-11T02:58:00.000Z';
  const slot2 = '2026-12-11T03:11:00.000Z';
  const obs2 = '2026-12-11T03:13:00.000Z';
  const src = 'https://www.moretickets.com/pick-seat?sessionId=x';

  const insDet = db.prepare('INSERT INTO detailed_observations VALUES (?, ?, ?, ?)');
  insDet.run(d, slot1, obs1, JSON.stringify({
    showDate: d, scheduledFor: slot1, observedAt: obs1, source: src, quantity: 1, currency: 'HKD',
    listingCount: 1, cheapestVisible: 7500, complete: true, listings: [{ section: 'Stalls A', price: 7500 }]
  }));
  insDet.run(d, slot2, obs2, JSON.stringify({
    showDate: d, scheduledFor: slot2, observedAt: obs2, source: src, quantity: 1, currency: 'HKD',
    listingCount: 1, cheapestVisible: 7500, complete: true, listings: [{ section: 'Stalls A', price: 7500 }]
  }));
  pairsDb.prepare('INSERT INTO pair_observations VALUES (?, ?, ?, ?)').run(
    d, slot2, obs2,
    JSON.stringify({
      showDate: d, scheduledFor: slot2, observedAt: obs2, source: src, quantity: 2, adjacent: true, currency: 'HKD',
      listingCount: 1, cheapestVisible: 6888, complete: true, listings: [{ section: 'Stalls A', seat: 'Seat1-2', price: 6888 }]
    })
  );

  // Piaoniu quote at 03:05 (within 1h of obs2, AFTER obs1) -> HK$6,810
  const insPn = db.prepare('INSERT INTO piaoniu_price_observations VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  insPn.run(d, 1, '2026-12-11T03:05:00.000Z', 580700, '2026-12-10', 7.2617, 8.5164, 980);
  insPn.run(d, 2, '2026-12-11T03:05:00.300Z', 580700, '2026-12-10', 7.2617, 8.5164, 980);

  const detail = await (await get('/api/show-detail?date=' + d, env)).json();
  // Most recent single snapshot (obs2) reflects Piaoniu 6810 as lowestPrice while preserving cheapestVisible 7500
  assert.equal(detail.history[0].cheapestVisible, 7500);
  assert.equal(detail.history[0].lowestPrice, 6810);
  assert.equal(detail.history[0].lowestSource, 'piaoniu');
  assert.equal(detail.history[0].lowestDelta, 6810 - 7500);
  assert.equal(detail.history[1].lowestPrice, 7500);
  assert.equal(detail.history[1].lowestSource, 'moretickets');

  // Pair snapshot reflects Piaoniu 6810 as lowestPrice while preserving MoreTickets cheapestVisible 6888
  assert.equal(detail.pairHistory[0].cheapestVisible, 6888);
  assert.equal(detail.pairHistory[0].lowestPrice, 6810);
  assert.equal(detail.pairHistory[0].lowestSource, 'piaoniu');

  // SSR single snapshot puts 最低價 badge on Piaoniu row and includes face tier 980 in data-search
  const ssrSingle = await (await get('/detailed/' + d + '/snapshot/' + encodeURIComponent(slot2), env)).text();
  assert.match(ssrSingle, /data-source="piaoniu"[^>]*data-search="[^"]*980[^"]*"/);
  assert.match(ssrSingle, /HK\$6,810<\/b> <span class="badge badge-good">最低價<\/span>/);

  // SSR single timeline shows combined 6810 + red drop badge consistent with client
  const ssrHist = await (await get('/detailed/' + d, env)).text();
  assert.match(ssrHist, /HK\$6,810/);
  assert.match(ssrHist, /票牛約數 · MoreTickets HK\$7,500/);
  assert.match(ssrHist, /badge-bad">−HK\$690/);

  // SSR pair snapshot and pair timeline reflect combined 6810 minimum
  const ssrPairSnap = await (await get('/pairs/' + d + '/snapshot/' + encodeURIComponent(slot2), env)).text();
  assert.match(ssrPairSnap, /2 張最低價（每張）：<strong>HK\$6,810<\/strong>/);
  assert.match(ssrPairSnap, /MoreTickets 連位最低價（每張）：<strong>HK\$6,888<\/strong>/);
  assert.match(ssrPairSnap, /HK\$6,810<\/b> <span class="badge badge-good">最低價<\/span>/);
  const exact = await (await get('/api/show-detail?date=' + d + '&slot=' + encodeURIComponent(slot2), env)).json();
  assert.equal(exact.lowestDelta, -690);
  const matrix = await (await get('/detailed', env)).text();
  assert.match(matrix, /data-show="2027-02-17"[^>]*data-price="6810"/);

  const ssrPairHist = await (await get('/pairs/' + d, env)).text();
  assert.match(ssrPairHist, /HK\$6,810.*票牛約數 · MoreTickets HK\$6,888/);
});

test('/api/shows does not truncate recent Piaoniu quotes when >4,200 rows exist in 24 hours', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-11T04:00:00.000Z') });
  const { db, env } = buildEnv();
  const targetShow = '2026-12-12';
  const fillerShow = '2026-12-13';
  const startMs = Date.parse('2026-12-10T04:10:00.000Z');

  db.exec('BEGIN');
  const insPn = db.prepare('INSERT INTO piaoniu_price_observations VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  // Insert 4,500 older rows (> old LIMIT 4200) across 20 hours
  for (let i = 0; i < 4500; i++) {
    const ts = new Date(startMs + i * 15000).toISOString();
    insPn.run(fillerShow, (i % 2) + 1, ts, 400000, '2026-12-10', 7.2617, 8.5164, 980);
  }
  // Insert targetShow open (higher) early and a recent drop in the final hour
  insPn.run(targetShow, 1, '2026-12-10T04:15:00.000Z', 400000, '2026-12-10', 7.2617, 8.5164, 980);
  insPn.run(targetShow, 1, '2026-12-11T03:50:00.000Z', 300000, '2026-12-10', 7.2617, 8.5164, 980);
  db.exec('COMMIT');

  db.prepare('INSERT INTO observations VALUES (?, ?)').run('2026-12-10T04:15:00.000Z', JSON.stringify({ [targetShow]: 5000 }));
  db.prepare('INSERT INTO observations VALUES (?, ?)').run('2026-12-11T03:55:00.000Z', JSON.stringify({ [targetShow]: 5000 }));

  const overview = await (await get('/api/shows', env)).json();
  const series = await (await get('/api/series?date=' + targetShow + '&days=1', env)).json();

  const expectedLow = Math.round(300000 * 8.5164 / 7.2617 / 100);
  assert.equal(overview.latest[targetShow].price, expectedLow);
  assert.equal(overview.stats24h[targetShow].low, expectedLow);
  assert.equal(overview.stats24h[targetShow].close, expectedLow);
  assert.equal(overview.stats24h[targetShow].count, series.points.length);
  assert.ok(overview.stats24h[targetShow].low <= overview.stats24h[targetShow].close);
});

test('/detailed uses scheduled_for ordering consistently with /api/shows', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-11T04:00:00.000Z') });
  const { db, env } = buildEnv();
  const d = '2026-12-12';
  const src = 'https://www.moretickets.com/pick-seat?sessionId=x';
  // Older scheduled_for slot with a later observed_at retry vs newer scheduled_for slot
  db.prepare('INSERT INTO detailed_observations VALUES (?, ?, ?, ?)').run(
    d, '2026-12-11T02:00:00.000Z', '2026-12-11T03:30:00.000Z',
    JSON.stringify({ showDate: d, scheduledFor: '2026-12-11T02:00:00.000Z', observedAt: '2026-12-11T03:30:00.000Z', source: src, quantity: 1, currency: 'HKD', listingCount: 1, cheapestVisible: 9999 })
  );
  db.prepare('INSERT INTO detailed_observations VALUES (?, ?, ?, ?)').run(
    d, '2026-12-11T03:00:00.000Z', '2026-12-11T03:01:00.000Z',
    JSON.stringify({ showDate: d, scheduledFor: '2026-12-11T03:00:00.000Z', observedAt: '2026-12-11T03:01:00.000Z', source: src, quantity: 1, currency: 'HKD', listingCount: 1, cheapestVisible: 3500 })
  );

  const overview = await (await get('/api/shows', env)).json();
  const detailedHtml = await (await get('/detailed', env)).text();
  assert.equal(overview.details[d].cheapestVisible, 3500);
  assert.match(detailedHtml, /data-show="2026-12-12"[^>]*data-price="3500"/);
});

test('main dashboard script parses cleanly in strict mode, removes duplicate helpers/dead code, and exposes chart quantity controls', async () => {
  const { env } = buildEnv();
  const html = await (await get('/', env)).text();
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script, 'inline client script is present');
  assert.ok(script.startsWith("'use strict';\n"), 'strict mode directive is at top of script');
  assert.equal((script.match(/function localTicketText\(/g) || []).length, 1, 'localTicketText defined once');
  assert.doesNotThrow(() => new vm.Script(script), 'client script compiles cleanly');

  assert.match(html, /data-chart-qty="all"/);
  assert.match(html, /data-chart-qty="1"/);
  assert.match(html, /data-chart-qty="2"/);
  assert.match(html, /<th>來源<\/th>/);
  assert.doesNotMatch(html, /bindDiffToggle|showDiffOpen/);
});

// Execute the dashboard's actual event handlers; the DOM stub supplies only the
// nodes and browser events the handlers require. Snapshot responses use real SQL.
async function chartFixture(env, fetchOverride) {
  const page = await (await get('/', env)).text();
  const script = page.match(/<script>([\s\S]*?)<\/script>/)[1];
  const start = script.indexOf('  // Wire Interactive Controls');
  assert.ok(start > 0);
  const nodes = new Map(), events = new Map(), calls = [];
  const node = id => {
    if (!nodes.has(id)) nodes.set(id, {
      clientWidth: 640, clientHeight: 265, innerHTML: '', textContent: '',
      classList: { add() {}, toggle() {}, remove() {} },
      setAttribute() {},
      getBoundingClientRect: () => ({ left: 0, width: 640 }),
      addEventListener: (type, f) => events.set(id + ':' + type, f)
    });
    return nodes.get(id);
  };
  const context = vm.createContext({
    Intl, document: { getElementById: node },
    fetch: path => { calls.push(path); return fetchOverride ? fetchOverride(path) : get(path, env); }
  });
  vm.runInContext(script.slice(0, start) +
    'globalThis.chart = { state, drawChart, bindChartScrubber, loadSeries };})();', context);
  context.chart.bindChartScrubber();
  const event = (kind, detail) => events.get('chart:' + kind)?.({
    clientX: 320, clientY: 130, button: 0, isPrimary: true, pointerType: 'mouse',
    preventDefault() {}, stopPropagation() {}, ...detail
  });
  return { ...context.chart, node, event, calls };
}

test('a chart tap and keyboard Enter open the exact pair snapshot, while dragging and aggregate points do not', async () => {
  const { pairsDb, env } = buildEnv();
  const d = '2027-02-17', slot = '2026-12-11T03:11:00.000Z', observedAt = '2026-12-11T03:13:00.000Z';
  pairsDb.prepare('INSERT INTO pair_observations VALUES (?, ?, ?, ?)').run(d, slot, observedAt, JSON.stringify({
    showDate: d, scheduledFor: slot, observedAt, quantity: 2, adjacent: true, currency: 'HKD',
    listingCount: 1, complete: true, source: 'https://www.moretickets.com/pick-seat',
    listings: [{ section: 'Gallery C', seat: 'Seat14-15', price: 7000 }]
  }));
  const c = await chartFixture(env);
  c.state.selectedDate = d;
  c.state.chartQuantity = '2';
  c.state.points = [{ observedAt, snapshotSlot: slot, price: 7000, source: 'moretickets', quantity: 2 }];
  await c.event('pointerdown', { clientX: 100 });
  await c.event('pointermove', { clientX: 320, buttons: 1 });
  await c.event('click');
  assert.equal(c.calls.length, 0);
  await c.event('pointerdown');
  await c.event('click');
  assert.equal(c.calls.length, 1);
  assert.equal(c.calls[0], '/api/show-detail?date=' + d + '&slot=' + encodeURIComponent(slot) + '&quantity=2');
  assert.ok(c.node('snapModalBody').innerHTML.includes('14-15'));
  await c.event('keydown', { key: 'ArrowRight' });
  await c.event('keydown', { key: 'Enter' });
  assert.equal(c.calls.length, 2);
  c.state.chartQuantity = 'all';
  await c.event('pointerdown');
  await c.event('click');
  assert.equal(c.calls.length, 2);
});

test('switching chart contexts clears old points and late same-key replies cannot repaint a newer chart', async () => {
  const { env } = buildEnv(), pending = [];
  const c = await chartFixture(env, () => new Promise(resolve => pending.push(resolve)));
  c.state.points = [{ price: 9999, source: 'moretickets', observedAt: '2026-12-11T02:00:00.000Z' }];
  // Duplicate requests can happen after clicking another date and returning before the first reply.
  c.state.selectedDate = '2027-02-17';
  const p1 = c.loadSeries(c.state.selectedDate, '1', 'all');
  assert.equal(c.state.points.length, 0);
  const p2 = c.loadSeries(c.state.selectedDate, '1', 'all');
  pending[1](Response.json({ points: [{ price: 7000, source: 'moretickets', observedAt: '2026-12-11T03:00:00.000Z' }] }));
  await p2;
  pending[0](Response.json({ points: [{ price: 6500, source: 'moretickets', observedAt: '2026-12-11T02:50:00.000Z' }] }));
  await p1;
  assert.equal(c.state.points[0].price, 7000);
});
