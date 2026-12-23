// The claw machine's screen: which doll to go for, and did the claw keep it.
//
// The host owns the pile, the prices, the odds and the bag (claw.js). What it sends is where each
// doll sits this week (`slots`), the rulebook (`kinds`), what is in the bag (`bag`, `bagWorth`) and,
// on the one reply that answers a press, how that press came out (`last`). This screen draws those
// and paces the claw; it never decides anything. The layout is docs/claw-mockup/spec.md, and the
// numbers in comments here are that document's sections.
//
// THE ANSWER ARRIVES BEFORE THE CLAW MOVES and the claw is not allowed to say it early (12-1). Every
// frame up to 720ms is the same for a catch, a slip and a drop; from 720 to 1,268 a catch and a drop
// are the same; only after that is it plainly a catch. The doll that is being lifted is the pile's
// own element moved on the claw's clock, never a copy, so there is nothing to swap in at the end.
//
// A REPLY NOBODY ASKED FOR WHILE THE CLAW IS MOVING (another window's press, a restock) does not
// stop it (12-3). Places another window emptied leave the pile at once; the place the claw is
// working on, the bag and the heading wait for the end, so the bag never shows the doll before the
// claw has dropped it.
(function () {
  var CUC = window.CUC;
  var el = CUC.el, esc = CUC.esc, fmtInt = CUC.fmtInt;

  // The wire key (games/claw/host.js). The heading's own elements are named after it by the floor:
  // clawBack, clawTtl, clawSide
  var KEY = 'claw';

  // THE CLAW'S CLOCK (12). The claw moves at one speed (linear) and everything that falls
  // accelerates (ease-in), with no exception. The longest press is a catch at 1,960, under the
  // 2,000 cap. Each phase starts where the one before ends, so only the lengths are written here
  var CW_T = {
    aim: 200,          // the claw slides over a doll that was picked: outside a press
    down: 440,         // 0 -> 440: down to the doll. The same time for every row
    shut: 160,         // 440 -> 600: the arms close, two steps of 2px
    up: 360,           // 600 -> 960: back up
    slipAt: 720,       // a slip: the doll leaves the claw a third of the way up
    slipFall: 160,     // 720 -> 880: back onto its own place
    carry: 440,        // 960 -> 1,400: across to the chute
    dropAt: 0.7,       // a drop: 70% of the way across (1,268)
    dropFall: 240,     // 1,268 -> 1,508: straight down 32px, fading over the last 80
    fade: 80,
    reappear: 160,     // 1,508 -> 1,668: sharp again on its own place
    open: 80,          // the arms open, two steps
    fall: 240,         // 1,480 -> 1,720: into the chute
    back: 240,         // after the result, over the doll aimed at next
    sold: 240,         // the bag's piles leaving upwards (cwSold in games/claw/meta.js)
    noReply: 4000
  };
  // THE GLASS, in its own pixels with 0 at the top (3, 4-2). The pile's width is worked out from the
  // glass's own width, so a narrow sidebar packs the dolls closer rather than cutting them off
  var CW_G = {
    W_MAX: 200, CHUTE: 38, LEFT: 40, DOLL_W: 34.4, DOLL_H: 32, P_MAX: 28,
    TOP: [56, 72, 88], COLS: 4, CART_HALF: 15,
    LIFT: 18,          // a lifted doll's top edge: 6px clear of the back row
    CHUTE_RIG: 4,      // the rig's x over the chute: the claw's middle at 19, the chute's
    DROP_PX: 32,       // how far a dropped doll falls before it fades
    FALL_PX: 110,      // and a caught one, until it is past the glass's bottom edge
    BAG_PX: 20, FOLD_PX: 20
  };
  // WHICH DOLLS GLOW is a fact about the DRAWINGS, the two that are not a plain colour (4-3), and not
  // a reading of the price. And which one is never aimed at for the reader (5): a first visit that
  // starts on a 1.93% doll learns that this game does not pay
  var CW_GLOW = { cosmic: 1, rainbow: 2 };
  var CW_NOT_FIRST = 'rainbow';
  var CW_MEM = 'clawAim';   // the place the reader picked, in the webview's own memory
  var CW_CHIP = { win: 'Caught', slip: 'Slipped', drop: 'Dropped' };

  var cw = {
    st: null, busy: false, op: null, n: 0, timers: CUC.timers(), to: null, wantFocus: false,
    week: null, aim: -1, rigX: null, chip: null, anim: null, selling: false, onPile: false,
    tick: null, asked: null
  };

  // --- geometry (4-2) --------------------------------------------------------------------------

  // The glass's width, read once per drawing. Zero before the first layout and in the test harness,
  // which is the widest glass the plate allows
  function geo() {
    var g = el('cwGlass');
    var W = Math.min(CW_G.W_MAX, (g && g.clientWidth) || CW_G.W_MAX);
    var A = W - (CW_G.LEFT + 2);
    var p = Math.min(CW_G.P_MAX, (A - CW_G.DOLL_W) / 3.5);
    return { W: W, p: p, x0: CW_G.LEFT + (A - (3.5 * p + CW_G.DOLL_W)) / 2 };
  }
  function rowOf(slot) { return Math.floor(slot / CW_G.COLS); }
  function topOf(slot) { return CW_G.TOP[rowOf(slot)]; }
  // the brick lay: the middle row sits half a step over, so the rows in front and behind share x
  function leftOf(G, slot) {
    var r = rowOf(slot), c = slot % CW_G.COLS;
    return Math.round(G.x0 + (c + (r === 1 ? 0.5 : 0)) * G.p);
  }
  // the front row over the back, and in one row the LEFT doll over the right: the visor is right of
  // the drawing's middle, so a doll covered from the left keeps its face
  function zOf(slot) { return 10 + rowOf(slot) * 10 + (CW_G.COLS - 1 - slot % CW_G.COLS); }
  function middleOf(G, slot) { return leftOf(G, slot) + CW_G.DOLL_W / 2; }
  function rigXOf(G, slot) { return Math.round(middleOf(G, slot) - CW_G.CART_HALF); }

  // --- what the host sent, read ----------------------------------------------------------------

  function kindOf(st, kind) {
    var ks = (st && st.kinds) || [];
    for (var i = 0; i < ks.length; i++) if (ks[i].kind === kind) return ks[i];
    return { kind: kind, name: kind, price: 0, sprite: '' };
  }
  function standing(st, slot) {
    var s = st && st.slots && st.slots[slot];
    return !!s && !s.pulled && slot < CW_G.TOP.length * CW_G.COLS;
  }
  function aimedKind() {
    return standing(cw.st, cw.aim) ? kindOf(cw.st, cw.st.slots[cw.aim].kind) : null;
  }
  // How long until the restock, as the heading and the empty glass write it (6). Subtracting the
  // clock from the host's moment is a change of units and nothing more; null once it has passed
  function untilRestock(st) {
    var left = st ? st.restock - Date.now() : 0;
    if (!(left > 0)) return null;
    var mins = Math.ceil(left / 60000);
    var d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60;
    if (d > 0) return { short: d + 'd ' + h + 'h', long: unit(d, 'day') + (h ? ' ' + unit(h, 'hour') : '') };
    if (h > 0) return { short: h + 'h ' + m + 'm', long: unit(h, 'hour') + (m ? ' ' + unit(m, 'minute') : '') };
    return { short: m + 'm', long: unit(m, 'minute') };
  }
  function unit(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }

  // --- which doll is aimed at (5) --------------------------------------------------------------

  // The place the reader picked, if it is still standing this week; then the doll nearest `refX`
  // (the claw), the front row on a tie, and the rainbow only when it is the last one in there
  function pickAim(st, refX) {
    var mem = CUC.state()[CW_MEM];
    if (mem && mem.w === st.week && standing(st, mem.s)) return mem.s;
    var G = geo(), best = -1, gap = Infinity, last = -1;
    for (var i = 0; i < st.slots.length; i++) {
      if (!standing(st, i)) continue;
      if (st.slots[i].kind === CW_NOT_FIRST) { last = i; continue; }
      var d = Math.abs(middleOf(G, i) - refX);
      if (d < gap || (d === gap && rowOf(i) > rowOf(best))) { best = i; gap = d; }
    }
    return best >= 0 ? best : last;
  }
  function remember(slot) {
    var s = CUC.state();
    s[CW_MEM] = { w: cw.st.week, s: slot };
    CUC.setState(s);
  }
  // the keyboard's order through the pile (13): left to right, and the front row first where two
  // rows share an x
  function keyOrder(st) {
    var G = geo(), out = [];
    for (var i = 0; i < st.slots.length; i++) if (standing(st, i)) out.push(i);
    return out.sort(function (a, b) { return (leftOf(G, a) - leftOf(G, b)) || (rowOf(b) - rowOf(a)); });
  }

  // --- markup ----------------------------------------------------------------------------------

  function markup() {
    return CUC.frame('claw')
      + '<div class="bj-felt">'
      +   '<div class="cw-plate gm-plate tight">'
      +     '<div class="cw-glass" id="cwGlass" role="group">'
      +       '<i class="cw-rail" aria-hidden="true"></i><i class="cw-floor" aria-hidden="true"></i>'
      +       '<i class="cw-hole" aria-hidden="true"></i>'
      +       '<div class="cw-pile" id="cwPile" role="radiogroup" aria-label="Dolls in the machine"></div>'
      +       '<div class="cw-chute" aria-hidden="true"><i class="rim"></i><i class="wall"></i><i class="front"></i></div>'
      +       '<div class="cw-empty" id="cwEmpty" aria-hidden="true" hidden></div>'
      +       '<div class="cw-rig" id="cwRig" aria-hidden="true">'
      +         '<div class="cw-drop" id="cwDrop"><i class="cw-cable"></i>'
      +           '<div class="cw-claw" id="cwClaw"><i class="cw-head"></i><i class="cw-arm l"></i><i class="cw-arm r"></i></div>'
      +         '</div><i class="cw-cart"></i></div>'
      +     '</div>'
      +   '</div>'
      +   '<div class="hl-line" id="cwLine"></div>'
      + '</div>'
      + '<div class="cw-sack" id="cwSack"><div class="cw-heap" id="cwHeap"></div>'
      +   '<button type="button" class="cw-sell" id="cwSell" hidden></button></div>'
      + '<button type="button" class="bj-why" id="cwWhy" aria-expanded="false" aria-controls="cwPays">How it pays</button>'
      + '<div class="bj-pays" id="cwPays" hidden></div>'
      + '<div class="bj-sr" id="cwLive" aria-live="polite"></div>'
      + '<div class="bj-note" id="cwNote" hidden></div>'
      + '<div class="warnbar" id="cwErr" hidden></div>'
      + '<div class="bj-ctl" id="cwCtl"><button type="button" class="bj-btn primary" id="cwGrab" title="Grab (Enter)">Grab</button></div>';
  }

  // One doll on its place. The wrapper carries the place and the glow; the drawing inside is the
  // radio, and its own filter is the aim's outline, so the two filters stack rather than fight
  function dollHtml(st, G, slot) {
    var k = kindOf(st, st.slots[slot].kind), on = slot === cw.aim, glow = CW_GLOW[k.kind];
    return '<div class="cw-slot' + (glow ? ' g' + glow : '') + '" data-slot="' + slot + '" style="left:'
      + leftOf(G, slot) + 'px;top:' + topOf(slot) + 'px;z-index:' + zOf(slot) + '">'
      + '<div class="cw-doll" role="radio" data-slot="' + slot + '" tabindex="' + (on ? '0' : '-1')
      + '" aria-checked="' + (on ? 'true' : 'false') + '" aria-label="'
      + esc(k.name + ', sells for ' + fmtInt(k.price)) + '" style="' + (CUC.npc(k.sprite, CW_G.DOLL_H) || '') + '"></div></div>';
  }
  function slotNode(slot) { return document.querySelector('#cwPile .cw-slot[data-slot="' + slot + '"]'); }
  function dollNode(slot) { return document.querySelector('#cwPile .cw-doll[data-slot="' + slot + '"]'); }

  // --- the claw's three moves ------------------------------------------------------------------

  function placeRig(x, ms) {
    var r = el('cwRig'); if (!r) return;
    r.style.transition = ms ? 'transform ' + ms + 'ms linear' : 'none';
    r.style.transform = 'translateX(' + x + 'px)';
    cw.rigX = x;
  }
  function setDrop(dy, ms) {
    var d = el('cwDrop'); if (!d) return;
    d.style.transition = ms ? 'transform ' + ms + 'ms linear' : 'none';
    d.style.transform = dy ? 'translateY(' + dy + 'px)' : 'none';
  }
  function setArms(shut, ms) {
    var c = el('cwClaw'); if (!c) return;
    var arms = c.querySelectorAll('.cw-arm');
    for (var i = 0; i < arms.length; i++) arms[i].style.transition = ms ? 'transform ' + ms + 'ms steps(2)' : 'none';
    c.classList.toggle('shut', shut);
  }
  // a doll on the claw's clock: the same lengths and, for the claw's own moves, the same easing
  function moveDoll(node, x, y, ms, ease, fade) {
    if (!node) return;
    node.style.transition = 'transform ' + ms + 'ms ' + ease + (fade ? ', opacity ' + CW_T.fade + 'ms linear ' + (ms - CW_T.fade) + 'ms' : '');
    node.style.transform = 'translate(' + x + 'px,' + y + 'px)';
    if (fade) node.style.opacity = '0';
  }
  // The claw at rest, with nothing animating: over the aimed doll, or over the chute when the
  // machine is empty, arms open
  function restClaw(st) {
    setDrop(0, 0);
    setArms(false, 0);
    placeRig(standing(st, cw.aim) ? rigXOf(geo(), cw.aim) : CW_G.CHUTE_RIG, 0);
  }

  // --- drawing ---------------------------------------------------------------------------------

  // The whole screen from cw.st, with nothing paced. `o.pop` is the chip's own moment (a result
  // being shown for the first time), `o.ref` the x the next aim is measured from, `o.keepClaw` leaves
  // the claw where a running move has it, and `o.bagPop` names the pile that just grew
  function drawAll(o) {
    var st = cw.st; if (!st) return;
    o = o || {};
    // a restock is a new machine: last week's aim and last week's verdict are not about it. The
    // verdict's own drawing keeps its chip, since that is the press being answered
    if (st.week !== cw.week) { cw.week = st.week; cw.aim = -1; if (!o.pop) cw.chip = null; }
    if (!standing(st, cw.aim)) cw.aim = pickAim(st, o.ref != null ? o.ref : refX());
    drawGlass();
    if (!o.keepClaw) restClaw(st);
    drawSide(); drawLine(!!o.pop); drawSack(o.bagPop); drawPays(); drawCtl();
  }
  function refX() { return cw.rigX != null ? cw.rigX + CW_G.CART_HALF : geo().W / 2; }

  function drawGlass() {
    var st = cw.st, pile = el('cwPile'), glass = el('cwGlass'); if (!pile || !glass) return;
    var G = geo(), out = '', left = 0;
    for (var i = 0; i < st.slots.length; i++) {
      if (!standing(st, i)) continue;
      left += 1;
      out += dollHtml(st, G, i);
    }
    pile.innerHTML = out;
    var t = untilRestock(st);
    var empty = el('cwEmpty');
    empty.hidden = left > 0;
    empty.innerHTML = left > 0 ? '' : (t ? '<span>Restock in</span><b>' + esc(t.short) + '</b>' : '<b>Restocking</b>');
    glass.setAttribute('aria-label', left > 0
      ? 'Claw machine, ' + unit(left, 'doll') + ' left'
      : 'Claw machine, empty. ' + (t ? 'Restocks in ' + t.long : 'Restocking'));
  }

  // The heading's corner: how long until the restock, and nothing while the glass is saying it (10)
  function drawSide() {
    var side = el(KEY + 'Side'), st = cw.st; if (!side || !st) return;
    var t = untilRestock(st), empty = st.left <= 0;
    side.textContent = empty ? '' : (t ? 'Restock ' + t.short : 'Restocking');
    var said = empty ? '' : (t ? 'Restocks in ' + t.long : 'Restocking');
    side.title = said;
    if (said) side.setAttribute('aria-label', said); else side.removeAttribute('aria-label');
  }

  // The line under the glass (7): the aimed doll's price, dim, while picking; after a press, that
  // doll's price and the result, until the next doll is picked or the next press is answered. An
  // empty machine's line is blank (10), with one exception: the verdict of the press that emptied
  // it, which is the only place that catch is told. An older chip (another window emptied the
  // machine under it) is not about anything still in there, so it is not drawn
  function drawLine(pop) {
    var line = el('cwLine'), st = cw.st; if (!line || !st) return;
    var c = cw.chip && (st.left > 0 || cw.chip.last) ? cw.chip : null;
    if (c) {
      var k = kindOf(st, c.kind), won = c.result === 'win';
      var cls = won ? (CW_GLOW[c.kind] ? 'bj' : 'win') : 'lose';
      line.innerHTML = CUC.pot(k.price, !won) + '<span class="bj-chip ' + cls + (pop ? '' : ' still') + '">'
        + esc(CW_CHIP[c.result] || '') + '</span>';
      return;
    }
    var a = aimedKind();
    line.innerHTML = a ? CUC.pot(a.price, true) : '';
  }

  // THE BAG (9). The host's kinds read backwards, which is dearest first (claw.js keeps its rows
  // cheapest first and its test holds that), so a row cut off at the narrow end loses the common
  // colours rather than the rainbow. Nothing is sorted and nothing is priced here: the total is the
  // host's `bagWorth`. Not redrawn while a sale's piles are still in the air
  function drawSack(popKind) {
    var st = cw.st, heap = el('cwHeap'), sell = el('cwSell'); if (!st || !heap || !sell || cw.selling) return;
    heap.classList.remove('pop');
    var held = {}, out = '', said = [];
    (st.bag || []).forEach(function (b) { held[b.kind] = b.held; });
    var ks = (st.kinds || []).slice().reverse();
    for (var i = 0; i < ks.length; i++) {
      var k = ks[i], n = held[k.kind] || 0;
      if (n <= 0) continue;
      said.push(fmtInt(n) + ' ' + k.name);
      out += '<span class="cw-stack' + (k.kind === popKind && !CUC.reduceMotion() ? ' pop' : '') + '"><i><span style="'
        + (CUC.npc(k.sprite, CW_G.BAG_PX) || '') + '"></span></i><b>' + fmtInt(n) + '</b></span>';
    }
    heap.innerHTML = out;
    heap.setAttribute('role', 'img');
    heap.setAttribute('aria-label', said.length ? 'In the bag: ' + said.join(', ') : 'The bag is empty');
    var worth = st.bagWorth > 0 ? st.bagWorth : 0;
    sell.hidden = !said.length || !worth;
    sell.disabled = cw.busy;
    sell.textContent = 'Sell ' + fmtInt(worth);
    sell.setAttribute('aria-label', 'Sell the bag for ' + fmtInt(worth) + ' credits');
  }

  // The paytable (11): one row per price, dearest first, with the dolls at that price as a small
  // overlapping pile and the host's own three-figure chance
  function drawPays() {
    var box = el('cwPays'), ks = (cw.st && cw.st.kinds) || []; if (!box) return;
    var groups = [];
    for (var i = 0; i < ks.length; i++) {
      var g = groups[groups.length - 1];
      if (!g || g.price !== ks[i].price) groups.push(g = { price: ks[i].price, odds: ks[i].odds, kinds: [] });
      g.kinds.push(ks[i]);
    }
    box.innerHTML = groups.reverse().map(function (g) {
      var minis = g.kinds.map(function (k) { return '<span style="' + (CUC.npc(k.sprite, CW_G.FOLD_PX) || '') + '"></span>'; }).join('');
      var names = g.kinds.map(function (k) { return k.name; }).join(', ');
      return '<div class="cw-pay"><i role="img" aria-label="' + esc(names) + '">' + minis + '</i><b>' + fmtInt(g.price)
        + '</b><em>' + esc(g.odds || '') + '</em></div>';
    }).join('');
  }

  // The one button (8), and the note under it when the purse cannot pay. Whether it can is the
  // floor's own comparison (CUC.free, the mine's button asks the same), so a credit minted while
  // the screen is up opens it at once. The view carries no verdict of its own on the purse
  // (claw.js, view): a purse the floor does not know yet leaves the button open, and the host,
  // which reads the budget when the press arrives, is the one that refuses
  function drawCtl() {
    var st = cw.st, ctl = el('cwCtl'), b = el('cwGrab'), glass = el('cwGlass'); if (!st || !ctl || !b) return;
    if (glass) glass.classList.toggle('busy', cw.busy);
    var sell = el('cwSell'); if (sell) sell.disabled = cw.busy;
    var empty = st.left <= 0;
    ctl.hidden = empty;
    var cost = st.price, free = CUC.free(KEY);
    var poor = !empty && free != null && free < cost;
    var elsewhere = poor && CUC.balance() != null && CUC.balance() >= cost;
    b.disabled = cw.busy || poor || cw.aim < 0;
    b.textContent = 'Grab ' + fmtInt(cost);
    b.title = poor ? (elsewhere ? CUC.heldElsewhere : 'Not enough credits') : 'Grab (Enter)';
    var k = aimedKind();
    b.setAttribute('aria-label', 'Grab ' + (k ? k.name + ' ' : '') + 'for ' + fmtInt(cost) + ' credits');
    CUC.note('cwNote', !poor ? '' : elsewhere ? CUC.heldElsewhere + '.' : 'You need ' + fmtInt(cost) + ' credits to play.');
  }

  // --- aiming ------------------------------------------------------------------------------------

  // A doll picked by the pointer or the keyboard. The pile is not rebuilt: the radios change their
  // state in place, so the focus stays on the element it is on
  function aimAt(slot, focus) {
    if (cw.busy || !standing(cw.st, slot)) return;
    cw.aim = slot;
    cw.chip = null;
    remember(slot);
    var dolls = document.querySelectorAll('#cwPile .cw-doll');
    for (var i = 0; i < dolls.length; i++) {
      var on = Number(dolls[i].getAttribute('data-slot')) === slot;
      dolls[i].setAttribute('aria-checked', on ? 'true' : 'false');
      dolls[i].setAttribute('tabindex', on ? '0' : '-1');
    }
    placeRig(rigXOf(geo(), slot), CUC.reduceMotion() ? 0 : CW_T.aim);
    drawLine(false); drawCtl();
    var d = dollNode(slot);
    if (focus && d) d.focus();
  }
  function pileKey(e) {
    var steps = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };
    var t = e.target, slot = t && t.getAttribute ? Number(t.getAttribute('data-slot')) : NaN;
    var known = e.key in steps || e.key === 'Home' || e.key === 'End' || e.key === ' ';
    if (!known || isNaN(slot) || !cw.st) return;
    e.preventDefault();
    if (cw.busy) return;
    var order = keyOrder(cw.st), at = order.indexOf(slot);
    if (!order.length) return;
    var to = e.key === ' ' ? slot
      : e.key === 'Home' ? order[0]
        : e.key === 'End' ? order[order.length - 1]
          : order[(at + steps[e.key] + order.length) % order.length];
    aimAt(to, true);
  }

  // --- the press ---------------------------------------------------------------------------------

  // A press answered with its result. The pile still shows the doll (the state it was drawn from is
  // the one before the press), and that element is what the claw lifts
  function cwPlay(m) {
    var last = m.state.last, s = last.slot, node = slotNode(s);
    if (CUC.reduceMotion() || !node) return cwAtOnce(m);
    CUC.hold();
    var G = geo(), dy = topOf(s) - CW_G.LIFT, ax = rigXOf(G, s), dx = CW_G.CHUTE_RIG - ax;
    cw.anim = { slot: s };
    cw.chip = null;
    var line = el('cwLine'); if (line) line.innerHTML = CUC.pot(kindOf(cw.st, last.kind).price, true);
    // the rig is over the doll already, or still sliding there from a pick a moment ago: it is not
    // snapped, so a quick pick-and-press finishes the slide while the claw goes down
    setDrop(dy, CW_T.down);
    cw.timers.at(CW_T.down, function () { setArms(true, CW_T.shut); });
    var upAt = CW_T.down + CW_T.shut;
    cw.timers.at(upAt, function () {
      setDrop(0, CW_T.up);
      // a slip rides only as far as the claw has got by slipAt, at the claw's own speed, so the
      // two moves are one picture until the moment it lets go
      var ride = last.result === 'slip' ? CW_T.slipAt - upAt : CW_T.up;
      moveDoll(node, 0, -dy * ride / CW_T.up, ride, 'linear');
    });
    var topAt = upAt + CW_T.up;
    if (last.result === 'slip') return cwSlip(m, node, topAt);
    cwCarry(m, node, { topAt: topAt, ax: ax, dx: dx, dy: dy });
  }
  function cwSlip(m, node, topAt) {
    cw.timers.at(CW_T.slipAt, function () { moveDoll(node, 0, 0, CW_T.slipFall, 'ease-in'); });
    cw.timers.at(topAt, function () { setArms(false, CW_T.open); cwVerdict(m, { keepClaw: true }); });
    cw.timers.at(topAt + CW_T.open, cwDone);
  }
  // Across to the chute, then either into it or onto the pile on the way
  function cwCarry(m, node, p) {
    var drop = m.state.last.result === 'drop';
    var dropAt = p.topAt + Math.round(CW_T.carry * CW_T.dropAt);
    cw.timers.at(p.topAt, function () {
      placeRig(CW_G.CHUTE_RIG, CW_T.carry);
      if (drop) moveDoll(node, p.dx * CW_T.dropAt, -p.dy, dropAt - p.topAt, 'linear');
      else moveDoll(node, p.dx, -p.dy, CW_T.carry, 'linear');
    });
    var overAt = p.topAt + CW_T.carry;
    cw.timers.at(overAt, function () { setArms(false, CW_T.open); });
    if (drop) return cwDrop(m, node, p, dropAt);
    var fallAt = overAt + CW_T.open, inAt = fallAt + CW_T.fall;
    cw.timers.at(fallAt, function () { moveDoll(node, p.dx, -p.dy + CW_G.FALL_PX, CW_T.fall, 'ease-in'); });
    cw.timers.at(inAt, function () {
      cwVerdict(m, { keepClaw: true, ref: p.ax + CW_G.CART_HALF, bagPop: m.state.last.kind });
      placeRig(standing(cw.st, cw.aim) ? rigXOf(geo(), cw.aim) : CW_G.CHUTE_RIG, CW_T.back);
    });
    cw.timers.at(inAt + CW_T.back, cwDone);
  }
  // A drop: straight down off the claw and fading, then sharp again on its own place, which is where
  // the host says it still is (12-2)
  function cwDrop(m, node, p, dropAt) {
    var s = m.state.last.slot, downAt = dropAt + CW_T.dropFall;
    cw.timers.at(dropAt, function () {
      moveDoll(node, p.dx * CW_T.dropAt, -p.dy + CW_G.DROP_PX, CW_T.dropFall, 'ease-in', true);
    });
    cw.timers.at(downAt, function () {
      cwVerdict(m, { keepClaw: true });
      var again = slotNode(s);
      if (again) {
        again.style.opacity = '0';
        void again.offsetHeight;   // commit the 0, or the fade-in has nothing to run from
        again.style.transition = 'opacity ' + CW_T.reappear + 'ms linear';
        again.style.opacity = '1';
      }
      placeRig(p.ax, CW_T.back);
    });
    cw.timers.at(downAt + CW_T.back, cwDone);
  }
  // THE RESULT'S OWN MOMENT: the chip, the pile and the bag as the host has them, the header's
  // balance, and the read-out after it
  function cwVerdict(m, o) {
    var last = m.state.last;
    cw.chip = chipOf(m);
    drawAll({ pop: true, keepClaw: o.keepClaw, ref: o.ref, bagPop: o.bagPop });
    CUC.settle(m);
    CUC.live('cwLive', said(last));
  }
  // `last` marks the press that left the machine empty (drawLine)
  function chipOf(m) {
    var last = m.state.last;
    return { kind: last.kind, result: last.result, last: !(m.state.left > 0) };
  }
  function said(last) {
    var name = kindOf(cw.st, last.kind).name;
    if (last.result === 'win') return 'Caught ' + name + '. It is in your bag.';
    if (last.result === 'slip') return name + ' slipped out of the claw.';
    return 'Dropped ' + name + ' on the way to the chute.';
  }
  // reduced motion (12-3, 1): the end state in one go, the chip included
  function cwAtOnce(m) {
    var last = m.state.last;
    cw.chip = chipOf(m);
    drawAll({ pop: true, bagPop: last.result === 'win' ? last.kind : null });
    CUC.settle(m);
    CUC.live('cwLive', said(last));
    cwDone();
  }
  function cwDone() {
    cw.busy = false;
    cw.anim = null;
    // a push that came in while the claw was moving is drawn whole now, at rest
    drawAll();
    cwFocusAfter();
  }

  // --- selling -----------------------------------------------------------------------------------

  // ONE BUTTON, ONE MESSAGE: a sell with no kind is the whole bag (claw.js), so there is no walk
  // through the kinds the way the mine's button has to
  function cwSell() {
    if (cw.busy || !cw.st || !(cw.st.bagWorth > 0)) return;
    var heap = el('cwHeap'), sell = el('cwSell');
    if (heap && !CUC.reduceMotion()) heap.classList.add('pop');
    if (sell) sell.hidden = true;
    cwSend('sell');
  }
  // the piles finish leaving before the row is drawn empty and the balance lands
  function cwSold(m) {
    if (CUC.reduceMotion()) { CUC.settle(m); return cwDone(); }
    CUC.hold();
    cw.selling = true;
    cw.timers.at(CW_T.sold, function () {
      cw.selling = false;
      CUC.settle(m);
      cwDone();
    });
  }

  // --- the host ----------------------------------------------------------------------------------

  function lockAll() {
    var g = el('cwGlass'), b = el('cwGrab'), s = el('cwSell');
    if (g) g.classList.add('busy');
    if (b) b.disabled = true;
    if (s) s.disabled = true;
  }
  function cwSend(op, extra) {
    if (cw.busy) return;
    cw.busy = true; cw.op = op;
    lockAll();
    cw.n = CUC.post(KEY, op, extra);
    clearTimeout(cw.to);
    cw.to = setTimeout(function () {
      cw.busy = false; cw.op = null; cw.selling = false;
      CUC.err('cwErr', 'The machine didn’t respond. Try again.');
      drawSack(); drawCtl();
    }, CW_T.noReply);
  }

  function cwReceive(m) {
    var current = cw.op != null && m.n === cw.n;
    if (!current && cw.op != null) return;   // an older reply while a newer request waits
    CUC.setHeld(KEY, m);
    if (!m.state) { var awaited = current; cw.op = null; return cwFault(m, awaited); }
    var op = current ? cw.op : null;
    clearTimeout(cw.to);
    cw.op = null;
    cw.st = m.state;
    if (cw.anim) return cwAside();
    cw.timers.clear();
    cw.selling = false;
    if (current || m.error) CUC.err('cwErr', m.error || '');
    if (current && op === 'play' && !m.error && m.state.last) return cwPlay(m);
    if (current && op === 'sell' && !m.error && m.state.sale) return cwSold(m);
    cw.busy = false;
    drawAll();
    CUC.settle(m);
    cwFocusAfter();
  }
  // Mid-press, a state this screen did not ask for: the places another window emptied leave now;
  // the place the claw is on, the bag and a restock wait for cwDone, which draws cw.st whole
  function cwAside() {
    var st = cw.st, a = cw.anim, pile = el('cwPile');
    if (!pile || st.week !== cw.week) return;
    var nodes = pile.querySelectorAll('.cw-slot');
    for (var i = 0; i < nodes.length; i++) {
      var s = Number(nodes[i].getAttribute('data-slot'));
      if (s !== a.slot && !standing(st, s)) pile.removeChild(nodes[i]);
    }
  }
  // A reply with no state (games/README.md, section 5): the reason, and everything drawn stays
  function cwFault(m, awaited) {
    CUC.err('cwErr', m.error || 'The machine could not be shown. Try again.');
    if (!awaited) return;
    cw.busy = false; cw.selling = false;
    clearTimeout(cw.to);
    CUC.settle(m);
    drawSack(); drawCtl();
    cwFocusAfter();
  }

  // The keyboard, by the one rule every screen keeps (CUC.refocus). A reader who was moving through
  // the pile gets the pile back, on the doll now aimed at; anyone else gets Grab, then the arrow
  function cwFocusAfter() {
    if (CUC.current() !== 'claw') return;
    var want = cw.wantFocus;
    cw.wantFocus = false;
    var grab = el('cwGrab'), doll = dollNode(cw.aim);
    var usable = function (b) { return b && !b.disabled && !b.hidden && !el('cwCtl').hidden; };
    var target = cw.onPile && doll ? doll : usable(grab) ? grab : doll || el(KEY + 'Back');
    CUC.refocus(el('panel-claw'), target, want);
  }

  // --- the restock clock -----------------------------------------------------------------------

  // The corner's figure is minutes, so it is rewritten on the minute. When the moment passes the
  // host is asked once for the new machine: quietly, as the market asks for its next minute, so a
  // press in progress is not locked out by it and nothing waits on the answer
  function startTick() {
    stopTick();
    cw.tick = setTimeout(function () {
      cw.tick = null;
      if (cw.st && !cw.anim) {
        drawSide();
        if (cw.st.left <= 0) drawGlass();
        if (!untilRestock(cw.st) && cw.asked !== cw.st.restock && !cw.busy) {
          cw.asked = cw.st.restock;
          CUC.post(KEY, 'open');
        }
      }
      startTick();
    }, 60000 - (Date.now() % 60000));
  }
  function stopTick() { if (cw.tick) clearTimeout(cw.tick); cw.tick = null; }

  CUC.game('claw', {
    key: KEY,
    cls: 'cw',
    markup: markup,
    init: function () {
      var pile = el('cwPile');
      pile.addEventListener('click', function (e) {
        var d = e.target.closest ? e.target.closest('.cw-doll') : null;
        if (d) aimAt(Number(d.getAttribute('data-slot')), true);
      });
      pile.addEventListener('keydown', pileKey);
      el('panel-claw').addEventListener('focusin', function (e) {
        cw.onPile = !!(e.target.closest && e.target.closest('#cwPile'));
      });
      el('cwGrab').addEventListener('click', function () {
        if (this.disabled || cw.busy || !standing(cw.st, cw.aim)) return;
        // the week this pile was dealt in goes with the place: a restock between this click and the
        // host reading it deals a new pile, and the host refuses rather than judge another doll
        cwSend('play', { slot: cw.aim, week: cw.st.week });
      });
      el('cwSell').addEventListener('click', function () {
        if (this.disabled || this.hidden) return;
        cwSell();
      });
      CUC.why('cwWhy', 'cwPays');
    },
    enter: function () { cw.wantFocus = true; lockAll(); cwSend('open'); startTick(); },
    leave: function () {
      cw.timers.clear();
      clearTimeout(cw.to);
      stopTick();
      cw.busy = false; cw.op = null; cw.anim = null; cw.selling = false; cw.chip = null;
    },
    receive: cwReceive,
    credits: function () { drawCtl(); },
    // a narrower glass packs the pile closer. Never during a press: the floor does not call this
    // while the header is held, and a press holds it
    resize: function () { if (cw.st && !cw.anim) { drawGlass(); restClaw(cw.st); } },
    keys: function (e) { CUC.press(e, '#cwCtl', null, 'cwGrab', 'cwCtl'); }
  });
})();
