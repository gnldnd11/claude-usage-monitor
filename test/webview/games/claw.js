// The claw machine, end to end (docs/claw-mockup/spec.md). Every press is the host's own: a catch, a
// slip and a drop are made by searching the engine for a seed that gives them on the doll the screen
// is aiming at, never by faking a reply, so what the screen is checked against is what the host
// really decided.
//
// THE CLAIM THIS FILE EXISTS FOR is 12-1: the answer arrives before the claw moves, and the claw is
// not allowed to say it early. Every frame up to 720ms is the same picture for all three outcomes,
// and a catch and a drop stay the same picture until 1,268. That is measured as PICTURES and not as
// styles, because the two are not the same thing here: a slipping doll rides the claw on a 120ms
// transition and a caught one on a 360ms one, at the same speed, and those are one picture until
// the moment the slip lets go. So the frames below are where each moving part IS at each
// millisecond, worked out from the transitions the screen wrote (see `track`), and compared.
//
// The rest is the screen's own promises: the brick lay and the glow, the aim (by pointer and by
// keyboard), the line's price, the one Sell that sells the whole bag, the empty machine, the restock
// clock in the heading, and the replies nobody asked for, drawn where they stand.
'use strict';

module.exports = {
  id: 'claw',
  modes: ['claw', 'claw-reduce', 'claw-poor'],
  // a grab is 1,000, so the default purse is one press. 999 is the purse that cannot press at all
  start: { claw: 20000, 'claw-reduce': 20000, 'claw-poor': 999 },

  run: function (h, MODE) {
    const { ok, advance, doc, $, openGame, openList, rowFor, ledgerBalance, hdrBal, active,
      activeName, errors, ext, EXT, path, gs, credits } = h;

    const engine = require(path.join(EXT, 'claw.js'));
    const R = MODE === 'claw-reduce';
    const sent = h.sent('claw');
    const money = (n) => Math.round(n).toLocaleString('en-US');
    const text = (id) => { const e = $(id); return e ? e.textContent : ''; };

    // --- the glass, written here as the independent copy of the spec's 4-2 -------------------
    const G = { LEFT: 40, DOLL_W: 34.4, P_MAX: 28, TOP: [56, 72, 88], CART_HALF: 15, CHUTE_RIG: 4, COLS: 4 };
    function layFor(W) {
      const A = W - (G.LEFT + 2), p = Math.min(G.P_MAX, (A - G.DOLL_W) / 3.5);
      return { W, p, x0: G.LEFT + (A - (3.5 * p + G.DOLL_W)) / 2 };
    }
    const rowOf = (s) => Math.floor(s / G.COLS);
    const leftAt = (L, s) => Math.round(L.x0 + (s % G.COLS + (rowOf(s) === 1 ? 0.5 : 0)) * L.p);
    const midAt = (L, s) => leftAt(L, s) + G.DOLL_W / 2;
    const rigAt = (L, s) => Math.round(midAt(L, s) - G.CART_HALF);
    const zAt = (s) => 10 + rowOf(s) * 10 + (G.COLS - 1 - s % G.COLS);
    // minidom gives every element a clientWidth of 0, which the screen reads as the widest glass
    let L = layFor(200);

    // --- what the host has, read off the engine and the ledger -------------------------------
    const week = () => engine.weekOf(Date.now());
    const rowAt = (s) => engine.layoutOf(week())[s];
    const kindAt = (s) => engine.KINDS[rowAt(s)];
    const ledgerNow = () => credits.normalizeLedger(gs.data.creditLedgerV1);
    const recNow = () => engine.load(ledgerNow().claw);
    const pulledNow = () => engine.pulledIn(recNow(), week());

    // The host's next press, by seed: the first seed that gives `want` on the doll at `slot`
    function pin(slot, want, tag) {
      const row = rowAt(slot);
      for (let i = 0; i < 200000; i++) {
        const seed = tag + i;
        if (engine.resultOf(seed, row) === want) { ext._test.setSeeds('claw', () => seed); return seed; }
      }
      throw new Error('no claw seed for ' + want + ' at ' + slot);
    }
    // Another window's write: a later record under another writer's name, then a push, which is
    // how a write that did not come from this window reaches the host (games/claw/host.js, onPush)
    function otherWindow(change, wait) {
      const cur = recNow();
      gs.data.creditLedgerV1.claw = Object.assign(engine.save(cur),
        { by: 'ffffffffffffffff', moves: cur.moves + 1, week: week() }, change(cur));
      h.hostSend({ type: 'ready' });
      advance(wait == null ? 20 : wait);
    }

    // --- the screen, read ----------------------------------------------------------------------
    const slotEls = () => doc.querySelectorAll('#cwPile .cw-slot');
    const slotEl = (s) => doc.querySelector('#cwPile .cw-slot[data-slot="' + s + '"]');
    const dollEl = (s) => doc.querySelector('#cwPile .cw-doll[data-slot="' + s + '"]');
    const onPile = () => slotEls().map((e) => Number(e.getAttribute('data-slot')));
    const checked = () => doc.querySelectorAll('#cwPile .cw-doll[aria-checked="true"]');
    const aimed = () => { const c = checked(); return c.length === 1 ? Number(c[0].getAttribute('data-slot')) : -1; };
    const chip = () => { const c = doc.querySelector('#cwLine .bj-chip'); return c ? c.className + ' ' + c.textContent : 'none'; };
    const potIs = (price, dim) => {
      const p = doc.querySelector('#cwLine .hl-pot' + (dim ? '.preview' : ':not(.preview)') + ' b');
      return !!p && p.textContent === money(price);
    };
    const stacks = () => doc.querySelectorAll('#cwHeap .cw-stack');
    const num = (re, s) => { const m = re.exec(s || ''); return m ? Number(m[1]) : null; };
    const rigX = () => num(/translateX\((-?[0-9.]+)px\)/, $('cwRig').style.transform);
    const said = () => $('cwLive').textContent;
    const plays = () => sent.filter((m) => m.op === 'play');

    // The restock in the heading's words, as an independent copy of the spec's section 6 table.
    // The page drew a moment before this reads the clock, so its figure is this one or one more
    // minute; both are accepted and nothing else is
    function restockWords(ms) {
      const mins = Math.ceil(ms / 60000), d = Math.floor(mins / 1440), hr = Math.floor(mins % 1440 / 60), m = mins % 60;
      const u = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
      if (d > 0) return { short: d + 'd ' + hr + 'h', long: u(d, 'day') + (hr ? ' ' + u(hr, 'hour') : '') };
      if (hr > 0) return { short: hr + 'h ' + m + 'm', long: u(hr, 'hour') + (m ? ' ' + u(m, 'minute') : '') };
      return { short: m + 'm', long: u(m, 'minute') };
    }
    const restockNow = () => {
      const left = engine.restockAt(week()) - h.pageNow();
      return [restockWords(left), restockWords(left + 60000)];
    };

    // WHERE A MOVING PART IS, from the transitions the screen wrote. `read` gives the target the
    // style names, the transition's length and its curve; the tracker keeps the segment it is on
    // and answers the position at `t`. Linear and the CSS ease-in curve are the only two this screen
    // writes (12: the claw moves at one speed and everything that falls accelerates)
    function easeIn(k) {
      // cubic-bezier(.42, 0, 1, 1): find u with x(u) = k, answer y(u)
      let lo = 0, hi = 1;
      for (let i = 0; i < 40; i++) {
        const u = (lo + hi) / 2, x = 3 * (1 - u) * (1 - u) * u * 0.42 + 3 * (1 - u) * u * u + u * u * u;
        if (x < k) lo = u; else hi = u;
      }
      const u = (lo + hi) / 2;
      return 3 * (1 - u) * u * u + u * u * u;
    }
    function track(read) {
      let seg = null, key = null;
      const at = (s, t) => {
        if (t < s.t0 + s.delay) return s.from;
        if (!s.ms || t >= s.t0 + s.delay + s.ms) return s.to;
        const k = (t - s.t0 - s.delay) / s.ms;
        return s.from + (s.to - s.from) * (s.ease === 'linear' ? k : easeIn(k));
      };
      return (t) => {
        const r = read();
        const k = r.v + '|' + r.ms + '|' + r.ease + '|' + r.delay;
        if (k !== key) { seg = { from: seg ? at(seg, t) : r.v, to: r.v, t0: t, ms: r.ms, ease: r.ease, delay: r.delay || 0 }; key = k; }
        return Math.round(at(seg, t) * 1000) / 1000;
      };
    }
    const transOf = (style, prop) => {
      const m = new RegExp(prop + ' (\\d+)ms ([a-z-]+)(?: (\\d+)ms)?').exec(style.transition || '');
      return m ? { ms: Number(m[1]), ease: m[2], delay: Number(m[3] || 0) } : { ms: 0, ease: '', delay: 0 };
    };
    const reader = (elOf, re, i) => () => {
      const e = elOf();
      if (!e) return { v: NaN, ms: 0, ease: 'gone' };
      const m = re.exec(e.style.transform || '');
      return Object.assign({ v: m ? Number(m[i]) : 0 }, transOf(e.style, 'transform'));
    };

    // One press, watched a millisecond at a time from the moment its reply lands. `at` runs a step
    // of the caller's own at a given millisecond
    function pressWatch(slot, ms, at) {
      const tr = {
        rig: track(reader(() => $('cwRig'), /translateX\((-?[0-9.]+)px\)/, 1)),
        drop: track(reader(() => $('cwDrop'), /translateY\((-?[0-9.]+)px\)/, 1)),
        x: track(reader(() => slotEl(slot), /translate\((-?[0-9.]+)px,\s*(-?[0-9.]+)px\)/, 1)),
        y: track(reader(() => slotEl(slot), /translate\((-?[0-9.]+)px,\s*(-?[0-9.]+)px\)/, 2)),
        // the drop's fade is a transition with a delay, so it is a picture to work out like the rest
        fade: track(() => {
          const e = slotEl(slot);
          if (!e) return { v: NaN, ms: 0, ease: 'gone', delay: 0 };
          const o = e.style.opacity;
          return Object.assign({ v: o == null || o === '' ? 1 : Number(o) }, transOf(e.style, 'opacity'));
        })
      };
      const frame = (t) => {
        const c = $('cwClaw'), s = slotEl(slot);
        return [tr.rig(t), tr.drop(t), (c.classList.contains('shut') ? 'shut' : 'open'),
          tr.x(t), tr.y(t), tr.fade(t), s ? 'on' : 'gone', $('cwLine').textContent, chip()].join(' | ');
      };
      // `raw` is what the doll's own style said at each millisecond, for the targets the falls aim at
      const out = { frames: {}, raw: {}, chip: null, grab: null, bag: null, bal: null, pop: false, busy: true };
      const bag0 = stacks().length, bal0 = hdrBal();
      frame(-2);
      $('cwGrab').click();
      advance(2);
      for (let t = 0; t <= ms; t++) {
        if (at && at[t]) at[t]();
        out.frames[t] = frame(t);
        const e = slotEl(slot);
        out.raw[t] = e ? { to: (/translate\((-?[0-9.]+)px,\s*(-?[0-9.]+)px\)/.exec(e.style.transform || '') || []).slice(1).map(Number),
          trans: e.style.transition || '' } : null;
        if (out.chip == null && doc.querySelector('#cwLine .bj-chip')) out.chip = t;
        if (out.grab == null && !$('cwGrab').disabled) out.grab = t;
        if (out.bag == null && stacks().length !== bag0) {
          out.bag = t;
          out.pop = !!doc.querySelector('#cwHeap .cw-stack.pop');
        }
        if (out.bal == null && hdrBal() !== bal0) out.bal = t;
        if (t > 0 && t < (out.grab == null ? Infinity : out.grab) && !$('cwGlass').classList.contains('busy')) out.busy = false;
        advance(1);
      }
      out.last = plays()[plays().length - 1];
      return out;
    }

    // --- the way in ------------------------------------------------------------------------------
    openList();
    const row = rowFor('claw');
    ok('the list has a Claw row, and its second line is the price of a grab',
      !!row && (row.closest('.gm-row') || row).textContent.indexOf(money(engine.PLAY) + ' a grab') >= 0,
      row ? (row.closest('.gm-row') || row).textContent.replace(/\s+/g, ' ').trim() : 'no row');
    openGame('claw');
    ok('the row opens the machine and asks the host for it',
      doc.body.classList.contains('game-claw') && $('panel-claw').style.display === ''
      && sent.map((m) => m.op).join() === 'open', h.bodyTabs() + ' ' + sent.map((m) => m.op).join());

    // --- the pile: twelve places, three rows of four, brick-laid (4-2) ---------------------------
    const kinds = engine.layoutOf(week()).map((r) => engine.KINDS[r].kind);
    ok('every place has its doll, in the host’s own layout for this week',
      slotEls().length === engine.SLOTS
      && onPile().every((s, i) => s === i)
      && slotEls().every((e) => kindAt(Number(e.getAttribute('data-slot'))).name + ', sells for '
        + money(kindAt(Number(e.getAttribute('data-slot'))).price) === e.firstElementChild.getAttribute('aria-label')),
      slotEls().length + ' places, first ' + (slotEls()[0] && slotEls()[0].firstElementChild.getAttribute('aria-label')));
    const placed = (Lx) => slotEls().every((e) => {
      const s = Number(e.getAttribute('data-slot'));
      return e.style.left === leftAt(Lx, s) + 'px' && e.style.top === G.TOP[rowOf(s)] + 'px' && Number(e.style.zIndex) === zAt(s);
    });
    ok('each doll stands where the brick lay puts it: the middle row half a step over, the front on top',
      placed(L), slotEls().slice(0, 5).map((e) => e.style.left + ',' + e.style.top + ',' + e.style.zIndex).join(' '));
    ok('and every doll is one size, 34.4 x 32, the sprite at 32 (4-1)',
      slotEls().every((e) => e.firstElementChild.style.width === '34.4px' && e.firstElementChild.style.height === '32px'
        && /url\(/.test(e.firstElementChild.style.backgroundImage || '')),
      slotEls()[0] && (slotEls()[0].firstElementChild.style.width + ' x ' + slotEls()[0].firstElementChild.style.height));
    // which dolls glow is a fact about the two drawings, not a reading of the price (4-3)
    const glowOf = (e) => (e.classList.contains('g2') ? 2 : e.classList.contains('g1') ? 1 : 0);
    ok('the cosmic doll glows once and the rainbow twice, and nothing else glows',
      slotEls().every((e) => glowOf(e) === ({ cosmic: 1, rainbow: 2 }[kinds[Number(e.getAttribute('data-slot'))]] || 0)),
      slotEls().map((e) => kinds[Number(e.getAttribute('data-slot'))] + ':' + glowOf(e)).join(' '));
    const css = doc.querySelector('style').textContent;
    ok('the rainbow’s glow breathes, and stops breathing for reduced motion',
      /\.cw-slot\.g2\{[^}]*animation:cwShine 2400ms/.test(css)
      && /prefers-reduced-motion:reduce\)\{\.cw-slot\.g2\{animation:none;\}/.test(css));
    ok('the pile is a radio group and every doll a radio, so Enter is left for Grab (13)',
      $('cwPile').getAttribute('role') === 'radiogroup' && $('cwGlass').getAttribute('role') === 'group'
      && slotEls().every((e) => e.firstElementChild.getAttribute('role') === 'radio' && e.firstElementChild.localName === 'div'));

    // --- the aim, before anybody has picked (5) ----------------------------------------------------
    function nearestTo(Lx, ref, standing) {
      let best = -1, gap = Infinity, last = -1;
      for (const s of standing) {
        if (kinds[s] === 'rainbow') { last = s; continue; }
        const d = Math.abs(midAt(Lx, s) - ref);
        if (d < gap || (d === gap && rowOf(s) > rowOf(best))) { best = s; gap = d; }
      }
      return best >= 0 ? best : last;
    }
    const first = nearestTo(L, L.W / 2, onPile());
    ok('a first visit aims at the doll nearest the middle of the glass, the front row on a tie, never the rainbow',
      aimed() === first && kinds[first] !== 'rainbow', 'aimed ' + aimed() + ' want ' + first + ' (' + kinds[first] + ')');
    ok('one radio is checked and it is the only one in the tab order',
      checked().length === 1 && doc.querySelectorAll('#cwPile .cw-doll[tabindex="0"]').length === 1
      && dollEl(first).getAttribute('tabindex') === '0');
    ok('the claw hangs over the aimed doll, open, and the cable is up',
      rigX() === rigAt(L, first) && !$('cwClaw').classList.contains('shut') && ($('cwDrop').style.transform || 'none') === 'none',
      rigX() + ' want ' + rigAt(L, first));
    ok('the line under the glass is the aimed doll’s price, dim, and claims nothing',
      potIs(kindAt(first).price, true) && chip() === 'none', $('cwLine').innerHTML.slice(0, 80));
    ok('the glass says how many are left, and the heading’s corner says how long until the restock',
      $('cwGlass').getAttribute('aria-label') === 'Claw machine, ' + engine.SLOTS + ' dolls left'
      && restockNow().some((w) => text('clawSide') === 'Restock ' + w.short
        && $('clawSide').getAttribute('aria-label') === 'Restocks in ' + w.long && $('clawSide').title === 'Restocks in ' + w.long),
      JSON.stringify(text('clawSide')) + ' / ' + $('clawSide').getAttribute('aria-label') + ' want ' + JSON.stringify(restockNow()));

    if (MODE === 'claw-poor') {
      ok('not enough credits: Grab is off, says why, and the note is the floor’s own sentence',
        $('cwGrab').disabled && $('cwGrab').title === 'Not enough credits' && !$('cwNote').hidden
        && text('cwNote') === 'You need ' + money(engine.PLAY) + ' credits to play.', text('cwNote') + ' / ' + $('cwGrab').title);
      const other = onPile().find((s) => s !== first);
      dollEl(other).click(); advance(300);
      ok('but aiming is free: a doll can still be picked, and the line follows it',
        aimed() === other && potIs(kindAt(other).price, true) && rigX() === rigAt(L, other), aimed() + ' want ' + other);
      $('cwGrab').click(); doc.pressKey('Enter', { target: dollEl(other) }); advance(20);
      ok('and neither a click nor Enter sends a press', plays().length === 0, plays().length + ' presses');
      ok('no webview exception in this mode', errors.length === 0, errors.map((e) => e && e.message).join(' | '));
      return;
    }

    ok('Grab is ready, says the price, and names the doll for a screen reader (8)',
      !$('cwGrab').disabled && text('cwGrab') === 'Grab ' + money(engine.PLAY) && $('cwGrab').title === 'Grab (Enter)'
      && $('cwGrab').getAttribute('aria-label') === 'Grab ' + kindAt(first).name + ' for ' + money(engine.PLAY) + ' credits'
      && $('cwNote').hidden, text('cwGrab') + ' / ' + $('cwGrab').getAttribute('aria-label'));
    ok('an empty bag is an empty row: no dolls, no words, no Sell (9-3)',
      stacks().length === 0 && $('cwSell').hidden && $('cwHeap').getAttribute('aria-label') === 'The bag is empty');

    // --- the paytable is the host's rulebook, one row a price, dearest first (11) ----------------
    ok('the paytable is folded away behind the toggle', $('cwPays').hidden && $('cwWhy').getAttribute('aria-expanded') === 'false');
    $('cwWhy').click(); advance(2);
    const prices = [...new Set(engine.KIND_VIEWS.map((k) => k.price))].sort((a, b) => b - a);
    const pays = doc.querySelectorAll('#cwPays .cw-pay');
    ok('opened, it is one row per price, dearest first, with the host’s own odds and every doll named',
      !$('cwPays').hidden && pays.length === prices.length
      && pays.every((p, i) => {
        const at = engine.KIND_VIEWS.filter((k) => k.price === prices[i]);
        return p.querySelector('b').textContent === money(prices[i]) && p.querySelector('em').textContent === at[0].odds
          && p.querySelector('i').getAttribute('aria-label') === at.map((k) => k.name).join(', ');
      }), pays.map((p) => p.textContent + ' [' + p.querySelector('i').getAttribute('aria-label') + ']').join(' / '));
    $('cwWhy').click(); advance(2);

    // --- picking a doll by pointer (5) -----------------------------------------------------------
    // THE DOLL THE THREE PRESSES ARE MADE ON. Not the rainbow (it is the one nothing aims at first)
    // and not the first one, so that picking is a move the claw can be seen to make
    const target = onPile().find((s) => s !== first && kinds[s] !== 'rainbow' && rowOf(s) === 0);
    dollEl(target).click(); advance(2);
    ok('a picked doll: the claw slides over it on the aim’s own 200ms, at the claw’s one speed',
      rigX() === rigAt(L, target) && $('cwRig').style.transition === (R ? 'none' : 'transform 200ms linear'),
      rigX() + ' ' + $('cwRig').style.transition);
    ok('and it is the one checked radio and the one in the tab order, with the focus on it',
      aimed() === target && dollEl(target).getAttribute('tabindex') === '0'
      && doc.querySelectorAll('#cwPile .cw-doll[tabindex="0"]').length === 1 && active() === dollEl(target), activeName());
    ok('the line and Grab follow it', potIs(kindAt(target).price, true)
      && $('cwGrab').getAttribute('aria-label') === 'Grab ' + kindAt(target).name + ' for ' + money(engine.PLAY) + ' credits');
    advance(300);

    // --- the three outcomes, on the same doll ----------------------------------------------------
    const T = R ? null : { slip: { chip: 960, grab: 1040 }, drop: { chip: 1508, grab: 1748 }, win: { chip: 1720, grab: 1960 } };
    const name = kindAt(target).name, price = kindAt(target).price;
    const runs = {};
    for (const want of ['slip', 'drop', 'win']) {
      pin(target, want, 'cw-' + want + '-');
      const before = ledgerBalance();
      // during the catch, a doll is clicked that the claw would NOT go to next: a press in progress
      // takes no aim, so the aim after it is the nearest doll and not this one
      const after = onPile().filter((s) => s !== target);
      const other = after.find((s) => s !== nearestTo(L, rigAt(L, target) + G.CART_HALF, after));
      // (with less motion the press is over in the millisecond its reply lands, so there is no
      // "during" to click in)
      const w = pressWatch(target, 2100, want === 'win' && !R ? { 100: () => dollEl(other).click() } : null);
      w.kept = onPile().indexOf(target) >= 0;
      w.other = other;
      runs[want] = w;
      advance(1500);   // the header's tween lands
      ok(want + ': the press names the place the screen is aiming at', w.last && w.last.slot === target && !('kind' in w.last),
        JSON.stringify(w.last));
      ok(want + ': it costs a grab, whatever it brings up', ledgerBalance() === before - engine.PLAY, before + ' -> ' + ledgerBalance());
      ok(want + ': the result, the buttons and the header land on the spec’s own milliseconds',
        R ? (w.chip <= 0 && w.grab <= 0 && w.bal <= 0)
          : (w.chip === T[want].chip && w.grab === T[want].grab && w.bal === w.chip),
        'chip ' + w.chip + ' grab ' + w.grab + ' header ' + w.bal);
      if (!R) ok(want + ': and the glass is locked for the whole of it', w.busy);
      const said0 = { win: 'Caught ' + name + '. It is in your bag.', slip: name + ' slipped out of the claw.',
        drop: 'Dropped ' + name + ' on the way to the chute.' }[want];
      ok(want + ': read out once it is known', said() === said0, JSON.stringify(said()));
      ok(want + ': the header is the ledger’s balance', hdrBal() === money(ledgerBalance()), hdrBal() + ' vs ' + money(ledgerBalance()));
    }
    const sl = runs.slip, dr = runs.drop, wi = runs.win;

    // THE CLAIM THIS FILE EXISTS FOR (12-1)
    const differ = (a, b, from, to) => { for (let t = from; t < to; t++) if (a.frames[t] !== b.frames[t]) return t; return -1; };
    if (!R) {
      const early = Math.max(differ(sl, wi, 0, 720), differ(dr, wi, 0, 720), differ(sl, dr, 0, 720));
      ok('up to 720ms a slip, a drop and a catch are the same picture, on every frame',
        early < 0, early < 0 ? '' : early + 'ms: ' + sl.frames[early] + ' // ' + wi.frames[early]);
      const mid = differ(dr, wi, 0, 1268);
      ok('and up to 1,268 a drop and a catch are still the same picture',
        mid < 0, mid < 0 ? '' : mid + 'ms: ' + dr.frames[mid] + ' // ' + wi.frames[mid]);
      // ...and the comparison can fail: each one comes apart at its own moment and not before. At
      // 720 itself the slipping doll is still where the claw has it, and the first frame it is
      // anywhere else is the next one; the same for the drop at 1,268
      ok('a slip comes apart from a catch in the millisecond after 720, and a drop after 1,268',
        differ(sl, wi, 0, 2100) === 721 && differ(dr, wi, 0, 2100) === 1269,
        'slip ' + differ(sl, wi, 0, 2100) + ', drop ' + differ(dr, wi, 0, 2100));
      // WHERE EACH FALL ENDS (12, 12-2): a slip lands back on its own place at 880; a drop goes
      // straight down 32px from the 70% mark and fades over its last 80ms only; a catch falls 110px
      // into the chute from over it. dy is how far the doll was lifted, dx the way to the chute
      const dy = G.TOP[rowOf(target)] - 18, dx = G.CHUTE_RIG - rigAt(L, target);
      const near = (a, b) => Math.abs(a - b) < 1e-6;
      const frame5 = (w, t) => Number(w.frames[t].split(' | ')[5]);
      const frame4 = (w, t) => Number(w.frames[t].split(' | ')[4]);
      const dRaw = dr.raw[1300], wRaw = wi.raw[1500];
      ok('the falls: a slip back on its place at 880, a drop 32px down fading in its last 80ms, a catch 110px into the chute',
        frame4(sl, 879) < 0 && frame4(sl, 880) === 0
        && near(dRaw.to[0], dx * 0.7) && near(dRaw.to[1], -dy + 32) && /opacity 80ms linear 160ms/.test(dRaw.trans)
        && frame5(dr, 1428) === 1 && frame5(dr, 1468) === 0.5 && frame5(dr, 1507) < 0.02
        && near(wRaw.to[0], dx) && near(wRaw.to[1], -dy + 110) && /ease-in/.test(wRaw.trans),
        [frame4(sl, 879), frame4(sl, 880), JSON.stringify(dRaw), frame5(dr, 1428), frame5(dr, 1468), frame5(dr, 1507), JSON.stringify(wRaw)].join(' / '));
      // the claw went down to the doll's own row: the cable's depth is the row's top less the lift
      const deepest = Math.max(...Object.keys(wi.frames).map((t) => Number(wi.frames[t].split(' | ')[1])));
      ok('the claw goes down to its doll, whose top edge then rides up to 18', deepest === G.TOP[rowOf(target)] - 18,
        deepest + ' want ' + (G.TOP[rowOf(target)] - 18));
    }
    ok('a slip and a drop leave the doll on its place, and a catch empties it',
      sl.kept && dr.kept && !wi.kept, [sl.kept, dr.kept, wi.kept].join('/'));
    // the chip pops on its own moment; with less motion the press is drawn at rest in that same
    // millisecond, so there it is already standing still
    const chipRe = (cls, word) => new RegExp('bj-chip ' + cls + (R ? ' still' : '') + ' ' + word + '$');
    ok('the chips: Slipped and Dropped lose, a plain doll’s catch wins',
      chipRe('lose', 'Slipped').test(sl.frames[sl.chip]) && chipRe('lose', 'Dropped').test(dr.frames[dr.chip])
      && chipRe('win', 'Caught').test(wi.frames[wi.chip]),
      [sl.frames[sl.chip], dr.frames[dr.chip], wi.frames[wi.chip]].map((f) => f.split(' | ')[8]).join(' / '));
    ok('the catch lands in the bag on the chip’s own millisecond, and pops there',
      wi.bag === wi.chip && (R ? !wi.pop : wi.pop), 'bag ' + wi.bag + ' chip ' + wi.chip + ' pop ' + wi.pop);
    ok('and once it is over the chip stands still and the line is the catch’s price, full',
      /bj-chip win still Caught/.test(chip()) && potIs(price, false), chip());
    if (!R) ok('the click made during the press took no aim', aimed() !== wi.other, 'aimed ' + aimed() + ', clicked ' + wi.other);

    // --- after a catch: the place is empty and the claw is over the next doll (5, 12) ------------
    const next = nearestTo(L, rigAt(L, target) + G.CART_HALF, onPile());
    ok('the caught doll’s place is empty and nothing else moved',
      onPile().length === engine.SLOTS - 1 && onPile().indexOf(target) < 0 && placed(L));
    ok('the claw is over the doll nearest the place it emptied, and that doll is aimed',
      aimed() === next && rigX() === rigAt(L, next), 'aimed ' + aimed() + ' want ' + next + ', rig ' + rigX());
    ok('the glass counts one fewer', $('cwGlass').getAttribute('aria-label') === 'Claw machine, ' + (engine.SLOTS - 1) + ' dolls left');
    ok('the bag shows the doll and Sell offers its price',
      stacks().length === 1 && $('cwHeap').getAttribute('aria-label') === 'In the bag: 1 ' + name
      && !$('cwSell').hidden && text('cwSell') === 'Sell ' + money(price)
      && $('cwSell').getAttribute('aria-label') === 'Sell the bag for ' + money(price) + ' credits',
      $('cwHeap').getAttribute('aria-label') + ' / ' + text('cwSell'));

    // --- the keyboard (13): arrows, Home, End and Space move the aim; Enter is Grab --------------
    const order = onPile().slice().sort((a, b) => (leftAt(L, a) - leftAt(L, b)) || (rowOf(b) - rowOf(a)));
    dollEl(aimed()).focus();
    let at = order.indexOf(aimed());
    const steps = [['ArrowRight', 1], ['ArrowDown', 1], ['ArrowLeft', -1], ['ArrowUp', -1]];
    let keysOk = true, why = '';
    for (const [key, d] of steps) {
      doc.pressKey(key); advance(2);
      at = (at + d + order.length) % order.length;
      if (aimed() !== order[at] || active() !== dollEl(order[at])) { keysOk = false; why = key + ' -> ' + aimed() + ' want ' + order[at]; break; }
    }
    ok('the arrows walk the pile left to right, the front row first where two share an x, and the focus goes with the aim',
      keysOk, why);
    doc.pressKey('End'); advance(2);
    const atEnd = aimed();
    doc.pressKey('Home'); advance(2);
    ok('Home and End go to either end of that order', atEnd === order[order.length - 1] && aimed() === order[0],
      atEnd + ' / ' + aimed() + ' want ' + order[order.length - 1] + ' / ' + order[0]);
    // the second catch is of another kind, so the bag holds two and the sale sells both
    const second = order.find((s) => kinds[s] !== kinds[target]);
    dollEl(second).click(); advance(300);
    doc.pressKey(' '); advance(2);
    ok('Space keeps the doll the focus is on', aimed() === second && active() === dollEl(second), aimed() + ' want ' + second);
    pin(second, 'win', 'cw-key-');
    const pressesBefore = plays().length;
    doc.pressKey('Enter'); advance(2200);
    advance(1500);   // the header's tween lands, so the sale below starts from a figure at rest
    ok('Enter on a doll is Grab, on that doll', plays().length === pressesBefore + 1 && plays()[plays().length - 1].slot === second,
      JSON.stringify(plays().slice(-1)));
    ok('and a reader who was in the pile gets the pile back, on the doll now aimed at',
      !!active() && active() === dollEl(aimed()) && aimed() >= 0, activeName());

    // --- the bag holds two kinds; one Sell sells the whole of it (9-2) ---------------------------
    const bagKinds = [kindAt(target), kindAt(second)].sort((a, b) => b.price - a.price || engine.kindRow(b.kind) - engine.kindRow(a.kind));
    const worth = bagKinds.reduce((n, k) => n + k.price, 0);
    ok('the bag is read dearest first, and Sell is the whole of it at the host’s own total',
      stacks().length === 2 && $('cwHeap').getAttribute('aria-label') === 'In the bag: ' + bagKinds.map((k) => '1 ' + k.name).join(', ')
      && text('cwSell') === 'Sell ' + money(worth), $('cwHeap').getAttribute('aria-label') + ' / ' + text('cwSell'));
    const sellsBefore = sent.filter((m) => m.op === 'sell').length;
    const balBefore = ledgerBalance(), hdrBefore = hdrBal();
    $('cwSell').click(); advance(2);
    const sale = sent.filter((m) => m.op === 'sell');
    ok('one press of Sell is ONE message, and it names no kind: the whole bag',
      sale.length === sellsBefore + 1 && !('kind' in sale[sale.length - 1]), JSON.stringify(sale.slice(-1)));
    let emptied = null, hdrMoved = null;
    for (let t = 0; t <= 400; t++) {
      if (emptied == null && stacks().length === 0) emptied = t;
      if (hdrMoved == null && hdrBal() !== hdrBefore) hdrMoved = t;
      advance(1);
    }
    advance(1500);
    ok('the piles leave first and the row empties at 240, with the header landing then and not before',
      R ? (emptied <= 0 && hdrMoved <= 0) : (emptied === 240 && hdrMoved === 240), 'emptied ' + emptied + ' header ' + hdrMoved);
    ok('the sale paid the bag’s worth once, into the ledger', ledgerBalance() === balBefore + worth && hdrBal() === money(ledgerBalance()),
      balBefore + ' -> ' + ledgerBalance() + ' (' + worth + ')');
    ok('and the row is empty: no words, no Sell', $('cwSell').hidden && $('cwHeap').getAttribute('aria-label') === 'The bag is empty');

    // --- a refusal is drawn as it stands (12-3, 3) -----------------------------------------------
    const pileBefore = $('cwPile').innerHTML;
    h.hostSend({ type: 'claw', op: 'play', slot: target, week: week(), n: 999 }); advance(10);
    ok('a press on a place already won this week is refused in the host’s words, and nothing moves',
      !$('cwErr').hidden && /already been won this week/.test(text('cwErr')) && $('cwPile').innerHTML === pileBefore,
      text('cwErr'));

    // --- a press that crosses the restock is refused, and the new machine is drawn ----------------
    // The screen drew this week's pile; the host's clock turns over before the press reaches it.
    // Moving the HOST's clock and only that is the case itself: the page runs in its own context
    // with its own Date (the harness's skew is the page's), so the screen still believes in the
    // week it drew, and nothing tells it otherwise until the reply
    const W0 = week(), realNow = Date.now;
    const labels = () => slotEls().map((e) => e.querySelector('.cw-doll').getAttribute('aria-label'));
    const pileOf = (w, pulled) => engine.layoutOf(w).map((r, s) => (pulled & (1 << s)) ? null
      : engine.KINDS[r].name + ', sells for ' + money(engine.KINDS[r].price)).filter((x) => x);
    const stayed = labels(), recBefore = recNow(), balAt = ledgerBalance();
    ok('guard: the screen is on this week’s pile, and next week’s is a different one',
      stayed.join('|') === pileOf(W0, pulledNow()).join('|') && pileOf(W0 + 1, 0).join('|') !== pileOf(W0, 0).join('|'),
      stayed.length + ' dolls');
    let minted = 0;
    ext._test.setSeeds('claw', () => { minted += 1; return 'cw-crossed'; });
    const playsBefore = plays().length, aimedAt = aimed();
    try {
      const turn = engine.restockAt(W0) + 500 - realNow();
      Date.now = () => realNow() + turn;
      $('cwGrab').click(); advance(20);
      const press = plays()[plays().length - 1];
      ok('the press carries the week its pile was dealt in, beside the place',
        plays().length === playsBefore + 1 && press.slot === aimedAt && press.week === W0, JSON.stringify(press));
      ok('the host refuses it in its own words: no seed is minted, nothing is charged and nothing is written',
        /the machine was restocked/.test(text('cwErr')) && minted === 0 && ledgerBalance() === balAt
        && engine.same(recNow(), recBefore), text('cwErr') + ', ' + minted + ' seed(s), ' + balAt + ' -> ' + ledgerBalance());
      ok('and the screen draws the machine the reply carries: next week’s pile, full, with no chip and Grab open',
        labels().join('|') === pileOf(W0 + 1, 0).join('|') && chip() === 'none' && aimed() >= 0
        && !$('cwGrab').disabled && slotEls().every((e) => !e.style.transform),
        labels().length + ' dolls, chip ' + chip());
    } finally {
      Date.now = realNow;
    }
    // the host's clock back where the rest of this mode wants it. Nothing was written, so the record
    // is still this week's, and the push that follows a week the host last drew differently redraws
    h.hostSend({ type: 'ready' }); advance(20);
    ok('with the clock back, the screen is on this week’s pile again', labels().join('|') === stayed.join('|'),
      labels().length + ' dolls');

    // --- another window's press, at rest and mid-press (12-3, 2) ---------------------------------
    const gone = onPile().find((s) => s !== aimed());
    otherWindow((c) => ({ pulled: engine.pulledIn(c, week()) | (1 << gone) }));
    ok('a place another window emptied leaves the pile at once, and no doll is paced',
      onPile().indexOf(gone) < 0 && slotEls().every((e) => !e.style.transform && !e.style.transition)
      && $('cwGlass').getAttribute('aria-label') === 'Claw machine, ' + onPile().length + ' dolls left',
      onPile().join(','));
    const working = aimed(), away = onPile().find((s) => s !== working);
    pin(working, 'drop', 'cw-mid-');
    let midSeen = '';
    // the push lands while the claw is lifting its doll (600 to 960)
    pressWatch(working, 1800, {
      650: () => otherWindow((c) => ({ pulled: engine.pulledIn(c, week()) | (1 << away) }), 0),
      680: () => { midSeen = (slotEl(away) ? 'still there' : 'gone') + ', claw doll ' + (slotEl(working) && slotEl(working).style.transform ? 'moving' : 'still'); }
    });
    if (!R) {
      ok('mid-press, the other window’s place leaves at once and the doll on the claw keeps moving',
        midSeen === 'gone, claw doll moving', midSeen);
    }
    ok('and once the press is over the whole machine is the host’s',
      onPile().indexOf(away) < 0 && onPile().indexOf(working) >= 0 && placed(L) && !$('cwGrab').disabled, onPile().join(','));

    // --- a narrower glass packs the pile closer (4-2) ---------------------------------------------
    // 152 is the narrowest the plate stands at (games/claw/meta.js), and the spec's 21.6 a step
    $('cwGlass').clientWidth = 152;
    h.roCbs.filter((r) => r.targets.includes(doc.body)).forEach((r) => r.cb()); advance(200);
    L = layFor(152);
    ok('at 152 the pile is re-laid at a 21.6 step and the claw follows its doll',
      Math.abs(L.p - 21.6) < 1e-9 && placed(L) && rigX() === rigAt(L, aimed()),
      slotEls().slice(0, 4).map((e) => e.style.left).join(' ') + ' rig ' + rigX());

    // --- the empty machine, emptied by ANOTHER window under an older chip (7, 10) ------------------
    // The last press here was the drop above, and its chip is still up. Once the machine is empty
    // that chip is about nothing that is in there, so the line is blank, as 10 has it. Measured in
    // one mode only: the main one goes on to empty the machine with a catch of its own
    if (R) {
      ok('before: the drop’s chip is still on the line', /Dropped$/.test(chip()), chip());
      otherWindow(() => ({ pulled: engine.FULL }));
      ok('emptied by another window, the line is blank and the older chip is gone with it',
        slotEls().length === 0 && text('cwLine') === '' && chip() === 'none' && $('cwCtl').hidden && !$('cwEmpty').hidden,
        JSON.stringify(text('cwLine')));
      ok('no webview exception in this mode', errors.length === 0, errors.map((e) => e && e.message).join(' | '));
      return;
    }

    // --- the empty machine (10), emptied by this screen's own last catch --------------------------
    const lastOne = aimed();
    otherWindow(() => ({ pulled: engine.FULL & ~(1 << lastOne) }));
    ok('one doll left, and the glass says so in the singular',
      onPile().join() === String(lastOne) && aimed() === lastOne
      && $('cwGlass').getAttribute('aria-label') === 'Claw machine, 1 doll left', $('cwGlass').getAttribute('aria-label'));
    pin(lastOne, 'win', 'cw-last-');
    const lastRun = pressWatch(lastOne, 2100);
    advance(1500);
    const words = restockNow();
    ok('empty: no dolls, the claw back over the chute, and the restock moves down into the glass',
      lastRun.chip === (R ? 0 : 1720) && slotEls().length === 0 && rigX() === G.CHUTE_RIG && !$('cwEmpty').hidden
      && words.some((w) => $('cwEmpty').textContent === 'Restock in' + w.short),
      $('cwEmpty').textContent + ' rig ' + rigX() + ' chip at ' + lastRun.chip);
    ok('the corner is blank and there is no Grab to press',
      text('clawSide') === '' && !$('clawSide').getAttribute('aria-label') && $('cwCtl').hidden);
    ok('the line keeps the verdict of the catch that emptied it, and nothing else',
      /bj-chip (win|bj) still Caught/.test(chip()) && potIs(kindAt(lastOne).price, false), chip());
    ok('and the glass says it for a screen reader',
      words.some((w) => $('cwGlass').getAttribute('aria-label') === 'Claw machine, empty. Restocks in ' + w.long),
      $('cwGlass').getAttribute('aria-label'));
    const pressesEmpty = plays().length;
    doc.pressKey('Enter', { target: doc.body }); advance(20);
    ok('Enter presses nothing in an empty machine', plays().length === pressesEmpty);

    // --- the restock clock: on the minute, and one quiet ask once it has passed (6) ----------------
    const opens = () => sent.filter((m) => m.op === 'open').length;
    const asked = opens();
    h.skipAhead(engine.restockAt(week()) - h.pageNow() + 1000);
    advance(60000);
    ok('once the restock has passed, the glass says Restocking and the host is asked for the new machine, once',
      $('cwEmpty').textContent === 'Restocking' && opens() === asked + 1, $('cwEmpty').textContent + ', ' + (opens() - asked) + ' ask(s)');
    advance(120000);
    ok('and not again while the host has no new machine to give', opens() === asked + 1, (opens() - asked) + ' ask(s)');

    // --- the keys belong to this screen only, and leaving does not replay anything ----------------
    openList(); doc.pressKey('Enter', { target: doc.body }); advance(5);
    ok('guard: Enter on the list presses nothing', plays().length === pressesEmpty);
    openGame('claw'); advance(20);
    ok('back from the list the machine is drawn as it stands, with no chip replayed',
      slotEls().length === 0 && chip() === 'none' && $('cwCtl').hidden, chip());
    ok('no webview exception anywhere in this mode', errors.length === 0, errors.map((e) => e && e.message).join(' | '));
  }
};
