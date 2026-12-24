// The Christmas gift of 2026 (gift.js): the nine days on the reader's own calendar, the record and
// its union merge, the balance term, and the press through the REAL ledger store across two windows.
// No dependencies: node's assert only. Run: node test/gift.test.js
'use strict';
const assert = require('assert/strict');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const gift = require(path.join(ROOT, 'gift.js'));
const credits = require(path.join(ROOT, 'credits.js'));

const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

const ID = gift.ID;
const AMOUNT = gift.AMOUNT;

// A local moment, built off the local fields the way the reader's calendar reads it
const local = (y, mo, d, h, mi, s, ms) => new Date(y, mo - 1, d, h || 0, mi || 0, s || 0, ms || 0).getTime();
const EVE = () => local(2026, 12, 24, 12);          // Christmas Eve, noon
const LAST_MS = () => local(2027, 1, 1, 23, 59, 59, 999);
const BEFORE_MS = () => local(2026, 12, 23, 23, 59, 59, 999);
const FIRST_MS = () => local(2026, 12, 24);
const AFTER_MS = () => local(2027, 1, 2);

// Runs `fn` with the process in another zone. Node reads process.env.TZ again on assignment
function inZone(tz, fn) {
  const was = process.env.TZ;
  try { process.env.TZ = tz; return fn(); }
  finally { if (was === undefined) delete process.env.TZ; else process.env.TZ = was; }
}
// A spread that covers the widest offsets there are (+14 and -11), a zone with DST on each side of
// the equator, and the owner's own
const ZONES = ['Asia/Seoul', 'America/New_York', 'Europe/London', 'Australia/Sydney', 'Pacific/Kiritimati', 'Pacific/Pago_Pago', 'UTC'];

// --- the numbers the owner fixed -------------------------------------------------------------------

test('the gift is 122,500 credits, from 2026-12-24 through 2027-01-01, and its id is fixed', () => {
  assert.equal(AMOUNT, 122500);
  assert.equal(ID, 'xmas-2026');
  assert.equal(gift.FIRST_DAY, '2026-12-24');
  assert.equal(gift.LAST_DAY, '2027-01-01');
  assert.equal(gift.EMAIL, 'gnldnd125850@gmail.com');
});

test('the letter is the owner\'s three paragraphs, with the address in the second and no signature', () => {
  const L = gift.LETTER.lines;
  assert.equal(L.length, 3);
  assert.equal(L[0].text, 'Thank you to everyone who keeps using this little app, imperfect as it is.');
  assert.equal(L[1].before + L[1].at + L[1].after,
    'Feedback is welcome by email any time at gnldnd125850@gmail.com, and we will take every word to heart.');
  assert.equal(L[1].at, gift.EMAIL);
  assert.equal(L[2].text, 'Merry Christmas!');
  assert.ok(Object.isFrozen(gift.LETTER) && Object.isFrozen(L) && L.every(Object.isFrozen), 'the letter can be edited at run time');
  // no em dash and no emoji anywhere in it (the project's rule for anything a reader sees)
  const all = JSON.stringify(gift.LETTER);
  assert.ok(all.indexOf('\u2014') < 0, 'an em dash in the letter');
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(all), 'an emoji in the letter');
});

test('the mail draft goes to the letter\'s address and nowhere else', () => {
  const m = gift.mailto();
  assert.ok(m.startsWith('mailto:' + gift.EMAIL + '?'), m);
  assert.equal(decodeURIComponent(m.split('subject=')[1]), gift.MAIL_SUBJECT);
});

// --- the calendar ------------------------------------------------------------------------------------

test('both edges are local midnights, in every zone', () => {
  for (const tz of ZONES) inZone(tz, () => {
    assert.equal(gift.inWindow(BEFORE_MS()), false, tz + ': open a millisecond before Christmas Eve');
    assert.equal(gift.inWindow(FIRST_MS()), true, tz + ': shut at the first millisecond of Christmas Eve');
    assert.equal(gift.inWindow(EVE()), true, tz);
    assert.equal(gift.inWindow(local(2026, 12, 31, 23, 59)), true, tz + ': New Year\'s Eve');
    assert.equal(gift.inWindow(local(2027, 1, 1)), true, tz + ': New Year\'s Day');
    assert.equal(gift.inWindow(LAST_MS()), true, tz + ': shut before New Year\'s Day ended');
    assert.equal(gift.inWindow(AFTER_MS()), false, tz + ': still open on January 2');
    // a year either side is not the window: the days are dates, not a month and a day
    assert.equal(gift.inWindow(local(2025, 12, 25)), false, tz);
    assert.equal(gift.inWindow(local(2027, 12, 25)), false, tz);
  });
});

test('one instant is in the window in one zone and not in another: each reader keeps their own midnight', () => {
  // 2026-12-23 15:30 UTC is 00:30 on Christmas Eve in Seoul and 10:30 on the 23rd in New York
  const t = Date.UTC(2026, 11, 23, 15, 30);
  assert.equal(inZone('Asia/Seoul', () => gift.inWindow(t)), true);
  assert.equal(inZone('America/New_York', () => gift.inWindow(t)), false);
  // 2027-01-02 03:00 UTC is still New Year's Day in New York and already the 2nd in Seoul
  const u = Date.UTC(2027, 0, 2, 3, 0);
  assert.equal(inZone('Asia/Seoul', () => gift.inWindow(u)), false);
  assert.equal(inZone('America/New_York', () => gift.inWindow(u)), true);
});

test('a day is a calendar date, so a 23- or 25-hour day is still one day', () => {
  // the two days New York's clocks change in 2026, hour by hour through the whole local day
  inZone('America/New_York', () => {
    for (const [mo, d] of [[3, 8], [11, 1]]) {
      const start = local(2026, mo, d), end = local(2026, mo, d + 1);
      const hours = Math.round((end - start) / 3600000);
      assert.ok(hours === 23 || hours === 25, 'not a DST day: ' + hours);
      for (let t = start; t < end; t += 15 * 60000) {
        assert.equal(gift.dayKey(t), '2026-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0'));
      }
      assert.notEqual(gift.dayKey(end), gift.dayKey(end - 1));
    }
  });
});

test('a clock that is not a number is on none of the days', () => {
  for (const t of [NaN, Infinity, -Infinity, undefined, null, '2026-12-25', {}]) assert.equal(gift.inWindow(t), false, String(t));
});

// --- the record --------------------------------------------------------------------------------------

test('clean keeps a claim and drops anything this build did not write', () => {
  assert.deepEqual(gift.clean({ [ID]: 1 }), { [ID]: 1 });
  // the amount is never read off disk: an extra field is dropped and the claim still pays AMOUNT
  assert.deepEqual(gift.clean({ [ID]: 1, amount: 9e9, [ID + '-amount']: 5 }), { [ID]: 1 });
  for (const bad of [
    null, undefined, 0, 1, 'x', true, [], [1], {},
    { [ID]: 2 }, { [ID]: 122500 }, { [ID]: 1e9 }, { [ID]: true }, { [ID]: '1' }, { [ID]: 0 }, { [ID]: -1 },
    { [ID]: 1.5 }, { [ID]: NaN }, { [ID]: null }, { [ID]: { amount: 1 } },
    { 'xmas-2025': 1 }, { 'XMAS-2026': 1 }, { amount: 122500 }
  ]) {
    assert.equal(gift.clean(bad), null, JSON.stringify(bad));
    assert.equal(gift.netOf(gift.clean(bad)), 0, JSON.stringify(bad));
  }
  // a "__proto__" key in the stored JSON does not ride along
  const evil = JSON.parse('{"__proto__":{"polluted":1},"' + ID + '":1}');
  const c = gift.clean(evil);
  assert.deepEqual(Object.keys(c), [ID]);
  assert.equal(({}).polluted, undefined);
});

test('netOf is AMOUNT for a claim and 0 for none, and nothing stored can raise it', () => {
  assert.equal(gift.netOf(null), 0);
  assert.equal(gift.netOf({ [ID]: 1 }), AMOUNT);
  // the RAW record is not trusted either: anything but the exact claim pays nothing
  assert.equal(gift.netOf({ [ID]: 2 }), 0);
  assert.equal(gift.netOf({ [ID]: AMOUNT }), 0);
});

test('the merge is a union of one key: idempotent, commutative, associative', () => {
  const V = [null, { [ID]: 1 }];
  for (const a of V) for (const b of V) for (const c of V) {
    const ab = gift.merge(a, b);
    assert.deepEqual(ab, gift.merge(b, a), 'not commutative');
    assert.deepEqual(gift.merge(ab, c), gift.merge(a, gift.merge(b, c)), 'not associative');
    assert.deepEqual(gift.merge(ab, ab), ab, 'not idempotent');
    assert.equal(gift.netOf(gift.merge(gift.merge(a, b), c)), (a || b || c) ? AMOUNT : 0, 'paid other than once');
  }
  // a claim is never taken away by a copy that lacks it
  assert.deepEqual(gift.merge({ [ID]: 1 }, null), { [ID]: 1 });
  assert.equal(gift.same(null, null), true);
  assert.equal(gift.same({ [ID]: 1 }, { [ID]: 1 }), true);
  assert.equal(gift.same(null, { [ID]: 1 }), false);
});

// --- the press ---------------------------------------------------------------------------------------

test('inside the window a press claims once; a second press and both edges are refused', () => {
  for (const tz of ZONES) inZone(tz, () => {
    assert.equal(gift.whyNot(null, EVE()), null);
    assert.equal(gift.waiting(null, EVE()), true);
    const r = gift.claim(null, EVE());
    assert.deepEqual(r, { [ID]: 1 });
    assert.equal(gift.netOf(r), AMOUNT);
    assert.equal(gift.waiting(r, EVE()), false, tz + ': the box is still offered after it was opened');
    assert.equal(gift.whyNot(r, EVE()), 'claimed');
    assert.equal(gift.claim(r, EVE()), r, 'a second press wrote something');
    for (const t of [BEFORE_MS(), AFTER_MS()]) {
      assert.equal(gift.whyNot(null, t), 'closed', tz);
      assert.equal(gift.waiting(null, t), false, tz);
      assert.equal(gift.claim(null, t), null, tz + ': a closed window wrote a claim');
    }
    // and a PC that opened it in time is not offered it again after the window, either
    assert.equal(gift.waiting(r, AFTER_MS()), false);
    assert.equal(gift.whyNot(r, LAST_MS()), 'claimed');
  });
});

// --- the ledger --------------------------------------------------------------------------------------

const RA = 'aaaaaaaaaaaaaaaa';
const RB = 'bbbbbbbbbbbbbbbb';
const DAYS = { '2026-12-20': { input: 50000000, output: 0, cache_creation: 0, cache_read: 0 } }; // 5,000 credits
const BASE = 5000;
const balanceOf = (raw) => credits.creditSummary(credits.normalizeLedger(raw), 'x', false).balance;

test('normalizeLedger keeps a claim, drops a malformed one, and the balance counts it once', () => {
  assert.equal(credits.normalizeLedger(null).gift, null);
  assert.deepEqual(credits.normalizeLedger({ gift: { [ID]: 1 } }).gift, { [ID]: 1 });
  assert.equal(credits.normalizeLedger({ gift: { [ID]: 5 } }).gift, null);
  assert.equal(credits.normalizeLedger({ gift: 'yes' }).gift, null);
  assert.equal(balanceOf({ days: DAYS }), BASE);
  assert.equal(balanceOf({ days: DAYS, gift: { [ID]: 1 } }), BASE + AMOUNT);
  assert.equal(balanceOf({ days: DAYS, gift: { [ID]: 1, amount: 9e9 } }), BASE + AMOUNT, 'an amount was read off disk');
  assert.equal(balanceOf({ days: DAYS, gift: { [ID]: AMOUNT * 10 } }), BASE, 'an inflated claim was paid');
});

test('mergeLedger: two records that each claimed pay once, and a claim is never merged away', () => {
  const a = credits.mergeLedger({ days: DAYS }, { gift: { [ID]: 1 } });
  assert.equal(a.changed, true);
  const b = credits.mergeLedger(a.ledger, { gift: { [ID]: 1 } });
  assert.equal(b.changed, false, 'the same claim twice counted as a change');
  assert.equal(balanceOf(b.ledger), BASE + AMOUNT);
  // the other way: storage that has the claim, merged with a copy that does not
  const c = credits.mergeLedger(a.ledger, { days: DAYS });
  assert.deepEqual(c.ledger.gift, { [ID]: 1 });
  assert.equal(c.changed, false);
  // and a malformed patch moves nothing
  const d = credits.mergeLedger({ days: DAYS }, { gift: { [ID]: 3 } });
  assert.equal(d.changed, false);
  assert.equal(balanceOf(d.ledger), BASE);
});

// --- two windows, the real store ---------------------------------------------------------------------

function clone(x) { return x == null ? x : JSON.parse(JSON.stringify(x)); }
// globalState as several windows see it: each holds its own copy and hears the others' writes only
// when deliver() is called, which is how a stale read is set up on purpose (test/credits.test.js)
function sharedStorage(init) {
  const views = [];
  const queue = [];
  function view() {
    const v = {
      value: clone(init), updates: 0,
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
  return { views, view, deliver() { while (queue.length) { const m = queue.shift(); m.to.value = m.value; } } };
}

// One window's host: its own store over its own view of storage, and the handler wired the way
// extension.js wires it (a forced write, the balance read after it, a post and a push)
function windowOn(view, clock) {
  const store = credits.createLedgerStore(view, { minIntervalMs: 60000, now: () => 0 });
  const posts = [];
  let pushes = 0;
  const h = gift.createHandler({
    stored: () => store.read().gift,
    record: (patch) => store.record(patch, true),
    balance: () => credits.creditSummary(store.read(), 'x', false).balance,
    now: () => clock(),
    post: (m) => posts.push(m),
    push: () => { pushes++; },
    log: () => {}
  });
  return { store, h, posts, pushes: () => pushes, last: () => posts[posts.length - 1] };
}

// Everything in the ledger that is not the gift, so a test can show no other credit moved
const notGift = (raw) => { const l = credits.normalizeLedger(raw); delete l.gift; return JSON.stringify(l); };

test('a press inside the window adds exactly 122,500, once, and says so', () => {
  const shared = sharedStorage({ days: DAYS, backfilled: true });
  const A = windowOn(shared.view(), EVE);
  assert.deepEqual(A.h.pushed(), { waiting: true, letter: gift.LETTER });
  const before = notGift(shared.views[0].value);
  A.h.open();
  const r = A.last();
  assert.equal(r.type, 'gift');
  assert.equal(r.granted, AMOUNT);
  assert.equal(r.reason, null);
  assert.equal(r.balance, BASE + AMOUNT);
  assert.equal(r.letter, gift.LETTER);
  assert.equal(A.pushes(), 1, 'the header was not pushed after the claim');
  assert.deepEqual(shared.views[0].value.gift, { [ID]: 1 }, 'the claim was not written at once');
  assert.equal(notGift(shared.views[0].value), before, 'another credit moved');
  assert.deepEqual(A.h.pushed(), { waiting: false });
  // the second press is refused, pays nothing and still shows the letter
  A.h.open();
  const r2 = A.last();
  assert.equal(r2.granted, 0);
  assert.equal(r2.reason, 'claimed');
  assert.equal(r2.balance, BASE + AMOUNT);
  assert.equal(r2.letter, gift.LETTER);
  assert.equal(balanceOf(shared.views[0].value), BASE + AMOUNT);
});

test('outside the window the box is not offered and a press writes nothing and shows nothing', () => {
  for (const tz of ZONES) inZone(tz, () => {
    for (const t of [BEFORE_MS, AFTER_MS]) {
      const shared = sharedStorage({ days: DAYS, backfilled: true });
      const v = shared.view();
      const A = windowOn(v, t);
      assert.deepEqual(A.h.pushed(), { waiting: false }, tz);
      A.h.open();
      const r = A.last();
      assert.equal(r.granted, 0, tz);
      assert.equal(r.reason, 'closed', tz);
      assert.equal(r.letter, null, tz + ': the letter was sent outside the window');
      assert.equal(r.balance, BASE, tz);
      assert.equal(v.updates, 0, tz + ': a refused press wrote to storage');
      assert.equal(v.value.gift, undefined, tz);
    }
  });
});

test('two windows pressing at the same instant pay once, and both converge on one claim', () => {
  const shared = sharedStorage({ days: DAYS, backfilled: true });
  const va = shared.view(), vb = shared.view();
  const A = windowOn(va, EVE), B = windowOn(vb, EVE);
  A.h.open();
  B.h.open();                  // B has not heard A's write yet: both were allowed
  assert.equal(A.last().granted, AMOUNT);
  assert.equal(B.last().granted, AMOUNT);
  // and each one's balance has risen by AMOUNT ONCE, which is what each of them shows
  assert.equal(A.last().balance, BASE + AMOUNT);
  assert.equal(B.last().balance, BASE + AMOUNT);
  shared.deliver();
  A.store.record(null, true); B.store.record(null, true);
  shared.deliver();
  for (const v of [va, vb]) {
    assert.deepEqual(credits.normalizeLedger(v.value).gift, { [ID]: 1 });
    assert.equal(balanceOf(v.value), BASE + AMOUNT, 'paid twice');
  }
  // neither offers it again
  assert.deepEqual(A.h.pushed(), { waiting: false });
  assert.deepEqual(B.h.pushed(), { waiting: false });
});

test('a window that hears the other window\'s claim first is refused, and is told why', () => {
  const shared = sharedStorage({ days: DAYS, backfilled: true });
  const va = shared.view(), vb = shared.view();
  const A = windowOn(va, EVE), B = windowOn(vb, EVE);
  assert.deepEqual(B.h.pushed(), { waiting: true, letter: gift.LETTER });
  A.h.open();
  shared.deliver();
  // B's next push takes the box away by itself, and a press from a screen that has not redrawn yet
  // is refused with the letter and without the money
  assert.deepEqual(B.h.pushed(), { waiting: false });
  const wrote = vb.updates;
  B.h.open();
  assert.equal(B.last().granted, 0);
  assert.equal(B.last().reason, 'claimed');
  assert.equal(B.last().letter, gift.LETTER);
  assert.equal(B.last().balance, BASE + AMOUNT);
  assert.equal(vb.updates, wrote, 'a refused press wrote to storage');
});

test('a stale copy that lost the claim is healed, and the claim is never paid twice', () => {
  const shared = sharedStorage({ days: DAYS, backfilled: true });
  const va = shared.view(), vb = shared.view();
  const A = windowOn(va, EVE), B = windowOn(vb, EVE);
  A.h.open();
  // B writes a game result off the copy it read before A's write, and that copy reaches A's view
  B.store.record({ bank: { [RB]: { won: 700, lost: 0, hands: 1 } } }, true);
  shared.deliver();
  assert.equal(credits.normalizeLedger(va.value).gift, null, 'the setup did not clobber the claim');
  // A still holds the claim in memory, so A's view of the balance never lost it
  assert.equal(credits.creditSummary(A.store.read(), 'x', false).balance, BASE + AMOUNT + 700);
  // and the next write from A puts it back for everybody
  A.store.record(null, true);
  shared.deliver();
  for (const v of [va, vb]) assert.equal(balanceOf(v.value), BASE + AMOUNT + 700);
  // B, now knowing, may not claim again
  B.h.open();
  assert.equal(B.last().granted, 0);
  assert.equal(balanceOf(vb.value), BASE + AMOUNT + 700);
});

// THE FUZZ: three windows over one storage, every one of them pressing, playing, writing and
// hearing at random, inside the window. The rule it holds is the whole of the money promise: at every
// step, in every view and in every window's own memory, the gift adds 0 or AMOUNT and never anything
// else, the rest of the ledger is exactly what the games alone would have made it, and once
// everything has been heard and written the gift is in the balance exactly once
test('fuzz: three windows, random presses, games, writes and deliveries never pay the gift twice', () => {
  let seed = 20261224;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x80000000; };
  for (let run = 0; run < 300; run++) {
    const shared = sharedStorage({ days: DAYS, backfilled: true });
    const ids = [RA, RB, 'cccccccccccccccc'];
    const W = ids.map(() => windowOn(shared.view(), EVE));
    const bank = ids.map(() => ({ won: 0, lost: 0, hands: 0 }));
    let anyGranted = false;
    for (let step = 0; step < 40; step++) {
      const i = Math.floor(rnd() * W.length);
      const op = rnd();
      if (op < 0.25) { W[i].h.open(); anyGranted = anyGranted || W[i].last().granted === AMOUNT; }
      else if (op < 0.5) {
        // a hand settles in window i: the bank's own grow-only counter, which the gift must not touch
        const net = Math.floor(rnd() * 200) - 100;
        if (net > 0) bank[i].won += net; else bank[i].lost -= net;
        bank[i].hands += 1;
        W[i].store.record({ bank: { [ids[i]]: Object.assign({}, bank[i]) } }, true);
      }
      else if (op < 0.7) W[i].store.record(null, true);
      else if (op < 0.9) shared.deliver();
      else W[i].store.read();
      // every window's memory and every view: the gift is 0 or AMOUNT, never more
      for (const w of W) {
        const g = gift.netOf(w.store.read().gift);
        assert.ok(g === 0 || g === AMOUNT, 'run ' + run + ' step ' + step + ': the gift paid ' + g);
      }
      for (const v of shared.views) {
        const l = credits.normalizeLedger(v.value);
        assert.ok(l.gift === null || gift.netOf(l.gift) === AMOUNT);
      }
    }
    // settle: the windows write one after another and every write is heard before the next, which
    // is what the real storage does once the windows go quiet (one store, writes in one order). The
    // fake lets two writes cross in flight, which is how the stale reads above were set up; at rest
    // they cannot, so two passes in turn are enough for every view to hold everything
    for (let k = 0; k < 2; k++) for (const w of W) { w.store.record(null, true); shared.deliver(); }
    let games = 0;
    for (const b of bank) games += b.won - b.lost;
    for (const v of shared.views) {
      const want = BASE + games + (anyGranted ? AMOUNT : 0);
      assert.equal(balanceOf(v.value), want, 'run ' + run + ': the balance is not the games plus the gift once');
    }
    // and a press now pays nothing, however many windows try
    if (anyGranted) for (const w of W) { w.h.open(); assert.equal(w.last().granted, 0, 'run ' + run + ': a late press paid'); }
  }
});

// --- run ---------------------------------------------------------------------------------------------
let failed = 0;
for (const t of tests) {
  try {
    const r = t.fn();
    if (r && typeof r.then === 'function') throw new Error('async test in a sync runner: use await t.fn()');
    console.log('PASS ' + t.name);
  }
  catch (e) { failed++; console.log('FAIL ' + t.name + '\n  ' + (e && e.stack || e)); }
}
console.log(failed ? failed + ' of ' + tests.length + ' FAILED' : 'ALL ' + tests.length + ' PASSED');
process.exit(failed ? 1 : 0);
