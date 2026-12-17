// This PC's last seven days, read from local transcripts, and an estimate of how much of the
// account's weekly limit this PC accounts for.
//
// Why this exists: several people sharing one account all draw on one weekly limit, and the usage
// endpoint only reports the account total. Each PC can see its own transcripts and nothing else,
// so each PC answers for itself: what it used, on what, and roughly what share of the week.
//
// Reading: up to a gigabyte of transcripts over seven days, so the first pass is asynchronous and
// chunked (the extension host must not stall), and after that only appended bytes are read, the
// same rule extension.js follows for "today".
//
// The share estimate: the account's weekly % (P) is spent by every PC. Between two readings of P,
// dP = rate x (this PC's weighted use + everyone else's), so dP / (this PC's use) is never below the
// true rate, and it equals it when nobody else was busy. A low quantile of those ratios over many
// intervals is therefore an upper estimate of the rate, and (this PC's use this week) x rate an
// upper estimate of this PC's share. It starts empty and improves as readings arrive.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const U = require('./usage');

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const KEEP_MS = 8 * DAY;          // a weekly window starts at most 7 days back; one more day of margin
const CHUNK = 8 * 1024 * 1024;    // read size per await; keeps each slice of work short
const MIN_DP = 3;                 // percent points between two readings before a ratio is trusted
const MIN_RATIOS = 3;
// A week of readings at the poll's own cadence, with runs of no change folded into one row each
// (sample() below). 800 was sized for a reading every ten minutes and is 13 hours at sixty
// seconds; the series is four numbers a row, so ten thousand of them is a few hundred KB at the
// very worst and in practice far less, since only activity adds rows
const MAX_SAMPLES = 10000;

// Percent of the weekly limit per API-equivalent dollar, before this PC has measured its own.
// Max 20x: 2026-11-12 on a one-person account used from two PCs, both counted over the same weekly
// window: $212.17 + $117.32 = $329.49 of use = 12% (so about $27.5 per point; the 12 is rounded, so
// 11.5..12.5). The 2026-11-11 figure ($140 = 7%) counted one of the two PCs only and came out high.
// The other tiers scale by their limit relative to Max 20x. Rough on purpose, and labelled as such
// on screen; a measured rate replaces it as soon as one exists
const REFERENCE_RATE = { max_20x: 0.0364, max_5x: 0.1456, pro: 0.728 };

// THE FASTEST ANY ACCOUNT HAS BEEN SEEN TO BURN, per weighted dollar. A ceiling, never an
// estimate: no figure this file produces may claim a PC spent the week quicker than any whole
// account has ever been measured spending it.
//
// Measured the only way it can be measured without a guess, on accounts where every PC shares so
// the account's own percentage can be divided by that whole account's own spend: 0.0319 (user
// account, 2026-11-20), 0.0364 (calibration, 2026-11-12) and 0.0462 %/$ (the 1.30.0 report). The
// highest of the three, with room above it, is the ceiling for Max 20x; the other tiers scale by
// their limit as REFERENCE_RATE does.
//
// WHY IT IS SAFE WHERE A REFERENCE RATE IS NOT. Multiplying each PC's spend BY a constant invents
// people: on the 1.30.0 account, which had nobody outside its table, the reference rate would
// have drawn 8.7% as PCs that do not exist. A ceiling only ever takes a number down, so it cannot
// put anybody on the screen who is not there, and on that same account it binds at exactly the
// account's own measured rate and changes nothing. Reported 2026-11-20: a five-person account
// still read 45% after the witnessed subtraction, which is $10.7 per point against $21.6 to
// $31.4 everywhere it has been read cleanly.
const CEILING_RATE = { max_20x: 0.05, max_5x: 0.2, pro: 1.0 };
function tierKey(tier) {
  const t = String(tier || '').toLowerCase();
  if (/20x/.test(t)) return 'max_20x';
  if (/5x/.test(t)) return 'max_5x';
  if (/pro/.test(t)) return 'pro';
  if (/max/.test(t)) return 'max_20x';
  return '';
}

// $ per million tokens [input, output, cache read]; cache write is 1.25 x input.
// Used as relative weights only: the weekly limit tracks compute, and a cache read costs a small
// fraction of an input token, so raw token counts would rank a cache-heavy session far too high
const PRICES = [
  [/fable-5-2|mythos-5-2/, 8, 40, 0.2],
  [/fable|mythos/, 10, 50, 1],
  [/opus-5-5/, 4, 20, 0.2],
  [/opus/, 5, 25, 0.5],
  [/sonnet-5-5/, 2, 10, 0.1],
  [/sonnet-5/, 2, 10, 0.2],
  [/sonnet/, 3, 15, 0.3],
  [/haiku-5-5/, 0.1, 0.5, 0.01],
  [/haiku/, 1, 5, 0.1]
];
const DEFAULT_PRICE = [5, 25, 0.5];

// WHICH NAMES ARE CLAUDE'S, and so which models have an API price at all. Until 1.54.0 every name
// the table above did not know fell to DEFAULT_PRICE, which is Opus-class, so a local model run
// through a gateway (a qwen, a llama) was priced as Opus: a week of local runs inflated the
// API-equivalent total, the drive ring and the weekly share alike. An unknown CLAUDE model still
// takes the default, because a new Claude model is the case that default was written for; any
// other name has no API price and costs nothing here. The recap page labels such rows `local`.
const CLAUDE_RE = /claude|opus|sonnet|haiku|fable|mythos/;
function isClaude(model) { return CLAUDE_RE.test(String(model || '').toLowerCase()); }

// [input, output, cache read] per million, or null for a model with no API price (see CLAUDE_RE)
function priceOf(model) {
  const m = String(model || '').toLowerCase();
  for (const row of PRICES) if (row[0].test(m)) return [row[1], row[2], row[3]];
  return CLAUDE_RE.test(m) ? DEFAULT_PRICE : null;
}

function costOf(model, v) {
  const p = priceOf(model);
  if (!p) return 0;
  return (v.input * p[0] + v.cache_creation * p[0] * 1.25 + v.output * p[1] + v.cache_read * p[2]) / 1e6;
}

// HOW MUCH WORK A REPLY WAS, for the mascot's drive ring, which is not the same question as what it
// cost. Since 1.54.0 a model with no API price (a local one) costs nothing, and that is right for
// every dollar figure; but the drive reads "is Claude Code busy", and a local model answering is
// Claude Code busy. So a reply with no price is weighed at DEFAULT_PRICE here, exactly as every
// model was before 1.54.0, and a priced one weighs what it costs
function workOf(model, v) {
  const p = priceOf(model) || DEFAULT_PRICE;
  return (v.input * p[0] + v.cache_creation * p[0] * 1.25 + v.output * p[1] + v.cache_read * p[2]) / 1e6;
}

// The same price, split by the four kinds of token in USAGE order (usage.js): input, output,
// cache write, cache read. The recap's token-type list has a dollar column, and costOf has already
// folded the four together by the time anything else sees it
function costParts(model, v) {
  const p = priceOf(model);
  if (!p) return [0, 0, 0, 0];
  return [v.input * p[0] / 1e6, v.output * p[1] / 1e6, v.cache_creation * p[0] * 1.25 / 1e6, v.cache_read * p[2] / 1e6];
}

// Short display name: claude-opus-5-5 -> Opus 5.5
function modelLabel(model) {
  const m = /(fable|mythos|opus|sonnet|haiku)-(\d+)(?:-(\d+))?/i.exec(String(model || ''));
  if (!m) return String(model || 'unknown');
  return m[1][0].toUpperCase() + m[1].slice(1).toLowerCase() + ' ' + m[2] + (m[3] && m[3].length < 3 ? '.' + m[3] : '');
}

// --- per-file state ---------------------------------------------------------------
// path -> { size, carry: Buffer, seen: Map, session, kind, project, title, hours: Map(hourStart -> Map(model -> vec)) }
const files = new Map();
// The default only. extension.js calls setProjectsDir with the resolved one at activation, because
// CLAUDE_CONFIG_DIR or a setting can move it (claudedir.js owns that, so the layout is not spelled
// out twice: this PC's weekly figures being read from one account's folder while the account id
// came from another is exactly what issue #2 was)
let projectsDir = require('./claudedir').defaultPaths().projects;
let scanning = null;
let lastScanAt = 0;

function setProjectsDir(dir) { projectsDir = dir; files.clear(); }

function agentTypeOf(p) {
  try {
    const meta = JSON.parse(fs.readFileSync(p.replace(/\.jsonl$/, '.meta.json'), 'utf8'));
    if (meta && meta.agentType) return String(meta.agentType);
  } catch (e) { /* no meta: older layout */ }
  return 'subagent';
}

function newFile(p) {
  const parts = path.relative(projectsDir, p).split(path.sep);
  const isSub = parts.indexOf('subagents') >= 0;
  return {
    size: 0,
    carry: Buffer.alloc(0),
    seen: new Map(),
    session: isSub ? parts[parts.indexOf('subagents') - 1] : path.basename(p, '.jsonl'),
    kind: isSub ? agentTypeOf(p) : 'main',
    project: parts[0] || '',
    title: '',
    hours: new Map()
  };
}

function firstUserText(o) {
  const c = o.message && o.message.content;
  let s = '';
  if (typeof c === 'string') s = c;
  else if (Array.isArray(c)) { for (const b of c) { if (b && b.type === 'text' && b.text) { s = b.text; break; } } }
  s = String(s).trim();
  // Text the harness injects into a user turn is not what the person asked
  if (!s || s[0] === '<' || /^(Caveat:|Base directory for this skill|This session is being continued|\[Request interrupted)/.test(s)) return '';
  return s.replace(/\s+/g, ' ').slice(0, 80);
}

function parseText(c, text, cutoff) {
  const lines = text.split('\n');
  for (const line of lines) {
    if (!line) continue;
    const hasUsage = line.indexOf('"usage"') !== -1;
    const wantTitle = !c.title && c.kind === 'main' && line.indexOf('"type":"user"') !== -1;
    if (!hasUsage && !wantTitle) continue;
    let o;
    try { o = JSON.parse(line); } catch (e) { continue; }
    if (o.cwd && !c.cwdSeen) { c.cwdSeen = true; c.project = String(o.cwd).split(/[\\/]/).filter(Boolean).pop() || c.project; }
    if (wantTitle && o.type === 'user') { const t = firstUserText(o); if (t) c.title = t; }
    if (!hasUsage) continue;
    const u = U.lineUsage(o);
    if (!u) continue;
    const t = Date.parse(o.timestamp);
    if (!(t >= cutoff)) continue;
    const model = (o.message && o.message.model) || 'unknown';
    if (model === '<synthetic>') continue;
    const add = U.zeroTokens();
    const isNew = U.addUsageOnce(add, c.seen, U.usageKey(o), U.usageVec(u));
    const h = t - (t % HOUR);
    let byModel = c.hours.get(h);
    if (!byModel) { byModel = new Map(); c.hours.set(h, byModel); }
    let v = byModel.get(model);
    if (!v) { v = Object.assign(U.zeroTokens(), { req: 0 }); byModel.set(model, v); }
    v.input += add.input; v.output += add.output; v.cache_creation += add.cache_creation; v.cache_read += add.cache_read;
    if (isNew) v.req += 1;
  }
}

const tick = () => new Promise((r) => setImmediate(r));

async function scanFile(p, size, cutoff) {
  let c = files.get(p);
  if (c && size < c.size) c = null; // rewritten or truncated: start over
  if (!c) { c = newFile(p); files.set(p, c); }
  if (size === c.size) return;
  const fh = await fs.promises.open(p, 'r');
  try {
    let pos = c.size;
    while (pos < size) {
      const len = Math.min(CHUNK, size - pos);
      const chunk = Buffer.allocUnsafe(len);
      const { bytesRead } = await fh.read(chunk, 0, len, pos);
      if (!bytesRead) break;
      pos += bytesRead;
      const buf = c.carry.length ? Buffer.concat([c.carry, chunk.subarray(0, bytesRead)]) : chunk.subarray(0, bytesRead);
      // Split on the newline byte, not on decoded text, so a multi-byte character cut by the chunk
      // edge waits whole in the carry instead of being decoded in two halves
      const nl = buf.lastIndexOf(10);
      if (nl < 0) { c.carry = Buffer.from(buf); continue; }
      c.carry = Buffer.from(buf.subarray(nl + 1));
      parseText(c, buf.toString('utf8', 0, nl), cutoff);
      await tick();
    }
    c.size = pos;
  } finally { await fh.close(); }
}

function listFiles(since) {
  const out = [];
  const stack = [projectsDir];
  while (stack.length) {
    const dir = stack.pop();
    let ents;
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { continue; }
    for (const e of ents) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { stack.push(p); continue; }
      if (!e.name.endsWith('.jsonl')) continue;
      try { const st = fs.statSync(p); if (st.mtimeMs >= since) out.push({ p, size: st.size }); } catch (e2) { /* gone */ }
    }
  }
  return out;
}

// One scan at a time; callers that arrive mid-scan share it
function scan(now) {
  if (scanning) return scanning;
  const t = now || Date.now();
  const cutoff = t - KEEP_MS;
  scanning = (async () => {
    const list = listFiles(cutoff);
    const live = new Set();
    for (const f of list) {
      live.add(f.p);
      try { await scanFile(f.p, f.size, cutoff); } catch (e) { files.delete(f.p); }
    }
    for (const p of files.keys()) if (!live.has(p)) files.delete(p);
    for (const c of files.values()) for (const h of c.hours.keys()) if (h < cutoff - HOUR) c.hours.delete(h);
    lastScanAt = Date.now();
  })().finally(() => { scanning = null; });
  return scanning;
}

// Weighted use (API-equivalent dollars) of this PC since `since`
function costSince(since) {
  let sum = 0;
  for (const c of files.values()) {
    for (const [h, byModel] of c.hours) {
      if (h + HOUR <= since) continue;
      for (const [model, v] of byModel) sum += costOf(model, v);
    }
  }
  return sum;
}

// This PC's use inside one weekly window: what team sharing sends. Per model, so the server copy can
// be re-weighted later without asking every PC again
function windowTotals(resetsAt, now) {
  const since = windowStartOf(resetsAt, now || Date.now());
  const byModel = {};
  let cost = 0, tokens = 0;
  for (const c of files.values()) {
    for (const [h, models] of c.hours) {
      if (h + HOUR <= since) continue;
      for (const [model, v] of models) {
        const k = modelLabel(model);
        const cc = costOf(model, v), tk = U.tokenTotal(v);
        // ...and the four kinds apart, because `cost` has already folded them together with the
        // API price list, and the weekly limit is not spent in proportion to that list. Which is
        // measurable only from the raw counts: on three accounts whose own rate reads cleanly it
        // came out 0.0319, 0.0364 and 0.0462 percent per dollar, a 1.45x spread, and the way to
        // close that is to fit a weight per kind instead of borrowing a price. One row per model
        // either way, so the payload does not grow an entry
        const e = byModel[k] || (byModel[k] = { tokens: 0, cost: 0, kinds: [0, 0, 0, 0] });
        e.tokens += tk; e.cost += cc; cost += cc; tokens += tk;
        e.kinds[0] += v.input || 0; e.kinds[1] += v.output || 0;
        e.kinds[2] += v.cache_creation || 0; e.kinds[3] += v.cache_read || 0;
      }
    }
  }
  return { cost, tokens, byModel };
}

// Raw token counts since a moment, per model, four kinds each: the same numbers windowTotals
// sends, kept locally per reading so the series can be regressed against the account's percentage
// without the API price list in the middle of it
function kindsSince(since) {
  const out = {};
  for (const c of files.values()) {
    for (const [h, models] of c.hours) {
      if (h + HOUR <= since) continue;
      for (const [model, v] of models) {
        const k = modelLabel(model);
        const e = out[k] || (out[k] = [0, 0, 0, 0]);
        e[0] += v.input || 0; e[1] += v.output || 0;
        e[2] += v.cache_creation || 0; e[3] += v.cache_read || 0;
      }
    }
  }
  return out;
}
function sameKinds(a, b) {
  if (!a || !b) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (const k of ka) {
    const x = a[k], y = b[k];
    if (!y || x[0] !== y[0] || x[1] !== y[1] || x[2] !== y[2] || x[3] !== y[3]) return false;
  }
  return true;
}

// --- share estimate -----------------------------------------------------------------
// samples: [{ t, pct, r (weekly reset, epoch s), cost (this PC's weighted use since the window
// opened), tk ({model: [input, output, cache write, cache read]} since the same moment) }]
let samples = [];
let store = null; // { load(): [], save(arr) }

function init(opts) {
  store = opts || null;
  try { samples = (store && store.load && store.load()) || []; } catch (e) { samples = []; }
  if (!Array.isArray(samples)) samples = [];
}

function sameWindow(a, b) { return Math.abs((a.r || 0) - (b.r || 0)) < 3600; }

// An upper bound on this PC's percent-per-$, and only that.
//
// What it is not: on an account two PCs share, dp is the whole account's % moving and dc is this
// PC's spend alone, so the other PC's work lands in dp and never in dc. The ratio is then not this
// PC's rate but this PC's rate plus whatever the other PC was doing, divided by this PC's spend.
// Taking the 25th percentile only finds the quietest interval; it does not remove the other PC.
// Measured on a two-PC account on 2026-11-13 it came out at 0.03195 %/$ while account% / team $ was
// 0.04624, so it ran low, and in an interval where the other PC was busy it runs high. team.js
// therefore does not use it to divide the account's % between PCs; it divides by spend instead.
// This value is for the PC that cannot see a team: its own week against the account total, labelled
// as an estimate on screen. It is also not a constant to be pinned down by more readings. Pooled
// over a week of hourly snapshots the interval rates ran 0.027 to 0.083 %/$, because the weekly
// limit is not spent in proportion to an API-price equivalent
function estimateRate(list) {
  const ratios = [];
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j];
      if (!sameWindow(a, b) || b.t - a.t > 12 * HOUR) break;
      const dp = b.pct - a.pct;
      if (dp < MIN_DP) continue;
      const dc = b.cost - a.cost;
      if (dc > 0) ratios.push(dp / dc);
      break;
    }
  }
  if (!ratios.length) return { rate: null, n: 0, rough: true };
  ratios.sort((x, y) => x - y);
  // With one or two intervals the smallest ratio is the best bound there is; shown as rough
  return { rate: ratios[Math.floor((ratios.length - 1) * 0.25)], n: ratios.length, rough: ratios.length < MIN_RATIOS };
}

function windowStartOf(resetsAt, now) {
  return resetsAt ? resetsAt * 1000 - 7 * DAY : now - 7 * DAY;
}

// How much of the account's week was spent by somebody this PC cannot see, AS A FLOOR.
//
// Not an estimate and not a rate. Between two readings the account's % rose by dp while this PC's
// own weighted spend rose by dc. When dc is zero and dp is not, this PC spent nothing over that
// interval and the account's week moved anyway, so every point of that dp belongs to somebody
// else: another PC, claude.ai, the apps. No conversion from dollars to percent takes place, which
// is the whole point. percent-per-$ is not a constant (estimateRate above says so at length) and
// a remainder computed from it differed on every screen, which is the bug 1.30.0 was reported for.
// This is addition over readings both halves of the account agree on, so it comes out the same
// wherever it is computed from the same series.
//
// It is a FLOOR because the series has holes: nothing is recorded while this PC is asleep, so
// anything others spent then is invisible here. Under-counting is the right direction for a
// number whose whole job is to say "at least this much was not yours". Readings are kept for
// eight days and capped at 800, so a long window can lose its oldest intervals; that too can only
// lower it.
//
// WHY THIS EXISTS. The team split divides the account's % by what the REGISTERED PCs spent, which
// is right only when the registered PCs are everyone. On an account where they are not, the people
// outside the table have their use poured into the rows of the people inside it, and with a single
// registered PC that is the entire account landing on one person (reported 2026-11-20: 1.4B tokens
// and $474 of API-equivalent use drawn as 75% of an Ultra week, where the same work on an account
// whose PCs are all registered measured 15%). The split cannot see outside itself. This can.
function othersFloor(list, resetsAt, pct) {
  if (!resetsAt) return 0;
  // THE WINDOW'S OWN START IS A READING, and the one that matters most on a PC that was not
  // watching when the week opened. A reset puts the account at zero, and this PC's spend since a
  // moment it has not reached is zero too, so {pct: 0, cost: 0} is not an assumption. Without it
  // the first reading has nothing to be compared against and everything that happened before the
  // extension first looked belongs to nobody. A PC installed mid-week, or simply switched off
  // when the week rolled, is exactly the PC most likely to be sharing an account with people it
  // cannot see
  const series = [{ t: windowStartOf(resetsAt, Date.now()), pct: 0, r: resetsAt, cost: 0 }]
    .concat(list.filter((s) => sameWindow(s, { r: resetsAt })));
  let floor = 0;
  for (let i = 1; i < series.length; i++) {
    // every reading here is this window's: a reset puts the percentage back to zero, and pairing
    // across one would read dp as a large negative and then as the whole week again
    const a = series[i - 1], b = series[i];
    const dp = b.pct - a.pct;
    const dc = b.cost - a.cost;
    // dc > 0 means this PC was spending too, and there is no way to say how the dp divides
    // between it and anyone else WITHOUT a rate. Those intervals are not counted at all
    if (dp > 0 && dc <= 0) floor += dp;
  }
  // it is a part of the week that has been spent, so it cannot exceed what the account reports
  return pct != null ? Math.max(0, Math.min(floor, pct)) : Math.max(0, floor);
}

// A new reading of the account's weekly % arrived (usage endpoint, tap, or response header)
// RESOLUTION IS THE WHOLE GAME HERE, so a reading is kept whenever anything moved.
//
// Both bounds this file computes are read off INTERVALS between readings, and an interval is
// usable only where one side of it is still: othersFloor wants intervals this PC sat out whole,
// estimateRate wants intervals nobody else was in. A ten minute interval is long enough for both
// to have happened inside it, and then it says nothing and is dropped. Halving the interval
// roughly halves the chance of an overlap, so the series gets finer rather than longer: the
// percentage is polled every 60s anyway and this now keeps what that poll saw.
//
// RUNS OF NOTHING ARE FOLDED instead of appended. Where neither the percentage nor this PC's
// spend has moved, the last reading's clock is pushed forward and no row is added: the interval
// from the row before it is still exactly described, and an hour of an idle machine costs one
// row rather than sixty. So the series grows with ACTIVITY, and a week of it is far below the cap.
function sample(pct, resetsAt) {
  if (pct == null || !resetsAt) return;
  scan().then(() => {
    const now = Date.now();
    const from = windowStartOf(resetsAt, now);
    const cost = costSince(from);
    const tk = kindsSince(from);
    const last = samples[samples.length - 1];
    const still = last && sameWindow(last, { r: resetsAt }) && last.pct === pct
      && last.cost === cost && sameKinds(last.tk, tk);
    if (still) last.t = now;                    // extend the quiet stretch, do not split it
    else samples.push({ t: now, pct, r: resetsAt, cost, tk });
    samples = samples.filter((s) => now - s.t < KEEP_MS).slice(-MAX_SAMPLES);
    try { if (store && store.save) store.save(samples); } catch (e) { /* ignore */ }
  }).catch(() => {});
}

// --- report ------------------------------------------------------------------------
// `local` is how many of the row's tokens came from a model with no API price (CLAUDE_RE), so a
// reader can tell a row that cost nothing because it ran locally from one that rounds to nothing
function bump(map, key, label, v, cost, priced) {
  let e = map.get(key);
  if (!e) { e = { key, name: label, tokens: 0, cost: 0, req: 0, local: 0 }; map.set(key, e); }
  const tk = U.tokenTotal(v);
  e.tokens += tk; e.cost += cost; e.req += v.req || 0;
  if (!priced) e.local += tk;
}
function ranked(map, total, limit) {
  return Array.from(map.values()).sort((a, b) => b.cost - a.cost).slice(0, limit)
    .map((e) => Object.assign(e, { share: total > 0 ? e.cost / total : 0 }));
}

// --- the recap's reading of the same pass --------------------------------------------
// recap.js writes one record per finished week, and the page it is read on draws what the
// sidebar's sheet never asked for: the week hour by hour, the agents with how many times each ran,
// and what each kind of token cost. All of it is already in `files` when report() runs, so it is
// collected inside the same loop, and only when asked for: the sheet's own message would otherwise
// carry up to 168 hours that nothing draws.
const KINDS = ['input', 'output', 'cache_creation', 'cache_read'];   // costParts' order

// THE FIRST WHOLE HOUR OF A WINDOW, which is what an hour index counts from. Buckets start on the
// hour (parseText) and report() drops the bucket the window opened inside, so every bucket it keeps
// is at or after this moment and its index is a whole number. THE ONE COPY OF THIS RULE: recap.js
// lays the stored hours from it and recappage.js reads them back from it, so an index written here
// and one read there cannot be counted from two different hours
function hourBase(from) { return Math.ceil(from / HOUR) * HOUR; }

function newDetail() {
  return { hours: new Map(), runs: new Map(), types: KINDS.map(() => ({ tokens: 0, cost: 0, priced: 0 })) };
}

function addDetail(d, h, model, v, cost) {
  let e = d.hours.get(h);
  if (!e) { e = { t: 0, c: 0 }; d.hours.set(h, e); }
  e.t += U.tokenTotal(v); e.c += cost;
  const parts = costParts(model, v), priced = priceOf(model) != null;
  KINDS.forEach((k, i) => {
    const ty = d.types[i];
    ty.tokens += v[k]; ty.cost += parts[i];
    if (priced) ty.priced += v[k];
  });
}

// THE TOP `n` BY TOKENS AND THE TOP `n` BY COST, as one list ordered by tokens. The page sorts by
// whichever of the two it is showing, and a list ranked by one of them and cut is a list the other
// cannot be read from: that was the reported fault, rows drawn as tokens in an order set by cost
function both(map, n) {
  const all = Array.from(map.values()).filter((e) => e.tokens > 0);
  const byTok = all.slice().sort((a, b) => b.tokens - a.tokens).slice(0, n);
  const byCost = all.slice().sort((a, b) => b.cost - a.cost).slice(0, n);
  return byTok.concat(byCost.filter((e) => byTok.indexOf(e) < 0)).sort((a, b) => b.tokens - a.tokens);
}

// Sparse hours as [index from hourBase, tokens, cost in whole cents], oldest first. Cents and not
// dollars because a stored letter is read for a year and the page never shows a finer figure
function detailOf(d, from, lists) {
  const base = hourBase(from);
  const hours = Array.from(d.hours.entries()).filter((e) => e[1].t > 0).sort((a, b) => a[0] - b[0])
    .map(([h, e]) => [Math.round((h - base) / HOUR), e.t, Math.round(e.c * 100)]);
  const agents = both(lists.kinds, 6).map((e) => Object.assign({}, e, { runs: d.runs.get(e.key) || 0 }));
  const types = KINDS.map((k, i) => {
    const ty = d.types[i];
    return { kind: k, tokens: ty.tokens, cost: ty.cost, local: ty.tokens > 0 && ty.priced === 0 };
  });
  return { base, hours, projects: both(lists.projects, 6), models: both(lists.models, 6), agents, types };
}

// `until` BOUNDS THE AGGREGATION AT THE TOP, and it exists because the loop below had no ceiling.
// The filter was `h < from` alone, so a page asked for a FINISHED window got every hour since, and
// the only reason that never showed is that the one caller always asked about the window it was
// standing in, where "since" is empty. recap.js asks about the week that just ended: a machine that
// was off across the reset and came back three hours later would have had those three hours of a
// NEW week counted into the totals, the projects and the models of the OLD one, and that lands in
// storage as a permanent record (recap.js) rather than on a screen that redraws in a minute.
//
// DEFAULT INFINITY, so no existing caller moves by a pixel. The bound is opt-in because the present
// window's page is right to run to the newest hour it has.
//
// HOUR BUCKETS ARE PLACED BY THEIR START, which is the same rule `from` already follows (`h < from`
// drops the bucket the window opened inside), so the two ends are symmetric and one bucket cannot be
// counted twice: the hour the reset falls in belongs to the OLDER window, because `h < until` keeps
// it, and the next window's own `from` filter drops it.
//
// WHAT IS NOT BOUNDED IS `plan`. costSince(wStart) and the share estimate below are statements about
// the present moment and about a series of readings, not about hours of transcript, and bounding them
// would mean a second definition of the same window in the same function. The letter does not keep
// `plan` for exactly that reason (see recap.js, and the design's "what is left out"), so nothing reads
// an estimate about a finished week. A FUTURE CALLER THAT PASSES `until` MUST NOT READ `plan`.
//
// `detail` asks for the recap's extra reading of the same loop (detailOf above). It is bounded by
// `from` and `until` exactly as the totals are, because it is read off the same hours.
async function report(sevenDay, now, tier, until, detail) {
  await scan(now);
  now = now || Date.now();
  // `Number.isFinite`, not the global `isFinite`, which coerces: isFinite(null) is true and null
  // would then be a ceiling at the epoch, which is every hour there has ever been thrown away. A
  // caller that has no ceiling passes nothing, and nothing has to read as nothing
  const top = Number.isFinite(until) ? until : Infinity;
  // The page covers the account's current weekly window (since its last reset), the span the
  // weekly % is about. Without a known reset it is the last seven days. A window that started
  // mid-morning spans eight calendar days, the first and last of them partly
  const resetsAt = sevenDay ? sevenDay.resets_at : null;
  const wStart = windowStartOf(resetsAt, now);
  const from = resetsAt ? wStart : (() => { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - 6); return d.getTime(); })();
  const days = [], dayOf = new Map();
  for (let d = new Date(from); d.setHours(0, 0, 0, 0), d.getTime() <= now; d.setDate(d.getDate() + 1)) {
    const e = { day: U.localDayKey(d.getTime()), tokens: 0, cost: 0, main: 0, sub: 0 };
    if (dayOf.has(e.day)) continue;
    days.push(e); dayOf.set(e.day, e);
  }
  const total = Object.assign(U.zeroTokens(), { req: 0, cost: 0 });
  const projects = new Map(), models = new Map(), kinds = new Map(), sessions = new Map();
  const titles = new Map();
  for (const c of files.values()) if (c.title && !titles.has(c.session)) titles.set(c.session, c.title);
  // the recap's extra reading, only when it asked (see detailOf)
  const det = detail ? newDetail() : null;
  for (const c of files.values()) {
    let used = false;
    for (const [h, byModel] of c.hours) {
      if (h < from || h >= top) continue;
      used = true;
      const day = dayOf.get(U.localDayKey(h));
      for (const [model, v] of byModel) {
        const cost = costOf(model, v);
        const tk = U.tokenTotal(v);
        const priced = priceOf(model) != null;
        total.input += v.input; total.output += v.output; total.cache_creation += v.cache_creation; total.cache_read += v.cache_read;
        total.req += v.req; total.cost += cost;
        if (day) { day.tokens += tk; day.cost += cost; if (c.kind === 'main') day.main += tk; else day.sub += tk; }
        bump(projects, c.project, c.project, v, cost, priced);
        bump(models, modelLabel(model), modelLabel(model), v, cost, priced);
        bump(kinds, c.kind, c.kind === 'main' ? 'Main sessions' : c.kind, v, cost, priced);
        bump(sessions, c.session, '', v, cost, priced);
        if (det) addDetail(det, h, model, v, cost);
      }
    }
    // A RUN IS A TRANSCRIPT FILE: one per main session, one per subagent invocation (newFile)
    if (det && used) det.runs.set(c.kind, (det.runs.get(c.kind) || 0) + 1);
  }
  const topSessions = ranked(sessions, total.cost, 5);
  for (const [id, e] of sessions) if (!e.name) e.name = titles.get(id) || id.slice(0, 8);

  const pct = sevenDay && sevenDay.used_percentage != null ? sevenDay.used_percentage : null;
  const windowCost = costSince(wStart);
  // The rate (percent per weighted dollar) does not depend on which week it was measured in, so
  // readings from earlier windows count too; estimateRate only pairs readings within one window
  const est = estimateRate(samples);
  // A measured rate when there is one; otherwise the reference for the plan (assumed Max 20x when the
  // plan cannot be read), so a full account, whose % can no longer rise, still gets a figure
  const tk = tierKey(tier);
  const basis = est.rate != null ? (est.rough ? 'rough' : 'measured') : 'reference';
  const rate = est.rate != null ? est.rate : REFERENCE_RATE[tk || 'max_20x'];
  let share = windowCost * rate;
  if (pct != null) share = Math.min(share, pct);
  // What this PC can prove was not its own (othersFloor above). It bounds the estimate too: a
  // share cannot be larger than the week minus what somebody else demonstrably spent
  const others = othersFloor(samples, resetsAt, pct);
  if (pct != null) share = Math.min(share, Math.max(0, pct - others));
  // ...and the ceiling (CEILING_RATE above), which binds where the other two are loose: a short
  // or coarse series leaves little witnessed, and a PC that is never alone measures a rate that
  // is not its own. Both of those overstate, and both are overstatements this can see
  share = Math.min(share, windowCost * CEILING_RATE[tk || 'max_20x']);

  return {
    host: os.hostname(),
    user: (() => { try { return os.userInfo().username; } catch (e) { return ''; } })(),
    at: now,
    from, sinceReset: !!resetsAt,
    days: days.map((d) => ({ day: d.day, tokens: d.tokens, cost: d.cost, main: d.main, sub: d.sub })),
    total,
    projects: ranked(projects, total.cost, 6),
    models: ranked(models, total.cost, 6),
    kinds: ranked(kinds, total.cost, 6),
    sessions: topSessions,
    plan: { pct, resetsAt, windowStart: wStart, windowCost, share, others, basis, rate, tier: tk, tierKnown: !!tk, perPoint: rate > 0 ? 1 / rate : null, rough: est.rough, readings: est.n, needed: MIN_RATIOS, minStep: MIN_DP, samples: samples.length },
    scannedAt: lastScanAt,
    detail: det ? detailOf(det, from, { projects, models, kinds }) : undefined
  };
}

// --- the Usage tab's two charts ----------------------------------------------------------
// TODAY HOUR BY HOUR AND THE LAST SEVEN DAYS, read off the same hours report() reads and by the
// same rules: a bucket belongs to the local day its first moment falls in (report's `dayOf`), and
// it is priced by costOf, so a local model is in the tokens and not in the dollars. Seven calendar
// days ending today, not the weekly window: the window can span eight days and starts mid-morning,
// and a chart of "the last 7 days" that grew an eighth column on reset morning would be lying about
// its own title.
//
// NULL UNTIL THE FIRST SCAN HAS FINISHED. Before it `files` is empty, and an empty map would draw
// as a day with nothing in it, which is a reading rather than the absence of one. Synchronous,
// because push() is: it reads what the last scan left and does not wait for the next one.
function recentHours(now) {
  if (!lastScanAt) return null;
  now = now || Date.now();
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - 6);
  const days = [];
  for (let k = 0; k < 7; k++, d.setDate(d.getDate() + 1)) days.push({ day: U.localDayKey(d.getTime()), t: 0, c: 0, m: {} });
  const dayOf = new Map(days.map((e) => [e.day, e]));
  const today = days[6];
  const hours = Array.from({ length: 24 }, () => ({ t: 0, c: 0, m: {} }));
  for (const c of files.values()) {
    for (const [h, byModel] of c.hours) {
      const day = dayOf.get(U.localDayKey(h));
      if (!day) continue;
      // getHours of the bucket's start: in a half-hour zone that is the hour the bucket opens in
      const slots = day === today ? [day, hours[new Date(h).getHours()]] : [day];
      for (const [model, v] of byModel) {
        const t = U.tokenTotal(v), cost = costOf(model, v);
        // ...and per model, under the Weekly Details' own name for it (modelLabel), for the hover
        // card. `local` is a model with no API price, which the recap writes as `local` in dollars
        const k = modelLabel(model);
        for (const e of slots) {
          e.t += t; e.c += cost;
          const r = e.m[k] || (e.m[k] = { t: 0, c: 0, local: !isClaude(model) });
          r.t += t; r.c += cost;
        }
      }
    }
  }
  // the bucket now is running, and it is highlighted only if it is today's (in a half-hour zone the
  // first half hour after midnight is still yesterday's bucket)
  const cur = now - (now % HOUR);
  const hour = U.localDayKey(cur) === today.day ? new Date(cur).getHours() : -1;
  return { at: now, hour, minute: new Date(cur).getMinutes(), hours, days };
}

module.exports = {
  init, scan, sample, report, setProjectsDir, windowTotals,
  // the Usage tab's charts (recentHours above) and whether a scan has landed yet
  recentHours, scannedAt: () => lastScanAt,
  // WHAT A REPLY COST, which is not only this file's business any more. The crab's drive ring
  // (drive.js) prices each reply as it is parsed, and it has to price it the way the weekly share
  // does or the panel would hold two answers to "what did that cost". It is a real export rather
  // than an `_internal` reach-through because extension.js is a reader of it in production, not a
  // test looking in: credits.js's fixed weights are the other answer, and the one that is wrong for
  // somebody who only ever runs Sonnet.
  // `priceOf` stays inside, because nothing outside this file has a use for the per-million rates
  // on their own and an export with no reader is a promise nobody asked for
  costOf,
  // ...and what the drive ring weighs a reply at, which differs from costOf only for a model with
  // no price (workOf, above): the ring asks whether work is happening, not what it cost
  workOf,
  // HOW FAR BACK THE TRANSCRIPTS ARE READ, which recap.js refuses on: a window that ended longer
  // ago than this cannot have a letter written about it, because the hours it was made of have
  // already been pruned out of `files` by scan() and no report can bring them back. A real export
  // rather than a copied constant for the same reason costOf is one: a second `8 * DAY` written
  // next door is a number that drifts the day this one moves, and drive.js only gets away with
  // writing its own division out because a test asserts the two agree
  KEEP_MS,
  // exposed for tests
  // WHICH MODELS HAVE AN API PRICE, for the recap page, which says `local` where one has none and
  // has to know whether an older letter's dollar figure was priced by the same rule (recap.js)
  isClaude,
  // WHERE A WINDOW'S HOUR INDEX STARTS (see hourBase), for the two files that write and read the
  // recap's hours. Exported rather than copied: three copies of it were the case until 1.54.0's
  // review, and a mutation of any one of them passed every suite
  hourBase,
  _internal: { tierKey, REFERENCE_RATE, CEILING_RATE, MAX_SAMPLES, costOf, costParts, priceOf, modelLabel, estimateRate, othersFloor, costSince, files, getSamples: () => samples, setSamples: (s) => { samples = s; } }
};
