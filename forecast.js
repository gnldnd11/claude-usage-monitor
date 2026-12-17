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
// number: it picks the TENSE of the second piece of the sentence, "4x too fast" against "was 4x
// too fast" (see `wall`, where that piece is built). It is self-calibrating, because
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

// HOW MANY TIMES THE ALLOWED PACE THIS ONE IS, which is the two countdowns divided: how long the
// window has left over how long the limit has left. Always more than 1 where it is called, so
// there is no sign and no "under" branch (see the second piece, in `wall`).
//
// ROUNDED UP BELOW 2, AND THAT DIRECTION IS DELIBERATE THERE. A true 1.02 printed as "1.0x" reads
// as "exactly on budget" while the wall is already standing, so near 1 the step is taken away from
// the reader rather than towards them. The overstatement is at most 0.1, which is 10% at the low
// end and shrinking from there, and the pace it is applied to is itself good to between 6% and 25%
// (SPAN_PTS): it is inside the error it is made of, and it is on the side an alarm should be wrong
// on.
//
// FROM 2 UP IT IS ORDINARY ROUNDING, SO THE GUARANTEE STOPS THERE. 2.4 prints "2x" and 11.4 prints
// "11x", both of them UNDER the truth, and that is a deliberate trade rather than an oversight:
// what the rounding up is for is the one reading that must not look safe, and 2.4 against 2 is not
// that reading, because the action either produces is the same one. Rounding 2.4 up to 3 instead
// would make the common case wrong by a third to protect a boundary nobody is standing on. Do not
// read the paragraph above as "it never says less than the truth": it says that about 1.x only.
//
// ONE DECIMAL UNDER 2 AND A WHOLE NUMBER FROM THERE, because below 2 the tenth is the difference
// between "ease off" and "halve it", and at 12x nobody is acting on the tenth while "11.6x" spends
// three characters saying so. The test is made AFTER the rounding up, so 1.94 and 1.96 both print
// "2x" rather than one of them printing "2.0x"
function overBy(windowLeftMs, wallMs) {
  // Null, not a number, for input `wall` cannot actually hand it: every caller has already checked
  // both clocks are finite and that the wall lands before the reset. It is here so that the one
  // thing this cannot do is help write a sentence with a hole in it
  if (!(wallMs > 0) || !isFinite(windowLeftMs)) return null;
  const f = Math.ceil((windowLeftMs / wallMs) * 10) / 10;
  return f < 2 ? f.toFixed(1) : String(Math.round(f));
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
    // ROUNDED THE SAME WAY observe() ROUNDS, and for a second reason besides matching the series
    // it is divided against: an integer percentage leaves at least one whole point between a
    // reader and a full limit, which is what bounds the ratio at three digits (see the seat, under
    // `wall`). A tenth-of-a-point source would put the bound at four and overflow the narrowest
    // seat, and it would do it on the day the endpoint changed rather than on a day anybody looked
    const pct = Math.round(Number(o.used_percentage)), resetMs = Number(o.resets_at) * 1000;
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
    // `reset` travels with the winner because the second piece of the sentence divides by it, and
    // the nearer wall's window is not necessarily the one the panel's bar is about
    if (!best || at < best.at) best = { at, ms, win: w.name, tag: w.tag, bar: w.bar, measured, reset: resetMs };
  }
  if (!best) return null;
  // The present tense is a claim about now, and it may only be made while the limit is still moving
  // at the pace that was measured. Twice the measured time-per-point without a point is not that
  const perPoint = best.measured.span / best.measured.gain;
  const frozen = (t - best.measured.since) > IDLE_FACTOR * perPoint;
  // THE SENTENCE COMES IN TWO PIECES, AND THAT IS A MEASUREMENT, not a preference. Its seat is the
  // line under the weekly bar, and these are that line's widths (`#w_sub`), taken in the product's
  // own responsive layout:
  //
  //     sidebar 351   171px      no responsive class, so the ring sits BESIDE the bar
  //     sidebar 339   159px      wrapcols
  //     sidebar 250   172px      wrapcols
  //     sidebar 232   154px      wrapcols
  //     sidebar 180   102px      narrow + wrapcols
  //     sidebar 170    92px      narrow + wrapcols        <- the width this repo stress-tests at
  //     sidebar 160    82px      narrow + wrapcols
  //
  // IT IS NOT MONOTONE AND THAT IS NOT AN ERROR. `wrapcols` only turns on `flex-wrap`; what wraps
  // is decided by the content. Below 340 the ring drops under the bar and the bar gets the whole
  // width, so 250 is WIDER here than 339 is. Both ends of that fold have to fit.
  //
  // WHAT HAS TO FIT IS THE LONGEST PIECE, AND IT IS THE SECOND ONE: "was 697x too fast", which
  // takes 78px (it fits at 80 and wraps at 76). 697 is not a figure of speech, it is the ceiling:
  // the gain inside a span cannot exceed the whole limit, so the fastest believable pace is 100
  // points over one SPAN_FRACTION, and the slowest wall is one point away at that pace, which puts
  // the ratio under 1000 on both windows (168h/0.24h on the week, 5h/0.0072h on the session). Three
  // digits, never four, which is why `pct` is rounded below. The figure is the shorter piece either
  // way: "wall ~6d23h" and "5h wall ~4h" are the longest it has.
  //
  // So 92px holds the worst line this file can produce with 14px to spare, and the repo's own
  // narrow-stress width is the one that matters rather than any floor named here: 250 is what
  // docs/game-panels.md promises not to break, and 170 is what styles.js and the shot tool already
  // stress. Below about 158 the second piece wraps to two rows, which is the right way for this to
  // fail: it stays readable, where an ellipsis would render "was 697x too f...".
  //
  // HOW THAT WAS MEASURED, because the obvious way is wrong and said 70px here until 1.51.0.
  // `tools/shoot-panels.mjs --width` answers `document.body.clientWidth`, and applyResponsive()
  // stopped reading it in 1.32.0 and reads `window.innerWidth` instead (webview.js, respWidth), so
  // every narrow capture laid itself out as the ~500px Chrome window it really was: the 70px was
  // real, but it was a 351px-and-up layout squeezed into a 250px box, not the 250px layout. The
  // harness answers both reads as of 1.51.0, and it will draw the worst line on demand, so
  // `--wall 1,697,frozen --width 170 --probe '#w_sub,.wq'` reproduces the row that decides.
  //
  // ---------------------------------------------------------------------------------------------
  // THE SECOND PIECE IS THE ONE THAT CAN BE ACTED ON
  // ---------------------------------------------------------------------------------------------
  // The figure alone does not say what to do, and two accounts that read the same cannot be told
  // apart by it: "wall ~18h" with three days of window left is a quarter of the pace this reader
  // can afford, and "wall ~60h" with the same three days is a tenth off. The number that separates
  // them is the reset countdown. From 1.50.0 to 1.52.0 the wall took that countdown's seat and the
  // reader could not see it at all; since 1.53.0 the countdown keeps its row and the wall is drawn
  // under it (webview.js, paintWeeklySub), because the owner said the week's time left had been
  // buried by the wall.
  //
  //     allowed = (100 - pct) / (reset - now)       the pace that just reaches the reset
  //     factor  = measured rate / allowed           = (reset - now) / ms, which is the two
  //                                                   countdowns divided, nothing new read
  //
  // SO THE SECOND PIECE IS THAT RATIO AND NOT A RESTATED CONDITION. "4x too fast" carries the
  // condition the old "at this pace" spelled out, because a pace can only be too fast for something
  // and the only thing on the line is the window. With the countdown back on the row above it, the
  // ratio is still kept: it is the division already done, where two countdowns side by side leave
  // the reader to do it. On a WEEKLY wall "4x" is what the reader would get if they did; on a
  // session wall ("5h wall ~2h") it is not, because the countdown above it is always the week's
  // (it is the weekly bar) and the session's own countdown is under the ring.
  //
  // Note the factor cannot be <= 1 here: a wall exists exactly when the rate exceeds what the
  // window allows (left/rate < reset-now rearranges to rate > left/(reset-now)), so this is not a
  // reading that sometimes reports "you are fine". That it is one sentence and not two is the same
  // refusal as the header's last section.
  //
  // THE TENSE CARRIES THE FREEZE. "was 4x too fast" is the old "at your last pace": the comparison
  // is the measured one either way, and what IDLE_FACTOR decides is only whether the claim is being
  // made about now. A present tense on a reader who stopped an hour ago is the one plainly false
  // thing this file could say.
  //
  // AND THIS PIECE IS A FUNCTION OF THE PRESENT MOMENT, WHICH THE FIRST ONE IS NOT. That reads like
  // a contradiction of the pace section above and is not one: the FIGURE may not move while the
  // reader rests, because nothing was spent, and the RATIO must, because what the window can still
  // afford grows as the window drains unspent. Resting an idle evening walks it down 1.8x, 1.6x,
  // 1.5x, 1.3x and out, at 0.1 per ms/10 of elapsed time, which is 2.8 hours apiece on a 28-hour
  // wall: monotone, slow, and in the direction the reader earned. The two pieces then say, together,
  // "you have spent nothing, and the pace you stopped at is becoming affordable".
  //
  // IT CANNOT PRINT "1.0x", which is what the rounding up is for (overBy): the ratio reaches 1 only
  // where the wall lands exactly on the reset, and one tick later there is no wall and no line at
  // all, so the last thing the line ever says is "1.1x too fast" and then it is gone.
  //
  // AND ON ITS OWN IT CAN ONLY FALL, which is the part that keeps this from being the wobble the
  // pace section refuses. For the ratio to WORSEN, `pct` has to rise; and a rise re-measures the
  // pace, so the figure moves in the same reading. There is no state where the figure sits still
  // and the ratio quietly gets worse: between two readings this is monotone down, and a reader who
  // walks away and comes back finds the sentence either gentler or gone.
  //
  // "x" IS U+00D7 AND IT IS NOT A NEW WORDING. The panel already counts in multiples with that
  // character: the burn-rate banner says "2.5x avg" (webview.js) and a parallel run is badged "x3".
  const over = overBy(best.reset - t, best.ms);
  // NO RATIO, NO SENTENCE. The call above cannot fail from here (overBy says why), and the branch
  // is a `return null` rather than a second wording for the reason the last section of the header
  // gives: refusing is this file's ordinary answer and the panel already draws nothing for it,
  // while a spare wording is a line nobody has read since the day it was written. The wording
  // 1.50.0 shipped did sit here for exactly one review, and a copy of it had already bred into the
  // shot tool by the time that review ran
  if (!over) return null;
  const figure = 'wall ' + approx(best.ms);
  const pace = (frozen ? 'was ' : '') + over + '× too fast';
  const bar = best.bar + figure;
  return {
    win: best.win,
    hours: Math.round(best.ms / HOUR),
    frozen,
    near: best.tag + figure,    // the figure for the PANEL, under the bar that already says Weekly
    pace,                       // the ratio. The panel's second line
    bar,                        // the figure for the STATUS BAR, which names its window either way
    // The two joined, for the status bar's TOOLTIP and not for the bar itself: that line is shared
    // with every other extension's and joins its own segments with " · ", so a bare multiple
    // dropped in there reads as a multiple of whichever percentage lands beside it
    text: bar + ' · ' + pace
  };
}

// ONE WINDOW'S SERIES, AS PAIRS, or null when the series kept here is not that window's.
//
// WHY THIS IS A REAL EXPORT AND NOT A REACH THROUGH `_internal`. recap.js reads it in PRODUCTION:
// when a weekly reset is first seen it has to copy the finished window's rise out of here before
// observe() runs, because take() throws the whole series away the moment the reset moment changes
// and that curve then does not exist anywhere, ever again. That is a reader of this file, not a test
// looking in, and the same judgment weekly.js's costOf export is written under.
//
// IT TAKES THE WINDOW IT WANTS AND GETS NULL IF THAT IS NOT WHAT IS STORED, so the one-hour drift
// between two readings of the same reset moment (SAME_WINDOW_MS) stays inside this file. A caller
// comparing reset moments itself would be the second place that tolerance is written down.
//
// PAIRS RATHER THAN ROWS, for two reasons that happen to agree: it is the shape the only reader
// stores (`[[p, at], ...]`, which is about 40% less JSON than `{p, at}` objects), and building them
// copies, so no caller can hold a reference into the live series and watch it change underneath.
function curve(key, resetMs) {
  const st = state[key];
  // `Number.isFinite`, which does not coerce: through the global isFinite a reset moment of null
  // reads as the epoch, and then the answer would be null for the wrong reason
  if (!st || !Number.isFinite(resetMs) || !sameWindow(st.r, resetMs)) return null;
  return st.rows.map((r) => [r.p, r.at]);
}

module.exports = {
  init, observe, wall, curve,
  // exposed for tests
  _internal: {
    SPAN_FRACTION, SPAN_PTS, IDLE_FACTOR, MAX_ROWS, WINDOWS, spanOf, approx, overBy, take, sane,
    paceOf: (key, resetMs) => {
      const w = WINDOWS.filter((x) => x.key === key)[0];
      return w ? paceOf(w, resetMs) : null;
    },
    rows: (key) => (state[key] ? state[key].rows.slice() : null),
    reset: () => { state = blank(); }
  }
};
