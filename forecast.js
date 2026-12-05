// WHEN THE WALL ARRIVES, as one sentence or as nothing at all.
//
// WHY IT EXISTS. The panel says what percentage is gone and when the window reopens. Neither of
// those is the question a reader has at eleven at night, which is "can I finish this tonight".
// That question is one division and one comparison:
//
//     what is left of the limit  /  how fast the limit is filling  =  when the wall arrives
//     is that moment before the window reopens?                       if not, there is no wall
//
// ONE CALCULATION, TWO WINDOWS. The five-hour window and the weekly window are the same arithmetic
// over the same shape of reading, so the pace estimator below is written once and run on both, and
// the NEARER of the two walls is the only one reported. Two lines would make the reader do the
// comparing. An account with no five-hour limit (an authenticated Ultra, 2026-10-30) simply has no
// readings under that key and falls through to the week, with no branch of its own.
//
// ---------------------------------------------------------------------------------------------
// WHAT THE SERIES IS, AND WHY IT IS NOT weekly.js's
// ---------------------------------------------------------------------------------------------
// weekly.js already keeps a series of weekly percentages, and this started out reading it. Three
// things stopped that, each of them measured rather than argued:
//
//   1. IT IS THE WRONG WINDOW. Its samples only ever carry the week (extension.js calls
//      weekly.sample with seven_day), because what it is for is this PC's share of the week. The
//      five-hour window has no series there at all, so half of this would have had to be built
//      anyway, and then the two halves would be different code.
//   2. ITS FOLDING LOSES THE MOMENT A PERCENTAGE FIRST APPEARED. A run of unchanged readings there
//      is folded by pushing the last row's clock FORWARD, which is right for the interval
//      arithmetic that file does and wrong here: what is needed is when each point ARRIVED.
//   3. ITS ROWS CARRY THIS PC'S SPEND. 2,717 rows of five fields each on this reader's machine.
//      What is needed here is one row per percentage point, which is at most 101 of them.
//
// So the series here is its own, and it is two fields: ONE ROW PER PERCENTAGE POINT.
//
//     { p, at }     p is the account percentage, `at` is when the account first read it
//
// ---------------------------------------------------------------------------------------------
// THE PERCENTAGE IS AN INTEGER, WHICH DECIDES THE WHOLE DESIGN
// ---------------------------------------------------------------------------------------------
// Measured on this reader's own stored readings (globalState weeklySamplesV1, 2,717 rows over
// 2026-11-27 to 12-05): every one of the 88 distinct values is a whole number, and on the weekly
// window one point took a MEDIAN OF 49 MINUTES to earn (p10 16 min, p75 78 min, min 4 min).
//
// So "percent gained since the last reading, divided by the time since the last reading" is not a
// pace, it is a coin flip: nine readings in ten report zero, and the tenth reports a whole point
// earned in two minutes, which on the weekly window is a wall inside the hour. Every number below
// exists to keep that arithmetic from ever being done.
//
// ---------------------------------------------------------------------------------------------
// THE PACE: OVER A SPAN WITH A FLOOR UNDER IT, ENDING AT THE LAST RISE
// ---------------------------------------------------------------------------------------------
//     base = the NEWEST reading that is at least one SPAN_FRACTION of the window old
//     rate = (last.p - base.p) / (last.at - base.at)
//
// TWO THINGS ARE NAILED DOWN AND THEY ARE THE TWO THAT WOBBLED.
//
// THE SPAN HAS A FLOOR UNDER IT. It is tempting to walk back only as far as is needed to find
// enough gain and divide by how far that was, and that is what the first version of this did. The
// span then slides, and it does not slide smoothly: when the oldest point it needed aged out, the
// span could halve between two readings ten minutes apart. Replayed over this reader's real stored
// series, the sentence went from "~59h" to "~19h" in ten minutes. With a floor under it the span
// can only ever vary by the gap between two points, so a burst cannot shrink it. Measured over the
// same series: the figure's step change is 0% at the median and 1.7% at the 90th percentile,
// against 8% to 21% for every unfloored variant tried.
//
// BOTH HALVES ARE STILL REAL READINGS, which is why the span is the real one rather than the floor
// itself. Dividing by the floor instead was tried: it is a constant denominator, which sounds
// steadier, but it prices the gain over a stretch of time that was not the stretch the gain
// happened in, and it biases every answer in one direction by up to one gap between points
// (5% on the week, 23% on the session, where the floor is only 43 minutes wide). The floored real
// span measured better on the real series than either of those, so it is both the exact one and
// the steady one.
//
// THE SPAN ENDS AT THE LAST RISE, NOT AT NOW, and that is what freezes the pace while the reader
// rests. A pace measured up to now slides towards zero over a quiet evening, and a figure that
// slides is a figure nobody believes; this one cannot move at all between two points, because
// nothing in it is a function of the present moment. While the reader is working the last rise is
// minutes old and the frozen pace IS the current pace, which is why there is no second mode for it
// and no detector deciding between them.
//
// SPAN_FRACTION = 1/7 OF THE WINDOW, which is 24 hours of the week and 43 minutes of the session.
// One rule, and on the weekly window it is the window's own day. It cannot be a constant: a day is
// the whole of a five-hour window four times over, and 43 minutes of a seven-day window is one
// integer point wide. Measured on the real series, 24h is also where the figure stops wobbling
// (1.7% at the 90th percentile against 8% at twelve hours), because a longer span holds more
// integer points and one more or one fewer of them matters less.
//
// ---------------------------------------------------------------------------------------------
// THE TWO REFUSALS, AND WHY THEY NEVER HIDE A REAL WALL
// ---------------------------------------------------------------------------------------------
// SPAN_PTS = 4 points of gain inside that window, or nothing is said. A gain of n integer points
// carries up to a point of quantisation error either way, so the pace is good to about 1/n: four
// points is +-25% at the worst, and on the real series the gain inside 24 hours ran to eighteen
// points, which is +-6%.
//
// AND THE SERIES MUST REACH BACK THAT FAR, which falls out of `base` rather than being a second
// rule: a freshly installed extension has no reading from a day ago, so there is no base and it
// says nothing about the week for its first day, nor about the session for its first 43 minutes.
// That is the right answer to give somebody who installed this ten minutes ago.
//
// ON A LIMIT THAT IS STILL MOSTLY EMPTY THE REFUSALS CANNOT SILENCE A WALL. Four points inside a
// seventh of the window is a pace of 28/L points an hour, where L is the window in hours, and a
// limit filling that slowly needs 3.6 window-lengths to fill from empty: it has no wall by
// definition, because the wall has to land inside the remaining window to be spoken of at all. On
// the week that floor is 0.17 %/h while the nearest thing to a wall this reader's own series
// produced needed 0.76 %/h, so there the gate sits a factor of four below anything it could reach.
//
// THAT ARGUMENT RUNS OUT AS THE LIMIT FILLS, and it is worth being exact about where. The pace a
// wall needs is (100 - pct) over the time left, so it falls with what is left while the gate does
// not move: a week sitting at 96% with 48 hours to run has a wall ten hours out at a pace of only
// 0.06 %/h, which is under the gate, so this file says nothing. The gate is kept anyway, because
// three points of gain is a figure good to a third and "~10h" out of it would be a guess wearing a
// measurement's clothes. WHAT COVERS THAT CASE IS NOT THIS FILE: at 90% the status bar's own
// background turns red (extension.js, renderStatusBar), which is the plainer thing to say about a
// limit that is nearly gone, and it needs no pace at all.
//
// IDLE_FACTOR = 2 is the only reader-facing use of "is the reader working", and it changes no
// number: it picks between "at this pace" and "at your last pace". It is self-calibrating, because
// no constant works on both windows: the measurement itself says how long a point takes
// (the window divided by the gain in it), and twice that with no new point is not this pace any
// more. Note what this does NOT do: it does not look at this PC's transcripts. The wall belongs to
// the ACCOUNT, and another PC on the same account can fill it while this one sits idle, which is
// exactly the fault 1.30.0 was reported for; a freeze keyed on local work would have gone quiet
// through the one case where somebody else is spending the week.
//
// ---------------------------------------------------------------------------------------------
// WHAT THIS FILE WILL NOT DO
// ---------------------------------------------------------------------------------------------
// IT DOES NOT SPEAK WHEN THERE IS NO WALL. Returning null is an ordinary outcome, and a panel that
// said "you are fine" every ten seconds would have taught the reader to stop looking at that spot.
//
// IT ONLY EVER READS THE ENDPOINT'S OWN ANSWER. The response headers carry a weekly utilisation
// too, at a tenth of a point (extension.js, applyRateLimitHeaders), and mixing a 0.1 reading into a
// series of integers would show the percentage going backwards by half a point. One source, one
// resolution.
//
// IT IS NOT A DATE. The answer is rounded to the hour and carries "~", because the pace it rests
// on is good to a few per cent at best and a reader told "Saturday at 2:14pm" would believe a
// number that does not exist.
'use strict';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;

const SPAN_FRACTION = 7;       // the pace is read over this fraction of the window: a seventh
const SPAN_PTS = 4;            // points of gain inside it before a pace is believed
const IDLE_FACTOR = 2;         // multiples of the measured time-per-point before "last pace"
const MAX_ROWS = 128;          // one row per point, so 101 is the real ceiling; this is the guard
// Two readings of the same reset moment can differ by a second (the real series holds both
// 1796648399 and 1796648400 for one window), so the same tolerance weekly.js uses applies here
const SAME_WINDOW_MS = 3600 * 1000;

// The two windows, in no particular order: `wall` picks by which one arrives first, never by this
// list. `len` is the window's nominal length, which is what SPAN_FRACTION divides.
// `tag` is the only reader-facing wording in the file, and the week's is empty on purpose: the
// line sits under the bar that says Weekly, so naming it there would be the second time. The
// session has no bar of its own on this tab (its one showing is the ring), so when ITS wall is the
// nearer one the line has to say which limit it is talking about or it reads as the week's
//
// `bar` is the SAME NAMING THE STATUS BAR ALREADY USES for its percentages ("5h 42%", "wk 61%"),
// and unlike `tag` it is never empty. The bar is not under the weekly meter, it is one line of
// text among a dozen other extensions' and it carries both windows at once, so a bare "wall ~3h"
// there reads as whichever percentage happens to sit beside it: with the bar set to `session` it
// printed "5h 42% · wall ~3h" and the wall in that line was the WEEK's
const WINDOWS = [
  { key: 'five_hour', name: 'session', tag: '5h ', bar: '5h ', len: 5 * HOUR },
  { key: 'seven_day', name: 'weekly', tag: '', bar: 'wk ', len: 7 * 24 * HOUR }
];
const spanOf = (w) => w.len / SPAN_FRACTION;

// key -> { r (reset, epoch ms), rows: [{ p, at }] }
// There is no separate "when did we last look": the newest row's `at` is that, and a second copy
// of it could disagree with the rows it was describing. A hand-edited store that said it was last
// read in 1970 while holding a row stamped tomorrow used to be accepted, and the next reading then
// went in BEHIND the row already there
let state = {};
let store = null;

function blank() { return {}; }

// Rebuilt field by field rather than trusted: this comes out of globalState, which a person can
// hand-edit and another version of the extension can have written (the same rule shareMap follows
// in extension.js)
function sane(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const w of WINDOWS) {
    const st = raw[w.key];
    if (!st || typeof st !== 'object') continue;
    const r = Number(st.r);
    if (!isFinite(r) || !Array.isArray(st.rows) || !st.rows.length) continue;
    const rows = [];
    for (const row of st.rows) {
      if (!row || typeof row !== 'object') { rows.length = 0; break; }
      const p = Number(row.p), at = Number(row.at);
      if (!isFinite(p) || !isFinite(at)) { rows.length = 0; break; }
      // a stored series must rise in BOTH fields, because every reader below assumes it does, and
      // take() can only ever have written it that way
      const prev = rows[rows.length - 1];
      if (prev && !(p > prev.p && at > prev.at)) { rows.length = 0; break; }
      rows.push({ p, at });
    }
    if (!rows.length) continue;
    out[w.key] = { r, rows: rows.slice(-MAX_ROWS) };
  }
  return out;
}

function init(opts) {
  store = opts || null;
  try { state = sane(store && store.load && store.load()); } catch (e) { state = blank(); }
}

function save() {
  try { if (store && store.save) store.save(state); } catch (e) { /* a lost series costs one wait */ }
}

function sameWindow(aMs, bMs) { return Math.abs(aMs - bMs) < SAME_WINDOW_MS; }

// ---------------------------------------------------------------------------------------------
// the readings
// ---------------------------------------------------------------------------------------------
// One window's reading. Returns true WHEN A ROW WAS WRITTEN, which is what observe() saves on.
//
// THE RETURN IS NOT "DID WE READ SOMETHING". It was, and that meant every poll rewrote the store:
// the answer comes every ten seconds, a point takes a median of 49 minutes to earn, so 99 writes in
// 100 wrote the series back exactly as it was. The cost of a write here is not this key's few
// hundred bytes. VS Code keeps one row per extension in state.vscdb, which on this reader's machine
// is 536KB, and a write serialises and replaces the whole of it; the last version to write that
// often for no reason was the credit ledger, and two windows doing it is how 1.49.0's balance went
// backwards. weekly.sample already writes on every answer from the same two call sites, so this
// returning false on an unchanged percentage halves that traffic rather than adding to it.
function take(key, pct, resetMs, t) {
  if (!isFinite(pct) || !isFinite(resetMs) || !isFinite(t)) return false;
  let st = state[key];
  // A NEW WINDOW IS A NEW SERIES, and the reset moment is the only thing that says so. The
  // percentage usually falls at a reset and would give it away, but not always: a machine that was
  // off across the roll comes back to a window that is already fuller than the one it left, and
  // stitching those two together reads a fresh window's whole fill as one poll's worth of work
  if (st && !sameWindow(st.r, resetMs)) st = null;
  if (!st) {
    state[key] = { r: resetMs, rows: [{ p: pct, at: t }] };
    return true;
  }
  const rows = st.rows;
  const cur = rows[rows.length - 1];
  // A READING OLDER THAN THE NEWEST ROW IS DROPPED rather than filed where it landed. The row it
  // would sit behind is the one every reader starts from, so an out-of-order write is not a stale
  // figure, it is a series that no longer rises
  if (!(t > cur.at)) return false;
  st.r = resetMs;                           // the reset moment drifts by a second between answers
  if (pct > cur.p) {
    rows.push({ p: pct, at: t });
    if (rows.length > MAX_ROWS) rows.splice(0, rows.length - MAX_ROWS);
    return true;
  }
  if (pct < cur.p) {
    // Inside one window the account percentage does not fall. If it has, the series describes
    // something this file cannot name, so it starts again rather than measuring a negative pace
    state[key] = { r: resetMs, rows: [{ p: pct, at: t }] };
    return true;
  }
  return false;                             // the same percentage again: there is nothing to store
}

// A fresh answer from the usage endpoint. `usage` is extension.js's usageCache shape, and only the
// limits the account actually has are read: a null window contributes nothing and needs no branch
function observe(usage, now) {
  if (!usage) return;
  const t = Number(now);
  let changed = false;
  for (const w of WINDOWS) {
    const o = usage[w.key];
    if (!o || o.used_percentage == null || !o.resets_at) continue;
    // ROUNDED ON THE WAY IN, so the premise in the header is a line of code rather than a belief.
    // Every constant below is sized for one row per whole point, and a tenth-of-a-point source
    // would put a row in on every poll: MAX_ROWS would then hold 21 hours, the weekly span floor
    // is 24, and the feature would go quiet forever without anything failing
    if (take(w.key, Math.round(Number(o.used_percentage)), Number(o.resets_at) * 1000, t)) changed = true;
  }
  if (changed) save();
}

// ---------------------------------------------------------------------------------------------
// the pace
// ---------------------------------------------------------------------------------------------
// Percentage points per millisecond, or null when the series cannot support a figure. Both ends of
// the measurement are real readings; what the window does is put a FLOOR under how far apart they
// may be, and the newer end is the last rise rather than now. See the header for both.
function paceOf(w, resetMs) {
  const st = state[w.key];
  if (!st || !sameWindow(st.r, resetMs)) return null;
  const rows = st.rows;
  // Neither take() nor sane() can leave an empty series behind; this is so the read below cannot be
  // the thing that finds out. A series of ONE row is not guarded here, because `base` refuses it:
  // the walk starts at the row before the last and there is none
  if (!rows.length) return null;
  const floor = spanOf(w);
  const last = rows[rows.length - 1];
  const until = last.at - floor;
  let base = null;
  for (let i = rows.length - 2; i >= 0; i--) {
    if (rows[i].at <= until) { base = rows[i]; break; }
  }
  // NOTHING IS OLD ENOUGH TO MEASURE AGAINST, which covers two states and refuses both: a series
  // younger than the floor (a fresh install), and a limit that moved once and then stood still for
  // longer than the floor is wide (the account is barely being used)
  if (!base) return null;
  const span = last.at - base.at;           // at least the floor, by base's own definition
  const gain = last.p - base.p;
  if (gain < SPAN_PTS) return null;
  return { rate: gain / span, gain, span, since: last.at };
}

// ---------------------------------------------------------------------------------------------
// the sentence
// ---------------------------------------------------------------------------------------------
// Hours, and no pretence of anything finer. Under an hour is a bound rather than a rounded zero,
// and past a day it reads in days because "~37h" is not how anybody holds a Thursday. Every form
// carries a hedge, "~" or "<", because the pace behind it is good to a few per cent at best
function approx(ms) {
  const h = Math.round(ms / HOUR);
  if (h < 1) return '<1h';
  if (h < 24) return '~' + h + 'h';
  // "2d21h", not "2d 21h": the countdown this line shares its seat with has always been written
  // without the space (extension.js, fmtCountdown), and the seat is narrow enough that one
  // character matters
  const d = Math.floor(h / 24), r = h % 24;
  return '~' + d + 'd' + (r ? r + 'h' : '');
}

// THE NEARER WALL, or null. Null is the ordinary answer and the panel draws nothing for it.
//
// Four ways to get null, and each is a refusal rather than a gap:
//   the window has no reading, or none that moved     no pace can be measured
//   the series is short of a span or of SPAN_PTS      the pace would be quantisation noise
//   the limit is already full                         the bar says that; "~0h" would be noise
//   the window reopens before the limit fills         there is no wall, so there is no sentence
function wall(usage, now) {
  if (!usage) return null;
  const t = Number(now);
  if (!isFinite(t)) return null;
  let best = null;
  for (const w of WINDOWS) {
    const o = usage[w.key];
    if (!o || o.used_percentage == null || !o.resets_at) continue;
    const pct = Number(o.used_percentage), resetMs = Number(o.resets_at) * 1000;
    if (!isFinite(pct) || !isFinite(resetMs)) continue;
    const left = 100 - pct;
    if (!(left > 0)) continue;
    const measured = paceOf(w, resetMs);
    if (!measured) continue;
    const ms = left / measured.rate;
    const at = t + ms;
    // REOPENS FIRST: NO WALL. This also covers a window whose reset has already gone by, which is
    // what a reading from before a roll looks like until the next poll replaces it: the wall is
    // always in the future and that reset is in the past, so it fails here and needs no guard of
    // its own. Written `>=` rather than `>` because a wall landing on the reset is the reset
    if (at >= resetMs) continue;
    if (!best || at < best.at) best = { at, ms, win: w.name, tag: w.tag, bar: w.bar, measured };
  }
  if (!best) return null;
  // "at this pace" is a claim about now, and it may only be made while the limit is still moving at
  // the pace that was measured. Twice the measured time-per-point without a point is not that
  const perPoint = best.measured.span / best.measured.gain;
  const frozen = (t - best.measured.since) > IDLE_FACTOR * perPoint;
  // THE SENTENCE COMES IN TWO PIECES, AND THAT IS A MEASUREMENT, not a preference. Its seat is the
  // line under the weekly bar, and that line is 70px wide at a 250px sidebar (measured with
  // `node tools/shoot-panels.mjs --only usage --width 250 --wall 69 --probe '#w_sub'`), which is
  // about twelve characters. Written as one string it wraps where the box runs out and leaves "at"
  // alone at the end of the first line. So the figure and the condition are separate and the panel
  // puts each on its own line (webview.js, paintWeeklySub), the same thing the burn-rate banner's
  // own second line does. Neither piece is longer than the seat.
  //
  // THE CONDITION IS NOT OPTIONAL. Without it the line is a prediction, and this is not one: it is
  // what happens IF the limit keeps filling the way it has been. A bare "wall ~3h" would be the
  // thing this whole file is written to avoid.
  const figure = 'wall ' + approx(best.ms);
  const pace = frozen ? 'at your last pace' : 'at this pace';
  const bar = best.bar + figure;
  return {
    win: best.win,
    hours: Math.round(best.ms / HOUR),
    frozen,
    near: best.tag + figure,    // the figure for the PANEL, under the bar that already says Weekly
    pace,                       // the condition. The panel's second line
    bar,                        // the figure for the STATUS BAR, which names its window either way
    text: bar + ' ' + pace      // the two joined, for the status bar's tooltip
  };
}

module.exports = {
  init, observe, wall,
  // exposed for tests
  _internal: {
    SPAN_FRACTION, SPAN_PTS, IDLE_FACTOR, MAX_ROWS, WINDOWS, spanOf, approx, take, sane,
    paceOf: (key, resetMs) => {
      const w = WINDOWS.filter((x) => x.key === key)[0];
      return w ? paceOf(w, resetMs) : null;
    },
    rows: (key) => (state[key] ? state[key].rows.slice() : null),
    reset: () => { state = blank(); }
  }
};
