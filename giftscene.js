// THE CHRISTMAS GIFT'S OPENING: the one screen of the 2026 gift. gift.js is the host's half.
//
// A webview script, loaded BEFORE webview.js, and it defines one thing: window.CUCGift, a factory
// webview.js calls once with everything the scene may touch (the card, the header, the bubble, the
// coin, the way to the host). It owns the stage and nothing else. The bubble's states are
// webview.js's (renderBubble), the money is the host's, and the header balance only ever moves
// through the deps it is handed.
//
// WHAT IT DRAWS IS THE APPROVED MOCKUP, PORTED RATHER THAN REDRAWN (docs/xmas-gift-mockup/index.html,
// layout A, approved by the owner on 2026-12-24). The grids, the timeline T, the group widths and
// every keyframe below are that file's, so a difference between the two is a defect here. Web
// Animations, as the mockup is, because the flight starts at the bubble's glyph and the coins end at
// the header coin, and neither place is known to a stylesheet.
//
// THE HOST DECIDES AND THIS DRAWS. A press posts { type: 'openGift' } and nothing else. The first
// second (the flight, the landing, the wobble) is the same whatever the answer is, and it is the time
// the answer has to arrive in: the box opens only once the wobble has ended AND the answer is in, and
// a late answer gets one more wobble each time round. What happens after that is the answer's:
//   letter null    the window has closed under the box: the stage fades and nothing of it is shown
//   granted > 0    coins, the header counting up to the host's balance, the +amount receipt
//   granted 0      another window on this PC opened it first: the letter, no coins and no receipt
// A SLOW ANSWER IS WAITED FOR, NOT GIVEN UP ON. The extension host can be busy for seconds (a long
// transcript being read), and a stage that faded on a timer would leave a box that had in fact been
// paid without its letter. So the box keeps wobbling; only after NO_REPLY_MS does a press or Esc
// close it, and the bubble is then whatever the host's next push says.
//
// THE END STATE IS THE STYLESHEET'S (styles.js, .gx). Every part rests in its opened place and the
// animations only fill toward it, so a skip, a reader who asked for reduced motion and a page with
// no Web Animations at all reach the same picture by cancelling. There is no second description of
// it here, and `shut` is the only class that says anything else: the closed box of the first second.
//
// A ONE-OFF FOR 2026. After 2027-01-01 the host never offers the box again, so this file is dead
// weight from then on and goes with gift.js, the `gift` glyph and styles.js's .gx block.
(function () {
  'use strict';

  // --- the drawings: the mockup's grids, one character a unit ---------------------------------------
  // Every colour is an existing one: games/tiles.js's red, gold, emberLo, cream, creamLo and ink, and
  // the coin's #ffd166. A lower-case letter is its upper-case colour under the ink at an alpha
  var PAL = { R: '#d4453a', G: '#e8b23a', Y: '#ffd166', O: '#c25a34', C: '#fcecdc', L: '#cbb9a4', K: '#0b1310' };
  var SHADE = { r: ['R', 0.22], s: ['R', 0.38], o: ['O', 0.2] };
  function pixRun(ch, x, y, n) {
    var at = '<rect x="' + x + '" y="' + y + '" width="' + n + '" height="1" fill="';
    if (PAL[ch]) return at + PAL[ch] + '"/>';
    return at + PAL[SHADE[ch][0]] + '"/>' + at + '#0b1310" opacity="' + SHADE[ch][1] + '"/>';
  }
  function pix(grid, u, cls) {
    var h = grid.length, w = grid[0].length, s = '';
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w;) {
        var ch = grid[y][x], x2 = x;
        while (x2 < w && grid[y][x2] === ch) x2++;
        if (ch !== '.') s += pixRun(ch, x, y, x2 - x);
        x = x2;
      }
    }
    return '<svg class="' + (cls || '') + '" viewBox="0 0 ' + w + ' ' + h + '" width="' + (w * u) + '" height="' + (h * u)
      + '" shape-rendering="crispEdges" aria-hidden="true">' + s + '</svg>';
  }
  // the stage box: 12 columns at 4px. Bow 4 rows, lid 2, body 8
  var BOW = ['..GG....GG..', '.G..G..G..G.', '.G...GG...G.', '..GGGGGGGG..'];
  var LID = ['RRRRRGGRRRRR', 'rrrrroorrrrr'];
  var BODY = ['.ssssoosssr.', '.RRRRGGRRRr.', '.RRRRGGRRRr.', '.RRRRGGRRRr.', '.RRRRGGRRRr.', '.RRRRGGRRRr.', '.RRRRGGRRRr.', '.rrrroorrrr.'];
  // open: tissue paper puffing out at the back, the rim, the dark inside, then the same front wall.
  // Without the paper it read as a slot in a red block (a postbox), not an opened present
  var OPEN = ['..C....C....', '.CLC..CLCC..', '.rCCCLCCCLr.', '.rKKKKKKKKr.'].concat(BODY.slice(1));
  var NOTE = ['CCCCCCCCCC', 'LCCCCCCCCL', 'CLCCCCCCLC', 'CCLLCCLLCC', 'CCCCLLCCCC', 'CCCCCCCCCC', 'CCCCCCCCCC'];
  var SPARK = ['..Y..', '..Y..', 'YYCYY', '..Y..', '..Y..'];
  var SPARK2 = ['.Y.', 'YCY', '.Y.'];
  // the snow under the letter: a 2px-unit drift as wide as the slot it lies in
  function snowSvg(wPx) {
    var u = 2, w = Math.max(1, Math.round(wPx / u)), s = '';
    for (var i = 0; i < w; i++) {
      var h = Math.max(1, 2 + Math.round(1.2 * Math.sin(i * 0.55) + 1.1 * Math.sin(i * 0.21 + 1.3) + 0.6 * Math.sin(i * 1.7)));
      s += '<rect x="' + i + '" y="' + (5 - h) + '" width="1" height="' + h + '"/>';
    }
    return '<svg class="gx-snow" viewBox="0 0 ' + w + ' 5" width="' + (w * u) + '" height="10" shape-rendering="crispEdges" aria-hidden="true">'
      + '<g fill="var(--gx-snow)" opacity=".9">' + s + '</g></svg>';
  }

  // --- the timeline, ms from the press. The mockup's T, number for number -----------------------------
  var T = {
    dim: [0, 200], bubbleOut: [0, 160],
    fly: [40, 460], land: [460, 580], wobble: [580, 1000],
    bow: [1000, 1300], lid: [1040, 1460], glow: [1060, 1500], spark: [1060, 1420],
    coin0: 1080, coinGap: 30, coinDur: 460, coins: 10,           // arrivals 1,540 .. 1,810
    count: [1540, 2340], chip: [1540, 3120],
    rise: [1500, 1750], unfold: [1800, 2100],                    // the letter comes once the coins are clear
    merry: [2000, 2420], snow: [2100, 2580],
    close: 180
  };
  var SETTLE = 2580;                       // the last thing moving stops here
  var OPEN_AT = T.wobble[1];               // the earliest the box opens: the end of the first wobble
  var WOBBLE = T.wobble[1] - T.wobble[0];  // one more of it, each time round, while the answer is late
  var NO_REPLY_MS = 5000;                  // the host answers in milliseconds: past this, the reader may give up
  var CHIP_STILL_MS = 1400;                // the receipt's hold, on its own after a skip or without motion
  var CAST_IN = 170;                       // the least the two Claudes start outside their places
  var CAST_CLEAR = 8;                      // and how far past the stage's edge they wait to come on
  // where everything ends up: the stocking Claude | the box | the snowball Claude, centred on the slot.
  // The snowball one is mirrored to face the box, so its lead is the snowball, LEFT of its body
  // The ink widths are at 36px of body (k = 1); the box and the gaps do not scale
  var GROUP = { merryInk: 59.1, gap: 8, box: 48, snowLead: 22.8, snowInk: 51.4 };
  var CAST_INK = GROUP.merryInk + GROUP.snowLead + GROUP.snowInk;
  // THE TWO CLAUDES TAKE THE ROOM THEY HAVE (1.59.1, 1.60.1). The cast is as large as the slot allows,
  // up to 2x, the ink reaching the slot's edges at most (the card's padding is outside it). Below the
  // mockup's slot (197px of group at 1x) it shrinks to fit rather than run off the card: a 180px panel
  // put the stocking Claude 18px outside it. The floor only keeps a collapsed slot from a negative
  // size. The scale is --gx-k on the ground, and styles.js sizes the cast by it.
  //   The "specks" the owner saw on 2026-12-24 were not this scale: VS Code's own img max-width and
  // max-height 100% shrank each picture into its body box (styles.js, .gx-cl img)
  var CAST_K_MAX = 2, CAST_K_MIN = 0.3, CAST_EDGE = 0;
  function castK(w) {
    var k = (w - 2 * CAST_EDGE - GROUP.box - 2 * GROUP.gap) / CAST_INK;
    return Math.max(CAST_K_MIN, Math.min(CAST_K_MAX, k));
  }
  // A measures nothing in a page that is not laid out; the mockup's own slot is what it falls back to
  var SLOT_FALLBACK = { w: 254 };

  var LAND = [{ transform: 'none' }, { transform: 'scale(1.1,.86)', offset: 0.35 }, { transform: 'scale(.96,1.05)', offset: 0.7 }, { transform: 'none' }];
  var WOBBLE_KF = [
    { transform: 'none' }, { transform: 'rotate(-9deg)', offset: 0.14 }, { transform: 'rotate(8deg)', offset: 0.3 },
    { transform: 'rotate(-7deg)', offset: 0.46 }, { transform: 'rotate(7deg) translateY(-2px)', offset: 0.62 },
    { transform: 'translateY(-7px) scale(.97,1.04)', offset: 0.82 }, { transform: 'none' }
  ];

  function rel(a, b) {
    var r = a.getBoundingClientRect(), o = b.getBoundingClientRect();
    return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height };
  }
  function drop(n) { if (n && n.parentNode) n.parentNode.removeChild(n); }

  window.CUCGift = function (deps) {
    var stage = null;   // built at the first press and kept
    var run = null;     // the scene from the press to the stage's teardown, or null

    function q(sel) { return stage.querySelector(sel); }
    function later(ms, fn) { run.timers.push(setTimeout(fn, ms)); }
    // One animation of the scene, kept so a skip or a close can cancel every one. Nothing at all
    // where the page has no Web Animations: the stylesheet's end state is what shows then
    function anim(el, kf, t0, t1, ease, fill) {
      if (!el || typeof el.animate !== 'function') return null;
      var a = el.animate(kf, { delay: t0, duration: t1 - t0, easing: ease || 'linear', fill: fill || 'both' });
      run.anims.push(a);
      return a;
    }
    function cancelAll() {
      run.timers.forEach(function (t) { clearTimeout(t); });
      run.anims.forEach(function (a) { try { a.cancel(); } catch (e) { /* already gone with its element */ } });
      run.timers = []; run.anims = [];
    }

    // --- the stage, built once ----------------------------------------------------------------------
    function build() {
      if (stage) return;
      stage = document.createElement('div');
      stage.className = 'gx';
      stage.innerHTML = '<div class="gx-dim"></div><div class="gx-col">'
        + '<div class="gx-card" role="dialog" aria-label="A Christmas letter"><div class="gx-tag">' + deps.coinSvg
        + '<span class="gx-amt"></span><span class="gx-unit">credits</span>'
        + '<button type="button" class="gx-x" aria-label="Close" title="Close">' + deps.chevron + '</button></div>'
        + '<div class="gx-rule"></div><div class="gx-letter"></div></div>'
        + '<div class="gx-ground"><div class="gx-slot"><div class="gx-cl gx-merry"><img alt=""></div>'
        + '<div class="gx-cl gx-snowc"><img alt=""></div></div>' + snowSvg(SLOT_FALLBACK.w + 8) + '</div></div>'
        + '<div class="gx-box"><div class="gx-bi"><div class="gx-glow"></div>' + pix(NOTE, 3, 'gx-note')
        + pix(BODY, 4, 'gx-bc') + pix(OPEN, 4, 'gx-bo') + '<div class="gx-in"></div>'
        + pix(LID, 4, 'gx-lid') + pix(BOW, 4, 'gx-bow') + '</div></div><div class="gx-fx"></div>';
      stage.addEventListener('click', onClick);
      deps.card.appendChild(stage);
    }
    // THE LETTER IS THE HOST'S, line by line (gift.js, LETTER). The address is a button and not a
    // link: a link in a webview is a navigation the editor intercepts, and the draft is the host's to
    // open (giftMail), so nothing on this page can name where it goes
    function lineHtml(ln) {
      var esc = deps.esc;
      if (ln.at) {
        return '<p>' + esc(ln.before || '') + '<button type="button" class="gx-mail">' + esc(ln.at) + '</button>'
          + esc(ln.after || '') + '</p>';
      }
      return '<p' + (ln.strong ? ' class="sign"' : '') + '>' + esc(ln.text || '') + '</p>';
    }
    function fillLetter(L) {
      if (L && L.lines) q('.gx-letter').innerHTML = L.lines.map(lineHtml).join('');
    }
    // the two Claudes: the APNGs while there is motion, their first frames when there is not
    function castArt(still) {
      var art = deps.art || {};
      q('.gx-merry img').setAttribute('src', (still && art.merryStill) || art.merry || '');
      q('.gx-snowc img').setAttribute('src', (still && art.snowballStill) || art.snowball || '');
    }
    // WHERE EVERYTHING ENDS UP, in stage coordinates, read off the laid-out slot (the mockup's layout()).
    // The slot sits under the letter, which is why the letter is in the card before this runs
    function place() {
      var slot = q('.gx-slot'), sr = rel(slot, stage);
      var w = sr.w > 0 ? sr.w : SLOT_FALLBACK.w;
      // the scale first: it sets the ground's height, which is read back as the slot's
      var k = castK(w);
      q('.gx-ground').style.setProperty('--gx-k', k.toFixed(3));
      sr = rel(slot, stage);
      var h = sr.h > 0 ? sr.h : 5 + 59 * Math.max(1, k);
      var snow = q('.gx-snow'), fresh = document.createElement('div');
      fresh.innerHTML = snowSvg(w + 8);
      snow.parentNode.insertBefore(fresh.firstElementChild, snow);
      drop(snow);
      var x0 = (w - (CAST_INK * k + GROUP.box + 2 * GROUP.gap)) / 2, ground = h - 5;   // standing in the snow, 5px above the band's foot
      var boxX = x0 + GROUP.merryInk * k + GROUP.gap;
      var m = q('.gx-merry'), s = q('.gx-snowc');
      m.style.left = x0 + 'px'; m.style.bottom = (h - ground) + 'px';
      var snowX = boxX + GROUP.box + GROUP.gap + GROUP.snowLead * k;
      s.style.left = snowX + 'px'; s.style.bottom = (h - ground) + 'px';
      // WHERE THE ENTRANCES START: wholly off the stage. Each waits there, drawn, until its turn
      // (fill both), so a fixed 170px left both in view inside a wide panel for a second (1.60.1)
      var stageW = stage.getBoundingClientRect().width || (sr.x * 2 + w);
      run.castOff = {
        merry: Math.max(CAST_IN, sr.x + x0 + GROUP.merryInk * k + CAST_CLEAR),
        snow: Math.max(CAST_IN, stageW - (sr.x + snowX - GROUP.snowLead * k) + CAST_CLEAR)
      };
      run.castK = k;
      run.boxAt = { x: sr.x + boxX, y: sr.y + ground - 56 + 1 };
      var box = q('.gx-box');
      box.style.left = run.boxAt.x + 'px'; box.style.top = run.boxAt.y + 'px';
      fitCard();
    }
    // A short card (compact, or a tab with little on it) is grown for as long as the stage is up,
    // and only grown: the stage is the card's own box, and a letter cut off at its foot is a defect
    function fitCard() {
      var need = q('.gx-col').getBoundingClientRect().height + 14;
      if (deps.card.getBoundingClientRect().height < need) deps.card.style.minHeight = need + 'px';
    }

    // --- the press ------------------------------------------------------------------------------------
    function press() {
      if (run) return;
      var L = deps.letter();
      if (!L) return;   // the push that drew the box carries its letter; without one there is nothing to open
      build();
      run = { timers: [], anims: [], answer: null, playing: true, skip: false, stuck: false,
        settled: false, counting: false, closing: false, chip: null, reduced: !!deps.reduced() };
      deps.hold();
      deps.post({ type: 'openGift' });
      later(NO_REPLY_MS, function () { if (run && !run.answer) run.stuck = true; });
      fillLetter(L);
      castArt(run.reduced);
      q('.gx-amt').textContent = '';
      deps.card.classList.add('gx-up');
      // no motion: the bubble goes at once and the end state is drawn when the answer is in
      if (run.reduced) { deps.bubble.classList.add('gx-gone'); return; }
      stage.classList.add('on', 'shut');
      place();
      firstSecond();
      later(OPEN_AT, wobbleEnded);
    }
    // 0 .. 1,000: the gift leaves the bubble, flies to its place, lands and wobbles
    function firstSecond() {
      anim(q('.gx-dim'), [{ opacity: 0 }, { opacity: 1 }], T.dim[0], T.dim[1], 'ease-out');
      var glyph = deps.bubble.querySelector('.gg') || deps.bubble;
      var g = rel(glyph, stage);   // measured before the bubble starts to shrink
      anim(deps.bubble, [{ transform: 'none', opacity: 1 }, { transform: 'scale(.85)', opacity: 1, offset: 0.4 },
        { transform: 'scale(0)', opacity: 0 }], T.bubbleOut[0], T.bubbleOut[1], 'ease-in');
      deps.bubble.classList.add('gx-gone');
      fly(g);
      anim(q('.gx-bi'), LAND, T.land[0], T.land[1], 'ease-out', 'none');
      anim(q('.gx-bi'), WOBBLE_KF, T.wobble[0], T.wobble[1], 'ease-in-out', 'none');
    }
    // from the glyph (14px) to the landing place (48px), tossed up 46px on the way
    function fly(g) {
      var at = run.boxAt, gw = g.w > 0 ? g.w : 14, gh = g.h > 0 ? g.h : 14, k0 = gw / 48;
      var sx = g.x - at.x, sy = g.y - at.y - (56 * k0 - gh);
      anim(q('.gx-box'), [
        { transform: 'translate(' + sx + 'px,' + sy + 'px) scale(' + k0 + ')', opacity: 1 },
        { transform: 'translate(' + (sx * 0.55) + 'px,' + (sy * 0.55 - 46) + 'px) scale(' + ((k0 + 1) / 2) + ') rotate(-8deg)',
          offset: 0.45, easing: 'cubic-bezier(.4,0,.9,.6)' },
        { transform: 'translate(0,0) scale(1)', opacity: 1 }
      ], T.fly[0], T.fly[1], 'cubic-bezier(.2,.7,.4,1)');
    }
    // the end of a wobble: open if the answer is in, or wobble once more and ask again
    function wobbleEnded() {
      if (!run || run.closing) return;
      if (run.answer) { opening(); return; }
      anim(q('.gx-bi'), WOBBLE_KF, 0, WOBBLE, 'ease-in-out', 'none');
      later(WOBBLE, wobbleEnded);
    }

    // --- the answer -----------------------------------------------------------------------------------
    function receive(m) {
      if (!run || run.answer || !m) return;   // a reply nobody is waiting for
      run.answer = m;
      // A reader who gave up on a silent host is already watching the stage fade: the answer is kept
      // for teardown's balance and nothing else of it is drawn (an end() here would cancel the fade)
      if (run.closing) return;
      if (!m.letter) { close(); return; }   // the window closed under the box: nothing of it is shown
      fillLetter(m.letter);
      var paid = m.granted > 0;
      q('.gx-amt').textContent = paid ? '+' + deps.fmtInt(m.granted) : '';
      stage.classList.toggle('nocoin', !paid);
      if (!paid) settleOnce();
      if (run.reduced || run.skip) end();
      // otherwise the end of the first wobble opens the box (wobbleEnded)
    }
    // The header balance, once per scene: counted over `ms` to the answer's balance, set at once
    // without `ms`, or only let go when there is no answer to take it from
    function settleOnce(ms) {
      if (!run || run.settled) return;
      run.settled = true;
      var m = run.answer;
      deps.settle(m && typeof m.balance === 'number' ? m.balance : null, ms);
    }
    // the count, started at the first coin's landing and over when the last frame of it is drawn
    function count() {
      settleOnce(T.count[1] - T.count[0]);
      run.counting = true;
      later(T.count[1] - T.count[0], function () { run.counting = false; });
    }

    // --- 1,000 .. 2,580: the box opens. Every time below is the mockup's, less OPEN_AT ---------------
    function opening() {
      stage.classList.remove('shut');
      var paid = run.answer.granted > 0;
      openBox(); light();
      if (paid) coins();
      letterOut(); castIn();
      if (paid) later(T.count[0] - OPEN_AT, function () { count(); chip(true); });
      later(SETTLE - OPEN_AT + 20, done);
    }
    function openBox() {
      var d = -OPEN_AT;
      anim(q('.gx-bow'), [{ transform: 'none', opacity: 1 }, { transform: 'translate(-4px,-30px) rotate(-24deg) scale(.9)', opacity: 1, offset: 0.55 },
        { transform: 'translate(-8px,-44px) rotate(-40deg) scale(.7)', opacity: 0 }], T.bow[0] + d, T.bow[1] + d, 'cubic-bezier(.2,.8,.3,1)');
      anim(q('.gx-lid'), [
        { transform: 'none', opacity: 1 }, { transform: 'translate(3px,-30px) rotate(-12deg)', opacity: 1, offset: 0.35, easing: 'cubic-bezier(.3,0,.7,1)' },
        { transform: 'translate(30px,-40px) rotate(70deg) scale(.85)', opacity: 1, offset: 0.7 },
        { transform: 'translate(46px,-26px) rotate(120deg) scale(.7)', opacity: 0 }
      ], T.lid[0] + d, T.lid[1] + d, 'cubic-bezier(.2,.7,.4,1)');
      // 60ms into the lid's flight the closed box becomes the open one
      anim(q('.gx-bc'), [{ opacity: 1 }, { opacity: 0 }], T.lid[0] + 60 + d, T.lid[0] + 61 + d);
      anim(q('.gx-bo'), [{ opacity: 0 }, { opacity: 1 }], T.lid[0] + 60 + d, T.lid[0] + 61 + d);
    }
    function mouth() { return { x: run.boxAt.x + 24, y: run.boxAt.y + 24 }; }
    // the gold light in the opening, and nine sparks thrown out of it
    function light() {
      var d = -OPEN_AT, mo = mouth(), fx = q('.gx-fx');
      anim(q('.gx-glow'), [{ opacity: 0, transform: 'scale(.3)' }, { opacity: 1, transform: 'scale(1)', offset: 0.3 },
        { opacity: 0.5, transform: 'scale(1.05)', offset: 0.7 }, { opacity: 0, transform: 'scale(1.1)' }], T.glow[0] + d, T.glow[1] + d, 'ease-out');
      anim(q('.gx-in'), [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }], T.glow[0] + d, T.glow[1] + 200 + d);
      for (var i = 0; i < 9; i++) {
        var sp = document.createElement('div'), small = i % 3 === 1, sz = small ? 6 : 10;
        sp.innerHTML = pix(small ? SPARK2 : SPARK, 2);
        fx.appendChild(sp);
        var ang = (-160 + i * (140 / 8)) * Math.PI / 180, dist = 34 + (i % 3) * 12;
        var tx = mo.x + Math.cos(ang) * dist - sz / 2, ty = mo.y + Math.sin(ang) * dist - sz / 2;
        anim(sp, [
          { transform: 'translate(' + (mo.x - sz / 2) + 'px,' + (mo.y - sz / 2) + 'px) scale(0)', opacity: 1 },
          { transform: 'translate(' + tx + 'px,' + ty + 'px) scale(1.2)', opacity: 1, offset: 0.55 },
          { transform: 'translate(' + tx + 'px,' + (ty - 6) + 'px) scale(0)', opacity: 0 }
        ], T.spark[0] + i * 14 + d, T.spark[1] + i * 14 + d, 'cubic-bezier(.2,.8,.3,1)');
      }
    }
    // TEN COINS, out of the box in a fountain and into the header coin. They pass UNDER the header
    // (styles.js, .card.gx-up > .head), so the last pixels of each go into the coin instead of
    // stacking on it. None when the credits are hidden: there is no coin for them to go into
    function coins() {
      var target = rel(deps.coin, stage);
      if (!(target.w > 0)) return;
      var mo = mouth(), fx = q('.gx-fx'), lift = Math.max(24, Math.min(70, (mo.y - target.y) * 0.25));
      for (var c = 0; c < T.coins; c++) {
        var cn = document.createElement('div');
        cn.className = 'cn'; cn.innerHTML = '<div>' + deps.coinSvg + '</div>';
        fx.appendChild(cn);
        var t0 = T.coin0 + c * T.coinGap - OPEN_AT;
        coinPath(cn, mo, target, (c - (T.coins - 1) / 2) * 13, mo.y - lift - (c % 3) * (lift / 4.4), t0);
        bump(t0 + T.coinDur);
      }
    }
    function coinPath(cn, mo, target, spread, apexY, t0) {
      var to = 'translate(' + target.x + 'px,' + target.y + 'px) scale(1)';
      anim(cn, [
        { transform: 'translate(' + (mo.x - 8) + 'px,' + (mo.y - 8) + 'px) scale(.4)', opacity: 0 },
        { transform: 'translate(' + (mo.x - 8) + 'px,' + (mo.y - 14) + 'px) scale(.7)', opacity: 1, offset: 0.06 },
        { transform: 'translate(' + (mo.x - 8 + spread) + 'px,' + apexY + 'px) scale(1)', opacity: 1, offset: 0.42, easing: 'cubic-bezier(.5,0,.75,.4)' },
        { transform: to, opacity: 1, offset: 0.99 }, { transform: to, opacity: 0 }
      ], t0, t0 + T.coinDur, 'cubic-bezier(.15,.7,.35,1)');
      var flip = anim(cn.firstElementChild, [{ transform: 'scaleX(1)' }, { transform: 'scaleX(.15)' }, { transform: 'scaleX(1)' }], t0, t0 + 260, 'ease-in-out');
      if (flip && flip.effect && flip.effect.updateTiming) flip.effect.updateTiming({ iterations: 2 });
    }
    // the header coin takes each one with a 140ms swell
    function bump(land) {
      anim(deps.coin, [{ transform: 'none' }, { transform: 'scale(1.28)', offset: 0.35 }, { transform: 'none' }], land - 10, land + 130, 'ease-out', 'none');
    }
    // A: the note rises out of the box and opens into the letter (FLIP from the note's 30 x 21)
    function letterOut() {
      var d = -OPEN_AT, note = q('.gx-note'), card = q('.gx-card'), cr = rel(card, stage);
      var cw = cr.w > 0 ? cr.w : 30, ch = cr.h > 0 ? cr.h : 21;
      anim(note, [{ transform: 'translateY(14px)', opacity: 1 }, { transform: 'translateY(-34px)', opacity: 1 }], T.rise[0] + d, T.rise[1] + d, 'cubic-bezier(.2,.8,.3,1)');
      anim(note, [{ opacity: 1 }, { opacity: 0 }], T.unfold[0] + 40 + d, T.unfold[0] + 120 + d, 'linear', 'forwards');
      var nx = run.boxAt.x + 9 + 15, ny = run.boxAt.y + 20 - 34 + 10.5;
      var dx = nx - (cr.x + cw / 2), dy = ny - (cr.y + ch / 2);
      anim(card, [
        { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + (30 / cw) + ',' + (21 / ch) + ')', opacity: 0 },
        { transform: 'translate(' + (dx * 0.45) + 'px,' + (dy * 0.55) + 'px) scale(.42,.34)', opacity: 1, offset: 0.3 },
        { transform: 'none', opacity: 1 }
      ], T.unfold[0] + d, T.unfold[1] + d, 'cubic-bezier(.2,.8,.2,1)');
    }
    // the stocking Claude hops in from the left, the snowball one rolls in from the right
    function castIn() {
      var d = -OPEN_AT, co = run.castOff || { merry: CAST_IN, snow: CAST_IN }, off = co.merry, hop = run.castK || 1;
      anim(q('.gx-merry'), [
        { transform: 'translate(' + (-off) + 'px,0)', opacity: 1 }, { transform: 'translate(' + (-off * 0.66) + 'px,' + (-9 * hop) + 'px)', offset: 0.25 },
        { transform: 'translate(' + (-off * 0.33) + 'px,0)', offset: 0.5 }, { transform: 'translate(' + (-off * 0.1) + 'px,' + (-7 * hop) + 'px)', offset: 0.75 },
        { transform: 'translate(0,0)', opacity: 1 }
      ], T.merry[0] + d, T.merry[1] + d, 'linear');
      anim(q('.gx-snowc'), [{ transform: 'translate(' + co.snow + 'px,0)', opacity: 1 }, { transform: 'translate(0,0)', opacity: 1 }],
        T.snow[0] + d, T.snow[1] + d, 'cubic-bezier(.25,.6,.35,1)');
    }
    function done() {
      run.playing = false;
      focusClose();
    }

    // --- the receipt under the credits button: the speech bubble's own material -----------------------
    function dropChip() { if (run && run.chip) { drop(run.chip); run.chip = null; } }
    function chip(animate) {
      dropChip();
      if (!deps.cc || deps.cc.style.display === 'none') return;   // the credits are hidden: nothing to sit under
      var c = document.createElement('div');
      c.className = 'gx-chip';
      c.textContent = '+' + deps.fmtInt(run.answer.granted);
      deps.head.appendChild(c);
      var r = rel(deps.cc, deps.head);
      c.style.left = (r.x + 2) + 'px'; c.style.top = (r.y + r.h + 3) + 'px';
      run.chip = c;
      var shown = T.chip[1] - T.chip[0];
      if (!animate || typeof c.animate !== 'function') { c.style.opacity = '1'; later(CHIP_STILL_MS, dropChip); return; }
      anim(c, [{ opacity: 0, transform: 'translateY(-4px) scale(.6)' }, { opacity: 1, transform: 'translateY(0) scale(1.12)', offset: 0.6 },
        { opacity: 1, transform: 'none' }], 0, 240, 'cubic-bezier(.2,.8,.2,1)', 'forwards');
      anim(c, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(-3px)' }], shown - T.close, shown, 'linear', 'forwards');
      later(shown, dropChip);
    }

    // --- the end, the skip and the close --------------------------------------------------------------
    // The opened scene with nothing moving: what a skip, a reader without motion and a page without
    // Web Animations all see. Cancelling is the whole of it, because the resting styles are this state
    function end() {
      if (run.closing) return;   // the fade and its teardown own the stage now
      cancelAll();
      q('.gx-fx').innerHTML = '';
      stage.classList.remove('shut');
      if (!stage.classList.contains('on')) { stage.classList.add('on'); place(); }
      deps.bubble.classList.add('gx-gone');
      // the balance lands on the answer's figure now; a count still running is stopped at its end
      if (!run.settled || run.counting) { run.settled = false; run.counting = false; settleOnce(); }
      if (run.answer.granted > 0) chip(false);
      run.playing = false;
      focusClose();
    }
    // A press or Esc while it plays sends it to the end; before the answer, as soon as it arrives.
    // A host that has not answered in NO_REPLY_MS may be dead, so then the same press gives up
    function skip() {
      if (!run || !run.playing) return;
      if (run.answer) { end(); return; }
      if (run.stuck) close(); else run.skip = true;
    }
    function close() {
      if (!run || run.closing) return;
      run.closing = true;
      if (run.reduced || typeof stage.animate !== 'function') { teardown(); return; }
      anim(stage, [{ opacity: 1 }, { opacity: 0 }], 0, T.close, 'ease-in', 'forwards');
      later(T.close, teardown);
    }
    function teardown() {
      if (!run) return;
      var pop = !run.reduced, hadFocus = stage.contains(document.activeElement);
      cancelAll(); settleOnce(); dropChip();
      q('.gx-fx').innerHTML = '';
      stage.className = 'gx';
      deps.card.classList.remove('gx-up');
      deps.card.style.minHeight = '';
      deps.bubble.classList.remove('gx-gone');
      run = null;
      deps.closed(pop);
      if (hadFocus && deps.cc && deps.cc.focus) deps.cc.focus({ preventScroll: true });
    }
    // The keyboard goes to the close button once the scene stands still, but never out of the chat
    // input: a reader who has typed elsewhere since the press keeps the focus where it is
    function focusClose() {
      var x = q('.gx-x');
      if (!x || (document.hasFocus && !document.hasFocus())) return;
      x.focus({ preventScroll: true });
    }

    // --- the reader's input -----------------------------------------------------------------------------
    // the address, the close button, anywhere while it plays (skip), and outside the card once it has
    function onClick(e) {
      var t = e.target;
      if (!run || !t || !t.closest) return;
      if (t.closest('.gx-mail')) { deps.post({ type: 'giftMail' }); return; }
      if (t.closest('.gx-x')) { close(); return; }
      if (run.playing) { skip(); return; }
      if (!t.closest('.gx-card')) close();
    }
    // Every key while the stage is up is the stage's, so a game under it hears none of them. Escape
    // skips while it plays and closes after; anything else is left to the browser (Tab, Enter)
    function key(e) {
      if (!run) return false;
      if (e.key === 'Escape') { e.preventDefault(); if (run.playing) skip(); else close(); }
      return true;
    }
    // a resize of the sidebar while the letter stands: the cast and the box follow the slot
    function resize() { if (run && !run.playing && !run.closing && stage.classList.contains('on')) place(); }

    return { press: press, receive: receive, key: key, resize: resize, up: function () { return !!run; } };
  };
})();
