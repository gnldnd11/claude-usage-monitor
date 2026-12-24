// Credit ledger and sweep. Knows nothing about vscode, so it can be tested headless.
//
// The ledger is a record of what has been seen, not a value recomputed from the transcripts
// every time: depending on Claude Code's settings, transcripts are deleted after 30 days.
const fs = require('fs');
const path = require('path');
const U = require('./usage');
// The coin market owns its own record's rules (clean, newer, merge, same, netOf) the way this file
// owns the sword's, and they are required in rather than copied: a record whose merge is written
// twice is a record with two answers. market.js requires nothing at all, so this cannot be a cycle
const market = require('./market');
// ...and the shop owns its own the same way, for a stricter reason: a purchase can empty the whole
// purse, so both halves of it (what was bought and what it cost) have to be adopted and dropped
// together. shop.js requires nothing at all either, so this cannot be a cycle
const shop = require('./shop');
// ...and the mine the same way again. It is the one record here whose game reads the ledger BACK
// (`weightedTotal` below is its ruler), so the direction of the require matters: mine.js requires
// nothing at all, takes the token count as an argument, and this cannot be a cycle either
const mine = require('./mine');
// ...and the claw machine's, the same way once more. claw.js requires cards.js and nothing else, so
// this cannot be a cycle either. Its record carries the week's empty places, the bag and what the
// sales paid; what a press COSTS is not in it but in `bank`, the forge's arrangement (claw.js)
const claw = require('./claw');
// ...and the Christmas gift's, the one record here that only ever pays. gift.js requires nothing, so
// this cannot be a cycle either. Its record says THAT the PC opened the gift and never HOW MUCH: the
// amount is gift.js's constant, so no figure on disk can raise it
const gift = require('./gift');

// Credits are weighted like API list prices: input 1, output 5, cache write 1.25, cache read 0.1.
// Every current model prices output at 5x input; a cache write is 1.25x at the 5-minute TTL (the
// 1-hour TTL's 2x is ignored, the ledger cannot tell them apart), and Fable 5.1's 0.025x cache read
// is ignored too. Credits are a game currency, not a bill, so one fixed set of weights for every model.
// Weights are kept as integers over WEIGHT_DEN so the sum is exact (0.1 has no float representation)
const WEIGHT_DEN = 20;
const WEIGHT_NUM = { input: 20, output: 100, cache_creation: 25, cache_read: 2 };
// every counted field needs a weight, or the sum silently turns into NaN
for (const [k] of U.USAGE_FIELDS) if (!Number.isInteger(WEIGHT_NUM[k])) throw new Error('credits: no weight for ' + k);
// 1 credit = CREDIT_UNIT weighted tokens. Raised tenfold in 1.24.0 (it was 100,000 weighted tokens
// a credit): the same work now earns ten times the credits, while every price in the casino stays
// where it was. Nothing migrates, because the ledger stores raw tokens per day and prices them
// here on every read, so the past re-prices with this line and a balance earned under the old rate
// comes back ten times larger on its own
const CREDIT_UNIT = 10_000;

const LEDGER_KEY = 'creditLedgerV1';

// Bytes read per chunk. Transcripts over 60MB exist (largest measured: 122MB), so none is read whole.
// Slices stop between chunks, so one chunk's processing time is how far a slice can overrun its
// 40ms budget. Measured 2026-09-22, full 1.4GB sweep: slice max 53ms at 8MB, 44ms at 4MB,
// 42ms at 2MB, with total work 1.3-1.4s for all three
const SWEEP_CHUNK_BYTES = 4 * 1024 * 1024;
const USAGE_NEEDLE = Buffer.from('"usage"');
const NEWLINE = 0x0a;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

// --- ledger --------------------------------------------------------------------
// Shape: { days: { 'YYYY-MM-DD': {input, output, cache_creation, cache_read} }, backfilled, sweptAt,
//          bank: { [replicaId]: { won, lost, hands } },
//          forge: { by, level, moves, tries, spent, heat, best, broke, earned },
//          market: { by, pos: { CODE: {amount, entryTicks, at} }, moves, trades, staked, earned, best, at },
//          shop: { by, owned: { 'mascot:float': 1 }, moves, spent },
//          mine: { by, moves, rungs, step, anchorTok, anchorDepth, claimedTo, bonus, spent, earned, finds, got[], sold[] },
//          claw: { by, moves, week, pulled, earned, got[], sold[] },
//          gift: { 'xmas-2026': 1 } or null }
// Raw tokens per day are stored, not credits, so a changed rate or weighting also re-prices the past.
// `days` is not per Claude account, and cannot be: a day's cell is the largest figure any reader has
// seen for that day, which is what lets several windows count the same day without crediting it
// twice. Someone who moves Claude Code's configuration directory between two accounts
// (CLAUDE_CONFIG_DIR, 1.29.0) therefore has one row per day holding the busier of the two accounts
// rather than the sum. That is under-counting and never over-counting, and no figure here can fall,
// which is the property that matters: credits are a game currency earned by the person, so one
// person has one purse (`bank`, `market`, what the forge paid) whichever account did the work.
// What is NOT allowed to carry across is `backfilled` and `sweptAt`, which are claims about the
// directory they were counted from; extension.js keeps the directory beside them and counts a new
// one from the start.
// `bank` holds game results. They can go down as well as up, which a per-day max merge cannot
// express, so each window (replica) keeps its own won/lost/hands counters that only grow and only
// that window raises: a grow-only counter per replica, merged field by field with max like days.
// One key per activation that played at least one hand; keys are never removed (no path deletes them).
// Replica ids are 16 hex characters (extension.js makes them): anything else, "__proto__" included, is dropped.
// `forge` HELD THE SWORD, AND THE FORGE IS GONE. The game was abolished on 2026-11-13 (version
// 1.25.0) and forge.js, games/forge/ and the sword's own screen went with it. Every line of the
// record below stayed, and so did its `earned` term in the balance, and that is the point of this
// paragraph: `earned` is credits the shop really paid a player for swords they really made, and it
// is part of their balance the same way a win at the tables is. Deleting the record would not
// delete a game, it would take money off 569 installs. A player who never forged has `forge: null`
// and reads none of this; a player who did keeps what they earned and simply has nowhere to spend
// an attempt any more.
// Nothing here reaches for forge.js, and nothing ever did: the storage rules are this file's own
// (test/credits.test.js proves them), so the engine could go without touching them. Treat the whole
// forge block as a closed ledger: it merges and it is read, and no new path writes to it.
//
// What the record was, for whoever reads the rules below: the one thing in the casino that outlived
// a window, so it was stored rather than kept in memory like a round. Its level went up AND down,
// so neither a max nor a grow-only counter could carry it, and there is one record rather than one
// per replica because the player had one sword: a sword per window would be four swords.
// It merges as a register instead: the copy with more `moves` wins WHOLE, `moves` being a count of
// accepted moves that only ever grows, with `tries` and `best` maxed across both so a lifetime
// figure never falls back. What a true collision cost (two windows forging in the same instant) is
// the losing window's attempt: that level change is dropped.
// The FEE for that dropped attempt is not given back, and should not be: it is in `bank`, where
// every window has grow-only counters of its own, and the window really did pay to make the
// attempt. A SALE is the other way round. Its payout is `earned` INSIDE this record, so it is
// adopted with the record and dropped with it. Counted in the bank instead, it would be money from
// nowhere twice over: two windows selling one sword would each bank a payout, and a sale whose
// sword came back would leave the player holding both the sword and the price of it. The balance
// reads `earned` straight out of the surviving record (creditSummary), so one sword pays once.
// Other future keys go next to these; the merge below keeps unknown keys.
const REPLICA_RE = /^[0-9a-f]{16}$/;
const BANK_FIELDS = ['won', 'lost', 'hands'];
const FORGE_FIELDS = ['level', 'moves', 'tries', 'spent', 'heat', 'best', 'broke', 'earned'];
// The lifetime figures, maxed rather than adopted with the winning record. `earned` is deliberately
// NOT one of them: maxing it is the bug this field was moved out of the bank to fix, because it
// would keep a dropped sale's money next to the sword that sale did not take.
// `heat` and `spent` are not either, and for the same shape of reason: they belong to the sword in
// hand. A maxed `heat` would hand the kept sword the dropped sword's gauge, which is odds nobody
// paid for, and a maxed `spent` would put a dead sword's bill on a live one.
// `broke` is maxed, not added: two windows that break the same sword broke ONE sword
const FORGE_MAX_FIELDS = ['tries', 'best', 'broke'];

// `market` holds the coin wallet (market.js), and it is here for the same reason the sword is: a
// position is the player's property, not a round, so it outlives the window and several windows
// share one. Its merge is the sword's register merge (more `moves` wins whole, a tie to the larger
// writer id) with ONE difference, which is that nothing is maxed across the two copies: there is no
// lifetime figure in a wallet that a dropped move could walk backwards, and maxing `best` would
// print the price of a sale that was dropped and never paid.
// BOTH halves of a trade live in the record (`staked` and `earned`), so the balance is
// earned - staked (market.netOf) and a dropped move costs and pays nothing. That is stricter than
// the sword, where the fee rides the bank's grow-only counters instead: a dropped forge attempt
// costs its small fixed fee and should, while a dropped buy would charge a stake that can be the
// whole purse and hand back nothing.
// The rules are market.js's and are called, not copied: see the require at the top of this file

function cleanTokens(t) {
  const out = U.zeroTokens();
  if (!t || typeof t !== 'object') return out;
  for (const [k] of U.USAGE_FIELDS) {
    const n = t[k];
    out[k] = (typeof n === 'number' && isFinite(n) && n > 0) ? n : 0;
  }
  return out;
}

function cleanCounter(c) {
  const out = { won: 0, lost: 0, hands: 0 };
  if (!c || typeof c !== 'object') return out;
  for (const k of BANK_FIELDS) out[k] = (Number.isInteger(c[k]) && c[k] > 0) ? c[k] : 0;
  return out;
}

function cleanBank(b) {
  const out = {};
  if (!b || typeof b !== 'object') return out;
  for (const id in b) if (REPLICA_RE.test(id)) out[id] = cleanCounter(b[id]);
  return out;
}

// A stored sword, field by field, or null for a player who has never forged. Only these fields
// travel: anything else a future version puts in a record is dropped here rather than carried into
// another window's sword, and the record is rebuilt rather than copied, so a "__proto__" in the
// stored JSON cannot ride along.
// What a level MEANT was forge.js's business (it pulled one above its own ladder back to the top).
// That engine is gone, so nothing clamps a stored level any more and nothing needs to: this is only
// the shape, and a level is only ever read back out as a number nobody spends
function cleanForge(f) {
  if (!f || typeof f !== 'object') return null;
  const out = { by: REPLICA_RE.test(f.by) ? f.by : '' };
  for (const k of FORGE_FIELDS) out[k] = (Number.isSafeInteger(f[k]) && f[k] > 0) ? f[k] : 0;
  return out;
}

// Is `inc` the later of two swords? More moves is later, full stop: a move only ever adds one and
// never takes it back, so this is a clock that cannot run backwards.
// A tie goes to the larger writer id, which is random per activation (extension.js makes it) and so
// favours neither window and neither outcome: a player who forges in two windows at the same instant
// gets one of the two rolls, not the better of them.
// (moves, by) names a record on its own under any play, because a window makes exactly one record
// per move count. The last two comparisons only ever separate two records that a hand-edited store
// put under the same pair, and they are here so the merge settles on one of them instead of two
// windows writing each other's copy back and forth forever
function forgeNewer(inc, cur) {
  if (!inc) return false;
  if (!cur) return true;
  if (inc.moves !== cur.moves) return inc.moves > cur.moves;
  if (inc.by !== cur.by) return inc.by > cur.by;
  if (inc.level !== cur.level) return inc.level > cur.level;
  return inc.spent > cur.spent;
}

function sameForge(a, b) {
  if (!a || !b) return a === b;
  if (a.by !== b.by) return false;
  for (const k of FORGE_FIELDS) if (a[k] !== b[k]) return false;
  return true;
}

// The later record, whole, with the lifetime figures raised to the highest either side has seen.
// Raising them cannot upset the order: it never touches `moves` or `by`, so the result is still the
// later of the two and merging it again with either input changes nothing (idempotent, and the same
// whichever order the two arrive in)
function mergeForge(cur, inc) {
  if (!inc) return cur || null;
  const out = Object.assign({}, forgeNewer(inc, cur) ? inc : cur);
  for (const k of FORGE_MAX_FIELDS) {
    if (cur && cur[k] > out[k]) out[k] = cur[k];
    if (inc[k] > out[k]) out[k] = inc[k];
  }
  // a best that is below the sword in hand would be a record high that never happened
  if (out.level > out.best) out.best = out.level;
  return out;
}

// What comes out of globalState may have been written by another version. Fix the shape at the boundary
function normalizeLedger(raw) {
  const src = (raw && typeof raw === 'object') ? raw : {};
  const srcDays = (src.days && typeof src.days === 'object') ? src.days : {};
  const days = {};
  for (const k in srcDays) if (DAY_RE.test(k)) days[k] = cleanTokens(srcDays[k]);
  const sweptAt = (typeof src.sweptAt === 'number' && isFinite(src.sweptAt)) ? src.sweptAt : 0;
  return Object.assign({}, src, {
    days, backfilled: src.backfilled === true, sweptAt,
    bank: cleanBank(src.bank), forge: cleanForge(src.forge), market: market.clean(src.market),
    shop: shop.clean(src.shop), mine: mine.clean(src.mine), claw: claw.clean(src.claw),
    gift: gift.clean(src.gift)
  });
}

// Field-wise max of `inc` over `cur` (both clean). Returns the merged copy, or null if nothing grew
function maxFields(cur, inc, fields) {
  let next = null;
  for (const k of fields) {
    if (inc[k] > cur[k]) { next = next || Object.assign({}, cur); next[k] = inc[k]; }
  }
  return next;
}

// Per-day, per-field max merge. Several VS Code windows read the same transcripts and compute the
// same value for the same day; adding would credit it once per window, max gives the same result
// however many times it is applied (idempotent).
// Returns { ledger, changed }; changed === false means there is nothing to write
function mergeLedger(stored, patch) {
  const base = normalizeLedger(stored);
  const out = Object.assign({}, base, { days: Object.assign({}, base.days), bank: Object.assign({}, base.bank) });
  let changed = false;
  const pDays = (patch && patch.days) || {};
  const tokenFields = U.USAGE_FIELDS.map((f) => f[0]);
  for (const day in pDays) {
    if (!DAY_RE.test(day)) continue;
    const next = maxFields(out.days[day] || U.zeroTokens(), cleanTokens(pDays[day]), tokenFields);
    if (next) { out.days[day] = next; changed = true; }
  }
  const pBank = cleanBank(patch && patch.bank);
  for (const id in pBank) {
    const next = maxFields(out.bank[id] || cleanCounter(null), pBank[id], BANK_FIELDS);
    if (next) { out.bank[id] = next; changed = true; }
  }
  const pForge = cleanForge(patch && patch.forge);
  if (pForge) {
    const next = mergeForge(out.forge, pForge);
    if (!sameForge(next, out.forge)) { out.forge = next; changed = true; }
  }
  // the same three lines for the wallet, with the market's own rules doing the work
  const pMarket = market.clean(patch && patch.market);
  if (pMarket) {
    const next = market.merge(out.market, pMarket);
    if (!market.same(next, out.market)) { out.market = next; changed = true; }
  }
  // and the same three lines again for what the shop sold, with shop.js's own rules doing the work
  const pShop = shop.clean(patch && patch.shop);
  if (pShop) {
    const next = shop.merge(out.shop, pShop);
    if (!shop.same(next, out.shop)) { out.shop = next; changed = true; }
  }
  // and once more for the drift, with mine.js's own rules doing the work. This record carries BOTH
  // halves too (what the wall paid and what the picks cost), and its merge maxes nothing: a claim
  // the merge drops has to take its `earned` and its `claimedTo` back together or the same ground
  // would be paid for twice (mine.js, MAX_FIELDS)
  const pMine = mine.clean(patch && patch.mine);
  if (pMine) {
    const next = mine.merge(out.mine, pMine);
    if (!mine.same(next, out.mine)) { out.mine = next; changed = true; }
  }
  // and for the claw machine, with claw.js's own rules. Its merge adopts the later record whole
  // except for the week's empty places, which are a union (claw.merge says what that costs)
  const pClaw = claw.clean(patch && patch.claw);
  if (pClaw) {
    const next = claw.merge(out.claw, pClaw);
    if (!claw.same(next, out.claw)) { out.claw = next; changed = true; }
  }
  // and for the Christmas gift, whose merge is a UNION of one fixed key (gift.js says why that
  // cannot pay twice). A claim only ever goes from absent to present, so nothing here can take one away
  const pGift = gift.clean(patch && patch.gift);
  if (pGift) {
    const next = gift.merge(out.gift, pGift);
    if (!gift.same(next, out.gift)) { out.gift = next; changed = true; }
  }
  if (patch && patch.backfilled === true && !out.backfilled) { out.backfilled = true; changed = true; }
  if (patch && typeof patch.sweptAt === 'number' && patch.sweptAt > out.sweptAt) { out.sweptAt = patch.sweptAt; changed = true; }
  return { ledger: out, changed };
}

// Weighted tokens of one day, times WEIGHT_DEN (an exact integer)
function weightedScaled(t) {
  let w = 0;
  for (const [k] of U.USAGE_FIELDS) w += t[k] * WEIGHT_NUM[k];
  return w;
}

// Every day of the ledger, weighted, times WEIGHT_DEN (an exact integer). `creditSummary` walked
// this itself until the mine needed the same sum
function scaledTotal(ledger) {
  let total = 0;
  for (const d in ledger.days) total += weightedScaled(ledger.days[d]);
  return total;
}

// THE MINE'S RULER: how many weighted tokens this ledger has ever counted. Lifted out of
// creditSummary rather than written a second time, because a depth and a balance computed from two
// different sums would be two answers to one question.
//
// WEIGHTED and not raw, and that is the whole reason this function exists rather than the mine
// adding up `days` itself. 97.2% of this reader's lifetime tokens are cache reads, which the weights
// price at a tenth, so a mine dug on the raw count would measure how long the conversations were
// instead of how much work was done.
//
// It only ever GROWS, which is what mine.js's depth derivation rests on: a day's cell is merged with
// max and no cell can fall, so adding days in any order, or merging the same day any number of
// times, gives a sum that is the same or larger. test/credits.test.js is where that is held.
// The scaled sum is divided down here so the mine's unit is a plain weighted token; the fraction
// thrown away is a twentieth of one token
function weightedTotal(ledger) {
  return Math.floor(scaledTotal(ledger) / WEIGHT_DEN);
}

// Net game result over every replica: sum of won minus sum of lost
function bankNet(bank) {
  let net = 0;
  for (const id in bank) net += bank[id].won - bank[id].lost;
  return net;
}

// What the shop has paid for swords sold. It comes out of the one surviving sword record rather
// than out of per-window counters, which is what stops a sale being paid for twice (see the forge
// note above). It can therefore go DOWN, once, when a collision drops the sale that earned it: that
// is the sale not having happened, and the sword is back in the player's hands to prove it
function forgeEarned(forge) {
  return forge ? forge.earned : 0;
}

// Summary for the webview. `ledger` has been through normalizeLedger.
// balance = credits earned from tokens + game net. today and frac are about earning only.
//
// Three sources, and each one is a DIFFERENT shape of promise, which is why none of them can be
// folded into another:
//   bankNet      the round games, as grow-only counters per window. A hand that settles is a hand
//                that happened, so it never needs taking back
//   forgeEarned  what the shop paid for swords sold, read out of the one surviving sword record.
//                The forge itself went in 1.25.0 and this term did NOT: it is money already paid,
//                so dropping it would quietly shrink the balance of everyone who ever sold a sword.
//                It is frozen, not live: no path adds to `earned` any more (see the forge note above)
//   market.netOf what the coin market paid minus what it took in, read out of the one surviving
//                wallet. BOTH halves are in the record, so a dropped trade neither charges nor pays
//   shop.netOf   what the shop has been paid, as a negative: the one source here that can only
//                subtract. Both halves are in that record too (what was bought and what it cost),
//                so a purchase the merge drops neither charges nor hands anything over
//   mine.netOf   what the wall has paid minus what the picks cost, read out of the one surviving
//                drift. Both halves are in that record as well. It is the only source whose own
//                input is this ledger (weightedTotal above), and it is capped against it: the mine
//                may add at most EARN_CAP of what the same tokens earn here, which is twice them
//                since 1.42.0 (mine.js, EARN_CAP, and the derivation is beside it)
//   claw.netOf   what selling the claw machine's dolls has paid, read out of the one surviving
//                record. Only the sales: a press is a fee and its cost is in `bankNet`, so a press
//                the merge drops is still paid for, which is what stops a second window erasing a
//                miss (claw.js)
// The market, the shop, the mine and the claw can go DOWN, once, when a collision drops a move: that is the move not having
// happened, and the sword, the position or the dolls are back in the player's hands to prove it. Writing either
// of them into the bank's counters instead is the bug that mints money, and it has been written
// once already: a sale banked per window paid 372,000 credits for one sword
//   gift.netOf   the Christmas gift of 2026: a fixed 122,500 for a PC whose record says it opened
//                the box, and 0 otherwise. The amount is gift.js's and never the record's, and the
//                record merges as a union of one key, so two windows opening it at once pay it once.
//                It is the one term here that can neither go down nor be raised by anything stored
function creditSummary(ledger, todayKey, counting) {
  const unit = CREDIT_UNIT * WEIGHT_DEN;
  const total = scaledTotal(ledger);
  const todayW = ledger.days[todayKey] ? weightedScaled(ledger.days[todayKey]) : 0;
  const earned = Math.floor(total / unit);
  return {
    balance: earned + bankNet(ledger.bank || {}) + forgeEarned(ledger.forge)
      + market.netOf(ledger.market) + shop.netOf(ledger.shop) + mine.netOf(ledger.mine)
      + claw.netOf(ledger.claw) + gift.netOf(ledger.gift),
    today: earned - Math.floor((total - todayW) / unit),
    frac: (total % unit) / unit,
    perCredit: CREDIT_UNIT,
    counting: !!counting
  };
}

// Where a catch-up sweep starts: local midnight of the day the last sweep started, minus one day.
// Cut by whole days because every file holding a line from some day has an mtime after that day's
// midnight, so reading from midnight makes that day's sum complete. The extra day covers records
// straddling midnight and clock error. A sweptAt in the future (clock jumped forward, then back)
// is clamped to now, otherwise the catch-up would start after the days it has to cover
function catchUpSince(sweptAt, now) {
  if (!sweptAt) return 0;
  const d = new Date(Math.min(sweptAt, now == null ? Date.now() : now));
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1).getTime();
}

// Per-window ledger store.
// Holds everything this window has seen (the local ledger) and merges it with storage on every call.
// Writes at most once per minIntervalMs unless forced.
//  - Why throttle: memento.update rewrites and broadcasts ALL of the extension's keys at once
//    (checked in the VS Code extension host bundle), so a write per push both costs thousands of
//    writes a day and widens the window where one window's stale copy overwrites another
//    window's fresh key (a nickname edit, say).
//  - Why keep a local ledger: if another window's stale write replaces storage, the values seen
//    here survive in memory and the next write restores them. Max is idempotent, so sending the
//    whole ledger every time is safe.
// The token tail a throttled write leaves unsaved is picked up by the next activation's catch-up
// sweep. The bank has no transcript to re-count from, so it is written at once when a hand settles,
// and deactivate() makes one last forced write.
function createLedgerStore(memento, opts) {
  const minMs = opts.minIntervalMs;
  const now = opts.now || Date.now;
  const onError = opts.onError || (() => {});
  let local = normalizeLedger(null);
  let writtenAt = -Infinity;
  function write(ledger) {
    writtenAt = now();
    try { Promise.resolve(memento.update(LEDGER_KEY, ledger)).then(undefined, onError); }
    catch (e) { onError(e); }
  }
  // Folds `patch` into the local ledger, merges with storage, writes if due (or forced).
  // Returns the merged ledger, which is what the panel shows
  function record(patch, force) {
    local = mergeLedger(local, patch).ledger;
    const r = mergeLedger(memento.get(LEDGER_KEY), local);
    local = r.ledger;
    if (r.changed && (force || now() - writtenAt >= minMs)) write(r.ledger);
    return local;
  }
  // Merged view of local and storage. Never writes
  function read() {
    local = mergeLedger(local, memento.get(LEDGER_KEY)).ledger;
    return local;
  }
  return { record, read };
}

// --- sweep ---------------------------------------------------------------------

function listTranscripts(root, since) {
  const out = [];
  const stack = [root];
  while (stack.length) {
    const dir = stack.pop();
    let ents;
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { continue; } // missing or unreadable dir: skip
    for (const e of ents) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { stack.push(p); continue; }
      if (!e.name.endsWith('.jsonl')) continue;
      let st;
      try { st = fs.statSync(p); } catch (e2) { continue; } // deleted while walking
      if (st.mtimeMs >= since) out.push({ p, size: st.size });
    }
  }
  return out;
}

// Adds one usage-bearing line to the file's per-day buckets, de-duplicated
function countLine(line, fileDays, since) {
  let o;
  try { o = JSON.parse(line); } catch (e) { return; } // broken lines, such as a last line still being written, are not counted
  const u = U.lineUsage(o);
  if (!u) return;
  const t = o.timestamp ? Date.parse(o.timestamp) : NaN;
  if (isNaN(t) || t < since) return;
  const day = U.localDayKey(t);
  const b = fileDays[day] || (fileDays[day] = { sum: U.zeroTokens(), seen: new Map() });
  U.addUsageOnce(b.sum, b.seen, U.usageKey(o), U.usageVec(u));
}

// Picks only the lines containing "usage" out of data[0, end) and decodes just those.
// Searching the bytes first avoids decoding the whole chunk into a string, and since the newline
// byte (0x0a) never occurs inside a UTF-8 multi-byte sequence, no character is split across chunks
function scanChunk(data, end, fileDays, since) {
  let from = 0;
  while (from < end) {
    const hit = data.indexOf(USAGE_NEEDLE, from);
    if (hit < 0 || hit >= end) return;
    const ls = data.lastIndexOf(NEWLINE, hit) + 1;
    let le = data.indexOf(NEWLINE, hit);
    if (le < 0 || le > end) le = end;
    countLine(data.toString('utf8', ls, le), fileDays, since);
    from = le + 1;
  }
}

// Walks the transcripts and builds de-duplicated sums per local day.
// Only files modified since `since`, and only lines stamped since `since`, are counted. Days before
// `since` would only see some of their files, so their sums come out short; a max merge could not
// over-credit with them, but they are useless, so they are not counted at all.
// Each file's size is fixed when the file list is built (first step); lines appended after that
// belong to the live path and the next sweep
function createSweep(root, since, chunkBytes) {
  const chunk = chunkBytes || SWEEP_CHUNK_BYTES;
  let files = null;
  let cur = null;
  const days = {};
  const stats = { files: 0, bytes: 0, errors: 0 };

  function open(f) {
    try { return { fd: fs.openSync(f.p, 'r'), size: f.size, pos: 0, carry: null, days: {} }; }
    catch (e) { stats.errors += 1; return null; }
  }
  // A finished file adds its per-day sums to the totals. Duplicates across files (63 measured) are not removed
  function finish(f) {
    try { fs.closeSync(f.fd); } catch (e) { stats.errors += 1; }
    for (const day in f.days) {
      const into = days[day] || (days[day] = U.zeroTokens());
      for (const [k] of U.USAGE_FIELDS) into[k] += f.days[day].sum[k];
    }
    stats.files += 1;
  }
  function readNext(f) {
    const want = Math.min(chunk, f.size - f.pos);
    const buf = Buffer.allocUnsafe(want);
    const n = want > 0 ? fs.readSync(f.fd, buf, 0, want, f.pos) : 0;
    if (n <= 0) { f.pos = f.size; } else { f.pos += n; stats.bytes += n; }
    const fresh = buf.subarray(0, Math.max(0, n));
    const data = f.carry ? Buffer.concat([f.carry, fresh]) : fresh;
    const atEnd = f.pos >= f.size;
    // Before the end, count only up to the last newline; the rest is carried into the next read
    const end = atEnd ? data.length : data.lastIndexOf(NEWLINE) + 1;
    scanChunk(data, end, f.days, since);
    f.carry = end < data.length ? data.subarray(end) : null;
  }

  return {
    stats,
    days,
    // Works for budgetMs, and always does at least one unit (open a file or read a chunk) so any
    // budget makes progress. A chunk is always finished, so a step can run up to one chunk past budget.
    // Returns true when done
    step(budgetMs) {
      const t0 = Date.now();
      if (!files) files = listTranscripts(root, since);
      do {
        if (!cur) {
          const f = files.pop();
          if (!f) return true;
          cur = open(f);
          continue;
        }
        try { readNext(cur); }
        catch (e) { stats.errors += 1; cur.pos = cur.size; } // deleted or truncated while reading: count what was read
        if (cur.pos >= cur.size) { finish(cur); cur = null; }
      } while (Date.now() - t0 < budgetMs);
      return !cur && files.length === 0;
    },
    // Closes the open file when stopped midway
    close() {
      if (cur) { try { fs.closeSync(cur.fd); } catch (e) { stats.errors += 1; } cur = null; }
    }
  };
}

// Runs a sweep in time slices: work sliceMs, rest gapMs (the backfillXp pattern), so the extension
// host is never blocked for long. onDone(err) is called once, on completion or failure.
// onSlice(ms) is for measurement (optional)
function runSweep(sweep, opts, onDone) {
  let timer = null;
  let stopped = false;
  const tick = () => {
    timer = null;
    if (stopped) return;
    const t0 = Date.now();
    let done = false;
    let err = null;
    try { done = sweep.step(opts.sliceMs); } catch (e) { done = true; err = e; }
    if (opts.onSlice) opts.onSlice(Date.now() - t0);
    if (done) { stopped = true; sweep.close(); onDone(err); }
    else timer = setTimeout(tick, opts.gapMs);
  };
  timer = setTimeout(tick, opts.startDelayMs || 0);
  return {
    cancel() { stopped = true; clearTimeout(timer); sweep.close(); }
  };
}

module.exports = {
  CREDIT_UNIT, WEIGHT_NUM, WEIGHT_DEN, LEDGER_KEY, SWEEP_CHUNK_BYTES,
  normalizeLedger, mergeLedger, creditSummary, catchUpSince, createLedgerStore,
  createSweep, runSweep,
  // the mine's ruler. Exported because the mine's depth is a function of it and of nothing else
  weightedTotal,
  // The sword's storage rules. Nothing in the extension calls these now that the forge is gone
  // (1.25.0): the only caller left is test/credits.test.js, which is what keeps the merge honest
  // for the stored records that are still out there. They are exported rather than made private
  // because a rule nobody can test is a rule that rots (games/README.md, section 3)
  cleanForge, forgeNewer, mergeForge, forgeEarned, FORGE_FIELDS, FORGE_MAX_FIELDS
};
