// THE WEEKLY RECAP PAGE, COMPOSED. recap.js keeps the record (one letter per finished week) and
// this file turns one letter into everything the page draws: every figure as a string, every
// sentence, every level boundary of the hour grid and every bar's width. letterview.js receives
// the result and does no arithmetic and no comparison of its own (games/README.md: the host
// decides and the screen draws).
//
// TWO UNITS, BOTH COMPOSED HERE. The page has one Tokens | $ switch, and a switch that asked the
// host for the other half would be a round trip per press. So `units.tok` and `units.usd` arrive
// together and the switch only chooses which one is drawn. `usd` is absent where it cannot be
// drawn honestly: a letter written before 1.54.0 has no cost per hour, and a week whose whole
// cost is nought (local models only) has nothing to rank.
//
// TWO SHAPES OF LETTER. V2 (1.54.0) stores the week hour by hour and is drawn as a grid of hours.
// V1 stored seven or eight day totals and nothing finer; it is drawn as day columns with the
// switch hidden, and it is never rewritten (a stored letter is a record, not a cache).
//
// The voice is the letter's own: describe and compare, never evaluate or advise.
'use strict';
const U = require('./usage');
const weekly = require('./weekly');

const HOUR = 3600 * 1000;
const DAY_MS = 24 * HOUR;
// A weekly window is seven days. A letter whose span is longer than this is not one this page can
// lay on a grid, and a hand-edited `from` of 0 would otherwise be a loop over half a million hours
const MAX_SPAN = 8 * DAY_MS;
const TOP = 6;                    // rows per list before "Other"
// Under this many lit hours, quartiles are not a distribution: every lit cell is drawn at full
// strength and the Less..More legend is hidden, because it would explain levels nobody can see
const FEW_HOURS = 8;
const BLANK = 'No tokens were recorded on this PC in this window.';

// --- names and dates ---------------------------------------------------------------------------
// A fixed English table rather than toLocaleDateString: these sit in one row of dates and in the
// tab's title, so every one of them has to be the same shape on every machine
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function label(ms) {
  const d = new Date(Number(ms));
  return MONTHS[d.getMonth()] + ' ' + d.getDate();
}
function span(from, to) { return (label(from) + ' - ' + label(to)).toUpperCase(); }

// A day key is YYYY-MM-DD in LOCAL time (usage.js, localDayKey), so it is read back as a local date
function dayDate(key) {
  const p = String(key == null ? '' : key).split('-');
  if (p.length !== 3) return null;
  const d = new Date(+p[0], +p[1] - 1, +p[2]);
  return isNaN(d.getTime()) ? null : d;
}

// ONE LABEL PER DAY ROW, AND A REPEATED WEEKDAY CARRIES ITS DATE. A window is 7 x 24h from a reset
// at some hour of the day, so it touches eight calendar days and its two ends share a weekday
function dayLabels(days) {
  const rows = Array.isArray(days) ? days : [];
  const names = rows.map((d) => { const t = dayDate(d && d.d); return t ? WEEKDAYS[t.getDay()] : ''; });
  const times = {};
  for (const n of names) if (n) times[n] = (times[n] || 0) + 1;
  return names.map((n, i) => {
    if (!n || times[n] < 2) return n;
    const t = dayDate(rows[i].d);
    return t ? n + ' ' + t.getDate() : n;
  });
}

// Every kind of token the letter stored, added up once: summing the object's own values has no list
// of kinds to keep in step with build()
function tokenTotal(t) {
  let n = 0;
  if (t && typeof t === 'object') {
    for (const k of Object.keys(t)) { const v = Number(t[k]); if (Number.isFinite(v)) n += v; }
  }
  return n;
}

// A stored number, or nought. `Number.isFinite` on the raw value, which does not coerce: a letter is
// written as numbers and round-trips through JSON, so anything else in a slot is somebody's hand
function num(v) { return Number.isFinite(v) ? v : 0; }
function clamp(v, lo, hi) { return v > lo ? (v < hi ? v : hi) : lo; }
const pad = (n) => String(n).padStart(2, '0');

// --- figures -----------------------------------------------------------------------------------
// A FIGURE THAT ROUNDS UP INTO THE NEXT UNIT IS WRITTEN IN IT: 999,600 is "1M" and not "1000k".
// So each unit starts where the one below it would round to a thousand, not at the round number
function fmtBig(n) {
  n = Number(n) || 0;
  if (n >= 999.5e6) return (n / 1e9).toFixed(n >= 1e10 ? 0 : 1).replace(/\.0$/, '') + 'B';
  if (n >= 999.5e3) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
  if (n >= 999.5) return Math.round(n / 1e3) + 'k';
  return String(Math.round(n));
}
function fmtInt(n) { return Math.round(Number(n) || 0).toLocaleString('en-US'); }
// Whole dollars from ten up, one decimal from one, cents below that. The sidebar's sheet rounds to
// whole dollars, which reads a cheap week as $0; a page that ranks rows by cost cannot do that
function dollars(x) {
  const n = Number(x) || 0;
  if (n >= 10) return '$' + fmtInt(n);
  if (n >= 1) return '$' + n.toFixed(1).replace(/\.0$/, '');
  if (n >= 0.005) return '$' + n.toFixed(2);
  return n > 0 ? '<$0.01' : '$0';
}
function share(v, total) {
  if (!(total > 0)) return '';
  const s = v / total * 100;
  if (s < 0.1) return '<0.1%';
  return s < 10 ? s.toFixed(1).replace(/\.0$/, '') + '%' : Math.round(s) + '%';
}
// The clock of a moment, with its minutes: in a half-hour time zone an hour bucket starts at :30
function hhmm(ms) { const d = new Date(ms); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }

// --- the summary -------------------------------------------------------------------------------
// "−18% vs last week", or nothing where there is nothing to compare with. The minus is U+2212
function vs(a, b) {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return '';
  if (b <= 0) return a > 0 ? '' : 'same as last week';
  const d = Math.round((a - b) / b * 100);
  if (d === 0) return 'same as last week';
  return (d > 0 ? '+' : '−') + Math.abs(d) + '% vs last week';
}

// WHETHER A LETTER'S COST MEANS WHAT THIS VERSION MEANS BY COST. Until 1.54.0 a model with no API
// price was priced as Opus (weekly.js, CLAUDE_RE), and a V1 letter that ran one has that figure
// stored for good. Its cost is still drawn as written; it is only never compared with a V2 cost
function costComparable(l) {
  if (l.v >= 2) return true;
  return !(Array.isArray(l.models) ? l.models : []).some((m) => m && !weekly.isClaude(m.n));
}

function limitCell(l, prev) {
  const p = l.end ? l.end.p : NaN;
  if (!Number.isFinite(p)) return null;
  const q = prev && prev.end ? prev.end.p : NaN;
  const has = Number.isFinite(q);
  const aria = 'Week ended at ' + Math.round(p) + '% of the weekly limit'
    + (has ? '; last week ended at ' + Math.round(q) + '%' : '');
  return {
    v: Math.round(p) + '%', k: 'of the weekly limit', d: has ? 'last week ' + Math.round(q) + '%' : '',
    meter: { w: clamp(p, 0, 100), tick: has ? clamp(q, 0, 100) : null, aria }
  };
}

// Four figures of one size: the account's limit, then this PC's tokens, requests and cost.
// `prev` is the letter for the week straight before this one, or null
function summary(l, prev) {
  const out = [];
  const lim = limitCell(l, prev);
  if (lim) out.push(lim);
  const tok = tokenTotal(l.tokens), req = num(l.req), cost = num(l.cost);
  const same = prev && costComparable(l) && costComparable(prev);
  out.push({ v: fmtBig(tok), k: 'tokens on this PC', d: prev ? vs(tok, tokenTotal(prev.tokens)) : '', title: fmtInt(tok) + ' tokens' });
  out.push({ v: fmtInt(req), k: 'requests', d: prev ? vs(req, prev.req) : '' });
  out.push({ v: dollars(cost), k: 'API-equivalent', d: same ? vs(cost, prev.cost) : '', title: costTitle(l, cost) });
  return out;
}

// WHAT THE COST FIGURE WAS PRICED BY, which depends on who wrote the letter. Since 1.54.0 a model
// with no API price counts as nothing; a letter written before that priced such a model as Opus and
// keeps that figure, so saying "count as nothing" over it would be false. A V1 letter that ran only
// Claude was priced by the same rule as today and is not told apart
function costTitle(l, cost) {
  const at = '$' + cost.toFixed(2) + ' at API prices.';
  if (l.v >= 2) return at + ' Local models have no API price and count as nothing';
  if (!costComparable(l)) return at + ' Written before 1.54.0, which priced models with no API price as Opus';
  return at.slice(0, -1);
}

// --- the hour grid -----------------------------------------------------------------------------
// One stored hour as [tokens, dollars]. The letter keeps two dense arrays (recap.js, hoursOf), and
// a slot is read the way it is written: a number that is not negative, or nothing
function hourAt(h, i) {
  const ok = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
  return [ok(h.t[i]), ok(h.c[i]) / 100];
}

// THE WINDOW'S HOURS ON LOCAL CALENDAR DAYS: a row per day the window touches, 24 columns, and one
// cell per hour bucket in the window. Placed by the bucket's own local hour, so the two days a
// clock change touches come out right: the repeated hour adds into one cell and the skipped hour
// is a cell nothing lands in. Hours before `since` had been pruned from the transcripts when the
// letter was written (weekly.js, KEEP_MS) and are not drawn at all, which is not the same as nought
function hourGrid(l) {
  if (!(l.to - l.from <= MAX_SPAN)) return null;
  // the hour the stored slots count from, by the rule they were written by (weekly.js, hourBase)
  const base = weekly.hourBase(l.from);
  const since = Math.max(base, num(l.cover && l.cover.since));
  const h = { t: Array.isArray(l.hours.t) ? l.hours.t : [], c: Array.isArray(l.hours.c) ? l.hours.c : [] };
  const keys = [], rowOf = new Map(), cells = new Map();
  for (let at = base; at < l.to; at += HOUR) {
    const key = U.localDayKey(at);
    if (!rowOf.has(key)) { rowOf.set(key, keys.length); keys.push(key); }
    if (at < since) continue;
    const v = hourAt(h, (at - base) / HOUR);
    const slot = rowOf.get(key) * 24 + new Date(at).getHours();
    const c = cells.get(slot) || { row: rowOf.get(key), col: slot % 24, at, t: 0, c: 0 };
    c.t += v[0]; c.c += v[1];
    cells.set(slot, c);
  }
  const labels = dayLabels(keys.map((d) => ({ d })));
  return { base, since, keys, labels, cells: Array.from(cells.values()), minute: new Date(base).getMinutes() };
}

// Level 0 for an idle hour and four quartiles of the lit ones. The cut points are the host's
// (the page draws `l` as a class and nothing else)
function levelsOf(lit) {
  if (lit.length < FEW_HOURS) return (v) => (v > 0 ? 4 : 0);
  const q = (f) => lit[Math.floor((lit.length - 1) * f)];
  const cuts = [q(0.25), q(0.5), q(0.75)];
  return (v) => (v <= 0 ? 0 : v <= cuts[0] ? 1 : v <= cuts[1] ? 2 : v <= cuts[2] ? 3 : 4);
}

const UNIT = {
  tok: { val: (c) => c.t, fmt: fmtBig, says: (v) => fmtBig(v) + ' tokens', name: 'Tokens' },
  usd: { val: (c) => c.c, fmt: dollars, says: dollars, name: 'API-equivalent dollars' }
};

// One cell's hover text. An hour with tokens and no stored cost says $0 in dollar mode rather than
// "no activity": something ran, and either it ran on a model with no API price or it cost under
// half a cent, which the record keeps in whole cents (recap.js, hoursOf) and so keeps as nought
function cellTitle(u, c, rowLabel) {
  const v = u.val(c);
  const what = v > 0 ? u.says(v) : c.t > 0 ? '$0' : 'no activity';
  return rowLabel + ' ' + hhmm(c.at) + ' · ' + what;
}

function heatRows(g, u, lv, peak) {
  const rows = g.labels.map((lab) => ({ label: lab, cells: new Array(24).fill(null), sum: 0, any: false }));
  for (const c of g.cells) {
    const r = rows[c.row], v = u.val(c);
    r.cells[c.col] = { l: lv(v), t: cellTitle(u, c, r.label), pk: c === peak };
    r.sum += v; r.any = true;
  }
  let top = -1;
  rows.forEach((r, i) => { if (r.any && r.sum > 0 && (top < 0 || r.sum > rows[top].sum)) top = i; });
  return rows.map((r, i) => ({ label: r.label, cells: r.cells, total: r.any ? u.fmt(r.sum) : '', top: i === top, sum: r.sum }));
}

// THE "ALL WEEK" ROW: the same 24 columns summed over the week, as bar heights in per cent of the
// busiest column. A column that ran at all is at least 6, so a small hour is still a mark
function hourOfDay(g, u) {
  const sums = new Array(24).fill(0);
  for (const c of g.cells) sums[c.col] += u.val(c);
  let top = 0;
  for (let k = 1; k < 24; k++) if (sums[k] > sums[top]) top = k;
  const max = sums[top], clock = (k) => pad(k) + ':' + pad(g.minute);
  const bars = sums.map((v, k) => ({
    h: v > 0 && max > 0 ? Math.max(6, Math.round(v / max * 100)) : 0,
    t: clock(k) + ' · ' + (v > 0 ? u.says(v) + ' over the week' : 'no activity')
  }));
  return { bars, top: max > 0 ? top : -1, label: max > 0 ? clock(top) : '' };
}

function heat(g, unit) {
  const u = UNIT[unit];
  const lit = g.cells.map(u.val).filter((v) => v > 0).sort((a, b) => a - b);
  let peak = null;
  for (const c of g.cells) if (u.val(c) > 0 && (!peak || u.val(c) > u.val(peak))) peak = c;
  const rows = heatRows(g, u, levelsOf(lit), peak);
  const active = g.cells.filter((c) => c.t > 0).length;
  const peakAt = peak ? g.labels[peak.row] + ' ' + hhmm(peak.at) : '';
  const best = rows.find((r) => r.top);
  const aria = u.name + ' by hour. ' + active + ' active hour' + (active === 1 ? '' : 's') + '.'
    + (best ? ' Busiest day ' + best.label + ', ' + u.says(best.sum) + '.' : '')
    + (peak ? ' Peak hour ' + peakAt + ', ' + u.says(u.val(peak)) + '.' : '');
  return {
    kind: 'heat', label: 'By hour', aria,
    rows: rows.map((r) => ({ label: r.label, cells: r.cells, total: r.total, top: r.top })),
    hod: hourOfDay(g, u),
    foot: [active + ' active hour' + (active === 1 ? '' : 's'), peak ? 'Peak ' + peakAt : ''].filter(Boolean),
    legend: lit.length >= FEW_HOURS
  };
}

// The one side note the grid can need: how much of the window the transcripts no longer held
function hoursNote(g) {
  if (!g || !(g.since > g.base)) return '';
  const row = g.labels[g.keys.indexOf(U.localDayKey(g.since))] || label(g.since);
  // `since` is later than the window's first hour only when the recap was written more than a day
  // after the week ended (recap.js, build: weekly.js reads eight days back), so that is what is said
  return 'Hours before ' + row + ' ' + hhmm(g.since) + ' are left out: this recap was written more than'
    + ' a day after the week ended, and only the last eight days of transcripts are read.';
}

// --- V1: the day columns -----------------------------------------------------------------------
// A letter written before 1.54.0 has day totals and the main session's share of each, and nothing
// per hour. Heights are per cent of the biggest day; `m` and `s` are the main sessions' and the
// subagents' parts of the bar, in per cent of it
function dayCols(l) {
  const days = (Array.isArray(l.days) ? l.days : []).filter((d) => d && typeof d === 'object');
  if (!days.length) return null;
  const labels = dayLabels(days);
  const max = Math.max(0, ...days.map((d) => num(d.t)));
  const cols = days.map((d, i) => {
    const t = num(d.t), m = clamp(num(d.m), 0, t);
    const mp = t > 0 ? Math.round(m / t * 100) : 0;
    return {
      // a day that ran at all is at least 1 per cent tall, so it is a mark and not a gap
      n: t > 0 ? fmtBig(t) : '', d: labels[i],
      h: t > 0 && max > 0 ? Math.max(1, Math.round(t / max * 100)) : 0, m: mp, s: t > 0 ? 100 - mp : 0,
      t: labels[i] + ': ' + fmtBig(t) + ' tokens (main ' + fmtBig(m) + ', subagents ' + fmtBig(t - m) + ')'
    };
  });
  return { kind: 'days', label: 'Tokens by day', cols, keys: ['Main sessions', 'Subagents'] };
}

// --- the lists ---------------------------------------------------------------------------------
// One row as the page draws it. A local row in dollar mode has no figure to rank and no bar: it
// says `local` and stands at the bottom
function rowOf(e, usd, total, max, counted) {
  if (usd && e.local) return { n: e.n, v: 'local', s: counted ? (e.cnt || '') : '', w: null, local: true, t: e.n + ': no API price (local model)' };
  const v = usd ? e.c : e.t;
  const s = counted ? (e.cnt || '') : share(v, total);
  const said = usd ? dollars(v) + ' API-equivalent' : fmtBig(v) + ' tokens';
  return {
    n: e.n, v: usd ? dollars(v) : fmtBig(v), s, local: false,
    w: max > 0 ? clamp(Math.round(v / max * 100), 1, 100) : 0,
    t: e.n + ': ' + said + (s ? ', ' + s : '')
  };
}

// SORTED BY THE VALUE SHOWN, top six and then "Other" for what is left of the week. This is the
// fix for the reported fault: the lists were ranked by cost and drawn as tokens
function rowsOf(entries, unit, total, counted) {
  const usd = unit === 'usd';
  const val = (e) => (usd ? e.c : e.t);
  const ranked = entries.filter((e) => !(usd && e.local) && val(e) > 0).sort((a, b) => val(b) - val(a));
  const local = usd ? entries.filter((e) => e.local && e.t > 0).sort((a, b) => b.t - a.t) : [];
  const shown = ranked.concat(local).slice(0, TOP);
  const rest = total - shown.reduce((s, e) => s + (usd && e.local ? 0 : val(e)), 0);
  const other = rest >= (usd ? 0.005 : 1) ? rest : 0;
  const max = Math.max(other, ...shown.map((e) => (usd && e.local ? 0 : val(e))));
  const out = shown.map((e) => rowOf(e, usd, total, max, counted));
  // "Other" carries no count in a counted list: it is several agents, and their runs are not added
  if (other) out.push(rowOf({ n: 'Other', t: other, c: other }, usd, total, max, counted));
  return out;
}

const KIND_NAMES = { input: 'Input', output: 'Output', cache_creation: 'Cache write', cache_read: 'Cache read' };

function named(list) {
  return (Array.isArray(list) ? list : []).filter((e) => e && typeof e === 'object')
    .map((e) => ({ n: String(e.n == null ? '' : e.n), t: num(e.t), c: num(e.c), local: e.l === 1 }));
}

function runs(e) {
  const r = num(e.r);
  if (!(r > 0)) return '';
  return e.k === 'main' ? r + ' session' + (r === 1 ? '' : 's') : r + ' run' + (r === 1 ? '' : 's');
}

function agentsOf(l) {
  if (l.v >= 2) {
    return (Array.isArray(l.agents) ? l.agents : []).filter((e) => e && typeof e === 'object').map((e) => ({
      n: e.k === 'main' ? 'Main sessions' : String(e.k == null ? '' : e.k), t: num(e.t), c: num(e.c), local: e.l === 1, cnt: runs(e)
    }));
  }
  // V1 kept only the main sessions' share of each day
  const days = (Array.isArray(l.days) ? l.days : []).filter((d) => d && typeof d === 'object');
  const main = days.reduce((s, d) => s + clamp(num(d.m), 0, num(d.t)), 0);
  const all = days.reduce((s, d) => s + num(d.t), 0);
  return [{ n: 'Main sessions', t: main, c: 0 }, { n: 'Subagents', t: all - main, c: 0 }];
}

function kindsOf(l) {
  const kc = l.kc && typeof l.kc === 'object' ? l.kc : {};
  const kl = Array.isArray(l.kl) ? l.kl : [];
  return Object.keys(KIND_NAMES).map((k) => ({
    n: KIND_NAMES[k], t: num(l.tokens && l.tokens[k]), c: num(kc[k]), local: kl.indexOf(k) >= 0
  }));
}

function listsOf(l, unit) {
  const total = unit === 'usd' ? num(l.cost) : tokenTotal(l.tokens);
  const list = (lab, entries, counted) => ({ label: lab, rows: rowsOf(entries, unit, total, counted) });
  return [
    [list('By project', named(l.projects)), list('By model', named(l.models))],
    [list('By agent', agentsOf(l), l.v >= 2), list('By token type', kindsOf(l))]
  ];
}

// --- the page ----------------------------------------------------------------------------------
function unitView(l, g, unit) {
  return { when: g ? heat(g, unit) : dayCols(l), lists: listsOf(l, unit) };
}

// EVERYTHING ONE LETTER'S PAGE DRAWS. `prev` is the letter for the week straight before (recap.js
// decides which that is), or null: with none there is no tick on the meter and no "vs" line
function compose(l, prev) {
  const sum = summary(l, prev);
  if (!(tokenTotal(l.tokens) > 0)) return { sum, units: null, blank: BLANK, note: '' };
  const g = l.v >= 2 && l.hours && typeof l.hours === 'object' ? hourGrid(l) : null;
  const units = { tok: unitView(l, g, 'tok') };
  if (g && num(l.cost) > 0) units.usd = unitView(l, g, 'usd');
  return { sum, units, blank: '', note: hoursNote(g) };
}

module.exports = {
  compose, label, span, dayLabels, tokenTotal,
  // the two figure formats, for the Usage tab's charts (usagebars.js): one way to write 1.2M and $4.1
  fmtBig, dollars,
  _internal: { MAX_SPAN, FEW_HOURS, TOP, BLANK, fmtBig, dollars, share, vs, costComparable, hourGrid, levelsOf, heat, rowsOf, dayCols }
};
