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

const hkTime = new Intl.DateTimeFormat("zh-HK", {
  timeZone: "Asia/Hong_Kong",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23"
});

const showDateFmt = new Intl.DateTimeFormat("zh-HK", {
  timeZone: "Asia/Hong_Kong",
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric"
});

const showShortFmt = new Intl.DateTimeFormat("zh-HK", {
  timeZone: "Asia/Hong_Kong",
  weekday: "short",
  day: "numeric",
  month: "short"
});

const histTime = new Intl.DateTimeFormat("zh-HK", {
  timeZone: "Asia/Hong_Kong",
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23"
});

const stamp = (o) => histTime.format(new Date(o.observedAt)) + "（香港時間）";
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
.single-only-row > td { background: #f3e2bd; }
.single-only-row > td:first-child { box-shadow: inset 3px 0 #875325; }
:root {
  color-scheme: light;
  --bg: #f5efe5;
  --bg-elev: #f3eadc;
  --surface: #fffdf8;
  --surface-2: #f1e7d7;
  --surface-3: #e9ddc9;
  --border: #ded2bf;
  --border-strong: #cbb89e;
  --text: #262116;
  --text-secondary: #62523d;
  --text-muted: #6c5d48;
  --accent: #875325;
  --accent-soft: #efe2cb;
  --accent-border: rgba(234, 179, 84, 0.35);
  --good: #226747;
  --good-soft: #e5eddf;
  --bad: #9b3c3d;
  --bad-soft: #f7e6e0;
  --info: #285a79;
  --info-soft: #e3ebf0;
  --radius-lg: 10px;
  --radius-md: 8px;
  --radius-sm: 6px;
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
  line-height: 1.55;
}
body {
  margin: 0;
  min-height: 100svh;
  background: var(--bg);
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
  background: #fffbf4;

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
  background: #ede0ca;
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

  display: inline-block;
}
.live-dot.loading {
  background: var(--accent);

}
.live-dot.error {
  background: var(--bad);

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
  box-shadow: 0 1px 2px rgba(56, 40, 24, 0.08);
}
@media (hover: hover) and (pointer: fine) {
  .nav-link:not(.active):hover {
    color: var(--text);
    background: rgba(81, 58, 28, 0.04);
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
  color: #fffdf8;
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
    border-color: rgba(81, 58, 28, 0.24);
  }
  .btn-primary:hover {
    background: #71431e;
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
  background: rgba(81, 58, 28, 0.06);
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
  top: var(--rail-sticky-top, 4.1rem);
  height: var(--rail-viewport-height, calc(100dvh - 5rem));
  overflow: hidden;
}
.rail-head {
  flex: none;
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
  background: rgba(81, 58, 28, 0.04);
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
    background: rgba(81, 58, 28, 0.08);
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
  flex: 1 1 auto;
  min-height: 0;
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
    background: rgba(81, 58, 28, 0.035);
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

/* KPI + 分區最低價 Grid */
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

/* 分區最低價 Strip inside KPI */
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
  background: rgba(81, 58, 28, 0.07);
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
  background: rgba(81, 58, 28, 0.02);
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
    background: rgba(81, 58, 28, 0.025);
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
.sec-Stalls { background: #efe2cb; color: #704813; }
.sec-Circle { background: #e3ebf0; color: #285a79; }
.sec-Gallery { background: #eee6f2; color: #604777; }

/* 快照時間軸 List */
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

/* Modal / Drawer for Inline 快照 & Mobile Show Picker */
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 60;
  background: rgba(56, 40, 24, 0.36);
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
  box-shadow: 0 24px 64px rgba(56, 40, 24, 0.15);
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
    height: auto;
    max-height: 82dvh;
    border-radius: 18px 18px 0 0;
    border-bottom: 0;
    transform: translateY(105%);
    transition: transform 260ms var(--ease-drawer);
    padding-bottom: env(safe-area-inset-bottom, 0px);
    box-shadow: 0 -16px 48px rgba(56, 40, 24, 0.15);
  }
  .rail.sheet-open {
    transform: translateY(0);
  }
  .sheet-backdrop {
    position: fixed;
    inset: 0;
    z-index: 65;
    background: rgba(56, 40, 24, 0.32);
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
    background: #fffbf4;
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

function localTicketText(value) {
  return String(value ?? "")
    .replace(/\bStalls\b/g, "堂座")
    .replace(/\bCircle\b/g, "樓座")
    .replace(/\bGallery\b/g, "高座")
    .replace(/\bRow\s+([A-Za-z0-9 -]+)/g, "第 $1 排")
    .replace(/^Seat\s*([0-9 –-]+)$/i, "$1 號")
    .replace(/\bRandom\b/g, "隨機座位")
    .replace(/\bPhysical Ticket\b/g, "實體票")
    .replace(/\bElectronic Ticket\b/g, "電子票")
    .replace(/\bMobile Ticket\b/g, "手機票")
    .replace(/\bOn the Event Day\b/g, "演出當日")
    .replace(/est\.\s*(\d+)\s*D\s*pre-event/gi, "預計演出前 $1 天")
    .replace(/est\.\s*(\d+)\s*hrs?/gi, "預計 $1 小時內")
    .replace(/Best Price in (Category|Section)/gi, "分區最低價")
    .replace(/\bBest Price\b/g, "最低價")
    .replace(/\bFan Favourite\b/g, "熱門")
    .replace(/\bReceiving email required\b/gi, "需要接收電郵")
    .replace(/^HKD\s+(\d+)/, "票面 HK$$$1");
}

function renderTopBar(activeMode, extraRightHtml = "") {
  const isExplorer = activeMode === "explorer";
  const isMatrix = activeMode === "matrix";
  return (
    '<header class="topbar"><div class="topbar-inner">' +
    '<a class="brand" href="/">' +
    '<div class="brand-mark" aria-hidden="true">陳</div>' +
    '<div class="brand-copy">' +
    '<div class="brand-eyebrow"><span id="liveDot" class="live-dot"></span>陳奕迅錄音會 · 香港</div>' +
    '<div class="brand-title">陳奕迅票價追蹤</div>' +
    "</div></a>" +
    '<nav class="mode-nav" aria-label="頁面導覽">' +
    '<a href="/" id="navExplorer" class="nav-link' + (isExplorer ? " active" : "") + '">場次一覽</a>' +
    '<a href="/detailed" id="navMatrix" class="nav-link' + (isMatrix ? " active" : "") + '">全部 26 場</a>' +
    '<a href="/pairs" class="nav-link">連位紀錄</a>' +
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

  var tf = new Intl.DateTimeFormat('zh-HK', {
    timeZone: 'Asia/Hong_Kong', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  });
  var fullTf = new Intl.DateTimeFormat('zh-HK', {
    timeZone: 'Asia/Hong_Kong', day: 'numeric', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  });
  var dfFull = new Intl.DateTimeFormat('zh-HK', {
    timeZone: 'Asia/Hong_Kong', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'
  });
  var dfShort = new Intl.DateTimeFormat('zh-HK', {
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
    return Number.isFinite(d.getTime()) ? fullTf.format(d) + '（香港時間）' : '—';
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
    var stroke = change < 0 ? '#226747' : change > 0 ? '#9b3c3d' : '#62523d';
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
        '<span class="pulse-label">最低起步價場次</span>' +
        '<span class="pulse-val">' + priceFrom(cheapestP) + '</span>' +
        '<span class="pulse-sub">' + esc(fmtShowShort(cheapestD) + ' · ' + state.albums[cheapestD]) + '</span>';
      elLowest.onclick = function () { selectShow(cheapestD, true); };
    } else {
      elLowest.innerHTML = '<span class="pulse-label">最低起步價場次</span><span class="pulse-val">—</span><span class="pulse-sub">尚無記錄</span>';
      elLowest.onclick = null;
    }

    var elDrop = E('pulseDrop');
    if (bestDropD && bestDropVal < 0) {
      elDrop.innerHTML =
        '<span class="pulse-label">近 24 小時最大跌幅</span>' +
        '<span class="pulse-val" style="color:var(--good)">−HK$' + Math.abs(bestDropVal).toLocaleString('en-HK') + ' <span class="badge badge-good">' + priceFrom(getShowPrice(bestDropD)) + '</span></span>' +
        '<span class="pulse-sub">' + esc(fmtShowShort(bestDropD) + ' · ' + state.albums[bestDropD]) + '</span>';
      elDrop.onclick = function () { selectShow(bestDropD, true); };
    } else {
      elDrop.innerHTML =
        '<span class="pulse-label">近 24 小時票價變化</span>' +
        '<span class="pulse-val">' + (prices.length ? '持平' : '—') + '</span>' +
        '<span class="pulse-sub">' + (prices.length ? '近 24 小時未錄得跌幅' : '正在追蹤') + '</span>';
      elDrop.onclick = null;
    }

    var elSpread = E('pulseSpread');
    if (prices.length) {
      prices.sort(function (a, b) { return a - b; });
      var minP = prices[0], maxP = prices[prices.length - 1];
      elSpread.innerHTML =
        '<span class="pulse-label">各場起步價範圍 (' + prices.length + '/26)</span>' +
        '<span class="pulse-val">' + priceExact(minP) + ' – ' + priceExact(maxP) + '</span>' +
        '<span class="pulse-sub">中位數 ' + priceFrom(prices[Math.floor(prices.length / 2)]) + '（已追蹤場次）</span>';
    } else {
      elSpread.innerHTML = '<span class="pulse-label">各場起步價範圍</span><span class="pulse-val">—</span><span class="pulse-sub">全部 26 場錄音會</span>';
    }

    var elInv = E('pulseInventory');
    elInv.innerHTML =
      '<span class="pulse-label">單張門票供應</span>' +
      '<span class="pulse-val">' + (totalListings ? totalListings.toLocaleString('en-HK') + ' 筆放售' : (detailedChecked ? detailedChecked + ' / 26 場已查' : '—')) + '</span>' +
      '<span class="pulse-sub">' + detailedChecked + ' / 26 場已查 · 每 15 分鐘</span>';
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
      container.innerHTML = '<div class="empty-state">沒有符合條件的場次。</div>';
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
        (wknd ? '<span class="badge badge-neutral" style="padding:0 0.32rem;font-size:0.66rem">週末</span>' : '') +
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
      ? '<span class="badge badge-neutral">已完結</span>'
      : (d === today ? '<span class="badge badge-accent">今晚</span>' : '<span class="badge badge-info">即將舉行</span>');

    E('heroEyebrow').innerHTML =
      '<span>場次 #' + (idx < 10 ? '0' + idx : idx) + '／26</span><span>·</span><span>' + d + '</span>' +
      (isWeekend(d) ? '<span class="badge badge-neutral">週末</span>' : '') + statusTag;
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
      ? '已核實： ' + fmtTime(lastObs.observedAt) + '（香港時間）'
      : (curDetail ? '快照 ' + fmtTime(curDetail.observedAt) + '（香港時間）' : '尚未有已核實的票價');

    // KPI 2: Range Low & High Gauge
    if (pList.length) {
      var lo = Math.min.apply(null, pList), hi = Math.max.apply(null, pList);
      var latestInSeries = pList[pList.length - 1];
      var pos = hi === lo ? 50 : Math.max(0, Math.min(100, ((latestInSeries - lo) / (hi - lo)) * 100));
      var nearLow = hi > lo && (latestInSeries - lo) / (hi - lo) <= 0.15;
      E('kpiRangeBadge').innerHTML = nearLow ? '<span class="badge badge-good">接近時段最低價</span>' : '';
      E('kpiRangeMain').innerHTML =
        '<div class="range-bar-wrap">' +
        '<div class="range-ends"><span>最低 <b>' + priceExact(lo) + '</b></span><span>最高 <b>' + priceExact(hi) + '</b></span></div>' +
        '<div class="range-track"><div class="range-fill" style="left:' + pos.toFixed(1) + '%"></div></div>' +
        '</div>';
      E('kpiRangeFoot').textContent = pList.length + ' 次已核實記錄';
    } else {
      E('kpiRangeBadge').innerHTML = '';
      E('kpiRangeMain').innerHTML = '<span style="color:var(--text-muted);font-size:0.95rem">所選時段沒有票價記錄</span>';
      E('kpiRangeFoot').textContent = '可切換至 7 天或全部';
    }

    // KPI 3: 分區最低價
    var secHtml = '';
    for (var s = 0; s < SECTIONS.length; s++) {
      var k = SECTIONS[s];
      var v = curDetail && curDetail.sectionMin ? curDetail.sectionMin[k] : null;
      secHtml +=
        '<div class="sec-tile">' +
        '<div class="sec-name">'  + localTicketText(k) + '</div>' +
        '<div class="sec-price">' + (v ? priceExact(v.price) : '—') + '</div>' +
        '<div class="sec-row">' + (v && v.row ? '排號 ' + esc(v.row) : (v ? '1 張' : '暫無票價')) + '</div>' +
        '</div>';
    }
    E('kpiSections').innerHTML = secHtml;
    E('kpiSectionMeta').textContent = curDetail
      ? (curDetail.listingCount ? curDetail.listingCount + ' 筆放售' : '已查') + ' · ' + fmtTime(curDetail.observedAt) + '（香港時間）'
      : '尚未有座位快照';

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
        '<rect x="' + l + '" y="' + t + '" width="' + (r - l) + '" height="' + (b - t) + '" rx="10" fill="rgba(81, 58, 28, 0.015)" stroke="rgba(81, 58, 28, 0.06)" stroke-dasharray="4 4"/>' +
        '<text x="' + ((l + r) / 2) + '" y="' + ((t + b) / 2 + 4) + '" text-anchor="middle">所選時段沒有已核實的起步價</text>';
      E('chartReadout').innerHTML = '<span>所選時段沒有記錄</span><span></span>';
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
      '<stop offset="0%" stop-color="#875325" stop-opacity="0.24"/>' +
      '<stop offset="100%" stop-color="#875325" stop-opacity="0.0"/>' +
      '</linearGradient></defs>';

    // Gridlines
    for (var g = 0; g <= 3; g++) {
      var val = Math.round(lo + ((hi - lo) * g) / 3);
      var yy = yOf(val).toFixed(1);
      out += '<line x1="' + l + '" x2="' + r + '" y1="' + yy + '" y2="' + yy + '" stroke="rgba(81, 58, 28, 0.06)"/>';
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
        out += '<path d="' + lineD + '" fill="none" stroke="#875325" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/>';
      }
    }

    // Observation dots when sparse
    if (pts.length <= 120) {
      var rad = pts.length < 30 ? 3 : 1.9;
      for (var dIdx = 0; dIdx < pts.length; dIdx++) {
        out += '<circle cx="' + xOf(dIdx).toFixed(1) + '" cy="' + yOf(p[dIdx]).toFixed(1) + '" r="' + rad + '" fill="#9f6a35"/>';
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
      out += '<line x1="' + hx + '" x2="' + hx + '" y1="' + t + '" y2="' + b + '" stroke="rgba(81, 58, 28, 0.32)" stroke-dasharray="2 2"/>';
      out += '<circle cx="' + hx + '" cy="' + hy + '" r="5.5" fill="#875325" stroke="#f5efe5" stroke-width="2"/>';
      var vsLow = p[hoverIndex] - realLo;
      E('chartReadout').innerHTML =
        '<span><b style="color:var(--text)">' + priceFrom(p[hoverIndex]) + '</b> · ' + esc(fmtFullTime(pts[hoverIndex].observedAt)) + '</span>' +
        '<span>' + (vsLow === 0 ? '<span class="badge badge-good">時段最低價</span>' : '+HK$' + vsLow.toLocaleString('en-HK') + ' 高於時段最低價') + '</span>';
    } else {
      E('chartReadout').innerHTML =
        '<span>' + pts.length + ' 次已核實記錄 · 最低 <b style="color:var(--good)">' + priceExact(realLo) + '</b></span>' +
        '<span>拖曳或移動游標查看 · 相隔超過 20 分鐘不連線</span>';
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
    var parts = [localTicketText(c.section), localTicketText(c.seat), priceExact(c.price)];
    if (c.seller) parts.push('賣家 ' + c.seller);
    if (c.delivery) parts.push(localTicketText(c.delivery));
    return parts.filter(Boolean).map(esc).join(' · ');
  }

  function renderDiffGroupsHtml(diff) {
    if (!diff) {
      return '<p style="margin:0.5rem 0 0;font-size:0.82rem;color:var(--text-muted)">需要上一份完整快照，先可以比較個別放售項目。</p>';
    }
    if (!diff.added.length && !diff.removed.length && !diff.changed.length) {
      return '<p style="margin:0.5rem 0 0;font-size:0.82rem;color:var(--text-secondary)">與上一份快照相比，沒有新增、移除或改價。</p>';
    }
    var out = '<div class="diff-groups">';
    if (diff.changed.length) {
      out += '<div class="diff-group"><h4 style="color:var(--info)">已配對的變動（' + diff.changed.length + ')</h4><ul class="diff-items">';
      for (var i = 0; i < diff.changed.length; i++) {
        var pair = diff.changed[i], a = pair[0], b = pair[1];
        var pd = b.price - a.price;
        out += '<li>' + formatListingLine(a) + ' → <b style="color:var(--text)">' + priceExact(b.price) + '</b> ' + (pd ? deltaBadge(pd) : '') + '</li>';
      }
      out += '</ul></div>';
    }
    if (diff.added.length) {
      out += '<div class="diff-group"><h4 style="color:var(--good)">新增（' + diff.added.length + ')</h4><ul class="diff-items">';
      for (var j = 0; j < diff.added.length; j++) {
        out += '<li>' + formatListingLine(diff.added[j]) + '</li>';
      }
      out += '</ul></div>';
    }
    if (diff.removed.length) {
      out += '<div class="diff-group"><h4 style="color:var(--bad)">移除（' + diff.removed.length + ')</h4><ul class="diff-items">';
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
        body.innerHTML = '<div class="empty-state">正在載入最新放售門票…</div>';
        return;
      }
      var quantityBar = '<div class="toolbar"><div class="chip-group" aria-label="門票數量">' +
        '<button type="button" class="chip' + (isAll ? ' active' : '') + '" data-qty="0" aria-pressed="' + isAll + '">全部門票</button>' +
        '<button type="button" class="chip' + (!isPair && !isAll ? ' active' : '') + '" data-qty="1" aria-pressed="' + (!isPair && !isAll) + '">1 張</button>' +
        '<button type="button" class="chip' + (isPair ? ' active' : '') + '" data-qty="2" aria-pressed="' + isPair + '">2 張連位</button></div>' +
        '<a class="btn btn-subtle" href="/pairs/' + d + '">連位紀錄</a></div>';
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
        body.innerHTML = quantityBar + '<div class="empty-state">此場暫未有已核實的' + (isPair ? '連位' : isAll ? '門票' : '單張') + '快照。</div>';
        bindQuantity();
        return;
      }

      var diffHtml = '';
      if (!isAll && !isPair && detailData.previous) {
        var df = detailData.diff;
        var priceStep = cur.cheapestVisible - detailData.previous.cheapestVisible;
        var summaryPills =
          (priceStep ? deltaBadge(priceStep, ' 最低價') + ' ' : '') +
          (df
            ? '<span class="badge badge-good">+' + df.added.length + ' 筆新增</span> ' +
              '<span class="badge badge-bad">−' + df.removed.length + ' 筆移除</span> ' +
              (df.changed.length ? '<span class="badge badge-info">' + df.changed.length + ' 筆改價</span>' : '')
            : '<span class="badge badge-neutral">部分記錄</span>');

        diffHtml =
          '<div class="diff-banner">' +
          '<div class="diff-banner-head">' +
          '<div><b>最近單張快照</b>：' + esc(fmtTime(cur.observedAt)) + '（香港時間） 與上次相比：' + summaryPills + '</div>' +
          '<button type="button" class="btn btn-subtle" id="toggleDiffBtn" style="padding:0.25rem 0.6rem;font-size:0.77rem">' +
          (state.showDiffOpen ? '隱藏變動' : '查看變動') + '</button>' +
          '</div>' +
          (state.showDiffOpen ? renderDiffGroupsHtml(df) : '') +
          '</div>';
      }

      if (!listings.length) {
        body.innerHTML = quantityBar + diffHtml + '<div class="empty-state">' + (isPair ? '這次查閱未見 2 張連位。' : isAll ? '最新查閱未儲存個別放售資料。' : '這次只記錄了分區票價。') + '</div>';
        bindQuantity();
        bindDiffToggle();
        return;
      }

      var q = state.listingSearch.trim().toLowerCase();
      var filtered = listings.filter(function (item) {
        var secKey = detectSectionTag(item.section);
        if (state.listingSection !== 'all' && secKey !== state.listingSection) return false;
        if (!q) return true;
        var visible = [item.section, item.seat, item.ticketType, item.delivery, item.flags];
        var hay = visible.concat(visible.map(localTicketText), [item.seller]).join(' ').toLowerCase();
        return hay.indexOf(q) !== -1;
      });

      filtered.sort(function (a, b) {
        if (state.listingSort === 'price-desc') return b.price - a.price;
        if (state.listingSort === 'section') return (a.section || '').localeCompare(b.section || '') || a.price - b.price;
        return a.price - b.price;
      });

      var rowsHtml = '';
      for (var r = 0; r < filtered.length; r++) {
        var item = filtered[r];
        var sTag = detectSectionTag(item.section);
        var only = !isPair && item.singleOnly === true;
        var any1 = item.singleCount > 0, any2 = item.pairCount > 0;
        var status = '';
        if (isAll && any2) {
          var label = any1 ? '可買 1 或 2 張' : '2 張連位';
          if (item.mergeKind === 'group') label = (item.singleCount || 0) + ' 筆見於單張 · ' + (item.pairCount || 0) + ' 筆見於連位';
          var context = item.mergeKind === 'group' ? '按相同的公開資料合併顯示；未能確認重疊數量。' :
            item.mergeKind === 'details' ? '按相同的公開放售資料配對。' : '';
          status = ' <span class="badge badge-neutral"' + (context ? ' title="' + esc(context) + '"' : '') + '>' + label + '</span>';
        }
        var rowNotes = [only ? '單張' : '', item.flags].filter(Boolean).join(' · ');
        rowsHtml +=
          '<tr' + (only ? ' class="single-only-row"' : '') + '>' +
          '<td>' + (sTag ? '<span class="sec-pill sec-' + sTag + '">'  + localTicketText(sTag) + '</span> ' : '') + '<b>' + esc(localTicketText(item.section || '—')) + '</b>' + status + '</td>' +
          '<td>' + esc(localTicketText(item.seat || '—')) + '</td>' +
          '<td class="num-right"><b style="font-size:0.94rem">' + priceExact(item.price) + '</b></td>' +
          '<td>' + esc(localTicketText(item.ticketType || '—')) + (item.delivery ? ' · <span style="color:var(--text-secondary)">' + esc(localTicketText(item.delivery)) + '</span>' : '') + '</td>' +
          '<td>' + esc(item.seller || '—') + '</td>' +
          '<td style="color:var(--text-secondary)">' + esc(localTicketText(rowNotes || '—')) + '</td>' +
          '</tr>';
      }

      var secChips = ['all', 'Stalls', 'Circle', 'Gallery'].map(function (s) {
        var label = s === 'all' ? '全部（' + listings.length + '）' : localTicketText(s);
        return '<button type="button" class="chip' + (state.listingSection === s ? ' active' : '') + '" data-lsec="' + s + '">' + label + '</button>';
      }).join('');

      body.innerHTML =
        quantityBar + diffHtml +
        (isPair ? '<p class="dim">連位快照：' + esc(fmtTime(cur.observedAt)) + '（香港時間）</p>' :
          isAll ? '<p class="dim">單張查閱：' + (detailData.current ? esc(fmtTime(detailData.current.observedAt)) + '（香港時間）' : '尚未有記錄') +
            ' · 連位查閱：' + (detailData.pairs ? esc(fmtTime(detailData.pairs.observedAt)) + '（香港時間）' : '尚未有記錄') + '</p>' : '') +
        '<div class="toolbar">' +
        '<div class="toolbar-left"><div class="chip-group">' + secChips + '</div></div>' +
        '<div class="toolbar-right">' +
        '<input type="search" id="listingSearchInput" class="input-sm" placeholder="搜尋排號、座位或賣家…" value="' + esc(state.listingSearch) + '">' +
        '<select id="listingSortSelect" class="mini-select" aria-label="門票排序">' +
        '<option value="price-asc"' + (state.listingSort === 'price-asc' ? ' selected' : '') + '>價錢：低至高</option>' +
        '<option value="price-desc"' + (state.listingSort === 'price-desc' ? ' selected' : '') + '>價錢：高至低</option>' +
        '<option value="section"' + (state.listingSort === 'section' ? ' selected' : '') + '>按分區</option>' +
        '</select></div></div>' +
        (filtered.length
          ? '<div class="table-wrap"><table><thead><tr><th>分區／排號</th><th>座位</th><th class="num-right">票價</th><th>票種及交收</th><th>賣家</th><th>備註</th></tr></thead><tbody>' + rowsHtml + '</tbody></table></div>'
          : '<div class="empty-state">沒有符合分區或搜尋條件的門票。</div>') +
        '<p style="margin:0.65rem 0 0;font-size:0.77rem;color:var(--text-muted)">' +
        (isAll
          ? listings.length + ' 筆 · 相同放售已合併'
          : listings.length + ' 筆放售記錄' + (cur.listingCount ? '／' + cur.listingCount + ' 筆顯示' : '') + ' · ' + (cur.complete ? '完整記錄' : '部分放售記錄')) +
        ' · 港幣每張票價，未計結帳費用。</p>';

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
        body.innerHTML = '<div class="empty-state">正在載入快照變動…</div>';
        return;
      }
      if (!snaps.length) {
        body.innerHTML = '<div class="empty-state">此場尚未有 15 分鐘座位快照。</div>';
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
          '<span>最低價 <b>' + priceExact(sn.cheapestVisible) + '</b></span>' +
          (sn.delta ? deltaBadge(sn.delta) : '') +
          (sn.listingCount ? '<span style="color:var(--text-muted)">' + sn.listingCount + ' 筆放售</span>' : '') +
          '</div>' +
          '<div class="snap-row-right">' +
          (dc
            ? (hasActivity
                ? (dc.added ? '<span class="badge badge-good">+' + dc.added + '</span>' : '') +
                  (dc.removed ? '<span class="badge badge-bad">−' + dc.removed + '</span>' : '') +
                  (dc.changed ? '<span class="badge badge-info">~' + dc.changed + '</span>' : '')
                : '<span class="badge badge-neutral">無變動</span>')
            : '') +
          '<button type="button" class="btn btn-subtle" data-slot="' + esc(sn.scheduledFor) + '" style="padding:0.26rem 0.6rem;font-size:0.77rem">查看</button>' +
          '<a class="btn btn-subtle" href="/detailed/' + d + '/snapshot/' + encodeURIComponent(sn.scheduledFor) + '" style="padding:0.26rem 0.55rem;font-size:0.77rem" title="開啟快照連結">↗</a>' +
          '</div></div>';
      }

      body.innerHTML =
        '<div class="toolbar">' +
        '<div class="toolbar-left">' +
        '<button type="button" class="chip' + (!state.snapChangesOnly ? ' active' : '') + '" id="snapAllBtn">全部近期記錄（' + snaps.length + ')</button>' +
        '<button type="button" class="chip' + (state.snapChangesOnly ? ' active' : '') + '" id="snapChgBtn">只顯示有變動</button>' +
        '</div>' +
        '<div class="toolbar-right"><a class="btn btn-subtle" href="/detailed/' + d + '" style="padding:0.32rem 0.68rem;font-size:0.79rem">完整快照紀錄 →</a></div>' +
        '</div>' +
        (visSnaps.length ? '<div class="timeline">' + tlHtml + '</div>' : '<div class="empty-state">近期的放售門票及最低價無變動。</div>');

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
      body.innerHTML = '<div class="empty-state">所選時段沒有起步價記錄。</div>';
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
      '<div class="table-wrap"><table><thead><tr><th>查閱時間（香港）</th><th class="num-right">起步價</th><th class="num-right">與上次比較</th></tr></thead><tbody>' +
      obsRows + '</tbody></table></div>' +
      '<p style="margin:0.6rem 0 0;font-size:0.77rem;color:var(--text-muted)">顯示最近 ' + recentPts.length + '／' + state.points.length + ' 次已核實起步價記錄。</p>';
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

  // Matrix View (全部 26 場)
  function renderMatrix() {
    var list = filteredShows(state.matrixSearch, state.matrixMonth, state.matrixSort);
    var wrap = E('matrixBody');
    if (!list.length) {
      wrap.innerHTML = '<div class="empty-state">沒有符合條件的場次。</div>';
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
            return '<div class="sec-tile"><div class="sec-name">'  + localTicketText(sec) + '</div><div class="sec-price">' + (v ? priceExact(v.price) : '—') + '</div><div class="sec-row">' + (v && v.row ? '排號 ' + esc(v.row) : '—') + '</div></div>';
          }).join('') +
          '</div></div>' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;padding-top:0.55rem;border-top:1px solid var(--border);font-size:0.77rem;color:var(--text-muted)">' +
          '<span>' + (det ? (det.listingCount ? det.listingCount + ' 筆放售' : '已查') + ' · ' + esc(fmtTime(det.observedAt)) : '尚無座位快照') + '</span>' +
          '<div style="display:flex;gap:0.35rem">' +
          '<button type="button" class="btn btn-subtle" data-jump="' + d + '" style="padding:0.26rem 0.55rem;font-size:0.76rem">走勢</button>' +
          '<a class="btn btn-subtle" href="/detailed/' + d + '" style="padding:0.26rem 0.55rem;font-size:0.76rem">紀錄</a>' +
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
            return '<td class="num-right">' + (v ? '<b>' + priceExact(v.price) + '</b>' + (v.row ? '<div style="font-size:0.72rem;color:var(--text-muted)">排號 ' + esc(v.row) + '</div>' : '') : '<span style="color:var(--text-muted)">—</span>') + '</td>';
          }).join('') +
          '<td class="num-right">' + (dtDet && dtDet.listingCount ? dtDet.listingCount : '—') + '</td>' +
          '<td class="num-right"><div style="display:inline-flex;gap:0.35rem">' +
          '<button type="button" class="btn btn-subtle" data-jump="' + dt + '" style="padding:0.26rem 0.58rem;font-size:0.77rem">查看</button>' +
          '<a class="btn btn-subtle" href="/detailed/' + dt + '" style="padding:0.26rem 0.55rem;font-size:0.77rem">快照</a>' +
          (dtDet && dtDet.source ? '<a class="btn btn-subtle" href="' + esc(dtDet.source) + '" target="_blank" rel="noopener" style="padding:0.26rem 0.5rem;font-size:0.77rem" title="到 MoreTickets 查看放售">↗</a>' : '') +
          '</div></td></tr>';
      }
      wrap.innerHTML =
        '<div class="table-wrap"><table><thead><tr>' +
        '<th>場次及專輯</th>' +
        '<th class="num-right">起步價</th>' +
        '<th class="num-right">24 小時走勢</th>' +
        '<th class="num-right">24 小時最低價</th>' +
        '<th class="num-right">堂座</th>' +
        '<th class="num-right">樓座</th>' +
        '<th class="num-right">高座</th>' +
        '<th class="num-right">放售數量</th>' +
        '<th class="num-right">操作</th>' +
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
    mTitle.textContent = fmtShowShort(date) + ' · 正在載入快照…';
    mBody.innerHTML = '<div class="empty-state">正在載入放售及變動…</div>';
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
        listRows += '<tr><td>' + (stg ? '<span class="sec-pill sec-' + stg + '">' + localTicketText(stg) + '</span> ' : '') + esc(localTicketText(it.section || '—')) + '</td>' +
          '<td>' + esc(localTicketText(it.seat || '—')) + '</td><td class="num-right"><b>' + priceExact(it.price) + '</b></td>' +
          '<td>' + esc(localTicketText(it.ticketType || '—')) + '</td><td>' + esc(localTicketText(it.delivery || '—')) + '</td><td>' + esc(it.seller || '—') + '</td></tr>';
      }
      mBody.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.8rem">' +
        '<div>可見最低價：<b>' + priceExact(cur.cheapestVisible) + '</b> ' + (step ? deltaBadge(step) : '') +
        ' · ' + ls.length + ' 筆放售記錄</div>' +
        '<div style="display:flex;gap:0.4rem">' +
        (data.prevSlot ? '<button type="button" class="btn btn-subtle" id="modalPrevSnap" style="padding:0.28rem 0.6rem;font-size:0.78rem">← 較早記錄</button>' : '') +
        (data.nextSlot ? '<button type="button" class="btn btn-subtle" id="modalNextSnap" style="padding:0.28rem 0.6rem;font-size:0.78rem">較新記錄 →</button>' : '') +
        '<a class="btn btn-subtle" href="/detailed/' + date + '/snapshot/' + encodeURIComponent(cur.scheduledFor) + '" style="padding:0.28rem 0.6rem;font-size:0.78rem">快照連結 ↗</a>' +
        '</div></div>' +
        '<div class="diff-banner"><div style="font-weight:640;font-size:0.84rem">與上次 15 分鐘快照比較</div>' +
        renderDiffGroupsHtml(data.diff) + '</div>' +
        (ls.length
          ? '<div class="table-wrap"><table><thead><tr><th>分區</th><th>座位</th><th class="num-right">票價</th><th>票種</th><th>交收</th><th>賣家</th></tr></thead><tbody>' + listRows + '</tbody></table></div>'
          : '<div class="empty-state">這次只儲存了票價摘要。</div>');

      if (data.prevSlot) E('modalPrevSnap').onclick = function () { openSnapshotModal(date, data.prevSlot); };
      if (data.nextSlot) E('modalNextSnap').onclick = function () { openSnapshotModal(date, data.nextSlot); };
    } catch (e) {
      mBody.innerHTML = '<div class="empty-state">未能載入這份快照，可開啟<a href="/detailed/' + date + '" style="color:var(--accent)">快照紀錄</a>.</div>';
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

  function bindRailViewport() {
    var rail = E('showRail');
    var workspace = rail.parentElement;
    var header = document.querySelector('.topbar');
    var summary = document.querySelector('.pulse-grid');
    var desktop = window.matchMedia('(min-width: 921px)');
    var frame = 0;
    function update() {
      frame = 0;
      if (!desktop.matches) return;
      var stickyTop = Math.ceil(header.getBoundingClientRect().height) + 10;
      // Before the rail sticks, the summary above it also uses viewport space.
      var visibleTop = Math.max(stickyTop, Math.ceil(workspace.getBoundingClientRect().top));
      rail.style.setProperty('--rail-sticky-top', stickyTop + 'px');
      rail.style.setProperty('--rail-viewport-height', Math.max(0, window.innerHeight - visibleTop - 12) + 'px');
    }
    function schedule() {
      if (!frame) frame = window.requestAnimationFrame(update);
    }
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    if (typeof ResizeObserver === 'function') {
      var observer = new ResizeObserver(schedule);
      observer.observe(header);
      observer.observe(summary);
    }
    update();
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
    setLiveStatus('loading', isRefresh ? '正在更新…' : '正在載入…');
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
      setLiveStatus('', '已更新： ' + fmtTime(new Date().toISOString()) + '（香港時間）');
    } catch (e) {
      setLiveStatus('error', '未能更新，請重試');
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

  // 快照 Modal Dismiss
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
  bindRailViewport();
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
    '<!doctype html><html lang="zh-HK"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,interactive-widget=resizes-content">' +
    '<meta name="theme-color" content="#f5efe5">' +
    "<title>陳奕迅錄音會｜MoreTickets 票價追蹤</title>" +
    "<style>" + SHARED_CSS + "</style></head><body>" +
    renderTopBar(
      "explorer",
      '<span id="syncLabel" class="sync-label">正在載入…</span>'
    ) +
    '<main class="shell">' +
    // Residency Market Pulse Ribbon
    '<section class="pulse-grid" aria-label="票價概覽">' +
    '<button type="button" class="pulse-card" id="pulseLowest"><span class="pulse-label">最低起步價場次</span><span class="pulse-val">—</span><span class="pulse-sub">正在載入…</span></button>' +
    '<button type="button" class="pulse-card" id="pulseDrop"><span class="pulse-label">近 24 小時票價變化</span><span class="pulse-val">—</span><span class="pulse-sub">正在載入…</span></button>' +
    '<div class="pulse-card" id="pulseSpread"><span class="pulse-label">各場起步價範圍</span><span class="pulse-val">—</span><span class="pulse-sub">全部 26 場錄音會</span></div>' +
    '<button type="button" class="pulse-card" id="pulseInventory"><span class="pulse-label">單張門票供應</span><span class="pulse-val">—</span><span class="pulse-sub">每 15 分鐘查一次</span></button>' +
    "</section>" +

    // View 1: Master-Detail 場次一覽
    '<div id="explorerView">' +
    '<div class="mobile-picker-bar">' +
    '<button type="button" class="mobile-step-btn" id="mobPrev" aria-label="上一場">‹</button>' +
    '<button type="button" class="mobile-picker-trigger" id="mobTrigger">' +
    '<span class="mobile-picker-title" id="mobShowTitle">選擇場次…</span>' +
    '<span style="display:flex;align-items:center;gap:0.35rem;flex-shrink:0"><b id="mobShowPrice" class="num" style="font-size:0.86rem;color:var(--accent)">—</b><span style="color:var(--text-muted);font-size:0.75rem">▾</span></span>' +
    "</button>" +
    '<button type="button" class="mobile-step-btn" id="mobNext" aria-label="下一場">›</button>' +
    "</div>" +
    '<div id="sheetBackdrop" class="sheet-backdrop"></div>' +

    '<div class="workspace">' +
    // Left Rail
    '<aside class="rail" id="showRail" aria-label="全部 26 場錄音會">' +
    '<div class="rail-head">' +
    '<div class="rail-sheet-top"><span class="rail-sheet-title">選擇場次（26 場）</span><button type="button" class="btn btn-subtle" id="railSheetClose" style="padding:0.22rem 0.58rem;font-size:0.76rem">完成</button></div>' +
    '<div class="search-box">' +
    '<input type="search" id="railSearch" placeholder="搜尋專輯或日期…" aria-label="搜尋專輯或日期">' +
    '<span class="search-hint" id="railHint">/</span>' +
    '<button type="button" class="search-clear" id="railClear" style="display:none" aria-label="清除搜尋">×</button>' +
    "</div>" +
    '<div class="filter-row">' +
    '<div class="chip-group">' +
    '<button type="button" class="chip active" data-rmonth="all">全部</button>' +
    '<button type="button" class="chip" data-rmonth="12">12 月</button>' +
    '<button type="button" class="chip" data-rmonth="01">1 月</button>' +
    '<button type="button" class="chip" data-rmonth="02">2 月</button>' +
    '<button type="button" class="chip" data-rmonth="wknd">週末</button>' +
    "</div>" +
    '<select id="railSort" class="mini-select" aria-label="場次排序">' +
    '<option value="date">按日期</option>' +
    '<option value="price">票價最低</option>' +
    '<option value="drop">24 小時跌幅</option>' +
    "</select></div></div>" +
    '<div class="rail-list" id="railList" role="listbox" aria-label="追蹤場次"></div>' +
    "</aside>" +

    // Right Stage
    '<div class="stage">' +
    '<section class="panel" aria-labelledby="heroTitle">' +
    '<div class="hero-top">' +
    '<div><div class="hero-eyebrow" id="heroEyebrow">錄音會</div>' +
    '<h1 class="hero-title" id="heroTitle">正在載入場次…</h1>' +
    '<p class="hero-album" id="heroAlbum">—</p></div>' +
    '<div class="hero-actions">' +
    '<a id="heroHistoryBtn" class="btn btn-subtle" href="/detailed">快照紀錄</a>' +
    '<a id="heroBuyBtn" class="btn btn-primary" href="' + MORETICKETS_URL + '" target="_blank" rel="noopener">在 MoreTickets 選位 ↗</a>' +
    "</div></div>" +

    '<div class="kpi-grid">' +
    '<div class="kpi-box">' +
    '<div class="kpi-label"><span>起步價</span></div>' +
    '<div class="kpi-main" id="kpiCurrent">—</div>' +
    '<div class="kpi-foot" id="kpiUpdated">正在載入票價記錄…</div>' +
    "</div>" +
    '<div class="kpi-box">' +
    '<div class="kpi-label"><span>所選時段最低至最高</span><span id="kpiRangeBadge"></span></div>' +
    '<div id="kpiRangeMain">—</div>' +
    '<div class="kpi-foot" id="kpiRangeFoot">—</div>' +
    "</div>" +
    '<div class="kpi-box">' +
    '<div class="kpi-label"><span>各區單張最低價</span><span id="kpiSectionMeta" style="text-transform:none;letter-spacing:0;font-weight:500"></span></div>' +
    '<div class="sections-mini" id="kpiSections"></div>' +
    "</div></div></section>" +

    // Price Trajectory Chart
    '<section class="panel" aria-labelledby="chartHeading">' +
    '<div class="panel-head">' +
    '<div><h2 class="panel-title" id="chartHeading">起步價走勢</h2></div>' +
    '<div class="seg-group" role="group" aria-label="時間範圍">' +
    '<button type="button" class="seg-btn active" data-range="1">24 小時</button>' +
    '<button type="button" class="seg-btn" data-range="7">7 天</button>' +
    '<button type="button" class="seg-btn" data-range="30">30 天</button>' +
    '<button type="button" class="seg-btn" data-range="all">全部</button>' +
    "</div></div>" +
    '<div class="chart-readout" id="chartReadout" role="status"><span>正在載入票價…</span><span></span></div>' +
    '<div class="chart-wrap"><svg id="chart" role="img" aria-label="起步價走勢"></svg></div>' +
    "</section>" +

    // Integrated Show Listings, Snapshots & Readings Tabs
    '<section class="panel" aria-label="門票放售與記錄">' +
    '<div class="tabs-bar">' +
    '<div class="tab-list" role="tablist">' +
    '<button type="button" class="tab-btn active" data-tab="listings">門票放售 <span class="tab-count" id="countListings">0</span></button>' +
    '<button type="button" class="tab-btn" data-tab="snapshots">快照變動 <span class="tab-count" id="countSnapshots">0</span></button>' +
    '<button type="button" class="tab-btn" data-tab="readings">票價記錄 <span class="tab-count" id="countReadings">0</span></button>' +
    "</div></div>" +
    '<div id="tabContent"></div>' +
    "</section></div></div></div>" +

    // View 2: 全部 26 場 Comparison Matrix
    '<section id="matrixView" style="display:none" aria-label="全部 26 場票價比較">' +
    '<div class="panel">' +
    '<div class="panel-head">' +
    '<div><h1 class="panel-title" style="font-size:1.25rem">全部 26 場錄音會</h1>' +
    '<p class="panel-sub">比較各場起步價、24 小時走勢和每區單張最低價。</p></div>' +
    '<div class="seg-group">' +
    '<button type="button" class="seg-btn active" data-mlayout="table">表格</button>' +
    '<button type="button" class="seg-btn" data-mlayout="cards">卡片</button>' +
    "</div></div>" +
    '<div class="toolbar">' +
    '<div class="toolbar-left">' +
    '<input type="search" id="matrixSearch" class="input-sm" placeholder="按專輯或日期搜尋…">' +
    '<div class="chip-group">' +
    '<button type="button" class="chip active" data-mmonth="all">全部（26)</button>' +
    '<button type="button" class="chip" data-mmonth="12">12 月</button>' +
    '<button type="button" class="chip" data-mmonth="01">1 月</button>' +
    '<button type="button" class="chip" data-mmonth="02">2 月</button>' +
    '<button type="button" class="chip" data-mmonth="wknd">週末</button>' +
    "</div></div>" +
    '<div class="toolbar-right">' +
    '<select id="matrixSort" class="mini-select" aria-label="場次排序">' +
    '<option value="date">排序：場次日期</option>' +
    '<option value="price">排序：起步價</option>' +
    '<option value="drop">排序：24 小時跌幅</option>' +
    '<option value="stalls">排序：堂座最低價</option>' +
    '<option value="circle">排序：樓座最低價</option>' +
    '<option value="gallery">排序：高座最低價</option>' +
    '<option value="listings">排序：放售數量</option>' +
    "</select></div></div>" +
    '<div id="matrixBody"></div>' +
    "</div></section>" +

    '<footer class="site-footer">' +
    "<div>起步價及可見單張票價以港幣計，未包括結帳費用。相隔超過 20 分鐘的記錄不連線。</div>" +
    '<div class="kbd-legend">快捷鍵：<kbd>/</kbd> 搜尋 ·<kbd>J</kbd>/<kbd>K</kbd> 下一場／上一場</div>' +
    "</footer></main>" +

    // 快照 Inspector Modal
    '<div class="backdrop" id="snapModal" role="dialog" aria-modal="true" aria-labelledby="snapModalTitle">' +
    '<div class="modal-card">' +
    '<div class="modal-head"><h3 id="snapModalTitle" style="margin:0;font-size:1rem">快照</h3>' +
    '<button type="button" class="btn btn-subtle" id="snapModalClose" style="padding:0.28rem 0.65rem">關閉</button></div>' +
    '<div class="modal-body" id="snapModalBody"></div>' +
    "</div></div>" +

    "<script>" + localTicketText.toString() + "\n" + CLIENT_SCRIPT + "</script></body></html>"
  );
}

// SSR /detailed Page — 全部 26 場 Section Matrix with Instant Filtering & Sorting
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
              ? "<b>" + hkPrice(v.price) + "</b>" + (v.row ? '<div style="font-size:0.73rem;color:var(--text-muted)">排號 ' + esc(v.row) + "</div>" : "")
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
          ? (o.listingCount ? "<b>" + o.listingCount + "</b>" : "已查") +
            '<div style="font-size:0.73rem;color:var(--text-muted)">' + esc(hkTime.format(new Date(o.observedAt))) + "（香港時間）</div>"
          : '<span style="color:var(--text-muted)">待查</span>') +
        "</td>" +
        '<td class="num-right"><div style="display:inline-flex;gap:0.35rem">' +
        '<a class="btn btn-subtle" href="/?show=' + d + '" style="padding:0.26rem 0.58rem;font-size:0.77rem">走勢</a>' +
        '<a class="btn btn-subtle" href="/detailed/' + d + '" style="padding:0.26rem 0.58rem;font-size:0.77rem">快照</a>' +
        (o ? '<a class="btn btn-subtle" href="' + esc(o.source) + '" target="_blank" rel="noopener" style="padding:0.26rem 0.5rem;font-size:0.77rem" title="到 MoreTickets 查看放售">↗</a>' : "") +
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
    '<!doctype html><html lang="zh-HK"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' +
      '<meta name="theme-color" content="#f5efe5">' +
      "<title>全部 26 場｜MoreTickets 分區票價</title>" +
      "<style>" + SHARED_CSS + "</style></head><body>" +
      renderTopBar("matrix") +
      '<main class="shell">' +
      '<section class="pulse-grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">' +
      '<div class="pulse-card"><span class="pulse-label">已查場次</span><span class="pulse-val">' +
      Object.keys(details).length + " / 26 場</span><span class=\"pulse-sub\">單張門票 · 每 15 分鐘查一次</span></div>" +
      '<div class="pulse-card"><span class="pulse-label">可見最低票價</span><span class="pulse-val">' +
      (cheapestShow ? hkPrice(cheapestShow.price) : "—") +
      '</span><span class="pulse-sub">' +
      (cheapestShow ? esc(showShortFmt.format(new Date(cheapestShow.date + "T00:00:00Z")) + " · " + cheapestShow.album) : "尚未有快照") +
      "</span></div>" +
      '<div class="pulse-card"><span class="pulse-label">單張門票放售</span><span class="pulse-val">' +
      (totalListings ? totalListings.toLocaleString("en-HK") : "—") +
      '</span><span class="pulse-sub">港幣最低票價，未計費用</span></div>' +
      "</section>" +
      '<section class="panel">' +
      '<div class="panel-head"><div><h1 class="panel-title" style="font-size:1.3rem">各場單張門票分區票價</h1>' +
      '<p class="panel-sub">比較全部 26 場的分區最低票價。「—」代表該區未見符合條件的門票。</p></div></div>' +
      '<div class="toolbar">' +
      '<div class="toolbar-left">' +
      '<input type="search" id="detSearch" class="input-sm" placeholder="按專輯或日期搜尋…">' +
      '<div class="chip-group">' +
      '<button type="button" class="chip active" data-dmonth="all">全部（26)</button>' +
      '<button type="button" class="chip" data-dmonth="12">12 月</button>' +
      '<button type="button" class="chip" data-dmonth="01">1 月</button>' +
      '<button type="button" class="chip" data-dmonth="02">2 月</button>' +
      '<button type="button" class="chip" data-dmonth="wknd">週末</button>' +
      "</div></div>" +
      '<div class="toolbar-right">' +
      '<select id="detSort" class="mini-select" aria-label="場次排序">' +
      '<option value="date">排序：場次日期</option>' +
      '<option value="price">排序：可見最低價</option>' +
      '<option value="stalls">排序：堂座最低價</option>' +
      '<option value="circle">排序：樓座最低價</option>' +
      '<option value="gallery">排序：高座最低價</option>' +
      '<option value="listings">排序：放售數量</option>' +
      "</select></div></div>" +
      '<div class="table-wrap"><table><thead><tr>' +
      "<th>場次及專輯</th>" +
      '<th class="num-right">可見最低價</th>' +
      '<th class="num-right">堂座</th>' +
      '<th class="num-right">樓座</th>' +
      '<th class="num-right">高座</th>' +
      '<th class="num-right">放售數量及查閱時間</th>' +
      '<th class="num-right">操作</th>' +
      '</tr></thead><tbody id="detRows">' +
      rowsHtml +
      "</tbody></table></div>" +
      '<div id="detEmpty" class="empty-state" style="display:none;margin-top:0.75rem">沒有符合條件的場次。</div>' +
      "</section></main><script>" +
      detailScript +
      "</script></body></html>"
  );
}

function showCardText(c) {
  return [localTicketText(c.section), localTicketText(c.seat), hkPrice(c.price), c.seller && "賣家 " + c.seller, localTicketText(c.delivery)]
    .filter(Boolean)
    .map(esc)
    .join(" · ");
}

function renderServerDeltaBadge(change, suffix = "") {
  if (!change) return '<span class="badge badge-neutral">無變動</span>';
  const cls = change < 0 ? "badge-good" : "badge-bad";
  const sign = change < 0 ? "−" : "+";
  return '<span class="badge ' + cls + '">' + sign + hkPrice(Math.abs(change)) + esc(suffix) + "</span>";
}

function drawDiff(diff) {
  if (!diff) {
    return '<p style="color:var(--text-muted);font-size:0.85rem;margin:0.5rem 0 0">需要上一份完整快照才能比較個別放售項目。</p>';
  }
  if (!diff.added.length && !diff.removed.length && !diff.changed.length) {
    return '<p style="color:var(--text-secondary);font-size:0.85rem;margin:0.5rem 0 0">與上次比較，沒有新增、移除或改價。</p>';
  }
  let out = '<div class="diff-groups">';
  if (diff.changed.length) {
    out +=
      '<div class="diff-group"><h4 style="color:var(--info)">已配對的變動（' +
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
      '<div class="diff-group"><h4 style="color:var(--good)">新增（' +
      diff.added.length +
      ')</h4><ul class="diff-items">' +
      diff.added.map((c) => "<li>" + showCardText(c) + "</li>").join("") +
      "</ul></div>";
  }
  if (diff.removed.length) {
    out +=
      '<div class="diff-group"><h4 style="color:var(--bad)">移除（' +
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
    '<!doctype html><html lang="zh-HK"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' +
      '<meta name="theme-color" content="#f5efe5">' +
      "<title>" + esc(title) + "</title>" +
      "<style>" + SHARED_CSS + "</style></head><body>" +
      renderTopBar("") +
      '<main class="shell">' +
      '<nav class="breadcrumbs" aria-label="所在頁面">' + breadcrumbsHtml + "</nav>" +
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
    return json({ error: "場次或時間無效" }, 404);
  }
  let time = null;
  if (value) {
    try {
      time = new Date(decodeURIComponent(value)).toISOString();
    } catch {
      return json({ error: "時間無效" }, 404);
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
    if (!current || current.scheduledFor !== time) return json({ error: "找不到快照" }, 404);
    const nextSlot = newer[0]?.scheduled_for ?? null;
    const diff = compareListings(previous, current);

    const change = previous ? current.cheapestVisible - previous.cheapestVisible : null;
    const breadcrumbs =
      '<a href="/">場次一覽</a><span>/</span>' +
      '<a href="/detailed">全部 26 場</a><span>/</span>' +
      '<a href="/detailed/' + day + '">' + esc(formattedDay) + "</a><span>/</span>" +
      "<span>" + esc(stamp(current)) + "</span>";

    const listings = current.listings ?? [];
    const tableRows = listings
      .map((c) => {
        const m = (c.section || "").match(/^(Stalls|Circle|Gallery)\b/i);
        const sKey = m ? detailSections.find((s) => s.toLowerCase() === m[1].toLowerCase()) : "";
        return (
          '<tr data-sec="' + sKey + '" data-search="' + esc([c.section, c.seat, c.seller, c.ticketType, c.delivery, c.flags, localTicketText([c.section,c.seat,c.ticketType,c.delivery,c.flags].join(" "))].join(" ").toLowerCase()) + '">' +
          "<td>" + (sKey ? '<span class="sec-pill sec-' + sKey + '">'  + localTicketText(sKey) + "</span> " : "") + "<b>" + esc(localTicketText(c.section || "—")) + "</b></td>" +
          "<td>" + esc(localTicketText(c.seat || "—")) + "</td>" +
          '<td class="num-right"><b>' + hkPrice(c.price) + "</b>" +
          (c.price === current.cheapestVisible ? ' <span class="badge badge-good">最低價</span>' : "") + "</td>" +
          "<td>" + esc(c.seller || "—") + "</td>" +
          "<td>" + esc(localTicketText(c.ticketType || "—")) + "</td>" +
          "<td>" + esc(localTicketText(c.delivery || "—")) + "</td>" +
          '<td style="color:var(--text-secondary)">' + esc(localTicketText(c.flags || "—")) + "</td></tr>"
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
      '<div class="hero-eyebrow">單張門票快照</div>' +
      '<h1 class="hero-title">' + esc(formattedDay) + "</h1>" +
      '<p class="hero-album">' + esc(album) + "</p></div>" +
      '<div class="hero-actions">' +
      (previous ? '<a class="btn btn-subtle" href="/detailed/' + day + "/snapshot/" + slotPath(previous.scheduledFor) + '">← 較早記錄</a>' : "") +
      (nextSlot ? '<a class="btn btn-subtle" href="/detailed/' + day + "/snapshot/" + slotPath(nextSlot) + '">較新記錄 →</a>' : "") +
      '<a class="btn btn-subtle" href="/?show=' + day + '">票價走勢</a>' +
      '<a class="btn btn-primary" href="' + esc(current.source) + '" target="_blank" rel="noopener">MoreTickets ↗</a>' +
      "</div></div>" +
      '<div class="kpi-grid">' +
      '<div class="kpi-box"><div class="kpi-label">記錄時間</div><div class="kpi-main" style="font-size:1.2rem">' + esc(stamp(current)) + '</div><div class="kpi-foot">' +
      listings.length + " 筆已儲存" + (current.listingCount ? "／" + current.listingCount + " 筆顯示" : "") + " · " +
      (current.complete ? "完整記錄" : "部分記錄") + "</div></div>" +
      '<div class="kpi-box"><div class="kpi-label">可見最低價</div><div class="kpi-main">' +
      hkPrice(current.cheapestVisible) + " " + (previous ? renderServerDeltaBadge(change) : "") +
      '</div><div class="kpi-foot">' + (previous ? "上次查閱：" + hkPrice(previous.cheapestVisible) : "首次記錄") + "</div></div>" +
      '<div class="kpi-box"><div class="kpi-label">分區最低價</div><div class="sections-mini">' +
      detailSections
        .map((k) => {
          const v = current.sectionMin[k];
          return '<div class="sec-tile"><div class="sec-name">'  + localTicketText(k) + '</div><div class="sec-price">' + (v ? hkPrice(v.price) : "—") + '</div><div class="sec-row">' + (v?.row ? "排號 " + esc(v.row) : "—") + "</div></div>";
        })
        .join("") +
      "</div></div></div></section>" +
      '<section class="panel" style="margin-bottom:0.95rem">' +
      '<h2 class="panel-title">與上一份快照比較</h2>' +
      (diff
        ? '<p class="panel-sub">' + diff.added.length + " 筆新增 · " + diff.removed.length + " 筆移除 · " + diff.changed.length + " 筆已配對項目有變動</p>"
        : "") +
      drawDiff(diff) +
      '<p style="margin:0.75rem 0 0;font-size:0.76rem;color:var(--text-muted)">若未有穩定的放售編號，改動可能顯示為一筆移除和一筆新增，唔代表已售出。</p>' +
      "</section>" +
      '<section class="panel">' +
      '<div class="panel-head"><h2 class="panel-title">已記錄的單張門票（' + listings.length + ")</h2></div>" +
      (listings.length
        ? '<div class="toolbar"><div class="toolbar-left"><div class="chip-group">' +
          '<button type="button" class="chip active" data-ssec="all">全部（' + listings.length + ")</button>" +
          '<button type="button" class="chip" data-ssec="Stalls">堂座</button>' +
          '<button type="button" class="chip" data-ssec="Circle">樓座</button>' +
          '<button type="button" class="chip" data-ssec="Gallery">高座</button>' +
          '</div></div><div class="toolbar-right"><input type="search" id="snapSearch" class="input-sm" placeholder="搜尋排號、座位或賣家…"></div></div>' +
          '<div class="table-wrap"><table><thead><tr><th>分區／排號</th><th>座位</th><th class="num-right">每張票價（港幣）</th><th>賣家</th><th>票種</th><th>交收</th><th>備註</th></tr></thead><tbody id="snapRows">' +
          tableRows +
          "</tbody></table></div>"
        : '<div class="empty-state">這份較早快照只儲存了分區票價摘要。</div>') +
      "</section>";

    return detailShell("快照 · " + formattedDay, breadcrumbs, body, snapScript);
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
        "<span>最低價 <b>" + hkPrice(o.cheapestVisible) + "</b></span>" +
        (delta ? renderServerDeltaBadge(delta) : "") +
        (o.listingCount ? '<span style="color:var(--text-muted)">' + o.listingCount + " 筆放售</span>" : "") +
        "</div>" +
        '<div class="snap-row-right">' +
        (diff
          ? diff.added.length || diff.removed.length || diff.changed.length
            ? (diff.added.length ? '<span class="badge badge-good">+' + diff.added.length + " 筆新增</span>" : "") +
              (diff.removed.length ? '<span class="badge badge-bad">−' + diff.removed.length + " 筆移除</span>" : "") +
              (diff.changed.length ? '<span class="badge badge-info">' + diff.changed.length + " 筆變動</span>" : "")
            : '<span class="badge badge-neutral">放售無變動</span>'
          : '<span class="badge badge-neutral">摘要</span>') +
        '<a class="btn btn-subtle" href="/detailed/' + day + "/snapshot/" + slotPath(o.scheduledFor) + '" style="padding:0.26rem 0.6rem;font-size:0.77rem">開啟 →</a>' +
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
    '<a href="/">場次一覽</a><span>/</span>' +
    '<a href="/detailed">全部 26 場</a><span>/</span>' +
    "<span>" + esc(formattedDay) + "</span>";

  const body =
    '<section class="panel" style="margin-bottom:0.95rem">' +
    '<div class="hero-top"><div>' +
    '<div class="hero-eyebrow">單張門票快照紀錄 · 每 15 分鐘</div>' +
    '<h1 class="hero-title">' + esc(formattedDay) + "</h1>" +
    '<p class="hero-album">' + esc(album) + "</p></div>" +
    '<div class="hero-actions">' +
    '<a class="btn btn-subtle" href="/?show=' + day + '">票價走勢</a>' +
    (latestRec ? '<a class="btn btn-primary" href="' + esc(latestRec.source) + '" target="_blank" rel="noopener">MoreTickets ↗</a>' : "") +
    "</div></div></section>" +
    '<section class="panel">' +
    '<div class="toolbar">' +
    '<div class="toolbar-left"><h2 class="panel-title">快照時間軸</h2></div>' +
    (entries
      ? '<div class="toolbar-right"><div class="chip-group">' +
        '<button type="button" class="chip active" id="hAll">全部記錄（' + Math.min(80, records.length) + ")</button>" +
        '<button type="button" class="chip" id="hChg">只顯示有變動</button>' +
        "</div></div>"
      : "") +
    "</div>" +
    (entries ? '<div class="timeline">' + entries + "</div>" : '<div class="empty-state">此場尚未有座位快照。</div>') +
    (records.length > 80
      ? '<div style="margin-top:1rem"><a class="btn btn-subtle" href="/detailed/' + day + "/before/" + slotPath(records[79].scheduledFor) + '">較早快照 →</a></div>'
      : "") +
    "</section>";

  return detailShell("快照紀錄 · " + formattedDay, breadcrumbs, body, histScript);
}

async function saveDetails(req, env, u) {
  if (req.headers.get("origin") && req.headers.get("origin") !== u.origin) return json({ error: "來源不符" }, 403);
  if (!req.headers.get("content-type")?.startsWith("application/json")) return json({ error: "需要 JSON 格式" }, 415);
  const body = await req.text();
  if (body.length > 100000) return json({ error: "資料量過大" }, 413);
  let parsed;
  try {
    parsed = JSON.parse(body);
  } catch {
    return json({ error: "JSON 格式無效" }, 400);
  }
  if (!Array.isArray(parsed) || !parsed.length || parsed.length > 100) return json({ error: "座位記錄格式無效" }, 400);
  const list = parsed.map(cleanDetail);
  if (list.some((x) => !x)) return json({ error: "座位記錄格式無效" }, 400);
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
function ticketFingerprint(card) {
  const norm = s => String(s ?? '').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
  return JSON.stringify([card.price, card.section, card.seat, card.ticketType, card.delivery, card.seller].map(norm));
}
function annotateSingleOnly(single, pair) {
  if (!single?.complete || !pair?.complete || Math.abs(Date.parse(single.observedAt) - Date.parse(pair.observedAt)) > 10 * 60000) return single;
  const pairIds = new Set(pair.listings.map(c => c.id).filter(Boolean));
  const pairDetails = new Set(pair.listings.map(ticketFingerprint));
  return {...single, listings: single.listings.map(c => ({
    ...c, singleOnly: !(c.id && pairIds.has(c.id)) && !pairDetails.has(ticketFingerprint(c))
  }))};
}

function combinedTicketOffers(single, pair) {
  const one = single?.listings ?? [], two = pair?.listings ?? [];
  const usedOne = new Set(), usedTwo = new Set(), out = [];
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
    const key=ticketFingerprint(card);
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
  return html('<!doctype html><html lang="zh-HK"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><style>'+SHARED_CSS+css+'</style></head><body><main><nav aria-label="頁面導覽"><a href="/">場次一覽</a><a href="/detailed">全部 26 場</a><a href="/pairs">連位紀錄</a></nav>'+body+'</main></body></html>');
}
const pairAmounts = n => Number.isFinite(n) ? '<strong>'+hkPrice(n)+'</strong>' : '—';
async function pairRoute(env, pathname) {
  const [, , date, kind, encoded, extra] = pathname.replace(/\/$/,'').split('/');
  const db=env.PAIRS_DB;
  if (!db) return pairPage("連位門票",'<h1>連位門票</h1><p>暫未能查看連位記錄。</p>');
  if (!date) {
    const got=await db.batch(showDates.map(d=>pairStatement(db,d)));
    const rows=got.map(r=>parsePairRow(r.results?.[0]));
    const cards=showDates.map((d,i)=>{
      const r=rows[i], price=r?(r.listingCount===0?'未見連位門票':pairAmounts(r.cheapestVisible)):'尚未查閱';
      return '<section class="pcard" data-show-date="'+esc(d)+'"><h2><a href="/pairs/'+d+'">'+esc(showDateFmt.format(new Date(d)))+'</a></h2><p>'+esc(initial.albums[d])+'</p><p class="pprice">'+price+'</p>'+(r?'<p class="dim">'+esc(stamp(r))+' · '+r.listingCount+' 筆放售</p>':'')+'<a href="/pairs/'+d+'">快照紀錄</a></section>';
    }).join('');
    return pairPage("陳奕迅錄音會｜連位門票",'<h1>連位門票</h1><p>2 張相連座位 · '+rows.filter(Boolean).length+' / 26 場已查</p><p class="dim">每場連位門票每 30 分鐘查閱一次。票價為港幣每張，未計結帳費用。</p><div class="pgrid">'+cards+'</div>');
  }
  if(!Object.hasOwn(initial.albums,date) || extra || (kind&&!['snapshot','before'].includes(kind)) || Boolean(kind)!==Boolean(encoded))return json({error:'無效的連位記錄連結'},404);
  let time=null;
  if(encoded){try{time=new Date(decodeURIComponent(encoded)).toISOString();}catch{return json({error:'無效的快照時間'},404);}}
  const head='<p><a href="/pairs">全部連位門票</a></p><h1>'+esc(showDateFmt.format(new Date(date)))+'</h1><p>'+esc(initial.albums[date])+' · 2 張相連座位</p>';
  const read=async(sql,...args)=>(await db.prepare(sql).bind(...args).all()).results??[];
  if(kind==='snapshot'){
    const rows=await read('SELECT data FROM pair_observations WHERE show_date=? AND scheduled_for<=? ORDER BY scheduled_for DESC LIMIT 2',date,time);
    const current=parsePairRow(rows[0]), previous=parsePairRow(rows[1]);
    if(!current||current.scheduledFor!==time)return json({error:'找不到快照'},404);
    const diff=compareListings(previous,current);
    const table=current.listings.length?'<div class="table-wrap"><table><thead><tr><th>分區／排號</th><th>座位</th><th>票價</th><th>賣家</th><th>交收</th><th>備註</th></tr></thead><tbody>'+current.listings.map(c=>'<tr><td>'+esc(localTicketText(c.section||'—'))+'</td><td>'+esc(localTicketText(c.seat||'—'))+'</td><td>'+hkPrice(c.price)+'</td><td>'+esc(c.seller||'—')+'</td><td>'+esc(localTicketText([c.ticketType,c.delivery].filter(Boolean).join(' · ')||'—'))+'</td><td>'+esc(localTicketText(c.flags||'—'))+'</td></tr>').join('')+'</tbody></table></div>':'<p>這次查閱未見連位門票。</p>';
    return pairPage('連位門票快照',head+'<p><a href="/pairs/'+date+'">返回連位快照紀錄</a></p><h2>'+esc(stamp(current))+'</h2><p class="dim">'+current.listingCount+' 筆放售 · 港幣每張票價，未計結帳費用</p>'+(diff?'<p>'+diff.added.length+' 筆新增 · '+diff.removed.length+' 筆移除 · '+diff.changed.length+' 筆已配對放售有變動</p>':'')+table);
  }
  const rows=kind==='before'?await read('SELECT data FROM pair_observations WHERE show_date=? AND scheduled_for<? ORDER BY scheduled_for DESC LIMIT 81',date,time):await read('SELECT data FROM pair_observations WHERE show_date=? ORDER BY scheduled_for DESC LIMIT 81',date);
  const records=rows.map(parsePairRow).filter(Boolean);
  const list=records.slice(0,80).map(r=>'<li><a href="/pairs/'+date+'/snapshot/'+slotPath(r.scheduledFor)+'">'+esc(stamp(r))+'</a> · '+(r.listingCount===0?'未見連位門票':pairAmounts(r.cheapestVisible))+'</li>').join('');
  return pairPage('連位快照紀錄',head+'<h2>快照紀錄</h2>'+(list?'<ol class="phistory">'+list+'</ol>':'<p>尚未有連位快照。</p>')+(records.length>80?'<a href="/pairs/'+date+'/before/'+slotPath(records[79].scheduledFor)+'">較早快照</a>':''));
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
          return json({ error: "場次或時段無效" }, 400);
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
        if (!Object.hasOwn(initial.albums, date)) return json({ error: "場次無效" }, 400);
        const detail = await fetchShowDetailData(env, date, slot);
        if (!detail) return json({ error: "找不到座位快照" }, 404);
        return json(detail);
      }

      if (req.method === "POST" && u.pathname === "/api/observations") {
        if (req.headers.get("origin") && req.headers.get("origin") !== u.origin) return json({ error: "來源不符" }, 403);
        if (!req.headers.get("content-type")?.startsWith("application/json")) return json({ error: "需要 JSON 格式" }, 415);
        const body = await req.text();
        if (body.length > 100000) return json({ error: "資料量過大" }, 413);
        let parsed;
        try {
          parsed = JSON.parse(body);
        } catch {
          return json({ error: "JSON 格式無效" }, 400);
        }
        const list = (Array.isArray(parsed) ? parsed : [parsed]).map(clean);
        if (!list.length || list.length > 200 || list.some((x) => !x)) return json({ error: "票價記錄格式無效" }, 400);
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

      return json({ error: "找不到頁面" }, 404);
    } catch {
      return json({ error: "暫時未能載入票價記錄" }, 503);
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
    if (u.hostname !== hostname) return reject(404, "請使用網站的主要網址。");
    if (req.method !== "GET") return reject(405, "此網站只供查閱。");
    if (!env.DB) return reject(503, "暫時未能載入門票記錄。");
    return app.fetch(req, env);
  }
};
