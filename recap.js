// THE WEEK THAT JUST ENDED, COPIED DOWN IN THE ONE INSTANT IT STILL EXISTS.
//
// WHY IT EXISTS. The panel is entirely present tense: a percentage, a countdown, a pace. The moment
// a weekly window rolls, everything the reader spent a week doing stops being readable anywhere,
// and nothing had ever written it down. This file writes it down once a week, as a letter. The
// reader sees it as the WEEKLY RECAP (the name since 1.54.0); in code and in storage it is still a
// letter (`recapLettersV1`, openLetter), because a stored key cannot be renamed without losing
// every week already written. The screen is an editor tab: letter.js is its markup, letterview.js
// draws the sheet, recappage.js composes what is on it, extension.js opens it (openLetter,
// sendLetter) and the sidebar's header carries the unread bubble. The host names things and the
// page draws them (games/README.md).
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
// SINCE 1.54.0 THE CURVE IS NOT STORED (nothing draws it any more: see build), but it is still
// copied, because the letter's `end` and `cover` are read off it, and everything below about the
// order of the two calls holds exactly as it did.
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
// live the mark is the newest poll, which is hours ahead of the last rise, and `end` is the week's
// last figure, "and it still read 61 on Sunday morning" (the recap's limit figure is `end.p`). A
// roll seen in the FIRST reading after a restart has only the stored mark, which is the last
// reading the percentage moved at: the same moment as the curve's own last row. So that letter's
// `end` is early and it under-claims how long the account was watched. It cannot be WRONG, only
// early, and `build` takes the newer of the mark and the curve's last point so `end` can never fall
// BEHIND the last rise.
// Under-claiming coverage is the direction a letter should be wrong in; `usageCacheV1` does hold the
// true last reading and feeding it in at activation would close this, at the price of a third
// reading path (see test/host.test.js, which pins that there are two).
//
// MEASURED, on the longest letter this can make (V2, 1.54.0): every one of the window's 168 hours
// active at nine-digit token counts and five-digit cents, and all three lists at their twelve-row
// ceiling with every name at the NAME_BYTES cut (see clipName), is 6,233 bytes of JSON, of which
// the hours are 2,701. Eight of those are 49,864 bytes, which is 9.96% of the 500,461 the same row
// measured on 2026-12-07. Before names were cut there was no worst letter to measure: one 255-byte
// folder name in every row made 13,973. A V1 letter's worst was 2,517 bytes (the curve was most of
// it) with no names counted at all, so the cost of the hour grid is roughly a doubling.
// test/recap.test.js builds that worst letter and bounds it, so the figure is held rather than
// remembered.
//
// The row itself moves (555,843 bytes on 2026-12-06, 500,461 the day after), so what is worth
// holding is the order of the figure and not the figure: the bound in the test is written under
// the smaller measurement. A real week is far under the worst: about 41 active hours and a handful
// of list rows is under 2,000 bytes.
'use strict';

const U = require('./usage');
const weekly = require('./weekly');
const forecast = require('./forecast');
// the page's composition: every figure and sentence the recap tab draws (see THE READING SIDE)
const P = require('./recappage');

// THE LETTER'S OWN SHAPE, for a reader that has to know. 1 was written until 1.53.x (a curve and
// day totals); 2 since 1.54.0 (hours, agents and costs by kind: see build). A V1 letter already on
// a reader's disk is never rewritten, and the page draws it in its own way (recappage.js)
const V = 2;
const MAX_LETTERS = 8;            // oldest first out
// THE COPY OF THE CURVE THAT IS TAKEN AT THE ROLL is cut to this many rows. Since 1.54.0 the curve
// is not stored (build reads `end` and `cover.pts` off it and drops it), so this no longer bounds a
// letter; it bounds the work done on one, so a hand-edited or future-written forecast store cannot
// hand the roll an unbounded array to walk. The copy cannot be longer than the series it comes from
// (forecast.js MAX_ROWS), so it is the belt rather than the trousers, and test/recap.test.js asserts
// that this one is the larger of the two rather than trusting a comment to notice the day
// forecast.js raises its own
const MAX_CURVE = 128;
// Two readings of one reset moment can differ by a second (forecast.js says where that was
// measured), so "the same window" is a tolerance and not an equality. Used for the mark and for
// matching ids; the curve lookup applies forecast.js's own copy of it, inside that file
const SAME_WINDOW_MS = 3600 * 1000;
const HOUR_MS = 3600 * 1000;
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
// reads them: recappage.js reads every stored number through `num` (a non-number is nought) and
// drops the limit figure, the comparison or an hour it cannot read. A page that loses a figure has
// lost a figure; a page that prints a date nobody wrote has lost the record.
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
    // ...and a week that ends before it begins is not a week. span() prints both ends
    // unconditionally and the hour grid is laid between them (recappage.js, hourGrid), and a
    // reversed range at the head of the sheet is a fabricated week rather than a figure that can
    // be lost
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

// EVERY SENTENCE AND FIGURE ON THAT PAGE IS MADE ON THIS SIDE, and since 1.54.0 in recappage.js:
// the page grew a grid of hours, four lists in two units and a summary of four, and composing all
// of that is a file's worth of work that has nothing to do with keeping the record. This file
// still decides WHICH letters a page is about (the one asked for, and the week straight before it)
// and the page's two names; recappage.js turns one letter into what is drawn. The panel draws what
// it is given and works nothing out (games/README.md).
//
// The whole of the voice is one line: a recap may describe and compare, and may not evaluate or
// advise. So every sentence is two numbers and a preposition, and the crab does not speak.

// ONE LETTER AS A PAGE: the tab's title, the head's date range, the row of the OTHER letters and
// everything the sheet draws (`view`, recappage.js compose). Null when there is none at all, which
// is the empty state and not an error (emptyPage below says what that page says).
//
// One call rather than several, because every one of those is a question about the same row of the
// store, and separate doors are chances for the page to draw the figures of one week beside the
// date of another. `id` picks which letter; the newest is the default and also the fallback for an
// id the record no longer holds, because eight letters are a FIFO and a tab left open long enough
// will ask for one that has fallen off the end.
//
// "LAST WEEK" IS THE WEEK STRAIGHT BEFORE, OR NOTHING. The letter before this one in the record is
// last week only when its window closed where this one opened; a week nobody wrote a letter for
// (the machine was off across a reset) would otherwise turn the week before that into "last week"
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
  const before = i > 0 ? letters[i - 1] : null;
  const prev = before && sameWindow(Number(before.to), Number(l.from)) ? clone(before) : null;
  return {
    letter: l,
    // the tab's own name carries the DATE, because a tab strip can hold this beside other tabs and
    // the week is the one thing that tells it apart
    title: 'Weekly Recap · ' + P.label(l.from),
    range: P.span(l.from, l.to),
    // newest first, and never the one being read: it is the heading of this page already
    nav: letters.filter((x, k) => k !== i).map((x) => ({ id: x.id, label: P.label(x.from) })).reverse(),
    view: P.compose(l, prev)
  };
}

// WHAT THE PAGE SAYS WITH NO LETTER IN THE RECORD, which is the first seven days of every install
// and is NOT a placeholder week (a made-up week is the one thing a permanent record may not
// contain). `nextReset` is the current window's reset moment, which this module does not hold: the
// record is about windows that have ENDED and the host is what knows about the one that is running.
// Asked of the raw value, for the reason the doors above give: Number(true) is one, and a date
// nobody read would be the one sentence this page has
function emptyPage(nextReset) {
  let text = 'No week has ended on this PC yet.';
  if (Number.isFinite(nextReset) && nextReset > 0 && Math.abs(nextReset) <= MAX_TIME) {
    text += ' The weekly window resets on ' + P.label(nextReset) + '.';
  }
  return { title: 'Weekly Recap', text };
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

// `l: 1` MARKS A ROW WHOSE EVERY TOKEN CAME FROM A MODEL WITH NO API PRICE (weekly.js, CLAUDE_RE),
// which the page draws as `local` in dollar mode rather than as a row that rounds to nothing. Only
// written where it is true, so an ordinary row costs no byte for it
function localFlag(o, e) {
  if (e.tokens > 0 && e.local >= e.tokens) o.l = 1;
  return o;
}

// A NAME IS STORED IN AT MOST NAME_BYTES BYTES OF JSON. The names are a folder's basename, a model
// id and a subagent type, and none of them has a length anyone chose: a folder name can run to 255
// bytes, and thirty-six of them ride in every letter (three lists of twelve), so an uncut name is
// the one field that made "the worst letter" a figure nobody could state. Measured in the bytes the
// state row is written in, as JSON: a Korean name is three bytes a character and a control
// character is six once escaped, so a cut by characters would bound nothing. A cut name ends in an
// ellipsis inside the same budget, on a whole character. The page would ellipsize a name this long
// anyway: 40 bytes is about the width of a list's name column at the sheet's widest
const NAME_BYTES = 40;
const ELLIPSIS = '\u2026';
const jsonBytes = (s) => Buffer.byteLength(JSON.stringify(s)) - 2;
function clipName(raw) {
  const s = String(raw == null ? '' : raw);
  if (jsonBytes(s) <= NAME_BYTES) return s;
  const room = NAME_BYTES - jsonBytes(ELLIPSIS);
  let out = '', used = 0;
  for (const ch of s) {
    const b = jsonBytes(ch);
    if (used + b > room) break;
    out += ch; used += b;
  }
  return out + ELLIPSIS;
}

// `[{ n, t, c }]`, the shortest names that still say what they are. weekly.js's detail has already
// kept the top six by tokens AND the top six by cost (at most twelve), so the page can rank by
// either; the slice is so a change there cannot quietly grow every stored letter
function top(list) {
  return (list || []).slice(0, 12).map((e) => localFlag({ n: clipName(e.name), t: e.tokens, c: money(e.cost) }, e));
}

// `k` is 'main' or the subagent's type, `r` how many transcripts of it ran in the window: one per
// main session, one per subagent run (weekly.js, report)
function agents(list) {
  return (list || []).slice(0, 12).map((e) => localFlag({ k: clipName(e.key), t: e.tokens, c: money(e.cost), r: e.runs }, e));
}

// What each kind of token cost, and which kinds ran on nothing but local models (only when any did)
function kindCosts(types) {
  const kc = {}, kl = [];
  for (const ty of types || []) {
    kc[ty.kind] = money(ty.cost);
    if (ty.local) kl.push(ty.kind);
  }
  return { kc, kl };
}

// weekly.js hands the hours over sparse ([index, tokens, cents] for each hour with tokens), and the
// letter keeps them dense. MEASURED on the worst week (168 active hours of nine-digit token counts
// and five-digit cents): sparse triples are 3,587 bytes and the two dense arrays 2,692. A typical
// week is the other way round (41 active hours: about 740 against 1,050), and the cap is about
// the worst week, because eight of them ride inside every write of the extension's state row
function hoursOf(sparse, from, to) {
  const n = Math.max(0, Math.ceil((to - weekly.hourBase(from)) / HOUR_MS));
  const t = new Array(n).fill(0), c = new Array(n).fill(0);
  for (const e of sparse || []) {
    if (Array.isArray(e) && e[0] >= 0 && e[0] < n) { t[e[0]] = e[1]; c[e[0]] = e[2]; }
  }
  return { t, c };
}

// THE RIGHT END OF THE WEEK IS THE NEWER OF TWO REAL READINGS. The mark is the last reading of any
// kind and is normally the newer of the two; after a restart it can be older than the curve's last
// row (see the header on what the mark does not write). Both are real readings of this window, so
// taking the later one cannot invent anything
function endOf(old, curve) {
  const tail = curve[curve.length - 1];
  return tail[1] > old.at ? { p: tail[0], at: tail[1] } : { p: old.p, at: old.at };
}

// THE V2 LETTER (1.54.0). What changed from V1, and why:
//
//   `curve` IS NO LONGER STORED. Nothing draws it: the page's line chart was taken out with this
//     version. It is still COPIED (snapshot), because `end` and `cover` are read off it, and the
//     refusal on an empty copy still stands (see the header)
//   `days` IS NO LONGER STORED. The hours below hold every figure it held, finer
//   `hours` is the week hour by hour as two arrays, `t` tokens and `c` whole cents, one slot per
//     hour counted from the window's first whole hour (weekly.js, hourBase). Dense rather than
//     sparse, which is the cheaper of the two exactly where it matters: a week with every hour
//     active (see hoursOf, and the size test in test/recap.test.js)
//   `agents` is the main sessions and each subagent type, with how many times each ran
//   `kc` / `kl` are what each kind of token cost and which kinds ran only on local models
//   `projects` and `models` hold the top six by tokens and the top six by cost
//   `cover.since` is the first hour the transcripts could still back when this was written: the
//     hours before it had been pruned (weekly.js, KEEP_MS) and the page leaves them out
function build(old, curve, t, tier, r) {
  const end = endOf(old, curve);
  const d = r.detail || {};
  const k = kindCosts(d.types);
  // the first whole hour weekly.js could still read when this is written (it reads KEEP_MS back)
  const since = Math.max(r.from, weekly.hourBase(t - weekly.KEEP_MS));
  const letter = {
    v: V,
    id: old.reset,                  // the finished window's reset moment, in ms
    // THE WINDOW START THE AGGREGATION ACTUALLY USED, read back off the report rather than computed
    // here as id - 7d: a `from` that is not the one the hours were counted from is a number that
    // argues with the hours under it
    from: r.from,
    to: old.reset,
    takenAt: t,
    read: false,
    end,                            // the last real reading of the window, not a point of rise
    tokens: {
      input: r.total.input, output: r.total.output,
      cache_creation: r.total.cache_creation, cache_read: r.total.cache_read
    },
    req: r.total.req,
    cost: money(r.total.cost),
    hours: hoursOf(d.hours, r.from, old.reset),
    projects: top(d.projects),
    models: top(d.models),
    agents: agents(d.agents),
    kc: k.kc,
    cover: { pts: curve.length, firstAt: curve[0][1], since },
    tier: String(tier || '')
  };
  if (k.kl.length) letter.kl = k.kl;
  return letter;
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
    // ...and `true` asks for the recap's own reading of the same hours (weekly.js, detailOf)
    const r = await weekly.report(sevenDay, old.reset, tier, old.reset, true);
    reload();
    if (held(old.reset)) { log('a letter for ' + stamp(old.reset) + ' is already stored'); return false; }
    letters = letters.concat([build(old, curve, t, tier, r)]).slice(-MAX_LETTERS);
    try { if (letterStore && letterStore.save) letterStore.save(letters); } catch (e) { log('the letter could not be stored: ' + (e && e.message)); return false; }
    log('wrote the recap for the week ending ' + stamp(old.reset) + ' (' + curve.length + ' readings, '
      + ((r.detail && r.detail.hours) || []).length + ' active hours)');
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
// ended at 0%." in a record that is written once and can never be corrected. Guarding it on the
// reading side alone is not enough -- the same nought also reaches the curve through forecast.js
// and build() takes the LATER of the mark and the curve's tail, so it comes back as `end` either
// way. The wire itself is where it stops (extension.js, pctOf, which is what keeps the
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
    V, MAX_LETTERS, MAX_CURVE, MAX_TIME, NAME_BYTES, clipName, saneLetters, saneSeen, stamp, build,
    // the names, which live with the rest of the page's composition (recappage.js)
    label: P.label, span: P.span, dayLabels: P.dayLabels, tokenTotal: P.tokenTotal,
    reset: () => { letters = []; seen = null; letterStore = null; seenStore = null; logLine = null; }
  }
};
