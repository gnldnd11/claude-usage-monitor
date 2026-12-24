// The Christmas gift of 2026: a box in the header's bubble that opens once per PC, pays a fixed
// 122,500 credits and carries a short letter from the people who make this extension.
//
// Rules (fixed by the owner on 2026-12-24):
//  - IT IS OPEN FROM 2026-12-24 THROUGH 2027-01-01, BOTH DAYS INCLUDED, ON THE READER'S OWN
//    CALENDAR. Outside those nine days the box is never shown and cannot be opened; a box nobody
//    opened simply stops being offered after New Year's Day. There is no catch-up and no reminder
//  - ONCE PER PC, which here means once per credit ledger: the ledger is per machine (nothing calls
//    setKeysForSync), so every window on one PC shares it and a second PC has its own. Installs made
//    during the nine days are included, because a fresh ledger has no claim in it
//  - THE AMOUNT IS THIS FILE'S, NEVER THE RECORD'S. The record says "this PC has opened it" and
//    nothing else, so no figure on disk can raise what it pays
//  - the letter cannot be opened again once it is closed, and it has no signature line
//
// --- THE DAY IS COUNTED ON THE CALENDAR, NOT IN MILLISECONDS --------------------------------------
//
// The window is a pair of local dates and a moment is in it when ITS local date is. The date is
// read off the local fields of the moment (dayKey), so a 23- or 25-hour day is still one day and a
// DST change moves neither edge. That is the claw machine's arrangement for its week (claw.js,
// weekOf) and for the same reason: the reader reads the edge off their own calendar. Two readers
// in two zones open and close at their own midnights, which is what "Christmas Eve to New Year's
// Day" means to each of them.
//
// A clock set back into the window after it has closed opens it again, and that is accepted on
// purpose: what it can buy is one claim, and the record already holds one for anybody who opened
// the box in time, so it pays only a PC that never opened it and is the same 122,500 the window
// would have paid. A clock set forward past New Year's Day closes it early for that PC.
//
// --- what the merge keeps (extension.js writes it, credits.js merges it) -------------------------
//
// THE RECORD IS A SET OF FIXED KEYS AND ITS MERGE IS A UNION. `{ 'xmas-2026': 1 }` is the whole of
// a PC that has opened the gift, and null is a PC that has not. A union of the same fixed key is the
// same key, so the merge is idempotent, commutative and associative, and it cannot double: two
// windows that open the box in the same instant each write that one key, the union holds it once,
// and netOf pays AMOUNT once. Nothing else in this extension's records has that property for free
// (the shop, the market and the mine need a register merge because what they hold can go down),
// and it is available here because a claim only ever goes from absent to present.
//
// THE KEY IS NOT PER WINDOW. A per-window flag would be the 372,000 bug again (shop.js header): two
// windows would each hold a flag of their own, and a payout read off flags would pay once per
// window. The key is the event's id, which is the same string in every window.
//
// A CLAIM ONLY EVER ADDS. A merge that dropped one could not take money back that was already
// shown, and none can: a key present in either copy is present in the result. A stale copy from
// another window that lacks the key is healed by the next write of any window that holds it
// (credits.js, createLedgerStore), exactly as every other record in the ledger heals.
//
// This module is PURE: no vscode and no clock of its own. The host hands `now` in, and the handler
// at the bottom is handed everything it touches (createHandler, deps), as shop.js's is.
'use strict';

// One gift, the only one there has been. Its id is what the record stores, so it does not change
const ID = 'xmas-2026';
// What opening it pays, in credits. The record never carries it (see the header)
const AMOUNT = 122500;
// The first and last day it can be opened, as local calendar dates, both included. Compared as
// strings, which is the calendar order for four-digit years
const FIRST_DAY = '2026-12-24';
const LAST_DAY = '2027-01-01';

// Where the letter asks for feedback. The owner gave this address for this letter (2026-12-24).
// The host opens it as a mail draft; the letter prints it as text as well
const EMAIL = 'gnldnd125850@gmail.com';
const MAIL_SUBJECT = 'Claude Usage Astro feedback';

// THE LETTER, in the owner's words, paragraph by paragraph. The second paragraph is split around the
// address so the screen can draw the address as a link without parsing a sentence (`at` is the
// address's place). The screen draws these and nothing else; it composes no text of its own
const LETTER = Object.freeze({
  lines: Object.freeze([
    Object.freeze({ text: 'Thank you to everyone who keeps using this little app, imperfect as it is.' }),
    Object.freeze({ before: 'Feedback is welcome by email any time at ', at: EMAIL, after: ', and we will take every word to heart.' }),
    Object.freeze({ text: 'Merry Christmas!', strong: true })
  ])
});

// A local calendar date, 'YYYY-MM-DD', read off the local fields of the moment. Not usage.js's
// localDayKey, which is the same rule, because this module requires nothing (credits.js requires it
// and a record's rules are kept free of the ledger's own imports, as market.js and shop.js are)
function dayKey(ms) {
  const d = new Date(ms);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

// Is `now` on one of the nine days? A clock that is not a number is on none of them
function inWindow(now) {
  if (typeof now !== 'number' || !isFinite(now)) return false;
  const k = dayKey(now);
  return k >= FIRST_DAY && k <= LAST_DAY;
}

// --- the record -----------------------------------------------------------------------------------

// What a stored record is allowed to say. Only the known id, and only with the value 1: an amount, a
// count, a `true`, a string or any other key is not a claim this build wrote and is dropped. Dropping
// a malformed claim costs nothing it should not: inside the window it leaves the box to be opened
// again, which pays AMOUNT once, and outside the window it pays nothing at all. The record is rebuilt
// rather than copied, so a "__proto__" in the stored JSON cannot ride along
function clean(rec) {
  if (!rec || typeof rec !== 'object') return null;
  return rec[ID] === 1 ? { [ID]: 1 } : null;
}

function claimed(rec) {
  return !!rec && rec[ID] === 1;
}

// The union of two clean records (see the header). Either side may be null
function merge(cur, inc) {
  return (claimed(cur) || claimed(inc)) ? { [ID]: 1 } : null;
}

function same(a, b) {
  return claimed(a) === claimed(b);
}

// What the gift has added to the balance: AMOUNT for a PC that opened it, read from this file
function netOf(rec) {
  return claimed(rec) ? AMOUNT : 0;
}

// --- the press ------------------------------------------------------------------------------------

// Whether the header should offer the box: on one of the nine days, to a PC that has not opened it
function waiting(rec, now) {
  return inWindow(now) && !claimed(rec);
}

// Why the box cannot be opened now, or null. `closed` is the calendar's answer and `claimed` the
// record's; the host tells the screen which, because the screen draws the two differently
function whyNot(rec, now) {
  if (!inWindow(now)) return 'closed';
  if (claimed(rec)) return 'claimed';
  return null;
}

// The record after a press that was allowed. Returns the same object when the press was refused, so
// a refused press has nothing to write
function claim(rec, now) {
  return whyNot(rec, now) ? rec : { [ID]: 1 };
}

// The mail draft the letter's address opens, built here so the address has one home
function mailto() {
  return 'mailto:' + EMAIL + '?subject=' + encodeURIComponent(MAIL_SUBJECT);
}

// --- the host's side -------------------------------------------------------------------------------
//
// THE HOST DECIDES AND THE SCREEN DRAWS. A press sends `openGift` and nothing else: no amount, no
// date, no claim of its own. This handler reads the merged ledger, asks whyNot, writes the claim in
// ONE FORCED WRITE when the press is allowed, and answers with what landed:
//
//   { type: 'gift', granted, balance, reason, letter }
//
//   granted  AMOUNT when the record that landed holds the claim this press wrote, 0 when the press
//            was refused. Two windows pressing together both see AMOUNT, and both are right: the
//            union holds one claim, so the balance each of them shows has risen by AMOUNT once
//   balance  the balance read after the write, which is what the header settles on
//   reason   null, `claimed` (another window opened it first: the letter is shown, no coins) or
//            `closed` (the calendar has moved past the window since the box was drawn)
//   letter   LETTER, or null when the window is closed, because outside it nothing of the gift
//            is shown
//
// deps: stored() the merged ledger's gift record, record(patch) a forced write that returns the
// merged ledger, balance(), now(), post(msg) to the panel, push(), log(line)
function createHandler(deps) {
  function open() {
    const now = deps.now();
    const before = clean(deps.stored());
    const reason = whyNot(before, now);
    let granted = 0;
    if (!reason) {
      const ledger = deps.record({ gift: claim(before, now) });
      // a union cannot lose the key it was just handed, so this is the claim having landed; asked
      // all the same, because the figure the screen counts up to has to be what the record says
      granted = claimed(ledger && ledger.gift) ? AMOUNT : 0;
      if (!granted && deps.log) deps.log('gift: the claim was written and is not in the ledger that came back');
    }
    deps.post({
      type: 'gift', granted, balance: deps.balance(),
      reason: granted ? null : (reason || 'claimed'),
      letter: reason === 'closed' ? null : LETTER
    });
    try { deps.push(); } catch (e) { if (deps.log) deps.log('gift: push after opening failed: ' + (e && e.message)); }
  }
  return {
    // What the data push carries: whether the header should offer the box, and while it does, the
    // letter inside it. THE LETTER RIDES THE PUSH because the screen lays the stage out at the press,
    // before any answer can have arrived: the box lands in the snow under the letter, so where it lands
    // depends on how tall the letter is. Outside the window, and once this PC has opened it, the push
    // is { waiting: false } and carries nothing of the gift at all
    pushed() {
      return waiting(clean(deps.stored()), deps.now()) ? { waiting: true, letter: LETTER } : { waiting: false };
    },
    open
  };
}

module.exports = {
  ID, AMOUNT, FIRST_DAY, LAST_DAY, EMAIL, MAIL_SUBJECT, LETTER,
  dayKey, inWindow,
  clean, claimed, merge, same, netOf,
  waiting, whyNot, claim, mailto,
  createHandler
};
