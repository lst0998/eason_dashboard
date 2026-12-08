const MORETICKETS_URL = "https://www.moretickets.com/show-detail/easonchan-hongkong-2026-concert?lang=en-US";
const RETENTION_SINCE = "2026-12-08T05:00:00.000Z";

const initial = {
  albums: {
    "2026-12-12": "《陳奕迅》",
    "2026-12-13": "《與我常在》",
    "2026-12-16": "《I Had A Great Time!》",
    "2026-12-17": "《The Easy Ride》",
    "2026-12-19": "《H3M》",
    "2026-12-20": "《Taste the Atmosphere》、《Stranger Under My Skin》",
    "2026-12-23": "《不想放手》",
    "2026-12-24": "《4 A Change》、《幸福》、《新生活》",
    "2026-12-26": "《黑・白・灰》",
    "2026-12-27": "《Special Thanks To…》",
    "2027-01-06": "《What’s Going On…?》",
    "2027-01-07": "《認了吧》",
    "2027-01-09": "《Life Continues…》、《Time Flies》",
    "2027-01-10": "《Other Solidays?》",
    "2027-01-23": "《天佑愛人》",
    "2027-01-24": "《Listen To Eason Chan》",
    "2027-01-27": "《Nothing Really Matters》",
    "2027-01-28": "《怎麼樣》",
    "2027-01-30": "《The Line-Up》",
    "2027-01-31": "《Live For Today》",
    "2027-02-12": "《打得火熱》",
    "2027-02-13": "《It’s Me 反正是我》",
    "2027-02-16": "《上五樓的快活》",
    "2027-02-17": "《我的快樂時代》",
    "2027-02-19": "《Shall We Dance? Shall We Talk!》",
    "2027-02-20": "《U87》"
  },
  history: []
};

const showDates = Object.keys(initial.albums);
const detailSections = ["Stalls", "Circle", "Gallery"];

const responseHeaders = {
  "cache-control": "no-store",
  "x-content-type-options": "nosniff"
};

const htmlHeaders = {
  ...responseHeaders,
  "content-type": "text/html; charset=utf-8",
  "referrer-policy": "same-origin",
  "x-frame-options": "SAMEORIGIN"
};

const json = (body, status = 200) => Response.json(body, { status, headers: responseHeaders });
const html = (body, status = 200) => new Response(body, { status, headers: htmlHeaders });

const esc = (t) =>
  String(t ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));

const safePrice = (n) => Number.isSafeInteger(n) && n > 0 && n <= 1000000;
const hkPrice = (p) => (Number.isFinite(p) ? "HK$" + p.toLocaleString("en-HK") : "—");

const hkTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Hong_Kong",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23"
});

const showDateFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Hong_Kong",
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric"
});

const showShortFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Hong_Kong",
  weekday: "short",
  day: "numeric",
  month: "short"
});

const histTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Hong_Kong",
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23"
});

const stamp = (o) => histTime.format(new Date(o.observedAt)) + " HKT";
const slotPath = (s) => encodeURIComponent(s);

function clean(input) {
  if (
    !input ||
    typeof input.observedAt !== "string" ||
    !input.prices ||
    Array.isArray(input.prices) ||
    typeof input.prices !== "object"
  ) {
    return null;
  }
  const t = Date.parse(input.observedAt);
  if (!Number.isFinite(t) || t < Date.parse("2026-12-08T00:00:00Z") || t > Date.now() + 300000) {
    return null;
  }
  const pairs = Object.entries(input.prices);
  if (
    !pairs.length ||
    pairs.some(([d, p]) => !Object.hasOwn(initial.albums, d) || !Number.isSafeInteger(p) || p < 1 || p > 1000000)
  ) {
    return null;
  }
  return {
    observedAt: new Date(t).toISOString(),
    prices: Object.fromEntries(pairs)
  };
}

function merge(rows) {
  const combined = new Map(initial.history.map((o) => [o.observedAt, o]));
  for (const v of rows) {
    let p;
    try {
      p = JSON.parse(v.prices);
    } catch {
      continue;
    }
    combined.set(v.observed_at, { observedAt: v.observed_at, prices: p });
  }
  return [...combined.values()].sort((a, b) => a.observedAt.localeCompare(b.observedAt));
}

const visibleText = (v) =>
  typeof v === "string" && !/@|https?:|\b\d{8,}\b/i.test(v)
    ? v.replace(/[\x00-\x1f]/g, " ").trim().slice(0, 160)
    : "";

function cleanListings(o) {
  if (!Array.isArray(o.listings) || !o.listings.length || o.listings.length > 500) return {};
  const fields = ["section", "seat", "ticketType", "delivery", "seller", "flags"];
  const listings = o.listings
    .filter((x) => safePrice(x?.price))
    .map((x) => ({
      price: x.price,
      ...Object.fromEntries(fields.map((k) => [k, visibleText(x[k])])),
      id: visibleText(x.id)
    }));
  if (!listings.length) return {};
  return {
    listings,
    complete: o.complete === true && listings.length === o.listings.length && listings.length === o.listingCount
  };
}

function cleanDetail(o) {
  if (!o || !Object.hasOwn(initial.albums, o.showDate) || o.currency !== "HKD" || o.quantity !== 1 || !safePrice(o.cheapestVisible)) {
    return null;
  }
  if (!Number.isFinite(Date.parse(o.observedAt)) || !Number.isFinite(Date.parse(o.scheduledFor)) || Date.parse(o.observedAt) > Date.now() + 300000) {
    return null;
  }
  let source;
  try {
    source = new URL(o.source);
  } catch {
    return null;
  }
  if (source.origin !== "https://www.moretickets.com" || source.pathname !== "/pick-seat") return null;
  const sectionMin = {};
  for (const k of detailSections) {
    const v = o.sectionMin?.[k];
    if (v && safePrice(v.price) && v.price >= o.cheapestVisible) {
      sectionMin[k] = {
        price: v.price,
        row: typeof v.row === "string" && /^[A-Z0-9 -]{1,12}$/i.test(v.row) ? v.row : null
      };
    }
  }
  const cards = cleanListings(o);
  for (const c of cards.listings ?? []) {
    const m = c.section.match(/^(Stalls|Circle|Gallery)\b(?:[（(]Row [^）)]*[）)])?\s*([A-Z0-9 -]{1,12})?$/i);
    if (!m || c.price < o.cheapestVisible) continue;
    const key = detailSections.find((k) => k.toLowerCase() === m[1].toLowerCase());
    if (key && (!sectionMin[key] || c.price < sectionMin[key].price)) {
      sectionMin[key] = { price: c.price, row: m[2] || null };
    }
  }
  return {
    showDate: o.showDate,
    observedAt: new Date(o.observedAt).toISOString(),
    scheduledFor: new Date(o.scheduledFor).toISOString(),
    source: source.href,
    quantity: 1,
    currency: "HKD",
    listingCount: Number.isSafeInteger(o.listingCount) && o.listingCount > 0 ? o.listingCount : null,
    cheapestVisible: o.cheapestVisible,
    sectionMin,
    ...cards
  };
}

function summarizeDetail(o) {
  if (!o) return null;
  return {
    showDate: o.showDate,
    observedAt: o.observedAt,
    scheduledFor: o.scheduledFor,
    source: o.source,
    listingCount: o.listingCount ?? (o.listings ? o.listings.length : null),
    cheapestVisible: o.cheapestVisible,
    sectionMin: o.sectionMin,
    complete: Boolean(o.complete),
    savedCount: o.listings ? o.listings.length : 0
  };
}

const histFields = ["section", "seat", "ticketType", "seller", "delivery", "flags"];
function compareListings(prior, next) {
  if (!prior?.complete || !next?.complete) return null;
  const exact = (c) => JSON.stringify([c.id, c.price, ...histFields.filter((k) => k !== "flags").map((k) => c[k])]);
  const old = prior.listings.map((c) => ({ ...c, matched: false }));
  const unmatched = [];
  for (const a of next.listings) {
    const match = old.find((b) => !b.matched && exact(a) === exact(b));
    if (match) match.matched = true;
    else unmatched.push(a);
  }
  const changed = [];
  const added = [];
  for (const a of unmatched) {
    const candidates = a.id ? old.filter((b) => !b.matched && a.id === b.id) : [];
    if (candidates.length === 1 && unmatched.filter((b) => b.id === a.id).length === 1) {
      const b = candidates[0];
      b.matched = true;
      changed.push([b, a]);
    } else {
      added.push(a);
    }
  }
  return {
    added,
    removed: old.filter((x) => !x.matched),
    changed
  };
}

function downsample(arr, maxPoints = 22) {
  if (arr.length <= maxPoints) return arr;
  const out = [];
  const step = (arr.length - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints; i++) {
    out.push(arr[Math.round(i * step)]);
  }
  return out;
}

async function fetchOverviewData(env) {
  const latest = {};
  for (const o of initial.history) {
    for (const [d, price] of Object.entries(o.prices)) {
      if (!latest[d] || latest[d].observedAt < o.observedAt) {
        latest[d] = { price, observedAt: o.observedAt };
      }
    }
  }

  const since24h = new Date(Math.max(Date.parse(RETENTION_SINCE), Date.now() - 86400000)).toISOString();
  const latestQueries = showDates.map((d) =>
    env.DB.prepare(
      "SELECT observed_at, json_extract(prices, ?) AS price FROM observations WHERE json_extract(prices, ?) IS NOT NULL ORDER BY observed_at DESC LIMIT 1"
    ).bind('$."' + d + '"', '$."' + d + '"')
  );
  const recent24hQuery = env.DB.prepare(
    "SELECT observed_at, prices FROM observations WHERE observed_at >= ? ORDER BY observed_at LIMIT 2500"
  ).bind(since24h);

  const batchResults = await env.DB.batch([...latestQueries, recent24hQuery]);
  showDates.forEach((d, i) => {
    const o = batchResults[i]?.results?.[0];
    if (o && Number.isFinite(o.price) && (!latest[d] || latest[d].observedAt < o.observed_at)) {
      latest[d] = { observedAt: o.observed_at, price: o.price };
    }
  });

  const merged24h = merge(batchResults[showDates.length]?.results || []).filter((o) => o.observedAt >= since24h);
  const stats24h = {};
  for (const d of showDates) {
    const pts = [];
    for (const row of merged24h) {
      const p = row.prices?.[d];
      if (Number.isFinite(p)) pts.push(p);
    }
    if (pts.length) {
      const low = Math.min(...pts);
      const high = Math.max(...pts);
      const open = pts[0];
      const close = latest[d]?.price ?? pts[pts.length - 1];
      stats24h[d] = {
        low,
        high,
        open,
        change: pts.length > 1 ? close - open : 0,
        count: pts.length,
        spark: downsample(pts, 20)
      };
    }
  }

  const details = {};
  try {
    const detailRows = await env.DB.batch(
      showDates.map((d) =>
        env.DB.prepare("SELECT data FROM detailed_observations WHERE show_date = ? ORDER BY scheduled_for DESC LIMIT 1").bind(d)
      )
    );
    showDates.forEach((d, i) => {
      const raw = detailRows[i]?.results?.[0]?.data;
      if (!raw) return;
      try {
        const cleaned = cleanDetail(JSON.parse(raw));
        if (cleaned) details[d] = summarizeDetail(cleaned);
      } catch {}
    });
  } catch {}

  return { albums: initial.albums, latest, stats24h, details };
}

async function fetchShowDetailData(env, date, slot) {
  if (!Object.hasOwn(initial.albums, date)) return null;
  if (slot) {
    let isoSlot;
    try {
      isoSlot = new Date(slot).toISOString();
    } catch {
      return null;
    }
    const [priorRows, newerRows] = await env.DB.batch([
      env.DB.prepare(
        "SELECT data FROM detailed_observations WHERE show_date = ? AND scheduled_for <= ? ORDER BY scheduled_for DESC LIMIT 2"
      ).bind(date, isoSlot),
      env.DB.prepare(
        "SELECT scheduled_for FROM detailed_observations WHERE show_date = ? AND scheduled_for > ? ORDER BY scheduled_for ASC LIMIT 1"
      ).bind(date, isoSlot)
    ]);
    const list = priorRows?.results ?? [];
    const current = list[0] ? cleanDetail(JSON.parse(list[0].data)) : null;
    if (!current || current.scheduledFor !== isoSlot) return null;
    const previous = list[1] ? cleanDetail(JSON.parse(list[1].data)) : null;
    const diff = compareListings(previous, current);
    const nextSlot = newerRows?.results?.[0]?.scheduled_for ?? null;
    return {
      showDate: date,
      album: initial.albums[date],
      current,
      previous: summarizeDetail(previous),
      diff,
      prevSlot: previous?.scheduledFor ?? null,
      nextSlot
    };
  }

  const res = await env.DB.prepare(
    "SELECT data FROM detailed_observations WHERE show_date = ? ORDER BY scheduled_for DESC LIMIT 25"
  )
    .bind(date)
    .all();

  const records = (res?.results ?? [])
    .map((r) => {
      try {
        return cleanDetail(JSON.parse(r.data));
      } catch {
        return null;
      }
    })
    .filter(Boolean);

  const current = records[0] ?? null;
  const previous = records[1] ?? null;
  const latestDiff = current ? compareListings(previous, current) : null;
  const pairs = await currentPair(env, date);
  const singlesWithFlags = annotateSingleOnly(current, pairs);

  const history = records.slice(0, 24).map((rec, idx) => {
    const prev = records[idx + 1] ?? null;
    const d = compareListings(prev, rec);
    return {
      ...summarizeDetail(rec),
      delta: prev ? rec.cheapestVisible - prev.cheapestVisible : null,
      diffCounts: d
        ? { added: d.added.length, removed: d.removed.length, changed: d.changed.length }
        : null
    };
  });

  return {
    showDate: date,
    album: initial.albums[date],
    current: singlesWithFlags,
    pairs,
    allListings: combinedTicketOffers(singlesWithFlags, pairs),
    previous: summarizeDetail(previous),
    diff: latestDiff,
    history
  };
}

const SHARED_CSS = String.raw`
.single-only-row > td { background: rgba(234, 179, 84, 0.17); }
.single-only-row > td:first-child { box-shadow: inset 3px 0 #eab354; }
.single-only-badge { color: #f7cc7f; background: rgba(234, 179, 84, 0.21); }
:root {
  color-scheme: dark;
  --bg: #090b10;
  --bg-elev: #0f1219;
  --surface: #131721;
  --surface-2: #181d29;
  --surface-3: #1f2534;
  --border: rgba(255, 255, 255, 0.08);
  --border-strong: rgba(255, 255, 255, 0.15);
  --text: #f3f5f9;
  --text-secondary: #9ba3b8;
  --text-muted: #687086;
  --accent: #eab354;
  --accent-soft: rgba(234, 179, 84, 0.14);
  --accent-border: rgba(234, 179, 84, 0.35);
  --good: #34d399;
  --good-soft: rgba(52, 211, 153, 0.13);
  --bad: #fb7185;
  --bad-soft: rgba(251, 113, 133, 0.13);
  --info: #7dd3fc;
  --info-soft: rgba(125, 211, 252, 0.12);
  --radius-lg: 16px;
  --radius-md: 12px;
  --radius-sm: 8px;
  --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
  --ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
  --font: "Inter", -apple-system, BlinkMacSystemFont, "PingFang HK", "Hiragino Sans GB", "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif;
}
*, *::before, *::after { box-sizing: border-box; }
html {
  -webkit-tap-highlight-color: transparent;
  -webkit-text-size-adjust: 100%;
  background: var(--bg);
  color: var(--text);
  font-family: var(--font);
  line-height: 1.5;
}
body {
  margin: 0;
  min-height: 100svh;
  background:
    radial-gradient(900px 420px at 15% -10%, rgba(234, 179, 84, 0.08), transparent 60%),
    radial-gradient(800px 400px at 88% -15%, rgba(125, 211, 252, 0.05), transparent 60%),
    var(--bg);
  color: var(--text);
  padding-bottom: env(safe-area-inset-bottom, 0px);
}
a {
  color: inherit;
  text-decoration: none;
}
button, a, [role="button"], summary, select {
  touch-action: manipulation;
}
button, .pill, .seg-btn, .tab-btn, .nav-link, .chip {
  user-select: none;
  -webkit-user-select: none;
}
button, input, select {
  font-family: inherit;
  color: inherit;
}
@media (pointer: coarse) {
  input, select, textarea { font-size: 16px !important; }
}
:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.num {
  font-variant-numeric: tabular-nums;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

/* Top Navigation Shell */
.topbar {
  position: sticky;
  top: 0;
  z-index: 40;
  padding-top: env(safe-area-inset-top, 0px);
  background: rgba(9, 11, 16, 0.84);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border-bottom: 1px solid var(--border);
}
.topbar-inner {
  max-width: 1380px;
  margin: 0 auto;
  padding: 0.65rem clamp(0.9rem, 2.5vw, 1.75rem);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.85rem;
  flex-wrap: wrap;
}
.brand {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  min-width: 0;
}
.brand-mark {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: linear-gradient(145deg, rgba(234, 179, 84, 0.22), rgba(234, 179, 84, 0.05));
  border: 1px solid var(--accent-border);
  display: grid;
  place-items: center;
  color: var(--accent);
  font-weight: 700;
  font-size: 0.92rem;
  flex-shrink: 0;
}
.brand-copy {
  min-width: 0;
}
.brand-eyebrow {
  font-size: 0.68rem;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: var(--accent);
  font-weight: 650;
  display: flex;
  align-items: center;
  gap: 0.4rem;
}
.live-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--good);
  box-shadow: 0 0 0 3px rgba(52, 211, 153, 0.18);
  display: inline-block;
}
.live-dot.loading {
  background: var(--accent);
  box-shadow: 0 0 0 3px rgba(234, 179, 84, 0.2);
}
.live-dot.error {
  background: var(--bad);
  box-shadow: 0 0 0 3px rgba(251, 113, 133, 0.2);
}
.brand-title {
  font-size: 0.98rem;
  font-weight: 680;
  letter-spacing: -0.02em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mode-nav {
  display: inline-flex;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 3px;
  gap: 2px;
}
.nav-link {
  padding: 0.38rem 0.78rem;
  border-radius: 7px;
  font-size: 0.84rem;
  font-weight: 560;
  color: var(--text-secondary);
  border: 0;
  background: transparent;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  transition: transform 140ms var(--ease-out), background-color 140ms ease, color 140ms ease;
}
.nav-link:active {
  transform: scale(0.97);
}
.nav-link.active {
  background: var(--surface-3);
  color: var(--text);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.35);
}
@media (hover: hover) and (pointer: fine) {
  .nav-link:not(.active):hover {
    color: var(--text);
    background: rgba(255, 255, 255, 0.04);
  }
}

.topbar-actions {
  display: flex;
  align-items: center;
  gap: 0.55rem;
}
.sync-label {
  font-size: 0.78rem;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  padding: 0.44rem 0.8rem;
  border-radius: 9px;
  font-size: 0.83rem;
  font-weight: 580;
  border: 1px solid var(--border-strong);
  background: var(--surface-2);
  color: var(--text);
  cursor: pointer;
  transition: transform 140ms var(--ease-out), background-color 140ms ease, border-color 140ms ease;
}
.btn:active {
  transform: scale(0.97);
}
.btn-primary {
  background: var(--accent);
  color: #14110a;
  border-color: transparent;
  font-weight: 660;
}
.btn-subtle {
  background: transparent;
  border-color: var(--border);
  color: var(--text-secondary);
}
@media (hover: hover) and (pointer: fine) {
  .btn:hover {
    background: var(--surface-3);
    border-color: rgba(255, 255, 255, 0.24);
  }
  .btn-primary:hover {
    background: #f3bf67;
    border-color: transparent;
  }
  .btn-subtle:hover {
    color: var(--text);
    background: var(--surface);
  }
}

/* Main Page Container */
.shell {
  max-width: 1380px;
  margin: 0 auto;
  padding: clamp(0.85rem, 2.2vw, 1.5rem) clamp(0.9rem, 2.5vw, 1.75rem) 2.5rem;
}

/* Residency Summary Ribbon */
.pulse-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.75rem;
  margin-bottom: 1rem;
}
.pulse-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: 0.75rem 0.95rem;
  display: flex;
  flex-direction: column;
  gap: 0.18rem;
  min-width: 0;
  text-align: left;
}
button.pulse-card {
  cursor: pointer;
  transition: transform 140ms var(--ease-out), border-color 140ms ease, background-color 140ms ease;
}
button.pulse-card:active {
  transform: scale(0.985);
}
@media (hover: hover) and (pointer: fine) {
  button.pulse-card:hover {
    border-color: var(--border-strong);
    background: var(--surface-2);
  }
}
.pulse-label {
  font-size: 0.72rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-muted);
  font-weight: 620;
}
.pulse-val {
  font-size: 1.18rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  display: flex;
  align-items: baseline;
  gap: 0.45rem;
}
.pulse-sub {
  font-size: 0.8rem;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Badges & Pills */
.badge {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.14rem 0.48rem;
  border-radius: 6px;
  font-size: 0.75rem;
  font-weight: 620;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.badge-good {
  background: var(--good-soft);
  color: var(--good);
}
.badge-bad {
  background: var(--bad-soft);
  color: var(--bad);
}
.badge-neutral {
  background: rgba(255, 255, 255, 0.06);
  color: var(--text-secondary);
}
.badge-accent {
  background: var(--accent-soft);
  color: var(--accent);
}
.badge-info {
  background: var(--info-soft);
  color: var(--info);
}

/* Master-Detail Explorer Layout */
.workspace {
  display: grid;
  grid-template-columns: 360px minmax(0, 1fr);
  gap: 1.1rem;
  align-items: start;
}

/* Show Rail (Sidebar) */
.rail {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  display: flex;
  flex-direction: column;
  position: sticky;
  top: 4.1rem;
  max-height: calc(100dvh - 5rem);
  overflow: hidden;
}
.rail-head {
  padding: 0.85rem;
  border-bottom: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  background: var(--surface);
}
.search-box {
  position: relative;
  display: flex;
  align-items: center;
}
.search-box input {
  width: 100%;
  background: var(--bg-elev);
  border: 1px solid var(--border);
  border-radius: 9px;
  padding: 0.48rem 2rem 0.48rem 0.75rem;
  font-size: 0.85rem;
  color: var(--text);
  transition: border-color 140ms ease;
}
.search-box input::placeholder {
  color: var(--text-muted);
}
.search-box input:focus {
  outline: none;
  border-color: var(--accent);
}
.search-hint, .search-clear {
  position: absolute;
  right: 0.5rem;
  font-size: 0.72rem;
  color: var(--text-muted);
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: 5px;
  padding: 0.05rem 0.36rem;
}
.search-clear {
  cursor: pointer;
  color: var(--text-secondary);
}

.filter-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem;
  flex-wrap: wrap;
}
.chip-group {
  display: flex;
  gap: 0.28rem;
  flex-wrap: wrap;
}
.chip {
  padding: 0.24rem 0.54rem;
  border-radius: 7px;
  font-size: 0.75rem;
  font-weight: 560;
  border: 1px solid transparent;
  background: rgba(255, 255, 255, 0.04);
  color: var(--text-secondary);
  cursor: pointer;
  transition: transform 130ms var(--ease-out), background-color 130ms ease, color 130ms ease;
}
.chip:active {
  transform: scale(0.96);
}
.chip.active {
  background: var(--accent-soft);
  color: var(--accent);
  border-color: var(--accent-border);
}
@media (hover: hover) and (pointer: fine) {
  .chip:not(.active):hover {
    background: rgba(255, 255, 255, 0.08);
    color: var(--text);
  }
}

.mini-select {
  background: var(--bg-elev);
  border: 1px solid var(--border);
  border-radius: 7px;
  padding: 0.22rem 0.48rem;
  font-size: 0.75rem;
  color: var(--text-secondary);
  cursor: pointer;
}

.rail-list {
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 0.4rem;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.show-item {
  width: 100%;
  border: 1px solid transparent;
  background: transparent;
  border-radius: 10px;
  padding: 0.62rem 0.72rem;
  text-align: left;
  cursor: pointer;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 0.55rem;
  align-items: center;
  transition: background-color 120ms ease, border-color 120ms ease;
}
.show-item:active {
  transform: scale(0.99);
}
.show-item.active {
  background: var(--surface-2);
  border-color: var(--accent-border);
}
@media (hover: hover) and (pointer: fine) {
  .show-item:not(.active):hover {
    background: rgba(255, 255, 255, 0.035);
  }
}
.show-item-meta {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.75rem;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}
.show-item-date {
  color: var(--text-secondary);
  font-weight: 600;
}
.show-item.active .show-item-date {
  color: var(--accent);
}
.show-item-album {
  font-size: 0.88rem;
  font-weight: 580;
  color: var(--text);
  margin-top: 0.12rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.show-item-right {
  text-align: right;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.18rem;
}
.show-item-price {
  font-size: 0.92rem;
  font-weight: 680;
  font-variant-numeric: tabular-nums;
}
.show-item-sub {
  display: flex;
  align-items: center;
  gap: 0.35rem;
}
.spark-svg {
  width: 48px;
  height: 16px;
  display: block;
  overflow: visible;
}

/* Mobile Show Switcher Bar (Hidden on Desktop) */
.mobile-picker-bar {
  display: none;
}

/* Right Stage / Cards */
.stage {
  display: flex;
  flex-direction: column;
  gap: 0.95rem;
  min-width: 0;
}
.panel {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  padding: clamp(0.95rem, 2.2vw, 1.35rem);
}

/* Show Hero Header */
.hero-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
}
.hero-eyebrow {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  flex-wrap: wrap;
  font-size: 0.75rem;
  color: var(--text-muted);
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}
.hero-title {
  margin: 0.25rem 0 0.15rem;
  font-size: clamp(1.45rem, 3vw, 2rem);
  font-weight: 740;
  letter-spacing: -0.03em;
  line-height: 1.15;
}
.hero-album {
  font-size: clamp(1.02rem, 2vw, 1.22rem);
  color: var(--accent);
  font-weight: 600;
  margin: 0;
}
.hero-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

/* KPI + Section Floors Grid */
.kpi-grid {
  display: grid;
  grid-template-columns: 1.1fr 1.1fr 1.6fr;
  gap: 0.75rem;
  margin-top: 1.05rem;
}
.kpi-box {
  background: var(--bg-elev);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: 0.8rem 0.95rem;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 0.35rem;
}
.kpi-label {
  font-size: 0.74rem;
  color: var(--text-muted);
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem;
}
.kpi-main {
  font-size: clamp(1.35rem, 2.5vw, 1.7rem);
  font-weight: 740;
  letter-spacing: -0.025em;
  font-variant-numeric: tabular-nums;
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
  flex-wrap: wrap;
}
.kpi-foot {
  font-size: 0.77rem;
  color: var(--text-secondary);
  font-variant-numeric: tabular-nums;
}

/* Range Gauge */
.range-bar-wrap {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  margin-top: 0.15rem;
}
.range-track {
  height: 6px;
  border-radius: 999px;
  background: var(--surface-3);
  position: relative;
  overflow: visible;
}
.range-fill {
  position: absolute;
  top: 50%;
  width: 11px;
  height: 11px;
  border-radius: 50%;
  background: var(--accent);
  border: 2px solid var(--bg-elev);
  transform: translate(-50%, -50%);
  box-shadow: 0 0 0 3px rgba(234, 179, 84, 0.22);
}
.range-ends {
  display: flex;
  justify-content: space-between;
  font-size: 0.77rem;
  color: var(--text-secondary);
  font-variant-numeric: tabular-nums;
}

/* Section Floors Strip inside KPI */
.sections-mini {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.5rem;
  margin-top: 0.1rem;
}
.sec-tile {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 9px;
  padding: 0.48rem 0.6rem;
}
.sec-name {
  font-size: 0.72rem;
  color: var(--text-muted);
  font-weight: 600;
}
.sec-price {
  font-size: 0.98rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  margin-top: 0.08rem;
}
.sec-row {
  font-size: 0.71rem;
  color: var(--text-secondary);
}

/* Chart Panel */
.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
  margin-bottom: 0.75rem;
}
.panel-title {
  margin: 0;
  font-size: 1rem;
  font-weight: 660;
  letter-spacing: -0.015em;
}
.panel-sub {
  font-size: 0.8rem;
  color: var(--text-secondary);
  margin: 0.15rem 0 0;
  font-variant-numeric: tabular-nums;
}
.seg-group {
  display: inline-flex;
  background: var(--bg-elev);
  border: 1px solid var(--border);
  border-radius: 9px;
  padding: 2px;
  gap: 2px;
}
.seg-btn {
  border: 0;
  background: transparent;
  color: var(--text-secondary);
  font-size: 0.77rem;
  font-weight: 620;
  padding: 0.3rem 0.62rem;
  border-radius: 7px;
  cursor: pointer;
  transition: transform 130ms var(--ease-out), background-color 130ms ease, color 130ms ease;
}
.seg-btn:active {
  transform: scale(0.96);
}
.seg-btn.active {
  background: var(--surface-3);
  color: var(--text);
}

.chart-readout {
  min-height: 1.5rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  flex-wrap: wrap;
  font-size: 0.81rem;
  color: var(--text-secondary);
  font-variant-numeric: tabular-nums;
  margin-bottom: 0.4rem;
}
.chart-wrap {
  position: relative;
  width: 100%;
  touch-action: pan-y;
}
#chart {
  width: 100%;
  height: 265px;
  display: block;
  overflow: visible;
  cursor: crosshair;
}
#chart text {
  fill: var(--text-muted);
  font-size: 11.5px;
  font-family: var(--font);
  font-variant-numeric: tabular-nums;
}

/* Detail Tabs */
.tabs-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
  border-bottom: 1px solid var(--border);
  padding-bottom: 0.7rem;
  margin-bottom: 0.9rem;
}
.tab-list {
  display: flex;
  gap: 0.35rem;
  flex-wrap: wrap;
}
.tab-btn {
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-secondary);
  font-size: 0.85rem;
  font-weight: 600;
  padding: 0.42rem 0.78rem;
  border-radius: 8px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  transition: transform 130ms var(--ease-out), background-color 130ms ease, color 130ms ease;
}
.tab-btn:active {
  transform: scale(0.97);
}
.tab-btn.active {
  background: var(--surface-2);
  color: var(--text);
  border-color: var(--border-strong);
}
.tab-count {
  font-size: 0.72rem;
  padding: 0.06rem 0.4rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.07);
  color: var(--text-secondary);
  font-variant-numeric: tabular-nums;
}
.tab-btn.active .tab-count {
  background: var(--accent-soft);
  color: var(--accent);
}

/* Diff Banner & Diff Lists */
.diff-banner {
  background: var(--bg-elev);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: 0.75rem 0.9rem;
  margin-bottom: 0.85rem;
}
.diff-banner-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
  flex-wrap: wrap;
  font-size: 0.84rem;
}
.diff-groups {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
  gap: 0.75rem;
  margin-top: 0.75rem;
}
.diff-group {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 0.7rem 0.8rem;
}
.diff-group h4 {
  margin: 0 0 0.45rem;
  font-size: 0.78rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  display: flex;
  align-items: center;
  gap: 0.4rem;
}
.diff-items {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  max-height: 240px;
  overflow-y: auto;
}
.diff-items li {
  font-size: 0.81rem;
  color: var(--text-secondary);
  padding: 0.38rem 0.5rem;
  background: var(--bg-elev);
  border-radius: 7px;
  border: 1px solid var(--border);
  font-variant-numeric: tabular-nums;
}

/* Tables & Controls */
.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.65rem;
  flex-wrap: wrap;
  margin-bottom: 0.8rem;
}
.toolbar-left, .toolbar-right {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  flex-wrap: wrap;
}
.input-sm {
  background: var(--bg-elev);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 0.36rem 0.65rem;
  font-size: 0.82rem;
  color: var(--text);
  min-width: 185px;
}
.input-sm:focus {
  outline: none;
  border-color: var(--accent);
}

.table-wrap {
  overflow-x: auto;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--bg-elev);
}
table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.85rem;
  font-variant-numeric: tabular-nums;
}
th {
  text-align: left;
  padding: 0.62rem 0.75rem;
  font-size: 0.73rem;
  font-weight: 640;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
  border-bottom: 1px solid var(--border);
  background: rgba(255, 255, 255, 0.02);
  white-space: nowrap;
}
td {
  padding: 0.62rem 0.75rem;
  border-bottom: 1px solid var(--border);
  vertical-align: middle;
}
tbody tr:last-child td {
  border-bottom: 0;
}
@media (hover: hover) and (pointer: fine) {
  tbody tr:hover {
    background: rgba(255, 255, 255, 0.025);
  }
}
.num-right {
  text-align: right;
}

/* Section Tag Pills */
.sec-pill {
  display: inline-flex;
  align-items: center;
  padding: 0.12rem 0.45rem;
  border-radius: 5px;
  font-size: 0.74rem;
  font-weight: 620;
}
.sec-Stalls { background: rgba(234, 179, 84, 0.14); color: #f3c169; }
.sec-Circle { background: rgba(125, 211, 252, 0.13); color: #7dd3fc; }
.sec-Gallery { background: rgba(167, 139, 250, 0.14); color: #c4b5fd; }

/* Snapshot Timeline List */
.timeline {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}
.snap-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
  padding: 0.68rem 0.85rem;
  background: var(--bg-elev);
  border: 1px solid var(--border);
  border-radius: 10px;
  font-size: 0.84rem;
  font-variant-numeric: tabular-nums;
}
.snap-row-left {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  flex-wrap: wrap;
}
.snap-time {
  font-weight: 620;
  color: var(--text);
}
.snap-row-right {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  flex-wrap: wrap;
}

/* Matrix Cards View */
.matrix-cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr));
  gap: 0.85rem;
}
.m-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: 0.95rem;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 0.75rem;
}
.m-card-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.5rem;
}
.m-card-date {
  font-size: 0.95rem;
  font-weight: 680;
}
.m-card-album {
  font-size: 0.84rem;
  color: var(--accent);
  margin-top: 0.15rem;
}

/* Empty & Notice States */
.empty-state {
  padding: 2rem 1rem;
  text-align: center;
  color: var(--text-secondary);
  font-size: 0.88rem;
  background: var(--bg-elev);
  border: 1px dashed var(--border-strong);
  border-radius: var(--radius-md);
}

/* Modal / Drawer for Inline Snapshot & Mobile Show Picker */
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 60;
  background: rgba(4, 6, 10, 0.72);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  display: grid;
  place-items: center;
  padding: 1rem;
  opacity: 0;
  pointer-events: none;
  transition: opacity 180ms ease;
}
.backdrop.open {
  opacity: 1;
  pointer-events: auto;
}
.modal-card {
  width: min(960px, 100%);
  max-height: min(86dvh, 820px);
  background: var(--surface);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-lg);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  transform: scale(0.96);
  transition: transform 200ms var(--ease-out);
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.55);
}
.backdrop.open .modal-card {
  transform: scale(1);
}
.modal-head {
  padding: 0.95rem 1.15rem;
  border-bottom: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}
.modal-body {
  padding: 1rem 1.15rem;
  overflow-y: auto;
  overscroll-behavior: contain;
}

/* Breadcrumbs for SSR Detail Routes */
.breadcrumbs {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  flex-wrap: wrap;
  font-size: 0.82rem;
  color: var(--text-muted);
  margin-bottom: 0.9rem;
}
.breadcrumbs a {
  color: var(--text-secondary);
}
@media (hover: hover) and (pointer: fine) {
  .breadcrumbs a:hover { color: var(--accent); }
}

/* Footer */
.site-footer {
  margin-top: 2rem;
  padding-top: 1.1rem;
  border-top: 1px solid var(--border);
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
  font-size: 0.79rem;
  color: var(--text-muted);
}
.site-footer a {
  color: var(--accent);
}
kbd {
  font-family: var(--font);
  font-size: 0.7rem;
  padding: 0.08rem 0.36rem;
  border-radius: 4px;
  background: var(--surface-2);
  border: 1px solid var(--border-strong);
  color: var(--text-secondary);
}

/* Responsive Breakpoints */
@media (max-width: 1024px) {
  .pulse-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .kpi-grid {
    grid-template-columns: 1fr 1fr;
  }
  .kpi-grid > :nth-child(3) {
    grid-column: 1 / -1;
  }
}

.rail-sheet-top {
  display: none;
}

@media (max-width: 920px) {
  .workspace {
    grid-template-columns: 1fr;
  }
  .rail-sheet-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-bottom: 0.25rem;
  }
  .rail-sheet-title {
    font-size: 0.88rem;
    font-weight: 680;
  }
  .rail {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    top: auto;
    z-index: 70;
    max-height: 82dvh;
    border-radius: 18px 18px 0 0;
    border-bottom: 0;
    transform: translateY(105%);
    transition: transform 260ms var(--ease-drawer);
    padding-bottom: env(safe-area-inset-bottom, 0px);
    box-shadow: 0 -16px 48px rgba(0, 0, 0, 0.6);
  }
  .rail.sheet-open {
    transform: translateY(0);
  }
  .sheet-backdrop {
    position: fixed;
    inset: 0;
    z-index: 65;
    background: rgba(4, 6, 10, 0.68);
    opacity: 0;
    pointer-events: none;
    transition: opacity 200ms ease;
  }
  .sheet-backdrop.open {
    opacity: 1;
    pointer-events: auto;
  }
  .mobile-picker-bar {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    position: sticky;
    top: 3.7rem;
    z-index: 30;
    background: rgba(15, 18, 25, 0.94);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    border: 1px solid var(--border-strong);
    border-radius: 12px;
    padding: 0.42rem;
    margin-bottom: 0.75rem;
  }
  .mobile-picker-trigger {
    flex: 1;
    min-width: 0;
    border: 0;
    background: var(--surface-2);
    border-radius: 8px;
    padding: 0.45rem 0.7rem;
    text-align: left;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }
  .mobile-picker-title {
    font-size: 0.85rem;
    font-weight: 650;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .mobile-step-btn {
    width: 36px;
    height: 36px;
    border-radius: 8px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    font-size: 1rem;
    cursor: pointer;
    display: grid;
    place-items: center;
    flex-shrink: 0;
  }
  .mobile-step-btn:active, .mobile-picker-trigger:active {
    transform: scale(0.96);
  }
}

@media (max-width: 680px) {
  .mode-nav {
    order: 3;
    width: 100%;
    display: grid;
    grid-template-columns: 1fr 1fr;
  }
  .nav-link {
    justify-content: center;
  }
  .mobile-picker-bar {
    top: 6.35rem;
  }
}

@media (max-width: 600px) {
  .pulse-grid {
    grid-template-columns: 1fr 1fr;
    gap: 0.55rem;
  }
  .pulse-card {
    padding: 0.65rem 0.75rem;
  }
  .pulse-val {
    font-size: 1.02rem;
  }
  .kpi-grid {
    grid-template-columns: 1fr;
  }
  .sync-label, .kbd-legend {
    display: none;
  }
  #chart {
    height: 225px;
  }
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
`;

function renderTopBar(activeMode, extraRightHtml = "") {
  const isExplorer = activeMode === "explorer";
  const isMatrix = activeMode === "matrix";
  return (
    '<header class="topbar"><div class="topbar-inner">' +
    '<a class="brand" href="/">' +
    '<div class="brand-mark" aria-hidden="true">EC</div>' +
    '<div class="brand-copy">' +
    '<div class="brand-eyebrow"><span id="liveDot" class="live-dot"></span>Recording Sessions · HK</div>' +
    '<div class="brand-title">Eason MoreTickets Watch</div>' +
    "</div></a>" +
    '<nav class="mode-nav" aria-label="Dashboard views">' +
    '<a href="/" id="navExplorer" class="nav-link' + (isExplorer ? " active" : "") + '">Show Explorer</a>' +
    '<a href="/detailed" id="navMatrix" class="nav-link' + (isMatrix ? " active" : "") + '">All 26 Shows</a>' +
    '<a href="/pairs" class="nav-link">Pair Archive</a>' +
    "</nav>" +
    '<div class="topbar-actions">' +
    extraRightHtml +
    '<a class="btn btn-subtle" href="' + MORETICKETS_URL + '" target="_blank" rel="noopener">MoreTickets ↗</a>' +
    "</div></div></header>"
  );
}

const CLIENT_SCRIPT = String.raw`
'use strict';
(function () {
  var E = function (id) { return document.getElementById(id); };
  var MORETICKETS_URL = 'https://www.moretickets.com/show-detail/easonchan-hongkong-2026-concert?lang=en-US';
  var SECTIONS = ['Stalls', 'Circle', 'Gallery'];

  var state = {
    mode: 'explorer',
    albums: {},
    showDates: [],
    latest: {},
    stats24h: {},
    details: {},
    selectedDate: '',
    range: '1',
    points: [],
    detailCache: {},
    activeTab: 'listings',
    railSearch: '',
    railMonth: 'all',
    railSort: 'date',
    listingQuantity: 0,
    listingSection: 'all',
    listingSearch: '',
    listingSort: 'price-asc',
    snapChangesOnly: false,
    showDiffOpen: false,
    matrixSearch: '',
    matrixMonth: 'all',
    matrixSort: 'date',
    matrixLayout: 'table'
  };

  var tf = new Intl.DateTimeFormat('en-HK', {
    timeZone: 'Asia/Hong_Kong', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  });
  var fullTf = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Hong_Kong', day: 'numeric', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  });
  var dfFull = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Hong_Kong', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'
  });
  var dfShort = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Hong_Kong', weekday: 'short', day: 'numeric', month: 'short'
  });
  var hktParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Hong_Kong', year: 'numeric', month: '2-digit', day: '2-digit'
  });

  function todayHKT() {
    var parts = hktParts.formatToParts(new Date());
    var y = '', m = '', d = '';
    for (var i = 0; i < parts.length; i++) {
      if (parts[i].type === 'year') y = parts[i].value;
      if (parts[i].type === 'month') m = parts[i].value;
      if (parts[i].type === 'day') d = parts[i].value;
    }
    return y + '-' + m + '-' + d;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function priceFrom(n) {
    return Number.isFinite(n) ? 'HK$' + n.toLocaleString('en-HK') + '+' : '—';
  }
  function priceExact(n) {
    return Number.isFinite(n) ? 'HK$' + n.toLocaleString('en-HK') : '—';
  }
  function fmtTime(t) {
    if (!t) return '—';
    var d = new Date(t);
    return Number.isFinite(d.getTime()) ? tf.format(d) : '—';
  }
  function fmtFullTime(t) {
    if (!t) return '—';
    var d = new Date(t);
    return Number.isFinite(d.getTime()) ? fullTf.format(d) + ' HKT' : '—';
  }
  function fmtShowFull(d) {
    return dfFull.format(new Date(d + 'T00:00:00Z'));
  }
  function fmtShowShort(d) {
    return dfShort.format(new Date(d + 'T00:00:00Z'));
  }
  function isWeekend(d) {
    var day = new Date(d + 'T00:00:00Z').getUTCDay();
    return day === 0 || day === 6 || day === 5;
  }
  function deltaBadge(diff, suffix) {
    if (!Number.isFinite(diff)) return '';
    if (diff === 0) return '<span class="badge badge-neutral">0' + (suffix || '') + '</span>';
    var cls = diff < 0 ? 'badge-good' : 'badge-bad';
    var sign = diff < 0 ? '−' : '+';
    return '<span class="badge ' + cls + '">' + sign + 'HK$' + Math.abs(diff).toLocaleString('en-HK') + (suffix || '') + '</span>';
  }

  function sparkSvg(vals, change) {
    if (!vals || vals.length < 2) return '';
    var w = 48, h = 16;
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    if (hi === lo) { lo -= 1; hi += 1; }
    var d = '';
    for (var i = 0; i < vals.length; i++) {
      var x = (i / (vals.length - 1)) * w;
      var y = h - 2 - ((vals[i] - lo) / (hi - lo)) * (h - 4);
      d += (i === 0 ? 'M' : 'L') + x.toFixed(1) + ',' + y.toFixed(1);
    }
    var stroke = change < 0 ? '#34d399' : change > 0 ? '#fb7185' : '#9ba3b8';
    return '<svg class="spark-svg" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true"><path d="' + d + '" fill="none" stroke="' + stroke + '" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  function readUrlState() {
    var u = new URL(window.location.href);
    var sh = u.searchParams.get('show');
    var rg = u.searchParams.get('range');
    var vw = u.searchParams.get('view');
    var tb = u.searchParams.get('tab');
    if (vw === 'matrix') state.mode = 'matrix';
    if (rg && ['1', '7', '30', 'all'].indexOf(rg) !== -1) state.range = rg;
    if (tb && ['listings', 'snapshots', 'readings'].indexOf(tb) !== -1) state.activeTab = tb;
    if (sh) state.selectedDate = sh;
  }

  function syncUrlState() {
    var u = new URL(window.location.href);
    if (state.mode === 'matrix') u.searchParams.set('view', 'matrix');
    else u.searchParams.delete('view');
    if (state.selectedDate) u.searchParams.set('show', state.selectedDate);
    if (state.range !== '1') u.searchParams.set('range', state.range);
    else u.searchParams.delete('range');
    if (state.activeTab !== 'listings') u.searchParams.set('tab', state.activeTab);
    else u.searchParams.delete('tab');
    window.history.replaceState(null, '', u.pathname + u.search);
  }

  function pickDefaultShow() {
    if (state.selectedDate && state.albums[state.selectedDate]) return state.selectedDate;
    var today = todayHKT();
    for (var i = 0; i < state.showDates.length; i++) {
      if (state.showDates[i] >= today) return state.showDates[i];
    }
    return state.showDates[state.showDates.length - 1] || '';
  }

  function setLiveStatus(kind, text) {
    var dot = E('liveDot');
    if (dot) dot.className = 'live-dot' + (kind ? ' ' + kind : '');
    var lbl = E('syncLabel');
    if (lbl && text) lbl.textContent = text;
  }

  function getShowPrice(d) {
    return state.latest[d] && Number.isFinite(state.latest[d].price)
      ? state.latest[d].price
      : (state.details[d] && Number.isFinite(state.details[d].cheapestVisible) ? state.details[d].cheapestVisible : null);
  }

  function renderPulse() {
    var cheapestD = null, cheapestP = Infinity;
    var bestDropD = null, bestDropVal = 0;
    var prices = [];
    var totalListings = 0, detailedChecked = 0;

    for (var i = 0; i < state.showDates.length; i++) {
      var d = state.showDates[i];
      var p = getShowPrice(d);
      if (Number.isFinite(p)) {
        prices.push(p);
        if (p < cheapestP) { cheapestP = p; cheapestD = d; }
      }
      var st = state.stats24h[d];
      if (st && Number.isFinite(st.change) && st.change < bestDropVal) {
        bestDropVal = st.change;
        bestDropD = d;
      }
      var det = state.details[d];
      if (det) {
        detailedChecked++;
        if (Number.isFinite(det.listingCount)) totalListings += det.listingCount;
      }
    }

    var elLowest = E('pulseLowest');
    if (cheapestD) {
      elLowest.innerHTML =
        '<span class="pulse-label">Lowest Entry Night</span>' +
        '<span class="pulse-val">' + priceFrom(cheapestP) + '</span>' +
        '<span class="pulse-sub">' + esc(fmtShowShort(cheapestD) + ' · ' + state.albums[cheapestD]) + '</span>';
      elLowest.onclick = function () { selectShow(cheapestD, true); };
    } else {
      elLowest.innerHTML = '<span class="pulse-label">Lowest Entry Night</span><span class="pulse-val">—</span><span class="pulse-sub">Awaiting first observation</span>';
      elLowest.onclick = null;
    }

    var elDrop = E('pulseDrop');
    if (bestDropD && bestDropVal < 0) {
      elDrop.innerHTML =
        '<span class="pulse-label">Biggest 24h Drop</span>' +
        '<span class="pulse-val" style="color:var(--good)">−HK$' + Math.abs(bestDropVal).toLocaleString('en-HK') + ' <span class="badge badge-good">' + priceFrom(getShowPrice(bestDropD)) + '</span></span>' +
        '<span class="pulse-sub">' + esc(fmtShowShort(bestDropD) + ' · ' + state.albums[bestDropD]) + '</span>';
      elDrop.onclick = function () { selectShow(bestDropD, true); };
    } else {
      elDrop.innerHTML =
        '<span class="pulse-label">24h Price Momentum</span>' +
        '<span class="pulse-val">' + (prices.length ? 'Steady' : '—') + '</span>' +
        '<span class="pulse-sub">' + (prices.length ? 'No net 24h drops recorded yet' : 'Monitoring active') + '</span>';
      elDrop.onclick = null;
    }

    var elSpread = E('pulseSpread');
    if (prices.length) {
      prices.sort(function (a, b) { return a - b; });
      var minP = prices[0], maxP = prices[prices.length - 1];
      elSpread.innerHTML =
        '<span class="pulse-label">Residency Spread (' + prices.length + '/26)</span>' +
        '<span class="pulse-val">' + priceExact(minP) + ' – ' + priceExact(maxP) + '</span>' +
        '<span class="pulse-sub">Median ' + priceFrom(prices[Math.floor(prices.length / 2)]) + ' across tracked shows</span>';
    } else {
      elSpread.innerHTML = '<span class="pulse-label">Residency Spread</span><span class="pulse-val">—</span><span class="pulse-sub">26 Recording Sessions shows</span>';
    }

    var elInv = E('pulseInventory');
    elInv.innerHTML =
      '<span class="pulse-label">1-Ticket Inventory</span>' +
      '<span class="pulse-val">' + (totalListings ? totalListings.toLocaleString('en-HK') + ' listings' : (detailedChecked ? detailedChecked + ' / 26 checked' : '—')) + '</span>' +
      '<span class="pulse-sub">' + detailedChecked + ' of 26 shows checked · 15m cadence</span>';
    elInv.onclick = function () { setMode('matrix'); };
  }

  function filteredShows(search, month, sortKey) {
    var q = search.trim().toLowerCase();
    var list = state.showDates.filter(function (d) {
      if (month === '12' && d.slice(5, 7) !== '12') return false;
      if (month === '01' && d.slice(5, 7) !== '01') return false;
      if (month === '02' && d.slice(5, 7) !== '02') return false;
      if (month === 'wknd' && !isWeekend(d)) return false;
      if (!q) return true;
      var hay = (d + ' ' + fmtShowFull(d) + ' ' + state.albums[d]).toLowerCase();
      return hay.indexOf(q) !== -1;
    });

    list.sort(function (a, b) {
      if (sortKey === 'price') {
        var pa = getShowPrice(a), pb = getShowPrice(b);
        if (pa == null && pb == null) return a.localeCompare(b);
        if (pa == null) return 1;
        if (pb == null) return -1;
        return pa - pb || a.localeCompare(b);
      }
      if (sortKey === 'drop') {
        var ca = state.stats24h[a] ? state.stats24h[a].change : Infinity;
        var cb = state.stats24h[b] ? state.stats24h[b].change : Infinity;
        return ca - cb || a.localeCompare(b);
      }
      if (sortKey === 'stalls' || sortKey === 'circle' || sortKey === 'gallery') {
        var sec = sortKey.charAt(0).toUpperCase() + sortKey.slice(1);
        var sa = state.details[a] && state.details[a].sectionMin && state.details[a].sectionMin[sec] ? state.details[a].sectionMin[sec].price : Infinity;
        var sb = state.details[b] && state.details[b].sectionMin && state.details[b].sectionMin[sec] ? state.details[b].sectionMin[sec].price : Infinity;
        return sa - sb || a.localeCompare(b);
      }
      if (sortKey === 'listings') {
        var la = state.details[a] && state.details[a].listingCount ? state.details[a].listingCount : -1;
        var lb = state.details[b] && state.details[b].listingCount ? state.details[b].listingCount : -1;
        return lb - la || a.localeCompare(b);
      }
      return a.localeCompare(b);
    });
    return list;
  }

  function renderRail() {
    var list = filteredShows(state.railSearch, state.railMonth, state.railSort);
    var container = E('railList');
    if (!list.length) {
      container.innerHTML = '<div class="empty-state">No shows match your filter.</div>';
      return;
    }
    var html = '';
    for (var i = 0; i < list.length; i++) {
      var d = list[i];
      var idx = state.showDates.indexOf(d) + 1;
      var numStr = idx < 10 ? '0' + idx : String(idx);
      var p = getShowPrice(d);
      var st = state.stats24h[d];
      var isAct = d === state.selectedDate;
      var wknd = isWeekend(d);
      html +=
        '<button type="button" class="show-item' + (isAct ? ' active' : '') + '" data-date="' + d + '">' +
        '<div style="min-width:0">' +
        '<div class="show-item-meta"><span>#' + numStr + '</span><span class="show-item-date">' + esc(fmtShowShort(d)) + '</span>' +
        (wknd ? '<span class="badge badge-neutral" style="padding:0 0.32rem;font-size:0.66rem">Wknd</span>' : '') +
        '</div>' +
        '<div class="show-item-album" title="' + esc(state.albums[d]) + '">' + esc(state.albums[d]) + '</div>' +
        '</div>' +
        '<div class="show-item-right">' +
        '<span class="show-item-price">' + priceFrom(p) + '</span>' +
        '<span class="show-item-sub">' +
        (st ? sparkSvg(st.spark, st.change) : '') +
        (st && st.change ? deltaBadge(st.change) : '') +
        '</span>' +
        '</div></button>';
    }
    container.innerHTML = html;
    var btns = container.querySelectorAll('.show-item');
    for (var j = 0; j < btns.length; j++) {
      btns[j].onclick = function () {
        selectShow(this.getAttribute('data-date'), false);
        closeMobileSheet();
      };
    }

    var clearBtn = E('railClear');
    var hint = E('railHint');
    if (state.railSearch) {
      clearBtn.style.display = '';
      hint.style.display = 'none';
    } else {
      clearBtn.style.display = 'none';
      hint.style.display = '';
    }
  }

  function updateMobileBar() {
    var d = state.selectedDate;
    if (!d || !state.albums[d]) return;
    var idx = state.showDates.indexOf(d);
    var p = getShowPrice(d);
    E('mobShowTitle').textContent = fmtShowShort(d) + ' · ' + state.albums[d];
    E('mobShowPrice').textContent = priceFrom(p);
    E('mobPrev').disabled = idx <= 0;
    E('mobNext').disabled = idx < 0 || idx >= state.showDates.length - 1;
  }

  function renderShowHeroAndKpis() {
    var d = state.selectedDate;
    if (!d || !state.albums[d]) return;
    var idx = state.showDates.indexOf(d) + 1;
    var today = todayHKT();
    var statusTag = d < today
      ? '<span class="badge badge-neutral">Completed</span>'
      : (d === today ? '<span class="badge badge-accent">Tonight</span>' : '<span class="badge badge-info">Upcoming</span>');

    E('heroEyebrow').innerHTML =
      '<span>Show #' + (idx < 10 ? '0' + idx : idx) + ' of 26</span><span>·</span><span>' + d + '</span>' +
      (isWeekend(d) ? '<span class="badge badge-neutral">Weekend</span>' : '') + statusTag;
    E('heroTitle').textContent = fmtShowFull(d);
    E('heroAlbum').textContent = state.albums[d];

    var detSummary = state.details[d];
    var cachedDetail = state.detailCache[d];
    var curDetail = cachedDetail && cachedDetail.current ? cachedDetail.current : detSummary;
    var buyHref = curDetail && curDetail.source ? curDetail.source : MORETICKETS_URL;
    E('heroBuyBtn').setAttribute('href', buyHref);
    E('heroHistoryBtn').setAttribute('href', '/detailed/' + d);

    // KPI 1: Current Price + Range Delta
    var lastObs = state.latest[d];
    var pList = state.points.map(function (o) { return o.price; });
    var curPrice = lastObs && Number.isFinite(lastObs.price)
      ? lastObs.price
      : (curDetail ? curDetail.cheapestVisible : null);
    var rangeDiff = pList.length > 1 ? pList[pList.length - 1] - pList[0] : null;
    var rangePct = (rangeDiff !== null && pList[0] > 0)
      ? ' (' + (rangeDiff > 0 ? '+' : '−') + Math.abs((rangeDiff / pList[0]) * 100).toFixed(1) + '%)'
      : '';

    E('kpiCurrent').innerHTML = priceFrom(curPrice) + (rangeDiff !== null ? ' ' + deltaBadge(rangeDiff, rangePct) : '');
    E('kpiUpdated').textContent = lastObs
      ? 'Verified ' + fmtTime(lastObs.observedAt) + ' HKT'
      : (curDetail ? 'Snapshot ' + fmtTime(curDetail.observedAt) + ' HKT' : 'No verified readings yet');

    // KPI 2: Range Low & High Gauge
    if (pList.length) {
      var lo = Math.min.apply(null, pList), hi = Math.max.apply(null, pList);
      var latestInSeries = pList[pList.length - 1];
      var pos = hi === lo ? 50 : Math.max(0, Math.min(100, ((latestInSeries - lo) / (hi - lo)) * 100));
      var nearLow = hi > lo && (latestInSeries - lo) / (hi - lo) <= 0.15;
      E('kpiRangeBadge').innerHTML = nearLow ? '<span class="badge badge-good">Near Period Low</span>' : '';
      E('kpiRangeMain').innerHTML =
        '<div class="range-bar-wrap">' +
        '<div class="range-ends"><span>Low <b>' + priceExact(lo) + '</b></span><span>High <b>' + priceExact(hi) + '</b></span></div>' +
        '<div class="range-track"><div class="range-fill" style="left:' + pos.toFixed(1) + '%"></div></div>' +
        '</div>';
      E('kpiRangeFoot').textContent = pList.length + ' verified observations in window';
    } else {
      E('kpiRangeBadge').innerHTML = '';
      E('kpiRangeMain').innerHTML = '<span style="color:var(--text-muted);font-size:0.95rem">No series points in selected window</span>';
      E('kpiRangeFoot').textContent = 'Try switching range to 7D or ALL';
    }

    // KPI 3: Section Floors
    var secHtml = '';
    for (var s = 0; s < SECTIONS.length; s++) {
      var k = SECTIONS[s];
      var v = curDetail && curDetail.sectionMin ? curDetail.sectionMin[k] : null;
      secHtml +=
        '<div class="sec-tile">' +
        '<div class="sec-name">' + k + '</div>' +
        '<div class="sec-price">' + (v ? priceExact(v.price) : '—') + '</div>' +
        '<div class="sec-row">' + (v && v.row ? 'Row ' + esc(v.row) : (v ? '1 ticket' : 'No floor')) + '</div>' +
        '</div>';
    }
    E('kpiSections').innerHTML = secHtml;
    E('kpiSectionMeta').textContent = curDetail
      ? (curDetail.listingCount ? curDetail.listingCount + ' listings' : 'Checked') + ' · ' + fmtTime(curDetail.observedAt) + ' HKT'
      : 'No 15m seat check yet';

    updateMobileBar();
  }

  // Interactive SVG Chart with Touch & Pointer Scrubber
  function drawChart(hoverIndex) {
    var c = E('chart');
    if (!c) return;
    var w = Math.max(300, Math.round(c.clientWidth || 640));
    var h = c.clientHeight || 265;
    var l = 64, r = w - 14, t = 18, b = h - 28;
    c.setAttribute('viewBox', '0 0 ' + w + ' ' + h);

    var pts = state.points;
    if (!pts.length) {
      c.innerHTML =
        '<rect x="' + l + '" y="' + t + '" width="' + (r - l) + '" height="' + (b - t) + '" rx="10" fill="rgba(255,255,255,0.015)" stroke="rgba(255,255,255,0.06)" stroke-dasharray="4 4"/>' +
        '<text x="' + ((l + r) / 2) + '" y="' + ((t + b) / 2 + 4) + '" text-anchor="middle">No verified starting-price observations in this range</text>';
      E('chartReadout').innerHTML = '<span>No readings in this window</span><span></span>';
      return;
    }

    var p = pts.map(function (o) { return o.price; });
    var tt = pts.map(function (o) { return Date.parse(o.observedAt); });
    var realLo = Math.min.apply(null, p), realHi = Math.max.apply(null, p);
    var lo = realLo, hi = realHi;
    if (hi === lo) { lo -= 20; hi += 20; }
    var pad = Math.max(10, Math.ceil((hi - lo) * 0.12));
    lo -= pad; hi += pad;

    var xOf = function (i) {
      return tt.length === 1 ? (l + r) / 2 : l + ((tt[i] - tt[0]) / ((tt[tt.length - 1] - tt[0]) || 1)) * (r - l);
    };
    var yOf = function (v) {
      return b - ((v - lo) / (hi - lo)) * (b - t);
    };

    var out = '<defs>' +
      '<linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="#eab354" stop-opacity="0.24"/>' +
      '<stop offset="100%" stop-color="#eab354" stop-opacity="0.0"/>' +
      '</linearGradient></defs>';

    // Gridlines
    for (var g = 0; g <= 3; g++) {
      var val = Math.round(lo + ((hi - lo) * g) / 3);
      var yy = yOf(val).toFixed(1);
      out += '<line x1="' + l + '" x2="' + r + '" y1="' + yy + '" y2="' + yy + '" stroke="rgba(255,255,255,0.06)"/>';
      out += '<text x="' + (l - 8) + '" y="' + (Number(yy) + 4) + '" text-anchor="end">' + val.toLocaleString('en-HK') + '</text>';
    }

    // Period Low Reference Line
    var lowY = yOf(realLo).toFixed(1);
    out += '<line x1="' + l + '" x2="' + r + '" y1="' + lowY + '" y2="' + lowY + '" stroke="rgba(52,211,153,0.4)" stroke-dasharray="3 3"/>';

    // Segmented Path & Area (breaks when observations > 20 mins apart)
    var segments = [];
    var curSeg = [];
    for (var i = 0; i < pts.length; i++) {
      if (i > 0 && tt[i] - tt[i - 1] > 1200000) {
        segments.push(curSeg);
        curSeg = [];
      }
      curSeg.push({ x: xOf(i), y: yOf(p[i]), p: p[i], t: pts[i].observedAt });
    }
    if (curSeg.length) segments.push(curSeg);

    for (var s = 0; s < segments.length; s++) {
      var seg = segments[s];
      if (seg.length > 1) {
        var lineD = '';
        for (var k = 0; k < seg.length; k++) {
          lineD += (k === 0 ? 'M' : 'L') + seg[k].x.toFixed(1) + ',' + seg[k].y.toFixed(1);
        }
        var areaD = lineD + ' L' + seg[seg.length - 1].x.toFixed(1) + ',' + b + ' L' + seg[0].x.toFixed(1) + ',' + b + ' Z';
        out += '<path d="' + areaD + '" fill="url(#areaGrad)"/>';
        out += '<path d="' + lineD + '" fill="none" stroke="#eab354" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/>';
      }
    }

    // Observation dots when sparse
    if (pts.length <= 120) {
      var rad = pts.length < 30 ? 3 : 1.9;
      for (var dIdx = 0; dIdx < pts.length; dIdx++) {
        out += '<circle cx="' + xOf(dIdx).toFixed(1) + '" cy="' + yOf(p[dIdx]).toFixed(1) + '" r="' + rad + '" fill="#f3c677"/>';
      }
    }

    // X-axis endpoints
    out += '<text x="' + l + '" y="' + (h - 6) + '">' + esc(fmtTime(pts[0].observedAt)) + '</text>';
    if (pts.length > 1) {
      out += '<text x="' + r + '" y="' + (h - 6) + '" text-anchor="end">' + esc(fmtTime(pts[pts.length - 1].observedAt)) + '</text>';
    }

    // Hover / Touch Crosshair
    if (hoverIndex != null && hoverIndex >= 0 && hoverIndex < pts.length) {
      var hx = xOf(hoverIndex).toFixed(1);
      var hy = yOf(p[hoverIndex]).toFixed(1);
      out += '<line x1="' + hx + '" x2="' + hx + '" y1="' + t + '" y2="' + b + '" stroke="rgba(255,255,255,0.32)" stroke-dasharray="2 2"/>';
      out += '<circle cx="' + hx + '" cy="' + hy + '" r="5.5" fill="#eab354" stroke="#090b10" stroke-width="2"/>';
      var vsLow = p[hoverIndex] - realLo;
      E('chartReadout').innerHTML =
        '<span><b style="color:var(--text)">' + priceFrom(p[hoverIndex]) + '</b> · ' + esc(fmtFullTime(pts[hoverIndex].observedAt)) + '</span>' +
        '<span>' + (vsLow === 0 ? '<span class="badge badge-good">At Period Low</span>' : '+HK$' + vsLow.toLocaleString('en-HK') + ' above period low') + '</span>';
    } else {
      E('chartReadout').innerHTML =
        '<span>' + pts.length + ' verified readings · Low <b style="color:var(--good)">' + priceExact(realLo) + '</b></span>' +
        '<span>Drag or hover chart to inspect · Gaps &gt;20m break line</span>';
    }

    c.innerHTML = out;
  }

  function bindChartScrubber() {
    var c = E('chart');
    if (!c) return;
    function scrub(clientX) {
      if (!state.points.length) return;
      var rect = c.getBoundingClientRect();
      var w = Math.max(300, Math.round(rect.width));
      var l = 64, r = w - 14;
      var relX = clientX - rect.left;
      var ratio = Math.max(0, Math.min(1, (relX - l) / Math.max(1, r - l)));
      var tt = state.points.map(function (o) { return Date.parse(o.observedAt); });
      var targetT = tt[0] + ratio * (tt[tt.length - 1] - tt[0]);
      var bestIdx = 0, bestDist = Infinity;
      for (var i = 0; i < tt.length; i++) {
        var dist = Math.abs(tt[i] - targetT);
        if (dist < bestDist) { bestDist = dist; bestIdx = i; }
      }
      drawChart(bestIdx);
    }
    c.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'mouse' || e.buttons > 0) scrub(e.clientX);
    });
    c.addEventListener('pointerdown', function (e) {
      scrub(e.clientX);
    });
    c.addEventListener('pointerleave', function () {
      drawChart(null);
    });
  }

  function formatListingLine(c) {
    var parts = [c.section, c.seat, priceExact(c.price)];
    if (c.seller) parts.push('Seller ' + c.seller);
    if (c.delivery) parts.push(c.delivery);
    return parts.filter(Boolean).map(esc).join(' · ');
  }

  function renderDiffGroupsHtml(diff) {
    if (!diff) {
      return '<p style="margin:0.5rem 0 0;font-size:0.82rem;color:var(--text-muted)">A complete prior snapshot is required to compute exact listing-level diffs.</p>';
    }
    if (!diff.added.length && !diff.removed.length && !diff.changed.length) {
      return '<p style="margin:0.5rem 0 0;font-size:0.82rem;color:var(--text-secondary)">No listing additions, removals, or price edits since the prior check.</p>';
    }
    var out = '<div class="diff-groups">';
    if (diff.changed.length) {
      out += '<div class="diff-group"><h4 style="color:var(--info)">Matched Changes (' + diff.changed.length + ')</h4><ul class="diff-items">';
      for (var i = 0; i < diff.changed.length; i++) {
        var pair = diff.changed[i], a = pair[0], b = pair[1];
        var pd = b.price - a.price;
        out += '<li>' + formatListingLine(a) + ' → <b style="color:var(--text)">' + priceExact(b.price) + '</b> ' + (pd ? deltaBadge(pd) : '') + '</li>';
      }
      out += '</ul></div>';
    }
    if (diff.added.length) {
      out += '<div class="diff-group"><h4 style="color:var(--good)">Appeared (' + diff.added.length + ')</h4><ul class="diff-items">';
      for (var j = 0; j < diff.added.length; j++) {
        out += '<li>' + formatListingLine(diff.added[j]) + '</li>';
      }
      out += '</ul></div>';
    }
    if (diff.removed.length) {
      out += '<div class="diff-group"><h4 style="color:var(--bad)">Disappeared (' + diff.removed.length + ')</h4><ul class="diff-items">';
      for (var k = 0; k < diff.removed.length; k++) {
        out += '<li>' + formatListingLine(diff.removed[k]) + '</li>';
      }
      out += '</ul></div>';
    }
    out += '</div>';
    return out;
  }

  function detectSectionTag(sectionStr) {
    if (!sectionStr) return '';
    var m = sectionStr.match(/^(Stalls|Circle|Gallery)\b/i);
    if (!m) return '';
    var s = m[1].toLowerCase();
    return s === 'stalls' ? 'Stalls' : (s === 'circle' ? 'Circle' : 'Gallery');
  }

  function renderTabs() {
    var d = state.selectedDate;
    var detailData = state.detailCache[d];
    var inListings = state.activeTab === 'listings';
    var isAll = state.listingQuantity === 0 && inListings;
    var isPair = state.listingQuantity === 2 && inListings;
    var cur = detailData ? (isPair ? detailData.pairs : isAll ? detailData.current || detailData.pairs : detailData.current) : null;
    var listings = isAll ? (detailData && detailData.allListings || []) : (cur && cur.listings || []);
    var snaps = detailData && detailData.history ? detailData.history : [];

    E('countListings').textContent = listings.length || '0';
    E('countSnapshots').textContent = snaps.length || '0';
    E('countReadings').textContent = state.points.length || '0';

    var tabBtns = document.querySelectorAll('[data-tab]');
    for (var i = 0; i < tabBtns.length; i++) {
      var t = tabBtns[i].getAttribute('data-tab');
      tabBtns[i].classList.toggle('active', t === state.activeTab);
    }

    var body = E('tabContent');
    if (state.activeTab === 'listings') {
      if (!detailData) {
        body.innerHTML = '<div class="empty-state">Loading latest seat listings…</div>';
        return;
      }
      var quantityBar = '<div class="toolbar"><div class="chip-group" aria-label="Ticket quantity">' +
        '<button type="button" class="chip' + (isAll ? ' active' : '') + '" data-qty="0" aria-pressed="' + isAll + '">All tickets</button>' +
        '<button type="button" class="chip' + (!isPair && !isAll ? ' active' : '') + '" data-qty="1" aria-pressed="' + (!isPair && !isAll) + '">1 ticket</button>' +
        '<button type="button" class="chip' + (isPair ? ' active' : '') + '" data-qty="2" aria-pressed="' + isPair + '">2 tickets together</button></div>' +
        '<a class="btn btn-subtle" href="/pairs/' + d + '">Pair history</a></div>';
      function bindQuantity() {
        body.querySelectorAll('[data-qty]').forEach(function (button) {
          button.onclick = function() {
            state.listingQuantity = +this.getAttribute('data-qty');
            state.listingSection = 'all';
            state.listingSearch = '';
            renderTabs();
          };
        });
      }
      if (!cur) {
        body.innerHTML = quantityBar + '<div class="empty-state">No verified ' + (isPair ? 'adjacent-pair' : isAll ? 'ticket' : 'single-ticket') + ' snapshot has been recorded for this show yet.</div>';
        bindQuantity();
        return;
      }

      var diffHtml = '';
      if (!isAll && !isPair && detailData.previous) {
        var df = detailData.diff;
        var priceStep = cur.cheapestVisible - detailData.previous.cheapestVisible;
        var summaryPills =
          (priceStep ? deltaBadge(priceStep, ' floor') + ' ' : '') +
          (df
            ? '<span class="badge badge-good">+' + df.added.length + ' new</span> ' +
              '<span class="badge badge-bad">−' + df.removed.length + ' gone</span> ' +
              (df.changed.length ? '<span class="badge badge-info">' + df.changed.length + ' repriced</span>' : '')
            : '<span class="badge badge-neutral">Partial capture</span>');

        diffHtml =
          '<div class="diff-banner">' +
          '<div class="diff-banner-head">' +
          '<div><b>Latest 15m Check</b> (' + esc(fmtTime(cur.observedAt)) + ' HKT) vs prior check: ' + summaryPills + '</div>' +
          '<button type="button" class="btn btn-subtle" id="toggleDiffBtn" style="padding:0.25rem 0.6rem;font-size:0.77rem">' +
          (state.showDiffOpen ? 'Hide changes' : 'Inspect changes') + '</button>' +
          '</div>' +
          (state.showDiffOpen ? renderDiffGroupsHtml(df) : '') +
          '</div>';
      }

      if (!listings.length) {
        body.innerHTML = quantityBar + diffHtml + '<div class="empty-state">' + (isPair ? 'No adjacent pairs were shown at this check.' : isAll ? 'No individual listings were saved in the latest available checks.' : 'Only section price summaries were saved for this check.') + '</div>';
        bindQuantity();
        bindDiffToggle();
        return;
      }

      var q = state.listingSearch.trim().toLowerCase();
      var filtered = listings.filter(function (item) {
        var secKey = detectSectionTag(item.section);
        if (state.listingSection !== 'all' && secKey !== state.listingSection) return false;
        if (!q) return true;
        var hay = [item.section, item.seat, item.seller, item.ticketType, item.delivery, item.flags].join(' ').toLowerCase();
        return hay.indexOf(q) !== -1;
      });

      filtered.sort(function (a, b) {
        if (state.listingSort === 'price-desc') return b.price - a.price;
        if (state.listingSort === 'section') return (a.section || '').localeCompare(b.section || '') || a.price - b.price;
        return a.price - b.price;
      });

      var minVisible = cur.cheapestVisible;
      var rowsHtml = '';
      for (var r = 0; r < filtered.length; r++) {
        var item = filtered[r];
        var sTag = detectSectionTag(item.section);
        var only = !isPair && item.singleOnly === true;
        var any1 = item.singleCount > 0, any2 = item.pairCount > 0;
        var status = '';
        if (isAll && !only) {
          var label = any1 && any2 ? '1 or 2 tickets' : any2 ? '2 together' : 'Seen in 1-ticket view';
          if (item.mergeKind === 'group') label = (item.singleCount || 0) + ' in 1-ticket view · ' + (item.pairCount || 0) + ' in 2-ticket view';
          var context = item.mergeKind === 'group' ? 'Grouped by identical public details. The exact overlap is unknown.' :
            item.mergeKind === 'details' ? 'Matched using the same publicly displayed listing details.' : '';
          status = ' <span class="badge badge-neutral"' + (context ? ' title="' + esc(context) + '"' : '') + '>' + label + '</span>';
        }
        var quote = '<b style="font-size:0.94rem">' + priceExact(item.price) + '</b>';
        if (isAll) {
          quote = any1 ? '<b>' + priceExact(item.singlePrice) + '</b> for 1' : '';
          if (any2) quote += (quote ? '<br>' : '') + '<b>' + priceExact(2 * item.pairPrice) + '</b> pair <small>· ' + priceExact(item.pairPrice) + '/ticket</small>';
        }
        rowsHtml +=
          '<tr' + (only ? ' class="single-only-row"' : '') + '>' +
          '<td>' + (sTag ? '<span class="sec-pill sec-' + sTag + '">' + sTag + '</span> ' : '') + '<b>' + esc(item.section || '—') + '</b>' + (only ? ' <span class="badge single-only-badge">1 ticket only</span>' : status) + '</td>' +
          '<td>' + esc(item.seat || '—') + '</td>' +
          '<td class="num-right">' + quote +
          (!isAll && item.price === minVisible ? ' <span class="badge badge-good">Floor</span>' : '') +
          (isPair ? '<br><b>' + priceExact(2 * item.price) + '</b> pair' : '') + '</td>' +
          '<td>' + esc(item.ticketType || '—') + (item.delivery ? ' · <span style="color:var(--text-secondary)">' + esc(item.delivery) + '</span>' : '') + '</td>' +
          '<td>' + esc(item.seller || '—') + '</td>' +
          '<td style="color:var(--text-secondary)">' + esc(item.flags || '—') + '</td>' +
          '</tr>';
      }

      var secChips = ['all', 'Stalls', 'Circle', 'Gallery'].map(function (s) {
        var label = s === 'all' ? 'All (' + listings.length + ')' : s;
        return '<button type="button" class="chip' + (state.listingSection === s ? ' active' : '') + '" data-lsec="' + s + '">' + label + '</button>';
      }).join('');

      body.innerHTML =
        quantityBar + diffHtml +
        (isPair ? '<p class="dim">Pair snapshot: ' + esc(fmtTime(cur.observedAt)) + ' HKT. Pair totals exclude checkout fees.</p>' :
          isAll ? '<p class="dim">1-ticket check: ' + (detailData.current ? esc(fmtTime(detailData.current.observedAt)) + ' HKT' : 'not yet recorded') +
            ' · Pair check: ' + (detailData.pairs ? esc(fmtTime(detailData.pairs.observedAt)) + ' HKT' : 'not yet recorded') + '</p>' : '') +
        '<div class="toolbar">' +
        '<div class="toolbar-left"><div class="chip-group">' + secChips + '</div></div>' +
        '<div class="toolbar-right">' +
        '<input type="search" id="listingSearchInput" class="input-sm" placeholder="Filter row, seat, seller…" value="' + esc(state.listingSearch) + '">' +
        '<select id="listingSortSelect" class="mini-select" aria-label="Sort listings">' +
        '<option value="price-asc"' + (state.listingSort === 'price-asc' ? ' selected' : '') + '>Price: Low → High</option>' +
        '<option value="price-desc"' + (state.listingSort === 'price-desc' ? ' selected' : '') + '>Price: High → Low</option>' +
        '<option value="section"' + (state.listingSort === 'section' ? ' selected' : '') + '>By Section</option>' +
        '</select></div></div>' +
        (filtered.length
          ? '<div class="table-wrap"><table><thead><tr><th>Section / Row</th><th>Seat</th><th class="num-right">' + (isPair ? 'Per Ticket / Pair' : isAll ? 'Ticket / Pair Price' : '1-Ticket Price') + '</th><th>Type &amp; Delivery</th><th>Seller</th><th>Notes</th></tr></thead><tbody>' + rowsHtml + '</tbody></table></div>'
          : '<div class="empty-state">No listings match that section or search filter.</div>') +
        '<p style="margin:0.65rem 0 0;font-size:0.77rem;color:var(--text-muted)">' +
        (isAll
          ? listings.length + ' combined rows · Identical offers from both views are grouped'
          : listings.length + ' listing cards captured' + (cur.listingCount ? ' of ' + cur.listingCount + ' reported' : '') + ' · ' + (cur.complete ? 'Complete view capture' : 'Partial listing capture')) +
        ' · Prices in HKD before checkout fees.</p>';

      bindQuantity();
      bindDiffToggle();
      var lChips = body.querySelectorAll('[data-lsec]');
      for (var lc = 0; lc < lChips.length; lc++) {
        lChips[lc].onclick = function () {
          state.listingSection = this.getAttribute('data-lsec');
          renderTabs();
        };
      }
      var lInput = E('listingSearchInput');
      if (lInput) {
        lInput.oninput = function () {
          var pos = this.selectionStart;
          state.listingSearch = this.value;
          renderTabs();
          var next = E('listingSearchInput');
          if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch (e) {} }
        };
      }
      var lSort = E('listingSortSelect');
      if (lSort) {
        lSort.onchange = function () {
          state.listingSort = this.value;
          renderTabs();
        };
      }
      return;
    }

    if (state.activeTab === 'snapshots') {
      if (!detailData) {
        body.innerHTML = '<div class="empty-state">Loading snapshot changelog…</div>';
        return;
      }
      if (!snaps.length) {
        body.innerHTML = '<div class="empty-state">No 15-minute detailed snapshots recorded for this show yet.</div>';
        return;
      }
      var visSnaps = snaps.filter(function (s) {
        if (!state.snapChangesOnly) return true;
        if (s.delta) return true;
        if (s.diffCounts && (s.diffCounts.added || s.diffCounts.removed || s.diffCounts.changed)) return true;
        return false;
      });

      var tlHtml = '';
      for (var si = 0; si < visSnaps.length; si++) {
        var sn = visSnaps[si];
        var dc = sn.diffCounts;
        var hasActivity = dc && (dc.added || dc.removed || dc.changed);
        tlHtml +=
          '<div class="snap-row">' +
          '<div class="snap-row-left">' +
          '<span class="snap-time">' + esc(fmtFullTime(sn.observedAt)) + '</span>' +
          '<span>Floor <b>' + priceExact(sn.cheapestVisible) + '</b></span>' +
          (sn.delta ? deltaBadge(sn.delta) : '') +
          (sn.listingCount ? '<span style="color:var(--text-muted)">' + sn.listingCount + ' listings</span>' : '') +
          '</div>' +
          '<div class="snap-row-right">' +
          (dc
            ? (hasActivity
                ? (dc.added ? '<span class="badge badge-good">+' + dc.added + '</span>' : '') +
                  (dc.removed ? '<span class="badge badge-bad">−' + dc.removed + '</span>' : '') +
                  (dc.changed ? '<span class="badge badge-info">~' + dc.changed + '</span>' : '')
                : '<span class="badge badge-neutral">No diff</span>')
            : '') +
          '<button type="button" class="btn btn-subtle" data-slot="' + esc(sn.scheduledFor) + '" style="padding:0.26rem 0.6rem;font-size:0.77rem">Inspect</button>' +
          '<a class="btn btn-subtle" href="/detailed/' + d + '/snapshot/' + encodeURIComponent(sn.scheduledFor) + '" style="padding:0.26rem 0.55rem;font-size:0.77rem" title="Open snapshot permalink">↗</a>' +
          '</div></div>';
      }

      body.innerHTML =
        '<div class="toolbar">' +
        '<div class="toolbar-left">' +
        '<button type="button" class="chip' + (!state.snapChangesOnly ? ' active' : '') + '" id="snapAllBtn">All recent (' + snaps.length + ')</button>' +
        '<button type="button" class="chip' + (state.snapChangesOnly ? ' active' : '') + '" id="snapChgBtn">With changes only</button>' +
        '</div>' +
        '<div class="toolbar-right"><a class="btn btn-subtle" href="/detailed/' + d + '" style="padding:0.32rem 0.68rem;font-size:0.79rem">Full paginated archive →</a></div>' +
        '</div>' +
        (visSnaps.length ? '<div class="timeline">' + tlHtml + '</div>' : '<div class="empty-state">No listing or floor-price changes across the most recent checks.</div>');

      E('snapAllBtn').onclick = function () { state.snapChangesOnly = false; renderTabs(); };
      E('snapChgBtn').onclick = function () { state.snapChangesOnly = true; renderTabs(); };
      var slotBtns = body.querySelectorAll('[data-slot]');
      for (var sb = 0; sb < slotBtns.length; sb++) {
        slotBtns[sb].onclick = function () {
          openSnapshotModal(d, this.getAttribute('data-slot'));
        };
      }
      return;
    }

    // Tab 3: Raw Starting-Price Observations
    if (!state.points.length) {
      body.innerHTML = '<div class="empty-state">No starting-price observations in the selected time range.</div>';
      return;
    }
    var recentPts = state.points.slice(-60).reverse();
    var obsRows = '';
    for (var oi = 0; oi < recentPts.length; oi++) {
      var curPt = recentPts[oi];
      var prevPt = recentPts[oi + 1];
      var step = prevPt ? curPt.price - prevPt.price : null;
      obsRows +=
        '<tr>' +
        '<td>' + esc(fmtFullTime(curPt.observedAt)) + '</td>' +
        '<td class="num-right"><b>' + priceFrom(curPt.price) + '</b></td>' +
        '<td class="num-right">' + (step !== null ? deltaBadge(step) : '<span style="color:var(--text-muted)">—</span>') + '</td>' +
        '</tr>';
    }
    body.innerHTML =
      '<div class="table-wrap"><table><thead><tr><th>Observed At (HKT)</th><th class="num-right">Starting Price</th><th class="num-right">Step Change</th></tr></thead><tbody>' +
      obsRows + '</tbody></table></div>' +
      '<p style="margin:0.6rem 0 0;font-size:0.77rem;color:var(--text-muted)">Showing latest ' + recentPts.length + ' of ' + state.points.length + ' verified starting-price readings in range.</p>';
  }

  function bindDiffToggle() {
    var b = E('toggleDiffBtn');
    if (b) {
      b.onclick = function () {
        state.showDiffOpen = !state.showDiffOpen;
        renderTabs();
      };
    }
  }

  // Matrix View (All 26 Shows)
  function renderMatrix() {
    var list = filteredShows(state.matrixSearch, state.matrixMonth, state.matrixSort);
    var wrap = E('matrixBody');
    if (!list.length) {
      wrap.innerHTML = '<div class="empty-state">No shows match your filter.</div>';
      return;
    }

    if (state.matrixLayout === 'cards') {
      var cards = '<div class="matrix-cards">';
      for (var i = 0; i < list.length; i++) {
        var d = list[i];
        var idx = state.showDates.indexOf(d) + 1;
        var p = getShowPrice(d);
        var st = state.stats24h[d];
        var det = state.details[d];
        var sMin = det && det.sectionMin ? det.sectionMin : {};
        cards +=
          '<div class="m-card">' +
          '<div><div class="m-card-head">' +
          '<div><div style="font-size:0.72rem;color:var(--text-muted)">#' + (idx < 10 ? '0' + idx : idx) + ' · ' + d + '</div>' +
          '<div class="m-card-date">' + esc(fmtShowFull(d)) + '</div>' +
          '<div class="m-card-album">' + esc(state.albums[d]) + '</div></div>' +
          '<div style="text-align:right"><div style="font-size:1.15rem;font-weight:720">' + priceFrom(p) + '</div>' +
          (st && st.change ? deltaBadge(st.change) : '') + '</div></div>' +
          '<div class="sections-mini" style="margin-top:0.75rem">' +
          SECTIONS.map(function (sec) {
            var v = sMin[sec];
            return '<div class="sec-tile"><div class="sec-name">' + sec + '</div><div class="sec-price">' + (v ? priceExact(v.price) : '—') + '</div><div class="sec-row">' + (v && v.row ? 'Row ' + esc(v.row) : '—') + '</div></div>';
          }).join('') +
          '</div></div>' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;padding-top:0.55rem;border-top:1px solid var(--border);font-size:0.77rem;color:var(--text-muted)">' +
          '<span>' + (det ? (det.listingCount ? det.listingCount + ' listings' : 'Checked') + ' · ' + esc(fmtTime(det.observedAt)) : 'No detail snapshot') + '</span>' +
          '<div style="display:flex;gap:0.35rem">' +
          '<button type="button" class="btn btn-subtle" data-jump="' + d + '" style="padding:0.26rem 0.55rem;font-size:0.76rem">Trend</button>' +
          '<a class="btn btn-subtle" href="/detailed/' + d + '" style="padding:0.26rem 0.55rem;font-size:0.76rem">History</a>' +
          '</div></div></div>';
      }
      cards += '</div>';
      wrap.innerHTML = cards;
    } else {
      var rows = '';
      for (var j = 0; j < list.length; j++) {
        var dt = list[j];
        var num = state.showDates.indexOf(dt) + 1;
        var pr = getShowPrice(dt);
        var st2 = state.stats24h[dt];
        var dtDet = state.details[dt];
        var sm = dtDet && dtDet.sectionMin ? dtDet.sectionMin : {};
        rows +=
          '<tr>' +
          '<td><div style="display:flex;align-items:center;gap:0.5rem">' +
          '<span style="color:var(--text-muted);font-size:0.76rem">#' + (num < 10 ? '0' + num : num) + '</span>' +
          '<div><div style="font-weight:640">' + esc(fmtShowFull(dt)) + '</div>' +
          '<div style="color:var(--accent);font-size:0.81rem">' + esc(state.albums[dt]) + '</div></div></div></td>' +
          '<td class="num-right"><b style="font-size:0.95rem">' + priceFrom(pr) + '</b></td>' +
          '<td class="num-right">' + (st2 ? '<div style="display:inline-flex;align-items:center;gap:0.4rem">' + sparkSvg(st2.spark, st2.change) + deltaBadge(st2.change) + '</div>' : '—') + '</td>' +
          '<td class="num-right">' + (st2 ? priceExact(st2.low) : '—') + '</td>' +
          SECTIONS.map(function (sec) {
            var v = sm[sec];
            return '<td class="num-right">' + (v ? '<b>' + priceExact(v.price) + '</b>' + (v.row ? '<div style="font-size:0.72rem;color:var(--text-muted)">Row ' + esc(v.row) + '</div>' : '') : '<span style="color:var(--text-muted)">—</span>') + '</td>';
          }).join('') +
          '<td class="num-right">' + (dtDet && dtDet.listingCount ? dtDet.listingCount : '—') + '</td>' +
          '<td class="num-right"><div style="display:inline-flex;gap:0.35rem">' +
          '<button type="button" class="btn btn-subtle" data-jump="' + dt + '" style="padding:0.26rem 0.58rem;font-size:0.77rem">Inspect</button>' +
          '<a class="btn btn-subtle" href="/detailed/' + dt + '" style="padding:0.26rem 0.55rem;font-size:0.77rem">Snapshots</a>' +
          (dtDet && dtDet.source ? '<a class="btn btn-subtle" href="' + esc(dtDet.source) + '" target="_blank" rel="noopener" style="padding:0.26rem 0.5rem;font-size:0.77rem" title="Open MoreTickets listings">↗</a>' : '') +
          '</div></td></tr>';
      }
      wrap.innerHTML =
        '<div class="table-wrap"><table><thead><tr>' +
        '<th>Show &amp; Featured Album</th>' +
        '<th class="num-right">From</th>' +
        '<th class="num-right">24h Trend</th>' +
        '<th class="num-right">24h Low</th>' +
        '<th class="num-right">Stalls</th>' +
        '<th class="num-right">Circle</th>' +
        '<th class="num-right">Gallery</th>' +
        '<th class="num-right">Listings</th>' +
        '<th class="num-right">Actions</th>' +
        '</tr></thead><tbody>' + rows + '</tbody></table></div>';
    }

    var jumpBtns = wrap.querySelectorAll('[data-jump]');
    for (var k = 0; k < jumpBtns.length; k++) {
      jumpBtns[k].onclick = function () {
        selectShow(this.getAttribute('data-jump'), true);
      };
    }
  }

  async function openSnapshotModal(date, slot) {
    var modal = E('snapModal');
    var mTitle = E('snapModalTitle');
    var mBody = E('snapModalBody');
    modal.classList.add('open');
    mTitle.textContent = fmtShowShort(date) + ' · Loading snapshot…';
    mBody.innerHTML = '<div class="empty-state">Fetching captured listings and diff…</div>';
    try {
      var res = await fetch('/api/show-detail?date=' + encodeURIComponent(date) + '&slot=' + encodeURIComponent(slot), { cache: 'no-store' });
      if (!res.ok) throw new Error();
      var data = await res.json();
      var cur = data.current;
      mTitle.textContent = fmtShowShort(date) + ' · ' + fmtFullTime(cur.observedAt);
      var step = data.previous ? cur.cheapestVisible - data.previous.cheapestVisible : null;
      var listRows = '';
      var ls = cur.listings || [];
      for (var i = 0; i < ls.length; i++) {
        var it = ls[i];
        var stg = detectSectionTag(it.section);
        listRows += '<tr><td>' + (stg ? '<span class="sec-pill sec-' + stg + '">' + stg + '</span> ' : '') + esc(it.section || '—') + '</td>' +
          '<td>' + esc(it.seat || '—') + '</td><td class="num-right"><b>' + priceExact(it.price) + '</b></td>' +
          '<td>' + esc(it.ticketType || '—') + '</td><td>' + esc(it.delivery || '—') + '</td><td>' + esc(it.seller || '—') + '</td></tr>';
      }
      mBody.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.8rem">' +
        '<div>Lowest visible: <b>' + priceExact(cur.cheapestVisible) + '</b> ' + (step ? deltaBadge(step) : '') +
        ' · ' + ls.length + ' listings captured</div>' +
        '<div style="display:flex;gap:0.4rem">' +
        (data.prevSlot ? '<button type="button" class="btn btn-subtle" id="modalPrevSnap" style="padding:0.28rem 0.6rem;font-size:0.78rem">← Older check</button>' : '') +
        (data.nextSlot ? '<button type="button" class="btn btn-subtle" id="modalNextSnap" style="padding:0.28rem 0.6rem;font-size:0.78rem">Newer check →</button>' : '') +
        '<a class="btn btn-subtle" href="/detailed/' + date + '/snapshot/' + encodeURIComponent(cur.scheduledFor) + '" style="padding:0.28rem 0.6rem;font-size:0.78rem">Permalink ↗</a>' +
        '</div></div>' +
        '<div class="diff-banner"><div style="font-weight:640;font-size:0.84rem">Changes since prior 15m check</div>' +
        renderDiffGroupsHtml(data.diff) + '</div>' +
        (ls.length
          ? '<div class="table-wrap"><table><thead><tr><th>Section</th><th>Seat</th><th class="num-right">Price</th><th>Type</th><th>Delivery</th><th>Seller</th></tr></thead><tbody>' + listRows + '</tbody></table></div>'
          : '<div class="empty-state">Only price summary was stored for this check.</div>');

      if (data.prevSlot) E('modalPrevSnap').onclick = function () { openSnapshotModal(date, data.prevSlot); };
      if (data.nextSlot) E('modalNextSnap').onclick = function () { openSnapshotModal(date, data.nextSlot); };
    } catch (e) {
      mBody.innerHTML = '<div class="empty-state">Could not load this snapshot. Try opening the <a href="/detailed/' + date + '" style="color:var(--accent)">archive page</a>.</div>';
    }
  }

  function closeSnapshotModal() {
    E('snapModal').classList.remove('open');
  }

  function openMobileSheet() {
    E('showRail').classList.add('sheet-open');
    E('sheetBackdrop').classList.add('open');
  }
  function closeMobileSheet() {
    E('showRail').classList.remove('sheet-open');
    E('sheetBackdrop').classList.remove('open');
  }

  function setMode(mode) {
    state.mode = mode;
    E('explorerView').style.display = mode === 'explorer' ? '' : 'none';
    E('matrixView').style.display = mode === 'matrix' ? '' : 'none';
    E('navExplorer').classList.toggle('active', mode === 'explorer');
    E('navMatrix').classList.toggle('active', mode === 'matrix');
    syncUrlState();
    if (mode === 'matrix') renderMatrix();
    else drawChart(null);
  }

  async function loadSeries(date, range) {
    var key = date + '|' + range;
    try {
      var res = await fetch('/api/series?date=' + encodeURIComponent(date) + '&days=' + encodeURIComponent(range), { cache: 'no-store' });
      if (!res.ok) throw new Error();
      var data = await res.json();
      if (key !== state.selectedDate + '|' + state.range) return;
      state.points = data.points || [];
      renderShowHeroAndKpis();
      drawChart(null);
      if (state.activeTab === 'readings') renderTabs();
    } catch (e) {
      if (key !== state.selectedDate + '|' + state.range) return;
      state.points = [];
      renderShowHeroAndKpis();
      drawChart(null);
      if (state.activeTab === 'readings') renderTabs();
    }
  }

  async function loadShowDetail(date, force) {
    if (!force && state.detailCache[date]) {
      renderShowHeroAndKpis();
      renderTabs();
      return;
    }
    renderTabs();
    try {
      var res = await fetch('/api/show-detail?date=' + encodeURIComponent(date), { cache: 'no-store' });
      if (!res.ok) throw new Error();
      var data = await res.json();
      state.detailCache[date] = data;
      if (data.current) state.details[date] = data.current;
      if (date === state.selectedDate) {
        renderShowHeroAndKpis();
        renderTabs();
      }
    } catch (e) {
      state.detailCache[date] = { showDate: date, current: null, history: [] };
      if (date === state.selectedDate) renderTabs();
    }
  }

  function selectShow(date, switchExplorer) {
    if (!state.albums[date]) return;
    var changed = state.selectedDate !== date;
    state.selectedDate = date;
    if (changed) {
      state.listingSection = 'all';
      state.listingSearch = '';
      state.showDiffOpen = false;
    }
    if (switchExplorer && state.mode !== 'explorer') {
      setMode('explorer');
    }
    syncUrlState();
    renderRail();
    renderShowHeroAndKpis();
    loadSeries(date, state.range);
    loadShowDetail(date, false);
  }

  async function boot(isRefresh) {
    setLiveStatus('loading', isRefresh ? 'Refreshing…' : 'Syncing…');
    try {
      var res = await fetch('/api/shows', { cache: 'no-store' });
      if (!res.ok) throw new Error();
      var data = await res.json();
      state.albums = data.albums || {};
      state.showDates = Object.keys(state.albums);
      state.latest = data.latest || {};
      state.stats24h = data.stats24h || {};
      state.details = data.details || {};
      if (isRefresh && state.selectedDate) delete state.detailCache[state.selectedDate];

      state.selectedDate = pickDefaultShow();
      renderPulse();
      renderRail();
      if (state.mode === 'matrix') renderMatrix();
      if (state.selectedDate) {
        renderShowHeroAndKpis();
        await Promise.all([
          loadSeries(state.selectedDate, state.range),
          loadShowDetail(state.selectedDate, true)
        ]);
      }
      setLiveStatus('', 'Synced ' + fmtTime(new Date().toISOString()) + ' HKT');
    } catch (e) {
      setLiveStatus('error', 'Sync unavailable — retry');
    }
  }

  // Wire Interactive Controls
  readUrlState();

  E('navExplorer').onclick = function (e) {
    e.preventDefault();
    setMode('explorer');
  };
  E('navMatrix').onclick = function (e) {
    if (!e.metaKey && !e.ctrlKey && !e.shiftKey) {
      e.preventDefault();
      setMode('matrix');
    }
  };
  E('refreshBtn').onclick = function () { boot(true); };

  // Rail Search, Month Chips, Sort
  E('railSearch').oninput = function () {
    state.railSearch = this.value;
    renderRail();
  };
  E('railClear').onclick = function () {
    state.railSearch = '';
    E('railSearch').value = '';
    renderRail();
  };
  var rChips = document.querySelectorAll('[data-rmonth]');
  for (var i = 0; i < rChips.length; i++) {
    rChips[i].onclick = function () {
      state.railMonth = this.getAttribute('data-rmonth');
      for (var k = 0; k < rChips.length; k++) rChips[k].classList.toggle('active', rChips[k] === this);
      renderRail();
    };
  }
  E('railSort').onchange = function () {
    state.railSort = this.value;
    renderRail();
  };

  // Range Buttons
  var rgBtns = document.querySelectorAll('[data-range]');
  for (var r = 0; r < rgBtns.length; r++) {
    rgBtns[r].classList.toggle('active', rgBtns[r].getAttribute('data-range') === state.range);
    rgBtns[r].onclick = function () {
      state.range = this.getAttribute('data-range');
      for (var k = 0; k < rgBtns.length; k++) rgBtns[k].classList.toggle('active', rgBtns[k] === this);
      syncUrlState();
      if (state.selectedDate) loadSeries(state.selectedDate, state.range);
    };
  }

  // Detail Tab Buttons
  var tBtns = document.querySelectorAll('[data-tab]');
  for (var tb = 0; tb < tBtns.length; tb++) {
    tBtns[tb].onclick = function () {
      state.activeTab = this.getAttribute('data-tab');
      syncUrlState();
      renderTabs();
    };
  }

  // Matrix Toolbar
  E('matrixSearch').oninput = function () {
    state.matrixSearch = this.value;
    renderMatrix();
  };
  var mChips = document.querySelectorAll('[data-mmonth]');
  for (var mc = 0; mc < mChips.length; mc++) {
    mChips[mc].onclick = function () {
      state.matrixMonth = this.getAttribute('data-mmonth');
      for (var k = 0; k < mChips.length; k++) mChips[k].classList.toggle('active', mChips[k] === this);
      renderMatrix();
    };
  }
  E('matrixSort').onchange = function () {
    state.matrixSort = this.value;
    renderMatrix();
  };
  var layBtns = document.querySelectorAll('[data-mlayout]');
  for (var lb = 0; lb < layBtns.length; lb++) {
    layBtns[lb].onclick = function () {
      state.matrixLayout = this.getAttribute('data-mlayout');
      for (var k = 0; k < layBtns.length; k++) layBtns[k].classList.toggle('active', layBtns[k] === this);
      renderMatrix();
    };
  }

  // Mobile Picker & Prev/Next Show Step
  E('mobTrigger').onclick = openMobileSheet;
  E('sheetBackdrop').onclick = closeMobileSheet;
  if (E('railSheetClose')) E('railSheetClose').onclick = closeMobileSheet;
  E('mobPrev').onclick = function () {
    var idx = state.showDates.indexOf(state.selectedDate);
    if (idx > 0) selectShow(state.showDates[idx - 1], false);
  };
  E('mobNext').onclick = function () {
    var idx = state.showDates.indexOf(state.selectedDate);
    if (idx >= 0 && idx < state.showDates.length - 1) selectShow(state.showDates[idx + 1], false);
  };

  // Snapshot Modal Dismiss
  E('snapModalClose').onclick = closeSnapshotModal;
  E('snapModal').onclick = function (e) {
    if (e.target === this) closeSnapshotModal();
  };

  // Keyboard Shortcuts (No animation on keyboard action)
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      closeSnapshotModal();
      closeMobileSheet();
      return;
    }
    var tag = document.activeElement ? document.activeElement.tagName : '';
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (e.key === '/') {
      e.preventDefault();
      var input = state.mode === 'matrix' ? E('matrixSearch') : E('railSearch');
      if (input) input.focus();
      return;
    }
    if (state.mode === 'explorer' && (e.key === 'j' || e.key === 'k' || e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      var list = filteredShows(state.railSearch, state.railMonth, state.railSort);
      if (!list.length) return;
      var curIdx = list.indexOf(state.selectedDate);
      var dir = (e.key === 'j' || e.key === 'ArrowDown') ? 1 : -1;
      var nextIdx = curIdx === -1 ? 0 : Math.max(0, Math.min(list.length - 1, curIdx + dir));
      if (list[nextIdx] && list[nextIdx] !== state.selectedDate) {
        e.preventDefault();
        selectShow(list[nextIdx], false);
        var activeEl = E('railList').querySelector('.show-item.active');
        if (activeEl) activeEl.scrollIntoView({ block: 'nearest' });
      }
    }
  });

  bindChartScrubber();
  window.addEventListener('resize', function () {
    if (state.mode === 'explorer') drawChart(null);
  });

  setMode(state.mode);
  boot(false);
  setInterval(function () {
    if (!document.hidden) boot(true);
  }, 60000);
})();
`;

function renderMainDashboardPage() {
  return (
    '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,interactive-widget=resizes-content">' +
    '<meta name="theme-color" content="#090b10">' +
    "<title>Eason · MoreTickets Price Watch</title>" +
    "<style>" + SHARED_CSS + "</style></head><body>" +
    renderTopBar(
      "explorer",
      '<span id="syncLabel" class="sync-label">Syncing…</span>' +
      '<button type="button" id="refreshBtn" class="btn btn-subtle" title="Refresh observations">Refresh</button>'
    ) +
    '<main class="shell">' +
    // Residency Market Pulse Ribbon
    '<section class="pulse-grid" aria-label="Residency market pulse">' +
    '<button type="button" class="pulse-card" id="pulseLowest"><span class="pulse-label">Lowest Entry Night</span><span class="pulse-val">—</span><span class="pulse-sub">Loading…</span></button>' +
    '<button type="button" class="pulse-card" id="pulseDrop"><span class="pulse-label">24h Price Momentum</span><span class="pulse-val">—</span><span class="pulse-sub">Loading…</span></button>' +
    '<div class="pulse-card" id="pulseSpread"><span class="pulse-label">Residency Spread</span><span class="pulse-val">—</span><span class="pulse-sub">26 Recording Sessions shows</span></div>' +
    '<button type="button" class="pulse-card" id="pulseInventory"><span class="pulse-label">1-Ticket Inventory</span><span class="pulse-val">—</span><span class="pulse-sub">15m check cadence</span></button>' +
    "</section>" +

    // View 1: Master-Detail Show Explorer
    '<div id="explorerView">' +
    '<div class="mobile-picker-bar">' +
    '<button type="button" class="mobile-step-btn" id="mobPrev" aria-label="Previous show">‹</button>' +
    '<button type="button" class="mobile-picker-trigger" id="mobTrigger">' +
    '<span class="mobile-picker-title" id="mobShowTitle">Select show…</span>' +
    '<span style="display:flex;align-items:center;gap:0.35rem;flex-shrink:0"><b id="mobShowPrice" class="num" style="font-size:0.86rem;color:var(--accent)">—</b><span style="color:var(--text-muted);font-size:0.75rem">▾</span></span>' +
    "</button>" +
    '<button type="button" class="mobile-step-btn" id="mobNext" aria-label="Next show">›</button>' +
    "</div>" +
    '<div id="sheetBackdrop" class="sheet-backdrop"></div>' +

    '<div class="workspace">' +
    // Left Rail
    '<aside class="rail" id="showRail" aria-label="All 26 concert nights">' +
    '<div class="rail-head">' +
    '<div class="rail-sheet-top"><span class="rail-sheet-title">Select Concert Night (26)</span><button type="button" class="btn btn-subtle" id="railSheetClose" style="padding:0.22rem 0.58rem;font-size:0.76rem">Done</button></div>' +
    '<div class="search-box">' +
    '<input type="search" id="railSearch" placeholder="Search album or date…" aria-label="Search album or date">' +
    '<span class="search-hint" id="railHint">/</span>' +
    '<button type="button" class="search-clear" id="railClear" style="display:none" aria-label="Clear search">×</button>' +
    "</div>" +
    '<div class="filter-row">' +
    '<div class="chip-group">' +
    '<button type="button" class="chip active" data-rmonth="all">All</button>' +
    '<button type="button" class="chip" data-rmonth="12">Dec</button>' +
    '<button type="button" class="chip" data-rmonth="01">Jan</button>' +
    '<button type="button" class="chip" data-rmonth="02">Feb</button>' +
    '<button type="button" class="chip" data-rmonth="wknd">Wknd</button>' +
    "</div>" +
    '<select id="railSort" class="mini-select" aria-label="Sort shows">' +
    '<option value="date">By Date</option>' +
    '<option value="price">Cheapest</option>' +
    '<option value="drop">24h Drop</option>' +
    "</select></div></div>" +
    '<div class="rail-list" id="railList" role="listbox" aria-label="Tracked shows"></div>' +
    "</aside>" +

    // Right Stage
    '<div class="stage">' +
    '<section class="panel" aria-labelledby="heroTitle">' +
    '<div class="hero-top">' +
    '<div><div class="hero-eyebrow" id="heroEyebrow">Recording Sessions</div>' +
    '<h1 class="hero-title" id="heroTitle">Loading show…</h1>' +
    '<p class="hero-album" id="heroAlbum">—</p></div>' +
    '<div class="hero-actions">' +
    '<a id="heroHistoryBtn" class="btn btn-subtle" href="/detailed">Snapshot Archive</a>' +
    '<a id="heroBuyBtn" class="btn btn-primary" href="' + MORETICKETS_URL + '" target="_blank" rel="noopener">Pick Seats on MoreTickets ↗</a>' +
    "</div></div>" +

    '<div class="kpi-grid">' +
    '<div class="kpi-box">' +
    '<div class="kpi-label"><span>Starting Price</span></div>' +
    '<div class="kpi-main" id="kpiCurrent">—</div>' +
    '<div class="kpi-foot" id="kpiUpdated">Loading verified observations…</div>' +
    "</div>" +
    '<div class="kpi-box">' +
    '<div class="kpi-label"><span>Window Low – High</span><span id="kpiRangeBadge"></span></div>' +
    '<div id="kpiRangeMain">—</div>' +
    '<div class="kpi-foot" id="kpiRangeFoot">—</div>' +
    "</div>" +
    '<div class="kpi-box">' +
    '<div class="kpi-label"><span>1-Ticket Section Floors</span><span id="kpiSectionMeta" style="text-transform:none;letter-spacing:0;font-weight:500"></span></div>' +
    '<div class="sections-mini" id="kpiSections"></div>' +
    "</div></div></section>" +

    // Price Trajectory Chart
    '<section class="panel" aria-labelledby="chartHeading">' +
    '<div class="panel-head">' +
    '<div><h2 class="panel-title" id="chartHeading">Starting-Price Trajectory</h2></div>' +
    '<div class="seg-group" role="group" aria-label="Time range">' +
    '<button type="button" class="seg-btn active" data-range="1">24H</button>' +
    '<button type="button" class="seg-btn" data-range="7">7D</button>' +
    '<button type="button" class="seg-btn" data-range="30">30D</button>' +
    '<button type="button" class="seg-btn" data-range="all">ALL</button>' +
    "</div></div>" +
    '<div class="chart-readout" id="chartReadout" role="status"><span>Loading observations…</span><span></span></div>' +
    '<div class="chart-wrap"><svg id="chart" role="img" aria-label="Starting price over time"></svg></div>' +
    "</section>" +

    // Integrated Show Listings, Snapshots & Readings Tabs
    '<section class="panel" aria-label="Show listings and history">' +
    '<div class="tabs-bar">' +
    '<div class="tab-list" role="tablist">' +
    '<button type="button" class="tab-btn active" data-tab="listings">Ticket Listings <span class="tab-count" id="countListings">0</span></button>' +
    '<button type="button" class="tab-btn" data-tab="snapshots">15m Snapshot Diffs <span class="tab-count" id="countSnapshots">0</span></button>' +
    '<button type="button" class="tab-btn" data-tab="readings">Price Log <span class="tab-count" id="countReadings">0</span></button>' +
    "</div></div>" +
    '<div id="tabContent"></div>' +
    "</section></div></div></div>" +

    // View 2: All 26 Shows Comparison Matrix
    '<section id="matrixView" style="display:none" aria-label="All 26 shows comparison">' +
    '<div class="panel">' +
    '<div class="panel-head">' +
    '<div><h1 class="panel-title" style="font-size:1.25rem">All 26 Recording Sessions Shows</h1>' +
    '<p class="panel-sub">Compare starting prices, 24-hour trends, and 1-ticket section floors across the full residency.</p></div>' +
    '<div class="seg-group">' +
    '<button type="button" class="seg-btn active" data-mlayout="table">Table</button>' +
    '<button type="button" class="seg-btn" data-mlayout="cards">Cards</button>' +
    "</div></div>" +
    '<div class="toolbar">' +
    '<div class="toolbar-left">' +
    '<input type="search" id="matrixSearch" class="input-sm" placeholder="Filter by album or date…">' +
    '<div class="chip-group">' +
    '<button type="button" class="chip active" data-mmonth="all">All (26)</button>' +
    '<button type="button" class="chip" data-mmonth="12">Dec</button>' +
    '<button type="button" class="chip" data-mmonth="01">Jan</button>' +
    '<button type="button" class="chip" data-mmonth="02">Feb</button>' +
    '<button type="button" class="chip" data-mmonth="wknd">Weekends</button>' +
    "</div></div>" +
    '<div class="toolbar-right">' +
    '<select id="matrixSort" class="mini-select" aria-label="Sort matrix">' +
    '<option value="date">Sort: Show Date</option>' +
    '<option value="price">Sort: Lowest From</option>' +
    '<option value="drop">Sort: 24h Drop</option>' +
    '<option value="stalls">Sort: Stalls Floor</option>' +
    '<option value="circle">Sort: Circle Floor</option>' +
    '<option value="gallery">Sort: Gallery Floor</option>' +
    '<option value="listings">Sort: Most Listings</option>' +
    "</select></div></div>" +
    '<div id="matrixBody"></div>' +
    "</div></section>" +

    '<footer class="site-footer">' +
    "<div>Advertised HKD “from” &amp; lowest visible 1-ticket listing prices before checkout fees. Lines break when checks are &gt;20m apart.</div>" +
    '<div class="kbd-legend">Shortcuts: <kbd>/</kbd> Search · <kbd>J</kbd>/<kbd>K</kbd> Next/Prev show</div>' +
    "</footer></main>" +

    // Snapshot Inspector Modal
    '<div class="backdrop" id="snapModal" role="dialog" aria-modal="true" aria-labelledby="snapModalTitle">' +
    '<div class="modal-card">' +
    '<div class="modal-head"><h3 id="snapModalTitle" style="margin:0;font-size:1rem">Snapshot</h3>' +
    '<button type="button" class="btn btn-subtle" id="snapModalClose" style="padding:0.28rem 0.65rem">Close</button></div>' +
    '<div class="modal-body" id="snapModalBody"></div>' +
    "</div></div>" +

    "<script>" + CLIENT_SCRIPT + "</script></body></html>"
  );
}

// SSR /detailed Page — All 26 Shows Section Matrix with Instant Filtering & Sorting
async function detailPage(env) {
  const result = await env.DB.prepare(
    "SELECT data FROM (SELECT data, ROW_NUMBER() OVER (PARTITION BY show_date ORDER BY observed_at DESC, scheduled_for DESC) AS rank FROM detailed_observations) WHERE rank=1"
  )
    .bind()
    .all();

  const details = {};
  for (const v of result.results ?? []) {
    try {
      const o = cleanDetail(JSON.parse(v.data));
      if (o) details[o.showDate] = o;
    } catch {}
  }

  let cheapestShow = null;
  let totalListings = 0;
  for (const [d, o] of Object.entries(details)) {
    if (!cheapestShow || o.cheapestVisible < cheapestShow.price) {
      cheapestShow = { date: d, price: o.cheapestVisible, album: initial.albums[d] };
    }
    if (o.listingCount) totalListings += o.listingCount;
  }

  const rowsHtml = showDates
    .map((d, idx) => {
      const album = initial.albums[d];
      const o = details[d];
      const title = esc(showDateFmt.format(new Date(d + "T00:00:00Z")));
      const month = d.slice(5, 7);
      const dayOfWeek = new Date(d + "T00:00:00Z").getUTCDay();
      const wknd = dayOfWeek === 0 || dayOfWeek === 5 || dayOfWeek === 6 ? "1" : "0";
      const priceAttr = o ? o.cheapestVisible : 99999999;
      const stallsAttr = o?.sectionMin?.Stalls?.price ?? 99999999;
      const circleAttr = o?.sectionMin?.Circle?.price ?? 99999999;
      const galleryAttr = o?.sectionMin?.Gallery?.price ?? 99999999;
      const listingsAttr = o?.listingCount ?? -1;

      const secCols = detailSections
        .map((k) => {
          const v = o?.sectionMin?.[k];
          return (
            '<td class="num-right">' +
            (v
              ? "<b>" + hkPrice(v.price) + "</b>" + (v.row ? '<div style="font-size:0.73rem;color:var(--text-muted)">Row ' + esc(v.row) + "</div>" : "")
              : '<span style="color:var(--text-muted)">—</span>') +
            "</td>"
          );
        })
        .join("");

      return (
        '<tr data-show="' + d + '" data-month="' + month + '" data-wknd="' + wknd + '" data-price="' + priceAttr +
        '" data-stalls="' + stallsAttr + '" data-circle="' + circleAttr + '" data-gallery="' + galleryAttr +
        '" data-listings="' + listingsAttr + '" data-search="' + esc((d + " " + title + " " + album).toLowerCase()) + '">' +
        '<td><div style="display:flex;align-items:center;gap:0.55rem">' +
        '<span style="color:var(--text-muted);font-size:0.76rem">#' + String(idx + 1).padStart(2, "0") + "</span>" +
        '<div><div style="font-weight:650"><a href="/detailed/' + d + '">' + title + "</a></div>" +
        '<div style="color:var(--accent);font-size:0.82rem">' + esc(album) + "</div></div></div></td>" +
        '<td class="num-right"><b style="font-size:0.96rem">' + (o ? hkPrice(o.cheapestVisible) : "—") + "</b></td>" +
        secCols +
        '<td class="num-right">' +
        (o
          ? (o.listingCount ? "<b>" + o.listingCount + "</b>" : "Checked") +
            '<div style="font-size:0.73rem;color:var(--text-muted)">' + esc(hkTime.format(new Date(o.observedAt))) + " HKT</div>"
          : '<span style="color:var(--text-muted)">Pending</span>') +
        "</td>" +
        '<td class="num-right"><div style="display:inline-flex;gap:0.35rem">' +
        '<a class="btn btn-subtle" href="/?show=' + d + '" style="padding:0.26rem 0.58rem;font-size:0.77rem">Trend</a>' +
        '<a class="btn btn-subtle" href="/detailed/' + d + '" style="padding:0.26rem 0.58rem;font-size:0.77rem">Snapshots</a>' +
        (o ? '<a class="btn btn-subtle" href="' + esc(o.source) + '" target="_blank" rel="noopener" style="padding:0.26rem 0.5rem;font-size:0.77rem" title="View MoreTickets listings">↗</a>' : "") +
        "</div></td></tr>"
      );
    })
    .join("");

  const detailScript = String.raw`
'use strict';
(function(){
  var tbody = document.getElementById('detRows');
  var rows = Array.prototype.slice.call(tbody.querySelectorAll('tr'));
  var qIn = document.getElementById('detSearch');
  var sortSel = document.getElementById('detSort');
  var month = 'all';
  function apply(){
    var q = qIn.value.trim().toLowerCase();
    var sk = sortSel.value;
    rows.sort(function(a,b){
      if(sk==='date') return a.getAttribute('data-show').localeCompare(b.getAttribute('data-show'));
      if(sk==='listings') return Number(b.getAttribute('data-listings')) - Number(a.getAttribute('data-listings'));
      return Number(a.getAttribute('data-'+sk)) - Number(b.getAttribute('data-'+sk));
    });
    var vis = 0;
    for(var i=0;i<rows.length;i++){
      var r = rows[i];
      var mOk = month==='all' || (month==='wknd' ? r.getAttribute('data-wknd')==='1' : r.getAttribute('data-month')===month);
      var qOk = !q || r.getAttribute('data-search').indexOf(q)!==-1;
      r.style.display = (mOk && qOk) ? '' : 'none';
      if(mOk && qOk) vis++;
      tbody.appendChild(r);
    }
    document.getElementById('detEmpty').style.display = vis ? 'none' : '';
  }
  qIn.oninput = apply;
  sortSel.onchange = apply;
  var chips = document.querySelectorAll('[data-dmonth]');
  for(var i=0;i<chips.length;i++){
    chips[i].onclick = function(){
      month = this.getAttribute('data-dmonth');
      for(var k=0;k<chips.length;k++) chips[k].classList.toggle('active', chips[k]===this);
      apply();
    };
  }
})();
`;

  return html(
    '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' +
      '<meta name="theme-color" content="#090b10">' +
      "<title>All 26 Shows · Detailed MoreTickets Prices</title>" +
      "<style>" + SHARED_CSS + "</style></head><body>" +
      renderTopBar("matrix") +
      '<main class="shell">' +
      '<section class="pulse-grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">' +
      '<div class="pulse-card"><span class="pulse-label">Detailed Coverage</span><span class="pulse-val">' +
      Object.keys(details).length + " / 26 shows</span><span class=\"pulse-sub\">Checked every 15 minutes · 1 ticket</span></div>" +
      '<div class="pulse-card"><span class="pulse-label">Lowest Visible Seat</span><span class="pulse-val">' +
      (cheapestShow ? hkPrice(cheapestShow.price) : "—") +
      '</span><span class="pulse-sub">' +
      (cheapestShow ? esc(showShortFmt.format(new Date(cheapestShow.date + "T00:00:00Z")) + " · " + cheapestShow.album) : "Awaiting snapshots") +
      "</span></div>" +
      '<div class="pulse-card"><span class="pulse-label">Active 1-Ticket Listings</span><span class="pulse-val">' +
      (totalListings ? totalListings.toLocaleString("en-HK") : "—") +
      '</span><span class="pulse-sub">Lowest visible HKD prices before fees</span></div>' +
      "</section>" +
      '<section class="panel">' +
      '<div class="panel-head"><div><h1 class="panel-title" style="font-size:1.3rem">Detailed 1-Ticket Prices by Section</h1>' +
      '<p class="panel-sub">Lowest visible listing per section across all 26 Recording Sessions nights. A dash indicates no qualifying listing in that section.</p></div></div>' +
      '<div class="toolbar">' +
      '<div class="toolbar-left">' +
      '<input type="search" id="detSearch" class="input-sm" placeholder="Filter by album or date…">' +
      '<div class="chip-group">' +
      '<button type="button" class="chip active" data-dmonth="all">All (26)</button>' +
      '<button type="button" class="chip" data-dmonth="12">Dec</button>' +
      '<button type="button" class="chip" data-dmonth="01">Jan</button>' +
      '<button type="button" class="chip" data-dmonth="02">Feb</button>' +
      '<button type="button" class="chip" data-dmonth="wknd">Weekends</button>' +
      "</div></div>" +
      '<div class="toolbar-right">' +
      '<select id="detSort" class="mini-select" aria-label="Sort shows">' +
      '<option value="date">Sort: Show Date</option>' +
      '<option value="price">Sort: Lowest Visible</option>' +
      '<option value="stalls">Sort: Stalls Floor</option>' +
      '<option value="circle">Sort: Circle Floor</option>' +
      '<option value="gallery">Sort: Gallery Floor</option>' +
      '<option value="listings">Sort: Most Listings</option>' +
      "</select></div></div>" +
      '<div class="table-wrap"><table><thead><tr>' +
      "<th>Show &amp; Featured Album</th>" +
      '<th class="num-right">Lowest Visible</th>' +
      '<th class="num-right">Stalls</th>' +
      '<th class="num-right">Circle</th>' +
      '<th class="num-right">Gallery</th>' +
      '<th class="num-right">Listings &amp; Check</th>' +
      '<th class="num-right">Actions</th>' +
      '</tr></thead><tbody id="detRows">' +
      rowsHtml +
      "</tbody></table></div>" +
      '<div id="detEmpty" class="empty-state" style="display:none;margin-top:0.75rem">No shows match your filter.</div>' +
      "</section></main><script>" +
      detailScript +
      "</script></body></html>"
  );
}

function showCardText(c) {
  return [c.section, c.seat, hkPrice(c.price), c.seller && "Seller " + c.seller, c.delivery]
    .filter(Boolean)
    .map(esc)
    .join(" · ");
}

function renderServerDeltaBadge(change, suffix = "") {
  if (!change) return '<span class="badge badge-neutral">Unchanged</span>';
  const cls = change < 0 ? "badge-good" : "badge-bad";
  const sign = change < 0 ? "−" : "+";
  return '<span class="badge ' + cls + '">' + sign + hkPrice(Math.abs(change)) + esc(suffix) + "</span>";
}

function drawDiff(diff) {
  if (!diff) {
    return '<p style="color:var(--text-muted);font-size:0.85rem;margin:0.5rem 0 0">A complete previous snapshot is needed to compare individual listing cards.</p>';
  }
  if (!diff.added.length && !diff.removed.length && !diff.changed.length) {
    return '<p style="color:var(--text-secondary);font-size:0.85rem;margin:0.5rem 0 0">No listing additions, removals, or matched price edits detected since the previous check.</p>';
  }
  let out = '<div class="diff-groups">';
  if (diff.changed.length) {
    out +=
      '<div class="diff-group"><h4 style="color:var(--info)">Matched Changes (' +
      diff.changed.length +
      ')</h4><ul class="diff-items">' +
      diff.changed
        .map(([a, b]) => {
          const pd = b.price - a.price;
          return "<li>" + showCardText(a) + " → <b>" + hkPrice(b.price) + "</b> " + (pd ? renderServerDeltaBadge(pd) : "") + "</li>";
        })
        .join("") +
      "</ul></div>";
  }
  if (diff.added.length) {
    out +=
      '<div class="diff-group"><h4 style="color:var(--good)">Appeared (' +
      diff.added.length +
      ')</h4><ul class="diff-items">' +
      diff.added.map((c) => "<li>" + showCardText(c) + "</li>").join("") +
      "</ul></div>";
  }
  if (diff.removed.length) {
    out +=
      '<div class="diff-group"><h4 style="color:var(--bad)">Disappeared (' +
      diff.removed.length +
      ')</h4><ul class="diff-items">' +
      diff.removed.map((c) => "<li>" + showCardText(c) + "</li>").join("") +
      "</ul></div>";
  }
  out += "</div>";
  return out;
}

function detailShell(title, breadcrumbsHtml, bodyHtml, scriptHtml = "") {
  return html(
    '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' +
      '<meta name="theme-color" content="#090b10">' +
      "<title>" + esc(title) + "</title>" +
      "<style>" + SHARED_CSS + "</style></head><body>" +
      renderTopBar("") +
      '<main class="shell">' +
      '<nav class="breadcrumbs" aria-label="Breadcrumb">' + breadcrumbsHtml + "</nav>" +
      bodyHtml +
      "</main>" +
      (scriptHtml ? "<script>" + scriptHtml + "</script>" : "") +
      "</body></html>"
  );
}

async function detailHistory(env, path) {
  const [, , day, kind, value, extra] = path.split("/");
  if (
    extra ||
    !Object.hasOwn(initial.albums, day) ||
    (kind && !["before", "snapshot"].includes(kind)) ||
    Boolean(kind) !== Boolean(value)
  ) {
    return json({ error: "Invalid show or time" }, 404);
  }
  let time = null;
  if (value) {
    try {
      time = new Date(decodeURIComponent(value)).toISOString();
    } catch {
      return json({ error: "Invalid time" }, 404);
    }
  }

  const album = initial.albums[day];
  const formattedDay = showDateFmt.format(new Date(day + "T00:00:00Z"));
  const read = async (sql, ...args) => (await env.DB.prepare(sql).bind(...args).all()).results ?? [];

  if (kind === "snapshot") {
    const [rows, newer] = await Promise.all([
      read("SELECT data FROM detailed_observations WHERE show_date=? AND scheduled_for<=? ORDER BY scheduled_for DESC LIMIT 2", day, time),
      read("SELECT scheduled_for FROM detailed_observations WHERE show_date=? AND scheduled_for>? ORDER BY scheduled_for ASC LIMIT 1", day, time)
    ]);
    const current = rows[0] && cleanDetail(JSON.parse(rows[0].data));
    const previous = rows[1] && cleanDetail(JSON.parse(rows[1].data));
    if (!current || current.scheduledFor !== time) return json({ error: "Snapshot not found" }, 404);
    const nextSlot = newer[0]?.scheduled_for ?? null;
    const diff = compareListings(previous, current);

    const change = previous ? current.cheapestVisible - previous.cheapestVisible : null;
    const breadcrumbs =
      '<a href="/">Show Explorer</a><span>/</span>' +
      '<a href="/detailed">All 26 Shows</a><span>/</span>' +
      '<a href="/detailed/' + day + '">' + esc(formattedDay) + "</a><span>/</span>" +
      "<span>" + esc(stamp(current)) + "</span>";

    const listings = current.listings ?? [];
    const tableRows = listings
      .map((c) => {
        const m = (c.section || "").match(/^(Stalls|Circle|Gallery)\b/i);
        const sKey = m ? detailSections.find((s) => s.toLowerCase() === m[1].toLowerCase()) : "";
        return (
          '<tr data-sec="' + sKey + '" data-search="' + esc([c.section, c.seat, c.seller, c.ticketType, c.delivery, c.flags].join(" ").toLowerCase()) + '">' +
          "<td>" + (sKey ? '<span class="sec-pill sec-' + sKey + '">' + sKey + "</span> " : "") + "<b>" + esc(c.section || "—") + "</b></td>" +
          "<td>" + esc(c.seat || "—") + "</td>" +
          '<td class="num-right"><b>' + hkPrice(c.price) + "</b>" +
          (c.price === current.cheapestVisible ? ' <span class="badge badge-good">Floor</span>' : "") + "</td>" +
          "<td>" + esc(c.seller || "—") + "</td>" +
          "<td>" + esc(c.ticketType || "—") + "</td>" +
          "<td>" + esc(c.delivery || "—") + "</td>" +
          '<td style="color:var(--text-secondary)">' + esc(c.flags || "—") + "</td></tr>"
        );
      })
      .join("");

    const snapScript = listings.length
      ? String.raw`
'use strict';
(function(){
  var sec = 'all', qIn = document.getElementById('snapSearch');
  var rows = Array.prototype.slice.call(document.querySelectorAll('#snapRows tr'));
  function filter(){
    var q = qIn.value.trim().toLowerCase();
    for(var i=0;i<rows.length;i++){
      var r = rows[i];
      var sOk = sec==='all' || r.getAttribute('data-sec')===sec;
      var qOk = !q || r.getAttribute('data-search').indexOf(q)!==-1;
      r.style.display = (sOk && qOk) ? '' : 'none';
    }
  }
  qIn.oninput = filter;
  var chips = document.querySelectorAll('[data-ssec]');
  for(var i=0;i<chips.length;i++){
    chips[i].onclick = function(){
      sec = this.getAttribute('data-ssec');
      for(var k=0;k<chips.length;k++) chips[k].classList.toggle('active', chips[k]===this);
      filter();
    };
  }
})();
`
      : "";

    const body =
      '<section class="panel" style="margin-bottom:0.95rem">' +
      '<div class="hero-top"><div>' +
      '<div class="hero-eyebrow">Point-in-time Snapshot · 1 Ticket</div>' +
      '<h1 class="hero-title">' + esc(formattedDay) + "</h1>" +
      '<p class="hero-album">' + esc(album) + "</p></div>" +
      '<div class="hero-actions">' +
      (previous ? '<a class="btn btn-subtle" href="/detailed/' + day + "/snapshot/" + slotPath(previous.scheduledFor) + '">← Older check</a>' : "") +
      (nextSlot ? '<a class="btn btn-subtle" href="/detailed/' + day + "/snapshot/" + slotPath(nextSlot) + '">Newer check →</a>' : "") +
      '<a class="btn btn-subtle" href="/?show=' + day + '">Price Trend</a>' +
      '<a class="btn btn-primary" href="' + esc(current.source) + '" target="_blank" rel="noopener">MoreTickets ↗</a>' +
      "</div></div>" +
      '<div class="kpi-grid">' +
      '<div class="kpi-box"><div class="kpi-label">Captured At</div><div class="kpi-main" style="font-size:1.2rem">' + esc(stamp(current)) + '</div><div class="kpi-foot">' +
      listings.length + " cards saved" + (current.listingCount ? " of " + current.listingCount + " shown" : "") + " · " +
      (current.complete ? "Complete view" : "Partial capture") + "</div></div>" +
      '<div class="kpi-box"><div class="kpi-label">Lowest Visible</div><div class="kpi-main">' +
      hkPrice(current.cheapestVisible) + " " + (previous ? renderServerDeltaBadge(change) : "") +
      '</div><div class="kpi-foot">' + (previous ? "Prior check: " + hkPrice(previous.cheapestVisible) : "First recorded check") + "</div></div>" +
      '<div class="kpi-box"><div class="kpi-label">Section Floors</div><div class="sections-mini">' +
      detailSections
        .map((k) => {
          const v = current.sectionMin[k];
          return '<div class="sec-tile"><div class="sec-name">' + k + '</div><div class="sec-price">' + (v ? hkPrice(v.price) : "—") + '</div><div class="sec-row">' + (v?.row ? "Row " + esc(v.row) : "—") + "</div></div>";
        })
        .join("") +
      "</div></div></div></section>" +
      '<section class="panel" style="margin-bottom:0.95rem">' +
      '<h2 class="panel-title">Changes Since Previous Snapshot</h2>' +
      (diff
        ? '<p class="panel-sub">' + diff.added.length + " appeared · " + diff.removed.length + " disappeared · " + diff.changed.length + " matched listings changed</p>"
        : "") +
      drawDiff(diff) +
      '<p style="margin:0.75rem 0 0;font-size:0.76rem;color:var(--text-muted)">Without a stable listing ID, an edit may appear as one card disappearing and another appearing rather than a confirmed sale.</p>' +
      "</section>" +
      '<section class="panel">' +
      '<div class="panel-head"><h2 class="panel-title">Captured 1-Ticket Listings (' + listings.length + ")</h2></div>" +
      (listings.length
        ? '<div class="toolbar"><div class="toolbar-left"><div class="chip-group">' +
          '<button type="button" class="chip active" data-ssec="all">All (' + listings.length + ")</button>" +
          '<button type="button" class="chip" data-ssec="Stalls">Stalls</button>' +
          '<button type="button" class="chip" data-ssec="Circle">Circle</button>' +
          '<button type="button" class="chip" data-ssec="Gallery">Gallery</button>' +
          '</div></div><div class="toolbar-right"><input type="search" id="snapSearch" class="input-sm" placeholder="Filter row, seat, seller…"></div></div>' +
          '<div class="table-wrap"><table><thead><tr><th>Section / Row</th><th>Seat</th><th class="num-right">HK$ / Ticket</th><th>Seller</th><th>Ticket Type</th><th>Delivery</th><th>Notes</th></tr></thead><tbody id="snapRows">' +
          tableRows +
          "</tbody></table></div>"
        : '<div class="empty-state">Only the section price summary was saved for this older check.</div>') +
      "</section>";

    return detailShell("Snapshot · " + formattedDay, breadcrumbs, body, snapScript);
  }

  const rows =
    kind === "before"
      ? await read("SELECT data FROM detailed_observations WHERE show_date=? AND scheduled_for<? ORDER BY scheduled_for DESC LIMIT 81", day, time)
      : await read("SELECT data FROM detailed_observations WHERE show_date=? ORDER BY scheduled_for DESC LIMIT 81", day);

  const records = rows
    .map((x) => {
      try {
        return cleanDetail(JSON.parse(x.data));
      } catch {
        return null;
      }
    })
    .filter(Boolean);

  const latestRec = records[0] ?? null;
  const entries = records
    .slice(0, 80)
    .map((o, i) => {
      const p = records[i + 1];
      const diff = compareListings(p, o);
      const delta = p ? o.cheapestVisible - p.cheapestVisible : null;
      const hasActivity = Boolean(delta || (diff && (diff.added.length || diff.removed.length || diff.changed.length)));
      return (
        '<div class="snap-row" data-changed="' + (hasActivity ? "1" : "0") + '">' +
        '<div class="snap-row-left">' +
        '<a class="snap-time" href="/detailed/' + day + "/snapshot/" + slotPath(o.scheduledFor) + '" style="color:var(--accent)">' + esc(stamp(o)) + "</a>" +
        "<span>Floor <b>" + hkPrice(o.cheapestVisible) + "</b></span>" +
        (delta ? renderServerDeltaBadge(delta) : "") +
        (o.listingCount ? '<span style="color:var(--text-muted)">' + o.listingCount + " listings</span>" : "") +
        "</div>" +
        '<div class="snap-row-right">' +
        (diff
          ? diff.added.length || diff.removed.length || diff.changed.length
            ? (diff.added.length ? '<span class="badge badge-good">+' + diff.added.length + " appeared</span>" : "") +
              (diff.removed.length ? '<span class="badge badge-bad">−' + diff.removed.length + " gone</span>" : "") +
              (diff.changed.length ? '<span class="badge badge-info">' + diff.changed.length + " changed</span>" : "")
            : '<span class="badge badge-neutral">No listing diff</span>'
          : '<span class="badge badge-neutral">Summary</span>') +
        '<a class="btn btn-subtle" href="/detailed/' + day + "/snapshot/" + slotPath(o.scheduledFor) + '" style="padding:0.26rem 0.6rem;font-size:0.77rem">Open →</a>' +
        "</div></div>"
      );
    })
    .join("");

  const histScript = entries
    ? String.raw`
'use strict';
(function(){
  var rows = document.querySelectorAll('.snap-row');
  var bAll = document.getElementById('hAll'), bChg = document.getElementById('hChg');
  function set(only){
    bAll.classList.toggle('active', !only);
    bChg.classList.toggle('active', only);
    for(var i=0;i<rows.length;i++){
      rows[i].style.display = (!only || rows[i].getAttribute('data-changed')==='1') ? '' : 'none';
    }
  }
  bAll.onclick = function(){ set(false); };
  bChg.onclick = function(){ set(true); };
})();
`
    : "";

  const breadcrumbs =
    '<a href="/">Show Explorer</a><span>/</span>' +
    '<a href="/detailed">All 26 Shows</a><span>/</span>' +
    "<span>" + esc(formattedDay) + "</span>";

  const body =
    '<section class="panel" style="margin-bottom:0.95rem">' +
    '<div class="hero-top"><div>' +
    '<div class="hero-eyebrow">15-Minute Snapshot Archive · 1 Ticket</div>' +
    '<h1 class="hero-title">' + esc(formattedDay) + "</h1>" +
    '<p class="hero-album">' + esc(album) + "</p></div>" +
    '<div class="hero-actions">' +
    '<a class="btn btn-subtle" href="/?show=' + day + '">Interactive Price Chart</a>' +
    (latestRec ? '<a class="btn btn-primary" href="' + esc(latestRec.source) + '" target="_blank" rel="noopener">MoreTickets ↗</a>' : "") +
    "</div></div></section>" +
    '<section class="panel">' +
    '<div class="toolbar">' +
    '<div class="toolbar-left"><h2 class="panel-title">Snapshot Timeline</h2></div>' +
    (entries
      ? '<div class="toolbar-right"><div class="chip-group">' +
        '<button type="button" class="chip active" id="hAll">All checks (' + Math.min(80, records.length) + ")</button>" +
        '<button type="button" class="chip" id="hChg">With changes only</button>' +
        "</div></div>"
      : "") +
    "</div>" +
    (entries ? '<div class="timeline">' + entries + "</div>" : '<div class="empty-state">No detailed observations recorded for this show yet.</div>') +
    (records.length > 80
      ? '<div style="margin-top:1rem"><a class="btn btn-subtle" href="/detailed/' + day + "/before/" + slotPath(records[79].scheduledFor) + '">Older snapshots →</a></div>'
      : "") +
    "</section>";

  return detailShell("Snapshot History · " + formattedDay, breadcrumbs, body, histScript);
}

async function saveDetails(req, env, u) {
  if (req.headers.get("origin") && req.headers.get("origin") !== u.origin) return json({ error: "Unexpected origin" }, 403);
  if (!req.headers.get("content-type")?.startsWith("application/json")) return json({ error: "Expected JSON" }, 415);
  const body = await req.text();
  if (body.length > 100000) return json({ error: "Batch too large" }, 413);
  let parsed;
  try {
    parsed = JSON.parse(body);
  } catch {
    return json({ error: "Malformed JSON" }, 400);
  }
  if (!Array.isArray(parsed) || !parsed.length || parsed.length > 100) return json({ error: "Invalid detail batch" }, 400);
  const list = parsed.map(cleanDetail);
  if (list.some((x) => !x)) return json({ error: "Invalid detail batch" }, 400);
  const rows = await env.DB.batch(
    list.map((o) =>
      env.DB.prepare("INSERT OR IGNORE INTO detailed_observations (show_date, scheduled_for, observed_at, data) VALUES (?, ?, ?, ?)").bind(
        o.showDate,
        o.scheduledFor,
        o.observedAt,
        JSON.stringify(o)
      )
    )
  );
  return json({
    received: list.length,
    inserted: rows.reduce((a, o) => a + (o.meta?.changes || 0), 0)
  });
}

function cleanPair(raw) {
  if (raw?.quantity !== 2 || raw.adjacent !== true || !Array.isArray(raw.listings)) return null;
  const empty = raw.listingCount === 0 && raw.listings.length === 0;
  if (!empty && !safePrice(raw.cheapestVisible) && !raw.listings.some(c => safePrice(c?.price))) return null;
  const o = cleanDetail({
    ...raw, quantity: 1,
    cheapestVisible: empty ? 1 : Math.min(...raw.listings.map(c => c?.price).filter(safePrice))
  });
  if (!o || o.observedAt < RETENTION_SINCE || (!empty && !o.listings?.length)) return null;
  return {
    ...o, quantity: 2, adjacent: true,
    ...(empty ? {listingCount: 0, cheapestVisible: null, sectionMin: {}, listings: [], complete: raw.complete === true} : {})
  };
}

const parsePairRow = row => {
  try { return row ? cleanPair(JSON.parse(row.data)) : null; } catch { return null; }
};

function pairStatement(db, date) {
  return db.prepare("SELECT data FROM pair_observations WHERE show_date = ? ORDER BY scheduled_for DESC LIMIT 1").bind(date);
}
async function currentPair(env, date) {
  if (!env.PAIRS_DB) return null;
  try {
    return parsePairRow((await pairStatement(env.PAIRS_DB, date).all()).results?.[0]);
  } catch { return null; }
}
function annotateSingleOnly(single, pair) {
  if (!single?.complete || !pair?.complete || Math.abs(Date.parse(single.observedAt) - Date.parse(pair.observedAt)) > 10 * 60000) return single;
  const idsAvailable = pair.listings.every(c => c.id);
  const pairIds = new Set(pair.listings.map(c => c.id).filter(Boolean));
  const classify = c => {
    if (pair.listings.length === 0) return true;
    if (c.id && idsAvailable && single.listings.filter(x => x.id === c.id).length === 1) return !pairIds.has(c.id);
    // A missing price or a changed ordering isn't enough to identify a listing.
    // Without IDs, only mark concrete seats if all pair cards can be ruled out;
    // a vague pair card remains a possible match.
    const row = str => {
      const m = str.match(/^(Stalls|Circle|Gallery)(?:[（(]Row [^）)]*[）)])?\s+([A-Z]{1,3})$/i);
      return m ? m.slice(1).join(':').toLowerCase() : '';
    };
    const sr = row(c.section), n = c.seat.match(/^Seat\s*(\d+)$/i);
    if (!sr || !n) return false;
    return pair.listings.every(p => {
      const pr = row(p.section);
      if (!pr) return false;
      if (pr !== sr) return true;
      const r = p.seat.match(/^Seat\s*(\d+)\s*[-–]\s*(\d+)$/i);
      return Boolean(r) && (+n[1] < Math.min(+r[1],+r[2]) || +n[1] > Math.max(+r[1],+r[2]));
    });
  };
  return {...single, listings: single.listings.map(c => ({...c, singleOnly: classify(c)}))};
}

function combinedTicketOffers(single, pair) {
  const one = single?.listings ?? [], two = pair?.listings ?? [];
  const usedOne = new Set(), usedTwo = new Set(), out = [];
  const norm = s => String(s ?? '').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
  const fingerprint = card => JSON.stringify([
    card.price, card.section, card.seat, card.ticketType, card.delivery, card.seller
  ].map(norm));
  const record = (a,b,mergeKind) => {
    const x = a[0] ?? b[0];
    return {
      ...x,
      price: Math.min(a[0]?.price ?? Infinity,b[0]?.price ?? Infinity),
      singlePrice: a[0]?.price ?? null, pairPrice: b[0]?.price ?? null,
      singleCount: a.length, pairCount: b.length, mergeKind,
      singleOnly: b.length === 0 && a.length > 0 && a.every(c=>c.singleOnly === true)
    };
  };
  const ids = (cards) => {
    const map = new Map();
    cards.forEach((c,i)=>{if(!c.id)return;const v=map.get(c.id)??[];v.push(i);map.set(c.id,v);});
    return map;
  };
  const aIds=ids(one),bIds=ids(two);
  for(const [id,a] of aIds){
    const b=bIds.get(id);
    if(a.length!==1||b?.length!==1)continue;
    usedOne.add(a[0]);usedTwo.add(b[0]);out.push(record([one[a[0]]],[two[b[0]]],'id'));
  }
  const byDetails=new Map();
  [one,two].forEach((cards,side)=>cards.forEach((card,idx)=>{
    if((side===0?usedOne:usedTwo).has(idx))return;
    const key=fingerprint(card);
    const group=byDetails.get(key)??[[],[]];
    group[side].push(card);
    byDetails.set(key,group);
  }));
  for(const [a,b] of byDetails.values()) {
    const sameVisibleListing=a.length===1&&b.length===1&&!(a[0].id&&b[0].id&&a[0].id!==b[0].id);
    const k=sameVisibleListing?'details':a.length+b.length>1?'group':'quantity';
    out.push(record(a,b,k));
  }
  return out;
}

function pairPage(title, body) {
  const css = 'main{max-width:1100px;margin:auto;padding:clamp(16px,4vw,42px)}nav{display:flex;flex-wrap:wrap;gap:18px;margin-bottom:24px}nav a,main a{color:var(--accent)}.pgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,225px),1fr));gap:12px;margin-top:20px}.pcard{padding:14px;border:1px solid var(--border);border-radius:12px;background:var(--surface)}.pcard h2{font-size:1rem;margin:0 0 5px}.dim{color:var(--text-secondary)}.table-wrap{overflow-x:auto}.pprice{font-size:1.15rem;font-weight:650}.phistory li{margin:9px 0}.pfilters{margin:12px 0}.pprice strong{color:var(--accent)}';
  return html('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><style>'+SHARED_CSS+css+'</style></head><body><main><nav aria-label="Dashboard views"><a href="/">Show Explorer</a><a href="/detailed">All 26 Shows</a><a href="/pairs">Adjacent Pair Archive</a></nav>'+body+'</main></body></html>');
}
const pairAmounts = n => Number.isFinite(n) ? '<strong>'+hkPrice(2*n)+'</strong> per pair · '+hkPrice(n)+' per ticket' : '—';
async function pairRoute(env, pathname) {
  const [, , date, kind, encoded, extra] = pathname.replace(/\/$/,'').split('/');
  const db=env.PAIRS_DB;
  if (!db) return pairPage("Adjacent pairs",'<h1>Adjacent pairs</h1><p>Pair recording is not available yet.</p>');
  if (!date) {
    const got=await db.batch(showDates.map(d=>pairStatement(db,d)));
    const rows=got.map(r=>parsePairRow(r.results?.[0]));
    const cards=showDates.map((d,i)=>{
      const r=rows[i], price=r?(r.listingCount===0?'No adjacent pairs shown':pairAmounts(r.cheapestVisible)):'Not checked yet';
      return '<section class="pcard" data-show-date="'+esc(d)+'"><h2><a href="/pairs/'+d+'">'+esc(showDateFmt.format(new Date(d)))+'</a></h2><p>'+esc(initial.albums[d])+'</p><p class="pprice">'+price+'</p>'+(r?'<p class="dim">'+esc(stamp(r))+' · '+r.listingCount+' listings</p>':'')+'<a href="/pairs/'+d+'">Snapshot history</a></section>';
    }).join('');
    return pairPage("Adjacent Pairs · Eason",'<h1>Adjacent pairs</h1><p>2 tickets · Seated together · '+rows.filter(Boolean).length+' of 26 shows checked</p><p class="dim">Pair snapshots are scheduled every 30 minutes per show. Totals are twice the displayed per-ticket price, before checkout fees.</p><div class="pgrid">'+cards+'</div>');
  }
  if(!Object.hasOwn(initial.albums,date) || extra || (kind&&!['snapshot','before'].includes(kind)) || Boolean(kind)!==Boolean(encoded))return json({error:'Invalid pair archive link'},404);
  let time=null;
  if(encoded){try{time=new Date(decodeURIComponent(encoded)).toISOString();}catch{return json({error:'Invalid snapshot time'},404);}}
  const head='<p><a href="/pairs">All adjacent pairs</a></p><h1>'+esc(showDateFmt.format(new Date(date)))+'</h1><p>'+esc(initial.albums[date])+' · 2 tickets · Seated together</p>';
  const read=async(sql,...args)=>(await db.prepare(sql).bind(...args).all()).results??[];
  if(kind==='snapshot'){
    const rows=await read('SELECT data FROM pair_observations WHERE show_date=? AND scheduled_for<=? ORDER BY scheduled_for DESC LIMIT 2',date,time);
    const current=parsePairRow(rows[0]), previous=parsePairRow(rows[1]);
    if(!current||current.scheduledFor!==time)return json({error:'Snapshot not found'},404);
    const diff=compareListings(previous,current);
    const table=current.listings.length?'<div class="table-wrap"><table><thead><tr><th>Section / row</th><th>Seats</th><th>Per ticket</th><th>Pair total</th><th>Seller</th><th>Delivery</th><th>Notes</th></tr></thead><tbody>'+current.listings.map(c=>'<tr><td>'+esc(c.section||'—')+'</td><td>'+esc(c.seat||'—')+'</td><td>'+hkPrice(c.price)+'</td><td>'+hkPrice(c.price*2)+'</td><td>'+esc(c.seller||'—')+'</td><td>'+esc([c.ticketType,c.delivery].filter(Boolean).join(' · ')||'—')+'</td><td>'+esc(c.flags||'—')+'</td></tr>').join('')+'</tbody></table></div>':'<p>No adjacent pair listings were shown at this check.</p>';
    return pairPage('Adjacent pair snapshot',head+'<p><a href="/pairs/'+date+'">Back to pair snapshot history</a></p><h2>'+esc(stamp(current))+'</h2><p class="dim">'+current.listingCount+' listings · Before checkout fees</p>'+(diff?'<p>'+diff.added.length+' appeared · '+diff.removed.length+' disappeared · '+diff.changed.length+' matched listings changed</p>':'')+table);
  }
  const rows=kind==='before'?await read('SELECT data FROM pair_observations WHERE show_date=? AND scheduled_for<? ORDER BY scheduled_for DESC LIMIT 81',date,time):await read('SELECT data FROM pair_observations WHERE show_date=? ORDER BY scheduled_for DESC LIMIT 81',date);
  const records=rows.map(parsePairRow).filter(Boolean);
  const list=records.slice(0,80).map(r=>'<li><a href="/pairs/'+date+'/snapshot/'+slotPath(r.scheduledFor)+'">'+esc(stamp(r))+'</a> · '+(r.listingCount===0?'No adjacent pairs shown':pairAmounts(r.cheapestVisible))+'</li>').join('');
  return pairPage('Adjacent pair history',head+'<h2>Snapshot history</h2>'+(list?'<ol class="phistory">'+list+'</ol>':'<p>No pair snapshots recorded yet.</p>')+(records.length>80?'<a href="/pairs/'+date+'/before/'+slotPath(records[79].scheduledFor)+'">Older snapshots</a>':''));
}

const app = {
  async fetch(req, env) {
    const u = new URL(req.url);
    try {
      if (req.method === "GET" && u.pathname === "/") return html(renderMainDashboardPage());
      if (req.method === "GET" && (u.pathname === "/pairs" || u.pathname.startsWith("/pairs/"))) return await pairRoute(env, u.pathname);
      if (req.method === "GET" && u.pathname === "/detailed") return await detailPage(env);
      if (req.method === "GET" && u.pathname.startsWith("/detailed/")) return await detailHistory(env, u.pathname);

      if (req.method === "GET" && u.pathname === "/api/shows") {
        return json(await fetchOverviewData(env));
      }

      if (req.method === "GET" && u.pathname === "/api/series") {
        const date = u.searchParams.get("date");
        const days = u.searchParams.get("days");
        if (!Object.hasOwn(initial.albums, date) || !["1", "7", "30", "all"].includes(days)) {
          return json({ error: "Invalid show or range" }, 400);
        }
        const since =
          days === "all"
            ? RETENTION_SINCE
            : new Date(Math.max(Date.parse(RETENTION_SINCE), Date.now() - Number(days) * 864e5)).toISOString();
        const result = await env.DB.prepare(
          "SELECT observed_at, prices FROM observations WHERE observed_at >= ? ORDER BY observed_at LIMIT 24000"
        )
          .bind(since)
          .all();
        const points = merge(result?.results || [])
          .filter((o) => o.observedAt >= since && Number.isFinite(o.prices[date]))
          .map((o) => ({ observedAt: o.observedAt, price: o.prices[date] }));
        return json({ points });
      }

      if (req.method === "GET" && u.pathname === "/api/show-detail") {
        const date = u.searchParams.get("date");
        const slot = u.searchParams.get("slot");
        if (!Object.hasOwn(initial.albums, date)) return json({ error: "Invalid show" }, 400);
        const detail = await fetchShowDetailData(env, date, slot);
        if (!detail) return json({ error: "Detail snapshot not found" }, 404);
        return json(detail);
      }

      if (req.method === "POST" && u.pathname === "/api/observations") {
        if (req.headers.get("origin") && req.headers.get("origin") !== u.origin) return json({ error: "Unexpected origin" }, 403);
        if (!req.headers.get("content-type")?.startsWith("application/json")) return json({ error: "Expected JSON" }, 415);
        const body = await req.text();
        if (body.length > 100000) return json({ error: "Batch too large" }, 413);
        let parsed;
        try {
          parsed = JSON.parse(body);
        } catch {
          return json({ error: "Malformed JSON" }, 400);
        }
        const list = (Array.isArray(parsed) ? parsed : [parsed]).map(clean);
        if (!list.length || list.length > 200 || list.some((x) => !x)) return json({ error: "Invalid observation batch" }, 400);
        const results = await env.DB.batch(
          list.map((o) =>
            env.DB.prepare("INSERT OR IGNORE INTO observations (observed_at, prices) VALUES (?, ?)").bind(
              o.observedAt,
              JSON.stringify(o.prices)
            )
          )
        );
        return json({
          received: list.length,
          inserted: results.reduce((a, o) => a + (o.meta?.changes || 0), 0)
        });
      }

      if (req.method === "POST" && u.pathname === "/api/detailed-observations") {
        return await saveDetails(req, env, u);
      }

      return json({ error: "Not found" }, 404);
    } catch {
      return json({ error: "Price history temporarily unavailable" }, 503);
    }
  }
};

const hostname = "eason-moretickets-dashboard.pages.dev";
const reject = (status, text) =>
  new Response(text, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (u.hostname !== hostname) return reject(404, "Use the dashboard’s main URL.");
    if (req.method !== "GET") return reject(405, "This dashboard is read-only.");
    if (!env.DB) return reject(503, "Dashboard database unavailable.");
    return app.fetch(req, env);
  }
};
