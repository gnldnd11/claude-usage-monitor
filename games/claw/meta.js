// The claw machine: a pile of plush Claudes in a glass box, one press at a time. The host owns the
// pile, the odds and the bag (claw.js, wired by games/claw/host.js); this file is the list row and
// the screen's own CSS. The screen is docs/claw-mockup/spec.md, and the section numbers below are
// that document's.
//
// THE BAG ROW IS THIS GAME'S OWN COPY OF THE MINE'S, NOT A SHARED ONE. The spec (9-1) asks for the
// mine's .mn-sack / .mn-heap / .mn-sell / mnSold to go up to games/casino.js now that two screens
// use them, which is the floor's own threshold (games/README.md, section 4). It was not done here,
// on purpose, and the reason is the mine's tests rather than the CSS: test/webview/games/mine.js
// reads those rules BY NAME (the 28px row, the hidden Sell, the 240ms pop) and test/themes.test.js
// names .mn-sell beside .bj-btn, so lifting them means rewriting a shipped game's checks in the same
// change that adds a new game, and a mine screen that moved by a pixel would be caught by nothing
// that is left. The values below are the mine's, figure for figure; lifting both into one rule is
// a change of its own, made with the mine's tests and a shot of the mine beside it.
'use strict';
const engine = require('../../claw');
const host = require('./host');
const tiles = require('../tiles');

// The figures the list row and the heading's tooltip print, read off the engine rather than typed:
// a price or a return written here is a second copy that a change to claw.js would leave behind
const fmt = (n) => n.toLocaleString('en-US');
const RETURN = engine.pctOf(engine.RTP.num, engine.RTP.den);

module.exports = {
  id: host.ID,
  key: host.KEY,
  name: 'Claw',
  // A SECOND LINE ON THE ROW, because a grab is not the floor's ten (docs/game-panels.md, 7-5). It
  // is the only row with one, which is the rule's own case: one row in five saying "this one costs
  // more" is information, three would be wallpaper
  sub: fmt(engine.PLAY) + ' a grab',
  icon: 'claw',
  tile: tiles.claw,
  title: 'Claw',
  hint: 'Pick a doll and grab · dearer dolls are harder to catch · every doll returns ' + RETURN,
  panel: 'games/claw/panel.js',
  cls: 'cw',
  order: host.ORDER,
  createHandler: host.createHandler,

  css: `
  /* --- Claw: a glass box on the machines' slate plate (docs/claw-mockup/spec.md) --- */
  /* THE GLASS IS THE FELT'S INNER WIDTH UP TO 200, and centred past that (1-1). The slots plate stands
     at 152 for the same reason: a machine that grows with the sidebar is a box with only its floor
     wider. 152 is the narrowest and it fits exactly: chute 38, gap 2, the pile's 110, 2 spare */
  .cw-plate{max-width:200px;margin:0 auto;}
  .cw-glass{position:relative;height:124px;overflow:hidden;border-radius:6px;
    box-shadow:inset 0 0 0 1px rgba(255,255,255,.06);}
  /* the glass itself: one pale band across it, over everything, catching no pointer */
  .cw-glass::after{content:"";position:absolute;inset:0;z-index:120;pointer-events:none;
    background:linear-gradient(115deg, transparent 62%, rgba(255,255,255,.035) 62% 70%, transparent 70%);}
  .cw-rail{position:absolute;left:0;right:0;top:4px;height:2px;background:#7e828c;z-index:90;}
  .cw-floor{position:absolute;left:38px;right:0;top:120px;height:4px;background:#2a2f36;}
  /* THE CHUTE IS TWO LAYERS AROUND THE DOLLS (3). The dark mouth is under them and the front plate
     over them (60, against the dolls' 10 to 33), so a doll dropped into it passes the black mouth and
     goes behind the plate, and the glass's own bottom edge cuts it off. That is the whole of "it went
     down the hole", drawn with no new colour */
  .cw-hole{position:absolute;left:0;top:94px;width:36px;height:30px;background:#0b1310;}
  .cw-chute{position:absolute;left:0;top:92px;width:38px;height:32px;z-index:60;pointer-events:none;}
  .cw-chute i{position:absolute;display:block;}
  .cw-chute .rim{left:0;top:0;width:38px;height:2px;background:#bbbdc7;}
  .cw-chute .wall{left:36px;top:2px;width:2px;height:30px;background:#7e828c;}
  .cw-chute .front{left:0;top:14px;width:36px;height:18px;background:#2a2f36;
    box-shadow:inset 0 1px 0 rgba(255,255,255,.08);}
  /* THE PILE. No z-index on the group, so it makes no stacking context and every doll's own z is
     read against the chute's 60 and the claw's 100 rather than inside a box of its own */
  .cw-pile{position:absolute;inset:0;}
  .cw-slot{position:absolute;left:0;top:0;}
  .cw-doll{display:block;cursor:pointer;outline:none;}
  /* GOLD ON THE TWO THAT ARE NOT A PLAIN COLOUR (4-3). The rainbow's visor reads green and the
     cosmic one sits next to navy, so in a pile showing 16px of each the colour cannot tell them
     apart and the light does. It is a drop-shadow, so it follows the outline and leaks over the
     helmets in front of a buried one. The rainbow breathes, and it is the only thing on this screen
     that moves on its own: once it is caught, the screen stands still */
  .cw-slot.g1{filter:drop-shadow(0 0 2.5px #e8b23a);}
  .cw-slot.g2{filter:drop-shadow(0 0 1px #fcecdc) drop-shadow(0 0 4px #e8b23a);
    animation:cwShine 2400ms ease-in-out infinite;}
  @keyframes cwShine{50%{filter:drop-shadow(0 0 1px #fcecdc) drop-shadow(0 0 6px #e8b23a);}}
  /* THE AIM IS AN OUTLINE ON THE DRAWING ITSELF, four one-pixel shadows that follow its alpha (5).
     The claw above it is the aim too, but the front and back rows share their x (the brick lay), so
     the claw alone cannot say which of the two it is over. Ember is what "chosen" is on this panel,
     and it is the fixed ember rather than --focus because the slate under it is the same in both
     themes. Two passes of the four is the two-pixel ring the keyboard's focus gets, and THAT ring
     is on --focus like every focus ring in the casino, which is the one place this panel leaves the
     spec (13 asks for the fixed ember there too). The floor holds two rules about it in
     test/webview/games/_chrome.js: no focus rule carries the ember as a literal, and --focus-plate
     stays the room note's alone. Dark is the ember all the same; light lowers it to #c25a34, which
     is 4.08:1 on this slate against the 3:1 a focus ring needs */
  .cw-glass:not(.busy) .cw-doll:hover:not([aria-checked="true"]){filter:drop-shadow(1px 0 0 var(--felt-dim)) drop-shadow(-1px 0 0 var(--felt-dim))
    drop-shadow(0 1px 0 var(--felt-dim)) drop-shadow(0 -1px 0 var(--felt-dim));}
  .cw-doll[aria-checked="true"]{filter:drop-shadow(1px 0 0 #e8895a) drop-shadow(-1px 0 0 #e8895a)
    drop-shadow(0 1px 0 #e8895a) drop-shadow(0 -1px 0 #e8895a);}
  .cw-doll:focus-visible{filter:drop-shadow(1px 0 0 var(--focus)) drop-shadow(-1px 0 0 var(--focus))
    drop-shadow(0 1px 0 var(--focus)) drop-shadow(0 -1px 0 var(--focus))
    drop-shadow(1px 0 0 var(--focus)) drop-shadow(-1px 0 0 var(--focus))
    drop-shadow(0 1px 0 var(--focus)) drop-shadow(0 -1px 0 var(--focus));}
  .cw-glass.busy .cw-doll{cursor:default;}
  /* THE EMPTY MACHINE: the time to the restock comes down off the heading into the middle of where
     the pile was (10), because it is the one thing the screen has left to say */
  .cw-empty{position:absolute;left:40px;right:0;top:0;bottom:4px;display:flex;flex-direction:column;
    align-items:center;justify-content:center;gap:2px;pointer-events:none;}
  .cw-empty[hidden]{display:none;}
  .cw-empty span{font-size:11px;color:var(--felt-dim);}
  .cw-empty b{font-size:16px;font-weight:700;color:#fcecdc;font-variant-numeric:tabular-nums;}
  /* THE CLAW: CSS boxes on whole pixels and no rotation (3-1). Two things move and nothing else: the
     rig along x and the drop along y. The cable is a long strip dragged down with the claw, because
     animating its height would lay the box out again every frame. The cart comes last in the markup
     so it covers the cable's top end */
  .cw-rig{position:absolute;left:0;top:0;width:30px;height:124px;z-index:100;pointer-events:none;}
  .cw-cart{position:absolute;left:8px;top:0;width:14px;height:8px;background:#bbbdc7;
    box-shadow:inset 0 -2px 0 #7e828c;}
  .cw-drop{position:absolute;left:0;top:0;width:30px;height:30px;}
  .cw-cable{position:absolute;left:14px;top:-116px;width:2px;height:126px;background:#7e828c;}
  .cw-claw{position:absolute;left:0;top:10px;width:30px;height:20px;}
  .cw-head{position:absolute;left:9px;top:0;width:12px;height:6px;background:#bbbdc7;
    box-shadow:inset 0 -2px 0 #7e828c;}
  /* open is 26 wide and shut is 18 (3-1). The arms' own transition is set by the panel, which is
     what lets it be steps(2) for both moves at two different lengths, and none at all for a reader
     who asked for less motion */
  .cw-arm{position:absolute;top:5px;width:3px;height:14px;background:#bbbdc7;}
  .cw-arm.l{left:6px;transform:translateX(-4px);}
  .cw-arm.r{right:6px;transform:translateX(4px);}
  .cw-claw.shut .cw-arm{transform:none;}
  .cw-arm::after{content:"";position:absolute;top:11px;width:3px;height:3px;background:#bbbdc7;}
  .cw-arm.l::after{left:3px;}
  .cw-arm.r::after{right:3px;}
  @media (prefers-reduced-motion:reduce){.cw-slot.g2{animation:none;}}

  /* THE BAG (9). The mine's row, value for value (see the head of this file for why it is a copy):
     28px and never folded, the piles cut off rather than wrapped, Sell small and hidden when empty */
  .cw-sack{display:flex;align-items:center;gap:10px;min-height:28px;margin-top:8px;}
  .cw-heap{display:flex;align-items:center;gap:10px;flex:1 1 auto;min-width:0;overflow:hidden;}
  /* A DOLL IS A TABLE OBJECT, so it sits on a slate square in both themes: its cream helmet on the
     light theme's white room would lose its outline */
  .cw-stack{display:flex;align-items:center;gap:2px;flex:none;}
  .cw-stack i{width:24px;height:24px;flex:none;border-radius:6px;background:#15181c;
    display:flex;align-items:center;justify-content:center;overflow:hidden;}
  .cw-stack i span{display:block;flex:none;}
  .cw-stack b{font-size:10.5px;font-weight:700;color:var(--text);font-variant-numeric:tabular-nums;}
  .cw-stack.pop{animation:bjPop .16s ease-out both;}
  .cw-sell{flex:none;height:28px;padding:0 11px;border:0;border-radius:8px;background:var(--track);
    color:var(--text);font-family:inherit;font-size:12px;font-weight:700;cursor:pointer;
    font-variant-numeric:tabular-nums;}
  .cw-sell:focus-visible{outline:2px solid var(--focus);outline-offset:2px;}
  .cw-sell:disabled{opacity:.4;cursor:default;}
  .cw-sell[hidden]{display:none;}
  .cw-heap.pop{animation:cwSold 240ms ease-out forwards;}
  @keyframes cwSold{to{transform:translate(0,-150%);opacity:0;}}
  @media (prefers-reduced-motion:reduce){.cw-heap.pop,.cw-stack.pop{animation:none;}}

  /* the paytable, behind the shared ? toggle (11): one row per price, with the dolls at it */
  .cw-pay{display:flex;align-items:center;gap:6px;height:24px;}
  .cw-pay i{display:flex;align-items:center;height:22px;padding:0 2px;border-radius:6px;background:#15181c;
    flex:1 1 auto;min-width:0;overflow:hidden;}
  .cw-pay i span{display:block;flex:none;}
  .cw-pay i span+span{margin-left:-4px;}
  .cw-pay b{flex:none;width:40px;text-align:right;font-weight:700;}
  .cw-pay em{flex:none;width:36px;text-align:right;font-style:normal;}
`
};
