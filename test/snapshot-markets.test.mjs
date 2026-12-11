import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';

const file = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const worker = (await import('data:text/javascript;base64,' + Buffer.from(file('public/_worker.js')).toString('base64'))).default;
const date = '2027-01-09';
const slot = '2026-12-10T04:36:00.000Z';
const observedAt = '2026-12-10T04:37:06.127Z';
const suffix = '/' + date + '/snapshot/' + encodeURIComponent(slot);

function adapter(db) {
  return {
    prepare(sql) { return { bind(...args) { return { all: async () => ({results: db.prepare(sql).all(...args)}) }; } }; },
    batch: statements => Promise.all(statements.map(s => s.all()))
  };
}

function fixture({quotes = true, pairListings = true, expired = false, corrected = false} = {}) {
  const db = new DatabaseSync(':memory:');
  const pairs = new DatabaseSync(':memory:');
  db.exec(file('migrations/0001_history.sql') + file('migrations/0002_detailed.sql'));
  pairs.exec(file('pairs-migrations/0001_pairs.sql'));
  db.exec('CREATE TABLE piaoniu_price_observations (show_date TEXT, quantity INTEGER, observed_at TEXT, cny_cents INTEGER, fx_date TEXT, eur_cny REAL, eur_hkd REAL, face_hkd INTEGER)');
  db.exec(file('migrations/0007_piaoniu_corrections.sql'));
  const add = db.prepare('INSERT INTO piaoniu_price_observations VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  const quote = (show, qty, time, cny, face) => add.run(show, qty, time, cny, '2026-12-09', 7.2617, 8.5164, face);
  if (quotes) {
    quote(date, 1, expired ? '2026-12-10T03:37:06.126Z' : '2026-12-10T04:33:52.909Z', 421300, 980);
    quote(date, 2, expired ? '2026-12-10T03:37:06.127Z' : '2026-12-10T04:33:55.000Z', 674900, 1280);
    if (!corrected) {
      quote(date, 1, '2026-12-10T04:37:06.128Z', 100, 980);
      quote(date, 2, '2026-12-10T04:37:06.128Z', 100, 980);
    } else {
      quote(date, 1, '2026-12-10T04:03:24.470Z', 674700, 980);
      db.prepare('INSERT INTO piaoniu_observation_corrections VALUES (?, ?, ?, ?, ?, ?)').run(date, 1, '2026-12-10T04:33:52.909Z', 421300, '2026-12-11T04:00:00.000Z', 'previous_show_carryover');
      assert.equal(db.prepare('SELECT COUNT(*) n FROM piaoniu_price_observations WHERE show_date=? AND cny_cents=421300').get(date).n, 1);
      db.prepare('INSERT INTO observations VALUES (?,?)').run(observedAt, JSON.stringify({[date]:7000}));
    }
    quote('2027-01-07', 1, '2026-12-10T04:33:59.000Z', 100, 980);
  }
  const record = {showDate: date, scheduledFor: slot, observedAt, source: 'https://www.moretickets.com/pick-seat?sessionId=fixture', currency: 'HKD', complete: true};
  const listing = {section: 'Gallery F', seat: 'Seat25-26', ticketType: 'Physical Ticket', flags: ['Best Price', 'Receiving email required', 'fixture@example.com']};
  db.prepare('INSERT INTO detailed_observations VALUES (?, ?, ?, ?)').run(date, slot, observedAt, JSON.stringify({...record, quantity: 1, listingCount: 1, cheapestVisible: 7000, listings: [{...listing, price: 7000}]}));
  pairs.prepare('INSERT INTO pair_observations VALUES (?, ?, ?, ?)').run(date, slot, observedAt, JSON.stringify({...record, quantity: 2, adjacent: true, listingCount: pairListings ? 1 : 0, cheapestVisible: pairListings ? 7800 : null, listings: pairListings ? [{...listing, price: 7800}] : []}));
  return {DB: adapter(db), PAIRS_DB: adapter(pairs)};
}

async function rendered(path, env = fixture()) {
  const r = await worker.fetch(new Request('https://eason-moretickets-dashboard.pages.dev' + path), env);
  assert.equal(r.status, 200);
  return await r.text();
}

function rowPrices(html) {
  const body = html.match(/<tbody(?: [^>]*)?>(.*?)<\/tbody>/s)?.[1] || '';
  return [...body.matchAll(/HK\$([\d,]+)(?=<\/b>|<\/td>)/g)].map(m => Number(m[1].replaceAll(',', '')));
}

test('the single snapshot inserts the matching market quote into the same price-sorted table', async () => {
  const html = await rendered('/detailed' + suffix);
  assert.deepEqual(rowPrices(html), [4941, 7000]);
  assert.match(html, /隨機 \(HK\$980\)/);
  assert.match(html, /<td[^>]*>票牛<\/td>/);
  assert.match(html, /12:33:52/);
  assert.match(html, /需要接收電郵/);
  assert.doesNotMatch(html, /fixture@example/);
  assert.doesNotMatch(html, /人民幣|4213|HK\$7,915/);
});

test('the pair snapshot uses the two-ticket quote without presenting it as guaranteed adjacent', async () => {
  const html = await rendered('/pairs' + suffix);
  assert.deepEqual(rowPrices(html), [7800, 7915]);
  assert.match(html, /隨機 \(HK\$1,280\)/);
  assert.match(html, /不保證連座/);
  assert.doesNotMatch(html, /HK\$4,941/);
});

test('a pair snapshot still shows a market quote when MoreTickets has no adjacent listings', async () => {
  const html = await rendered('/pairs' + suffix, fixture({pairListings: false}));
  assert.deepEqual(rowPrices(html), [7915]);
  assert.match(html, /不保證連座/);
});

test('the renderer leaves a MoreTickets-only snapshot intact when no 票牛 quote was recorded', async () => {
  const html = await rendered('/detailed' + suffix, fixture({quotes: false}));
  assert.deepEqual(rowPrices(html), [7000]);
  assert.doesNotMatch(html, /<td[^>]*>票牛<\/td>/);
});

test('snapshots use the same one-hour quote window as the chart', async () => {
  const env = fixture({expired: true});
  assert.deepEqual(rowPrices(await rendered('/detailed' + suffix, env)), [7000]);
  assert.deepEqual(rowPrices(await rendered('/pairs' + suffix, env)), [7800, 7915]);
  const modal = JSON.parse(await rendered('/api/show-detail?date=' + date + '&slot=' + encodeURIComponent(slot), env));
  assert.deepEqual(modal.piaoniuPrices.map(q => q.quantity), [2]);
});

test('a reviewed carryover is excluded from the table, modal and trend without discarding a valid pair quote', async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-10T04:45:00.000Z')});
  const env = fixture({corrected: true});
  assert.deepEqual(rowPrices(await rendered('/detailed' + suffix, env)), [7000, 7913]);
  assert.deepEqual(rowPrices(await rendered('/pairs' + suffix, env)), [7800, 7915]);
  const detail = JSON.parse(await rendered('/api/show-detail?date=' + date + '&slot=' + encodeURIComponent(slot), env));
  assert.deepEqual(detail.piaoniuPrices.map(p => p.estimatedHkd), [7913, 7915]);
  const series = JSON.parse(await rendered('/api/series?date=' + date + '&days=all', env));
  assert.deepEqual(series.points.map(p => p.price), [7913, 7913, 7000]);
  const overview = JSON.parse(await rendered('/api/shows', env));
  assert.equal(overview.latest[date].price, 7000);
});
