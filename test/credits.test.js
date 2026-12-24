// Credit ledger, sweep and de-duplication tests. No dependencies: node's assert only.
// Run: node test/credits.test.js
// Fixtures are synthetic transcripts written to a temp directory; nothing under ~/.claude is read.
'use strict';
const assert = require('assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');

const ROOT = path.join(__dirname, '..');
const credits = require(path.join(ROOT, 'credits.js'));
const U = require(path.join(ROOT, 'usage.js'));

// --- tiny runner ------------------------------------------------------------------
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

// --- fixture ----------------------------------------------------------------------
// Two local days. Dates are built in local time because day keys are local
const D1 = [2026, 8, 20];
const D2 = [2026, 8, 21];
const at = (d, h, m, s) => new Date(d[0], d[1], d[2], h, m || 0, s || 0).toISOString();
const dayStart = (d) => new Date(d[0], d[1], d[2]).getTime();
const KO = '크레딧 적립 확인, 한글 멀티바이트가 조각 경계에 걸리는지 본다. ';

function usageObj(v) {
  return { input_tokens: v[0], output_tokens: v[1], cache_creation_input_tokens: v[2], cache_read_input_tokens: v[3], service_tier: 'standard' };
}
function asst(id, req, t, v, text) {
  return JSON.stringify({ type: 'assistant', timestamp: t, requestId: req,
    message: { id, role: 'assistant', content: [{ type: 'text', text: text || 'ok' }], usage: usageObj(v) } });
}

const FILE_A = [
  // "usage" inside a string is escaped (\"usage\") so the byte search must not pick it up
  JSON.stringify({ type: 'user', timestamp: at(D1, 9, 59), message: { role: 'user', content: 'show me "usage" ' + KO } }),
  // r1: streaming snapshots, only output grows
  asst('msg_r1', 'req_r1', at(D1, 10, 0, 0), [2, 1, 100, 1000]),
  asst('msg_r1', 'req_r1', at(D1, 10, 0, 1), [2, 50, 100, 1000], KO),
  asst('msg_r1', 'req_r1', at(D1, 10, 0, 2), [2, 120, 100, 1000]),
  // r2: rewritten later with all-zero usage (seen in real transcripts); max keeps the real value
  asst('msg_r2', 'req_r2', at(D1, 11, 0, 0), [3, 10, 0, 2000]),
  asst('msg_r2', 'req_r2', at(D1, 11, 0, 1), [3, 40, 0, 2000]),
  asst('msg_r2', 'req_r2', at(D1, 11, 0, 2), [0, 0, 0, 0]),
  // a tool result carrying a nested usage object: not message.usage, must not count
  JSON.stringify({ type: 'user', timestamp: at(D2, 8, 0), toolUseResult: { usage: usageObj([999999, 0, 0, 0]) },
    message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_x', content: 'done' }] } }),
  // r3: one line far longer than the small chunks, full of multi-byte text
  asst('msg_r3', 'req_r3', at(D2, 9, 0), [5, 300, 400, 5000], KO.repeat(400)),
  // keyless usage lines (no message.id): added as is, twice
  JSON.stringify({ type: 'system', timestamp: at(D2, 9, 30), usage: usageObj([7, 1, 0, 0]) }),
  JSON.stringify({ type: 'system', timestamp: at(D2, 9, 31), usage: usageObj([7, 1, 0, 0]) }),
  // r4 and r5 interleaved
  asst('msg_r4', 'req_r4', at(D2, 10, 0, 0), [1, 5, 0, 100]),
  asst('msg_r5', 'req_r5', at(D2, 10, 0, 1), [1, 7, 0, 200]),
  asst('msg_r4', 'req_r4', at(D2, 10, 0, 2), [1, 9, 0, 100]),
  asst('msg_r5', 'req_r5', at(D2, 10, 0, 3), [1, 11, 0, 200])
].join('\n') + '\n'
  // a last line still being written (no newline, cut mid-JSON): never counted
  + '{"type":"assistant","timestamp":"' + at(D2, 11, 0) + '","message":{"id":"msg_partial","usage":{"input_tokens":1000';

const FILE_B = [
  asst('msg_r6', 'req_r6', at(D2, 12, 0, 0), [4, 20, 30, 40]),
  asst('msg_r6', 'req_r6', at(D2, 12, 0, 1), [4, 25, 30, 40])
].join('\n') + '\n';

const EXPECT = {
  '2026-09-20': { input: 5, output: 160, cache_creation: 100, cache_read: 3000 },
  '2026-09-21': { input: 25, output: 347, cache_creation: 430, cache_read: 5340 }
};
const EXPECT_D2_REQUESTS = 6; // r3, two keyless lines, r4, r5, r6

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cuc-credits-'));
const PROJ = path.join(TMP, 'projects');
const PATH_A = path.join(PROJ, '-repo', 'session-a.jsonl');
const PATH_B = path.join(PROJ, '-repo', 'session-a', 'subagents', 'agent-b.jsonl');
fs.mkdirSync(path.dirname(PATH_B), { recursive: true });
fs.writeFileSync(PATH_A, FILE_A);
fs.writeFileSync(PATH_B, FILE_B);
fs.writeFileSync(path.join(PROJ, '-repo', 'notes.txt'), asst('msg_txt', 'req_txt', at(D2, 9, 0), [1e6, 0, 0, 0]) + '\n');
// fixed mtimes (the day after D2) so the since filter does not depend on today's date
const MTIME = new Date(2026, 8, 22, 12, 0, 0);
for (const p of [PATH_A, PATH_B]) fs.utimesSync(p, MTIME, MTIME);

function sweepSync(root, since, chunk) {
  const sw = credits.createSweep(root, since, chunk);
  while (!sw.step(1e9)) { /* synchronous to the end */ }
  sw.close();
  return sw;
}

// --- ledger merge -------------------------------------------------------------------
test('max merge is idempotent', () => {
  const patch = { days: { '2026-09-20': { input: 1, output: 2, cache_creation: 3, cache_read: 4 } }, backfilled: true, sweptAt: 10 };
  const a = credits.mergeLedger(null, patch);
  const b = credits.mergeLedger(a.ledger, patch);
  assert.equal(a.changed, true);
  assert.equal(b.changed, false);
  assert.deepEqual(b.ledger, a.ledger);
});

test('two windows merge field by field, never adding', () => {
  const w1 = { days: { '2026-09-21': { input: 10, output: 100, cache_creation: 0, cache_read: 5 } } };
  const w2 = { days: { '2026-09-21': { input: 20, output: 80, cache_creation: 0, cache_read: 5 } } };
  const ab = credits.mergeLedger(credits.mergeLedger(null, w1).ledger, w2).ledger;
  const ba = credits.mergeLedger(credits.mergeLedger(null, w2).ledger, w1).ledger;
  assert.deepEqual(ab.days['2026-09-21'], { input: 20, output: 100, cache_creation: 0, cache_read: 5 });
  assert.deepEqual(ab, ba);
});

test('unknown keys (a future spent) survive a merge', () => {
  const stored = { days: {}, backfilled: true, sweptAt: 5, spent: { total: 3 } };
  const r = credits.mergeLedger(stored, { days: { '2026-09-21': { input: 1, output: 0, cache_creation: 0, cache_read: 0 } } });
  assert.deepEqual(r.ledger.spent, { total: 3 });
});

test('malformed stored values are normalized at the boundary', () => {
  const n = credits.normalizeLedger({ days: { '2026-09-01': { input: -5, output: 'x', cache_creation: NaN, cache_read: 7 }, junk: {} }, backfilled: 'yes', sweptAt: 'z' });
  assert.deepEqual(n.days, { '2026-09-01': { input: 0, output: 0, cache_creation: 0, cache_read: 7 } });
  assert.equal(n.backfilled, false);
  assert.equal(n.sweptAt, 0);
  assert.deepEqual(credits.normalizeLedger('garbage').days, {});
});

test('weights: one credit each from 10k input, 2k output, 8k cache write, 100k cache read', () => {
  const one = (t) => credits.creditSummary(credits.normalizeLedger({ days: { '2026-09-21': Object.assign({ input: 0, output: 0, cache_creation: 0, cache_read: 0 }, t) } }), '2026-09-21', false);
  assert.equal(one({ input: 10000 }).balance, 1);
  assert.equal(one({ output: 2000 }).balance, 1);
  assert.equal(one({ cache_creation: 8000 }).balance, 1);
  assert.equal(one({ cache_read: 100000 }).balance, 1);
  assert.equal(one({ cache_read: 99999 }).balance, 0); // exact: no float drift from the 0.1 weight
  assert.equal(one({ input: 1, output: 1, cache_creation: 1, cache_read: 1 }).frac, 7.35 / 10000);
  assert.equal(credits.CREDIT_UNIT, 10000);
});

test('summary: balance, today, frac (weighted)', () => {
  // The day totals carry a remainder on purpose: with 10,000 weighted tokens to a credit, a total
  // of 1,230,000 lands exactly on a credit boundary and leaves `frac` nothing to say
  const L = credits.mergeLedger(null, { days: {
    '2026-09-20': { input: 0, output: 0, cache_creation: 0, cache_read: 1300000 },  // 130,000 weighted
    '2026-09-21': { input: 0, output: 200000, cache_creation: 0, cache_read: 1030000 } } }).ledger; // 1,103,000
  const s = credits.creditSummary(L, '2026-09-21', false);
  assert.equal(s.balance, 123);  // 1,233,000 / 10,000
  assert.equal(s.today, 110);    // 123 - floor(130,000 / 10,000)
  assert.ok(Math.abs(s.frac - 0.3) < 1e-12);
  assert.equal(s.perCredit, 10000);
});

// --- bank: per-replica grow-only counters ---------------------------------------------------
const W = (won, lost, hands) => ({ won, lost, hands });
// replica ids are 16 hex characters, as extension.js makes them
const RA = 'aaaaaaaaaaaaaaaa', RB = 'bbbbbbbbbbbbbbbb', RC = '0123456789abcdef', RD = 'fedcba9876543210';

test('bank: balance adds every replica\'s won minus lost', () => {
  const L = credits.normalizeLedger({
    days: { '2026-09-21': { input: 1000000, output: 0, cache_creation: 0, cache_read: 0 } }, // 100 credits
    bank: { [RA]: W(30, 5, 4), [RB]: W(0, 12, 2) }
  });
  const s = credits.creditSummary(L, '2026-09-21', false);
  assert.equal(s.balance, 100 + 30 - 5 - 12);
  assert.equal(s.today, 100); // earning only
});

test('bank: two windows merge as a G-counter, idempotent', () => {
  const a = { bank: { [RA]: W(10, 0, 1) } };
  const b = { bank: { [RB]: W(0, 20, 2) } };
  const ab = credits.mergeLedger(credits.mergeLedger(null, a).ledger, b).ledger;
  const ba = credits.mergeLedger(credits.mergeLedger(null, b).ledger, a).ledger;
  assert.deepEqual(ab.bank, { [RA]: W(10, 0, 1), [RB]: W(0, 20, 2) });
  assert.deepEqual(ab, ba);
  const again = credits.mergeLedger(ab, a);
  assert.equal(again.changed, false);
  // a later count from the same window replaces the earlier one field by field
  const later = credits.mergeLedger(ab, { bank: { [RA]: W(10, 15, 3) } }).ledger;
  assert.deepEqual(later.bank[RA], W(10, 15, 3));
  // an older copy never pulls a counter back
  assert.equal(credits.mergeLedger(later, { bank: { [RA]: W(10, 0, 1) } }).changed, false);
});

test('bank: malformed entries are dropped or zeroed at the boundary', () => {
  const n = credits.normalizeLedger({ bank: { 'bad id!': W(5, 0, 1), winA: W(5, 0, 1), [RC]: { won: -3, lost: 2.5, hands: 'x' }, [RD]: 7 } });
  assert.deepEqual(n.bank, { [RC]: W(0, 0, 0), [RD]: W(0, 0, 0) });
  assert.deepEqual(credits.normalizeLedger({ bank: 'nope' }).bank, {});
  // a "__proto__" key (JSON.parse makes it an own property) must not reach the bank and poison the balance
  const poisoned = credits.normalizeLedger(JSON.parse('{"bank":{"__proto__":{"won":5,"lost":0,"hands":1}}}'));
  assert.deepEqual(Object.keys(poisoned.bank), []);
  assert.equal(credits.creditSummary(poisoned, 'x', false).balance, 0);
});

// --- forge: one sword, ordered by the moves made on it ----------------------------------------
// The sword is the only stored thing that goes DOWN as well as up, so it cannot merge field by
// field with max the way the days and the bank do: a window holding a +0 sword that just broke and
// a window holding the +6 it was before would max into a +6 that nothing paid for.
// It merges as a register instead, on `moves`: a count of accepted moves that only ever grows, so
// of two copies the one with more of them is the later one and wins WHOLE.
// `earned` is the credits the shop has paid this save for swords sold. It is the one money figure
// that is NOT a grow-only counter in the bank, and the tests below are why
// `heat` (the gauge on the sword in hand) and `broke` (swords destroyed, a lifetime count) default
// to 0 here: these tests are about the ORDER two records merge in, and the two of them follow the
// rule each already belongs to (heat adopted whole with the record, broke maxed). The one place
// they are set is the heat test below
const SW = (by, level, moves, tries, spent, best, earned, heat, broke) =>
  ({ by, level, moves, tries, spent, heat: heat || 0, best, broke: broke || 0, earned: earned || 0 });
const PRICE9 = 6053; // what a +9 fetched (forge.js, removed in 1.25.0): a literal, so these still run

test('forge: the copy with more moves wins whole, and a stale one never pulls the sword back', () => {
  const early = SW(RA, 3, 5, 5, 850, 3);
  const later = SW(RA, 0, 6, 6, 0, 3); // the next attempt broke it
  const a = credits.mergeLedger(null, { forge: early });
  assert.equal(a.changed, true);
  assert.deepEqual(a.ledger.forge, early);
  const b = credits.mergeLedger(a.ledger, { forge: later });
  assert.equal(b.changed, true);
  assert.deepEqual(b.ledger.forge, later, 'the break has to survive: a max merge would undo it');
  // the earlier copy arriving late (another window's throttled write) changes nothing
  assert.equal(credits.mergeLedger(b.ledger, { forge: early }).changed, false);
  assert.deepEqual(credits.mergeLedger(b.ledger, { forge: early }).ledger.forge, later);
  // and merging the same record twice is the same as once
  assert.equal(credits.mergeLedger(b.ledger, { forge: later }).changed, false);
});

test('forge: two windows that forged at the same instant settle on the same sword', () => {
  // Both windows were on the same +5 and both made their sixth move, so neither record is the
  // later one. The tie goes to the larger writer id, which is random per activation: the player
  // gets one of the two rolls rather than the better of them
  const mine = SW(RA, 6, 6, 6, 2560, 6);   // went up
  const theirs = SW(RB, 4, 6, 6, 2560, 5); // dropped
  const ab = credits.mergeLedger(credits.mergeLedger(null, { forge: mine }).ledger, { forge: theirs }).ledger;
  const ba = credits.mergeLedger(credits.mergeLedger(null, { forge: theirs }).ledger, { forge: mine }).ledger;
  assert.deepEqual(ab.forge, ba.forge, 'the two windows would hold different swords');
  assert.equal(ab.forge.by, RB, 'the larger id takes the tie');
  assert.equal(ab.forge.level, 4);
  // a record high is the one thing that is not dropped with the losing record
  assert.equal(ab.forge.best, 6);
  assert.equal(ab.forge.tries, 6);
  // and whichever way the two arrive, merging again settles (no window writes the other back)
  assert.equal(credits.mergeLedger(ab, { forge: mine }).changed, false);
  assert.equal(credits.mergeLedger(ab, { forge: theirs }).changed, false);
  assert.equal(credits.mergeLedger(ab, { forge: ab.forge }).changed, false);
});

test('forge: the lifetime figures are maxed, so neither can fall back on a collision', () => {
  const mine = SW(RA, 2, 9, 9, 410, 7);
  const theirs = SW(RB, 5, 9, 8, 1560, 5);
  const out = credits.mergeForge(mine, theirs);
  assert.equal(out.by, RB);
  assert.equal(out.level, 5, 'the whole record came from the winner');
  assert.equal(out.spent, 1560);
  assert.equal(out.tries, 9, 'the higher attempt count is kept');
  assert.equal(out.best, 7, 'and so is the record high');
  // raising them cannot upset the order, so merging the result again settles at once
  assert.deepEqual(credits.mergeForge(out, mine), out);
  assert.deepEqual(credits.mergeForge(out, theirs), out);
  assert.deepEqual(credits.mergeForge(mine, out), out);
  // nothing to merge leaves what is in hand
  assert.deepEqual(credits.mergeForge(mine, null), mine);
  assert.deepEqual(credits.mergeForge(null, mine), mine);
  // a best below the sword in hand would be a record high that never happened
  assert.equal(credits.mergeForge(null, SW(RA, 6, 2, 2, 10, 1)).best, 6);
});

test('forge: ordering reads moves first, then the writer id', () => {
  assert.equal(credits.forgeNewer(SW(RA, 0, 7, 7, 0, 9), SW(RB, 9, 6, 6, 5, 9)), true, 'more moves is later');
  assert.equal(credits.forgeNewer(SW(RB, 9, 6, 6, 5, 9), SW(RA, 0, 7, 7, 0, 9)), false);
  assert.equal(credits.forgeNewer(SW(RB, 1, 4, 4, 0, 1), SW(RA, 1, 4, 4, 0, 1)), true, 'the larger id takes a tie');
  assert.equal(credits.forgeNewer(SW(RA, 1, 4, 4, 0, 1), SW(RB, 1, 4, 4, 0, 1)), false);
  assert.equal(credits.forgeNewer(SW(RA, 1, 4, 4, 0, 1), SW(RA, 1, 4, 4, 0, 1)), false, 'the same record is not later');
  // a window that has never played has no id, so it loses every tie: it has nothing to defend
  assert.equal(credits.forgeNewer(SW(RA, 1, 0, 0, 0, 0), SW('', 0, 0, 0, 0, 0)), true);
  assert.equal(credits.forgeNewer(null, SW(RA, 1, 1, 1, 0, 1)), false);
  assert.equal(credits.forgeNewer(SW(RA, 1, 1, 1, 0, 1), null), true);
});

// --- forge: a sale is paid out of the record that survives ------------------------------------
// A sale turns the sword into credits, and the sword is a register: of two windows moving it at the
// same move count, one copy is dropped. So a sale CANNOT be a grow-only counter in the bank. The
// bank is per window and only ever adds, which is right for a fee (a window that paid for an
// attempt paid for it, whichever sword the merge keeps) and exactly wrong for a payout: it would
// pay twice for two windows selling the same sword, and pay for a sale whose sword came back.
// So the money a sale pays is `earned`, carried IN the record and adopted with it.
const soldBalance = (led) => credits.creditSummary(credits.normalizeLedger(led), 'x', false).balance;

test('forge: two windows selling the same sword are paid for it once', () => {
  // both were on the same +9 at move 20 and both pressed sell, so both made move 21
  const mine = SW(RA, 0, 21, 21, 0, 9, PRICE9);
  const theirs = SW(RB, 0, 21, 21, 0, 9, PRICE9);
  const ab = credits.mergeLedger(credits.mergeLedger(null, { forge: mine }).ledger, { forge: theirs }).ledger;
  const ba = credits.mergeLedger(credits.mergeLedger(null, { forge: theirs }).ledger, { forge: mine }).ledger;
  assert.deepEqual(ab.forge, ba.forge);
  assert.equal(ab.forge.earned, PRICE9, 'one sword, one payout');
  assert.equal(soldBalance(ab), PRICE9);
  // and the bank each window keeps carries no part of a sale, so it cannot add a second one
  const withBanks = credits.mergeLedger(ab, { bank: { [RA]: W(0, 6500, 1), [RB]: W(0, 6500, 1) } }).ledger;
  assert.equal(soldBalance(withBanks), PRICE9 - 13000, 'the two fees are both paid, the one sale once');
});

test('forge: a sale that loses the merge pays nothing, because the sword came back', () => {
  // one window held the +9 and attempted (it stayed at +9), the other sold it. Same move count,
  // so one of the two is dropped, and the tie goes to the larger writer id
  const keeper = SW(RB, 9, 21, 21, 7500, 9, 0);
  const seller = SW(RA, 0, 21, 21, 0, 9, PRICE9);
  const ab = credits.mergeLedger(credits.mergeLedger(null, { forge: seller }).ledger, { forge: keeper }).ledger;
  const ba = credits.mergeLedger(credits.mergeLedger(null, { forge: keeper }).ledger, { forge: seller }).ledger;
  assert.deepEqual(ab.forge, ba.forge);
  assert.equal(ab.forge.level, 9, 'the keeper took the tie');
  assert.equal(ab.forge.earned, 0, 'so the sale did not happen, and nothing was paid for it');
  assert.equal(soldBalance(ab), 0);
  // the seller's window sells the sword it has been handed back: now it is paid, once
  const again = credits.mergeLedger(ab, { forge: SW(RA, 0, 22, 21, 0, 9, PRICE9) }).ledger;
  assert.equal(soldBalance(again), PRICE9);
});

test('forge: `earned` is adopted with the record and never maxed', () => {
  // Maxing it is the whole bug: it would keep the dropped sale's money next to the kept sword.
  // `tries` and `best` are maxed because they are figures for the screen and cost nothing
  const keeper = SW(RB, 9, 21, 25, 7500, 9, 0);
  const seller = SW(RA, 0, 21, 21, 0, 9, PRICE9);
  const out = credits.mergeForge(seller, keeper);
  assert.equal(out.earned, 0, 'a payout cannot outlive the record that paid it');
  assert.equal(out.tries, 25);
  assert.equal(out.best, 9);
  // and an older copy never pulls a payout back
  assert.equal(credits.mergeForge(SW(RA, 0, 30, 30, 0, 9, PRICE9), SW(RB, 2, 4, 4, 0, 2, 0)).earned, PRICE9);
});

test('forge: the gauge travels with the sword and the swords broken are maxed', () => {
  // The gauge is odds. Maxed, it would hand the kept sword the gauge of the one that was dropped,
  // and the losing window's six failed attempts would buy the winning window's next press
  const keeper = SW(RB, 9, 21, 21, 7500, 9, 0, 0, 2);   // went up: its gauge is cold
  const hot = SW(RA, 8, 21, 21, 6000, 9, 0, 6, 1);      // stalled six times: gauge full
  const out = credits.mergeForge(hot, keeper);
  assert.equal(out.by, RB, 'the larger id takes the tie');
  assert.equal(out.heat, 0, 'a dropped record cannot leave its heat behind');
  assert.equal(out.spent, 7500, 'and the bill is the kept sword’s too');
  // the other way round the hot sword wins, and then its gauge is the one that stands
  assert.equal(credits.mergeForge(hot, SW(RB, 9, 20, 20, 7500, 9, 0, 0, 2)).heat, 6);
  // swords broken is a lifetime count, so it is maxed: neither copy can take it backwards...
  assert.equal(out.broke, 2);
  assert.equal(credits.mergeForge(SW(RA, 0, 30, 30, 0, 9, 0, 0, 7), SW(RB, 2, 4, 4, 0, 2, 0, 3, 4)).broke, 7);
  // ...and it is maxed rather than added, because two windows breaking the one sword broke one
  const aBreak = SW(RA, 0, 22, 22, 0, 9, 0, 0, 3);
  const sameBreak = SW(RB, 0, 22, 22, 0, 9, 0, 0, 3);
  const ab = credits.mergeForge(aBreak, sameBreak);
  assert.equal(ab.broke, 3, 'one sword, one grave');
  assert.deepEqual(credits.mergeForge(sameBreak, aBreak), ab);
  // merging again settles, as it must for every field in the record
  assert.deepEqual(credits.mergeForge(out, hot), out);
  assert.deepEqual(credits.mergeForge(out, keeper), out);
});

test('forge: a stored record is rebuilt at the boundary, never carried over as it stands', () => {
  const n = credits.normalizeLedger({ forge: { by: 'not an id', level: 4, moves: 2.5, tries: -1, spent: 'x', best: 4, junk: 1 } });
  assert.deepEqual(n.forge, SW('', 4, 0, 0, 0, 4), 'only the fields the merge knows travel');
  assert.equal('junk' in n.forge, false, 'a field a later version added is not carried into this one');
  assert.equal(credits.normalizeLedger({}).forge, null, 'a player who has never forged has no record');
  assert.equal(credits.normalizeLedger({ forge: 'nope' }).forge, null);
  assert.equal(credits.normalizeLedger({ forge: 7 }).forge, null);
  // the record is built, not copied, so a "__proto__" in the stored JSON cannot ride along
  const poisoned = credits.normalizeLedger(JSON.parse('{"forge":{"__proto__":{"level":9},"level":2,"moves":3,"tries":3,"spent":1,"best":2,"by":"' + RA + '"}}'));
  assert.deepEqual(poisoned.forge, SW(RA, 2, 3, 3, 1, 2));
  assert.equal(Object.getPrototypeOf(poisoned.forge), Object.prototype);
  // and the sword is not money: it never moves the balance by itself
  assert.equal(credits.creditSummary(credits.normalizeLedger({ forge: SW(RA, 10, 99, 99, 10000, 10) }), 'x', false).balance, 0);
});

// --- market: the coin wallet in the ledger -----------------------------------------------------
// The wallet is stored for the same reason the sword is (a position is the player's property, not a
// round) and merges the same way (more `moves` wins whole, a tie to the larger writer id). What
// differs is where the money sits: BOTH halves of a trade are in the record, so the balance is
// earned - staked and a dropped move neither charges nor pays. The sword can only do half of that,
// because its fee rides the bank's grow-only counters.
// The rules are market.js's own (clean, newer, merge, same, netOf) and this file calls them rather
// than carrying a second copy; these tests are about the ledger being wired to them.
const marketMod = require(path.join(ROOT, 'market.js'));

// a wallet record: nothing held unless `pos` says so
const MK = (by, moves, trades, staked, earned, best, pos) =>
  ({ by, pos: pos || {}, moves, trades, staked, earned, best, at: 0 });
// a position the market could really have sold: TIDE opens at 120,000 ticks (market.js's table)
const TIDE_AT = 120000;
const HOLD = (amount) => ({ TIDE: { amount, entryTicks: TIDE_AT, at: 0 } });
const walletBalance = (led) => credits.creditSummary(credits.normalizeLedger(led), 'x', false).balance;

test('market: the balance is what the wallet paid out minus what it took in', () => {
  // a buy of 500 that has not been sold: the stake has left the balance and nothing has come back
  assert.equal(walletBalance({ market: MK(RA, 1, 0, 500, 0, 0, HOLD(500)) }), -500);
  // sold for 640: the stake stays on the record and the payout lands next to it
  assert.equal(walletBalance({ market: MK(RA, 2, 1, 500, 640, 640) }), 140);
  // and it reads straight off netOf, so the ledger and the market cannot disagree
  const rec = MK(RA, 2, 1, 500, 640, 640);
  assert.equal(marketMod.netOf(rec), 140);
  assert.equal(walletBalance({ market: rec }), marketMod.netOf(rec));
  // a player who has never traded has no record and no effect on the balance
  assert.equal(credits.normalizeLedger({}).market, null);
  assert.equal(walletBalance({}), 0);
  assert.equal(marketMod.netOf(null), 0);
});

test('market: the wallet is added on top of the tokens, the bank and the sword', () => {
  // 100M input tokens is 10,000 credits (the weights at the top of credits.js)
  const led = {
    days: { '2026-09-20': { input: 100_000_000, output: 0, cache_creation: 0, cache_read: 0 } },
    bank: { [RA]: W(300, 120, 9) },
    forge: SW(RB, 0, 21, 21, 0, 9, PRICE9),
    market: MK(RA, 2, 1, 500, 640, 640)
  };
  const sum = credits.creditSummary(credits.normalizeLedger(led), '2026-09-20', false);
  assert.equal(sum.balance, 10000 + (300 - 120) + PRICE9 + 140, 'one of the four sources is not in the balance');
  // and taking the wallet out moves the balance by exactly what the wallet is worth
  const without = credits.creditSummary(credits.normalizeLedger(Object.assign({}, led, { market: null })), '2026-09-20', false);
  assert.equal(sum.balance - without.balance, 140);
});

test('market: the copy with more moves wins whole, and a stale one never pulls a trade back', () => {
  const bought = MK(RA, 1, 0, 500, 0, 0, HOLD(500));
  const sold = MK(RA, 2, 1, 500, 640, 640);
  const a = credits.mergeLedger(null, { market: bought });
  assert.equal(a.changed, true);
  assert.deepEqual(a.ledger.market, bought);
  assert.equal(walletBalance(a.ledger), -500);
  const b = credits.mergeLedger(a.ledger, { market: sold });
  assert.equal(b.changed, true);
  assert.deepEqual(b.ledger.market, sold);
  assert.equal(walletBalance(b.ledger), 140);
  // the earlier copy arriving late (another window's throttled write) changes nothing
  assert.equal(credits.mergeLedger(b.ledger, { market: bought }).changed, false);
  assert.equal(walletBalance(credits.mergeLedger(b.ledger, { market: bought }).ledger), 140);
  // and merging the same record twice is the same as once
  assert.equal(credits.mergeLedger(b.ledger, { market: sold }).changed, false);
});

test('market: two windows selling the same position are paid for it once', () => {
  // both were holding the same 500 in TIDE at move 1 and both pressed sell, so both made move 2
  const mine = MK(RA, 2, 1, 500, 640, 640);
  const theirs = MK(RB, 2, 1, 500, 640, 640);
  const ab = credits.mergeLedger(credits.mergeLedger(null, { market: mine }).ledger, { market: theirs }).ledger;
  const ba = credits.mergeLedger(credits.mergeLedger(null, { market: theirs }).ledger, { market: mine }).ledger;
  assert.deepEqual(ab.market, ba.market, 'the two windows would hold different wallets');
  assert.equal(ab.market.by, RB, 'the larger id takes the tie');
  assert.equal(ab.market.earned, 640, 'one position, one payout');
  assert.equal(walletBalance(ab), 140);
  // and the bank each window keeps carries no part of a trade, so it cannot add a second one
  assert.equal(credits.mergeLedger(ab, { market: mine }).changed, false);
  assert.equal(credits.mergeLedger(ab, { market: theirs }).changed, false);
});

test('market: a buy that loses the merge charges nothing, which is stricter than the forge', () => {
  // One window bought 500 of TIDE; the other sold the KELP it was holding. Same move count, so one
  // of the two is dropped. A dropped forge attempt still costs its fee, because the fee is in the
  // bank. A dropped BUY has to cost nothing, because a stake can be the whole purse
  const buyer = MK(RA, 4, 1, 1500, 900, 900, HOLD(500));
  const seller = MK(RB, 4, 2, 1000, 1800, 900);
  const ab = credits.mergeLedger(credits.mergeLedger(null, { market: buyer }).ledger, { market: seller }).ledger;
  const ba = credits.mergeLedger(credits.mergeLedger(null, { market: seller }).ledger, { market: buyer }).ledger;
  assert.deepEqual(ab.market, ba.market);
  assert.equal(ab.market.by, RB, 'the larger id takes the tie');
  assert.equal(ab.market.staked, 1000, 'the dropped buy is still being charged for');
  assert.deepEqual(ab.market.pos, {}, 'and the position it bought is still in the wallet');
  assert.equal(walletBalance(ab), 800);
});

test('market: nothing is maxed across a merge, so a dropped sale cannot leave its price behind', () => {
  // The mirror of the sword's `tries` and `best`. Here `best` is money and travels with the record:
  // maxing it would print a record the player never set, for a sale that was never paid
  const keeper = MK(RB, 7, 1, 500, 640, 640, HOLD(500));
  const seller = MK(RA, 7, 2, 500, 9000, 8360);
  const out = marketMod.merge(seller, keeper);
  assert.equal(out.by, RB, 'the larger id takes the tie');
  assert.equal(out.best, 640, 'a payout that was dropped cannot outlive the record that paid it');
  assert.equal(out.earned, 640);
  assert.deepEqual(marketMod.MAX_FIELDS, [], 'the market maxes nothing: the rule is the empty list');
  // raising nothing cannot upset the order, so merging the result again settles at once
  assert.deepEqual(marketMod.merge(out, seller), out);
  assert.deepEqual(marketMod.merge(out, keeper), out);
});

test('market: a stored record is rebuilt at the boundary, never carried over as it stands', () => {
  const n = credits.normalizeLedger({
    market: { by: 'not an id', moves: 2.5, trades: -1, staked: 'x', earned: 640, best: 640, at: 0, junk: 1, pos: { TIDE: { amount: 500, entryTicks: TIDE_AT, at: 0 }, NOPE: { amount: 10, entryTicks: 1, at: 0 } } }
  });
  assert.equal(n.market.by, '', 'a writer id outside the shape would win every merge tie');
  assert.equal(n.market.moves, 0);
  assert.equal(n.market.trades, 0);
  assert.equal(n.market.staked, 0);
  assert.equal(n.market.earned, 640);
  assert.equal('junk' in n.market, false, 'a field a later version added is not carried into this one');
  assert.deepEqual(Object.keys(n.market.pos), ['TIDE'], 'a position in a coin this build has no row for');
  assert.equal(credits.normalizeLedger({ market: 'nope' }).market, null);
  assert.equal(credits.normalizeLedger({ market: 7 }).market, null);
  // the record is built, not copied, so a "__proto__" in the stored JSON cannot ride along
  const poisoned = credits.normalizeLedger(JSON.parse('{"market":{"__proto__":{"earned":99999},"moves":3,"trades":1,"staked":500,"earned":640,"best":640,"at":0,"pos":{},"by":"' + RA + '"}}'));
  assert.equal(poisoned.market.earned, 640);
  assert.equal(Object.getPrototypeOf(poisoned.market), Object.prototype);
  assert.equal(walletBalance({ market: poisoned.market }), 140);
});

test('market: an unreachable entry price is dropped, so no sale can pay an impossible ratio', () => {
  // TIDE cannot trade at 1 tick (its band floor is 1,875), so a position bought there is a position
  // the market never sold, and selling it would pay a ratio the band says is impossible
  const n = credits.normalizeLedger({ market: MK(RA, 1, 0, 500, 0, 0, { TIDE: { amount: 500, entryTicks: 1, at: 0 } }) });
  assert.deepEqual(n.market.pos, {});
  // and the honest one survives
  const ok = credits.normalizeLedger({ market: MK(RA, 1, 0, 500, 0, 0, HOLD(500)) });
  assert.deepEqual(ok.market.pos, HOLD(500));
});

test('market: the wallet and the sword travel in one write, and neither touches the other', () => {
  const led = credits.mergeLedger(null, { forge: SW(RA, 3, 5, 5, 850, 3), market: MK(RA, 2, 1, 500, 640, 640) });
  assert.equal(led.changed, true);
  assert.equal(led.ledger.forge.level, 3);
  assert.equal(led.ledger.market.earned, 640);
  // a write that moves only the sword leaves the wallet exactly as it was, and the other way round
  const onlySword = credits.mergeLedger(led.ledger, { forge: SW(RA, 4, 6, 6, 1200, 4) });
  assert.equal(onlySword.changed, true);
  assert.deepEqual(onlySword.ledger.market, led.ledger.market);
  const onlyWallet = credits.mergeLedger(onlySword.ledger, { market: MK(RA, 3, 1, 1000, 640, 640, HOLD(500)) });
  assert.equal(onlyWallet.changed, true);
  assert.deepEqual(onlyWallet.ledger.forge, onlySword.ledger.forge);
});

// --- the shop: money that only ever leaves ------------------------------------------------------
// A purchase is the player's property and so it is stored, which is the market's situation, and it
// merges the same way (more `moves` wins whole, a tie to the larger writer id, nothing maxed). What
// is stricter here is that there is no way back: the market has an `earned` because a position can
// be sold, the shop has only `spent`, and the balance can therefore only fall.
// What these tests are about is the LEDGER being wired to shop.js's own rules. The rules themselves
// are shop.js's and are called rather than copied, the same as the market's above.
const shopMod = require(path.join(ROOT, 'shop.js'));

// a record: owned is given as the plain keys, since `mascot:` is the module's own prefix
const SH = (by, moves, spent, keys) => ({
  by, moves, spent,
  owned: (keys || []).reduce((o, k) => Object.assign(o, { [shopMod.slotOf(k)]: 1 }), {})
});
const shopBalance = (led) => credits.creditSummary(credits.normalizeLedger(led), 'x', false).balance;
const FLOAT = 1000;

test('shop: prices come off a ladder, and the rung is the drawing\'s frame count', () => {
  // A ladder is one judgement; a price per item is a judgement per item, which comes out
  // differently every time. Free is free, and everything else stands on a rung
  assert.deepEqual(shopMod.PRICES, [1000, 10000, 100000, 1000000]);
  // THE RETIRED DRAWINGS TOO (1.58.0): they keep the rung they were sold on, because their owners
  // paid it, so the ladder still holds them
  const DRAWINGS = shopMod.ITEMS.concat(shopMod.RETIRED);
  assert.ok(DRAWINGS.every((s) => s.price === 0 || shopMod.PRICES.indexOf(s.price) >= 0),
    'a price outside the ladder');
  // ten times apart, so two rungs cannot be confused in a two or three character tag
  for (let i = 1; i < shopMod.PRICES.length; i++) {
    assert.equal(shopMod.PRICES[i], shopMod.PRICES[i - 1] * 10, 'the rungs are not a decade apart');
  }
  // WHICH RUNG, read off the file rather than off an opinion: four frames is the first rung and
  // eight is the second. A redrawn asset with more frames in it fails here rather than shipping
  // at a price that no longer matches what was drawn
  const apng = require(path.join(__dirname, 'apng.js'));
  const RUNG_OF_FRAMES = { 4: 1000, 8: 10000, 16: 100000, 32: 1000000 };
  // frames double while the price goes up tenfold, and the ladder says so in both directions
  assert.deepEqual(Object.keys(RUNG_OF_FRAMES).map(Number), [4, 8, 16, 32]);
  assert.deepEqual(Object.values(RUNG_OF_FRAMES), shopMod.PRICES.slice());
  for (const s of shopMod.ITEMS) {
    if (!s.price) continue;
    const f = apng.read(path.join(ROOT, 'mascot-' + s.key + '.png')).frames;
    assert.equal(s.price, shopMod.rungOf(f), s.key + ' has ' + f + ' frames but costs ' + s.price);
  }
  // ...BUT A RETIRED ONE HAS NO FILE LEFT TO COUNT (1.58.2 took the pictures out), so its price is
  // pinned by value: the rung its frames reached when it was sold, which is what its owners'
  // `spent` was paid at. Read off the files before they went: 4 frames, 16 frames, 6 frames
  assert.deepEqual(shopMod.RETIRED.map((s) => [s.key, s.price]),
    [['sleep', 1000], ['digging', 100000], ['stocking', 1000]]);
  assert.deepEqual([4, 16, 6].map(shopMod.rungOf), [1000, 100000, 1000]);
  for (const s of shopMod.RETIRED) {
    assert.equal(fs.existsSync(path.join(ROOT, 'mascot-' + s.key + '.png')), false,
      s.key + ' is withdrawn but its picture still ships');
  }
  // A COUNT BETWEEN TWO RUNGS STANDS ON THE LOWER ONE (1.57.0, the stockings have six frames), and
  // every count the table names lands on its own rung, so nothing that was priced moved
  for (const f of Object.keys(RUNG_OF_FRAMES).map(Number)) assert.equal(shopMod.rungOf(f), RUNG_OF_FRAMES[f]);
  assert.deepEqual([3, 5, 6, 7, 12, 15, 31, 64].map(shopMod.rungOf),
    [null, 1000, 1000, 1000, 10000, 10000, 100000, 1000000]);
  // the floating Claude is the quiet scene's fallback since 1.53.1 and so it is free (shop.js)
  assert.equal(shopMod.itemOf('float').price, 0);
  assert.equal(shopMod.itemOf('sleep').price, FLOAT);
  assert.equal(shopMod.itemOf('blackhole').price, 10000);
  assert.equal(shopMod.slotOf('float'), 'mascot:float');
  // THE SCENES, each falling back to a drawing that is free: a scene whose fallback had a price
  // would be a scene a reader who bought nothing could not fill at all.
  // THE ORDER IS THE SHELF'S and the shelf's is the load ladder (shop.js), so it is pinned here
  // rather than taken as whatever the file happens to list: a row out of order would still pass
  // every other check in this file and would say the wrong thing on the screen
  assert.deepEqual(shopMod.SLOTS.map((s) => s.id), ['quiet', 'typing', 'work', 'burn', 'spent']);
  assert.deepEqual(shopMod.SLOTS.map((s) => s.free), ['float', 'coding', 'snowball', 'dozing', 'stunned']);
  // ...AND WHAT IS WRITTEN UNDER EACH NAME, word for word. The reported fault in this shop was a
  // line of text that lied: typing said `Replies landing` while the drawing chosen under that line
  // was not the one the panel drew in the cell replies land in. These five were not checked
  // anywhere, so putting that sentence back passed every test in this repository.
  //
  // THE EXACT STRINGS AND NOT A SHAPE, because a shape cannot say this. The NAME carries the
  // activity and `when` carries the LOAD, the one axis that is true for both kinds of account,
  // since typing and working are both "a reply is landing" and stating that twice would leave one
  // of the two rows with nothing to say.
  //
  // THE SECOND LIE WAS CAUGHT ON A SCREEN RATHER THAN HERE, and that is why these strings are
  // pinned word for word. 1.37.0 unified them onto the LIMIT, which is not what picks a drawing:
  // one set of thresholds is fed two different quantities (webview.js, mascotStrain), a five-hour
  // window's used percentage where there is a window and the weekly burn pace x50 where there is
  // not. So an account can stand on the top step having spent 9% of its week, and `Limit used up`
  // was printed under a single-digit weekly bar. These four say only that the account is being
  // driven harder and name no percentage of anything (docs/shop-spec.md, 3-1c). A rule like "it
  // mentions the limit" is exactly what let that through, and a rule like "it mentions the load"
  // would pass `Heavy load` in the typing row, which is the same class of lie as the one that was
  // reported. The ladder itself is checked under them, as the property the five strings are
  // supposed to have
  assert.deepEqual(shopMod.SLOTS.map((s) => s.name), ['Quiet', 'Typing', 'Working', 'Burning', 'Spent']);
  assert.deepEqual(shopMod.SLOTS.map((s) => s.when),
    ['Nothing answered', 'Light load', 'Steady load', 'Heavy load', 'Overloaded']);
  // the property: no two scenes say the same thing (two rows a reader cannot tell apart is the
  // fault itself), and QUIET IS THE ONLY ONE OFF THE LADDER, because it is the only scene that
  // crosses two steps and what it answers is the activity rather than the load. `Overloaded` holds
  // the word too, which is one of the reasons it won over `pace`: the last rung could not have
  // carried `pace`, so the property would have held for three rows out of four (3-1c)
  {
    const whens = shopMod.SLOTS.map((s) => s.when);
    assert.equal(new Set(whens).size, whens.length, 'two scenes say the same thing: ' + whens.join(' / '));
    for (const s of shopMod.SLOTS) {
      assert.equal(/load/i.test(s.when), s.id !== 'quiet',
        s.id + ' says "' + s.when + '", which is the wrong axis for that row');
    }
  }
  // ...and a drawing shared by two scenes has to be FREE, because shopForSale walks the shelf
  // without de-duplicating: a priced key in two scenes puts the one aiming bar on two cells
  // (docs/shop-spec.md, 3-1b)
  {
    const seen = new Map();
    for (const s of shopMod.SLOTS) {
      for (const k of s.opts) {
        if (seen.has(k)) {
          assert.equal(shopMod.itemOf(k).price, 0,
            k + ' is priced and stands in both ' + seen.get(k) + ' and ' + s.id);
        }
        seen.set(k, s.id);
      }
    }
  }
  for (const s of shopMod.SLOTS) {
    assert.equal(shopMod.itemOf(s.free).price, 0, s.id + ' falls back to something priced');
    assert.ok(s.opts.indexOf(s.free) >= 0);
    for (const k of s.opts) assert.ok(shopMod.itemOf(k), s.id + ' holds a key that is not a row');
  }
  // a reader who has bought nothing holds a record of nothing, and still HAS everything free: that
  // is one question with one answer, asked by the screen, the purchase rule and the scenes alike
  const none = shopMod.fresh('');
  assert.deepEqual(none.owned, {});
  assert.equal(shopMod.owns(none, 'sleep'), false);
  for (const s of shopMod.ITEMS.filter((i) => !i.price)) {
    assert.equal(shopMod.owns(none, s.key), true, s.key + ' is free and was not had');
    assert.equal(shopMod.heldIn([], s.key), true, s.key + ' is free and was not had off the push');
  }
  assert.equal(shopMod.owns(none, 'nothing'), false, 'a key the catalog has no row for was had');
  // and there is no field that could ever hand money back, or any second answer to "is it mine"
  assert.equal('earned' in none, false, 'a shop with an earned is a shop with a refund');
  assert.equal('seat' in none, false, 'a second answer to what `owned` already says');
});

test('shop: what is free is never in a record, however the store was edited', () => {
  // A record that held a free drawing could be edited into one that does NOT, and then `owns`
  // would answer no for something nobody can take away. So the boundary drops it: free is had
  // because the catalog says so, not because a record does
  const withFree = credits.normalizeLedger({
    shop: { by: RA, moves: 1, spent: FLOAT, owned: { 'mascot:sleep': 1, 'mascot:float': 1, 'mascot:coding': 1 } }
  }).shop;
  assert.deepEqual(Object.keys(withFree.owned), ['mascot:sleep'], 'a free drawing was stored');
  assert.equal(shopMod.owns(withFree, 'float'), true, 'and it is had all the same');
  assert.deepEqual(shopMod.view(withFree).owned, ['mascot:sleep'], 'the screen is told about a free holding');
  assert.equal(shopBalance({ shop: withFree }), -FLOAT, 'a free drawing moved the balance');
});

test('shop: the balance is what the shop was paid, and it only ever subtracts', () => {
  assert.equal(shopBalance({ shop: SH(RA, 1, FLOAT, ['sleep']) }), -FLOAT);
  // and it reads straight off netOf, so the ledger and the shop cannot disagree
  const rec = SH(RA, 1, FLOAT, ['sleep']);
  assert.equal(shopMod.netOf(rec), -FLOAT);
  assert.equal(shopBalance({ shop: rec }), shopMod.netOf(rec));
  // a reader who has never bought anything has no record and no effect on the balance
  assert.equal(credits.normalizeLedger({}).shop, null);
  assert.equal(shopBalance({}), 0);
  assert.equal(shopMod.netOf(null), 0);
});

test('shop: the record is added on top of the tokens, the bank, the sword and the wallet', () => {
  const led = {
    days: { '2026-09-20': { input: 100_000_000, output: 0, cache_creation: 0, cache_read: 0 } },
    bank: { [RA]: W(300, 120, 9) },
    forge: SW(RB, 0, 21, 21, 0, 9, PRICE9),
    market: MK(RA, 2, 1, 500, 640, 640),
    shop: SH(RA, 1, FLOAT, ['sleep'])
  };
  const sum = credits.creditSummary(credits.normalizeLedger(led), '2026-09-20', false);
  assert.equal(sum.balance, 10000 + (300 - 120) + PRICE9 + 140 - FLOAT, 'one of the five sources is not in the balance');
  const without = credits.creditSummary(credits.normalizeLedger(Object.assign({}, led, { shop: null })), '2026-09-20', false);
  assert.equal(without.balance - sum.balance, FLOAT, 'taking the shop out gives back exactly what it took');
});

test('shop: two windows buying the same thing are charged for it once', () => {
  // THE WHOLE MONEY MODEL. Both windows were holding the same record at move 0 and both pressed
  // Buy, so both wrote move 1: one of the two is dropped, and the dropped one costs nothing.
  const mine = SH(RA, 1, FLOAT, ['sleep']);
  const theirs = SH(RB, 1, FLOAT, ['sleep']);
  const ab = credits.mergeLedger(credits.mergeLedger(null, { shop: mine }).ledger, { shop: theirs }).ledger;
  const ba = credits.mergeLedger(credits.mergeLedger(null, { shop: theirs }).ledger, { shop: mine }).ledger;
  assert.deepEqual(ab.shop, ba.shop, 'the two windows would hold different records');
  assert.equal(ab.shop.by, RB, 'the larger id takes the tie');
  assert.equal(ab.shop.spent, FLOAT, 'one purchase, one price');
  assert.equal(shopBalance(ab), -FLOAT);
  // the losing window's own copy arriving again changes nothing: that is what stops a second charge
  assert.equal(credits.mergeLedger(ab, { shop: mine }).changed, false);
  assert.equal(credits.mergeLedger(ab, { shop: theirs }).changed, false);
  assert.equal(shopBalance(credits.mergeLedger(ab, { shop: mine }).ledger), -FLOAT);
  // and the bank each window keeps carries no part of a purchase, so it cannot add a second one
  assert.equal(JSON.stringify(ab.bank), '{}');
});

test('shop: the later record wins WHOLE and `owned` is never unioned', () => {
  // THE 372,000 BUG IN THIS SHOP'S SHAPE. A union would keep the loser's item while the `spent`
  // that paid for it went with the record that lost, so the merge takes one record entire.
  // The pair below cannot happen while one thing is on the shelf, because the only move there is
  // raises `spent` by the one price: it is the rule for the day there are two, and it is read here
  // on the function that will have to keep it (shop.merge, through the ledger).
  const bought = SH(RA, 1, FLOAT, ['sleep']);
  const other = SH(RB, 2, FLOAT * 2, []);
  const ab = credits.mergeLedger(credits.mergeLedger(null, { shop: bought }).ledger, { shop: other }).ledger;
  const ba = credits.mergeLedger(credits.mergeLedger(null, { shop: other }).ledger, { shop: bought }).ledger;
  assert.deepEqual(ab.shop, ba.shop, 'the merge is not the same both ways round');
  assert.deepEqual(Object.keys(ab.shop.owned), [], 'owned was unioned');
  assert.equal(ab.shop.spent, FLOAT * 2, 'the winner did not bring its own money');
  assert.equal(shopMod.owns(ab.shop, 'sleep'), false, 'a dropped purchase left its item behind');
  // nothing is maxed, so the rule is the empty list and merging either way round agrees
  assert.deepEqual(shopMod.MAX_FIELDS, []);
  assert.deepEqual(shopMod.merge(bought, other), shopMod.merge(other, bought));
});

test('shop: a stale copy never gives a purchase back and never charges twice', () => {
  const none = SH(RA, 0, 0, []);
  const one = SH(RA, 1, FLOAT, ['sleep']);
  const a = credits.mergeLedger(null, { shop: one });
  assert.equal(a.changed, true);
  assert.deepEqual(a.ledger.shop, one);
  // the copy from BEFORE the purchase arriving late (another window's throttled write) changes
  // nothing: not the item and not the money
  const back = credits.mergeLedger(a.ledger, { shop: none });
  assert.equal(back.changed, false);
  assert.equal(shopMod.owns(back.ledger.shop, 'sleep'), true);
  assert.equal(shopBalance(back.ledger), -FLOAT);
  // and merging the same record twice is the same as once
  assert.equal(credits.mergeLedger(a.ledger, { shop: one }).changed, false);
  assert.equal(shopBalance(credits.mergeLedger(a.ledger, { shop: one }).ledger), -FLOAT);
});

test('shop: every accepted move spends, and nothing can be bought twice', () => {
  // there is one op, and it is the one that costs money: a move that spent nothing would write a
  // record two windows could both call (moves, by) without either of them having paid
  assert.deepEqual(shopMod.OPS, ['buy']);
  // The merry stocking, 1K, since 1.58.0 took the sleeping Claude that stood here off the price list
  const none = shopMod.fresh(RA);
  const rec = shopMod.act(none, { op: 'buy', key: 'merry' });
  assert.equal(rec.moves, 1);
  assert.equal(rec.spent, FLOAT);
  assert.equal(shopMod.owns(rec, 'merry'), true);
  assert.equal(shopMod.newer(rec, none), true);
  assert.equal(shopMod.whyNot(rec, { op: 'buy', key: 'merry' }, 1e9), 'you already have the Merry Claude');
  assert.equal(shopMod.act(rec, { op: 'buy', key: 'merry' }), rec, 'a refused move returned a new record');
});

test('shop: the scenes are what the choice and the record mean together', () => {
  // ONE FUNCTION ANSWERS IT, because every way of being wrong has to land in the same place: a
  // choice naming a scene this build dropped, a drawing that scene does not hold, a drawing this
  // build has no row for, a purchase whose record lost a merge, and a first launch with nothing
  // stored at all. The answer is the drawing the scene has always had
  const FREE_SET = { quiet: 'float', typing: 'coding', work: 'snowball', burn: 'dozing', spent: 'stunned' };
  assert.deepEqual(shopMod.wornSlots([], null), FREE_SET, 'a fresh install is not the defaults');
  // THE DESK PAIR LEFT IN 1.57.0 (the owner threw them out), and the working and burning scenes
  // fall back to the snowball and the dozing laptop with nothing pressed
  assert.equal(shopMod.wornSlots([], null).work, 'snowball');
  assert.equal(shopMod.wornSlots([], null).burn, 'dozing');
  assert.deepEqual(shopMod.wornSlots([], {}), FREE_SET);
  assert.deepEqual(shopMod.wornSlots([], { quiet: 'sleep' }), FREE_SET, 'a drawing nobody bought is worn');
  assert.deepEqual(shopMod.wornSlots([], { burn: 'coding', typing: 'sleep', quiet: 'nothing', bogus: 'idle' }), FREE_SET);
  // ...and a stored choice of a desk drawing names something no scene holds now, so it lands on the
  // scene's free drawing like any other stale choice
  assert.deepEqual(shopMod.wornSlots([], { typing: 'working', work: 'working', burn: 'despair' }), FREE_SET,
    'a scene kept a desk drawing it no longer holds');
  // ...AND THE SCENE THAT WAS ADDED FOR IT HOLDS ITS FREE DRAWING ALONE. Its second cell was
  // `coding`, borrowed from the typing scene, until 1.48.0, and then `digging`, until 1.58.2
  // withdrew that from everybody, its owners included (shop.js, RETIRED). So neither a stored choice
  // of it nor a receipt for it reaches anything: the owner wears the snowball like everybody else
  assert.deepEqual(shopMod.wornSlots([], { work: 'digging' }), FREE_SET, 'a withdrawn drawing is worn');
  assert.equal(shopMod.whyNotWear([], 'work', 'digging'), 'that does not go there');
  assert.equal(shopMod.whyNotWear([], 'work', 'coding'), 'that does not go there',
    'the borrowed cell is still being shared');
  const dug = [shopMod.slotOf('digging')];
  assert.deepEqual(shopMod.wornSlots(dug, null), FREE_SET, 'its owner is still wearing a withdrawn drawing');
  assert.deepEqual(shopMod.wornSlots(dug, { work: 'digging' }), FREE_SET,
    'a stored choice put a withdrawn drawing back on');
  assert.equal(shopMod.whyNotWear(dug, 'work', 'digging'), 'that does not go there',
    'its owner may choose a withdrawn drawing again');
  // ...and ONE PRESS STILL MOVES ONE CELL, which is worth keeping because two scenes still share a
  // drawing (`float` is quiet's fallback and burn's alternative): a choice made in one of them
  // answers there and nowhere else
  assert.deepEqual(shopMod.wornSlots(dug, { burn: 'float' }),
    Object.assign({}, FREE_SET, { burn: 'float' }),
    'one scene\'s choice reached another scene');
  // and the condition that shared cell arrived under is still true: a PRICED drawing stands in one
  // scene only, or the shop's one aiming bar would land on two cells at once (shop.js asserts it at
  // load, and this is the same statement read off the data)
  const priced = shopMod.SLOTS.reduce((a, s) => a.concat(s.opts.filter((k) => shopMod.itemOf(k).price)), []);
  assert.deepEqual(priced.filter((k, i) => priced.indexOf(k) !== i), [],
    'a priced drawing stands in two scenes');
  // A SCENE SELLS A DRAWING AGAIN since 1.60.0: the fish-bun Claude in quiet's second cell, after the
  // one release (1.58.2) when no scene sold anything and these checks had no row to be run against.
  // Pinned by name, so the next scene drawing put on sale is a line here and not a silent pass
  assert.deepEqual(priced, ['fishbun'], 'which scene drawings are sold moved: read the bought-scene checks below');
  // UNBOUGHT, nothing stored can reach it, which is the rule every priced drawing keeps
  assert.deepEqual(shopMod.wornSlots([], { quiet: 'fishbun' }), FREE_SET, 'a drawing nobody bought is worn');
  assert.equal(shopMod.whyNotWear([], 'quiet', 'fishbun'), 'that has not been bought');
  // BOUGHT, it is worn without a second press, because a purchase that showed nothing would read as
  // nothing having happened. An explicit choice of the free one still holds, and it goes in its own
  // scene and in no other
  const bun = [shopMod.slotOf('fishbun')];
  assert.deepEqual(shopMod.wornSlots(bun, null), Object.assign({}, FREE_SET, { quiet: 'fishbun' }));
  assert.deepEqual(shopMod.wornSlots(bun, { quiet: 'float' }), FREE_SET, 'a choice of the free one was overruled');
  assert.deepEqual(shopMod.wornSlots(bun, { quiet: 'fishbun' }), Object.assign({}, FREE_SET, { quiet: 'fishbun' }));
  assert.equal(shopMod.whyNotWear(bun, 'quiet', 'fishbun'), null);
  assert.equal(shopMod.whyNotWear(bun, 'burn', 'fishbun'), 'that does not go there');
  // ...and the cell it stands in is the one the withdrawn sleeping Claude left. Its receipt buys
  // nothing here, and its owner's stale choice of it is "nothing chosen", which puts on what they
  // bought now if they bought it
  assert.equal(shopMod.whyNotWear([shopMod.slotOf('sleep')], 'quiet', 'fishbun'), 'that has not been bought');
  assert.equal(shopMod.wornSlots(bun.concat([shopMod.slotOf('sleep')]), { quiet: 'sleep' }).quiet, 'fishbun');
  // ...and THE SLEEPING CLAUDE IS THE SAME as the digging one: withdrawn from its owners too, so the
  // receipt puts nothing on and a stored choice of it is a stale choice like any other
  const paid = [shopMod.slotOf('sleep')];
  assert.deepEqual(shopMod.wornSlots(paid, null), FREE_SET, 'its owner is still wearing a withdrawn drawing');
  assert.deepEqual(shopMod.wornSlots(paid, { quiet: 'float' }), FREE_SET);
  assert.deepEqual(shopMod.wornSlots(paid, { quiet: 'sleep' }), FREE_SET,
    'a stored choice put a withdrawn drawing back on');
  // the same question as a refusal, for the host to answer a message with
  assert.equal(shopMod.whyNotWear(paid, 'quiet', 'sleep'), 'that does not go there',
    'its owner may choose a withdrawn drawing again');
  assert.equal(shopMod.whyNotWear([], 'quiet', 'sleep'), 'that does not go there');
  assert.equal(shopMod.whyNotWear([], 'burn', 'coding'), 'that does not go there');
  assert.equal(shopMod.whyNotWear([], 'burn', 'sleep'), 'that does not go there');
  // 1.53.1: the small Claude left the quiet scene when the floating one took its place, and the
  // floating one stayed in the burning scene as well, free now, so nothing has to be bought for it
  assert.equal(shopMod.whyNotWear([], 'quiet', 'idle'), 'that does not go there');
  assert.deepEqual(shopMod.wornSlots([], { quiet: 'idle' }), FREE_SET, 'a scene kept a drawing it no longer holds');
  assert.equal(shopMod.whyNotWear([], 'burn', 'float'), null, 'the floating Claude has to be bought for burning');
  assert.equal(shopMod.whyNotWear([], 'quiet', 'float'), null);
  assert.equal(shopMod.whyNotWear([], 'nope', 'idle'), 'no such scene');
  assert.equal(shopMod.whyNotWear([], null, 'idle'), 'no such scene');
  // 1.57.0: the desk pair go nowhere any more
  assert.equal(shopMod.whyNotWear([], 'typing', 'working'), 'that does not go there');
  assert.equal(shopMod.whyNotWear([], 'work', 'working'), 'that does not go there');
  assert.equal(shopMod.whyNotWear([], 'burn', 'despair'), 'that does not go there');
  assert.equal(shopMod.whyNotWear([], 'burn', 'dozing'), null, 'a scene\'s free drawing was refused');

  // A PURCHASE THAT TURNED FREE (1.53.1). The floating Claude was 1,000 in the burning scene and a
  // buyer who never pressed it wore it there because it was bought; free, it is not bought, so the
  // purchase is written in as the choice it stood for, read off the RAW record clean() would strip
  const boughtFloat = { by: '', owned: { 'mascot:float': 1 }, moves: 1, spent: 1000 };
  assert.deepEqual(shopMod.FREED, { float: 'burn' });
  assert.equal(shopMod.clean(boughtFloat).owned['mascot:float'], undefined,
    'clean() keeps the free key, so the purchase could be read off the cleaned record instead');
  assert.equal(shopMod.wornSlots([], {}).burn, 'dozing', 'without the carry a buyer goes back to the fallback');
  assert.deepEqual(shopMod.carryFreed(boughtFloat, {}), { burn: 'float' });
  assert.deepEqual(shopMod.carryFreed(boughtFloat, null), { burn: 'float' });
  assert.equal(shopMod.wornSlots([], shopMod.carryFreed(boughtFloat, {})).burn, 'float',
    'the carried choice does not put the floating Claude back in the burning scene');
  // ...and the rest of the preference rides along untouched
  assert.deepEqual(shopMod.carryFreed(boughtFloat, { typing: 'working', work: 'digging' }),
    { typing: 'working', work: 'digging', burn: 'float' });
  // a stale or junk burning choice was being decided by the price too, so it is carried over
  assert.deepEqual(shopMod.carryFreed(boughtFloat, { burn: 'sleep' }), { burn: 'float' });
  assert.deepEqual(shopMod.carryFreed(boughtFloat, { burn: 7 }), { burn: 'float' });
  // A CHOICE THAT STANDS IS KEPT, whichever drawing it names
  assert.equal(shopMod.carryFreed(boughtFloat, { burn: 'dozing' }), null, 'a reader who chose the fallback was overruled');
  // ...and a choice of the drawing that WAS the fallback is a choice of the fallback, so it moves to
  // the one that is the fallback now rather than to the purchase (SUCCEEDED, below)
  assert.deepEqual(shopMod.carryFreed(boughtFloat, { burn: 'despair' }), { burn: 'dozing' },
    'a reader who chose sinking over the purchase was handed the purchase');
  assert.equal(shopMod.carryFreed(boughtFloat, { burn: 'float' }), null, 'an already carried choice was written again');
  // NOTHING BOUGHT, NOTHING CARRIED: every reader who never paid for it keeps the free fallback
  assert.equal(shopMod.carryFreed({ by: '', owned: {}, moves: 0, spent: 0 }, {}), null);
  assert.equal(shopMod.carryFreed({ owned: { 'mascot:float': 0 } }, {}), null);
  assert.equal(shopMod.carryFreed({ owned: { 'mascot:sleep': 1 } }, {}), null);
  for (const junk of [undefined, null, 0, 'x', [], { owned: null }, { owned: 'mascot:float' }]) {
    assert.equal(shopMod.carryFreed(junk, {}), null, 'a stored shop that is not a record carried something');
  }
  // ...and the preference handed in is never written to
  const pref = { typing: 'working', quiet: 'idle' };
  shopMod.carryFreed(boughtFloat, pref);
  assert.deepEqual(pref, { typing: 'working', quiet: 'idle' });

  // A PICK OF THE SMALL CLAUDE IS A PICK OF THE QUIET SCENE'S FREE DRAWING, and is moved to the one
  // that is free there now. Left alone a stale pick falls back to what was BOUGHT first: a reader
  // with the fish-bun Claude (1.60.0, and the sleeping one before 1.58.2) who had pressed the small
  // one back would be handed the bought drawing (shop.js, SUCCEEDED)
  assert.deepEqual(shopMod.SUCCEEDED, {
    idle: { at: 'quiet', by: 'float' },
    working: { at: 'work', by: 'snowball' },
    despair: { at: 'burn', by: 'dozing' }
  });
  // THE DESK PAIR (1.57.0) are the same case: a pick of the desk was a pick of THE FREE ONE, and is
  // given the free one that is there now
  assert.deepEqual(shopMod.carryFreed(null, { work: 'working' }), { work: 'snowball' });
  assert.equal(shopMod.wornSlots(dug, shopMod.carryFreed(null, { work: 'working' })).work, 'snowball');
  assert.deepEqual(shopMod.carryFreed(null, { burn: 'despair' }), { burn: 'dozing' });
  // ...and a pick of the desk in TYPING needs no move: typing sells nothing, so it lands on the laptop
  assert.equal(shopMod.carryFreed(null, { typing: 'working' }), null);
  assert.equal(shopMod.wornSlots(dug, { typing: 'working' }).typing, 'coding');
  assert.equal(shopMod.wornSlots(bun, { quiet: 'idle' }).quiet, 'fishbun',
    'without the move a stale pick falls back to the bought drawing (so this test no longer says anything)');
  const moved = shopMod.carryFreed(null, { quiet: 'idle', typing: 'working' });
  assert.deepEqual(moved, { quiet: 'float', typing: 'working' });
  assert.equal(shopMod.wornSlots(['mascot:sleep'], moved).quiet, 'float', 'the reader who pressed the free one got another');
  assert.equal(shopMod.wornSlots(bun, moved).quiet, 'float', 'the reader who pressed the free one got the bought one');
  // ...for a reader who bought nothing as well, and alongside a freed purchase
  assert.deepEqual(shopMod.carryFreed(undefined, { quiet: 'idle' }), { quiet: 'float' });
  assert.deepEqual(shopMod.carryFreed(boughtFloat, { quiet: 'idle' }), { quiet: 'float', burn: 'float' });
  // ...and only a pick of `idle` moves: the rest of the quiet scene's picks stand. A pick of the
  // withdrawn sleeping Claude is NOT moved either (1.58.2): wornSlots already lands it on the
  // floating one, and an entry would be a write of the same answer into every owner's preference
  assert.equal(shopMod.carryFreed(null, { quiet: 'float' }), null);
  assert.equal(shopMod.carryFreed(null, { quiet: 'sleep' }), null);
  assert.equal(shopMod.carryFreed(null, { work: 'digging', pool: ['stocking'] }), null);
  assert.equal(shopMod.carryFreed(null, { typing: 'idle' }), null, 'a pick in another scene was moved');
  for (const junk of [undefined, null, 'idle', 0, []]) {
    assert.equal(shopMod.carryFreed(null, junk), null, 'a preference that is not one moved something');
  }
});

test('shop: nothing is bought by naming something that is not sold', () => {
  // THE EMPTY SLOTS ON THE SHELF ARE NOT CATALOG ROWS, so there is no name for one to be bought
  // under: this is the same rule that stops a hand-edited store holding a thousand items, read from
  // the other side (shop.js, itemOf and clean)
  const none = shopMod.fresh(RA);
  for (const key of ['soon', 'witch', 'mascot:sleep', '', 'sleep ', '__proto__']) {
    assert.equal(shopMod.whyNot(none, { op: 'buy', key }, 1e9), 'nothing is sold under that name', key);
    assert.equal(shopMod.act(none, { op: 'buy', key }), none, key + ' was bought');
  }
  // ...and what comes with the extension cannot be bought either, because it is already theirs
  for (const s of shopMod.ITEMS.filter((i) => !i.price)) {
    assert.equal(shopMod.whyNot(none, { op: 'buy', key: s.key }, 1e9), 'you already have the ' + s.name);
    assert.equal(shopMod.act(none, { op: 'buy', key: s.key }), none, s.key + ' was bought');
  }
  assert.equal(shopMod.whyNot(none, { op: 'buy', key: null }, 1e9), 'nothing is sold under that name');
  assert.equal(shopMod.whyNot(none, { op: 'melt', key: 'sleep' }, 1e9), 'unknown action');
  assert.equal(shopMod.whyNot(none, { op: 'use', key: 'sleep' }, 1e9), 'unknown action', 'an op this build has no rule for');
  assert.equal(shopMod.whyNot(none, 'buy', 1e9), 'unknown action');
  assert.equal(shopMod.whyNot(null, { op: 'buy', key: 'sleep' }, 1e9), 'there is nothing to spend');
});

test('shop: nothing dearer than the budget can be bought, and a broken budget refuses', () => {
  // the merry stocking, the one 1K drawing still sold since 1.58.0 retired the sleeping Claude
  const none = shopMod.fresh(RA);
  assert.equal(shopMod.whyNot(none, { op: 'buy', key: 'merry' }, FLOAT), null, 'the exact price is enough');
  assert.equal(shopMod.whyNot(none, { op: 'buy', key: 'merry' }, FLOAT - 1), 'not enough credits');
  assert.equal(shopMod.whyNot(none, { op: 'buy', key: 'merry' }, NaN), 'not enough credits', 'a broken ledger bought it');
  assert.equal(shopMod.whyNot(none, { op: 'buy', key: 'merry' }, -1), 'not enough credits');
  // and the price is this module's: a message naming its own costs nothing
  const bought = shopMod.act(none, { op: 'buy', key: 'merry', price: 1 });
  assert.equal(bought.spent, FLOAT, 'a price off the wire was believed');
  // THE PRICE IS SENT AND THE VERDICT IS NOT. The screen is told what a row costs and whether it is
  // owned, and it compares that price with what it may spend the way the stake chips do. A verdict
  // per row would be a second answer to that question, able to disagree with the first one between
  // two replies, and the host is asked again on the message anyway.
  // The priced row is the pool's now: no scene sells anything to a reader who bought nothing since
  // 1.58.0, so the scenes' cells are read for the same four facts on a free row
  const v = shopMod.view(none);
  const row = v.pool.opts.filter((o) => o.key === 'merry')[0];
  assert.deepEqual(Object.keys(row).sort(), ['key', 'name', 'owned', 'price']);
  assert.equal(row.price, FLOAT);
  assert.equal(row.owned, false);
  assert.equal(shopMod.view(bought).pool.opts.filter((o) => o.key === 'merry')[0].owned, true);
  const quiet = v.slots.filter((s) => s.id === 'quiet')[0];
  for (const o of quiet.opts) assert.deepEqual(Object.keys(o).sort(), ['key', 'name', 'owned', 'price']);
  // the scenes' one priced cell (1.60.0) carries the same four facts
  assert.deepEqual(quiet.opts.map((o) => o.key + (o.owned ? '' : '?') + ':' + o.price), ['float:0', 'fishbun?:10000']);
  assert.equal(quiet.pick, false, 'a scene with one drawing of their own is one a press can change');
  // ...and a scene becomes pressable when the reader has two of their own in it: quiet once the
  // fish-bun Claude is bought, and the burning scene for everybody, since it holds two FREE drawings
  const boughtQuiet = shopMod.view(SH(RA, 1, 10000, ['fishbun'])).slots.filter((s) => s.id === 'quiet')[0];
  assert.equal(boughtQuiet.opts.filter((o) => o.key === 'fishbun')[0].owned, true);
  assert.equal(boughtQuiet.pick, true, 'a scene with two of their own is settled');
  const burn = v.slots.filter((s) => s.id === 'burn')[0];
  assert.deepEqual(burn.opts.map((o) => o.key + (o.owned ? '' : '?')), ['dozing', 'float']);
  assert.equal(burn.pick, true, 'a scene with two of their own is settled');
  // a receipt for the withdrawn sleeping Claude does not make quiet pressable, and draws nothing of it
  const receiptQuiet = shopMod.view(SH(RA, 1, FLOAT, ['sleep'])).slots.filter((s) => s.id === 'quiet')[0];
  assert.deepEqual(receiptQuiet.opts.map((o) => o.key + (o.owned ? '' : '?')), ['float', 'fishbun?'],
    'a withdrawn drawing is drawn for its owner');
  assert.equal(receiptQuiet.pick, false, 'a receipt made a scene pressable');
  assert.deepEqual(Object.keys(quiet).sort(), ['free', 'id', 'name', 'opts', 'pick', 'when']);
  // and the view cannot be asked to price anything: it takes no budget at all
  assert.equal(shopMod.view.length, 1, 'the view was handed a purse');
});

test('shop: a stored record is rebuilt at the boundary, never carried over as it stands', () => {
  const n = credits.normalizeLedger({
    shop: {
      by: 'not an id', moves: 2.5, spent: -5, seat: 'mummy', junk: 1,
      owned: { 'mascot:sleep': 1, 'mascot:nobody': 1, 'seat:witch': 1, nonsense: 1, 'mascot:sleep:extra': 1 }
    }
  });
  assert.equal(n.shop.by, '', 'a writer id outside the shape would win every merge tie');
  assert.equal(n.shop.moves, 0);
  assert.equal(n.shop.spent, 0);
  // A key of the owned shape with no row is a receipt from a later build (or a theme whose
  // directory failed to list): carried, never honoured. A key of any other shape is dropped
  assert.deepEqual(Object.keys(n.shop.owned).sort(), [shopMod.slotOf('sleep'), 'mascot:nobody', 'seat:witch'].sort());
  assert.equal(shopMod.owns(n.shop, 'nobody'), false, 'a receipt with no row was honoured');
  assert.equal('nonsense' in n.shop.owned, false, 'a key with no prefix was carried');
  assert.equal('mascot:sleep:extra' in n.shop.owned, false, 'a key outside the owned shape was carried');
  assert.equal('junk' in n.shop, false, 'a field a later version added is not carried into this one');
  assert.equal('seat' in n.shop, false, 'a field an earlier version wrote is not carried either');
  assert.equal(credits.normalizeLedger({ shop: 'nope' }).shop, null);
  assert.equal(credits.normalizeLedger({ shop: 7 }).shop, null);
  // a figure past the ceiling reads as nothing, or it would win every merge forever
  assert.equal(credits.normalizeLedger({ shop: SH(RA, 1e15, FLOAT, ['sleep']) }).shop.moves, 0);
  assert.equal(credits.normalizeLedger({ shop: SH(RA, 1, 1e16, ['sleep']) }).shop.spent, 0);
  // the record is built, not copied, so a "__proto__" in the stored JSON cannot ride along
  const poisoned = credits.normalizeLedger(JSON.parse('{"shop":{"__proto__":{"spent":99999},"moves":1,"spent":1000,"owned":{"mascot:sleep":1},"by":"' + RA + '"}}'));
  assert.equal(poisoned.shop.spent, FLOAT);
  assert.equal(Object.getPrototypeOf(poisoned.shop), Object.prototype);
  assert.equal(shopBalance({ shop: poisoned.shop }), -FLOAT);
  // an owned key is a yes and never a count: two of something nobody can buy twice is one of it
  const twice = credits.normalizeLedger({ shop: Object.assign(SH(RA, 1, FLOAT, ['sleep']), { owned: { 'mascot:sleep': 7 } }) });
  assert.deepEqual(twice.shop.owned, { 'mascot:sleep': 1 });
});

test('shop: what was bought stays bought when it leaves the price list', () => {
  // The forge's rule, from the other side: an item taken out of the shop moves to RETIRED rather
  // than being deleted, so clean() still believes it and the record that paid for it keeps it.
  // 1.58.0 PUT THE FIRST THREE IN IT, on the owner's call (quality), and they are not to come back:
  // the sleeping Claude, the digging Claude and the first stocking. Pinned by name, so putting one
  // back is a decision this line has to be edited for rather than a row quietly moved
  const known = shopMod.ITEMS.concat(shopMod.RETIRED).map((s) => s.key);
  const GONE = ['sleep', 'digging', 'stocking'];
  assert.deepEqual(shopMod.RETIRED.map((s) => s.key), GONE);
  for (const s of shopMod.RETIRED) {
    // the list sets the flag, so a row moved in cannot forget the one field `whyNot` refuses on
    assert.equal(s.retired, true, s.key + ' is in RETIRED and does not say so');
    // ...and it keeps the price it was sold at: that is what its owners' `spent` paid
    assert.ok(s.price > 0 && shopMod.PRICES.indexOf(s.price) >= 0, s.key + ' lost its rung');
    assert.equal(shopMod.kindOf(s.key), shopMod.SLOT, s.key + ' is not a mascot drawing any more');
    assert.equal(shopMod.ITEMS.some((i) => i.key === s.key), false, s.key + ' is still in ITEMS too');
  }
  // ...and nothing still on sale carries the flag, which is what keeps the merry stocking sold
  assert.ok(shopMod.ITEMS.every((i) => !i.retired), 'a drawing on sale carries a retirement flag');
  assert.equal(shopMod.whyNot(shopMod.fresh(RA), { op: 'buy', key: 'merry' }, 1e9), null,
    'the stocking that was kept stopped selling with the one that was retired');
  // what the rule actually promises: every key the catalog knows survives a round trip, and the
  // money is kept whatever happens to the lists, because `spent` is one number and not a sum of rows
  for (const key of known) {
    if (!shopMod.itemOf(key).price) continue;      // free is had without a record saying so
    const rec = SH(RA, 1, shopMod.itemOf(key).price, [key]);
    const back = credits.normalizeLedger({ shop: rec }).shop;
    assert.equal(shopMod.owns(back, key), true, key + ' did not survive the boundary');
    assert.equal(shopBalance({ shop: back }), -shopMod.itemOf(key).price);
  }
  // AND THE HOST WILL NOT SELL ONE AGAIN, to anybody. Refused on the message with its own sentence,
  // with a purse that covers it, so the refusal is the retirement and not the money; `act` hands the
  // same record back, so nothing is charged. AN OWNER IS TOLD THE SAME (1.58.2): they hold the
  // receipt and nothing they can wear, so "you already have it" would be the wrong sentence. A
  // retired THEME is the other way round and keeps "you already have it" (test/themes.test.js)
  const none = shopMod.fresh(RA);
  for (const s of shopMod.RETIRED) {
    assert.equal(shopMod.whyNot(none, { op: 'buy', key: s.key }, 1e9), 'the ' + s.name + ' is no longer sold');
    assert.equal(shopMod.act(none, { op: 'buy', key: s.key }), none, s.key + ' was charged for');
    const mine = SH(RA, 1, s.price, [s.key]);
    assert.equal(shopMod.whyNot(mine, { op: 'buy', key: s.key }, 1e9), 'the ' + s.name + ' is no longer sold',
      'its owner was told something other than that it is gone');
    assert.equal(shopMod.act(mine, { op: 'buy', key: s.key }), mine, s.key + ' was bought twice');
  }
});

test('shop: a withdrawn drawing is drawn, worn and played for nobody, its owners included', () => {
  // 1.58.2 (2026-12-24): the owner asked for them to be taken from their buyers too and the default
  // put back. The receipt stays and the drawing goes, for everybody. No refund (shop.js, RETIRED)
  const GONE = shopMod.RETIRED.map((s) => s.key);
  const where = (v) => v.slots.reduce((a, s) => a.concat(s.opts.map((o) => s.id + ':' + o.key)), [])
    .concat(v.pool.opts.map((o) => 'pool:' + o.key));
  // NONE OF THEM STANDS ANYWHERE, which is the whole of the withdrawal (shop.js asserts it at load;
  // this reads it off the data)
  for (const k of GONE) {
    assert.equal(shopMod.POOL.indexOf(k), -1, k + ' is still in the pool');
    assert.equal(shopMod.SLOTS.some((sc) => sc.opts.indexOf(k) >= 0), false, k + ' still stands in a scene');
  }
  assert.deepEqual(shopMod.POOL, ['blackhole', 'merry']);

  const scene = (vw, id) => vw.slots.filter((s) => s.id === id)[0];
  const shape = (vw) => JSON.stringify({ slots: vw.slots, pool: vw.pool, themes: vw.themes });
  const pref = { quiet: 'sleep', work: 'digging', pool: ['stocking', 'merry', 'blackhole'] };
  // THE TWO READERS, one who never bought any and one who bought all three before 1.58.0. The owner
  // holds every receipt, and has bought the merry stocking as well, so a pool that is in play for
  // them is not also an empty pool for the wrong reason
  const sum = shopMod.RETIRED.reduce((n, s) => n + s.price, 0);
  const none = shopMod.fresh(RA);
  const rec = SH(RA, 4, sum + shopMod.itemOf('merry').price, GONE.concat(['merry']));
  for (const [who, r] of [['a reader who never bought one', none], ['its owner', rec]]) {
    const v = shopMod.view(r);
    for (const k of GONE) {
      assert.equal(where(v).filter((w) => w.split(':')[1] === k).length, 0, k + ' was drawn for ' + who);
    }
    // the working scene is its free drawing alone and settled, and quiet is the floating Claude
    // beside the fish-bun one (1.60.0), which neither of them bought, so it is settled too; the row
    // that has no scene is the black hole and the merry stocking, with its four cells kept
    assert.deepEqual(scene(v, 'quiet').opts.map((o) => o.key + (o.owned ? '' : '?')), ['float', 'fishbun?'], who);
    assert.deepEqual(scene(v, 'work').opts.map((o) => o.key), ['snowball'], who);
    assert.equal(scene(v, 'quiet').pick, false, who);
    assert.equal(scene(v, 'work').pick, false, who);
    assert.deepEqual(v.pool.opts.map((o) => o.key), ['blackhole', 'merry'], who);
    assert.equal(v.pool.cells, shopMod.POOL_CELLS, 'the row lost its empty cells with the drawing');
    // ...and nothing stored puts one on: the scenes fall back to their free drawing and the pool
    // plays only what is in POOL
    const owned = shopMod.push(r, pref).owned;
    assert.deepEqual(shopMod.wornSlots(owned, pref), shopMod.wornSlots([], null),
      'a withdrawn drawing is worn by ' + who);
    assert.equal(shopMod.randomPool(owned, pref).indexOf('stocking'), -1, 'the stocking is in play for ' + who);
    assert.equal(shopMod.whyNotWear(owned, 'quiet', 'sleep'), 'that does not go there', who);
    assert.equal(shopMod.whyNotWear(owned, 'work', 'digging'), 'that does not go there', who);
    assert.equal(shopMod.whyNotPool(owned, 'stocking'), 'that is not one of the random drawings', who);
    assert.equal(shopMod.poolAfter(owned, pref, 'stocking', true), null, 'the stocking was switched on for ' + who);
  }
  // THE OWNER'S SHELF IS EVERYBODY'S SHELF, apart from what else they own: the scenes are the same
  // rows, cell for cell, and the pool differs only in the merry stocking being theirs
  const mineV = shopMod.view(rec);
  assert.equal(JSON.stringify(mineV.slots), JSON.stringify(shopMod.view(none).slots),
    'the owner of a withdrawn drawing is shown a different shelf');
  assert.deepEqual(mineV.pool.opts.map((o) => o.key + (o.owned ? '' : '?')), ['blackhole?', 'merry']);
  assert.ok(shape(mineV).indexOf('"sleep"') < 0 && shape(mineV).indexOf('"digging"') < 0
    && shape(mineV).indexOf('"stocking"') < 0, 'a withdrawn key is somewhere in the owner\'s view');
  // ...and the owner's push wears the defaults and plays what is left
  const p = shopMod.push(rec, pref);
  assert.deepEqual(p.slots, { quiet: 'float', typing: 'coding', work: 'snowball', burn: 'dozing', spent: 'stunned' });
  assert.deepEqual(p.pool, ['merry']);

  // THE RECEIPTS STAY, which is the half of 1.58.2 that is a promise about money. The keys are still
  // in `owned`, `spent` is untouched, and so the balance is exactly what it was: minus what was paid
  assert.deepEqual(p.owned, ['merry'].concat(GONE).map((k) => shopMod.slotOf(k)), 'a receipt left the push');
  const back = credits.normalizeLedger({ shop: rec }).shop;
  assert.deepEqual(back, shopMod.clean(rec), 'the boundary and clean() disagree about the record');
  assert.deepEqual(Object.keys(back.owned).sort(), Object.keys(rec.owned).sort(), 'a receipt was cleaned out');
  assert.equal(back.spent, rec.spent, 'what was paid for a withdrawn drawing moved');
  assert.equal(back.moves, rec.moves);
  assert.equal(shopBalance({ shop: back }), -rec.spent, 'the owner\'s balance moved');
  // ...and a merge with another window that has the same record, or an older one, keeps them too
  const older = SH(RA, 1, shopMod.itemOf('sleep').price, ['sleep']);
  for (const other of [rec, older]) {
    const m = credits.mergeLedger({ shop: rec }, { shop: other }).ledger.shop;
    assert.deepEqual(Object.keys(m.owned).sort(), Object.keys(rec.owned).sort(), 'a merge dropped a receipt');
    assert.equal(m.spent, rec.spent, 'a merge moved what was paid');
  }
  // and its owner is offered nothing of it to buy, and the host sells it to nobody. What they are
  // offered is what anybody is (the fish-bun Claude, 1.60.0, and the black hole)
  const ownersSale = mineV.slots.reduce((a, s) => a.concat(s.opts), []).concat(mineV.pool.opts)
    .filter((o) => o.price && !o.owned).map((o) => o.key);
  assert.deepEqual(ownersSale, ['fishbun', 'blackhole']);
  for (const k of GONE) assert.equal(shopMod.act(rec, { op: 'buy', key: k }), rec, k + ' was sold to its owner');
});

test('shop: the shop, the wallet and the sword travel in one write and never touch each other', () => {
  const led = credits.mergeLedger(null, {
    forge: SW(RA, 3, 5, 5, 850, 3),
    market: MK(RA, 2, 1, 500, 640, 640),
    shop: SH(RA, 1, FLOAT, ['sleep'])
  });
  assert.equal(led.changed, true);
  assert.equal(led.ledger.forge.level, 3);
  assert.equal(led.ledger.market.earned, 640);
  assert.equal(led.ledger.shop.spent, FLOAT);
  // a write that moves only the shop leaves the other two exactly as they were
  const onlyShop = credits.mergeLedger(led.ledger, { shop: SH(RB, 2, FLOAT, ['sleep']) });
  assert.equal(onlyShop.changed, true);
  assert.deepEqual(onlyShop.ledger.market, led.ledger.market);
  assert.deepEqual(onlyShop.ledger.forge, led.ledger.forge);
  // and the other way round
  const onlyWallet = credits.mergeLedger(onlyShop.ledger, { market: MK(RA, 3, 1, 1000, 640, 640, HOLD(500)) });
  assert.deepEqual(onlyWallet.ledger.shop, onlyShop.ledger.shop);
});

test('shop: two windows buying at once converge, and the loser is told', () => {
  // The whole path, through the real store: write, read back, and the window whose record lost
  // keeps neither the purchase nor the charge
  const shared = sharedStorage();
  const va = shared.view();
  const vb = shared.view();
  let clock = 0;
  const A = credits.createLedgerStore(va, { minIntervalMs: 60000, now: () => clock });
  const B = credits.createLedgerStore(vb, { minIntervalMs: 60000, now: () => clock });
  // both windows press Buy off the same record. One forced write each, the money and the item
  // together, the way the host sends it
  // (the merry stocking, a 1K drawing still sold: the sleeping Claude this used was withdrawn in
  // 1.58.2, and "neither can buy it again" below is a question about a drawing that is still sold)
  A.record({ shop: SH(RA, 1, FLOAT, ['merry']) }, true);
  B.record({ shop: SH(RB, 1, FLOAT, ['merry']) }, true);
  shared.deliver();            // each view now holds the other's copy only
  clock = 1000;
  // A writes again and nothing happens, which is the point: its own record LOST the merge, so
  // there is nothing left for it to put back. The window whose record won is the one that heals
  // both views
  const wrote = va.updates;
  A.record(null, true);
  assert.equal(va.updates, wrote, 'the losing window wrote its dropped purchase back');
  B.record(null, true);
  shared.deliver();
  for (const v of [va, vb]) {
    const s = credits.normalizeLedger(v.value).shop;
    assert.equal(s.by, RB, 'the two windows did not settle on one record');
    assert.equal(s.spent, FLOAT, 'the purchase was charged for twice');
    assert.equal(s.moves, 1);
    assert.equal(credits.creditSummary(credits.normalizeLedger(v.value), 'x', false).balance, -FLOAT);
  }
  // and the window that lost finds out: its next read adopts the record that won. It is holding
  // what it paid for all the same, because both windows bought the one thing there is
  clock = 1500;
  const aSees = A.record(null);
  assert.equal(aSees.shop.by, RB);
  assert.equal(shopMod.owns(aSees.shop, 'merry'), true);
  assert.equal(aSees.shop.spent, FLOAT);
  // ...and neither of them can buy it again
  assert.equal(shopMod.whyNot(aSees.shop, { op: 'buy', key: 'merry' }, 1e9), 'you already have the Merry Claude');
});

// --- de-duplication -------------------------------------------------------------------
function permutations(a) {
  if (a.length <= 1) return [a];
  const out = [];
  a.forEach((x, i) => { for (const p of permutations(a.slice(0, i).concat(a.slice(i + 1)))) out.push([x].concat(p)); });
  return out;
}

test('addUsageOnce gives the same sum whatever the line order', () => {
  const lines = [
    ['k1', [2, 1, 100, 1000]], ['k1', [2, 50, 100, 1000]], ['k1', [2, 120, 100, 1000]], ['k1', [0, 0, 0, 0]],
    ['k2', [3, 10, 0, 2000]], ['k2', [3, 40, 0, 2000]]
  ];
  const expect = { input: 5, output: 160, cache_creation: 100, cache_read: 3000 };
  const perms = permutations(lines);
  assert.equal(perms.length, 720);
  for (const p of perms) {
    const sum = U.zeroTokens();
    const seen = new Map();
    let reqs = 0;
    for (const [k, v] of p) if (U.addUsageOnce(sum, seen, k, { input: v[0], output: v[1], cache_creation: v[2], cache_read: v[3] })) reqs++;
    assert.deepEqual(sum, expect);
    assert.equal(reqs, 2);
  }
});

// --- sweep ----------------------------------------------------------------------------
test('sweep matches the hand-computed totals', () => {
  const sw = sweepSync(PROJ, 0);
  assert.deepEqual(sw.days, EXPECT);
  assert.equal(sw.stats.files, 2); // notes.txt is not a transcript
  assert.equal(sw.stats.errors, 0);
});

test('chunk boundaries: tiny chunks, multi-byte splits, lines longer than a chunk', () => {
  const buf = fs.readFileSync(PATH_A);
  const longest = Math.max(...FILE_A.split('\n').map((l) => Buffer.byteLength(l)));
  for (const chunk of [5, 17, 1000, 4096]) {
    assert.ok(longest > chunk, 'fixture has a line longer than ' + chunk);
    // at least one boundary lands inside a multi-byte character (a UTF-8 continuation byte)
    let splits = 0;
    for (let p = chunk; p < buf.length; p += chunk) if ((buf[p] & 0xc0) === 0x80) splits++;
    assert.ok(splits > 0, 'chunk ' + chunk + ' splits a multi-byte character');
    assert.deepEqual(sweepSync(PROJ, 0, chunk).days, EXPECT, 'chunk ' + chunk);
  }
});

test('since: only files and lines from that local midnight on', () => {
  const sw = sweepSync(PROJ, dayStart(D2));
  assert.deepEqual(sw.days, { '2026-09-21': EXPECT['2026-09-21'] });
  const none = sweepSync(PROJ, MTIME.getTime() + 1); // every file is older than this
  assert.equal(none.stats.files, 0);
});

test('sweep steps respect the budget between chunks and can be closed midway', () => {
  const sw = credits.createSweep(PROJ, 0, 5);
  let steps = 0;
  while (!sw.step(0)) steps++; // zero budget: one chunk per step
  assert.ok(steps > 100);
  assert.deepEqual(sw.days, EXPECT);
  const half = credits.createSweep(PROJ, 0, 5);
  half.step(0); half.step(0);
  half.close();
  assert.equal(half.stats.errors, 0);
});

test('live path (parseLinesInto) agrees with the sweep for today, across random appends', () => {
  const origLoad = Module._load;
  Module._load = function (req) { return req === 'vscode' ? {} : origLoad.apply(this, arguments); };
  process.env.CUC_TEST = '1';
  let T;
  try { T = require(path.join(ROOT, 'extension.js'))._test; } finally { Module._load = origLoad; }
  const start = dayStart(D2);
  let seed = 12345;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let run = 0; run < 20; run++) {
    const today = U.zeroTokens();
    let count = 0;
    for (const p of [PATH_A, PATH_B]) {
      const bytes = fs.readFileSync(p);
      const acc = T.freshAcc();
      let carry = '';
      // same as readTokens: decode the appended bytes, keep the unfinished last line for later
      for (let pos = 0; pos < bytes.length;) {
        const n = 1 + Math.floor(rnd() * 3000);
        const lines = (carry + bytes.subarray(pos, pos + n).toString('utf8')).split('\n');
        carry = lines.pop() || '';
        T.parseLinesInto(acc, lines, start, start);
        pos += n;
      }
      for (const [k] of U.USAGE_FIELDS) today[k] += acc.today[k];
      count += acc.count;
    }
    assert.deepEqual(today, EXPECT['2026-09-21'], 'run ' + run);
    assert.equal(count, EXPECT_D2_REQUESTS, 'run ' + run);
  }
});

test('catchUpSince: midnight before the last sweep day; future sweptAt clamped to now', () => {
  const swept = new Date(2026, 8, 22, 16, 30).getTime();
  assert.equal(credits.catchUpSince(swept, swept + 1000), new Date(2026, 8, 21).getTime());
  assert.equal(credits.catchUpSince(0), 0);
  const now = new Date(2026, 8, 22, 9, 0).getTime();
  const future = new Date(2026, 11, 1).getTime();
  assert.equal(credits.catchUpSince(future, now), new Date(2026, 8, 21).getTime());
});

// --- store: throttled writes, local ledger ---------------------------------------------------
function clone(x) { return x == null ? x : JSON.parse(JSON.stringify(x)); }
// One window's view of globalState. Writes reach other views only when delivered, like VS Code's
// cross-window broadcast
function sharedStorage() {
  const views = [];
  const queue = [];
  function view() {
    const v = {
      value: undefined, updates: 0,
      get: () => v.value,
      update: (k, x) => {
        assert.equal(k, credits.LEDGER_KEY);
        v.updates++;
        v.value = clone(x);
        for (const o of views) if (o !== v) queue.push({ to: o, value: clone(x) });
        return Promise.resolve();
      }
    };
    views.push(v);
    return v;
  }
  return { view, deliver() { while (queue.length) { const m = queue.shift(); m.to.value = m.value; } } };
}
const day = (n) => ({ input: 0, output: 0, cache_creation: 0, cache_read: n });

test('throttle: ten records in a minute write once; after 60s once more; a sweep result writes at once', () => {
  const s = sharedStorage().view();
  let clock = 0;
  const store = credits.createLedgerStore(s, { minIntervalMs: 60000, now: () => clock });
  let shown;
  for (let i = 1; i <= 10; i++) { clock = i * 1000; shown = store.record({ days: { '2026-09-21': day(i * 100) } }); }
  assert.equal(s.updates, 1);
  assert.equal(s.value.days['2026-09-21'].cache_read, 100);  // what was written first
  assert.equal(shown.days['2026-09-21'].cache_read, 1000);   // what the panel shows: the latest
  clock = 61000;
  store.record(null);
  assert.equal(s.updates, 2);
  assert.equal(s.value.days['2026-09-21'].cache_read, 1000);
  clock = 62000;
  store.record({ days: { '2026-09-01': day(7) }, backfilled: true, sweptAt: 50 }, true);
  assert.equal(s.updates, 3);
  assert.equal(s.value.backfilled, true);
  clock = 200000;
  store.record({ days: { '2026-09-21': day(1000) } }); // nothing new: no write even when due
  assert.equal(s.updates, 3);
});

test('throttled writes never lose the local ledger when storage is overwritten', () => {
  const s = sharedStorage().view();
  let clock = 0;
  const store = credits.createLedgerStore(s, { minIntervalMs: 60000, now: () => clock });
  store.record({ days: { '2026-09-01': day(500) }, backfilled: true, sweptAt: 9 }, true);
  // another window's stale write replaces storage: today only, not backfilled
  s.value = { days: { '2026-09-21': day(3) }, backfilled: false, sweptAt: 0, spent: { total: 1 } };
  clock = 10000;
  const shown = store.record({ days: { '2026-09-21': day(5) } });
  assert.equal(shown.days['2026-09-01'].cache_read, 500);
  assert.equal(shown.backfilled, true);
  assert.equal(s.value.backfilled, false); // throttled: not written yet
  clock = 70000;
  store.record(null);
  assert.equal(s.value.backfilled, true);
  assert.equal(s.value.days['2026-09-01'].cache_read, 500);
  assert.equal(s.value.days['2026-09-21'].cache_read, 5);
  assert.deepEqual(s.value.spent, { total: 1 }); // storage's unknown key kept
});

test('bank: a window overwritten by a stale copy heals on its next write', () => {
  const shared = sharedStorage();
  const va = shared.view();
  const vb = shared.view();
  let clock = 0;
  const A = credits.createLedgerStore(va, { minIntervalMs: 60000, now: () => clock });
  const B = credits.createLedgerStore(vb, { minIntervalMs: 60000, now: () => clock });
  A.record({ bank: { [RA]: W(0, 10, 1) } }, true);  // A settles a hand
  B.record({ bank: { [RB]: W(25, 0, 1) } }, true);  // B settles before A's write reaches it
  shared.deliver();                                // each view now holds the other's copy only
  assert.equal(va.value.bank[RA], undefined);     // A's result is gone from A's view of storage
  clock = 1000;
  A.record({ bank: { [RA]: W(0, 10, 2) } }, true); // A's next hand: its local ledger still has [RB] too
  shared.deliver();
  for (const v of [va, vb]) {
    assert.deepEqual(v.value.bank[RA], W(0, 10, 2));
    assert.deepEqual(v.value.bank[RB], W(25, 0, 1));
  }
  assert.equal(credits.creditSummary(credits.normalizeLedger(vb.value), 'x', false).balance, 25 - 10);
});

test('two windows: a backfill clobbered by the other window heals on the next writes', () => {
  const shared = sharedStorage();
  const va = shared.view();
  const vb = shared.view();
  let clock = 0;
  const A = credits.createLedgerStore(va, { minIntervalMs: 60000, now: () => clock });
  const B = credits.createLedgerStore(vb, { minIntervalMs: 60000, now: () => clock });
  A.record({ days: { '2026-09-01': day(500) }, backfilled: true, sweptAt: 9 }, true); // A commits its backfill
  B.record({ days: { '2026-09-21': day(4) } });                                     // B writes before A's reaches it
  shared.deliver(); // A's view now holds B's write and B's view holds A's
  clock = 1000;
  assert.equal(A.record({ days: { '2026-09-21': day(4) } }).days['2026-09-01'].cache_read, 500); // A still shows it
  clock = 61000;
  A.record(null); B.record(null);
  shared.deliver();
  clock = 122000;
  A.record(null); B.record(null);
  shared.deliver();
  for (const v of [va, vb]) {
    assert.equal(v.value.backfilled, true);
    assert.equal(v.value.days['2026-09-01'].cache_read, 500);
    assert.equal(v.value.days['2026-09-21'].cache_read, 4);
  }
});

test('forge: two windows forging the same sword converge, and a stale copy heals', () => {
  const shared = sharedStorage();
  const va = shared.view();
  const vb = shared.view();
  let clock = 0;
  const A = credits.createLedgerStore(va, { minIntervalMs: 60000, now: () => clock });
  const B = credits.createLedgerStore(vb, { minIntervalMs: 60000, now: () => clock });
  // A forges the sword up to +3 over three moves. Both halves of a settlement go in ONE forced
  // write, the way the host sends them: the fee is a grow-only counter in the bank (so what is
  // sent is the running total, not what this move cost) and the sword is the record beside it
  const FEES = [0, 100, 260, 510]; // what the climb has cost by move m
  for (let m = 1; m <= 3; m++) A.record({ forge: SW(RA, m, m, m, FEES[m], m), bank: { [RA]: W(0, FEES[m], m) } }, true);
  // B settles a blackjack hand before A's write reaches it: B has never forged, so it sends no sword
  B.record({ bank: { [RB]: W(50, 0, 1) } }, true);
  shared.deliver(); // each view now holds the other's copy
  // B's write had no sword in it, so storage lost A's for a moment; A's next write puts it back
  clock = 1000;
  A.record(null, true);
  shared.deliver();
  for (const v of [va, vb]) {
    assert.deepEqual(credits.normalizeLedger(v.value).forge, SW(RA, 3, 3, 3, 510, 3), 'the sword did not heal');
    assert.equal(credits.creditSummary(credits.normalizeLedger(v.value), 'x', false).balance, 50 - 510);
  }
  // now B reads the sword, forges it once itself, and A's older copy must not pull it back
  const seen = credits.normalizeLedger(vb.value).forge;
  B.record({ forge: SW(RB, seen.level + 1, seen.moves + 1, seen.tries + 1, 910, 4), bank: { [RB]: W(50, 400, 2) } }, true);
  shared.deliver();
  clock = 2000;
  A.record(null, true); // A still holds its own +3 locally
  shared.deliver();
  for (const v of [va, vb]) {
    const f = credits.normalizeLedger(v.value).forge;
    assert.equal(f.level, 4, 'A pulled the sword back to its own copy');
    assert.equal(f.moves, 4);
    assert.equal(f.by, RB);
  }
  // the money is untouched by any of it: it rides the bank's own counters, one per window
  assert.equal(credits.creditSummary(credits.normalizeLedger(va.value), 'x', false).balance, 50 - 510 - 400);
});

// --- the mine: the one record whose game reads this ledger back ---------------------------------
//
// Everything else in this file spends out of the ledger. The mine's DEPTH is a function of it, so
// `weightedTotal` is a load-bearing export rather than a convenience, and claim (d) of mine.js is
// about this file: the sequence the drift is dug along has to be monotone, or ground that was paid
// for would come back unpaid.
//
// The record's own rules are mine.js's and are called rather than copied, the same as the market's
// and the shop's above. What is measured here is the three lines of wiring.
const mineMod = require(path.join(ROOT, 'mine.js'));
const mineDay = (i, o, cc, cr) => ({ input: i, output: o, cache_creation: cc, cache_read: cr });
const mineLedger = (led) => credits.normalizeLedger(led);
const mineBalance = (led) => credits.creditSummary(mineLedger(led), 'x', false).balance;
// a mine record with `moves` already on it, which is what makes it the later copy
const mineRec = (by, over) => Object.assign(mineMod.save(mineMod.fresh(by, 0)), { by: by }, over || {});

test('(d) weightedTotal is the weighted sum, and creditSummary reads the very same one', () => {
  const led = mineLedger({ days: { '2026-03-01': mineDay(1000, 200, 300, 40000), '2026-03-02': mineDay(5, 5, 5, 5) } });
  // the weights are credits.js's, and the sum is in WHOLE WEIGHTED TOKENS
  const W = credits.WEIGHT_NUM, D = credits.WEIGHT_DEN;
  let want = 0;
  for (const k in led.days) {
    const d = led.days[k];
    want += (d.input * W.input + d.output * W.output + d.cache_creation * W.cache_creation + d.cache_read * W.cache_read) / D;
  }
  assert.equal(credits.weightedTotal(led), Math.floor(want), 'weightedTotal is not the weighted sum');
  // ...and it is the SAME sum the balance is priced off, which is the whole reason it was lifted out
  // of creditSummary rather than written a second time: a depth and a balance from two different
  // sums would be two answers to one question
  const sum = credits.creditSummary(led, 'x', false);
  assert.equal(Math.floor(credits.weightedTotal(led) / credits.CREDIT_UNIT), sum.balance, 'the depth and the balance read different sums');
  // the shape that goes over the wire is untouched by any of this
  assert.deepEqual(Object.keys(sum).sort(), ['balance', 'counting', 'frac', 'perCredit', 'today']);
  assert.equal(credits.weightedTotal(mineLedger(null)), 0, 'an empty ledger has dug something');
  // RAW IS NOT WEIGHTED, and the difference is the whole reason the mine takes this number. A day
  // that is all cache reads is priced at a tenth, so the two counts are far apart
  const cacheOnly = mineLedger({ days: { '2026-03-01': mineDay(0, 0, 0, 1000000) } });
  assert.equal(credits.weightedTotal(cacheOnly), 100000, 'a cache read was not priced at a tenth');
});

test('(d) the ground is monotone: any order, any number of merges, the sum never falls', () => {
  const DAYS = [
    ['2026-04-01', mineDay(900, 120, 400, 70000)],
    ['2026-04-02', mineDay(50, 900, 0, 120000)],
    ['2026-04-03', mineDay(7, 7, 7, 7)],
    ['2026-04-04', mineDay(0, 0, 90000, 0)]
  ];
  // EVERY ORDER OF ARRIVAL GIVES ONE SUM. The days arrive from several windows and from a catch-up
  // sweep, in whatever order the file system handed the transcripts over
  const sums = new Set();
  const perm = (left, led) => {
    if (!left.length) { sums.add(credits.weightedTotal(led)); return; }
    for (let i = 0; i < left.length; i++) {
      const rest = left.slice(0, i).concat(left.slice(i + 1));
      perm(rest, credits.mergeLedger(led, { days: { [left[i][0]]: left[i][1] } }).ledger);
    }
  };
  perm(DAYS, mineLedger(null));
  assert.equal(sums.size, 1, 'the order the days arrived in changed the depth: ' + [...sums].join(', '));
  const whole = [...sums][0];
  assert.ok(whole > 0);

  // ...AND IT ONLY EVER GROWS. One day at a time, in order, never falling
  let led = mineLedger(null), last = 0;
  for (const [day, t] of DAYS) {
    led = credits.mergeLedger(led, { days: { [day]: t } }).ledger;
    const now = credits.weightedTotal(led);
    assert.ok(now >= last, 'adding ' + day + ' made the mine shallower');
    last = now;
  }
  assert.equal(last, whole);
  // merging the same patch again changes nothing: a day's cell is a max, so this is idempotent and
  // a window that re-reads the same transcripts does not dig the same ground twice
  for (let i = 0; i < 3; i++) {
    const r = credits.mergeLedger(led, { days: Object.fromEntries(DAYS) });
    assert.equal(r.changed, false, 'the same days merged again reported a write to make');
    assert.equal(credits.weightedTotal(r.ledger), whole, 'the same days merged again moved the face');
  }
  // a SMALLER figure for a day it already holds cannot pull the sum back, which is the property the
  // derivation rests on: another window's older copy of a day may not un-dig the drift
  const stale = credits.mergeLedger(led, { days: { '2026-04-02': mineDay(1, 1, 0, 1) } }).ledger;
  assert.equal(credits.weightedTotal(stale), whole, 'a stale day pulled the face back');
  // ...and a bigger one moves it forward
  const busier = credits.mergeLedger(led, { days: { '2026-04-02': mineDay(50, 900, 0, 220000) } }).ledger;
  assert.ok(credits.weightedTotal(busier) > whole, 'a busier day did not deepen the mine');
});

test('the ledger is wired to mine.js\'s own rules, at all three places', () => {
  // 1. normalizeLedger cleans the key at the storage boundary
  assert.equal(mineLedger(null).mine, null, 'a reader who has never dug has a drift');
  const bad = mineLedger({ mine: { by: 'nope', moves: 1e30, earned: -5, step: 1e9, claimedTo: 1.5 } });
  assert.equal(bad.mine.by, '');
  assert.equal(bad.mine.moves, 0, 'a hand-edited moves survived the boundary');
  assert.equal(bad.mine.earned, 0);
  assert.equal(bad.mine.step, 0);
  assert.equal(bad.mine.claimedTo, 0);
  // the bag is rebuilt row by row, so a stored shape that is not one count per row is nothing
  assert.deepEqual(mineLedger({ mine: { by: 'nope', got: 'lots', sold: [9, -1] } }).mine.got,
    new Array(mineMod.ROWS).fill(0), 'a bag that is not a bag crossed the boundary');
  // 2. mergeLedger merges it and asks same() whether there is a write to make
  const A = 'a'.repeat(16), Z = 'f'.repeat(16);
  const one = mineRec(A, { moves: 4, claimedTo: 600, earned: 710, spent: 100, finds: 9, step: 1 });
  const first = credits.mergeLedger(null, { mine: one });
  assert.equal(first.changed, true);
  assert.deepEqual(first.ledger.mine, mineMod.clean(one));
  assert.equal(credits.mergeLedger(first.ledger, { mine: one }).changed, false, 'the same drift again wanted a write');
  // 3. creditSummary adds its netOf, and that is earned MINUS what the picks cost
  assert.equal(mineBalance({ mine: one }), one.earned - one.spent);
  assert.equal(mineBalance({ mine: null }), 0);
  // the four other sources are untouched by it, and the mine is simply one more term
  const together = { mine: one, bank: { [A]: { won: 50, lost: 10, hands: 3 } } };
  assert.equal(mineBalance(together), one.earned - one.spent + 40);
});

test('two windows claiming at once: the loser\'s money and boundary go together', () => {
  // The collision this record's shape exists for. A claim banked per window would pay twice, which
  // is the bug that minted 372,000 credits for one sword; here both halves are in the record, so
  // the dropped claim costs nothing and pays nothing
  const A = '1'.repeat(16), Z = 'e'.repeat(16);
  let store = null;
  // A has claimed to 600 and B, from the same start, has claimed further
  const a = mineRec(A, { moves: 3, claimedTo: 600, earned: 710, finds: 9 });
  const b = mineRec(Z, { moves: 5, claimedTo: 1200, earned: 1480, finds: 17 });
  const landedA = credits.mergeLedger(store, { mine: a }).ledger;
  store = landedA;
  const landedB = credits.mergeLedger(store, { mine: b }).ledger;
  // B wrote later and wins WHOLE: its boundary and its money arrive together, and A's claim is
  // simply not in the record any more
  assert.equal(mineMod.kept(mineMod.clean(b), landedB.mine), true, 'the later claim was dropped');
  assert.equal(mineMod.kept(mineMod.clean(a), landedB.mine), false, 'the earlier claim was reported as kept');
  assert.equal(landedB.mine.earned, b.earned);
  assert.equal(landedB.mine.claimedTo, b.claimedTo);
  assert.equal(mineBalance(landedB), b.earned);
  // ...and A's older copy written back cannot pull either half out of it. This is what MAX_FIELDS
  // being empty buys: nothing is lifted out of the loser, so A's 710 cannot ride in beside B's
  // boundary and be paid for ground B already paid for
  store = landedB;
  const again = credits.mergeLedger(store, { mine: a }).ledger;
  assert.equal(again.mine.earned, b.earned, 'the dropped claim\'s money came back');
  assert.equal(again.mine.claimedTo, b.claimedTo, 'the dropped claim\'s boundary came back');
  assert.deepEqual(mineMod.MAX_FIELDS.slice(), [], 'MAX_FIELDS is not empty: see mine.js');
});

// --- the shop record against a window on another build ---------------------------------------
// Up to 1.48.0 `clean` kept unknown `theme:` keys and dropped every other key it had no row for,
// and a window nobody reloaded runs that `clean` on EVERY token write (createLedgerStore.record
// merges storage through it and writes the result back). So a `npc:` or `mascot:` key bought in a
// newer window vanished while `spent` and `moves` stayed. Reproduced 2026-12-04.
// These keys stand in for what a LATER build sells, which puts this build where 1.48.0 stood
// against 1.49.0's rainbow and cosmic crabs. One per prefix, and one prefix nobody has shipped
const LATER = ['npc:crab_from_a_later_build', 'mascot:from_a_later_build',
  'theme:from-a-later-build', 'seat:from_a_later_build'];
const withLater = (rec) => { for (const k of LATER) rec.owned[k] = 1; return rec; };

test('shop: what a later build sold survives this build\'s token writes, with spent and moves as they were', () => {
  const shared = sharedStorage();
  const vNew = shared.view();   // the later build's window, which made the purchases
  const vOld = shared.view();   // this build, open across the upgrade and never reloaded
  let clock = 0;
  const NEW = credits.createLedgerStore(vNew, { minIntervalMs: 60000, now: () => clock });
  const OLD = credits.createLedgerStore(vOld, { minIntervalMs: 60000, now: () => clock });
  const SPENT = FLOAT + 2000;
  NEW.record({ shop: withLater(SH(RA, 3, SPENT, ['sleep'])) }, true);
  shared.deliver();
  // the older window does nothing but count tokens: one sweep a minute for an hour, each one due
  const before = vOld.updates;
  for (let i = 1; i <= 60; i++) { clock = i * 60000; OLD.record({ days: { '2026-09-21': day(i) } }); }
  shared.deliver();
  assert.equal(vOld.updates - before, 60, 'the older window did not write, so nothing was tested');
  for (const v of [vOld, vNew]) {
    const s = credits.normalizeLedger(v.value).shop;
    for (const k of LATER) assert.equal(s.owned[k], 1, k + ' was dropped by a token write');
    assert.equal(s.owned[shopMod.slotOf('sleep')], 1);
    assert.equal(s.spent, SPENT, 'the money moved');
    assert.equal(s.moves, 3, 'the record\'s clock moved');
    assert.equal(s.by, RA);
  }
  // and nothing was minted: the balance is the tokens minus exactly what was spent
  const noShop = Object.assign({}, vNew.value, { shop: null });
  assert.equal(shopBalance(noShop) - shopBalance(vNew.value), SPENT, 'a receipt changed the balance');
});

test('shop: a receipt with no row is carried under any prefix, honoured under none, and capped across all', () => {
  const c = shopMod.clean(withLater(SH(RA, 4, 9000, ['sleep'])));
  for (const k of LATER) assert.equal(c.owned[k], 1, k + ' did not survive clean');
  // through save and back, the way every write goes
  assert.deepEqual(shopMod.clean(shopMod.save(c)), c);
  // honoured by nothing: no appearance unlocks, no drawing is worn, no theme is put on
  const p = shopMod.push(c, {});
  assert.deepEqual(p.npcLocked, shopMod.CREW.map((x) => x.key), 'a receipt unlocked an appearance');
  assert.equal(p.theme, shopMod.THEME_FREE, 'a receipt was worn as a theme');
  assert.equal(shopMod.owns(c, 'from_a_later_build'), false);
  // a known key is still decided by its row: the free theme is dropped, a sold appearance is kept
  const k = shopMod.clean({ by: RA, moves: 1, spent: 1000,
    owned: { ['theme:' + shopMod.THEME_FREE]: 1, [shopMod.CREW[0].slot]: 1 } });
  assert.deepEqual(Object.keys(k.owned), [shopMod.CREW[0].slot]);
  // the copy that kept them is the later record, and the stripped copy is not the same record
  const stripped = shopMod.clean(SH(RA, 4, 9000, ['sleep']));
  assert.equal(shopMod.newer(c, stripped), true, 'the window holding the receipts cannot win the record back');
  assert.equal(shopMod.same(c, stripped), false, 'a stripped copy reads as nothing to write');
  // one ceiling for every prefix together, so inventing prefixes buys no more room
  const many = { by: RA, moves: 1, spent: 0, owned: {} };
  for (let p2 = 0; p2 < 10; p2++) for (let i = 0; i < 20; i++) many.owned['p' + p2 + ':k' + i] = 1;
  assert.equal(Object.keys(shopMod.clean(many).owned).length, 64);
});

test('shop: a stored copy of the same record that lost keys is logged once, with the keys and nothing else', () => {
  const lines = [];
  let stored = shopMod.clean(withLater(SH(RA, 2, FLOAT, ['sleep'])));
  const h = shopMod.createHandler({
    reply() {}, budget: () => 1e9, replica: () => RA, ensureReplica() {},
    record: () => ({ shop: stored }), storedShop: () => stored, push() {},
    log: (l) => lines.push(l)
  });
  h.pushed();
  assert.deepEqual(lines, [], 'a record that lost nothing was logged');
  // an older window writes the same record back without the keys it cannot name
  stored = shopMod.clean(SH(RA, 2, FLOAT, ['sleep']));
  h.pushed(); h.pushed(); h.pushed();
  assert.equal(lines.length, 1, 'the same loss was logged on every push');
  for (const k of LATER) assert.ok(lines[0].indexOf(k) >= 0, k + ' is not named: ' + lines[0]);
  assert.ok(lines[0].indexOf(RA) < 0, 'the writer id went into the line');
  // the window still holds them, which is what puts them back on its next write
  assert.equal(LATER.every((k) => h.owned().indexOf(k) >= 0), true);
  // a later record (a move made elsewhere) is not a loss, and is adopted rather than logged
  stored = shopMod.clean(SH(RB, 3, FLOAT * 2, ['sleep']));
  h.pushed();
  assert.equal(lines.length, 1);
});

// --- run --------------------------------------------------------------------------------
let failed = 0;
for (const t of tests) {
  // A sync runner drops a promise on the floor: an async test would stop at its first await
  // and still be counted as a pass. Refuse one instead of reporting a result nobody produced.
  try {
    const r = t.fn();
    if (r && typeof r.then === 'function') throw new Error('async test in a sync runner: use await t.fn()');
    console.log('PASS ' + t.name);
  }
  catch (e) { failed++; console.log('FAIL ' + t.name + '\n  ' + (e && e.stack || e)); }
}
fs.rmSync(TMP, { recursive: true, force: true });
console.log(failed ? failed + ' of ' + tests.length + ' FAILED' : 'ALL ' + tests.length + ' PASSED');
process.exit(failed ? 1 : 0);
