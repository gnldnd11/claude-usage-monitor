// The claw machine's host side: the handler that answers the screen, reads the shared record and
// writes it back. All of the judging is claw.js; this file is the wiring.
//
// WHY IT IS A FILE OF ITS OWN AND NOT INSIDE meta.js. It was written before the screen, when a
// meta.js could not exist yet: a directory holding one is a game, and a game whose panel is not on
// disk is dropped from the register (games/registry.js, whyNotMeta). It stays apart now that the
// screen is here because the two halves are read by different people for different reasons:
// games/claw/meta.js is the list row, the panel and the CSS, and takes `createHandler` and `ORDER`
// from here, and this file is the money.
//
// LIKE THE MINE, NOT ON THE ROUND DRIVER (games/tables.js). A press settles on the spot, but what
// it leaves behind (the empty places of the week and the bag) is the reader's and is shared by
// every window, so it lives in the credit ledger and every message is answered off the stored copy
// (games/README.md section 3, the seven rules). Where this differs from the mine:
//
//  - THE FEE GOES TO THE BANK, the per-window grow-only counters, in the SAME write as the record
//    (deps.record(-PLAY, { claw })). The mine's purchases are in its record because buying a step
//    twice buys the same step; a press is a roll, and a fee inside a droppable record lets a second
//    window erase a miss along with what it cost (claw.js's header has the whole path)
//  - THE CLOCK IS THE HOST'S, once per message, for the week (claw.weekOf). A press does carry the
//    week its screen was drawn in, but only as a check: one that names any other week is refused
//    (claw.js, whyNotPlay), so nothing off the wire can pick the week a press is judged in, and
//    nothing off the wire can refill the machine
//  - THE SEED IS MINTED ONLY FOR A PRESS THAT IS ALLOWED, after whyNot and right before act, and it
//    reaches the screen only inside `last`, with its result
'use strict';
const engine = require('../../claw');

const ID = 'claw';
const KEY = 'claw';
// After the wheel (70), in the gap the nine games removed on 2026-11-13 left open
// (games/README.md, `order`). The test holds that no other game is on it
const ORDER = 80;

// deps: reply, budget, random, ensureReplica, replica, record, storedClaw, push, log, live
function createHandler(deps) {
  let seeds = deps.random;   // test/webview/games/claw.js picks an outcome through setSeeds
  let rec = null;      // rebuilt from the ledger whenever storage is ahead of it
  let reqN = null;
  let last = null;     // the press this reply answers: the handler's, never the record's
  let sale = null;     // the sale this reply answers, on the same terms
  let told = -1;       // the week this window last drew, so a restock reaches an open screen

  function saved() { return engine.save(rec); }

  // Takes the stored record when it is the later one. True when the record in memory changed
  function sync() {
    const stored = deps.storedClaw();
    if (!rec || engine.newer(stored, saved())) { rec = engine.load(stored); return true; }
    return false;
  }

  // ONE FORCED WRITE: the fee to the bank and the record together. What comes back is the merged
  // ledger, and the record in it is taken whether or not this window's move survived: survived, it
  // is this window's record with the week's union folded in; dropped, it is the record that won
  function commit(next, net) {
    const mine = Object.assign(engine.save(next), { by: deps.replica() || '' });
    const ledger = deps.record(net, { claw: mine });
    const landed = ledger && ledger.claw;
    rec = engine.load(landed);
    return engine.kept(mine, landed);
  }

  // gameReply calls view(round, free). This game's view takes the clock and the two events instead
  // of `free`: the purse is the floor's to compare, off the `free` gameReply sends beside the state
  function reply(error, clock) {
    const viewer = { view: (st) => engine.view(st, clock, last, sale) };
    deps.reply(KEY, viewer, rec, reqN, error, false);
  }

  // Only the fields a move is made of are read off the wire, and the engine checks every one of them
  // against its own machine. `seed` is never one of them: settle() puts it on
  function moveOf(m) {
    if (m.op === 'play') return { op: 'play', slot: m.slot, week: m.week };
    // no `kind` on the wire is the whole bag (claw.whyNot), so an absent one stays absent here
    if (m.op === 'sell') return { op: 'sell', kind: m.kind };
    return { op: m.op };
  }

  // An allowed move, applied, written and answered. A refused one never reaches here, so no seed is
  // minted and nothing is charged for it
  function settle(move, clock) {
    if (move.op === 'play') move.seed = seeds();
    const before = rec;
    const next = engine.act(rec, move, clock);
    // act hands its argument back for a move it will not make. Writing that would charge a fee
    // for nothing, so it is answered as a refusal instead
    if (next === before) return reply('nothing changed', clock);
    const play = move.op === 'play' ? engine.playOf(before, move, clock) : null;
    const kept = commit(next, play ? -engine.PLAY : 0);
    if (kept && play) last = { slot: play.slot, kind: play.kind, result: play.result, seed: play.seed };
    if (kept && !play) sale = engine.saleOf(before, move.kind);
    reply(kept ? null : 'another window played first', clock);
    // the reply first, the data push after, or the header balance tells the result before the
    // claw does (games/README.md section 6 point 3)
    try { deps.push(); } catch (e) { deps.log('claw: push after settle failed: ' + (e && e.message)); }
  }

  return {
    key: KEY,
    handle(m) {
      reqN = Number.isSafeInteger(m.n) ? m.n : null;
      sync();
      last = null;
      sale = null;
      // The host's clock, once per message: the press is judged and the view is drawn in one week
      const clock = engine.weekOf(Date.now());
      told = engine.weekIn(rec, clock);
      if (m.op === 'open') return reply(null, clock);
      const move = moveOf(m);
      const why = engine.whyNot(rec, move, deps.budget(KEY), clock);
      if (why) return reply(why, clock);
      deps.ensureReplica();
      settle(move, clock);
    },
    // A press is paid the instant it is made and a sale spends nothing, so nothing here is riding
    // on anything and nothing is held back from the other games
    held() { return 0; },
    // the round driver's hook of the same name (games/tables.js), for the webview harness: a fixed
    // seed is how a test arranges a catch, a slip or a drop without faking a reply
    setSeeds(fn) { seeds = fn || deps.random; },
    // Two things move without a message of ours: another window's write, and the week turning.
    // Either one redraws an open screen; nothing else does. NO PUSH from here: this hook is
    // already inside push() (the mine's onPush says why)
    onPush() {
      if (!deps.live()) return;
      const first = !rec;
      const moved = sync();
      const clock = engine.weekOf(Date.now());
      const week = engine.weekIn(rec, clock);
      // reading the record for the first time is not news, and nobody has opened the screen
      if (first) { told = week; return; }
      if (!moved && week === told) return;
      told = week;
      reqN = null;
      last = null;
      sale = null;
      reply(null, clock);
    }
  };
}

module.exports = { ID, KEY, ORDER, createHandler };
