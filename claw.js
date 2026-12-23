// The claw machine: twelve plush Claudes in a pile, one press at a time, and whatever the claw
// brings up goes in the bag until it is sold.
//
// Rules (fixed, agreed with the owner on 2026-12-23):
//  - the machine holds TWELVE DOLLS A WEEK: red, yellow, green and blue two each, navy and purple
//    one each, one cosmic and one rainbow (KINDS). Where each one sits in the pile is drawn from
//    the week's own index (layoutOf), so the pile is different every week and the same in every
//    window and on every install
//  - a doll that is won leaves an EMPTY PLACE until the next restock. Nothing refills mid-week
//  - a press costs PLAY (1,000 credits) and aims at one place that still holds a doll, in the week
//    the screen saw. An empty place, a place that is not in the machine, a press aimed at a machine
//    that has since been restocked and a purse under PLAY are refused
//  - the host's seed decides the press. The RULE wins exactly WIN_NUM of every `price` draws,
//    where price is what the aimed doll sells for, so its chance is WIN_NUM / price; the seeded
//    draw that feeds it is uniform to within a bias counted below (largest at the rainbow, about 2
//    parts in 10,000 of its chance). A miss is a `slip` (it slides off the pile) or a `drop` (it
//    falls on the way to the chute), half and half, from the same seed
//  - a doll that is won goes in the BAG (got[] / sold[] per kind, the mine's shape). Sell takes
//    every doll of one kind at its fixed price, or, with no kind named, the WHOLE BAG in one move
//
// --- why every doll returns the same --------------------------------------------------------------
//
// Under the rule, a press at a doll worth P wins it with probability WIN_NUM / P and is worth P when
// it does, so its expected value is exactly WIN_NUM credits WHATEVER P IS. The return of a press is
// WIN_NUM / PLAY = 965 / 1000 = 96.5% at every doll, with every pile, at every point of the week:
// what is left in the machine changes which dolls can be aimed at and how far apart the outcomes
// are, and nothing at all about what a press is worth. That is the invariant the band is for, and
// it is also why aiming is a matter of taste: a 2,000 doll is a coin flip and the 50,000 one comes
// up about once in fifty-two presses, for the same 35 credits a press kept by the house.
//
// The proof is in test/claw.test.js and it is an ENUMERATION (games/README.md section 7): every
// draw in [0, price) for every kind, as integers, plus every one of the 4,096 piles a week can be
// in and every place still standing in it. That proves the RULE. A Monte Carlo beside it checks
// that the seeded sampler is near the uniform draw the enumeration assumes; how near is counted
// exactly in the next section, and it is nearer than any Monte Carlo the suite can afford would see.
//
// --- why the draw is rejection-sampled, and what is still not exact ------------------------------
//
// cards.rollsFrom hands out k / 2^32 for a 32-bit word k. floor(u * price) would fold the top
// 2^32 mod price words into the low draws, which is about one part in 86,000 at the widest price.
// uniformInt takes k back out (exact: dividing by a power of two and multiplying back loses
// nothing) and throws away the top 2^32 mod n words, which leaves a range that IS a whole number of
// copies of [0, n). The rejected share is under 1.2e-5 at the widest price, so the loop runs once in
// practice. GIVEN UNIFORM WORDS, that step is exact.
//
// THE WORDS ARE NOT EXACTLY UNIFORM, so a press is not exactly WIN_NUM / price either. A seed's
// first word is mulberry32's first output from the state hashSeed makes of it, and that output,
// over the 2^32 states, is not a permutation of the words: at 2,000 it rejects 1,341 states where a
// permutation would reject exactly 2^32 mod 2,000 = 1,296. Counted over every one of the 2^32
// states (2026-12-24), the return of a press by this rule is
//
//      price    return      against 965 / price
//      2,000    96.5001%    +1.1e-6
//      5,000    96.5020%    +2.1e-5
//     20,000    96.5008%    +7.9e-6
//     50,000    96.5188%    +1.95e-4
//
// so the rainbow pays back about 0.02 points more than the rule, and every doll is far inside the
// band (games/README.md section 7). The count takes the hashed states as evenly spread, which
// FNV-1a over the host's seed strings comes close to and is not proved to be. It is kept because
// the rainbow's distance to the band's edge (0.48 points to 97%) is about 25 times its bias, and
// the generator is the one every game draws from (cards.js): a generator of the claw's own would be
// a second source of randomness on the floor, there to make the last 0.02 points exact.
//
// --- THE WEEK IS THE READER'S LOCAL WEEK, FROM MONDAY 00:00 -------------------------------------
//
// The code had one week index already and it is the wrong one to borrow. The market's
// (market.js, varOfDay: Math.floor(day / VAR_DAYS)) counts UTC days from 2026-01-01, which was a
// Thursday, so its week turns at Thursday 00:00 UTC, 09:00 in Seoul. It is the address of a price
// schedule that has to come out the same on every install on earth, and nobody reads it as a week.
// A restock is something the reader waits for and reads off their own calendar.
//
// Local is also what "every window sees the same week" needs. The record lives in the credit
// ledger, which is per machine (nothing calls setKeysForSync), so every window that shares it
// shares one clock and one zone, and the ledger already names its days in local time
// (usage.localDayKey). weekOf works in calendar days rather than in milliseconds, so a DST change
// moves nothing.
//
// AND THE WEEK NEVER GOES BACKWARDS (weekIn). A record carries the week its empty places belong to,
// and the week a window plays in is the later of that and its own clock. A clock set back, or a
// zone change westward across Monday midnight, cannot refill the machine. A clock set forward ends
// the week early, and that costs nothing: the return of a press does not depend on the pile.
//
// --- the seed ---------------------------------------------------------------------------------------
//
// The host makes one per press (deps.random) and it never comes off the wire. A press is born
// settled, like a spin of the slots, so there is no live round to hide it from: the seed reaches
// the screen with the result it decided (the handler's `last`) and on no other reply. The pile is
// NOT a secret. Every doll's place is drawn on the screen before the press, which is the point of
// a claw machine, so the layout is a pure function of the week and nothing else.
//
// --- what the merge keeps (games/claw/host.js writes it, credits.js merges it) ------------------
//
//  - THE EMPTY PLACES OF THE WEEK ARE A UNION (merge). The owner's rule: a doll seen won in any
//    window stays gone for the week. It is the one thing lifted out of a losing record, and it
//    cannot mint anything, because a bit only ever takes a doll OUT of the machine and is in
//    neither the bag nor the money. What it costs is named in merge's own comment
//  - THE BAG AND THE SALES TRAVEL WITH THE WINNING RECORD, WHOLE (got[], sold[], earned), which
//    is the mine's rule: a sale that is dropped takes its credits and its dolls back together
//  - THE FEE IS NOT IN THE RECORD. It goes to the bank, the per-window grow-only counters, in the
//    same write (credits.js; games/README.md section 3 point 3: "the bank is right for a fee").
//    This is the forge's arrangement, and the forge was the one other stored game whose outcome
//    was a roll. A fee kept in the record can be taken back by a dropped move, and here a move can
//    be dropped ON PURPOSE: press in one window, see a miss, press in a second window whose copy
//    has not seen the first write yet, and the second record wins the tie and erases the miss with
//    its fee. Every miss would be free. In the bank, every press costs PLAY exactly once whichever
//    record survives, so there is nothing to gain by colliding. The mine keeps its purchases in
//    the record because a purchase is not a roll: making it twice buys the same step
'use strict';
const C = require('./cards');

const OPS = Object.freeze(['play', 'sell']);

// What a press costs, in credits. One price for every place in the machine
const PLAY = 1000;

// The press wins with probability WIN_NUM / price. Written as the numerator because that is what
// makes the return the same at every doll (see the header): WIN_NUM / PLAY is the whole return
const WIN_NUM = 965;

// The return, exact. The same at every doll and every pile, so it is one figure
const RTP = Object.freeze({ num: WIN_NUM, den: PLAY });

// --- the dolls ------------------------------------------------------------------------------------

// One row per kind: the drawing it is (sprites.js's crab_astro_<kind>), what it sells for and how
// many of it the machine holds a week. The ROW is the index everything else counts by (the bag,
// the layout), so a new kind goes on the END or every stored bag reads one row off
//
// THE NAME IS THE SHOP'S FORM, "<Colour> Claude", because these are the same drawings the shop sells
// as appearances (shop.js, CREW names two of them) and one picture with two names is two things to a
// reader. test/claw.test.js holds the two the shop names to the shop's own spelling.
// THE ROWS RUN CHEAPEST FIRST and the test holds that too: the screen reads the list backwards to
// put the dearest pile first in a bag that is cut off at the narrow end (games/claw/panel.js)
const KINDS = Object.freeze([
  { kind: 'red', name: 'Red Claude', price: 2000, stock: 2 },
  { kind: 'yellow', name: 'Yellow Claude', price: 2000, stock: 2 },
  { kind: 'green', name: 'Green Claude', price: 2000, stock: 2 },
  { kind: 'blue', name: 'Blue Claude', price: 2000, stock: 2 },
  { kind: 'navy', name: 'Navy Claude', price: 5000, stock: 1 },
  { kind: 'purple', name: 'Purple Claude', price: 5000, stock: 1 },
  { kind: 'cosmic', name: 'Cosmic Claude', price: 20000, stock: 1 },
  { kind: 'rainbow', name: 'Rainbow Claude', price: 50000, stock: 1 }
].map(Object.freeze));
const ROWS = KINDS.length;

// The machine before it is shuffled: one entry per doll, holding its row
const STOCK = Object.freeze(KINDS.reduce((out, k, row) => {
  for (let i = 0; i < k.stock; i++) out.push(row);
  return out;
}, []));
const SLOTS = STOCK.length;
// Every place empty. The empty places of a week are a bitmask, one bit per place
const FULL = (1 << SLOTS) - 1;

function kindRow(kind) {
  for (let i = 0; i < ROWS; i++) if (KINDS[i].kind === kind) return i;
  return -1;
}

function gcd(a, b) { return b ? gcd(b, a % b) : a; }

// The chance as a percentage, in exact decimal. Every price here is 2^a x 5^b, so the expansion
// terminates; a price that did not would make a rounded figure sit next to an exact rule, so the
// table check below refuses one at load rather than printing it
function pctOf(num, den) {
  let rem = (num * 100) % den;
  let out = String(Math.floor((num * 100) / den));
  if (rem) out += '.';
  for (let i = 0; rem && i < 6; i++) {
    rem *= 10;
    out += Math.floor(rem / den);
    rem %= den;
  }
  if (rem) throw new Error('claw: ' + num + '/' + den + ' is not a terminating percentage');
  return out + '%';
}

// The same chance to THREE SIGNIFICANT FIGURES, rounded half up, for the screen's folded table
// (48.25% prints as 48.3%). Worked in integers here so the panel neither divides nor rounds. Every
// chance in this game is at least 1%, which the table check below holds, so the figure always has a
// whole part and the digits after the point are only ever cut, never padded with leading zeros
function oddsOf(num, den) {
  const whole = Math.floor((num * 100) / den);
  if (whole < 1) throw new Error('claw: ' + num + '/' + den + ' is under 1%');
  let dec = Math.max(0, 3 - String(whole).length);
  let n = Math.floor((2 * num * 100 * Math.pow(10, dec) + den) / (2 * den));
  // rounding up can add a digit (9.995 -> 10.00): one decimal fewer says the same thing in three
  if (String(n).length > 3 && dec > 0) {
    dec -= 1;
    n = Math.floor((2 * num * 100 * Math.pow(10, dec) + den) / (2 * den));
  }
  const s = String(n);
  return (dec ? s.slice(0, s.length - dec) + '.' + s.slice(s.length - dec) : s) + '%';
}

// The table is the whole game, so a typo in it is checked when the module loads. The band is
// asserted in integers for the reason the wheel gives: a float should not decide it
(function checkTable() {
  if (100 * WIN_NUM < 96 * PLAY || 100 * WIN_NUM > 97 * PLAY) throw new Error('claw: the return is outside 96-97%');
  if (SLOTS !== 12) throw new Error('claw: the machine holds ' + SLOTS + ' dolls, not 12');
  for (const k of KINDS) {
    if (!Number.isSafeInteger(k.price) || k.price <= WIN_NUM) throw new Error('claw: ' + k.kind + ' would win more than always');
    if (k.price > 4294967296) throw new Error('claw: ' + k.kind + ' is priced past what one draw can cover');
    if (!Number.isSafeInteger(k.stock) || k.stock < 1) throw new Error('claw: ' + k.kind + ' has no stock');
    pctOf(WIN_NUM, k.price);
    oddsOf(WIN_NUM, k.price);
  }
})();

// The rulebook the screen draws: built once, never changes. The chance goes as num/den, reduced,
// AND as the host's own percentage text, exact (`pct`) and to three figures (`odds`, what the fold
// prints), so the panel neither divides nor rounds
const KIND_VIEWS = Object.freeze(KINDS.map((k) => {
  const g = gcd(WIN_NUM, k.price);
  return Object.freeze({
    kind: k.kind, name: k.name, sprite: 'crab_astro_' + k.kind, price: k.price, stock: k.stock,
    chance: Object.freeze({ num: WIN_NUM / g, den: k.price / g }),
    pct: pctOf(WIN_NUM, k.price),
    odds: oddsOf(WIN_NUM, k.price)
  });
}));

// --- the week -------------------------------------------------------------------------------------

const DAY_MS = 86400000;
// 1970-01-05 was a Monday, and it is day 4 counted from 1970-01-01. Week 0 starts there
const MONDAY_DAY = 4;
// No record names a week past this. A million weeks is nineteen thousand years
const MAX_WEEK = 1e6;

// Which week a moment is in, on the LOCAL calendar, Monday first. The date is read off the local
// fields and counted as a calendar day, so a 23- or 25-hour day is still one day
function weekOf(ms) {
  const d = new Date(ms);
  const day = Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS);
  return Math.floor((day - MONDAY_DAY) / 7);
}

// When the week after `week` starts: local midnight of its Monday. For the screen's "restocks"
function restockAt(week) {
  return new Date(1970, 0, 1 + MONDAY_DAY + 7 * (week + 1)).getTime();
}

// THE WEEK A WINDOW PLAYS IN: the later of the record's and the clock's (see the header). A clock
// that reads before 1970 or is not a number counts as week 0, which the record then outranks
function weekIn(rec, clockWeek) {
  const clock = Number.isSafeInteger(clockWeek) && clockWeek > 0 ? Math.min(clockWeek, MAX_WEEK) : 0;
  return Math.max(rec ? rec.week : 0, clock);
}

// The empty places in `week`. A record written in an earlier week says nothing about this one: the
// machine has been restocked since, so every place is full again
function pulledIn(rec, week) {
  return rec && rec.week === week ? rec.pulled : 0;
}

function popcount(mask) {
  let n = 0;
  for (let m = mask; m; m &= m - 1) n += 1;
  return n;
}

// Which row sits in each place this week. Public and deterministic: the same week is the same pile
// in every window. The shuffle's own small bias does not matter here, because the return of a press
// does not depend on where anything is
function layoutOf(week) {
  return C.shuffle(STOCK, 'claw-week-' + week);
}

// --- the press ------------------------------------------------------------------------------------

const TWO32 = 4294967296;

// The seed's stream as whole 32-bit words. Exact: rollsFrom divides a uint32 by 2^32
function wordsOf(seed) {
  const roll = C.rollsFrom(seed);
  return () => roll() * TWO32;
}

// A uniform integer in [0, n), exactly so when the words are uniform (the header says how near they
// are). Exported so a test can hand it words
function uniformInt(next, n) {
  const limit = TWO32 - (TWO32 % n);
  for (;;) {
    const k = next();
    if (k < limit) return k % n;
  }
}

// THE WHOLE RULE OF A PRESS, on one draw. Exported so the test can walk every draw there is
function judge(draw) {
  return draw < WIN_NUM;
}

// What a seed does to a press at `row`. The second word splits a miss in two, exactly in half
function resultOf(seed, row) {
  const next = wordsOf(seed);
  if (judge(uniformInt(next, KINDS[row].price))) return 'win';
  return uniformInt(next, 2) === 0 ? 'slip' : 'drop';
}

// The press, worked out but not applied: which week, which doll and what happened. act() applies
// this, and the host reads the same answer for the screen, so the two cannot disagree. It assumes
// whyNot has passed and that the host put a seed on the move
function playOf(rec, op, clockWeek) {
  const week = weekIn(rec, clockWeek);
  const row = layoutOf(week)[op.slot];
  return {
    week, slot: op.slot, row, kind: KINDS[row].kind,
    result: resultOf(op.seed, row), seed: op.seed
  };
}

// --- the record -------------------------------------------------------------------------------------
//
//   by       the window that last wrote it. The host fills it in; this module invents nothing
//   moves    accepted writes. The merge clock: it only grows, and a window writes exactly one record
//            per move count, so (moves, by) is the record's name
//   week     the week `pulled` belongs to. Only rises (weekIn)
//   pulled   the places emptied in that week, one bit each
//   earned   credits SELLING has paid out. IN the record, so a sale the merge drops pays nothing
//   got[]    how many of each kind the claw has brought up, for ever
//   sold[]   how many of each kind have been sold, for ever. What is held is got - sold, and the
//            two only rise: a dropped sale takes `sold` and `earned` back together because they are
//            fields of one record (the mine's bag, mine.js)
//
// NOT IN HERE: what a press cost. That is the bank's (see the header, and credits.js)
const REPLICA_RE = /^[0-9a-f]{16}$/;
const REC_FIELDS = Object.freeze(['moves', 'week', 'pulled', 'earned']);
const BAG_FIELDS = Object.freeze(['got', 'sold']);
// What clean() will believe. A write a second for thirty years; nineteen thousand years of weeks;
// a thousand times the casino's largest jackpot; one count per row past anything a press could reach
const REC_CEIL = Object.freeze({ moves: 1e9, week: MAX_WEEK, pulled: FULL, earned: 1e15 });
const MAX_COUNT = 1e12;

function zeroBag() { const out = []; for (let i = 0; i < ROWS; i++) out.push(0); return out; }

// A reader who has never pressed. Week 0 is outranked by any clock (weekIn)
function fresh(by) {
  return {
    by: by == null ? '' : String(by),
    moves: 0, week: 0, pulled: 0, earned: 0, got: zeroBag(), sold: zeroBag()
  };
}

// --- the bag ---------------------------------------------------------------------------------------

function heldOf(rec, row) {
  if (!rec || row < 0 || row >= ROWS) return 0;
  const n = rec.got[row] - rec.sold[row];
  return n > 0 ? n : 0;
}
function valueOf(rec, row) { return heldOf(rec, row) * KINDS[row].price; }
function bagValue(rec) { let v = 0; for (let i = 0; i < ROWS; i++) v += valueOf(rec, i); return v; }

// --- what may be done ------------------------------------------------------------------------------

// Why `op` cannot be done, or null. `budget` is what this game may spend (left out: no limit, which
// is how act() asks); written as !(a <= b) so a NaN budget, a broken ledger, refuses. `clockWeek` is
// the host's clock, read once per message, and never anything off the wire: the week a press
// carries is only ever COMPARED with it (whyNotPlay), never used to work anything out
function whyNot(rec, op, budget, clockWeek) {
  const name = op && typeof op === 'object' ? op.op : null;
  if (OPS.indexOf(name) < 0) return 'unknown action';
  if (!rec) return 'the machine is not ready';
  if (name === 'sell') return whyNotSell(rec, op);
  return whyNotPlay(rec, op, budget, clockWeek);
}

// THE PLACE COMES OFF THE WIRE, so it is checked against the machine rather than trusted.
// AND SO DOES THE WEEK THE SCREEN AIMED IN. A place is only an index, and a restock deals a new pile
// (layoutOf), so slot 6 of last week's machine and slot 6 of this week's are different dolls. A
// press sent in the last second of Sunday and read after midnight would be judged, and charged,
// against a doll the reader never aimed at. A press that names any week but the one the machine is
// in now is refused before anything else about the machine is read, and before the host mints a
// seed for it; the reply carries the new machine, so the screen redraws it. A week AHEAD of the
// host's (a clock set back after the screen was drawn) gets the same sentence, because what the
// reader has to do is the same: look at the machine again
function whyNotPlay(rec, op, budget, clockWeek) {
  const slot = op.slot;
  if (!Number.isSafeInteger(slot) || slot < 0 || slot >= SLOTS) return 'there is no such place in the machine';
  const week = weekIn(rec, clockWeek);
  if (!Number.isSafeInteger(op.week)) return 'the press does not say which machine it was aimed at';
  if (op.week !== week) return 'the machine was restocked';
  const pulled = pulledIn(rec, week);
  if (pulled === FULL) return 'the machine is empty until it is restocked';
  if (pulled & (1 << slot)) return 'that one has already been won this week';
  const room = budget == null ? Infinity : budget;
  if (!(PLAY <= room)) return 'not enough credits';
  return null;
}

// THE KIND COMES OFF THE WIRE TOO. A sale spends nothing, so no budget is read.
// NO KIND AT ALL IS THE WHOLE BAG, which is the one button the screen has (games/claw/panel.js).
// Only a kind that is absent means that: a null, a number or a name this table does not have is a
// message that tried to name a kind and got it wrong, and it is refused as one
function whyNotSell(rec, op) {
  if (op.kind === undefined) return bagValue(rec) > 0 ? null : 'nothing to sell';
  const row = typeof op.kind === 'string' ? kindRow(op.kind) : -1;
  if (row < 0) return 'there is nothing of that kind';
  if (heldOf(rec, row) <= 0) return 'nothing to sell';
  return null;
}

// Plays or sells. Never mutates its input, and hands the SAME object back when the move is not
// allowed, so the host can test for identity before it writes anything (and charges anything).
// A press with no seed is the host's fault rather than a draw, so it throws instead of rolling one
function act(rec, op, clockWeek) {
  if (whyNot(rec, op, null, clockWeek)) return rec;
  if (op.op === 'sell') return sell(rec, op.kind === undefined ? allRows() : [kindRow(op.kind)]);
  if (typeof op.seed !== 'string' || !op.seed) throw new TypeError('claw: a press needs the host\'s seed');
  return press(rec, playOf(rec, op, clockWeek));
}

// A press applied. A miss changes the pile not at all, and the record still moves to the week it
// was played in, which is what keeps the week from ever going back in storage
function press(rec, p) {
  const base = pulledIn(rec, p.week);
  const won = p.result === 'win';
  const got = rec.got.slice();
  if (won) got[p.row] = Math.min(got[p.row] + 1, MAX_COUNT);
  return Object.assign({}, rec, {
    moves: rec.moves + 1, week: p.week, pulled: won ? base | (1 << p.slot) : base,
    got, sold: rec.sold.slice()
  });
}

function allRows() { const out = []; for (let i = 0; i < ROWS; i++) out.push(i); return out; }

// What a sale would pay, for the screen. Read off the record BEFORE the sale. With no kind it is the
// whole bag, and the event says so with a null kind rather than leaving the field out
function saleOf(rec, kind) {
  if (kind === undefined) {
    let count = 0;
    for (let i = 0; i < ROWS; i++) count += heldOf(rec, i);
    return { kind: null, count, pay: bagValue(rec) };
  }
  const row = kindRow(kind);
  const count = heldOf(rec, row);
  return { kind, count, pay: count * (row >= 0 ? KINDS[row].price : 0) };
}

// Sells every doll of the given rows at their fixed prices, as ONE move: one kind, or the whole bag.
// `sold` and `earned` rise in one write, so the pair cannot come apart: a merge that drops this write
// drops both and the dolls are back, which is the same for one row as for all of them
function sell(rec, rows) {
  const sold = rec.sold.slice();
  let pay = 0;
  for (const row of rows) {
    const n = heldOf(rec, row);
    if (n <= 0) continue;
    sold[row] = Math.min(sold[row] + n, MAX_COUNT);
    pay += n * KINDS[row].price;
  }
  if (pay <= 0) return rec;
  return Object.assign({}, rec, {
    moves: rec.moves + 1, got: rec.got.slice(), sold,
    earned: Math.min(rec.earned + pay, REC_CEIL.earned)
  });
}

// --- storage: the rules credits.js calls rather than copies ---------------------------------------

// A stored record, field by field, or null for a reader who has never pressed. Rebuilt rather than
// copied, so a "__proto__" in the stored JSON cannot ride along.
// WHAT THIS DROPS IS A TRAP FOR A LATER BUILD. A bag row past ROWS is not read, and a `pulled` past
// FULL (a bit for a thirteenth place) is read as 0: every empty place of the week, not just the new
// one. A window left unreloaded runs THIS build against the newer one's record and writes back what
// it read (games/README.md section 6, "A field written for a build that is already shipped"), so a
// ninth kind would leave the bag and a thirteenth place would refill the machine mid-week. A build
// that adds either needs a shape this one can still read, by the three rules of that section
function clean(rec) {
  if (!rec || typeof rec !== 'object') return null;
  const out = fresh(REPLICA_RE.test(rec.by) ? rec.by : '');
  for (const k of REC_FIELDS) {
    const n = rec[k];
    out[k] = (Number.isSafeInteger(n) && n > 0 && n <= REC_CEIL[k]) ? n : 0;
  }
  for (const k of BAG_FIELDS) {
    const src = Array.isArray(rec[k]) ? rec[k] : [];
    for (let i = 0; i < ROWS; i++) {
      const n = src[i];
      out[k][i] = (Number.isSafeInteger(n) && n > 0 && n <= MAX_COUNT) ? n : 0;
    }
  }
  // what is stored is a record this module could have written: nothing sold that was never won
  for (let i = 0; i < ROWS; i++) if (out.sold[i] > out.got[i]) out.sold[i] = out.got[i];
  return out;
}

function load(rec) { return clean(rec) || fresh(''); }

function save(rec) {
  const out = { by: rec.by };
  for (const k of REC_FIELDS) out[k] = rec[k];
  for (const k of BAG_FIELDS) out[k] = rec[k].slice();
  return out;
}

// Is `inc` the later of two records? More moves, then the larger writer id, which is random per
// activation and favours neither window and neither outcome: NOTHING THAT DEPENDS ON HOW A PRESS
// CAME OUT MAY BE ASKED BEFORE `by`, or two colliding presses would keep the luckier one. What
// comes after only separates copies of ONE record (the same name with the week's union folded in,
// which has the most bits) and records a hand-edited store put under the same name
function newer(inc, cur) {
  if (!inc) return false;
  if (!cur) return true;
  if (inc.moves !== cur.moves) return inc.moves > cur.moves;
  if (inc.by !== cur.by) return inc.by > cur.by;
  if (inc.week !== cur.week) return inc.week > cur.week;
  const a = popcount(inc.pulled), b = popcount(cur.pulled);
  if (a !== b) return a > b;
  if (inc.pulled !== cur.pulled) return inc.pulled > cur.pulled;
  return inc.earned > cur.earned;
}

function same(a, b) {
  if (!a || !b) return a === b;
  if (a.by !== b.by) return false;
  for (const k of REC_FIELDS) if (a[k] !== b[k]) return false;
  for (const k of BAG_FIELDS) for (let i = 0; i < ROWS; i++) if (a[k][i] !== b[k][i]) return false;
  return true;
}

// The later record WHOLE, with ONE exception: the empty places of the latest week either copy
// knows about are the UNION of both (the owner's rule, 2026-12-23). The bag and `earned` are the
// winner's and nothing of the loser's is added to them.
//
// WHAT THE UNION COSTS. A press the merge drops did not happen, so its doll is in nobody's bag; if
// it was a win, its place still stays empty until the restock. The doll is gone from the week
// rather than handed back. It is a doll and not a credit, and it needs two windows pressing inside
// one storage round trip, but it is the one way this merge loses something, so it is said here
function merge(cur, inc) {
  if (!inc) return cur || null;
  const win = cur && !newer(inc, cur) ? cur : inc;
  const out = Object.assign({}, win, { got: win.got.slice(), sold: win.sold.slice() });
  if (!cur) return out;
  const week = Math.max(cur.week, inc.week);
  out.week = week;
  out.pulled = pulledIn(cur, week) | pulledIn(inc, week);
  return out;
}

// Did the record THIS window wrote survive? The pair (moves, by) and nothing else: the union can
// add places to a record that survived, and it is still that record
function kept(mine, landed) {
  return !!mine && !!landed && landed.moves === mine.moves && landed.by === mine.by;
}

// What the machine has added to the balance through the record: the sales. The presses are the
// bank's and are counted there (credits.js, bankNet)
function netOf(rec) {
  return rec ? rec.earned : 0;
}

// --- what the webview sees ------------------------------------------------------------------------

// The bag, one row per kind in KINDS order, empty rows included so a row keeps its place
function bagOf(rec) {
  return KINDS.map((k, row) => ({ kind: k.kind, held: heldOf(rec, row), worth: valueOf(rec, row) }));
}

// The pile as it stands this week: which doll is in each place and whether it is still there
function slotsOf(week, pulled) {
  return layoutOf(week).map((row, slot) => ({
    slot, kind: KINDS[row].kind, pulled: !!(pulled & (1 << slot))
  }));
}

// EVERYTHING HERE IS PUBLIC. The pile is drawn before the press (see the header), the rulebook is
// fixed, and the one seed the screen is ever shown arrives inside `last`, with the result it already
// decided. `last` and `sale` are the HANDLER's events for the reply that carries them and are null on
// every other one, so a reload or a broadcast never plays a press a second time.
// NO VERDICT ON THE PURSE IS IN HERE. Whether Grab is open is the floor's rule for every screen
// (webview.js, gameHeld): gameReply sends `free` beside the state, the floor keeps it live as
// CUC.free, and the panel compares that with `price`, as the mine's and the market's do, so a credit
// minted while the screen is up opens the button without a reply. A figure frozen into the view would
// be a second answer to the same question, and the stale one. The press itself is still the host's
// to allow (whyNot, with the budget read at the moment it arrives). So this takes no `free`, and the
// host's viewer drops the one gameReply hands it (games/claw/host.js, reply)
function view(rec, clockWeek, last, sale) {
  const r = rec || fresh('');
  const week = weekIn(r, clockWeek);
  const pulled = pulledIn(r, week);
  return {
    price: PLAY, week, restock: restockAt(week), left: SLOTS - popcount(pulled),
    slots: slotsOf(week, pulled), kinds: KIND_VIEWS, rtp: RTP,
    bag: bagOf(r), bagWorth: bagValue(r),
    last: last || null, sale: sale || null
  };
}

module.exports = {
  // the game
  OPS, PLAY, WIN_NUM, RTP, KINDS, KIND_VIEWS, ROWS, STOCK, SLOTS, FULL,
  kindRow, pctOf, oddsOf, layoutOf, weekOf, restockAt, weekIn, pulledIn, popcount,
  uniformInt, wordsOf, judge, resultOf, playOf, saleOf,
  whyNot, act, heldOf, bagValue, view,
  // the record
  REC_FIELDS, BAG_FIELDS, REC_CEIL, MAX_COUNT, MAX_WEEK,
  fresh, clean, load, save, newer, same, merge, kept, netOf
};
