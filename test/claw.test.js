// The claw machine: the twelve dolls, the return of a press, the sampler, the week, the empty places,
// the bag, the merge, the ledger wiring and the host's handler.
// No dependencies: node's assert only. Run: node test/claw.test.js
//
// THE RETURN IS AN ENUMERATION (games/README.md section 7). Every draw in [0, price) for every kind,
// in integers, and then every one of the 4,096 piles a week can be in with every place still
// standing in it. That proves the rule. The Monte Carlo after them checks only that the seeded
// sampler is near the uniform draw the rule is proved over; how near is counted in claw.js's header,
// and it is nearer than this Monte Carlo can resolve.
'use strict';
const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const cl = require(path.join(ROOT, 'claw.js'));
const credits = require(path.join(ROOT, 'credits.js'));
const host = require(path.join(ROOT, 'games', 'claw', 'host.js'));
const registry = require(path.join(ROOT, 'games', 'registry.js'));

const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

// A fixed Wednesday to play in, so a run across Monday midnight cannot move the pile under a test
const WED = new Date(2026, 11, 23, 12, 0).getTime();
const W = cl.weekOf(WED);
const A = 'aaaaaaaaaaaaaaaa';
const B = 'bbbbbbbbbbbbbbbb';
const row = (kind) => cl.kindRow(kind);
const rowAt = (week, slot) => cl.layoutOf(week)[slot];
const slotOf = (week, kind) => cl.layoutOf(week).indexOf(row(kind));
const bit = (slot) => 1 << slot;
const rec = (over) => Object.assign(cl.fresh(''), { week: W }, over || {});
// A press aimed the way the screen aims one: at a place, in the week the machine is showing
const play = (r, slot, seed, week) => {
  const clock = week == null ? W : week;
  return cl.act(r, { op: 'play', slot, week: cl.weekIn(r, clock), seed }, clock);
};

// The first seed (from a fixed list) that does `want` to a press at `r`. The host makes a fresh seed
// per press and keeps it, so this is how a test picks an outcome
function seedFor(r, want, tag) {
  for (let i = 0; i < 100000; i++) {
    const seed = (tag || 'pin') + '-' + r + '-' + want + '-' + i;
    if (cl.resultOf(seed, r) === want) return seed;
  }
  throw new Error('no seed does ' + want + ' at row ' + r);
}

// Every draw a kind can take, walked through the engine's own rule. The count of wins over them
function winsOver(r) {
  let n = 0;
  for (let d = 0; d < cl.KINDS[r].price; d++) if (cl.judge(d)) n += 1;
  return n;
}

// --- the machine ----------------------------------------------------------------------------------

test('the machine holds the twelve dolls agreed, at the prices agreed', () => {
  const want = { red: [2000, 2], yellow: [2000, 2], green: [2000, 2], blue: [2000, 2],
    navy: [5000, 1], purple: [5000, 1], cosmic: [20000, 1], rainbow: [50000, 1] };
  assert.deepEqual(cl.KINDS.map((k) => k.kind), Object.keys(want));
  for (const k of cl.KINDS) assert.deepEqual([k.price, k.stock], want[k.kind], k.kind);
  assert.equal(cl.SLOTS, 12);
  assert.equal(cl.FULL, 4095);
  assert.equal(cl.PLAY, 1000);
  assert.equal(cl.WIN_NUM, 965);
  // every kind is a drawing the extension ships, under the key the panel will hand CUC.npc.
  // ASKED OF sprite-data.js AND NOT OF THE PNG: the raw npc-*.png files are gitignored and kept
  // local only (.gitignore), so a disk check passes here and fails on the mirror's CI, which is
  // what stopped the first 1.58.0 publish. sprite-data.js is what the extension actually ships
  const shipped = require(path.join(ROOT, 'sprite-data.js'));
  for (const k of cl.KIND_VIEWS) {
    assert.equal(k.sprite, 'crab_astro_' + k.kind);
    assert.ok(shipped['npc-crab-astro-' + k.kind + '.png'], k.kind + ' has no drawing');
    assert.equal(k.name, k.kind.charAt(0).toUpperCase() + k.kind.slice(1) + ' Claude', k.kind + ' is not named the shop\'s way');
  }
  // ...and the two the shop sells as appearances carry the shop's own spelling, so one picture
  // has one name wherever it is drawn
  const shop = require(path.join(ROOT, 'shop.js'));
  for (const c of shop.CREW.filter((x) => /^crab_astro_/.test(x.key))) {
    const k = cl.KIND_VIEWS.find((v) => v.sprite === c.key);
    assert.ok(k, c.key + ' is sold by the shop and is not in the machine');
    assert.equal(k.name, c.name);
  }
  // the screen reads the rows backwards to put the dearest pile first, so they may never go down
  for (let i = 1; i < cl.ROWS; i++) assert.ok(cl.KINDS[i].price >= cl.KINDS[i - 1].price, cl.KINDS[i].kind + ' is cheaper than the row before it');
});

// --- the return -------------------------------------------------------------------------------------

test('every draw of every kind, enumerated: the rule wins exactly 965 of price, and returns 96.5%', () => {
  // the figure the band below is checked on IS the enumeration's: WIN_NUM won of every price draws,
  // each paying price, over price presses at PLAY, is WIN_NUM / PLAY whatever the price
  assert.equal(cl.RTP.num * cl.PLAY, cl.WIN_NUM * cl.RTP.den, 'RTP is not WIN_NUM / PLAY');
  console.log('  kind      price  stock   chance        wins/draws        return');
  for (let r = 0; r < cl.ROWS; r++) {
    const k = cl.KINDS[r];
    const wins = winsOver(r);
    assert.equal(wins, cl.WIN_NUM, k.kind + ' wins ' + wins + ' of ' + k.price);
    // what the draws pay back over what they cost, printed as integers: wins x price over price x PLAY
    const paid = wins * k.price, staked = k.price * cl.PLAY;
    const v = cl.KIND_VIEWS[r];
    assert.equal(v.chance.num * k.price, v.chance.den * cl.WIN_NUM, k.kind + ' sends a chance that is not 965/price');
    console.log('  ' + k.kind.padEnd(8) + String(k.price).padStart(7) + String(k.stock).padStart(6)
      + ('   ' + v.chance.num + '/' + v.chance.den).padEnd(14) + v.pct.padStart(7)
      + String(wins + '/' + k.price).padStart(14) + ('  ' + paid + '/' + staked).padStart(18));
  }
  // the band, in whole numbers, with room on both sides
  assert.ok(100 * cl.RTP.num > 96 * cl.RTP.den, 'at or under 96%');
  assert.ok(100 * cl.RTP.num < 97 * cl.RTP.den, 'at or over 97%');
  console.log('  ' + cl.RTP.num + '/' + cl.RTP.den + ' at every doll, so the house keeps ' + (cl.PLAY - cl.WIN_NUM) + ' credits a press');
});

test('whatever is left in the machine, the rule returns the same at every press it allows, exactly', () => {
  const wins = cl.KINDS.map((k, r) => winsOver(r));
  const seeds = ['pile-1', 'pile-2'];
  let piles = 0, presses = 0;
  for (const week of [W, W + 1, W + 9]) {
    for (let mask = 0; mask <= cl.FULL; mask++) {
      piles += 1;
      const r = rec({ week, pulled: mask });
      for (let slot = 0; slot < cl.SLOTS; slot++) {
        const why = cl.whyNot(r, { op: 'play', slot, week }, Infinity, week);
        if (mask & bit(slot)) { assert.ok(why, 'an empty place was allowed'); continue; }
        assert.equal(why, null, 'a doll still in the machine was refused: ' + why);
        presses += 1;
        const k = cl.KINDS[rowAt(week, slot)];
        // the return of this press, exact: the same fraction wherever it is and whatever is left
        assert.equal(wins[rowAt(week, slot)] * k.price * cl.RTP.den, cl.RTP.num * k.price * cl.PLAY);
        // and the pile is not an input to the draw: the same seed at the same doll does the same thing
        for (const s of seeds) {
          assert.equal(cl.playOf(r, { op: 'play', slot, seed: s }, week).result, cl.resultOf(s, rowAt(week, slot)));
        }
      }
    }
  }
  console.log('  ' + piles + ' piles, ' + presses + ' presses allowed: ' + cl.RTP.num + '/' + cl.RTP.den + ' at every one');
});

// --- the sampler ------------------------------------------------------------------------------------

test('the rejection step is exact: the top 2^32 mod n words are thrown away, not folded in', () => {
  const TWO32 = 4294967296;
  for (const k of cl.KINDS) {
    const limit = TWO32 - (TWO32 % k.price);
    assert.equal(limit % k.price, 0, 'what is kept is a whole number of copies of [0, price)');
    const words = [TWO32 - 1, limit, limit - 1];
    assert.equal(cl.uniformInt(() => words.shift(), k.price), (limit - 1) % k.price, k.kind);
    assert.equal(words.length, 0, 'it took the first word it could keep and no other');
  }
  // two divides 2^32, so the split of a miss rejects nothing
  assert.equal(cl.uniformInt(() => TWO32 - 1, 2), 1);
  const next = cl.wordsOf('words');
  for (let i = 0; i < 2000; i++) {
    const k = next();
    assert.ok(Number.isSafeInteger(k) && k >= 0 && k < TWO32, 'a word that is not a uint32: ' + k);
  }
});

test('measured over seeds, the sampler is as near the uniform draw as presses can tell', () => {
  // NOT A PROOF OF UNIFORMITY. The words' own bias, counted over every state (claw.js's header), is
  // 3.8e-6 in the chance of a win at the rainbow, against a tolerance here of four standard errors,
  // 1.0e-3 at that kind. This catches a sampler that is wrong, and it cannot see one this close
  const N = Math.round(300000 * (Number(process.env.CLAW_MC) || 1));
  console.log('  kind      p(win)    measured   se         misses: slip share');
  for (let r = 0; r < cl.ROWS; r++) {
    const k = cl.KINDS[r];
    let win = 0, slip = 0;
    for (let i = 0; i < N; i++) {
      const out = cl.resultOf('mc-' + k.kind + '-' + i, r);
      if (out === 'win') win += 1; else if (out === 'slip') slip += 1;
      else assert.equal(out, 'drop');
    }
    const p = cl.WIN_NUM / k.price, got = win / N, se = Math.sqrt(p * (1 - p) / N);
    const miss = N - win, half = slip / miss, seh = Math.sqrt(0.25 / miss);
    assert.ok(Math.abs(got - p) <= 4 * se, k.kind + ': ' + got + ' against ' + p + ' (se ' + se + ')');
    assert.ok(Math.abs(half - 0.5) <= 4 * seh, k.kind + ': slips are ' + half + ' of the misses');
    console.log('  ' + k.kind.padEnd(8) + p.toFixed(5).padStart(9) + got.toFixed(5).padStart(11)
      + se.toFixed(5).padStart(10) + half.toFixed(4).padStart(13));
  }
  console.log('  ' + N + ' presses a kind (CLAW_MC multiplies it)');
});

test('the same seed always presses the same way', () => {
  for (let r = 0; r < cl.ROWS; r++) {
    for (let i = 0; i < 50; i++) assert.equal(cl.resultOf('same-' + i, r), cl.resultOf('same-' + i, r));
  }
  const s = seedFor(row('cosmic'), 'win');
  const slot = slotOf(W, 'cosmic');
  assert.deepEqual(play(rec(), slot, s), play(rec(), slot, s));
});

// --- the week ----------------------------------------------------------------------------------------

test('the week turns at local Monday 00:00, and restockAt is that moment', () => {
  // local constructors, so this holds in whatever zone the suite runs in
  const sun = new Date(2026, 11, 27, 23, 59, 59, 999).getTime();
  const mon = new Date(2026, 11, 28, 0, 0, 0, 0).getTime();
  assert.equal(cl.weekOf(sun), W, 'Sunday night is still the week of the Wednesday before it');
  assert.equal(cl.weekOf(mon), W + 1, 'Monday 00:00 is the next week');
  assert.equal(cl.weekOf(new Date(2026, 11, 21, 0, 0).getTime()), W, 'and the Monday before opened this one');
  assert.equal(cl.restockAt(W), mon);
  // a year of weeks, which crosses both DST changes in every zone that has them
  for (let w = W - 26; w < W + 26; w++) {
    const at = cl.restockAt(w);
    assert.equal(cl.weekOf(at), w + 1, 'week ' + w + ' restocks into the wrong week');
    assert.equal(cl.weekOf(at - 1), w, 'the millisecond before the restock is not week ' + w);
    assert.equal(new Date(at).getDay(), 1, 'a restock that is not on a Monday');
  }
});

test('the week never goes backwards: a clock behind the record cannot refill the machine', () => {
  const r = rec({ week: W, pulled: bit(3) });
  assert.equal(cl.weekIn(r, W - 1), W);
  assert.equal(cl.view(r, W - 1).slots[3].pulled, true);
  assert.equal(cl.whyNot(r, { op: 'play', slot: 3, week: W }, Infinity, W - 1), 'that one has already been won this week');
  // and a clock that is not a clock is week 0, which the record outranks
  for (const bad of [NaN, -5, 1.5, undefined, '2999']) assert.equal(cl.weekIn(r, bad), W, String(bad));
});

test('every week deals the twelve dolls, in an order of its own', () => {
  const seen = new Set();
  const sorted = cl.STOCK.slice().sort().join(',');
  for (let w = W; w < W + 52; w++) {
    const lay = cl.layoutOf(w);
    assert.equal(lay.slice().sort().join(','), sorted, 'week ' + w + ' is not the twelve dolls');
    assert.deepEqual(cl.layoutOf(w), lay, 'week ' + w + ' dealt two piles');
    seen.add(lay.join(','));
  }
  // measured: 52 distinct piles in the 52 weeks from 2026-12-21
  assert.equal(seen.size, 52);
});

// --- presses and the empty places -------------------------------------------------------------------

test('a won doll leaves an empty place until the restock, and only until then', () => {
  const slot = slotOf(W, 'navy');
  const won = play(rec(), slot, seedFor(row('navy'), 'win'));
  assert.equal(won.pulled, bit(slot));
  assert.equal(cl.heldOf(won, row('navy')), 1);
  const v = cl.view(won, W);
  assert.equal(v.left, 11);
  assert.equal(v.slots[slot].pulled, true);
  assert.equal(cl.whyNot(won, { op: 'play', slot, week: W }, Infinity, W), 'that one has already been won this week');
  // the next Monday: every place is full again, and it is the new week's pile
  const next = cl.view(won, W + 1);
  assert.equal(next.left, 12);
  assert.equal(next.week, W + 1);
  assert.deepEqual(next.slots.map((s) => s.kind), cl.layoutOf(W + 1).map((r) => cl.KINDS[r].kind));
  const again = play(won, 0, seedFor(rowAt(W + 1, 0), 'win'), W + 1);
  assert.equal(again.week, W + 1);
  assert.equal(again.pulled, bit(0), 'the old week\'s empty place came along into the new week');
  assert.equal(cl.heldOf(again, row('navy')), 1, 'and the bag is not the week\'s: it keeps what was won');
});

test('a miss moves nothing but the record\'s clock, and the record holds no fee', () => {
  const slot = slotOf(W, 'rainbow');
  for (const want of ['slip', 'drop']) {
    const r = rec({ pulled: bit(0) });
    const after = play(r, slot, seedFor(row('rainbow'), want));
    assert.equal(after.pulled, r.pulled, want + ' emptied a place');
    assert.deepEqual(after.got, r.got, want + ' put something in the bag');
    assert.equal(after.moves, r.moves + 1);
    assert.equal(cl.netOf(after), 0, 'a press is the bank\'s to charge, not the record\'s');
    assert.equal(cl.playOf(r, { op: 'play', slot, seed: seedFor(row('rainbow'), want) }, W).result, want);
  }
  assert.equal(cl.netOf(play(rec(), slot, seedFor(row('rainbow'), 'win'))), 0, 'nor is a win: it is a doll until it is sold');
});

test('every refusal has its sentence, and act hands back the very same object', () => {
  const r = rec({ pulled: bit(4) });
  const refused = [
    [{ op: 'teleport' }, Infinity, 'unknown action'],
    [{ op: 'play', slot: 4, week: W }, Infinity, 'that one has already been won this week'],
    [{ op: 'play', slot: 0, week: W }, 999, 'not enough credits'],
    [{ op: 'play', slot: 0, week: W }, NaN, 'not enough credits'],
    [{ op: 'sell', kind: 'red' }, Infinity, 'nothing to sell'],
    [{ op: 'sell' }, Infinity, 'nothing to sell']
  ];
  for (const bad of [-1, 12, 1.5, '3', null, undefined, NaN]) {
    refused.push([{ op: 'play', slot: bad, week: W }, Infinity, 'there is no such place in the machine']);
  }
  for (const bad of ['gold', 3, null, '__proto__', 'constructor']) {
    refused.push([{ op: 'sell', kind: bad }, Infinity, 'there is nothing of that kind']);
  }
  for (const [op, budget, want] of refused) {
    assert.equal(cl.whyNot(r, op, budget, W), want, JSON.stringify(op));
    // act reads no budget (the money rule is the host's, as in the mine), so only the refusals that
    // stand without one are act's to make
    if (cl.whyNot(r, op, null, W)) assert.equal(cl.act(r, Object.assign({ seed: 's' }, op), W), r, 'act moved on ' + JSON.stringify(op));
  }
  assert.equal(cl.whyNot(rec({ pulled: cl.FULL }), { op: 'play', slot: 0, week: W }, Infinity, W), 'the machine is empty until it is restocked');
  assert.equal(cl.whyNot(r, { op: 'play', slot: 0, week: W }, 1000, W), null, 'exactly the price is enough');
  assert.equal(cl.whyNot(r, { op: 'play', slot: 0, week: W }, undefined, W), null, 'no budget is no limit');
  assert.equal(cl.whyNot(null, { op: 'play', slot: 0, week: W }, 1000, W), 'the machine is not ready');
  assert.throws(() => cl.act(r, { op: 'play', slot: 0, week: W }, W), TypeError, 'a press with no seed was rolled anyway');
});

test('a press names the week it was aimed in, and one aimed at a machine since restocked is refused first', () => {
  // last week's machine on the screen, this week's on the host's clock. A place is an index, and the
  // restock dealt a new pile, so these are different dolls under the same number
  const slot = slotOf(W, 'rainbow');
  assert.notEqual(rowAt(W + 1, slot), rowAt(W, slot), 'guard: the restock moved nothing under this place');
  const crossed = [
    [rec({ pulled: bit(4) }), 4, 'last week\'s empty place'],
    [rec({ pulled: bit(4) }), slot, 'a place full in both weeks'],
    [rec({ pulled: cl.FULL }), slot, 'last week\'s empty machine']
  ];
  for (const [r, at, what] of crossed) {
    // read before the places and before the purse: it is a different machine, so nothing else about
    // this one is the screen's to be told
    assert.equal(cl.whyNot(r, { op: 'play', slot: at, week: W }, 0, W + 1), 'the machine was restocked', what);
    assert.equal(cl.act(r, { op: 'play', slot: at, week: W, seed: 's' }, W + 1), r, 'act moved on ' + what);
  }
  // aimed in the week the machine is in, the same press is judged against that week's doll
  const r = rec({ pulled: bit(4) });
  assert.equal(cl.whyNot(r, { op: 'play', slot, week: W + 1 }, Infinity, W + 1), null);
  assert.equal(cl.playOf(r, { op: 'play', slot, week: W + 1, seed: 's' }, W + 1).row, rowAt(W + 1, slot));
  // a week ahead of the host's, which a clock set back after the screen was drawn makes
  assert.equal(cl.whyNot(r, { op: 'play', slot, week: W + 1 }, Infinity, W), 'the machine was restocked');
  // and a press that names no week at all is a broken message, not a guess at this one
  for (const bad of [undefined, null, NaN, 1.5, String(W), -Infinity]) {
    assert.equal(cl.whyNot(r, { op: 'play', slot, week: bad }, Infinity, W), 'the press does not say which machine it was aimed at', String(bad));
    assert.equal(cl.act(r, { op: 'play', slot, week: bad, seed: 's' }, W), r, String(bad));
  }
  // the place is read first: a press at no place is that, whatever week it names
  assert.equal(cl.whyNot(r, { op: 'play', slot: 12, week: W - 3 }, Infinity, W), 'there is no such place in the machine');
});

// --- the bag -------------------------------------------------------------------------------------------

test('Sell takes every doll of one kind at its fixed price, once', () => {
  const got = cl.fresh('').got; got[row('red')] = 3; got[row('rainbow')] = 1;
  const r = rec({ got });
  assert.equal(cl.bagValue(r), 3 * 2000 + 50000);
  assert.deepEqual(cl.saleOf(r, 'red'), { kind: 'red', count: 3, pay: 6000 });
  const one = cl.act(r, { op: 'sell', kind: 'red' }, W);
  assert.equal(one.earned, 6000);
  assert.equal(one.sold[row('red')], 3);
  assert.equal(cl.heldOf(one, row('red')), 0);
  assert.equal(cl.heldOf(one, row('rainbow')), 1, 'a sale of one kind touches no other');
  assert.equal(cl.netOf(one), 6000);
  assert.equal(cl.whyNot(one, { op: 'sell', kind: 'red' }, Infinity, W), 'nothing to sell');
  assert.equal(cl.act(one, { op: 'sell', kind: 'red' }, W), one, 'a second sale moved the record');
  assert.equal(cl.act(one, { op: 'sell', kind: 'rainbow' }, W).earned, 56000);
  assert.deepEqual(r.got, got, 'the record the sale was made from was mutated');
});

// A bag of three kinds, which is what the whole-bag tests sell
function fullBag(over) {
  const got = cl.fresh('').got;
  got[row('red')] = 3; got[row('navy')] = 2; got[row('rainbow')] = 1;
  return rec(Object.assign({ got }, over || {}));
}

test('Sell with no kind takes the whole bag at its fixed prices, in ONE move, once', () => {
  const r = fullBag({ moves: 4 });
  const before = JSON.stringify(r);
  const pay = 3 * 2000 + 2 * 5000 + 50000;
  assert.equal(cl.bagValue(r), pay);
  assert.deepEqual(cl.saleOf(r), { kind: null, count: 6, pay }, 'the event of a whole-bag sale');
  const all = cl.act(r, { op: 'sell' }, W);
  assert.equal(all.moves, r.moves + 1, 'a whole-bag sale is one move, so it is one record and one write');
  assert.equal(all.earned, pay);
  assert.equal(cl.netOf(all), pay);
  assert.deepEqual(all.sold, r.got, 'every doll won is now sold');
  for (let i = 0; i < cl.ROWS; i++) assert.equal(cl.heldOf(all, i), 0, cl.KINDS[i].kind + ' is still in the bag');
  assert.equal(cl.bagValue(all), 0);
  // once: the second press finds nothing, and act hands the very same record back
  assert.equal(cl.whyNot(all, { op: 'sell' }, Infinity, W), 'nothing to sell');
  assert.equal(cl.act(all, { op: 'sell' }, W), all, 'a second whole-bag sale moved the record');
  assert.equal(JSON.stringify(r), before, 'the record the sale was made from was mutated');
  // it is the per-kind sales added up and nothing else: the same money and the same counts
  let walked = r;
  for (const k of ['red', 'navy', 'rainbow']) walked = cl.act(walked, { op: 'sell', kind: k }, W);
  assert.equal(walked.earned, all.earned);
  assert.deepEqual(walked.sold, all.sold);
  // a bag with only some kinds in it sells only those, and a kind sold earlier is not sold again
  const part = cl.act(cl.act(r, { op: 'sell', kind: 'navy' }, W), { op: 'sell' }, W);
  assert.equal(part.earned, pay, 'the bag was paid for twice, or a kind was skipped');
  assert.equal(cl.whyNot(cl.fresh(''), { op: 'sell' }, Infinity, W), 'nothing to sell');
});

// --- the merge -----------------------------------------------------------------------------------------

// Two windows that pressed from one copy: A won at one place and B at another
function collision(aResult, bResult) {
  const base = rec({ moves: 10, by: A, pulled: bit(0) });
  const sa = slotOf(W, 'navy'), sb = slotOf(W, 'purple');
  const a = Object.assign(play(base, sa, seedFor(row('navy'), aResult)), { by: A });
  const b = Object.assign(play(base, sb, seedFor(row('purple'), bResult)), { by: B });
  return { base, a, b, sa, sb };
}

test('the merge: the week\'s empty places are a union, the bag is the winner\'s whole', () => {
  const { a, b, sa, sb } = collision('win', 'win');
  const m = cl.merge(a, b);
  assert.ok(cl.same(m, cl.merge(b, a)), 'the order of the two copies decided the merge');
  assert.equal(m.by, B, 'the larger writer id wins a tie on moves');
  assert.equal(m.pulled, bit(0) | bit(sa) | bit(sb), 'an empty place seen in either window is empty');
  assert.equal(cl.heldOf(m, row('purple')), 1);
  assert.equal(cl.heldOf(m, row('navy')), 0, 'the loser\'s doll was added to the winner\'s bag');
  assert.ok(cl.kept(b, m) && !cl.kept(a, m));
});

test('the case a union of the bag would pass: an EMPTY winner against a loser that found something', () => {
  const { a, b, sa } = collision('win', 'slip');
  const m = cl.merge(a, b);
  assert.equal(m.by, B);
  assert.deepEqual(m.got, cl.fresh('').got, 'the winner missed, so the bag is empty');
  // and this is what the union costs: the loser's place stays empty with its doll in nobody's bag
  assert.ok(m.pulled & bit(sa), 'the owner\'s rule: a doll seen won in any window stays gone for the week');
});

test('a dropped sale takes its credits and its dolls back together', () => {
  const got = cl.fresh('').got; got[row('red')] = 2;
  const base = rec({ moves: 10, by: A, got });
  const sold = Object.assign(cl.act(base, { op: 'sell', kind: 'red' }, W), { by: A });
  const missed = Object.assign(play(base, slotOf(W, 'rainbow'), seedFor(row('rainbow'), 'drop')), { by: B });
  const m = cl.merge(sold, missed);
  assert.equal(m.earned, 0);
  assert.equal(cl.heldOf(m, row('red')), 2, 'the dolls of the dropped sale are not back');
  assert.equal(cl.netOf(m), 0);
});

test('a dropped WHOLE-BAG sale takes its credits and its dolls back together, every kind of them', () => {
  const base = fullBag({ moves: 10, by: A });
  const sold = Object.assign(cl.act(base, { op: 'sell' }, W), { by: A });
  const missed = Object.assign(play(base, slotOf(W, 'cosmic'), seedFor(row('cosmic'), 'slip')), { by: B });
  const m = cl.merge(sold, missed);
  assert.equal(m.by, B, 'the press with the larger id won the tie');
  assert.equal(m.earned, 0, 'the dropped sale still paid');
  assert.equal(cl.netOf(m), 0);
  assert.deepEqual(m.got, base.got);
  assert.equal(cl.bagValue(m), cl.bagValue(base), 'the dolls of the dropped sale are not all back');
  // ...and the other way round the sale stands whole: nothing of it is half kept
  const won = cl.merge(missed, Object.assign({}, sold, { by: 'ffffffffffffffff' }));
  assert.equal(won.earned, cl.bagValue(base));
  assert.equal(cl.bagValue(won), 0);
});

test('a later week outranks: its empty places replace the old week\'s, they are not added', () => {
  const old = rec({ moves: 9, by: B, week: W, pulled: bit(1) | bit(2) });
  const nu = rec({ moves: 8, by: A, week: W + 1, pulled: bit(5) });
  const m = cl.merge(old, nu);
  assert.equal(m.by, B, 'more moves still wins the record');
  assert.equal(m.week, W + 1, 'and the latest week either copy knows is the week');
  assert.equal(m.pulled, bit(5), 'last week\'s empty places came into this week');
});

test('the merge is commutative, idempotent and associative over every record here', () => {
  const { base, a, b } = collision('win', 'win');
  const c = collision('drop', 'win');
  // A window writes one record per move count, so every (moves, by) in the pool names ONE record:
  // two different records under one name is a store this code cannot produce, and newer() is right
  // not to order them. The bag and its two sales are therefore written by windows of their own
  const C = 'cccccccccccccccc', D = 'dddddddddddddddd';
  const bag = fullBag({ moves: 10, by: C });
  const pool = [null, cl.fresh(''), base, a, b, c.a, c.b, rec({ moves: 11, by: B, week: W + 1, pulled: bit(7) }),
    Object.assign(cl.merge(a, b)), bag, Object.assign(cl.act(bag, { op: 'sell' }, W), { by: C }),
    Object.assign(cl.act(bag, { op: 'sell', kind: 'navy' }, W), { by: D })];
  const eq = (x, y) => (x === null || y === null ? x === y : cl.same(x, y));
  for (const x of pool) for (const y of pool) {
    if (!x || !y) continue;
    assert.ok(eq(cl.merge(x, y), cl.merge(y, x)), 'not commutative');
    assert.ok(eq(cl.merge(cl.merge(x, y), y), cl.merge(x, y)), 'not idempotent');
    for (const z of pool) {
      if (!z) continue;
      assert.ok(eq(cl.merge(cl.merge(x, y), z), cl.merge(x, cl.merge(y, z))), 'not associative');
    }
  }
  assert.equal(cl.merge(null, null), null);
  assert.ok(cl.same(cl.merge(null, a), a));
  assert.ok(cl.same(cl.merge(a, null), a));
});

test('nothing about how a press came out is asked before the writer id', () => {
  const { a, b } = collision('win', 'drop');
  // A won and B missed, and B still wins the tie because its id is larger
  assert.equal(cl.newer(b, a), true);
  assert.equal(cl.newer(a, b), false);
  // the tie-breaks after `by` only separate copies of ONE record: more of the week's places wins
  const fuller = Object.assign({}, b, { pulled: b.pulled | bit(11) });
  assert.equal(cl.newer(fuller, b), true);
  assert.equal(cl.newer(b, fuller), false);
});

test('a stored record is cleaned field by field', () => {
  const c = cl.clean({ by: 'not an id', moves: -1, week: 1e7, pulled: 4096, earned: 'x',
    got: [3, -1, 1e13, '2', 1.5, 2, 9, 9, 9], sold: [5, 0, 0, 0, 0, 3], junk: 1 });
  assert.equal(c.by, '');
  assert.equal(c.moves, 0);
  assert.equal(c.week, 0);
  assert.equal(c.pulled, 0);
  assert.equal(c.earned, 0);
  assert.deepEqual(c.got, [3, 0, 0, 0, 0, 2, 9, 9], 'the bag is this build\'s eight rows, believed row by row');
  assert.deepEqual(c.sold, [3, 0, 0, 0, 0, 2, 0, 0], 'nothing is sold that was never won');
  assert.equal('junk' in c, false);
  assert.equal(cl.clean({ pulled: 5, week: W, by: A }).pulled, 5);
  assert.equal(cl.clean(null), null);
  assert.equal(cl.clean('nope'), null);
  const poisoned = cl.clean(JSON.parse('{"__proto__":{"earned":5},"moves":2}'));
  assert.equal(poisoned.earned, 0);
  assert.equal(Object.getPrototypeOf(poisoned), Object.prototype);
  const full = rec({ by: A, moves: 4, pulled: 9, earned: 2000 });
  assert.ok(cl.same(cl.load(cl.save(full)), full), 'a record does not survive its own round trip');
  assert.ok(cl.same(cl.load(null), cl.fresh('')));
});

// --- credits.js --------------------------------------------------------------------------------------

test('credits.js cleans, merges and counts the record, and a press is the bank\'s', () => {
  assert.equal(credits.normalizeLedger({}).claw, null, 'a reader who never pressed has no record');
  assert.equal(credits.normalizeLedger({ claw: { by: 'x', moves: 3 } }).claw.moves, 3);
  const got = cl.fresh('').got; got[row('red')] = 1;
  const mine = rec({ by: A, moves: 1, earned: 2000, got, sold: got.slice() });
  const first = credits.mergeLedger({}, { claw: mine, bank: { [A]: { won: 0, lost: 1000, hands: 1 } } });
  assert.equal(first.changed, true);
  assert.ok(cl.same(first.ledger.claw, mine));
  assert.equal(credits.mergeLedger(first.ledger, { claw: mine }).changed, false, 'the same record wrote again');
  // the balance: one press paid in the bank, one doll sold in the record
  assert.equal(credits.creditSummary(first.ledger, 'x', false).balance, -1000 + 2000);
  // and the union is a change worth writing
  const other = Object.assign({}, mine, { pulled: mine.pulled | bit(9) });
  assert.equal(credits.mergeLedger(first.ledger, { claw: other }).changed, true);
});

// --- the handler ---------------------------------------------------------------------------------------

// The shared store and the windows that read it. `record` is the real merge (credits.mergeLedger),
// and a window can be made to read a STALE copy, which is the collision a real store allows
// between one window's write and another window seeing it
function world(balance) {
  return { ledger: credits.normalizeLedger({ days: { '2026-12-01': { input: balance * credits.CREDIT_UNIT, output: 0, cache_creation: 0, cache_read: 0 } } }) };
}
const balanceOf = (wd) => credits.creditSummary(wd.ledger, 'x', false).balance;

function windowOf(wd, by) {
  const w = { replies: [], log: [], writes: [], seeds: [], lag: false, snapshot: null };
  const bank = { won: 0, lost: 0, hands: 0 };
  w.deps = {
    reply: (type, viewer, r, n, error) => {
      w.log.push('reply');
      const free = balanceOf(wd);
      w.replies.push({ type, n, error, free, state: viewer.view(r, free) });
    },
    budget: () => balanceOf(wd),
    random: () => { w.log.push('random'); if (!w.seeds.length) throw new Error('no seed queued'); return w.seeds.shift(); },
    ensureReplica: () => {},
    replica: () => by,
    record: (net, extra) => {
      if (net > 0) bank.won += net; else if (net < 0) bank.lost -= net;
      bank.hands += 1;
      w.writes.push({ net, claw: extra.claw });
      wd.ledger = credits.mergeLedger(wd.ledger, Object.assign({ bank: { [by]: Object.assign({}, bank) } }, extra)).ledger;
      return wd.ledger;
    },
    storedClaw: () => (w.lag ? w.snapshot : wd.ledger.claw),
    push: () => w.log.push('push'),
    log: () => {},
    live: () => true
  };
  w.h = host.createHandler(w.deps);
  w.send = (m) => { w.h.handle(m); return w.replies[w.replies.length - 1]; };
  w.stale = () => { w.lag = true; w.snapshot = wd.ledger.claw; };
  return w;
}

// The host reads Date.now() for the week, so the handler tests hold the clock still
function at(ms, fn) {
  const real = Date.now;
  Date.now = () => ms;
  try { return fn(); } finally { Date.now = real; }
}

test('handler: an open draws the machine, writes nothing and mints no seed', () => at(WED, () => {
  const wd = world(5000), w = windowOf(wd, A);
  const r = w.send({ op: 'open', n: 7 });
  assert.equal(r.type, 'claw');
  assert.equal(r.n, 7);
  assert.equal(r.error, null);
  assert.equal(r.state.left, 12);
  assert.equal(r.state.week, W);
  assert.equal(r.state.last, null);
  assert.equal(JSON.stringify(r.state).indexOf('seed'), -1, 'a seed reached a screen nobody pressed on');
  assert.equal(w.writes.length, 0);
  assert.deepEqual(w.log, ['reply']);
}));

test('handler: a press is one write, the fee to the bank, the doll to the record, the reply before the push', () => at(WED, () => {
  const wd = world(5000), w = windowOf(wd, A);
  const slot = slotOf(W, 'cosmic');
  const seed = seedFor(row('cosmic'), 'win');
  w.seeds.push(seed);
  const r = w.send({ op: 'play', slot, n: 1, seed: 'from-the-wire', week: W });
  assert.equal(r.error, null);
  assert.deepEqual(r.state.last, { slot, kind: 'cosmic', result: 'win', seed }, 'the seed off the wire was used');
  assert.equal(w.writes.length, 1);
  assert.equal(w.writes[0].net, -cl.PLAY, 'the fee did not go to the bank');
  assert.equal(cl.heldOf(wd.ledger.claw, row('cosmic')), 1);
  assert.equal(wd.ledger.claw.by, A);
  assert.equal(balanceOf(wd), 4000);
  assert.equal(r.state.slots[slot].pulled, true);
  assert.deepEqual(w.log, ['random', 'reply', 'push'], 'the seed is minted after the checks and the push comes last');
  // the next reply carries no event, so nothing is pressed twice on a redraw
  assert.equal(w.send({ op: 'open' }).state.last, null);
}));

test('handler: a refused press mints no seed, writes nothing and says why', () => at(WED, () => {
  const wd = world(999), w = windowOf(wd, A);
  assert.equal(w.send({ op: 'play', slot: 0, week: W }).error, 'not enough credits');
  assert.equal(w.send({ op: 'play', slot: '0', week: W }).error, 'there is no such place in the machine');
  assert.equal(w.send({ op: 'sell', kind: 'red' }).error, 'nothing to sell');
  assert.equal(w.send({ op: 'sweep' }).error, 'unknown action');
  assert.equal(w.writes.length, 0);
  assert.equal(w.log.indexOf('random'), -1);
  assert.equal(w.log.indexOf('push'), -1);
}));

test('handler: a press drawn on Sunday night and read after midnight is refused, and the reply is the new machine', () => {
  const wd = world(5000), w = windowOf(wd, A);
  const slot = slotOf(W, 'rainbow');
  const shown = at(cl.restockAt(W) - 500, () => w.send({ op: 'open', n: 1 }));
  assert.equal(shown.state.week, W);
  assert.equal(shown.state.slots[slot].kind, 'rainbow');
  w.seeds.push(seedFor(rowAt(W + 1, slot), 'win'));
  const late = at(cl.restockAt(W) + 100, () => w.send({ op: 'play', slot, week: shown.state.week, n: 2 }));
  assert.equal(late.error, 'the machine was restocked');
  assert.equal(late.n, 2, 'the refusal is not the answer to this press');
  assert.equal(w.log.indexOf('random'), -1, 'a seed was minted for a press that was refused');
  assert.equal(w.writes.length, 0, 'a refused press was written');
  assert.equal(balanceOf(wd), 5000, 'a refused press was charged');
  assert.equal(late.state.last, null);
  // the reply carries the machine as it now stands, which is what the screen redraws from
  assert.equal(late.state.week, W + 1);
  assert.equal(late.state.left, 12);
  assert.deepEqual(late.state.slots.map((s) => s.kind), cl.layoutOf(W + 1).map((r) => cl.KINDS[r].kind));
  // and the same place aimed again from that machine is a press at the doll it shows
  const again = at(cl.restockAt(W) + 200, () => w.send({ op: 'play', slot, week: late.state.week, n: 3 }));
  assert.equal(again.error, null);
  assert.equal(again.state.last.kind, cl.KINDS[rowAt(W + 1, slot)].kind);
  assert.equal(balanceOf(wd), 4000);
});

test('handler: a sale is net 0 to the bank, its pay is in the record, and its event rides one reply', () => at(WED, () => {
  const wd = world(5000), w = windowOf(wd, A);
  w.seeds.push(seedFor(row('rainbow'), 'win'));
  w.send({ op: 'play', slot: slotOf(W, 'rainbow'), week: W });
  const r = w.send({ op: 'sell', kind: 'rainbow' });
  assert.equal(r.error, null);
  assert.deepEqual(r.state.sale, { kind: 'rainbow', count: 1, pay: 50000 });
  assert.equal(w.writes[1].net, 0);
  assert.equal(wd.ledger.claw.earned, 50000);
  assert.equal(balanceOf(wd), 5000 - 1000 + 50000);
  assert.equal(w.send({ op: 'open' }).state.sale, null);
}));

test('handler: a whole-bag sale is one write, net 0, and its event rides one reply', () => at(WED, () => {
  const wd = world(5000), w = windowOf(wd, A);
  w.seeds.push(seedFor(row('cosmic'), 'win'), seedFor(row('red'), 'win'));
  w.send({ op: 'play', slot: slotOf(W, 'cosmic'), week: W });
  w.send({ op: 'play', slot: slotOf(W, 'red'), week: W });
  const writes = w.writes.length;
  const r = w.send({ op: 'sell' });
  assert.equal(r.error, null);
  assert.deepEqual(r.state.sale, { kind: null, count: 2, pay: 22000 });
  assert.equal(w.writes.length, writes + 1, 'the bag was sold in more than one write');
  assert.equal(w.writes[writes].net, 0, 'a sale charged or paid the bank');
  assert.equal(r.state.bagWorth, 0);
  assert.equal(balanceOf(wd), 5000 - 2000 + 22000);
  assert.equal(w.send({ op: 'open' }).state.sale, null, 'the sale was told twice');
  assert.equal(w.send({ op: 'sell' }).error, 'nothing to sell');
  assert.equal(w.writes.length, writes + 1, 'an empty bag was written');
}));

test('handler: a second window cannot erase a miss, because the miss was paid for in the bank', () => at(WED, () => {
  const wd = world(5000);
  const a = windowOf(wd, A), b = windowOf(wd, B);
  a.send({ op: 'open' }); b.send({ op: 'open' });
  b.stale();                                   // B has not seen what A is about to write
  a.seeds.push(seedFor(row('rainbow'), 'slip'));
  assert.equal(a.send({ op: 'play', slot: slotOf(W, 'rainbow'), week: W }).state.last.result, 'slip');
  b.seeds.push(seedFor(row('red'), 'win'));
  const rb = b.send({ op: 'play', slot: slotOf(W, 'red'), week: W });
  // B's record is the survivor (same move count, larger id), so A's miss is gone from the record...
  assert.equal(rb.error, null);
  assert.equal(wd.ledger.claw.by, B);
  assert.equal(wd.ledger.claw.moves, 1);
  // ...and it is still paid for: two presses, two fees, whichever record survived
  assert.equal(balanceOf(wd), 5000 - 2000);
}));

test('handler: the press that loses the merge says so and carries no result', () => at(WED, () => {
  const wd = world(5000);
  const a = windowOf(wd, A), b = windowOf(wd, B);
  a.send({ op: 'open' }); b.send({ op: 'open' });
  a.stale();                                   // A has not seen B's write
  b.seeds.push(seedFor(row('navy'), 'drop'));
  b.send({ op: 'play', slot: slotOf(W, 'navy'), week: W });
  a.seeds.push(seedFor(row('purple'), 'win'));
  const ra = a.send({ op: 'play', slot: slotOf(W, 'purple'), week: W });
  assert.equal(ra.error, 'another window played first');
  assert.equal(ra.state.last, null, 'a dropped press was celebrated');
  assert.equal(ra.state.bag[row('purple')].held, 0, 'the dropped doll is in the bag');
  assert.equal(ra.state.slots[slotOf(W, 'purple')].pulled, true, 'the union: its place is empty for the week');
  assert.equal(balanceOf(wd), 5000 - 2000);
}));

test('handler: onPush is silent until another window writes or the week turns', () => {
  const wd = world(5000);
  const a = windowOf(wd, A), b = windowOf(wd, B);
  at(WED, () => {
    a.h.onPush();
    a.h.onPush();
    assert.equal(a.replies.length, 0, 'a window that has never pressed described the machine at activation');
    b.seeds.push(seedFor(row('red'), 'win'));
    b.send({ op: 'play', slot: slotOf(W, 'red'), week: W });
    a.h.onPush();
    assert.equal(a.replies.length, 1, 'another window\'s press did not reach an open screen');
    assert.equal(a.replies[0].n, null, 'an unasked redraw carried a request number');
    assert.equal(a.replies[0].state.left, 11);
    a.h.onPush();
    assert.equal(a.replies.length, 1, 'the same record was described twice');
  });
  at(cl.restockAt(W), () => {
    a.h.onPush();
    assert.equal(a.replies.length, 2, 'the restock did not reach an open screen');
    assert.equal(a.replies[1].state.week, W + 1);
    assert.equal(a.replies[1].state.left, 12);
  });
  assert.equal(a.h.held(), 0);
});

test('handler: a redraw onPush sends carries neither this window\'s last press nor its last sale', () => at(WED, () => {
  // An unasked redraw is a broadcast, and a press or a sale riding on one would be played on the
  // screen a second time. handle() starts every message clean; onPush is the other way a reply goes
  // out, so it has to clear the two events itself
  const wd = world(60000);
  const a = windowOf(wd, A), b = windowOf(wd, B);
  a.seeds.push(seedFor(row('cosmic'), 'win'));
  assert.ok(a.send({ op: 'play', slot: slotOf(W, 'cosmic'), week: W }).state.last, 'guard: the press had an event');
  b.seeds.push(seedFor(row('red'), 'slip'));
  b.send({ op: 'play', slot: slotOf(W, 'red'), week: W });
  a.h.onPush();
  const afterPress = a.replies[a.replies.length - 1];
  assert.equal(afterPress.n, null, 'guard: this is the unasked redraw');
  assert.equal(afterPress.state.last, null, 'the redraw played the press again');
  assert.ok(a.send({ op: 'sell' }).state.sale, 'guard: the sale had an event');
  b.seeds.push(seedFor(row('red'), 'drop'));
  b.send({ op: 'play', slot: slotOf(W, 'red'), week: W });
  a.h.onPush();
  const afterSale = a.replies[a.replies.length - 1];
  assert.equal(afterSale.n, null, 'guard: this is the unasked redraw');
  assert.equal(afterSale.state.sale, null, 'the redraw sold the bag again');
}));

// --- the view ------------------------------------------------------------------------------------------

test('the view is the whole of what the screen is handed', () => {
  const v = cl.view(rec(), W);
  // and no verdict on the purse: Grab is the floor's comparison with the live free figure
  // (games/claw/panel.js, drawCtl), so a figure frozen in here would be a second, staler answer
  assert.deepEqual(Object.keys(v), ['price', 'week', 'restock', 'left', 'slots', 'kinds', 'rtp',
    'bag', 'bagWorth', 'last', 'sale']);
  assert.deepEqual(Object.keys(v.slots[0]), ['slot', 'kind', 'pulled']);
  assert.deepEqual(Object.keys(v.kinds[0]), ['kind', 'name', 'sprite', 'price', 'stock', 'chance', 'pct', 'odds']);
  assert.deepEqual(Object.keys(v.bag[0]), ['kind', 'held', 'worth']);
  assert.equal(v.kinds, cl.KIND_VIEWS, 'the rulebook is built once');
  assert.ok(Object.isFrozen(v.kinds) && Object.isFrozen(v.kinds[0]));
  assert.deepEqual(cl.KIND_VIEWS.map((k) => k.pct), ['48.25%', '48.25%', '48.25%', '48.25%', '19.3%', '19.3%', '4.825%', '1.93%']);
  // the fold's three figures, rounded half up in integers (docs/claw-mockup/spec.md, section 11)
  assert.deepEqual(cl.KIND_VIEWS.map((k) => k.odds), ['48.3%', '48.3%', '48.3%', '48.3%', '19.3%', '19.3%', '4.83%', '1.93%']);
  assert.equal(cl.oddsOf(19990, 200000), '10.0%', 'a round up that adds a digit keeps three figures');
  assert.equal(cl.oddsOf(1, 3), '33.3%');
  assert.throws(() => cl.oddsOf(1, 1000), /under 1%/);
  assert.equal(cl.view(null, W).left, 12, 'a reader with no record sees a full machine');
});

// --- where it stands ------------------------------------------------------------------------------------

test('on the register: its own row, after the wheel, on the list, and its figures from the engine', () => {
  assert.deepEqual(registry.PROBLEMS, []);
  const g = registry.BY_ID[host.ID];
  assert.ok(g, 'the claw is not on the register');
  assert.equal(registry.BY_KEY[host.KEY], g, 'another game answers the claw\'s key');
  assert.equal(g.key, host.KEY);
  assert.equal(g.order, host.ORDER);
  assert.equal(g.createHandler, host.createHandler, 'the register would build some other handler');
  assert.equal(g.door, registry.LIST_DOOR, 'the claw is a game on the list, not behind a door');
  assert.ok(fs.existsSync(path.join(ROOT, g.panel)), g.panel + ' is not there');
  // after the wheel and before whatever comes next, with nobody else on its number
  const wheel = registry.BY_ID.wheel;
  assert.ok(wheel && wheel.order < g.order, 'the claw should come after the wheel');
  assert.equal(registry.GAMES.filter((x) => x.order === g.order).length, 1, 'two games on ' + g.order);
  // the figures a reader sees on the row and in the heading's tooltip are the engine's
  assert.equal(g.sub, cl.PLAY.toLocaleString('en-US') + ' a grab');
  assert.ok(g.hint.endsWith('returns ' + cl.pctOf(cl.RTP.num, cl.RTP.den)), g.hint);
  // its picture and its glyph both exist, so the row is never an empty square
  assert.equal(typeof g.tile, 'string');
  assert.ok(/^<svg class="gm-tile"/.test(g.tile), 'the tile is not a drawn tile');
  assert.ok(require(path.join(ROOT, 'icons.js'))[g.icon], 'the glyph ' + g.icon + ' is not in icons.js');
  // the CSS is one template literal: a stray backtick in a comment would close it early, and the
  // register would quietly drop the game (the memory of a game that vanished that way)
  assert.ok(/\.cw-glass\{/.test(g.css) && /\.cw-pay em\{/.test(g.css), 'the CSS was cut short');
});

test('the engine knows nothing but cards.js', () => {
  const src = fs.readFileSync(path.join(ROOT, 'claw.js'), 'utf8');
  assert.deepEqual(src.match(/require\(([^)]*)\)/g) || [], ["require('./cards')"]);
  assert.equal(/Math\.random|Date\.now/.test(src), false, 'the engine reached for a clock or a die of its own');
  // no em dash anywhere in the game, the screen included
  const all = ['host.js', 'meta.js', 'panel.js'].map((f) => fs.readFileSync(path.join(ROOT, 'games', 'claw', f), 'utf8')).join('');
  assert.equal(/—/.test(src + all), false);
});

let failed = 0;
for (const t of tests) {
  try {
    const r = t.fn();
    if (r && typeof r.then === 'function') throw new Error('async test in a sync runner: use await t.fn()');
    console.log('PASS ' + t.name);
  }
  catch (e) { failed++; console.log('FAIL ' + t.name + '\n  ' + ((e && e.stack) || e)); }
}
console.log(failed ? failed + ' of ' + tests.length + ' FAILED' : 'ALL ' + tests.length + ' PASSED');
process.exit(failed ? 1 : 0);
