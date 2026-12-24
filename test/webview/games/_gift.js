// The Christmas gift of 2026 in the panel: the header's box, the press, the stage and the way back.
//
// The real host answers every press here (extension.js -> gift.js -> the credit ledger), so what
// these modes check is the screen's half of the contract the host's own suite pins from the other
// side (test/gift.test.js, test/host.test.js):
//   - outside the nine days NOTHING of the gift is on the screen, and the heart is the heart
//   - inside them the bubble is the box, says so in words, and fits by the recap's ladder
//   - a press sends { type: 'openGift' } and nothing else, and the header waits for the first coin
//   - what the stage shows is the host's answer: its letter, its amount, its balance
//   - closing gives the bubble back to the heart, and the heart cannot be pressed
//   - reduced motion draws the end at once; a late answer is waited for; a skip lands on the end
//
// THIS SUITE HAS NO WEB ANIMATIONS (minidom), which is the same as a page that has none: the scene
// draws its end state by cancelling, so every check of a picture here is a check of the end state
// and of the timeline's own timers. The motion itself is the mockup's and is seen in a browser.
'use strict';

const at = (y, mo, d, hr, mi) => new Date(y, mo - 1, d, hr || 0, mi || 0).getTime();
const EVE = at(2026, 12, 24, 9);
const LAST = at(2027, 1, 1, 23, 30);
const AFTER = at(2027, 1, 2, 0, 30);
const AMOUNT = 122500;
const fmt = (n) => Math.round(n).toLocaleString('en-US');

// the heart, attribute for attribute, as _recap.js pins it and for its reason: a baseline from
// outside the page under test
const HEART = 'BUTTON aria-hidden="true" class="bubble" disabled="" id="bubble" type="button" '
  + '>> <svg viewbox="0 0 24 24" fill="#e8895a">'
  + '<path d="M12 21s-8-5-8-11a4 4 0 018-1 4 4 0 018 1c0 6-8 11-8 11z"></path></svg>';
const print = (b) => !b ? '(none)' : b.tagName + ' '
  + Object.keys(b.attrs).sort().map((k) => k + '=' + JSON.stringify(b.attrs[k])).join(' ')
  + ' >> ' + b.innerHTML.replace(/\s+/g, ' ').trim();

module.exports = {
  id: 'gift',
  modes: ['gift-none', 'gift-open', 'gift-reduce', 'gift-skip', 'gift-late', 'gift-stuck', 'gift-claimed', 'gift-ends'],
  giftAt: {
    'gift-open': EVE, 'gift-reduce': EVE, 'gift-skip': EVE, 'gift-late': EVE, 'gift-stuck': EVE, 'gift-claimed': EVE,
    'gift-ends': LAST
  },

  run: function (h, MODE) {
    const { ok, advance, $, doc } = h;
    const bubble = () => $('bubble');
    const cls = (e, c) => !!e && e.classList.contains(c);
    const stage = () => doc.querySelector('.gx');
    const card = () => bubble().closest('.card');
    const gift = require(h.path.join(h.EXT, 'gift.js'));
    const claimOf = () => ((h.gs.data.creditLedgerV1 || {}).gift || null);
    const startBal = fmt(h.START);
    const paidBal = fmt(h.START + AMOUNT);
    advance(50);

    // --- outside the window: the header is the header it has always been ----------------------
    if (MODE === 'gift-none') {
      ok('outside the window: the bubble is the pinned heart', print(bubble()) === HEART, print(bubble()));
      ok('outside the window: no stage in the page', !stage());
      bubble().click(); advance(50);
      ok('outside the window: a press of the heart sends nothing', h.sent('openGift').length === 0);
      // and the day after New Year's Day, read on a push, is the same
      h.ext._test.setGiftClock(() => AFTER);
      h.hostSend({ type: 'ready' }); advance(50);
      ok('after New Year\'s Day: still the pinned heart', print(bubble()) === HEART, print(bubble()));
      ok('and nothing was claimed', claimOf() === null);
      return;
    }

    // --- the box in the header ----------------------------------------------------------------
    const b = bubble();
    ok('the bubble is the box', cls(b, 'gift') && cls(b, 'say'), 'class=' + b.className);
    ok('it is a control', b.disabled === false && b.getAttribute('aria-hidden') === null);
    ok('it says so in words', /Open your gift!/.test(b.textContent) && /Open gift/.test(b.textContent), b.textContent);
    ok('the words are its name: no label on top of them', b.getAttribute('aria-label') === null && b.getAttribute('title') === null);
    ok('the glyph is the pixel box', !!b.querySelector('svg.gg'), b.innerHTML.slice(0, 60));
    if (MODE === 'gift-reduce') ok('reduced motion: no pop', !cls(b, 'pop'), 'class=' + b.className);
    else ok('arrival: one pop', cls(b, 'pop'), 'class=' + b.className);
    ok('nothing of the stage before a press', !stage());

    if (MODE === 'gift-open') ladder(h, b);
    if (MODE === 'gift-ends') return ends(h);

    // a window that is not this one opened it first
    if (MODE === 'gift-claimed') h.gs.data.creditLedgerV1 = Object.assign({}, h.gs.data.creditLedgerV1, { gift: { [gift.ID]: 1 } });
    if (MODE === 'gift-late') h.hostDelay = 1500;
    if (MODE === 'gift-stuck') h.hostDelay = 5150;   // the answer lands inside the give-up's fade

    // --- the press --------------------------------------------------------------------------------
    const before = h.hdrBal();
    ok('the header shows the starting balance', before === startBal, before);
    h.mouseClick(b);
    advance(5);
    const sent = h.sent('openGift');
    ok('the press sends one message', sent.length === 1, JSON.stringify(sent));
    ok('and it carries nothing but its type', sent[0] && Object.keys(sent[0]).join() === 'type', JSON.stringify(sent[0]));
    ok('the stage is a layer of the card', !!stage() && stage().parentNode === card());
    ok('the header is lifted over it', cls(card(), 'gx-up'));
    ok('the box has left the bubble', cls(b, 'gx-gone'));
    ok('the letter is the host\'s, line by line',
      gift.LETTER.lines.every((ln) => doc.querySelector('.gx-letter').textContent.indexOf(ln.text || ln.after) >= 0),
      doc.querySelector('.gx-letter').textContent);
    ok('the address is a control and reads as itself', !!doc.querySelector('.gx-mail')
      && doc.querySelector('.gx-mail').textContent === gift.EMAIL);

    if (MODE === 'gift-reduce') return reduce(h, before);
    if (MODE === 'gift-skip') return skip(h);
    if (MODE === 'gift-late') return late(h);
    if (MODE === 'gift-stuck') return stuck(h);
    if (MODE === 'gift-claimed') return claimed(h);

    // --- gift-open: the timeline, run on its own timers ---------------------------------------
    ok('the first second is the closed box', cls(stage(), 'on') && cls(stage(), 'shut'), stage().className);
    ok('the claim is in the ledger at once', JSON.stringify(claimOf()) === JSON.stringify({ [gift.ID]: 1 }));
    ok('the header waits for the first coin', h.hdrBal() === before, h.hdrBal());
    advance(1000);
    ok('at the end of the wobble the box opens', !cls(stage(), 'shut'), stage().className);
    ok('the amount is the host\'s', doc.querySelector('.gx-amt').textContent === '+' + fmt(AMOUNT),
      doc.querySelector('.gx-amt').textContent);
    ok('still the old balance before the first coin lands', h.hdrBal() === before, h.hdrBal());
    advance(560);   // 1,565: the count has started, and the receipt is up
    const chip = doc.querySelector('.head .gx-chip');
    ok('the receipt sits in the header', !!chip && chip.textContent === '+' + fmt(AMOUNT), chip ? chip.textContent : 'none');
    advance(1100);  // 2,665: everything has stopped
    ok('the header counted up to the host\'s balance', h.hdrBal() === paidBal, h.hdrBal());
    ok('and that is what the ledger holds', h.ledgerBalance() === h.START + AMOUNT, String(h.ledgerBalance()));
    ok('the keyboard is on the close button', cls(doc.activeElement, 'gx-x'), String(doc.activeElement && doc.activeElement.className));
    doc.querySelector('.gx-mail').click(); advance(5);
    const mail = h.sent('giftMail');
    ok('the address asks the host for a draft, and names nothing', mail.length === 1 && Object.keys(mail[0]).join() === 'type', JSON.stringify(mail));
    ok('the stage is still up after the address', !!stage() && cls(stage(), 'on'));
    // outside the card closes it, like the sheets
    doc.querySelector('.gx-dim').click(); advance(200);
    closedToHeart(h, true);
    bubble().click(); advance(50);
    ok('the letter cannot be opened again', h.sent('openGift').length === 1, String(h.sent('openGift').length));
    ok('no error on the page', h.errors.length === 0, h.errors.map(String).join(' | '));

    // the ladder, the recap's own: stub the boxes so nothing fits, then let everything fit again
    function ladder(hh, bb) {
      const tog = bb.closest('.head').querySelector('.hactions');
      const realB = bb.getBoundingClientRect, realT = tog.getBoundingClientRect;
      bb.getBoundingClientRect = () => ({ left: 30, right: 200, top: 0, bottom: 20, width: 170, height: 20 });
      tog.getBoundingClientRect = () => ({ left: 150, right: 170, top: 0, bottom: 20, width: 20, height: 20 });
      bb.classList.remove('pop');
      bb.dispatchEvent(makeEvent('animationend', { animationName: 'bubPop' }));
      ok('narrow: the box alone', cls(bb, 'fit2'), 'class=' + bb.className);
      ok('narrow: and then it is named, its name also its tooltip',
        bb.getAttribute('aria-label') === 'Open your gift!' && bb.getAttribute('title') === 'Open your gift!');
      ok('the pop\'s end wiggles the box once', cls(bb.querySelector('.gg'), 'wig'));
      bb.querySelector('.gg').dispatchEvent(makeEvent('animationend', { animationName: 'gWig' }));
      ok('and the wiggle is over when it ends', !cls(bb.querySelector('.gg'), 'wig'));
      tog.getBoundingClientRect = () => ({ left: 400, right: 420, top: 0, bottom: 20, width: 20, height: 20 });
      bb.dispatchEvent(makeEvent('animationend', { animationName: 'bubPop' }));
      ok('wide again: the long line and no label', !cls(bb, 'fit1') && !cls(bb, 'fit2') && bb.getAttribute('aria-label') === null);
      bb.getBoundingClientRect = realB; tog.getBoundingClientRect = realT;
    }

    // reduced motion: the end at once, the balance at once, the receipt still for a moment
    function reduce(hh, was) {
      ok('reduced: the end is drawn when the answer is in', cls(stage(), 'on') && !cls(stage(), 'shut'), stage().className);
      ok('reduced: the balance is the host\'s at once', hh.hdrBal() === paidBal, hh.hdrBal() + ' was ' + was);
      ok('reduced: the receipt is shown, still', !!doc.querySelector('.head .gx-chip'));
      advance(1500);
      ok('reduced: and gone after its hold', !doc.querySelector('.head .gx-chip'));
      doc.dispatchKey('Escape'); advance(5);
      closedToHeart(hh, false);
    }

    // a press while it plays: the end at once, then Esc closes
    function skip(hh) {
      advance(300);
      ok('playing: the box is still closed', cls(stage(), 'shut'));
      doc.dispatchKey('Escape'); advance(5);
      ok('skip: the end at once', !cls(stage(), 'shut') && cls(stage(), 'on'), stage().className);
      ok('skip: the balance lands', hh.hdrBal() === paidBal, hh.hdrBal());
      ok('skip: the receipt is shown, still', !!doc.querySelector('.head .gx-chip'));
      ok('skip: the keyboard is on the close button', cls(doc.activeElement, 'gx-x'));
      advance(100);   // past a frame or six: an "at once" that started a count from the old figure shows here
      ok('skip: and it stays landed, no count from the old figure', hh.hdrBal() === paidBal, hh.hdrBal());
      doc.dispatchKey('Escape'); advance(200);
      closedToHeart(hh, true);
    }

    // the answer comes after the first wobble: the box waits, then opens at a wobble's end
    function late(hh) {
      advance(1200);
      ok('late: the box stays closed past the first wobble', cls(stage(), 'shut'), stage().className);
      ok('late: and the header is held', hh.hdrBal() === startBal, hh.hdrBal());
      advance(700);
      ok('late: it opens once the answer is in', !cls(stage(), 'shut'), stage().className);
      advance(3000);
      ok('late: and the balance is the host\'s', hh.hdrBal() === paidBal, hh.hdrBal());
    }

    // A host silent past NO_REPLY_MS: the reader gives up, and the answer arrives during the fade.
    // The fade must still finish (it once froze the stage for good, Esc and the close button dead)
    function stuck(hh) {
      stage().animate = function () { return { cancel() {}, finished: null }; };   // so close() fades
      advance(300);
      doc.querySelector('.gx-dim').click();   // a skip before the answer: waits for it
      advance(4800);                          // ~5,105: past NO_REPLY_MS, still no answer
      ok('stuck: still waiting', cls(stage(), 'on') && cls(stage(), 'shut'), stage().className);
      doc.querySelector('.gx-dim').click();   // the same press now gives up: the fade starts
      advance(300);                           // the answer lands at 5,150, inside the 180ms fade
      ok('stuck: the late answer is paid all the same', JSON.stringify(claimOf()) === JSON.stringify({ [gift.ID]: 1 }));
      ok('stuck: the header takes the host\'s balance', hh.hdrBal() === paidBal, hh.hdrBal());
      ok('stuck: the fade finished and the stage is down', !cls(stage(), 'on'), stage().className);
      ok('stuck: the bubble is back', !cls(bubble(), 'gx-gone'), 'class=' + bubble().className);
      ok('no error on the page', hh.errors.length === 0, hh.errors.map(String).join(' | '));
    }

    // another window opened it first: the letter, and no coins, no receipt, no count
    function claimed(hh) {
      advance(3000);
      ok('claimed: the letter is shown', cls(stage(), 'on') && !cls(stage(), 'shut'));
      ok('claimed: without the amount', cls(stage(), 'nocoin') && doc.querySelector('.gx-amt').textContent === '');
      ok('claimed: no receipt', !doc.querySelector('.head .gx-chip'));
      ok('claimed: the header is the host\'s balance, paid once', hh.hdrBal() === paidBal, hh.hdrBal());
      ok('claimed: and once is what the ledger holds', hh.ledgerBalance() === hh.START + AMOUNT, String(hh.ledgerBalance()));
      doc.querySelector('.gx-x').click(); advance(200);
      closedToHeart(hh, true);
    }

    // the last evening: the box goes by itself on the push after midnight, and a press on a box
    // drawn before midnight is the host's to refuse
    function ends(hh) {
      hh.ext._test.setGiftClock(() => AFTER);
      bubble().click(); advance(5);
      ok('after midnight: the press is sent', hh.sent('openGift').length === 1);
      advance(400);
      ok('after midnight: the host refused it, and the stage is gone', !stage() || !cls(stage(), 'on'));
      ok('after midnight: nothing was claimed', claimOf() === null);
      ok('after midnight: the header did not move', hh.hdrBal() === startBal, hh.hdrBal());
      const bb = bubble();
      ok('after midnight: the bubble is the heart again', !cls(bb, 'gift') && bb.disabled === true, 'class=' + bb.className);
      ok('no error on the page', hh.errors.length === 0, hh.errors.map(String).join(' | '));
    }

    function closedToHeart(hh, pops) {
      ok('closed: the stage is down', !cls(stage(), 'on') && !cls(card(), 'gx-up'), stage().className);
      ok('closed: the card is its own height again', !card().style.minHeight, String(card().style.minHeight));
      const bb = bubble();
      ok('closed: the bubble is the heart', !cls(bb, 'gift') && !cls(bb, 'gx-gone') && bb.disabled === true
        && bb.getAttribute('aria-hidden') === 'true', 'class=' + bb.className);
      if (pops) ok('closed: and the heart comes back with one pop', cls(bb, 'pop'), 'class=' + bb.className);
      else ok('closed: without motion, no pop', !cls(bb, 'pop'), 'class=' + bb.className);
      bb.classList.remove('pop');
      ok('closed: the heart is the pinned markup', print(bb) === HEART, print(bb));
      ok('closed: the box is no longer offered', hh.sent('openGift').length === 1);
    }
  }
};

const { makeEvent } = require('../minidom');
