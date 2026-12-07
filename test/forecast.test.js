// When the wall arrives: the pace window, the two limits, and every way of saying nothing.
// node's assert only. Run: node test/forecast.test.js
// Nothing on disk is read; the store is a pair of closures.
'use strict';
const assert = require('assert/strict');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const forecast = require(path.join(ROOT, 'forecast.js'));
const F = forecast._internal;

const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
// The two pace windows, taken from the module rather than retyped: a seventh of each limit
const WK_SPAN = F.spanOf(F.WINDOWS.filter((w) => w.key === 'seven_day')[0]);
const FH_SPAN = F.spanOf(F.WINDOWS.filter((w) => w.key === 'five_hour')[0]);

// A clock with a fixed origin, so an assertion names a moment rather than whenever it ran
const T0 = 1800000000000;
const resetS = (ms) => Math.floor(ms / 1000);

function fresh() { forecast.init(null); F.reset(); }

// One window's reading, in the shape extension.js's usageCache has
function wk(pct, resetMs) { return { seven_day: { used_percentage: pct, resets_at: resetS(resetMs) } }; }
function fh(pct, resetMs) { return { five_hour: { used_percentage: pct, resets_at: resetS(resetMs) } }; }

// Feed `points` percentage points, one every `perPoint`, polled at the cadence the real extension
// runs at. Returns { t, pct }: the moment of the last reading, which is also the moment of the
// last rise, and the percentage it left the account on. Both, because a fixture that retyped the
// arithmetic got the percentage wrong in six places at once
function climb(shape, startPct, startAt, points, perPoint, resetMs, poll) {
  const step = poll || 2 * MIN;
  let t = startAt, pct = startPct;
  forecast.observe(shape(pct, resetMs), t);
  for (let i = 0; i < points; i++) {
    const until = t + perPoint;
    while (t + step < until) { t += step; forecast.observe(shape(pct, resetMs), t); }
    t = until; pct += 1;
    forecast.observe(shape(pct, resetMs), t);
  }
  return { t, pct };
}

// ---------------------------------------------------------------------------------------------
// 1. nothing to say
// ---------------------------------------------------------------------------------------------
test('a freshly installed extension says nothing at all', () => {
  fresh();
  const reset = T0 + 2 * DAY;
  assert.equal(forecast.wall(wk(50, reset), T0), null, 'no readings yet');
  forecast.observe(wk(50, reset), T0);
  assert.equal(forecast.wall(wk(50, reset), T0), null, 'one reading is not a pace');
  assert.equal(forecast.wall(null, T0), null);
  assert.equal(forecast.wall({ five_hour: null, seven_day: null }, T0), null);
});

test('a series younger than the pace window has no pace, however much it has gained', () => {
  fresh();
  const reset = T0 + 2 * DAY;
  assert.equal(WK_SPAN, DAY, 'a seventh of the week is its own day');
  // twelve points in six hours: plenty of gain, but no reading from a day ago to measure against
  let c = climb(wk, 40, T0, 12, 30 * MIN, reset);
  assert.equal(F.rows('seven_day').length, 13, 'the readings are all there');
  assert.equal(F.paceOf('seven_day', reset), null, 'and still no pace: the window is not covered');
  assert.equal(forecast.wall(wk(c.pct, reset), c.t), null);
  // the series reaches back a day, and the same shape of climb now answers
  fresh();
  c = climb(wk, 40, T0, 24, 60 * MIN, reset);
  assert.ok(F.paceOf('seven_day', reset), 'a day of readings: a pace');
});

test('three points of gain is still not enough: the span is four', () => {
  fresh();
  const reset = T0 + 3 * DAY;
  assert.equal(F.SPAN_PTS, 4);
  // a day of readings that move nothing, so the series reaches back past the floor...
  let t = T0, pct = 50;
  forecast.observe(wk(pct, reset), t);
  for (let i = 1; i <= 24; i++) { t += HOUR; forecast.observe(wk(pct, reset), t); }
  assert.equal(F.rows('seven_day').length, 1, 'a day of standing still is one row');
  assert.equal(F.paceOf('seven_day', reset), null, 'and no pace at all');
  // ...and then three points, an hour apart
  for (let i = 0; i < 3; i++) { t += HOUR; pct += 1; forecast.observe(wk(pct, reset), t); }
  assert.equal(pct, 53);
  assert.equal(F.paceOf('seven_day', reset), null, 'three points: still no pace');
  // the fourth lands and the same series answers
  t += HOUR; pct += 1;
  forecast.observe(wk(pct, reset), t);
  const pace = F.paceOf('seven_day', reset);
  assert.ok(pace, 'four points: a pace');
  assert.equal(pace.gain, 4);
  assert.equal(pace.span, 28 * HOUR, 'measured against the oldest reading past the floor, which is real');
  assert.ok(pace.span >= WK_SPAN, 'and the floor is what it may not go under');
});

test('a limit that is already full has nothing to forecast', () => {
  fresh();
  const reset = T0 + 2 * DAY;
  const c = climb(wk, 76, T0, 24, 60 * MIN, reset);
  assert.equal(c.pct, 100, 'the fixture really does fill it');
  assert.ok(F.paceOf('seven_day', reset), 'the pace is there');
  assert.equal(forecast.wall(wk(c.pct, reset), c.t), null, '100% is the bar\'s business, not a forecast');
});

test('a reading with no reset moment, or one already past, is not forecast', () => {
  fresh();
  const reset = T0 + 3 * DAY;
  const c = climb(wk, 50, T0, 24, 60 * MIN, reset);
  assert.ok(forecast.wall(wk(c.pct, reset), c.t), 'the control: this one does speak');
  assert.equal(forecast.wall({ seven_day: { used_percentage: c.pct, resets_at: 0 } }, c.t), null);
  assert.equal(forecast.wall(wk(c.pct, reset), reset + MIN), null, 'the window is over');
});

// ---------------------------------------------------------------------------------------------
// 2. the wall, and the window that reopens first
// ---------------------------------------------------------------------------------------------
test('the wall is only spoken of when it lands before the window reopens', () => {
  fresh();
  // a point every two hours is 12 %/day, so the 38 points left need a little over three days
  const reset = T0 + 5 * DAY;
  const c = climb(wk, 50, T0, 36, 2 * HOUR, reset);
  assert.equal(c.pct, 86);
  const w = forecast.wall(wk(c.pct, reset), c.t);
  assert.ok(w, 'a wall 28h out, inside a window with 48h still to run');
  assert.equal(w.win, 'weekly');
  assert.equal(w.near, 'wall ~1d4h', w.near);
  // 48 hours of window left over a wall 28 hours out: the pace is 1.71 times what the week can
  // still afford, rounded UP to a tenth so that nothing near 1 ever prints as "on budget"
  assert.equal(w.pace, '1.8× too fast', w.pace);
  // THE SEAT, MEASURED IN THE PRODUCT'S OWN NARROW LAYOUT: 92px at the 170px sidebar this repo
  // stress-tests, where the longest form this file can produce takes 78px. That form is
  // "was 697x too fast" and not this test's own sentence: the ratio runs to three digits, which
  // is bounded by `pct` being a whole number (forecast.js, both the seat and the rounding in
  // `wall`). The budget is per PIECE and not per sentence, which is why there are two of them
  const LONGEST = 'was 697× too fast';
  assert.equal(LONGEST.length, 17);
  assert.ok(w.near.length <= LONGEST.length, 'the figure fits the narrowest seat: ' + w.near);
  assert.ok(w.pace.length <= LONGEST.length, 'and so does the ratio: ' + w.pace);
  // THE CEILING IS THE THING TO PIN, because the assertion above passes by coincidence otherwise:
  // a four-digit ratio would be 18 characters and would overflow the seat the two lines above are
  // checking against. Four digits needs less than a whole point left, which `wall` now rounds away
  assert.equal(F.overBy(168 * HOUR, 0.24 * HOUR).length, 3, 'the fastest believable week: three digits');
  assert.equal(F.overBy(5 * HOUR, 0.0072 * HOUR).length, 3, 'and the fastest believable session');
  // THE PANEL'S FIGURE AND THE STATUS BAR'S ARE NOT THE SAME STRING. The panel's line sits under
  // the bar that says Weekly, so naming the week there would be the second time; the status bar
  // has nothing above it and carries both windows, so there the week is named or the figure reads
  // as whichever percentage sits beside it. The tooltip is the bar's, so it is named too
  assert.equal(w.bar, 'wk wall ~1d4h', w.bar);
  // The tooltip joins them with the separator the status bar already joins its own segments with,
  // because a multiple with nothing between it and a percentage reads as that percentage's
  assert.equal(w.text, 'wk wall ~1d4h · 1.8× too fast', w.text);

  // the same pace and the same percentage, but the window reopens in twelve hours
  fresh();
  const near = T0 + 3 * DAY + 12 * HOUR;
  const c2 = climb(wk, 50, T0, 36, 2 * HOUR, near);
  assert.ok(F.paceOf('seven_day', near), 'the pace is measured either way');
  assert.equal(forecast.wall(wk(c2.pct, near), c2.t), null, 'the window reopens first: no wall, no line');
});

test('the nearer of the two windows is the one reported, and only it', () => {
  fresh();
  const wkReset = T0 + 5 * DAY;
  assert.ok(FH_SPAN < HOUR, 'a seventh of five hours: ' + (FH_SPAN / MIN).toFixed(1) + 'min');
  // THE WEEK FIRST, and on an account with no session window: three days of a point every two
  // hours, which is 12 %/day, so from 86% the week needs 28 hours and its window has 47 left
  const c = climb(wk, 50, T0, 36, 2 * HOUR, wkReset);
  const wkOnly = forecast.wall(wk(c.pct, wkReset), c.t);
  assert.ok(wkOnly && wkOnly.win === 'weekly', 'to begin with only the week has anything to say');

  // ...AND THEN A SESSION WINDOW OPENS and is hammered for an hour at the poll's real cadence.
  // 30 points in an hour is 30 %/h, so from 30% it fills in a little over two hours and its own
  // window has four left. Two walls on the screen at once, and the session's is the nearer
  let t = c.t, fhPct = 0;
  const fhReset = c.t + 5 * HOUR;
  const both = () => ({
    five_hour: { used_percentage: fhPct, resets_at: resetS(fhReset) },
    seven_day: { used_percentage: c.pct, resets_at: resetS(wkReset) }
  });
  forecast.observe(both(), t);
  for (let i = 1; i <= 30; i++) { t += 2 * MIN; fhPct += 1; forecast.observe(both(), t); }
  const w = forecast.wall(both(), t);
  assert.ok(w, 'both limits have a pace now');
  assert.ok(F.paceOf('seven_day', wkReset) && F.paceOf('five_hour', fhReset), 'really both');
  assert.equal(w.win, 'session', 'the session fills within its window; the week takes another day');
  assert.match(w.near, /^5h wall ~/, w.near);
  assert.ok(w.near.length <= 12, 'and it still fits the seat: ' + w.near);
  assert.ok(w.text.indexOf('weekly') < 0, 'one wall is named, not two: ' + w.text);
});

test('the OTHER window can be the nearer one, so the list order decides nothing', () => {
  // The mirror of the test above, and it has to exist: the session is listed first, so a module
  // that took whichever it found first would pass that one and fail this one.
  fresh();
  // THE WEEK, ALMOST FULL AND STILL CLIMBING: 48 points over a day is 2 %/h, so the 2 points left
  // are an hour away, and its own window has four days to run
  const wkReset = T0 + 5 * DAY;
  const c = climb(wk, 50, T0, 48, 30 * MIN, wkReset);
  assert.equal(c.pct, 98);
  // A SESSION WINDOW OPENS and fills fast, but from nothing: 25 points in 50 minutes is 30 %/h,
  // which still leaves it two and a half hours out, inside a window with four hours left
  let t = c.t, fhPct = 0;
  const fhReset = c.t + 5 * HOUR;
  const both = () => ({
    five_hour: { used_percentage: fhPct, resets_at: resetS(fhReset) },
    seven_day: { used_percentage: c.pct, resets_at: resetS(wkReset) }
  });
  forecast.observe(both(), t);
  for (let i = 1; i <= 25; i++) { t += 2 * MIN; fhPct += 1; forecast.observe(both(), t); }
  const sess = F.paceOf('five_hour', fhReset);
  assert.ok(sess, 'the session has a pace of its own');
  const sessMs = (100 - fhPct) / sess.rate;
  assert.ok(t + sessMs < fhReset, 'and a wall of its own, inside its window: ~'
    + (sessMs / HOUR).toFixed(1) + 'h');
  const w = forecast.wall(both(), t);
  assert.ok(w, 'both windows have something to say');
  assert.equal(w.win, 'weekly', 'and the week is the nearer of the two: ~'
    + (sessMs / HOUR).toFixed(1) + 'h for the session');
  assert.equal(w.near, 'wall ~1h', w.near);
  assert.ok(w.near.indexOf('5h') < 0, 'the week is not labelled: the bar above it already is');
});

test('a wall that lands exactly on the reset is the reset, not a wall', () => {
  // The only place in the file where a boundary is a judgement rather than an arithmetic accident,
  // so it is pinned from both sides. The numbers are chosen to divide exactly: 48 points over a
  // day, 2 points left, so the wall is one hour out to the millisecond
  const HIT = T0 + 25 * HOUR;
  fresh();
  const c = climb(wk, 50, T0, 48, 30 * MIN, HIT);
  assert.equal(c.t, T0 + DAY);
  assert.equal(c.pct, 98);
  assert.equal(forecast.wall(wk(c.pct, HIT), c.t), null, 'the wall and the reset are the same moment');

  fresh();
  const LATE = HIT + 1000;                  // one second later, which is the finest resets_at gets
  const c2 = climb(wk, 50, T0, 48, 30 * MIN, LATE);
  const w = forecast.wall(wk(c2.pct, LATE), c2.t);
  assert.ok(w, 'one second of window past it and the wall is real');
  assert.equal(w.near, 'wall ~1h', w.near);
});

test('an account with no five-hour window falls through to the week with no branch of its own', () => {
  fresh();
  const reset = T0 + 5 * DAY;
  const shape = (pct, r) => ({ five_hour: null, seven_day: { used_percentage: pct, resets_at: resetS(r) } });
  const c = climb(shape, 50, T0, 36, 2 * HOUR, reset);
  assert.equal(F.rows('five_hour'), null, 'a null window leaves no series behind');
  const w = forecast.wall(shape(c.pct, reset), c.t);
  assert.ok(w && w.win === 'weekly', JSON.stringify(w));
});

// ---------------------------------------------------------------------------------------------
// 3. the freeze
// ---------------------------------------------------------------------------------------------
test('resting does not drain the pace towards zero', () => {
  fresh();
  const reset = T0 + 5 * DAY;
  const c = climb(wk, 50, T0, 36, 2 * HOUR, reset);
  const was = F.paceOf('seven_day', reset).rate;
  const atWork = forecast.wall(wk(c.pct, reset), c.t);
  assert.ok(atWork && !atWork.frozen, 'while it is still moving: this pace');
  assert.match(atWork.text, /· 1\.8× too fast$/, atWork.text);

  // twelve hours of polling with nothing happening: 360 readings, not one of them a rise
  let rest = c.t;
  for (let i = 0; i < 360; i++) { rest += 2 * MIN; forecast.observe(wk(c.pct, reset), rest); }
  assert.equal(F.paceOf('seven_day', reset).rate, was, 'the pace is the same number, exactly');
  const after = forecast.wall(wk(c.pct, reset), rest);
  assert.ok(after, 'and the sentence is still there');
  assert.equal(after.hours, atWork.hours, 'with the same answer in it');
  assert.ok(after.frozen, 'but it no longer claims to be the current pace');
  assert.match(after.text, /· was /, after.text);
  // THE RATIO MOVED AND THE FIGURE DID NOT, and both of those are right: nothing was spent, so the
  // wall is still 28 hours out, while the window drained twelve hours closer to a reset that will
  // arrive with the limit unspent, so the pace this reader stopped at is less excessive than it
  // was. 36 hours of window over the same 28 hour wall is 1.29, which rounds up to 1.3
  assert.equal(after.pace, 'was 1.3× too fast', after.pace);
  assert.ok(after.pace.length <= 17, 'the longest form still fits the seat: ' + after.pace);
});

test('the ratio walks down while the reader rests, and is gone before it can say 1.0', () => {
  const H = HOUR;
  // A WALL 28 HOURS OUT, read against a window that is draining. Not the module's own series:
  // overBy is the whole of this and takes the two clocks, which is what keeps it checkable
  assert.equal(F.overBy(48 * H, 28 * H), '1.8');
  assert.equal(F.overBy(40 * H, 28 * H), '1.5');
  assert.equal(F.overBy(32 * H, 28 * H), '1.2');
  assert.equal(F.overBy(28.5 * H, 28 * H), '1.1', 'a hair over 1 is not "on budget"');
  // and one tick past equal there is no wall at all, which `wall` refuses before this is reached
  assert.equal(F.overBy(28 * H, 28 * H), '1.0', 'the only way to reach 1.0 is to be handed it');

  // ROUNDED UP TO A TENTH UNDER 2, TO A WHOLE NUMBER FROM THERE, and the test is made after the
  // rounding so that 1.91 and 1.96 agree
  assert.equal(F.overBy(1.9 * H, 1 * H), '1.9');
  assert.equal(F.overBy(1.91 * H, 1 * H), '2');
  assert.equal(F.overBy(1.96 * H, 1 * H), '2');
  assert.equal(F.overBy(11.6 * H, 1 * H), '12', 'nobody acts on the tenth at twelve times over');
  assert.equal(F.overBy(28 * H, 1 * H), '28', 'and there is no cap: the seat has room for three');

  // AND FROM 2 UP IT ROUNDS, WHICH MEANS IT CAN SAY LESS THAN THE TRUTH. Pinned on purpose, with
  // its own name, because the paragraph in forecast.js about rounding UP is about 1.x only and a
  // reader who carried that promise up here would find these two and call them bugs. They are the
  // trade: the reading that must not look safe is the one near 1, and 2.4 against 2 does not
  // change what anybody does about it
  assert.equal(F.overBy(2.04 * H, 1 * H), '2', 'understated by 2%');
  assert.equal(F.overBy(2.4 * H, 1 * H), '2', 'understated by 17%, and "halve it" either way');
  assert.equal(F.overBy(11.4 * H, 1 * H), '11', 'understated by 3.5%');

  // IT WILL NOT HELP WRITE A SENTENCE WITH A HOLE IN IT. `wall` cannot hand it any of these
  assert.equal(F.overBy(48 * H, 0), null);
  assert.equal(F.overBy(NaN, 28 * H), null);
  assert.equal(F.overBy(Infinity, 28 * H), null);
});

test('the wording turns over at twice the measured time per point, not at a fixed clock', () => {
  fresh();
  const reset = T0 + 5 * DAY;
  assert.equal(F.IDLE_FACTOR, 2);
  // 12 points in the last day, so a point is two hours and "this pace" holds for four of them
  const c = climb(wk, 50, T0, 36, 2 * HOUR, reset);
  assert.equal(F.paceOf('seven_day', reset).gain, 12);
  assert.equal(forecast.wall(wk(c.pct, reset), c.t + 3 * HOUR).frozen, false, '3h < 2 x 2h');
  assert.equal(forecast.wall(wk(c.pct, reset), c.t + 5 * HOUR).frozen, true, '5h > 2 x 2h');

  // a series that was going four times as fast reads the other way at the same two moments
  fresh();
  const c2 = climb(wk, 2, T0, 48, 30 * MIN, reset);
  assert.equal(F.paceOf('seven_day', reset).gain, 48, 'a point every half hour');
  assert.equal(forecast.wall(wk(c2.pct, reset), c2.t + 3 * HOUR).frozen, true, '3h > 2 x 30min');
});

// ---------------------------------------------------------------------------------------------
// 4. the figure does not wobble
// ---------------------------------------------------------------------------------------------
test('the span has a floor under it, so a burst cannot halve the figure', () => {
  // THE REGRESSION THIS IS FOR. The first version of this walked back only as far as it needed to
  // find four points and divided by how far that was. The span then slid, and not smoothly: when
  // the oldest point it needed aged out, the span could halve between two readings minutes apart.
  // Replayed over this reader's real stored series the sentence went from "~59h" to "~19h" in ten
  // minutes. A burst after a quiet stretch is that shape, so it is the shape fed here, and what
  // holds it is that `base` may not be newer than a seventh of the window.
  fresh();
  const reset = T0 + 6 * DAY;
  // a day and a half at a point an hour, so the window is covered and the pace is settled
  const c = climb(wk, 10, T0, 36, HOUR, reset);
  let t = c.t;
  const steady = forecast.wall(wk(c.pct, reset), c.t);
  assert.ok(steady, 'the control');
  // ...and then eight points in forty minutes, which is twelve times that pace
  const seen = [steady.hours];
  let pct = c.pct;
  for (let i = 0; i < 8; i++) {
    t += 5 * MIN; pct += 1;
    forecast.observe(wk(pct, reset), t);
    const w = forecast.wall(wk(pct, reset), t);
    assert.ok(w, 'it keeps answering through the burst');
    seen.push(w.hours);
  }
  // each step is one integer point out of the gain over the span, so the figure may not jump by a
  // factor however hot the burst is
  for (let i = 1; i < seen.length; i++) {
    const rel = Math.abs(seen[i] - seen[i - 1]) / seen[i - 1];
    assert.ok(rel < 0.2, 'step ' + i + ': ' + seen[i - 1] + 'h -> ' + seen[i] + 'h (' + (rel * 100).toFixed(0) + '%)');
  }
  assert.ok(seen[seen.length - 1] < seen[0], 'and the burst does bring the wall nearer: ' + seen.join(' '));
});

// ---------------------------------------------------------------------------------------------
// 5. what the series may not do
// ---------------------------------------------------------------------------------------------
test('a stretch nobody was watching is averaged over, not attributed to one poll', () => {
  // The shape a laptop lid makes every night: readings stop, and when they come back the account
  // has moved. The point that arrived in the gap is dated when it was SEEN, and `base` is a
  // reading from a day before that, so the gain is priced over the whole span including the night
  // rather than over the two minutes since the machine woke
  fresh();
  const reset = T0 + 6 * DAY;
  const c = climb(wk, 10, T0, 36, HOUR, reset);
  const honest = F.paceOf('seven_day', reset).rate;
  const t = c.t + 9 * HOUR;
  forecast.observe(wk(c.pct + 4, reset), t); // four points appeared while nobody was looking
  const after = F.paceOf('seven_day', reset);
  assert.ok(after, 'the series still answers');
  assert.ok(after.rate < honest, 'and the night it slept through made the pace SLOWER, not faster: '
    + (honest * HOUR).toFixed(2) + ' -> ' + (after.rate * HOUR).toFixed(2) + ' %/h');
  assert.ok(after.span >= WK_SPAN, 'because the span may not go under the floor: ' + (after.span / HOUR).toFixed(1) + 'h');
});

test('a reset starts the series again; a percentage that falls inside one window does too', () => {
  fresh();
  const reset = T0 + 2 * HOUR;
  let t = climb(fh, 50, T0, 6, 10 * MIN, reset).t;
  assert.ok(F.paceOf('five_hour', reset), 'the control');
  // the window rolls: a new reset moment and the percentage back at zero
  const next = reset + 5 * HOUR;
  t += 5 * MIN;
  forecast.observe(fh(0, next), t);
  assert.equal(F.rows('five_hour').length, 1, 'one row, about the new window');
  assert.equal(F.paceOf('five_hour', next), null);
  // and a fall with no new reset, which is a series this file cannot name
  fresh();
  t = climb(wk, 50, T0, 24, HOUR, reset + DAY).t;
  forecast.observe(wk(20, reset + DAY), t + 2 * MIN);
  assert.equal(F.rows('seven_day').length, 1);
});

test('a window that rolled while nobody was looking is a new window, not a continued climb', () => {
  // THE ROLL THE FALLING PERCENTAGE DOES NOT CATCH. A five-hour window closes at 16% and the
  // machine is off for four hours; the window it comes back to is a different one and already at
  // 35%. The percentage went UP, so nothing about the reading itself says a reset happened. Only
  // the reset moment does, and stitching the two together would read a whole fresh window's fill
  // as one poll's worth of work
  fresh();
  const first = T0 + 2 * HOUR;
  let t = climb(fh, 10, T0, 6, 10 * MIN, first).t;
  assert.ok(F.rows('five_hour').length === 7);
  const rolled = first + 5 * HOUR;
  t = first + 4 * HOUR;
  forecast.observe(fh(35, rolled), t);
  assert.equal(F.rows('five_hour').length, 1, 'one row, about the window that is open now');
  assert.equal(F.rows('five_hour')[0].p, 35);
  assert.equal(F.paceOf('five_hour', rolled), null, 'and no pace until a span of it is watched');
  assert.equal(forecast.wall(fh(35, rolled), t), null);
});

test('a reset moment that drifts by a second is the same window', () => {
  fresh();
  const reset = T0 + 5 * DAY;
  let t = T0, pct = 50;
  const jitter = (i) => resetS(reset) - (i % 2);   // ...399 and ...400, as the real endpoint answers
  forecast.observe({ seven_day: { used_percentage: pct, resets_at: jitter(0) } }, t);
  for (let i = 1; i <= 36; i++) {
    t += 2 * HOUR; pct += 1;
    forecast.observe({ seven_day: { used_percentage: pct, resets_at: jitter(i) } }, t);
  }
  assert.equal(F.rows('seven_day').length, 37, 'one series, not eighteen');
  assert.ok(F.paceOf('seven_day', reset), 'and it still has a pace');
});

// ---------------------------------------------------------------------------------------------
// 6. the shape of the answer
// ---------------------------------------------------------------------------------------------
test('the answer is hours, and never pretends to be minutes', () => {
  assert.equal(F.approx(20 * MIN), '<1h');
  assert.equal(F.approx(59 * MIN), '~1h');
  assert.equal(F.approx(3 * HOUR + 10 * MIN), '~3h');
  assert.equal(F.approx(23 * HOUR), '~23h');
  assert.equal(F.approx(25 * HOUR), '~1d1h');
  assert.equal(F.approx(48 * HOUR), '~2d');
  // every form carries a hedge and none of them prints a minute, and the longest the week can
  // ever produce still fits the seat
  for (const ms of [20 * MIN, 3 * HOUR, 25 * HOUR, 50 * HOUR, 6.9 * 24 * HOUR]) {
    assert.ok(/^[~<]/.test(F.approx(ms)), F.approx(ms));
    assert.ok(!/\d\dm|:/.test(F.approx(ms)), F.approx(ms));
    assert.ok(('5h wall ' + F.approx(ms)).length <= 14, F.approx(ms));
  }
});

test('the store is rebuilt rather than trusted', () => {
  fresh();
  const reset = T0 + 5 * DAY;
  let saved = null;
  forecast.init({ load: () => null, save: (v) => { saved = v; } });
  const c = climb(wk, 50, T0, 36, 2 * HOUR, reset);
  assert.ok(saved && saved.seven_day && saved.seven_day.rows.length === 37, JSON.stringify(saved && saved.seven_day && saved.seven_day.rows.length));
  // a reload comes back with the pace already earned, which is why it is persisted at all: a day
  // of readings is a day of waiting if it is thrown away on every window reload
  const w1 = forecast.wall(wk(c.pct, reset), c.t);
  assert.ok(w1);
  forecast.init({ load: () => JSON.parse(JSON.stringify(saved)), save: () => {} });
  assert.deepEqual(forecast.wall(wk(c.pct, reset), c.t), w1, 'the same answer after a reload');
  // and the ways a stored series can be wrong
  assert.deepEqual(F.sane(null), {});
  assert.deepEqual(F.sane({ seven_day: { r: 1, lastT: 2, rows: [] } }), {});
  assert.deepEqual(F.sane({ seven_day: { r: 1, lastT: 2, rows: [{ p: 5, at: 1 }, { p: 3, at: 2 }] } }), {},
    'a series that falls is not a series this file wrote');
  assert.deepEqual(F.sane({ seven_day: { r: 1, lastT: 2, rows: [{ p: 5, at: 9 }, { p: 6, at: 1 }] } }), {},
    'nor one whose clock runs backwards');
  assert.deepEqual(F.sane({ seven_day: { r: 1, lastT: 2, rows: [{ p: 'x', at: 1 }] } }), {});
  assert.deepEqual(F.sane({ seven_day: { r: 'x', lastT: 2, rows: [{ p: 5, at: 1 }] } }), {});
  assert.deepEqual(F.sane({ seven_day: { r: 1, rows: [{ p: 5, at: 1 }, { p: 6, at: 1 }] } }), {},
    'nor one whose clock stands still, because take() cannot have written that either');
  const good = F.sane({ seven_day: { r: 1, lastT: 2, rows: [{ p: 5, at: 1, junk: 'no' }] } });
  assert.deepEqual(good.seven_day.rows, [{ p: 5, at: 1 }], 'and only the two fields travel');
  assert.deepEqual(Object.keys(good.seven_day).sort(), ['r', 'rows'],
    'and `lastT` is not one of them: a second copy of "when did we last look" could disagree with '
    + 'the rows it describes, and a store claiming 1970 while holding tomorrow\'s row used to let '
    + 'the next reading in behind it');
  // A STORE FROM THE VERSION THAT KEPT lastT STILL LOADS. It is simply ignored, which is what
  // rebuilding field by field buys: the upgrade needs no migration and loses no earned pace
  const old = F.sane({ seven_day: { r: 1, lastT: 99, rows: [{ p: 5, at: 1 }, { p: 6, at: 2 }] } });
  assert.equal(old.seven_day.rows.length, 2, 'the rows survive the field going away');
});

test('the series is one row per percentage point, not one per reading', () => {
  fresh();
  const reset = T0 + 7 * DAY;
  // two days of polling every two minutes, gaining a point an hour: 1,440 readings
  const c = climb(wk, 20, T0, 48, 60 * MIN, reset);
  assert.equal(F.rows('seven_day').length, 49, 'forty-eight rises and the row it started on');
  assert.ok(c.t - T0 >= 2 * DAY);
  // 400 more readings of a percentage sawing up and down: a row is only ever added by a rise, and
  // a fall starts the series over, so nonsense cannot make this grow with the readings
  let pct = 0, tt = c.t;
  for (let i = 0; i < 400; i++) { tt += MIN; pct = (pct + 1) % 101; forecast.observe(wk(pct, reset), tt); }
  assert.ok(F.rows('seven_day').length <= 101, String(F.rows('seven_day').length));
  assert.ok(F.rows('seven_day').length <= F.MAX_ROWS, 'and the guard is above that: ' + F.MAX_ROWS);
});

// The series read from OUTSIDE this file, which recap.js does in production: it copies a finished
// window's rise out before observe() throws it away for good. What it is given has to be pairs, a
// copy, and nothing at all when the window asked for is not the window stored
test('curve: one window as pairs, a copy, and null for any other window', () => {
  fresh();
  const reset = T0 + 4 * DAY;
  const c = climb(wk, 30, T0, 6, 4 * HOUR, reset);
  const rows = F.rows('seven_day');
  const got = forecast.curve('seven_day', reset);
  assert.equal(got.length, rows.length, 'seven rises, seven pairs');
  assert.deepEqual(got, rows.map((r) => [r.p, r.at]), 'oldest first, [p, at], no objects');
  assert.deepEqual(got[got.length - 1], [c.pct, c.t]);

  // A COPY. A caller that held a reference into the live series would watch it change underneath,
  // and the one caller there is stores what it is given for eight weeks
  got[0][0] = 999;
  got.push([1, 2]);
  assert.equal(forecast.curve('seven_day', reset)[0][0], 30, 'the series is untouched');
  assert.equal(forecast.curve('seven_day', reset).length, rows.length);

  // THE WINDOW IS ASKED FOR, AND THE ONE-HOUR DRIFT STAYS IN THIS FILE: two readings of one reset
  // can differ by a second, so a caller must not have to compare reset moments itself
  assert.ok(forecast.curve('seven_day', reset + 1000), 'a second of drift is the same window');
  assert.equal(forecast.curve('seven_day', reset + 7 * DAY), null, 'another week is not this one');
  assert.equal(forecast.curve('five_hour', reset), null, 'no readings under that key at all');
  assert.equal(forecast.curve('seven_day', NaN), null);
  assert.equal(forecast.curve('seven_day', null), null, 'and null is not the epoch');
});

test('a reading that arrives out of order is dropped, not filed where it landed', () => {
  // Two readings of the real series are stamped three milliseconds apart and the tap, the poll and
  // the restored value all write through the same door, so an answer CAN arrive behind one already
  // taken. A row filed with a clock behind the row before it breaks `base`, which walks backwards
  // expecting the ages to rise
  fresh();
  const reset = T0 + 5 * DAY;
  const c = climb(wk, 50, T0, 36, 2 * HOUR, reset);
  const before = F.rows('seven_day');
  forecast.observe(wk(c.pct + 1, reset), c.t - HOUR);     // an hour old, and a point higher
  assert.deepEqual(F.rows('seven_day'), before, 'the series is untouched');
  forecast.observe(wk(c.pct, reset), c.t);                // and the same moment again
  assert.deepEqual(F.rows('seven_day'), before);
  // every row's clock still rises, which is what the walk needs
  const rows = F.rows('seven_day');
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i].at > rows[i - 1].at, 'row ' + i);
});

(async () => {
  let failed = 0;
  for (const t of tests) {
    try { await t.fn(); console.log('PASS ' + t.name); }
    catch (e) { failed++; console.log('FAIL ' + t.name + '\n  ' + (e && e.stack || e)); }
  }
  console.log(failed ? failed + ' of ' + tests.length + ' FAILED' : 'ALL ' + tests.length + ' PASSED');
  process.exit(failed ? 1 : 0);
})();
