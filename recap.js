// THE WEEK THAT JUST ENDED, COPIED DOWN IN THE ONE INSTANT IT STILL EXISTS.
//
// WHY IT EXISTS. The panel is entirely present tense: a percentage, a countdown, a pace. The moment
// a weekly window rolls, everything the reader spent a week doing stops being readable anywhere,
// and nothing had ever written it down. This file writes it down once a week, as a letter, and
// since the page that reads one was built it composes every sentence on that page as well. The
// screen is an editor tab: letter.js is its markup, letterview.js draws the sheet, extension.js
// opens it (openLetter, sendLetter) and the sidebar's header carries the unread bubble. So the
// reading side here is not a screen's worth of logic, it is the host's half of one -- the host
// names things and the page draws them (games/README.md).
//
// THE TWO HALVES ARE WRITTEN APART, under THE READING SIDE and `the letter` below. The writing side
// was built first and ran with no reader at all, so where a decision of its own was taken on the
// grounds that nothing read the field yet, it says so and says what changed (saneLetters).
//
// ---------------------------------------------------------------------------------------------
// THE WHOLE DIFFICULTY IS ONE WORD: BEFORE
// ---------------------------------------------------------------------------------------------
// forecast.js keeps the rise of the account's percentage as one row per whole point, and its take()
// throws the entire series away the moment the reset moment changes, by design: stitching a new
// window onto an old one reads a fresh window's fill as one poll's worth of work. So the curve of a
// finished week exists only until forecast.observe() is next called with the new reading, and after
// that it does not exist anywhere, ever again. It cannot be recomputed, because it is a record of
// when the ACCOUNT's percentage arrived and this PC's transcripts do not know that.
//
// Both call sites (extension.js, processTapped and refreshUsage) therefore read:
//
//     recap.observe(usageCache, now, tier)     <- copies the finished window out
//     forecast.observe(usageCache, now)        <- and only then overwrites it
//
// THE COPY IS SYNCHRONOUS AND HAPPENS BEFORE THE FIRST `await` IN THIS FILE. The aggregation that
// follows it is asynchronous (it reads transcripts), so if the curve were fetched after that await
// the two lines would be in the right order and the data would still be gone. Everything up to and
// including the curve copy and the mark below runs in the caller's own tick.
//
// AN EMPTY CURVE IS A REFUSAL HERE, not a letter with a hole in it: a letter is permanent and
// cannot be regenerated, so the one thing that must not happen is freezing the defect into storage
// where it reads as a reader's own quiet week. The refusal is logged in the caller's tick, which is
// what lets test/host.test.js hold the order down: it drives a real reset through the real tap and
// fails if that line appears, and the letter itself (which lands a transcript scan later) is read
// field by field in test/recap.test.js instead.
//
// ---------------------------------------------------------------------------------------------
// HOW A ROLL IS NOTICED: THIS FILE'S OWN MARK, NOT SOMEBODY ELSE'S VARIABLE
// ---------------------------------------------------------------------------------------------
// The obvious source for "the window that just ended" is the previous value of extension.js's
// usageCache, and it is the wrong one: at both call sites the cache has already been overwritten by
// the time anything else runs, and a variable's lifetime ends at the next window reload anyway. So
// this file keeps its own one-line mark instead, persisted beside the letters:
//
//     { reset, p, at }      the last weekly reading it saw, and when it saw it
//
// Three things fall out of that, and they are the reasons for it. The mark survives a restart, so a
// window that rolled while VS Code was shut is still noticed on the next reading. It is also where
// `end` comes from, the right end of the curve, which is a real percentage rather than a point of
// rise. And nothing here depends on the ORDER of the two calls that already stand at those sites:
// weekly.sample is asynchronous and writes its series whenever its scan finishes, which is not a
// thing to hang a once-a-week snapshot on.
//
// IT IS NOT A SECOND COPY OF forecast.js's SERIES. That one holds rises; this one holds the last
// reading whatever it was. A week that ends on an unchanged percentage has no row in forecast for
// its last hours and this mark is exactly current.
//
// ---------------------------------------------------------------------------------------------
// THE REFUSALS
// ---------------------------------------------------------------------------------------------
// ONLY THE WEEK. `usage.five_hour` is never read, which is the whole of "five-hour windows send no
// letter": that is one line of reading rather than a branch that can be got wrong.
//
// THE FIRST READING EVER WRITES NOTHING. With no mark there is no window that ended, and a letter
// about a week this PC watched none of would be a page of zeroes claiming to be a week.
//
// AN ID ALREADY IN THE RECORD IS NOT WRITTEN AGAIN. globalState is shared by every VS Code window
// on the machine, and they all see the same reset at the same time, so the record is re-read from
// the store after the aggregation and before the append. Two windows finishing inside the same
// millisecond can still both write, which no check here can prevent (the store has no compare-and-
// set); the re-read covers the case that actually happens, which is one window finishing its scan
// seconds after another. Ids are matched with the same one-hour tolerance the rest of the codebase
// uses for a reset moment, because two readings of one reset can differ by a second and an exact
// match would let the drift write a second letter about one week.
//
// A WINDOW THAT ENDED MORE THAN weekly.KEEP_MS AGO IS NOT WRITTEN. The totals come from
// transcripts, and that is how far back they are read; past it the hours have been pruned and the
// letter would under-report without being able to say so. The number is imported rather than
// copied so the two cannot drift.
//
// A RESET THAT HAS NOT ARRIVED DID NOT END A WINDOW. A reading that reports a different reset
// moment more than an hour in the future is a limit being reconfigured, not a week finishing; the
// mark follows it (the newest reading is the truth about which window is current) and no letter is
// written about a span that is still partly ahead.
//
// ---------------------------------------------------------------------------------------------
// WHAT IT COSTS TO STORE
// ---------------------------------------------------------------------------------------------
// WRITING HERE IS A ONCE-A-WEEK EVENT, which is why none of forecast.js's warning about state.vscdb
// applies to it. VS Code keeps one row per extension and a write serialises and replaces the whole
// of it (555,843 bytes on this reader's machine, measured 2026-12-06), so a write per poll is a real
// cost and the credit ledger was reported for it. A write per weekly reset is 52 writes a year.
//
// THE MARK ADDS ONE ROW WRITE WHERE THE PERCENTAGE MOVED, AND NONE ON THE OTHER POLLS. It is a key
// of its own, so it is a whole-row rewrite of its own: a write here is not folded into forecast.js's
// write just because the two happen on one event. What bounds it is that it is persisted only where
// the WINDOW or the PERCENTAGE changed, which is the same set of events forecast.observe already
// writes on (it rounds the percentage the same way, so the two agree on what a change is). So a poll
// that moved the percentage goes from two row writes to three, and a quiet poll from one to one.
//
// MEASURED on this reader's own stored series (`weeklySamplesV1`, 2026-12-06): 2,793 readings over
// 7.92 days, which is 353 readings a day and one row write each, because weekly.sample persists on
// every one of them. The rounded percentage moved 89 times in that span, which is 11 a day, median
// 60 minutes apart and 116 at the third quartile. So this adds about 11 writes a day to about 353,
// and it is the arithmetic rather than the conclusion that is worth having right: a wrong one of
// these is what 1.49.0 was fixed for.
//
// WHAT THAT COSTS IS `end` AFTER A RESTART, and it is worth being exact about. While the window is
// live the mark is the newest poll, which is hours ahead of the last rise, and `end` pins the
// curve's right end at "and it still read 61 on Sunday morning". A roll seen in the FIRST reading
// after a restart has only the stored mark, which is the last reading the percentage moved at: the
// same moment as the curve's own last row. So the flat tail of that letter is missing and it
// under-claims how long the account was watched. It cannot be WRONG, only early, and `build` takes
// the newer of the mark and the curve's last point so the pin can never fall BEHIND the curve.
// Under-claiming coverage is the direction a letter should be wrong in; `usageCacheV1` does hold the
// true last reading and feeding it in at activation would close this, at the price of a third
// reading path (see test/host.test.js, which pins that there are two).
//
// MEASURED, on the longest letter this can make: 101 curve points (one per whole percentage point,
// which is the real ceiling) is 2,517 bytes of JSON, of which the curve is 1,911. Eight of those
// are 20,136 bytes, which is 3.62% of the 555,843 above, and a real letter adds a few hundred bytes
// of project and model names on top. test/recap.test.js builds that worst letter and bounds it, so
// the figure is held rather than remembered.
//
// 3.7% STOOD HERE, AND IT WAS THAT ARITHMETIC AGAINST A DIFFERENT ROW: 20,136 over forecast.js's
// 536KB is 3.67%, so one paragraph was quoting two measurements of one thing. The row itself moves
// -- the same key measures 500,461 bytes today, 2026-12-07, which puts the same eight letters at
// 4.02% -- so what is worth holding is the order of the figure and not the figure, and the bound in
// the test is written under every measurement of it rather than at one of them.
'use strict';

const U = require('./usage');
const weekly = require('./weekly');
const forecast = require('./forecast');

const V = 1;                      // the letter's own shape, for a reader that has to know
const MAX_LETTERS = 8;            // oldest first out
// The curve cannot be longer than the series it is copied from (forecast.js MAX_ROWS), so this is
// the belt rather than the trousers: it is here so a hand-edited or future-written forecast store
// cannot put an unbounded array into this one. Unreachable while the two numbers are equal, which
// is exactly why test/recap.test.js asserts that this one is the larger of the two rather than
// trusting a comment to notice the day forecast.js raises its own
const MAX_CURVE = 128;
// Two readings of one reset moment can differ by a second (forecast.js says where that was
// measured), so "the same window" is a tolerance and not an equality. Used for the mark and for
// matching ids; the curve lookup applies forecast.js's own copy of it, inside that file
const SAME_WINDOW_MS = 3600 * 1000;
const DAY_MS = 24 * 3600 * 1000;
// The ECMAScript time-value limit. Past it `new Date(ms).toISOString()` THROWS instead of returning
// a string, and this file names its window that way in every line it logs, so a moment further out
// than this is not a moment that can be handled: it is refused at the door instead. THERE ARE THREE
// DOORS AND THEY ALL ASK THIS, which is the point of naming the number once: saneSeen guards the
// mark in the store, readingOf guards the wire, and saneLetters guards a stored letter's own three
// moments. The third one asked only whether they were finite until 2026-12-07, and 1e20 went
// through it into label(), where `new Date(1e20).getMonth()` is NaN rather than a throw: the tab
// read "Week of undefined NaN" and the sheet's head "UNDEFINED NAN - JAN 15". Nothing real comes
// near the limit; a reset moment of 1e20 came out of a hand-edited store, and it is the same value
// that stopped the panel refreshing before saneSeen was given this test
const MAX_TIME = 8.64e15;

let letters = [];
let seen = null;
let letterStore = null;
let seenStore = null;
let logLine = null;

const DONE = Promise.resolve(false);

function log(msg) { try { if (logLine) logLine('recap: ' + msg); } catch (e) { /* a lost line */ } }

function sameWindow(aMs, bMs) { return Math.abs(aMs - bMs) < SAME_WINDOW_MS; }

// A MOMENT AS A STRING FOR THE LOG, FOR ANY NUMBER AT ALL, and it is the one line that makes the
// "never rejects" below true rather than intended. Every refusal here names its window, including
// the one inside finish()'s own catch, so a bare `new Date(ms).toISOString()` in a log line is a
// second thing that can throw in the handler for the first. The doors already refuse a moment past
// MAX_TIME; this is so the claim can be read off one function instead of inferred from two
function stamp(ms) {
  const n = Number(ms);
  return Math.abs(n) <= MAX_TIME ? new Date(n).toISOString() : String(ms);
}

// Both stores come out of globalState, which a person can hand-edit and another version of the
// extension can have written, so neither is trusted (the rule forecast.js's sane() and
// extension.js's shareMap already follow).
//
// A LETTER IS CHECKED ONLY AS DEEP AS THIS FILE READS IT, and what that is grew the day the page
// did. It was the id alone, because nothing else in a letter was looked at here and validating
// fields no reader had would have been a guess at what a screen might one day ask for. The screen
// exists now and names the week off two more fields, so the same sentence covers three: `id`,
// `from` and `to`.
//
// WHY THOSE THREE AND NOT THE WHOLE LETTER. Each is read UNCONDITIONALLY and each becomes a claim
// that cannot be qualified. A NaN id matches no week, so every reset would look new and write a
// letter a poll. `from` and `to` go to label() and span(), which are `new Date(Number(ms))`: by
// that coercion a `from` of null prints as "Week of Jan 1" in the tab, "JAN 1 - JAN 1" at the head
// of the sheet and "Jan 1" in the row of other weeks. That is a fabricated date in the first thing
// the page says, about a week nothing can name, and a letter is permanent. A letter that cannot be
// dated is worse than no letter, which is the design's own axis (it refuses a placeholder week in
// those words), so it is dropped here rather than drawn around.
//
// EVERYTHING ELSE IS READ BY SOMETHING THAT CAN BE SILENT, and checks its own fields where it
// reads them: headline, coverNote and heroPoints each answer with nothing when the value they need
// is not a number. A page that loses a sentence has lost a sentence, which is what forecast.js
// does when it has no wall to name; a page that prints a date nobody wrote has lost the record.
//
// THE MARK IS CHECKED HARDER THAN THAT, because every field of it is read and two of them are fed
// to Date. A `reset` of 1e20 passed the first version of saneSeen (it only asked whether the number
// was finite) and then threw RangeError out of snapshot()'s first line, which is BEFORE the reading
// has been handed to forecast.js and before the panel's own push: one hand-edited number stopped the
// tap from refreshing the panel at all, and stopped it again at every poll after that, because the
// bad mark stayed on disk. Refusing it here is what makes it self-healing instead: with no mark the
// next reading is a first reading, which writes a good one and costs one week's letter.
//
// AND A LETTER'S THREE MOMENTS ARE NOW CHECKED THE SAME WAY, which is the half of that rule this
// door was missing: it asked whether they were finite and not whether Date could take them, so
// 1e20 came through and label() printed it (see MAX_TIME, which has the two strings it drew). The
// three doors read the same quantity, so the two questions about a moment -- is it a number, and
// can Date take it -- are now asked in all three. The third question below is about the PAIR
// rather than about a moment, and is here for the reason given beside it.
function saneLetters(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const l of raw) {
    if (!l || typeof l !== 'object') continue;
    // `Number.isFinite`, which does not coerce: an id of null reads as the epoch through the global
    // isFinite, and a letter that claims to be about 1970 is one no week will ever match
    if (!Number.isFinite(l.id)) continue;
    // ...and the two the week is NAMED by, on the raw values for the same reason
    if (!Number.isFinite(l.from) || !Number.isFinite(l.to)) continue;
    // ...AND ALL THREE HAVE TO BE MOMENTS Date CAN TAKE. `from` and `to` are handed to new Date()
    // on every draw, by label() and span(). `id` is not: it goes to sameWindow()'s subtraction and
    // out to the page as a button's value, so it is held to this because it IS `to` in every letter
    // written here (build) and a quantity read by two standards in one file is the defect being
    // closed, not because it can print. What it buys on its own is small and real: an id past this
    // limit can never be within an hour of a reset, so such a row matches no week in held(), cannot
    // be asked for by page(), and can never be marked read -- a letter no door can address, which
    // the bubble would go on counting as unread for as long as the record held it
    if (Math.abs(l.id) > MAX_TIME || Math.abs(l.from) > MAX_TIME || Math.abs(l.to) > MAX_TIME) continue;
    // ...and a week that ends before it begins is not a week. heroOf asks exactly this of exactly
    // these two before it will draw a curve, so asking it here as well is what keeps one field
    // from being read by two standards: span() prints both ends unconditionally, and a reversed
    // range at the head of the sheet is a fabricated week rather than a sentence that can be lost
    if (!(l.to > l.from)) continue;
    out.push(l);
  }
  return out.slice(-MAX_LETTERS);
}

function saneSeen(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const reset = raw.reset, p = raw.p, at = raw.at;
  // `Number.isFinite`, which does not coerce, and on the raw values rather than on Number() of them:
  // the store round-trips through JSON and this file only ever writes numbers into it, so a string
  // or a null here is somebody else's value and not a reading of the week. (Number(null) is 0, which
  // read as a mark about the epoch and was then refused a letter by the KEEP_MS check further down:
  // right answer, four steps later, by accident.) Same rule as saneLetters' id
  if (!Number.isFinite(reset) || !Number.isFinite(p) || !Number.isFinite(at)) return null;
  // ...and the two that are moments have to be moments Date can take: see MAX_TIME
  if (Math.abs(reset) > MAX_TIME || Math.abs(at) > MAX_TIME) return null;
  return { reset, p, at };
}

function init(opts) {
  letterStore = (opts && opts.letters) || null;
  seenStore = (opts && opts.seen) || null;
  logLine = (opts && opts.log) || null;
  try { letters = saneLetters(letterStore && letterStore.load && letterStore.load()); } catch (e) { letters = []; }
  try { seen = saneSeen(seenStore && seenStore.load && seenStore.load()); } catch (e) { seen = null; }
}

// The record as the store holds it NOW, not as this window last left it: another VS Code window
// writes to the same row (see the header)
function reload() {
  try { letters = saneLetters(letterStore && letterStore.load && letterStore.load()); } catch (e) { /* keep ours */ }
}

function held(id) {
  for (const l of letters) if (sameWindow(Number(l.id), id)) return true;
  return false;
}

// ---------------------------------------------------------------------------------------------
// THE READING SIDE
// ---------------------------------------------------------------------------------------------
// There was none of this until the page existed, which was the point: a letter nobody could read
// needed no reader, and an API written for a screen that has not been drawn is a guess about what
// that screen will ask for (weekly.costOf and forecast.curve were both added the day something
// called them). The screen exists now, so this is what it asks.
//
// IT HANDS OUT COPIES AND NEVER THE ARRAY. forecast.curve copies its pairs for the same reason and
// the reason is not politeness: `letters` is this module's record of what is on disk, and a caller
// holding a live row could change the thing a later `held()` is asked about without a write ever
// happening. A letter is JSON on both sides of the store, so a JSON copy is a total one; it also
// carries a field a future version wrote and this one does not read, which a field-by-field rebuild
// would silently drop on the floor.
function clone(l) {
  try { return JSON.parse(JSON.stringify(l)); } catch (e) { return null; }
}

// EVERY SENTENCE ON THAT PAGE IS MADE HERE, and that is a rule about the product rather than about
// this file: the panel draws what it is given and works nothing out (games/README.md, and the
// casino's own floor says it in the same words). A page that compared two percentages itself would
// be the screen deciding what the week MEANT, and the one thing the letter may not do is judge.
//
// The whole of the voice is one line: a letter may describe and compare, and may not evaluate or
// advise. So every sentence below is two numbers and a preposition, there is no signature, and the
// crab does not speak -- it delivers.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// A fixed English table rather than toLocaleDateString, which the rest of the product uses for a
// TIME. A letter's date is read beside seven other dates in one row and as the tab's own title, so
// what matters is that all of them are the same shape and the same width; a viewer's locale would
// make that row's alignment a property of the machine. The product's text is English throughout
function label(ms) {
  const d = new Date(Number(ms));
  return MONTHS[d.getMonth()] + ' ' + d.getDate();
}
function span(from, to) { return (label(from) + ' - ' + label(to)).toUpperCase(); }

// THE DAY ROW'S OWN LABEL, FOR THE SAME REASON MONTHS IS HERE. It was `new Date(y, m-1, d)` and
// `getDay()` on the page until this was written, which is a date being worked out by a screen: the
// boundary rule in this product is that the host names things and the page draws them
// (games/README.md), and the argument MONTHS above makes about a viewer's locale is the same
// argument word for word -- eight of these sit in one row and a locale would make that row's
// alignment a property of the machine.
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
// A day key is YYYY-MM-DD (usage.js, localDayKey) and is read back as a LOCAL date: the key was
// made in local time, so parsing it as UTC would move the weekday by one in half the world's offsets
function dayDate(key) {
  const p = String(key == null ? '' : key).split('-');
  if (p.length !== 3) return null;
  const d = new Date(+p[0], +p[1] - 1, +p[2]);
  return isNaN(d.getTime()) ? null : d;
}

// ONE LABEL PER DAY ROW, IN ORDER, AND A REPEATED WEEKDAY CARRIES ITS DATE.
//
// A weekly window is 7 x 24h from a reset that happens at some hour of the day, so it touches EIGHT
// calendar days and the row's two ends are the same weekday: a chart labelled Sat Sun Mon Tue Wed
// Thu Fri Sat reads as though one of those columns had been drawn twice. The full date is in each
// column's own title, which is a hover and therefore not a label. So the day of the month is added
// to the repeated weekday ONLY, which is where the ambiguity is: putting it on all eight would be
// eight more figures in a row of labels to fix the one pair that needed telling apart.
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

// EVERY KIND OF TOKEN THE LETTER STORED, ADDED UP ONCE, HERE. The page printed this as the sum of
// the four names build() writes, which is right today and silently wrong the day a fifth kind is
// stored: a letter is a permanent record, so a total that quietly dropped a column would be read as
// a quiet week rather than as a defect. Summing the object's own values has no list to keep in step.
//
// It is a summary of fields the letter already holds, which the design allows (`cover.pts` and
// `cover.days` are the precedent) and the page may not do for itself. `sub` on the chart is the
// other side of that line and stays derived: the design pins it as t - m with no field of its own
function tokenTotal(t) {
  let n = 0;
  if (t && typeof t === 'object') {
    for (const k of Object.keys(t)) { const v = Number(t[k]); if (Number.isFinite(v)) n += v; }
  }
  return n;
}

// Numbers one to a hundred as words, for the one place a figure sits INSIDE a sentence. "64%" is a
// reading and stays a numeral; "eleven points under the week before" is prose, and a numeral in the
// middle of it reads as a second reading rather than as the size of a difference. A difference
// cannot exceed a hundred points, because both ends are percentages, so the table is complete
// rather than truncated: anything outside it falls back to digits instead of saying something wrong
const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
function words(n) {
  if (!Number.isFinite(n) || n < 0 || n > 100 || n !== Math.round(n)) return String(n);
  if (n === 100) return 'a hundred';
  if (n < 20) return ONES[n];
  const o = n % 10;
  return TENS[Math.floor(n / 10)] + (o ? '-' + ONES[o] : '');
}

// The head of the letter: where the week ended, and how that compares with the week before it. Two
// numbers, both of them real readings of a real window (`end.p`, which is the last reading taken
// and not a point of rise), and nothing else. One sentence with no previous letter to compare with,
// one sentence with a clause when there is one: the design's ceiling is two sentences and this
// spends one of them, so the coverage line below has somewhere to stand.
//
// `Number.isFinite` ON THE RAW READING, which is the rule saneSeen and heroPoints already keep and
// the trap all three were caught by: Number(null) is nought, so an `end.p` of null printed "The
// week ended at 0%." as a fact and then compared the week before against the same nought. Two
// false readings in one sentence, in a record that cannot be regenerated.
//
// AND WITH NO READING IT SAYS NOTHING, which is a decision about the page and not a fallthrough.
// The alternatives were a shorter sentence and refusing the letter outright, and both say more
// than the record holds: there is no second figure here to fall back to (the head IS the end
// reading), and a letter whose days, tokens, projects and models are all intact is not a letter
// with nothing in it -- refusing to open it would leave the header's bubble counting a letter the
// page then denied exists. So the sentence goes and the rest of the sheet stands, which is what
// forecast.js does with no wall to name.
//
// AND AN EMPTY SENTENCE IS NOT A GAP, WHICH IS MEASURED AND NOT ASSUMED, because the whole of that
// choice rests on it: a 20px hole the height of a line would be the defect this file refuses
// everywhere else. The paragraph has margin:0 (letterstyles.js) and an empty block generates no
// line box, so it collapses to nothing and the curve below takes its own 26px margin from the
// hairline above instead. Probed in Chrome through the real page, 880 wide, light, 2026-12-07:
//
//     the head's box       624 x 29  with the sentence    ->  624 x 0  without it
//     the curve's top      y 156                          ->  y 105, which is the rule's 79 + 26
//     the sheet            945 tall                       ->  894
//
// WHERE THE 51 GOES, because two of the three numbers above do not add up to it on their own and
// the arithmetic is the whole argument. Four boxes stand between the hairline and the curve, and
// every one of them is in letterstyles.js:
//
//     79  the hairline's own bottom edge (.lt-rule, 1px on a border colour)
//   + 22  its own margin-bottom (.lt-rule has margin:22px 0)
//   + 29  the head's line box (.lt-head is 20px at line-height 1.45, which is 29)
//   + 26  the curve's margin-top (.lt-hero)
//   = 156
//
// Take the sentence away and the paragraph is 0 tall AND carries margin:0, so the rule's 22 and the
// curve's 26 become ADJACENT margins with nothing between them: they collapse to the larger of the
// two, 26, and the curve's top is 79 + 26 = 105. So the 51 the sheet loses is the 29 of line box
// plus the 22 that was absorbed, and the reason an empty head is not a hole is margin collapse
// rather than the paragraph's own margin:0 alone.
//
// What the reader loses is a line of prose and not a hole. The end percentage is also still on the
// page wherever there is a curve: heroOf's `last.label` is that same last reading, rounded.
function headline(cur, prev) {
  const p = cur && cur.end ? cur.end.p : NaN;
  if (!Number.isFinite(p)) return '';
  const one = 'The week ended at ' + Math.round(p) + '%';
  const q = prev && prev.end ? prev.end.p : NaN;
  if (!Number.isFinite(q)) return one + '.';
  const d = Math.round(p) - Math.round(q);
  if (d === 0) return one + ', the same as the week before.';
  const n = Math.abs(d);
  return one + ', ' + words(n) + ' point' + (n === 1 ? '' : 's')
    + (d < 0 ? ' under' : ' over') + ' the week before.';
}

// ...and the one line that says the letter may be SHORT. The curve's first point is the first
// reading this PC took inside that window, so a window whose first reading landed a day or more
// after it opened is a window this PC did not watch the start of.
//
// THE WORDING IS NOT THE DESIGN'S ANY MORE, and three things were wrong with the one it replaces
// ("This letter covers the N days since the extension was installed."), each of them a different
// kind of wrong:
//
//   it called the letter a letter, which section 12 of the design forbids outright
//   it said "since the extension was installed", which `cover.firstAt` does not know: that field
//     is the first READING, which is the install only if the install is what the reader was doing.
//     A window whose first day was idle produces exactly the same number, and a letter is permanent
//     and cannot be corrected, so a sentence it cannot support is one it may not contain
//   it printed a figure inside a sentence, past words() sitting ten lines above it and the rule
//     that goes with it. The head sentence reads "eleven points" and that line read "the 4 days"
//
// AND THE NUMBER IT NAMES IS NOW THE NUMBER THE GATE READ, which is why this wording and not
// another. The gate is `first - from > 24h`, and the old sentence then went on to print `to -
// first`: the line appeared because the START was missed and reported how much was SEEN, so one
// number decided whether to speak and a different one was spoken. Both ends are now `first - from`,
// which also puts the floor under the figure for free -- past the gate the span is more than a day,
// so the rounding cannot reach nought and a `Math.max(1, ...)` here would be a second rule about
// the same boundary.
//
// AND THE SAME `Number.isFinite` ON THE RAW VALUES, which is what this read was missing and what
// made it the worst of the three: `Number(null)` is nought, so a `from` of null put the window's
// opening at the epoch and the sentence then printed the span from 1970 to the first reading -- a
// window whose start was missed by twenty thousand days, in print, permanently. It is also where
// the file disagreed with itself, because heroOf asks `Number.isFinite(l.from)` of the same field
// further down and refuses to draw. saneLetters asks all three of heroOf's questions of those two
// fields now (finite, inside Date's range, and `to` after `from`), so the door is in front of every
// reader of them: label(), span() and heroOf. This stays as the belt, for the same reason MAX_CURVE
// does, and because this function is handed a letter directly by its tests
function coverNote(l) {
  const from = l ? l.from : NaN;
  const cover = l ? l.cover : null;
  const first = cover ? cover.firstAt : NaN;
  if (!Number.isFinite(from) || !Number.isFinite(first)) return '';
  const late = first - from;
  if (late <= DAY_MS) return '';
  const days = Math.round(late / DAY_MS);
  return 'The first reading of this window was taken ' + words(days) + ' day'
    + (days === 1 ? '' : 's') + ' after it opened.';
}

// ---------------------------------------------------------------------------------------------
// THE HERO CURVE: WHAT IS A GAP, AND WHERE THE CURVE ENDS
// ---------------------------------------------------------------------------------------------
// The page draws this and works none of it out. The split is the one the whole product keeps, and
// the line falls in a particular place here: turning a moment into an x coordinate is drawing and
// belongs to letterview.js, and deciding that nothing was watched between two readings is a
// STATEMENT ABOUT THE WEEK, so it is made here and sent as a flag.
//
// SIX HOURS, AND WHAT IT IS SIX HOURS OF. forecast.js writes a row only while VS Code is running,
// and the account's percentage goes on rising while it is shut, so two points an evening apart
// joined by a straight line assert a steady spend across a stretch nobody watched. That segment is
// drawn dashed instead. Both of its ENDS are real readings, so the line stays joined and the only
// thing that changes is the stroke.
//
// MEASURED ON THIS PC, 2026-12-07, AND IT IS AN APPROXIMATION OF THIS SERIES RATHER THAN THIS
// SERIES. What is on disk is globalState weeklySamplesV1: 2,451 ROWS (rows, not readings) spanning
// 7.97 days across two weekly windows, out of which the one-row-per-whole-point series is REBUILT
// by forecast.js's own rule, one row per new higher whole percentage inside a window. Two things
// keep that rebuild from being the series itself, and both of them are worth knowing before any
// figure below is quoted:
//
//     weekly.sample FOLDS. Where neither the percentage nor this PC's spend moved, it pushes the
//     last row's clock forward instead of appending a row, so the moment a percentage FIRST
//     appeared is not in the store at all (forecast.js's header says the same of the same rows).
//     A rebuilt arrival moment is therefore systematically LATE
//     THE REAL SERIES IS TOO SHORT TO ASK. forecastV1.seven_day holds FIVE rows today, because
//     take() throws the series away whenever the reset moment changes. Eighty-odd gaps cannot be
//     read off it, which is why they are read off the samples instead
//
// What the rebuild gives, the two windows mixed: 82 point-to-point gaps, median 52 min, p75 133
// min, p90 353 min, longest 21.4 h. Of the eight gaps longer than six hours, SIX hold a stretch of
// an hour or more with no reading in it at all; the other two (7.1 h and 10.9 h) were polled the
// whole way through, their biggest hole being 0.4 h and 0.5 h, and are the false positives this
// threshold buys. The span is 7.97 days and not eight: eight days is weekly.js's KEEP_MS ceiling,
// which is what the store is allowed to hold rather than a length anything measured.
//
// THE DESIGN'S SIX HOURS WAS NOT BAD ARITHMETIC. IT WAS A DIFFERENT POPULATION, and that is the
// argument for not defining the number this way at all. The design reached it as 4.6 times a p75 of
// 78 minutes, read off forecast.js's own header. Three numbers claim to be the p75 of the same
// quantity, which is how long one whole percentage point takes to turn into the next, and the only
// thing that differs between them is which readings were in the pot:
//
//     78 min     forecast.js's header: 2,717 rows, the one window that was current then. That
//                window's MEDIAN was 49 min then and measures 50 min today, so the middle of it
//                held still and only the tail moved; its p75 is 89 min now
//     116 min    the memo from this screen's first stage: both windows mixed, every move of the
//                rounded percentage, counted in order to price a write. Run again today the same
//                recipe gives 140 min, so that one does not reproduce either
//     133 min    this comment, just above: both windows mixed, the rebuilt whole-point series
//
// And the two windows inside this one measurement disagree by more than the three measurements do:
// p75 is 89 min in the busier window (69 rows) and 202 min in the quieter one (15 rows), a factor
// of 2.3. A threshold defined as a multiple of that statistic would have been seven hours in one
// week and sixteen in the next, on one machine. So it is not defined that way. What it is measured
// against is the only thing here that does not move, which is the chart:
//
//     the plot is 488 units wide for seven days (probed), so an hour is 2.9 of them
//     six hours is 17 units, which is just under three periods of the 3-3 dash
//     two hours is 6 units, which is one dash and one gap: an artifact, not a dashed line
//
// A segment has to be about four hours wide before a dash pattern can be read as one at all, so
// the floor under this number is geometric and six hours clears it with a margin. It also catches
// what it was asked to catch: the two longest gaps on this machine (21.4 h and 19.5 h) hold 14.4 h
// and 9.5 h with no reading at all, which is an editor that was shut overnight.
//
// AND IT ERRS TOWARDS THE SOLID LINE. Eleven gaps under six hours hold an unwatched stretch of an
// hour or more and are drawn solid. The widest of the eleven measures 17.2 units, which is where a
// dash pattern still cannot be told from a rendering artifact, so marking them would have cost the
// mark its meaning without telling the reader anything. That bound is not a coincidence: six hours
// IS 17.4 units, so every segment this threshold lets through is one a dash could not have been
// read on anyway.
const MAX_GAP_MS = 6 * 3600 * 1000;
// FOUR POINTS, OR THE CURVE IS NOT DRAWN AT ALL. Three readings across seven days are not a shape;
// stretched over a 488 unit axis they are a trend nobody measured. The space goes to the day bars
// instead, which with three readings are the only measurement left on the page, and the head gains
// one line saying how many readings there were (thinNote).
const MIN_HERO_PTS = 4;

// THE SERIES AS IT IS DRAWN: the stored pairs, with the right end pinned at `end`.
//
// THE CURVE ENDS AT THE LAST READING AND NOT AT THE LAST RISE, which is the whole reason `end` is a
// field of its own (build, above). forecast.js stores a row per whole point gained, so a week whose
// last hours were quiet has no row for them and a curve drawn off the rows alone stops hours early.
// The pin is a real reading of the same window, so it invents nothing; build() has already made
// sure it cannot be EARLIER than the curve's own last row.
//
// Rebuilt pair by pair rather than trusted, for the reason saneLetters gives: a letter comes out of
// globalState and is checked only as deep as it is read, so this is where its curve gets checked.
// What is required is what the arithmetic below needs, which is two finite numbers and a moment
// later than the one before it.
//
// `Number.isFinite` ON THE RAW VALUE AND NOT ON Number() OF IT, which is the rule saneSeen already
// keeps and the trap it was caught by: Number(null) is nought, so a null moment reads as the epoch
// and a null percentage as a week that ended at nothing. A letter is written by this file as
// numbers and round-trips through JSON, so anything else in one of these slots is somebody's hand.
//
// AND THE FIXTURE NOW CARRIES VALUES THAT ONLY THIS SPELLING CATCHES. The first version of
// test/recap.test.js's messy curve held a string and a NaN, and Number() turns both of those into
// NaN as well, so the guard could be rewritten as the coercing kind with the whole suite still
// green (found by mutation, 2026-12-07). What the fixture holds now is one pair of each value that
// Number() would turn into a number: null, the empty string, true and an empty array, and the two
// that stand first in the series, where an empty series means the rising check cannot drop them.
function heroPoints(l) {
  const out = [];
  const raw = l && Array.isArray(l.curve) ? l.curve : [];
  for (const c of raw) {
    if (!Array.isArray(c)) continue;
    const p = c[0], at = c[1];
    if (!Number.isFinite(p) || !Number.isFinite(at)) continue;
    if (out.length && !(at > out[out.length - 1][1])) continue;
    out.push([p, at]);
  }
  const e = l && l.end;
  if (e) {
    const p = e.p, at = e.at;
    if (Number.isFinite(p) && Number.isFinite(at) && (!out.length || at > out[out.length - 1][1])) {
      out.push([p, at]);
    }
  }
  return out;
}

// The curve as drawing instructions, or null when there are too few points to draw one.
function heroOf(l) {
  const from = l && l.from, to = l && l.to;
  if (!Number.isFinite(from) || !Number.isFinite(to) || !(to > from)) return null;
  const pts = heroPoints(l);
  if (pts.length < MIN_HERO_PTS) return null;
  // THE RUNS, WHICH ARE A FACT ABOUT SVG AND NOT A SECOND DESIGN. stroke-dasharray is a property of
  // an ELEMENT, so a line that is dashed in one place and solid in another cannot be one polyline:
  // a stretch of ordinary segments is one run and every gap is a run of its own. Neighbouring runs
  // SHARE a point, which is what keeps the line joined across a gap.
  const runs = [];
  for (let i = 1; i < pts.length; i++) {
    const gap = pts[i][1] - pts[i - 1][1] > MAX_GAP_MS ? 1 : 0;
    const open = runs[runs.length - 1];
    if (open && !open.gap && !gap) { open.pts.push(pts[i]); continue; }
    runs.push({ gap, pts: [pts[i - 1], pts[i]] });
  }
  // THERE ARE NO VERTICAL RULES ON THIS PLOT, AND THAT IS A DECISION AND NOT AN OMISSION. Six of
  // them were sent from here, one per day of the window, and they were taken out on 2026-12-07.
  // This is written at length because of how easy it is to undo by accident: the next person to
  // read this file sees a time axis with nothing standing on it and adds the rules back.
  //
  // THE TWO BLOCKS ON THIS PAGE MUST NOT OFFER A COORDINATE TO READ ACROSS. The curve and the day
  // bars are stacked, so anything up here that looks like a gridline invites the reader to pair a
  // rule above with a column below, and those are not two views of one axis:
  //
  //     the curve is a continuous coordinate, and its x is time elapsed since the window opened
  //     the day row is seven or eight NAMED cells with gaps between them, which a reader takes as
  //     a comparison of named things rather than as a position on a ruler
  //     the origins differ by up to twelve hours (the hour the limit resets at, against midnight)
  //     the y axes are different quantities: nought to a hundred per cent, against tokens scaled
  //     to the week's largest day
  //
  // MATCHING THE WIDTHS WOULD HAVE BOUGHT THE WORSE VERSION OF THIS, which was measured before it
  // was dropped. Against the bar pitch of 79.25px, a day boundary misses a column boundary by up
  // to 38.2px as the plot stands and by 39.5px at the full width: twelve per cent of a cell either
  // way, with only the sign changing. Seven days divided and eight cells divided cannot be made to
  // land on each other, and width only moves the error about. As it is, the plot stops 136px short
  // of the bars, so nobody reads the two as one ruler; equal widths would have produced a page
  // that LOOKS aligned and is half a cell out.
  //
  // AND NOTHING IS LOST WITH THEM. They carried no text, and could not: a weekly window opens at
  // whatever hour the limit resets at, so a weekday written on one of these would name a boundary
  // up to twelve hours from where that weekday starts. Unlabelled, there was no value to read off
  // them, which left decoration and an invitation. That the span is a week is said in words by the
  // date range in the head, the calendar is named once under the day bars (dayLabels), and the
  // three horizontal references stay, so "about half way up" still reads.
  const last = pts[pts.length - 1];
  return {
    from, to, runs,
    // the one point drawn as a point, and the only figure on the chart. There is no tooltip layer
    // and no hover: this page is read for what a finished week came to, and nobody asks what the
    // percentage was at two on the Tuesday
    last: { p: last[0], at: last[1], label: Math.round(last[0]) + '%' }
  };
}

// WHAT THE PAGE SAYS INSTEAD OF A CURVE, which is one line under the head sentence. The figure is a
// word rather than a numeral for the reason words() exists: it sits inside a sentence.
//
// THE SINGULAR IS NOT THE DESIGN'S, which wrote only the plural. One reading in a window is what a
// machine that was switched on once that week took, and that is a week this product can be
// installed through; a sentence reading "One readings" would be the letter's only bad grammar
function thinNote(l) {
  const n = heroPoints(l).length;
  if (!n || n >= MIN_HERO_PTS) return '';
  const w = words(n);
  return w.charAt(0).toUpperCase() + w.slice(1) + ' reading' + (n === 1 ? '' : 's')
    + ' of the account\'s percentage ' + (n === 1 ? 'was' : 'were') + ' taken in this window.';
}

// ONE LETTER AS A PAGE: the letter itself, the sentences that go with it, the tab's title and the
// row of the OTHER letters. Null when there is none at all, which is the empty state and not an
// error (emptyPage below says what that page says).
//
// It is one call rather than four (a list, a letter, a headline, a title) because every one of
// those four is a question about the same row of the store, and four doors are four chances for the
// page to draw a headline from one letter beside the date of another. `id` picks which letter; the
// newest is the default and also the fallback for an id the record no longer holds, because eight
// letters are a FIFO and a tab left open long enough will ask for one that has fallen off the end.
function page(id) {
  reload();
  if (!letters.length) return null;
  let i = letters.length - 1;
  if (Number.isFinite(Number(id))) {
    const j = letters.findIndex((l) => sameWindow(Number(l.id), Number(id)));
    if (j >= 0) i = j;
  }
  const l = clone(letters[i]);
  if (!l) return null;
  return {
    letter: l,
    // the tab's own name is the DATE, because a tab strip can hold several of these and the one
    // thing that tells them apart is which week each is about
    title: 'Week of ' + label(l.from),
    range: span(l.from, l.to),
    head: headline(l, i > 0 ? letters[i - 1] : null),
    note: coverNote(l),
    // THE CURVE AS INSTRUCTIONS, or null when the window holds too few readings to draw one. The
    // page asks no question of either field: `hero` is drawn when it is there and `thin` is printed
    // when it is not empty, and which of those happens is settled here
    hero: heroOf(l),
    thin: thinNote(l),
    // THE TWO THINGS THE PAGE WOULD OTHERWISE WORK OUT, composed here and sent beside the letter
    // rather than written INTO it: the letter is the record and these are readings of it. The
    // labels are one per `letter.days` row and in that order, which holds because both come off
    // the same array in this one call
    dayLabels: dayLabels(l.days),
    tok: tokenTotal(l.tokens),
    // newest first, and never the one being read: it is the heading of this page already
    nav: letters.filter((x, k) => k !== i).map((x) => ({ id: x.id, label: label(x.from) })).reverse()
  };
}

// WHAT THE PAGE SAYS WITH NO LETTER IN THE RECORD, which is the first seven days of every install
// and is NOT a placeholder letter (the design refuses one: a made-up week is the one thing a
// permanent record may not contain). `nextReset` is the current window's reset moment, which this
// module does not hold: the letter is about windows that have ENDED and the host is what knows
// about the one that is running.
//
// AND IT IS ASKED OF THE RAW VALUE, which is the rule the three doors above keep and the one this
// read was breaking: `Number(true)` is one, so `emptyPage(true)` printed "The weekly window resets
// on Jan 1." -- a date nobody read, in the one sentence this page has. The caller cannot send that
// today (extension.js builds it as `Number(sd.resets_at) * 1000`, and a `resets_at` that is not a
// number is null by then: resetsToEpoch answers null for anything Date.parse cannot read), so this
// is the belt on a value that arrives already converted, for the same reason MAX_CURVE is one.
function emptyPage(nextReset) {
  let text = 'No week has ended on this PC yet.';
  if (Number.isFinite(nextReset) && nextReset > 0 && Math.abs(nextReset) <= MAX_TIME) {
    text += ' The weekly window resets on ' + label(nextReset) + '.';
  }
  return { title: 'Weekly letter', text };
}

// How many letters there are and how many have not been read. The header's bubble is the only
// caller and it is called on every push, so it answers in two numbers rather than in an array: a
// bubble that had to be handed eight letters to decide which of two glyphs to draw would be eight
// letters copied every ten seconds.
//
// ZERO LETTERS AND ZERO UNREAD ARE DIFFERENT ANSWERS, and the difference is the whole of the first
// seven days: with no letter the bubble is not to change by one pixel from what fifty-one weeks of
// this product have drawn, and with letters all read it goes back to that same heart
function counts() {
  reload();
  let unread = 0;
  for (const l of letters) if (!l.read) unread++;
  return { n: letters.length, unread };
}

// A LETTER IS READ ONCE IT HAS BEEN PUT ON THE SCREEN, and the host is what says so: the page is
// drawn from a message the host sent, so the host knows it was sent and the page would only be
// reporting back. Returns whether anything was written, so the caller can redraw the bubble on the
// write and not on every draw of an already-read letter.
//
// The record is re-read first and the row is REPLACED rather than mutated, for the two reasons the
// writing side gives: another window may have appended since, and a row handed out by page() above
// is a copy whose `read` must not move under whoever is holding it
function markRead(id) {
  reload();
  const i = letters.findIndex((l) => sameWindow(Number(l.id), Number(id)));
  if (i < 0 || letters[i].read) return false;
  letters = letters.map((l, k) => (k === i ? Object.assign({}, l, { read: true }) : l));
  try { if (letterStore && letterStore.save) letterStore.save(letters); }
  catch (e) { log('the letter could not be marked read: ' + (e && e.message)); return false; }
  return true;
}

// ---------------------------------------------------------------------------------------------
// the letter
// ---------------------------------------------------------------------------------------------
// Costs are stored to four decimals, which is a hundredth of a cent: the letter is a permanent
// record and a float's last twelve digits are bytes spent on a resolution no screen has
function money(x) { const n = Number(x); return Number.isFinite(n) ? Math.round(n * 1e4) / 1e4 : 0; }

// `[{ n, t, c }]`, the shortest names that still say what they are. report() has already ranked and
// cut these to six; the slice is so a change there cannot quietly grow every stored letter
function top(list) {
  return (list || []).slice(0, 6).map((e) => ({ n: String(e.name == null ? '' : e.name), t: e.tokens, c: money(e.cost) }));
}

function build(old, curve, t, tier, r) {
  // THE RIGHT END OF THE CURVE IS THE NEWER OF TWO REAL READINGS. The mark is the last reading of
  // any kind and is normally the newer of the two; after a restart it can be older than the curve's
  // last row (see the header on what the mark does not write). Both are real readings of this
  // window, so taking the later one cannot invent anything, and it is what stops a letter from ever
  // pinning its curve BEHIND its own last point, which would draw as a tail going backwards
  const tail = curve[curve.length - 1];
  const end = tail[1] > old.at ? { p: tail[0], at: tail[1] } : { p: old.p, at: old.at };
  // `d`, `t`, `m`: the day, its tokens, and how many of them were the main session. The subagents'
  // share is t - m, so it is not stored (the design's own note: a field that is a subtraction of
  // two others in the same row is a field that can disagree with them)
  const days = r.days.map((d) => ({ d: d.day, t: d.tokens, m: d.main }));
  // HOW MANY OF THOSE DAYS THE TRANSCRIPTS COULD STILL BACK. Day keys are YYYY-MM-DD, so they
  // compare as strings exactly as they compare as dates. In the ordinary case, a letter written
  // within minutes of the reset, this is every row; it is under that only for a window that ended
  // days ago, where the oldest of its hours have been pruned (weekly.js, scan) and the totals above
  // are therefore a floor. The one field in the letter that says the letter may be short
  const floorKey = U.localDayKey(t - weekly.KEEP_MS);
  return {
    v: V,
    id: old.reset,                  // the finished window's reset moment, in ms
    // THE WINDOW START THE AGGREGATION ACTUALLY USED, read back off the report rather than computed
    // here as id - 7d. As the code stands the two are always equal (`readingOf` builds the reset as
    // whole seconds and weekly.js's windowStartOf subtracts whole days from the same number, so
    // neither can carry a fraction), and that equality is a fact about two other functions rather
    // than a promise either of them makes. A `from` that is not the one the day rows were built from
    // is a number that argues with the rows under it, so it is read from where they were built
    from: r.from,
    to: old.reset,
    takenAt: t,
    read: false,
    curve,                          // [[p, at], ...], oldest first
    end,                            // the right end of the curve: the last real reading, not a rise
    tokens: {
      input: r.total.input, output: r.total.output,
      cache_creation: r.total.cache_creation, cache_read: r.total.cache_read
    },
    req: r.total.req,
    cost: money(r.total.cost),
    days,
    projects: top(r.projects),
    models: top(r.models),
    cover: { pts: curve.length, firstAt: curve[0][1], lastAt: end.at, days: days.filter((d) => d.d >= floorKey).length },
    tier: String(tier || '')
  };
}

// Everything past the first await. Never rejects: processTapped is a synchronous function that
// cannot handle a rejected promise, and an unhandled rejection in the extension host is a line in
// somebody else's log. The catch below is the whole of that guarantee, so nothing in the catch may
// throw either: it formats a moment, and it does it through stamp() rather than through Date
async function finish(old, curve, t, tier) {
  try {
    // The finished window's own reading, in the shape report() takes. It reads `resets_at` to place
    // the window, so this is how an aggregation of a week that is already over is asked for
    const sevenDay = { used_percentage: old.p, resets_at: Math.round(old.reset / 1000) };
    // `now` AND `until` ARE BOTH THE RESET, and they are two different things that happen to be one
    // moment here: `now` ends the day rows at the day the window closed, and `until` is the ceiling
    // on the hour buckets (weekly.js, report). Without the second one the totals, the projects and
    // the models would carry every hour since the reset, which on a machine that came back three
    // hours into the new week is three hours of the WRONG week written down permanently
    const r = await weekly.report(sevenDay, old.reset, tier, old.reset);
    reload();
    if (held(old.reset)) { log('a letter for ' + stamp(old.reset) + ' is already stored'); return false; }
    letters = letters.concat([build(old, curve, t, tier, r)]).slice(-MAX_LETTERS);
    try { if (letterStore && letterStore.save) letterStore.save(letters); } catch (e) { log('the letter could not be stored: ' + (e && e.message)); return false; }
    log('wrote the letter for the week ending ' + stamp(old.reset) + ' (' + curve.length + ' curve points, ' + r.days.length + ' days)');
    return true;
  } catch (e) {
    // The window is gone either way: the mark has moved and the curve was only in this call's own
    // hands. Nothing to retry, so the only thing left to do is say so somewhere findable
    log('the week ending ' + stamp(old.reset) + ' could not be written: ' + (e && e.message));
    return false;
  }
}

// ---------------------------------------------------------------------------------------------
// the reading
// ---------------------------------------------------------------------------------------------
// ONE WEEKLY READING, in the mark's own shape, or null for anything that is not one. `usage` is
// extension.js's usageCache shape, and `usage.five_hour` is not looked at here or anywhere below:
// see the header on why that is the whole of "the session window sends no letter"
//
// THE PERCENTAGE IS ASKED OF THE RAW VALUE TOO, which is one more place in this feature where
// `Number(x)` turning a non-reading into nought had to be closed. This read was `!= null` and then
// `Math.round(Number(...))`, so a body answering `used_percentage: ''` came in as a reading of
// nought: it became the mark's `p`, then the letter's `end.p`, and then the head sentence "The week
// ended at 0%." in a record that is written once and can never be corrected. headline() guards its
// own field, which is not enough on its own -- the same nought also reaches the curve through
// forecast.js and build() takes the LATER of the mark and the curve's tail, so it comes back as
// `end` either way. The wire itself is where it stops (extension.js, pctOf, which is what keeps the
// live meters from drawing it as well); this is the same door on the same value for the record.
function readingOf(usage, now) {
  const o = usage && usage.seven_day;
  const t = Number(now);
  if (!o || !Number.isFinite(o.used_percentage) || !o.resets_at || !Number.isFinite(t)) return null;
  const reset = Number(o.resets_at) * 1000;
  // Rounded the way forecast.js rounds on the way in, so the mark's `p` and the curve's points are
  // one resolution: `end` is drawn as the right end of that curve
  const p = Math.round(o.used_percentage);
  if (!Number.isFinite(reset)) return null;
  // THE SECOND DOOR, and it is here so no path into this file can produce a mark that cannot be
  // formatted. The answer this reads is parsed from a network body, so `resets_at` is whatever that
  // body said; saneSeen guards the store and this guards the wire, and between them `old.reset` in
  // every function below is a number Date can take. See MAX_TIME
  if (Math.abs(reset) > MAX_TIME || Math.abs(t) > MAX_TIME) return null;
  return { reset, p, at: t };
}

// PERSISTED WHERE THE WINDOW OR THE PERCENTAGE MOVED, and on the first reading this PC ever takes
// (a mark that is only in memory is one a restart loses, and an install that restarts before its
// first point would then miss its first roll). Never on a reading that repeats the one before it:
// see the header for what that costs and why it is the cheap side
function mark(next, prev, rolled) {
  seen = next;
  if (prev && !rolled && next.p === prev.p) return;
  try { if (seenStore && seenStore.save) seenStore.save(seen); } catch (e) { log('the mark could not be stored: ' + (e && e.message)); }
}

// THE COPY, AND THE REFUSALS AROUND IT. Returns the finished window's curve, or null with a line in
// the log. Every one of these runs in the caller's own tick, which is the point of the whole file
function snapshot(old, t) {
  const when = stamp(old.reset);
  // a reading that reports a different window while this one's reset is still an hour or more away
  // is a limit being reconfigured, not a week finishing
  if (old.reset - t > SAME_WINDOW_MS) { log('the window ending ' + when + ' has not ended yet: no letter'); return null; }
  if (t - old.reset > weekly.KEEP_MS) { log('the week ending ' + when + ' is past the transcripts: no letter'); return null; }
  // the cheap half of the dedupe; the one that decides is in finish(), after the aggregation. It
  // says so here as well because a refusal nobody can find is a refusal nobody can tell from a
  // feature that never ran
  if (held(old.reset)) { log('a letter for the week ending ' + when + ' is already stored'); return null; }
  const curve = (forecast.curve('seven_day', old.reset) || []).slice(-MAX_CURVE);
  if (curve.length) return curve;
  log('the week ending ' + when + ' has no curve left to copy: no letter. '
    + 'forecast.observe() must not run before recap.observe() (see recap.js)');
  return null;
}

// A fresh answer from the usage endpoint, BEFORE forecast.observe() sees it. `tier` is the plan key
// weekly.js's tierKey makes.
//
// Returns a promise that resolves true when a letter was written. The two production call sites
// ignore it (one of them is synchronous); it is there so a test can wait for the aggregation
function observe(usage, now, tier) {
  const next = readingOf(usage, now);
  if (!next) return DONE;
  const prev = seen;
  // A READING OLDER THAN THE MARK IS DROPPED, the same rule forecast.js's take() follows: the tap,
  // the poll and a restored value all write through this door, so an answer can arrive behind one
  // already taken, and an old reading of the previous window would otherwise read as a roll. Two
  // readings stamped the same millisecond are one reading; the roll is noticed at the next one
  if (prev && !(next.at > prev.at)) return DONE;
  const rolled = !!prev && !sameWindow(prev.reset, next.reset);
  mark(next, prev, rolled);
  if (!rolled) return DONE;
  const curve = snapshot(prev, next.at);
  return curve ? finish(prev, curve, next.at, tier) : DONE;
}

module.exports = {
  init, observe,
  // the reading side: one page, the empty page, the bubble's two numbers, and the one write a
  // reader causes
  page, emptyPage, counts, markRead,
  // Exposed for tests. The record itself is NOT here and does not need to be: a test owns the two
  // store closures, so what this module wrote is what its own `save` was handed
  _internal: {
    V, MAX_LETTERS, MAX_CURVE, MAX_TIME, saneLetters, saneSeen, stamp,
    // the prose, so a suite can read a sentence off two numbers without building a week
    words, label, span, headline, coverNote, dayLabels, tokenTotal,
    // ...and the curve, for the same reason: the two numbers that decide what it looks like are
    // measurements, and a measurement a comment claims and nothing checks is the defect that lived
    // nineteen releases in this repository
    MAX_GAP_MS, MIN_HERO_PTS, heroPoints, heroOf, thinNote,
    reset: () => { letters = []; seen = null; letterStore = null; seenStore = null; logLine = null; }
  }
};
