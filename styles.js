// Panel webview stylesheet. Pure static CSS (no interpolation), inlined into the webview HTML via
// a <style> tag. Extracted from extension.js unchanged.
//
// *** THE WHOLE OF THIS MODULE IS ONE TEMPLATE LITERAL. A BACKTICK ANYWHERE IN IT, INCLUDING IN A
// COMMENT, ENDS THE STRING AND THE EXTENSION DOES NOT LOAD. *** That is not a style note: it has
// happened twice while the panel themes were being written, and the second time it took 35 webview
// modes down at once with a syntax error pointing at a sentence rather than at a rule. There is a
// lot of prose in here now. Name a selector or a token in plain words, never in backticks.
module.exports = `
  *{box-sizing:border-box;}
  /* NO SCROLLBAR IS DRAWN ON ANY SCREEN (2026-12-04, on the reader's call). This panel is a
     sidebar at around 300px and a gutter is width taken out of the drawing: the roster's four
     columns, the usage bars, a game's table. Scrolling itself is untouched, by wheel, trackpad,
     keys or a drag; only the bar is not painted. It covers every scroller in the document because
     the document is one webview: this stylesheet, the games' and each theme's go into the same
     head, so there is no second screen to repeat it in.
     BOTH PROPERTIES ON PURPOSE. The standard one landed in Chromium 121 and the floor here is 102
     (engines.vscode ^1.75.0), so the webkit pseudo-element is what does the work today and the
     standard one keeps it done if the engine moves under us. An unknown property is dropped
     silently, not an error, so the pair costs nothing on the old engine.
     WHAT IT CHANGES ELSEWHERE: respWidth in webview.js reads the gutter off the window to size its
     deadband, and with nothing painted that read is 0 on every platform. That is the case the
     comment there already names, the one where the bar is drawn over the content, and it is
     handled: the band falls back to its floor of 2 and the roster gets the gutter's width back. */
  *{scrollbar-width:none;}
  *::-webkit-scrollbar{display:none;}
  body{margin:0;padding:0;background:var(--shell,transparent);color:var(--text);font-size:12px;
    font-family:var(--vscode-font-family),-apple-system,"SF Pro",sans-serif;
    --card:#232326;--inner:#191919;--track:#3a3a3d;--text:#ececec;--muted:#8b8b90;
    --border:#303034;--iborder:#2c2c30;--ringtrack:#333;--bubble:#fff;--bubblebd:rgba(0,0,0,.06);
    --felt:#17462f;--felt-lo:#0f3423;--felt-ink:#f2f6f3;--felt-dim:#9fb9a9;
    /* the focus ring, as a token, because the casino writes one in eleven places (six in the shared
       chrome and five in the market's own CSS). Ember measures 6.8:1 on the dark --inner and 2.38:1
       on the light one, so the light theme lowers it (below) instead of each place deciding for
       itself */
    --focus:#e8895a;
    /* THE USAGE CARD'S ONE ACCENT, as a token, because a PANEL THEME moves it (themes/registry.js
       writes --accent under body[data-theme="<id>"]). The default is the ember this file has
       always used and the light theme does not lower it, so a reader on no theme renders what
       they have always rendered, to the byte.
       WHAT IT REACHES is the Usage chrome and only that: the three bars, the ring, the section
       glyphs, the freshness dot and the two deltas. The casino keeps --felt-*, every screen keeps
       --focus (whose value is MEASURED per theme, which is why a theme may not move it), and the
       Agents tab, the room picker and the weekly sheet keep their literals. A game that read
       --accent would be a game a theme could repaint, which games/README.md section 1 does not
       allow; test/themes.test.js checks that none does. */
    --accent:#e8895a;--accent-hi:#f0a882;
    /* the one surface that does not follow the theme: the room note's plate is rgba(0,0,0,.82)
       in light and dark alike, so the lowered light --focus would sit at 3.25:1 on it while the
       ember sits at 5.5:1. A second token rather than a literal, for the same reason as above */
    --focus-plate:#e8895a;}
  body.vscode-light{--card:#ffffff;--inner:#f6f6f7;--track:#e4e4e7;--text:#1d1d1f;--muted:#78787f;
    --border:#e7e7ea;--iborder:#ededf0;--ringtrack:#e2e2e6;--bubble:#ffffff;--bubblebd:rgba(0,0,0,.14);
    /* 4.05:1 on --inner (#f6f6f7) and 3.44:1 on --track, where ember was 2.38:1. Same role, not a
       new colour: it is tiles.js's emberLo, the pixel coin's rim */
    --focus:#c25a34;}
  body.vscode-high-contrast{--card:#000;--inner:#000;--border:#6fc3df;--iborder:#6fc3df;--text:#fff;--track:#555;}
  /* positioned because the theme's FRAME is a child of this and not of the card: the frame's
     drawing runs the full height of the panel and reaches the two outer columns the card's own
     padding does not cover (docs/panel-themes/spec.md, 5-1) */
  .wrap{padding:10px;position:relative;}
  /* 30 AT THE TOP AND 14 EVERYWHERE ELSE. The extra 16px is the band a theme's frame spills into
     from the two top corners (docs/panel-themes/spec.md, 5-1, segments C and D): with 14 the arch
     and the lantern had to sit on the header row. The panel is 16px taller for it and that is the
     price, paid once, for every theme including the free one, so the two never differ in height.
     The isolation keeps the theme's six layers in a stack of their own, so a z-index inside the
     card cannot be reached by anything outside it. --glow is a theme's rim light and is none by
     default, which is what the panel has always had. */
  /* A COLUMN, AND THE ONLY THING THAT BUYS IS A FLOOR FOR THE CRAB (2026-12-03). Every child was
     already a full-width block in source order and a column flex container lays them out the same
     way, so nothing here moved: what it adds is that free space in the card is now a quantity one
     child can claim, which is what margin-top:auto on #pm_mascot does below.
     NO SIBLING MARGIN CHANGED HANDS, and the reason is not that there was nothing to collapse.
     Flex items do not collapse margins with each other, so this switch would move the layout if
     two adjacent children had margins on facing edges. .head, .tabs and #authbar carry
     margin-BOTTOM only, which collapses with nothing either way. #pm_mascot is the one card child
     that DOES carry a margin-top of its own -- .mascot-wrap declares 2px, from the days when it
     stood inside the reading box -- and what happens to it is that the id rule below OVERRIDES it
     (an id beats a class), so the 2px is not collapsed away, it is replaced. Every gap is
     therefore the number it was in block flow, but a reader editing .mascot-wrap's margin should
     know it is being overridden rather than assume it is in force. The padding keeps parent and
     child from collapsing, as it always did.
     AND NO CHILD IS GIVEN flex:none EXCEPT THE FOUR BELOW, #gameStage DELIBERATELY NOT AMONG THEM.
     Three things hold that, and the first one alone would not. Shrinking only happens when the
     items overflow the container, and this container cannot be overflowed: it has a min-height and
     no height and no max-height, so it grows to its content and the free space is never negative.
     There is no path that gives it one either -- none of this file's media queries sets a height on
     the card and no script sets one inline. And if one arrived, a flex item's min-height resolves
     to auto, which for a scroll container of visible overflow is its content size: #gameStage would
     refuse to go under its contents even then. Measured empty it is 244 x 0 on the Usage tab and
     301 x 0 on the Agents tab, so there is nothing to squeeze in the ordinary case at all.
     THAT IS STILL A CONDITION AND NOT A PROOF. Put a height or a max-height on this card and the
     four declarations below stop being the whole story: the free space can go negative, and every
     item without flex:none becomes a candidate. #gameStage would be the first one asked. */
  .card{position:relative;background:var(--card);border:1px solid var(--border);border-radius:16px;
    padding:30px 14px 14px;box-shadow:var(--glow,none);isolation:isolate;
    display:flex;flex-direction:column;}
  .card > .head,.card > .tabs,.card > .inner,.card > #authbar{flex:none;}
  /* ...AND A THEME HAS TO REACH THE BOTTOM OF THE SIDEBAR, NOT THE BOTTOM OF THE CARD. The scene,
     the floor and the motes are children of the card, so they stop where it stops, and the card
     is only as tall as what is switched on: a reader who hides the ring and the tiles is left
     with a short painted card and a tall bare strip under it, which reads as the drawing having
     failed rather than as the panel being short. Only while a theme is worn, because an unthemed
     card stretched to the viewport is just a bigger empty box. (2026-11-28) */
  /* STILL THE USAGE TAB, and it is the one thing that did NOT travel when a theme started painting
     every screen (2026-12-01). Two measured reasons. The frame's box is the WRAP, which is the
     card's own box plus its padding, so the frame is as tall as the card is and a short card is a
     short frame rather than two posts ending in mid air. And the attribute test below matches the
     FREE theme too, because the free theme's id is written on the body like any other (html.js):
     widened, this rule stretched the card on the Agents tab, the crossroads and the mine for a
     reader who has bought nothing. Measured at a 250px sidebar: the Agents screen went from 574px
     to 1315 and the crossroads from 356 to 1315. */
  /* 21 AND NOT 20, WHICH IS THE WRAP'S PADDING PLUS ONE. At 20 the wrap comes out at exactly
     100vh and that is a scrollbar waiting for a fractional viewport: a sidebar is 577.76px tall
     at this reader's zoom, clientHeight reports 577, the wrap measures 577.76 and scrollHeight
     rounds it up to 578, so the panel scrolls by one pixel it does not have. One pixel of slack
     covers any fraction, because the fraction is always under one. The gap is at the bottom of a
     card that is already as tall as the panel, so there is nothing to see. (2026-12-02) */
  /* NOT WHILE FOLDED (1.60.3). Because the free theme carries an id too, this pin was on for every
     reader, so the chevron could never shrink the card: measured at a 300px sidebar it was 1292px
     open and 1292px folded. The owner pressed it, saw nothing get smaller, and then lost the big
     crab under a fold they did not know was on ("if it folds, fold it for real", 2026-12-30). Folded, the
     card is its own height, and a short card is the answer the chevron was asked for. */
  body.tab-usage:not(.compact)[data-theme]:not([data-theme=""]) .card{min-height:calc(100vh - 21px);}
  /* ===========================================================================================
     THE PANEL THEME'S LAYERS. The boxes are here; what goes in them is each theme's
     (themes/<id>/meta.js) and this file never learns a theme's name -- the only thing it knows is
     that a theme is an attribute on the body.

     WHAT THAT ATTRIBUTE REACHES IS TWO SCOPES AND NOT ONE (2026-12-01, themes/registry.js's
     header). A theme's SURFACES and the shell's own chrome are on body[data-theme], so they are in
     force on every screen; the Usage tab's readings stay on body.tab-usage[data-theme]. The thing
     that keeps a game's BOARD out of a theme's reach is no longer where the class happens to be:
     the felt, the walls, the series and the symbols are painted from tokens no theme may set
     (themes/registry.js, BOARD) and from the games' own literals, and every read of a surface token
     in the casino is chrome -- a label, a button, a plate, an input.

     NOTHING IS DRAWN UNTIL A THEME SAYS SO. Every layer is display:none and a theme turns on the
     ones it paints, so the free theme (which declares nothing and ships no CSS) renders this whole
     block as five empty elements and the panel is what it has always been, to the pixel.

     THE ORDER IS A NUMBER AND NOT AN ACCIDENT (docs/panel-themes/spec.md, section 4):

        1  scene    the card's own backdrop: texture, light pools, vignette
        2  floor    the landscape along the bottom of the card
        3  motes    the drifting specks
        4  THE CARD'S CONTENT.  Every reading on the panel
        5  frame    the border art.  ABOVE the content, and see the mask below
        6  badge    what the mascot wears, drawn on the crab

     FIVE AND SIX ARE OVER THE WORDS AND THAT IS NOT A SLIP. In the reference the vines and the pit
     timbers lie ON the card's corners; a frame underneath them is a frame the card paints over.
     What keeps them off the text is not the z-index, it is the MASK: the frame can only paint in
     four strips and the rest of it is transparent, so there is no stacking order in which it could
     cover a figure. The floor is the other way round and stays at 2, because a landscape is a long
     soft shape with no edge to mask to -- the ore cart is behind the stat row in the reference and
     every number on it reads.

     THE FRAME'S BOX IS THE WRAP AND NOT THE CARD. It runs the full height of the panel and its two
     outer strips are 24px wide, which is wider than the card's own padding: a frame boxed to the
     card could not reach the edge it is drawing.

     THE FLOOR IS ON THE USAGE TAB AND THE OTHER THREE ARE EVERYWHERE, and the switch below says
     which is which with the reason beside it. A game's screen has its own CSS in its own meta and
     a theme may not reach into it (games/README.md, section 1): that is held by the register's
     scope check and not by these boxes.
     =========================================================================================== */
  /* A LAYER WITH NOTHING IN IT PAINTS NOTHING, which is why there is no per-layer switch: the free
     theme gives these five elements no background at all and they render zero pixels. What the tab
     rule below decides is only WHERE they may paint, never whether a theme is on */
  .th-l{position:absolute;display:none;pointer-events:none;}
  body.tab-usage .th-l{display:block;}
  /* ...and three of the four are on every other tab as well while a theme is worn. The switch is
     under the layer boxes, below, so that each box is declared before anything turns it on */
  /* ...AND A FIXED NUMBER OF EMPTY CHILDREN IN EACH BOX (html.js: scene 2, frame 24, floor 6,
     motes 8). This one line is the whole of what the shell gives them: a theme that writes no rule
     for a child leaves it 0x0 and paints nothing, exactly as an unused layer does.
     WHY A CHILD AND NOT ONE MORE BACKGROUND LAYER. Two reasons, both measured on the first theme
     that needed them. One element's background layers share ONE animation clock, so two pieces
     that drift at different speeds cannot live in the same element. And a frame is nine-slice: each
     piece needs its own tiling (repeat-x, repeat-y, no-repeat), which a background layer can carry,
     but the POSITION of tiles of mixed sizes cannot be anchored to opposite edges at the same time.
     So a piece is an element. */
  .th-l > i{position:absolute;display:block;pointer-events:none;}
  .th-scene{inset:0;border-radius:15px;overflow:hidden;z-index:1;background:var(--scene,none);}
  .th-floor{left:0;right:0;bottom:0;height:156px;z-index:2;border-radius:0 0 15px 15px;overflow:hidden;}
  /* THE MOTES PAINT WHERE THERE IS NO TEXT, and this mask is the whole of that rule.
     Without it they are specks sitting on the figures -- a bubble over the credit figure, an ember
     over the weekly label -- and a speck on a glyph does not read as weather, it reads as dirt on the
     screen. Reported on the first render of the finished themes.
     The two bands are the card's own padding, so they hold whatever the panel's content does:
        the top    0..20, fading out by 30.  The header row starts at 30
        the bottom the last 39, fading in from 30 above the card's floor. The last line of the
                   stat row ends there: a stat tile's bottom padding (10), the inner's (13), the
                   card's (14) and the inner's border all stack under it
     A theme may not widen this. The one theme that shipped a mask of its own had a tighter one
     (an ellipse in the top right corner) and it was dropped for this, because six of the seven
     had none at all and the rule belongs to the shell rather than to whoever remembers it.
     AND TWO SIDE BANDS BESIDE THE TWO HORIZONTAL ONES (2026-11-28). Mask layers are a UNION, so
     these only add. Without them a speck is trapped in the top 30px or the bottom 39 and cannot
     rise past a frame at all: the first theme to fly anything had eight fireflies crossing the
     whole height and six of them were cut in half. 14px and not 23: .th-motes is a child of the
     CARD, so its coordinates are 10px in from the frame's, and the card's own text starts at x14. */
  .th-motes{inset:0;border-radius:15px;z-index:3;overflow:hidden;
    -webkit-mask:linear-gradient(180deg,#000 0,#000 20px,transparent 30px,
      transparent calc(100% - 39px),#000 calc(100% - 30px),#000 100%),
      linear-gradient(#000,#000) left 0 top 0/14px 100% no-repeat,
      linear-gradient(#000,#000) right 0 top 0/14px 100% no-repeat;
    mask:linear-gradient(180deg,#000 0,#000 20px,transparent 30px,
      transparent calc(100% - 39px),#000 calc(100% - 30px),#000 100%),
      linear-gradient(#000,#000) left 0 top 0/14px 100% no-repeat,
      linear-gradient(#000,#000) right 0 top 0/14px 100% no-repeat;}
  /* the content, above the first three. Written as a list of the card's own children so that a
     layer cannot be slipped between two of them by anything but this line */
  .card > .head,.card > .tabs,.card > .inner,.card > #gameStage,.card > #authbar,
  .card > #pm_mascot{position:relative;z-index:4;}
  /* ============================ DECEMBER. THE SNOW THAT FALLS ===================================
     THE SHELL'S OWN WEATHER AND NOT A THEME'S LAYER, which is why it is here rather than in the
     block above and why the register refuses a theme any rule on it. The host decides whether it
     is December at all; this file only draws what it is told (webview.js, applySnow).
     IT IS OVER THE CONTENT, AND THAT IS MEASURED. The reading box and the tab strip cover 65.6% of
     the card opaquely, so a layer under the content would be invisible over two thirds of the
     panel. Under the theme's frame is automatic: the card isolates, and the frame is outside it.
     ONE SENTENCE IT HAS TO KEEP: it does not obscure a single thing the panel answers. That is the
     mask below, and the note at .th-motes applies here word for word -- a speck on a glyph does
     not read as weather, it reads as dirt on the screen. */
  .sn-l{position:absolute;inset:0;z-index:5;border-radius:15px;overflow:hidden;pointer-events:none;
    display:none;
    /* FOUR MASK LAYERS AND MASK LAYERS ARE A UNION, so each one can only ADD. Layers 2, 3 and 4 are
       the mote mask above, character for character, so the two kinds of falling thing obey one
       rule about where a reading is. Two things differ.
       Layer 1 is new: a flat 0.35 floor over the whole card, so a flake crossing a figure is not
       cut to nothing but dimmed to about a third. Union arithmetic keeps the safe bands at full
       strength, 0.35 + 1 x 0.65 = 1.0, so nothing above is weakened by it.
       And layer 2 drops the top 2px and the bottom 8px. The motes rise and die in the middle; snow
       FALLS, so it arrives at the card's own bottom edge, and a hard cut there reads as flakes
       being deleted on a line. Eight pixels of ramp is what makes them land instead. */
    -webkit-mask:
      linear-gradient(180deg,rgba(0,0,0,.35) 0,rgba(0,0,0,.35) calc(100% - 8px),transparent 100%),
      linear-gradient(180deg,transparent 0,#000 2px,#000 20px,transparent 30px,
        transparent calc(100% - 39px),#000 calc(100% - 30px),#000 calc(100% - 8px),transparent 100%),
      linear-gradient(#000,#000) left 0 top 0/14px 100% no-repeat,
      linear-gradient(#000,#000) right 0 top 0/14px 100% no-repeat;
    mask:
      linear-gradient(180deg,rgba(0,0,0,.35) 0,rgba(0,0,0,.35) calc(100% - 8px),transparent 100%),
      linear-gradient(180deg,transparent 0,#000 2px,#000 20px,transparent 30px,
        transparent calc(100% - 39px),#000 calc(100% - 30px),#000 calc(100% - 8px),transparent 100%),
      linear-gradient(#000,#000) left 0 top 0/14px 100% no-repeat,
      linear-gradient(#000,#000) right 0 top 0/14px 100% no-repeat;}
  /* the host says it is snowing AND the reader has not asked for less motion (webview.js writes
     both halves into this one class), so eleven months of the year the eighteen boxes below are
     never laid out at all */
  body.snow-fall .sn-l{display:block;}
  .sn-l > i{position:absolute;display:block;pointer-events:none;border-radius:50%;
    animation-timing-function:linear;animation-iteration-count:infinite;}
  /* THE COLOUR IS DECIDED BY THE SURFACE AND NOT BY THE EDITOR. ink-dark is measured off the card
     after a theme is applied (webview.js, inkDark), and vscode-light is the wrong question: a dark
     panel theme on a light editor keeps that class on the body, which is a trap this file has
     already paid for once. Measured: a white speck at .55 over the dark card composites to rgb(156)
     for 5.73:1, which reads as weather. The same speck on the LIGHT card is white on white, 1.0:1,
     and simply does not exist -- and the light card is this product's reference capture. So on
     light a flake is a white centre with a --muted rim, rgb(171) at the edge for 2.29:1, which is
     the idiom the speech bubble and the burn warning already use here. No new colour either way. */
  body.ink-dark .sn-l > i{background:var(--bubble);opacity:.55;}
  body:not(.ink-dark) .sn-l > i{opacity:.62;
    background:radial-gradient(circle at 50% 50%,var(--bubble) 0 40%,var(--muted) 52%,transparent 76%);}
  /* THREE SETS, AND WHAT SEPARATES THEM IS DISTANCE. A flake that falls 196px and one that falls
     308px cannot share a keyframe set, because the travel is in the transform. Bigger falls faster
     (18 to 34px a second), the sideways drift runs two to three cycles inside one fall and is
     deliberately lopsided, and the ends fade so nothing pops into being mid-card.
     TRANSFORM AND OPACITY ONLY. No layout or paint property is animated, so the whole thing runs
     off the main thread and costs zero JS a frame. */
  @keyframes sn-a{
    0%{transform:translate(0,-8px);opacity:0}   9%{opacity:1}
    27%{transform:translate(5px,46px)}  52%{transform:translate(-4px,100px)}
    76%{transform:translate(4px,152px)} 88%{opacity:1}
    100%{transform:translate(-2px,196px);opacity:0}}
  @keyframes sn-b{
    0%{transform:translate(0,-8px);opacity:0}   8%{opacity:1}
    24%{transform:translate(7px,58px)}  49%{transform:translate(-6px,128px)}
    74%{transform:translate(6px,196px)} 89%{opacity:1}
    100%{transform:translate(3px,252px);opacity:0}}
  @keyframes sn-c{
    0%{transform:translate(0,-8px);opacity:0}   7%{opacity:1}
    22%{transform:translate(9px,70px)}  44%{transform:translate(-8px,146px)}
    68%{transform:translate(8px,222px)} 90%{opacity:1}
    100%{transform:translate(-5px,308px);opacity:0}}
  /* EIGHTEEN, AND THE ORDER IS THE SPEC. The cut below comes in from the END of the list, so the
     first six have to divide the width and the height between them on their own; a list sorted by
     position would stack every surviving flake down one side at a narrow width.
     top IS A PER CENT because the card is 359 to 1290px tall depending on what is switched on and
     how long the sidebar is. Pinned in px the flakes would leave a bare strip at the bottom of a
     tall card, which is the same mistake the scene's layers are written in px to avoid -- the
     opposite way round, because here the box IS the thing that stretches. It is also what makes
     this agree with the crab's drop for free: a card that grows hands the new space to the sky and
     the sky already has flakes in it.
     The periods share no common factor, so the eighteen never line up again after the first pass. */
  .sn-l > i:nth-child(1){left:8%;top:-2%;width:3px;height:3px;animation-name:sn-b;animation-duration:9.7s;animation-delay:0s}
  .sn-l > i:nth-child(2){left:27%;top:18%;width:2px;height:2px;animation-name:sn-a;animation-duration:10.7s;animation-delay:-2.3s}
  .sn-l > i:nth-child(3){left:46%;top:38%;width:4px;height:4px;animation-name:sn-c;animation-duration:11.1s;animation-delay:-5.1s}
  .sn-l > i:nth-child(4){left:64%;top:56%;width:3px;height:3px;animation-name:sn-b;animation-duration:11.3s;animation-delay:-1.7s}
  .sn-l > i:nth-child(5){left:82%;top:72%;width:2px;height:2px;animation-name:sn-a;animation-duration:8.9s;animation-delay:-6.3s}
  .sn-l > i:nth-child(6){left:92%;top:88%;width:3px;height:3px;animation-name:sn-c;animation-duration:13.3s;animation-delay:-3.1s}
  .sn-l > i:nth-child(7){left:17%;top:8%;width:2px;height:2px;animation-name:sn-a;animation-duration:7.1s;animation-delay:-4.7s}
  .sn-l > i:nth-child(8){left:55%;top:46%;width:4px;height:4px;animation-name:sn-c;animation-duration:9.1s;animation-delay:-7.9s}
  .sn-l > i:nth-child(9){left:74%;top:64%;width:3px;height:3px;animation-name:sn-b;animation-duration:8.3s;animation-delay:-2.9s}
  .sn-l > i:nth-child(10){left:4%;top:28%;width:2px;height:2px;animation-name:sn-a;animation-duration:12.7s;animation-delay:-1.1s}
  .sn-l > i:nth-child(11){left:36%;top:80%;width:3px;height:3px;animation-name:sn-b;animation-duration:14.9s;animation-delay:-8.7s}
  .sn-l > i:nth-child(12){left:68%;top:4%;width:2px;height:2px;animation-name:sn-a;animation-duration:9.7s;animation-delay:-5.9s}
  .sn-l > i:nth-child(13){left:88%;top:50%;width:4px;height:4px;animation-name:sn-c;animation-duration:10.9s;animation-delay:-3.7s}
  .sn-l > i:nth-child(14){left:23%;top:68%;width:3px;height:3px;animation-name:sn-b;animation-duration:11.7s;animation-delay:-6.7s}
  .sn-l > i:nth-child(15){left:48%;top:14%;width:2px;height:2px;animation-name:sn-a;animation-duration:13.1s;animation-delay:-9.3s}
  .sn-l > i:nth-child(16){left:79%;top:34%;width:3px;height:3px;animation-name:sn-c;animation-duration:15.7s;animation-delay:-4.3s}
  .sn-l > i:nth-child(17){left:12%;top:60%;width:2px;height:2px;animation-name:sn-a;animation-duration:16.3s;animation-delay:-7.1s}
  .sn-l > i:nth-child(18){left:60%;top:92%;width:3px;height:3px;animation-name:sn-b;animation-duration:17.9s;animation-delay:-11.3s}
  /* HOW MANY SURVIVE: TWO AXES, WIDTH AND HOW MUCH ELSE IS ALREADY MOVING.
     The density that holds across widths is one flake per 16 to 20px of card (182/9 = 20.2,
     230/14 = 16.4, 350/18 = 19.4), so the width axis is three steps.
     THE SECOND AXIS IS NOT "HAS A THEME BEEN BOUGHT", and that distinction is the whole reason
     this is a class rather than an attribute selector. A theme attribute is on the body for EVERY
     reader, the free theme included -- it has an id of its own and the host resolves it like any
     other -- so a rule written against the attribute being non-empty would quietly thin the snow
     for people who have bought nothing, whose panel has almost nothing moving on it. That misread
     is what put the crab on the wrong floor earlier in this release, and it is the same selector.
     What the thinning is actually about is a budget: the forest already runs 32 animations (22
     frame pieces, 8 motes, 2 scene children), and 18 more makes 50 with TWO kinds of falling
     particle in the air at once. So a theme that brings its own motion says so, in a property of
     its own, and the webview turns that into this class (webview.js, snowBusy). A theme that
     brings none, and the free theme, are not asked and keep the full count. */
  .sn-l > i:nth-child(n+15){display:none}
  body.narrow .sn-l > i:nth-child(n+10){display:none}
  body:not(.wrapcols) .sn-l > i:nth-child(n+19){display:none}
  body.sn-busy .sn-l > i:nth-child(n+10){display:none}
  body.sn-busy:not(.wrapcols) .sn-l > i:nth-child(n+15){display:none}
  body.sn-busy.narrow .sn-l > i:nth-child(n+7){display:none}
  /* ============================ AND NOTHING SETTLES =============================================
     IT ONLY FALLS, AND THAT IS A DECISION RATHER THAN AN OMISSION. A second half of this shipped
     in 1.47.0: snow lying along the top edge of the tab strip, the reading box and the stat row,
     grown out of a depth the host integrated against the clock. The user looked at it on a real
     install and said to take it out (2026-12-03). So it is deleted and not switched off -- the
     three pseudo-elements it was drawn in, the depth custom property, the per-shelf gates and the
     host's depth are all gone, and the register has handed those three boxes back to the themes.
     WHAT WAS WRONG WITH IT WAS NOT THE GEOMETRY. Every figure in it had been measured and the
     ridge was continuous; it still looked bad on the panel it was drawn on. So DO NOT BUILD IT
     AGAIN off a reading of the code: there is nothing left here to fix, and the reason it went is
     a judgement that only the user can reverse.
     December still has weather in it. It just does not pile up anywhere. */
  /* THE CRAB TAKES THE SLACK, WHICH IS THE WHOLE OF BUNDLE A3 (2026-12-03). The card is stretched
     to the sidebar (min-height above) and nothing inside it stretches, so a tall sidebar left a
     flat painted strip under the readings. --mascot-drop:auto hands that strip to this one box,
     and what is left above it reads as sky rather than as a gap, because there is now something
     standing at the bottom of it.
     HOW BIG THE STRIP IS, MEASURED, AND IT IS NOT ONE NUMBER. It is the viewport less the card's
     own content height and less the 21px the min-height already gives back, and the content height
     moves with the WIDTH because .inner does. Probed at dpr 1, forest, Usage, signed in, by
     summing the card's own children against .inner's measured height:
         width 170   strip = vh - 585      (.inner 326)
         width 232   strip = vh - 549      (.inner 290)
         width 250   strip = vh - 549      (.inner 290)
         width 294   strip = vh - 524      (.inner 265)
         width 351   strip = vh - 511      (.inner 252)
         width 500   strip = vh - 511      (.inner 252)
     Checked against the render rather than left as arithmetic: at 294 the card comes out 1292 tall
     and this box probes 88 x 74 at y1198, and 409 (where it would sit with no slack) plus 789 (the
     card's height less its 503px of content) is 1198 exactly. The same check holds at 170 and 351.
     BEFORE A3 THE STRIP WAS BIGGER, because the crab was inside .inner and so it was not part of
     what the card had to be tall enough for: at 294 the content came to 435 and the strip was
     vh - 456, which is 352px of the reader's 808px sidebar. That 352 is the band this bundle was
     opened for. Any figure near 198px, or any claim that the formula is width-independent, is from
     the 1.47.0 spec and was never reproduced at any width.
     --mascot-foot IS THE THEME'S AND NOT THE SHELL'S. The ground is a theme's drawing, so only a
     theme knows how far up its own grass the crab's feet belong, and the forest's own block says
     what its number is measured against. Written here the shell would stand the crab in mid air on
     the next theme, so the default is 0.
     AND IT IS A margin-bottom, SO IT IS MEASURED FROM THE CONTENT BOX AND NOT FROM THE CARD'S
     FLOOR. The card's padding-bottom stacks under it, so the crab's real distance from the card's
     bottom edge is this value PLUS 14px, and a theme that picks its number by looking at the
     card's edge sets it 14px too high. That is half of why the forest's first value was wrong (the
     other half was a ground line taken from the wrong place), and the two together hung the crab
     52px in the air. The arithmetic that fixes it is written out in themes/forest/meta.js beside
     the value, in the terms a theme author actually has: the padding box's floor, the card's
     padding-bottom, and where the feet are wanted.
     THE DROP IS OPT-IN, AND --mascot-drop EXISTS ONLY TO MAKE IT SO. A theme that draws ground
     declares it as auto and gets the strip; every other theme leaves it 0 and the crab stays put.
     Three reasons, and the first is the one that matters:
        A CRAB THAT GOES DOWN HAS TO LAND ON SOMETHING, and the ground belongs to the theme. Only a
        theme that paints a floor can catch it, so only a theme that paints a floor may ask for it.
        Dropped by the shell, the crab stands at the bottom of a blank card.
        AND "A THEME IS WORN" IS NOT WHAT [data-theme]:not([data-theme=""]) MEANS. This is the trap
        that made the 1.47.0 spec wrong, so it is written down rather than left to be re-derived:
        THE FREE THEME HAS AN ID OF ITS OWN. The host resolves it exactly like a bought one and the
        shop's push writes it on the body, so in a shipped panel that attribute is never the empty
        string and the selector above is in force for a reader who has bought NOTHING. The
        min-height is one of those rules -- the card is already a full viewport tall for everybody,
        which is 1.44.0's behaviour and not this bundle's to change -- so an unconditional
        margin-top:auto here moved the crab for the whole install base. Measured on the free theme
        at 294 wide, it went from (167,264) to (103,621), onto the floor of a card with nothing
        drawn on it. Every rule scoped on a theme being present has to be read as including the
        free one, and the id itself is never written in this file: the test suites count selector
        strings out of this sheet and a sentence naming one answers for a rule that is not there.
        AND IT KEEPS THE SIX RETIRED THEMES AS THEY ARE. cyberpunk, matrix, market, mine, ocean and
        space declare no --mascot-foot, so a shell-wide drop would bury the crab 8 to 30px into
        their ground. Opt-in means they are not asked: nobody who bought one sees their panel
        change, and no value has to be invented for a theme that is no longer sold.
     WHAT STILL CHANGES FOR THEM, because this is not nothing and the next reader deserves the
     number: the crab is out of .inner in the MARKUP for every theme, so on the free theme it moves from
     (167,264) to (103,409) at 294 -- down 145 and left 64, out of the reading box's right column
     and centred directly under the box. The card's height is unchanged. That is inherent to moving
     the element and is not something a variable can gate.
     Z-INDEX 4 ABOVE IS LOAD-BEARING TWICE, and it was free while this box lived inside .inner.
     Left at auto it would paint in the z-index:0 step, which is BELOW .th-floor (2) and .th-motes
     (3): the crab would stand behind the grass it is supposed to stand in front of, with fireflies
     in front of it. And .th-badge declares z-index:6 inside this box, which only stays inside it
     while this box is a stacking context -- at auto the badge would escape into the card's own
     context and paint over the theme's frame. */
  #pm_mascot{margin-top:var(--mascot-drop,0px);margin-bottom:var(--mascot-foot,0px);align-self:center;}
  /* THE TWO GATES .ringbox USED TO BE, AND WHY THEY HAVE TO BE WRITTEN NOW (2026-12-03).
     This box was the last child of .ringbox until A3, and .ringbox was not only an alignment box:
     it was the path by which two different things reached the crab, and moving the crab out cut
     both. Neither is a judgement about where the crab looks best; each is a measurement.
        OFF THIS TAB there is no ground to stand on. .th-floor is turned on by exactly one rule
        (body.tab-usage .th-l, above) and the two layers that follow every tab are the scene and
        the motes, so the grass does not exist on the Agents tab or on any of the five screens in
        the games area. Probed on the Agents tab with a theme worn, .th-floor comes back 0 x 0
        while .th-scene is 329 x 616. A crab hanging in the air over a painted wall is worse than
        the band A3 set out to fill, and nobody asked for a crab on those six screens: the band is
        a Usage-tab fact. Hiding used to be automatic because #panelUsage is display:none off this
        tab and this box was inside it.
        FOLDED, the crab was collapsed along with the ring: .compact .ringbox goes to max-height:0
        with overflow:hidden and this box was inside it. It is NOT restored here to save card
        height, and that correction is worth keeping -- until 1.60.3 the min-height pinned the card on
        every Usage tab, so folding did not shrink it at all (probed at 294, forest: 1292 tall folded
        and unfolded, with .inner going 265 to 153 inside it); folded, the card is its own height now
        (the pin near the top of this sheet). What the fold buys is the readings
        getting out of the way, and a 74px crab standing in a folded panel is the one thing on it
        that is not a reading and did not get out of the way. The chevron means show me less of
        this; it did not use to have to say so about the crab, and this is that sentence.
     display:none and not visibility or an opacity: a hidden flex item is out of the layout
     entirely, so the slack it was claiming goes back to the bottom of the card, which is the state
     these two cases are restoring. The same thing happens when the reader unticks Mascot in the
     settings (webview.js, applyPanelVis), and that one is their own choice.
     THE FOLD HALF IS SCOPED ON THE FOLD ALONE AND NOT ON THE TAB AS WELL, which is this file's own
     idiom for the fold (.compact .ringbox, .compact .body, .compact .card) and is also the honest
     scope: the first half of this rule has already taken every tab but this one, so the tab is not
     a condition the fold needs to repeat. It matters because the tab-and-fold prefix means
     something specific in this file -- it is what the fold hides that is a READING, and
     test/webview/games/_chrome.js counts rules under it and expects exactly one, the stat tiles.
     The crab is not a reading and this is not the fold compressing one; it is the fold keeping the
     height it already had. */
  body:not(.tab-usage) #pm_mascot,.compact #pm_mascot{display:none;}
  /* THE FRAME, AND THE FOUR STRIPS IT MAY PAINT IN. Everything outside them is masked away, which
     is what lets this layer sit over the card's content: there is no overlap to resolve.

     ITS BOX IS THE WRAP AND THE MASK IS THE CARD. The art is drawn in the wrap's own coordinates,
     which is where it was composed, and the mask is what keeps it on the card. The alternative
     was tried and dropped: moving the BOX to the card means every right-hand coordinate has to be
     re-anchored, and a group that was composed on one axis (a chain, a hood and a lamp body all
     centred on x234) comes apart the moment each layer is re-anchored by its own width.

     THE STRIPS ARE THE CARD'S OWN PADDING, which is where a frame can paint without touching a
     figure, and writing them as the padding rather than as measured numbers is what stops them
     drifting when the layout moves. The card sits at x10..240 inside the wrap, so:

        left    x  10..24    the card's left padding
        right   x 227..240   the card's right padding (13 of it, the mockup's own figure)
        top     y  10..40    the card's top padding, 52px deep into each corner, where an arch or
                             a hanging lamp spills in. It ENDS above the header row
     The art loses its outer 10px to this, which was drawn for the wrap's wider strips. That is a
     post 12px wide instead of 22, and it reads the same, because a post is a vertical gradient.

     The top padding is 30 and not 14 FOR THIS: at 14 that band was the header row. The panel is
     16px taller for it, for every theme including the free one, so the two never differ in height.

     THIS WAS WIDENED TO THREE BANDS ON 2026-11-28 AND PUT BACK THE SAME DAY, which is the only
     reason that attempt is written down here: THE SIX RETIRED THEMES ARE DRAWN AGAINST THESE FOUR
     STRIPS. Widening the window does not re-reveal art that was merely clipped, it reveals art that
     was never composed to be seen. Rendered on ocean, which the reader is wearing
     (tools/shoot-panels.mjs --only usage --panel-theme ocean): a bright blue fragment appeared at
     x465..500 y20..70 with nothing to read it as, and a blue band at x480..690 hung out below the
     card's floor. Both read as a fault rather than as a frame. Those figures are the SHOT's pixels
     (702 wide for a 250px panel), not CSS pixels, which is how that render is measured.
     SO A THEME THAT NEEDS A DIFFERENT WINDOW WIDENS IT ITSELF, in its own block, for itself alone
     (themes/forest/meta.js, and themes/README.md section 3 for the one condition on that). One
     theme reaching past the shell is cheaper than six themes' frames breaking. */
  /* CLIPPED, LIKE THE OTHER THREE LAYERS. The scene, the floor and the motes have always carried
     overflow:hidden and this one did not, and it is the only layer whose pieces are PUT AGAINST
     THE EDGE, and the front pieces SWAY. Measured at a 277px sidebar: forest's two swaying pieces
     reach x -2.12 and x 279.19 in a 277px page at the ends of their travel, and sampling the page
     for two and a half seconds finds it 2px too wide in 28 frames out of 60. That is the whole of
     "a scrollbar keeps appearing and I cannot see why": it is there for half of every sway and
     gone for the other half. That scrollbar then costs the page its own height, and the Usage card
     below is pinned to the viewport, so the horizontal one brings a vertical one. Nothing is lost:
     the layer's box is the WRAP, which is the panel, so what is clipped here was being clipped by
     the window anyway. (2026-12-02) */
  .th-frame{inset:0;z-index:5;overflow:hidden;
    -webkit-mask:linear-gradient(#000,#000) left 10px top 10px/14px calc(100% - 20px) no-repeat,
      linear-gradient(#000,#000) right 10px top 10px/14px calc(100% - 20px) no-repeat,
      linear-gradient(#000,#000) left 10px top 10px/52px 30px no-repeat,
      linear-gradient(#000,#000) right 10px top 10px/52px 30px no-repeat;
    mask:linear-gradient(#000,#000) left 10px top 10px/14px calc(100% - 20px) no-repeat,
      linear-gradient(#000,#000) right 10px top 10px/14px calc(100% - 20px) no-repeat,
      linear-gradient(#000,#000) left 10px top 10px/52px 30px no-repeat,
      linear-gradient(#000,#000) right 10px top 10px/52px 30px no-repeat;}
  /* THE BADGE'S BOX IS THE MASCOT'S BOX, to the pixel, and a theme places its drawing inside it.
     It is drawn for the QUIET crab and for no other: the head is somewhere different in each of
     the eight drawings (the burn-rate bubble needs eight offsets for exactly that, every one
     computed from the file -- .mascot-wrap[data-state] below, and test/panel-css.test.js), and a
     hat that floats beside the head is worse than no hat. So the other seven states switch it off
     below rather than wearing it in the wrong place. SINCE 1.53.1 NOTHING DRAWS THE QUIET SCENE AS
     idle (the floating Claude took that place), so this is not seen at all: kept rather than
     removed because the retired themes still paint it, and it is right again the day idle is (shop.js,
     the note where its row was). */
  /* NOT a .th-l: that class is the four boxes the Usage tab switches on, and this one lives inside
     the mascot's box, which only exists on that tab anyway */
  .th-badge{position:absolute;pointer-events:none;left:0;top:0;width:88px;height:74px;z-index:6;}
  .mascot-wrap:not([data-state="idle"]) .th-badge{display:none;}
  /* a theme with something IN the ring (an orbiting point of light). Off everywhere else, so the
     ring is the ring it has always been */
  .th-orbit{position:absolute;inset:0;display:none;pointer-events:none;}
  /* THREE OF THE FOUR LAYERS PAINT ON EVERY TAB, while a theme is worn (2026-12-01).
     A theme that painted one screen out of five was a theme the reader read as not applied, and
     they were right. What goes everywhere is the frame, the backdrop and the specks: the frame is
     masked to the card's padding ring, the backdrop sits behind the card's content, and the specks
     are masked to that same ring, so not one of the three can land on a reading whichever screen is
     open.
     THE LANDSCAPE IS THE ONE LEFT OUT and it is the only one that could not come along: every
     object on it is anchored to the card's floor and composed to fit the bottom 34px that the STAT
     ROW leaves free (themes/README.md, section 3). No other screen has that band, so the ground
     would be drawn across a game's own bottom row instead of under the panel's numbers.
     Written as the three classes rather than as .th-l with the floor switched back off: a rule that
     gives and a rule that takes away are two places to read before knowing what paints. */
  body[data-theme]:not([data-theme=""]) .th-frame,
  body[data-theme]:not([data-theme=""]) .th-scene,
  body[data-theme]:not([data-theme=""]) .th-motes{display:block;}
  /* THE ONE PIECE OF MOTION A THEME IS ALLOWED, and the guard that stops it is the shell's rather
     than each theme's: a rule a theme has to remember is a rule six themes out of seven will
     forget. The layers animate, so do their two pseudo-elements, AND SO DO THEIR CHILDREN AND THOSE
     CHILDREN'S PSEUDO-ELEMENTS (2026-11-28, when the pieces became elements above): ".th-l *" does
     NOT reach a child's ::before, so the list is written out rather than left to look complete. */
  @media (prefers-reduced-motion:reduce){
    .th-l,.th-l::before,.th-l::after,.th-l *,.th-l *::before,.th-l *::after,
    .th-orbit,.th-orbit::before,.th-orbit::after,
    .th-orbit *,.th-orbit *::before,.th-orbit *::after{animation:none !important;}}
  /* ...AND THE SNOW IS A SEPARATE RULE BECAUSE THE SNOW LAYER IS NOT ONE OF THOSE LAYERS. Written
     at the same specificity as the rule that shows it, so it wins on order rather than by accident.
     Now that nothing settles, December is movement and nothing else, so a reader who asked for
     less motion gets no snow at all rather than part of it. The webview also keeps the falling
     class off entirely in this state, so this is the second of two locks on the same door. */
  @media (prefers-reduced-motion:reduce){
    body.snow-fall .sn-l{display:none;}}
  /* A THEME WITH A LANDSCAPE NEEDS THE BOARD TO SHOW IT, and the shell writes that once rather than
     every theme writing the same line (docs/panel-themes/reach-and-preview.md, 2-3). The surface a
     theme puts on the board is then its own (an ::before, a gradient, nothing at all).
     ON THE USAGE TAB, AND IT IS THE ONE RULE IN THIS BLOCK THAT STAYED THERE when the rest of a
     theme went everywhere (2026-12-01). ".inner" is also the room, the crossroads, the shop and
     every game's own panel, so this is the line between a theme painting those screens and a theme
     painting THROUGH them: off this tab they keep an opaque floor, in the theme's own --inner, and
     what the reader sees of the drawing there is the card's padding ring, which is exactly where
     the frame and the specks are masked to. A transparent game panel would put a landscape and
     eight drifting fireflies behind the blackjack felt and the mine's rock. */
  body.tab-usage[data-theme]:not([data-theme=""]) .inner{background:transparent;}
  /* folded, the stat row is gone and there is no ground for a landscape to stand on */
  .compact .th-floor{height:0;}
  .head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:13px;}
  .brand{display:flex;align-items:center;gap:8px;min-width:0;}
  .ttl{min-width:0;flex:1 1 auto;overflow:hidden;}
  .ttl .t2{color:var(--muted);font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
  /* A FIXED BOX, 44 x 44, and the drawing is fitted into it bottom-first, the same rule the big
     mascot follows (.mascot-wrap below), so the two crabs stand on their floors the same way.
     It is a box and not a width because the header's height is this element's now that the title
     is gone: a width of 44 with height:auto renders every drawing's own ratio, so a squarer crab
     would make the whole panel taller and take the speech bubble with it (.bubble is placed
     against this box).
     IT WAS 34 UNTIL THE CRAB PUT A HAT ON. 34 was the button height docs/game-panels.md section 2
     uses and it cleared the old crab.png (261x195, 32.86 tall at width 44) with room to spare. The
     winter drawing is crab-winter.png, 264x262, all but square, and in a 34-tall box object-fit
     fits it by HEIGHT instead of width: the picture lands 34.3 x 34 and the crab inside it reads
     31.7px across where it used to read 41.1. The body is 93.5% of the old canvas's width and
     92.4% of this one's, so the width is the thing that holds the body's size, and the only way to
     keep 44 of it is a box that is 43.67 tall or more. 44 is that, and square, which is what the
     drawing is. The whole cost is 10px of header. */
  .mascot{position:relative;flex:none;height:44px;display:flex;align-items:flex-end;}
  .mascot img{width:44px;height:100%;object-fit:contain;object-position:bottom;image-rendering:pixelated;display:block;}
  /* THE SPEECH BUBBLE, AND THE FIVE DECLARATIONS AT THE END OF IT THAT KEEP IT A DIV.
     It is a button since the weekly letter (html.js says why), and a button arrives with a
     user-agent sheet: appearance, font, margin and text-align are the four it brings that this
     rule did not already override. The fifth is this rule's OWN line-height, which the font
     declaration takes with it: font is a shorthand, so it resets line-height to the shorthand's
     initial value, and the line-height of 0 written above it was being undone (measured: computed
     line-height read normal, not 0px). It is declared after font for that reason, not before. The
     effect was invisible -- the svg is display:block, so the box has no line box to be the height
     of -- which is exactly why it is written down: what is being promised here is that the heart
     state renders the pixel it has always rendered (fifty-one weeks out of fifty-two nothing here
     changes at all), and a declaration that quietly stopped applying is that promise read off a
     rule that no longer says it. display is not in the list: an absolutely positioned inline-block
     is blockified by the same rule that blockified the div. */
  .bubble{position:absolute;top:-10px;right:-13px;background:var(--bubble);border:1px solid var(--bubblebd);
    border-radius:8px;padding:3px 4px;box-shadow:0 2px 5px rgba(0,0,0,.2);
    -webkit-appearance:none;appearance:none;font:inherit;margin:0;text-align:inherit;color:inherit;
    line-height:0;cursor:default;}
  .bubble svg{width:12px;height:12px;display:block;}
  /* ...AND WHAT A WAITING LETTER DOES TO IT. The glyph goes from 12 to 14 and the padding from
     3/4 to 5/6, which takes the bubble from 22x20 to 28x26 (measured in the real panel at 351;
     the earlier note said 20x18 and 26x24, which is the content and the padding without the 1px
     border on each side). NOTHING IS PUSHED BY IT: the box is position:absolute, so it is out of
     the flow, and it is pinned by its RIGHT edge, so the six extra pixels of width grow towards
     the crab and away from the credits button. The measurement says so -- the box is at x 60..82
     as a heart and x 54..82 as a letter, and .head, .mascot img and the credits button are at the
     same place in both.
     WHAT THE SIX EXTRA PIXELS OF HEIGHT DO IS CROSS THE CREDITS BUTTON, and the earlier note's
     "it does not overlap" was about the width. Pinned at the top, the box grows DOWN: y 31..51 as
     a heart, y 31..57 as a letter, and the credits button's box starts at y 54. So the two boxes
     overlap 5 x 3 px, and the coin's own 16x16 box (at 80,55) by 2 x 2. No ink touches: the 8px
     radius puts the bubble's bottom-right arc centre at (74,49), and the nearest corner of the
     coin, (80,55), is 8.49px from it against a radius of 8. The box-shadow (0 2px 5px) does pass
     over the coin, which is 20% black blurred over a figure that is already there, and it is the
     only part of this that is drawn outside the box at all.
     The border is the one colour here that is not a token. --bubblebd is a shadow of the border
     rather than a colour (rgba black at 6% and 14%), and the point of this state is that it reads
     as a different OBJECT and not as the same object slightly larger. #c25a34 is the glyph's own
     measured colour (icons.js) rather than a second one. */
  .bubble.letter{padding:5px 6px;border-color:#c25a34;cursor:pointer;}
  .bubble.letter svg{width:14px;height:14px;}
  /* ...AND SINCE 1.54.0 IT SAYS SO IN WORDS. While a recap is waiting the bubble is a speech
     bubble: the glyph and a line beside it, standing off the crab's upper right (left 29) and 22
     tall, y 31..53 in the panel, which is clear of the credits row at 54. Three widths, chosen by
     measurement in webview.js (fitBubble, the fitCredits ladder): the long line, the short one
     (fit1), and the glyph alone in the old right-pinned place (fit2). Measured in the mockup at
     SF: 155 x 22 long at a 351 sidebar, 98 x 22 short at 250, 28 x 26 glyph at 170.
     #1d1d1f IS A LITERAL ON PURPOSE. The bubble's own ground is white on every theme (--bubble is
     #fff in the dark and the light block alike, and no panel theme moves it), so the text is the
     light theme's ink on white, 16.83:1, rather than a token that a dark editor theme would turn
     white on white. */
  .bubble .say1,.bubble .say2{display:none;}
  .bubble.letter.say{right:auto;left:29px;display:flex;align-items:center;gap:5px;padding:3px 8px 3px 6px;}
  .bubble.letter.say .say1{display:block;}
  .bubble.letter.say.fit1 .say1{display:none;}
  .bubble.letter.say.fit1 .say2{display:block;}
  .bubble.letter.say.fit2{left:auto;right:-13px;padding:5px 6px;}
  .bubble.letter.say.fit2 .say2{display:none;}
  .bubble.say span{font-size:11px;font-weight:600;line-height:14px;white-space:nowrap;color:#1d1d1f;}
  /* ONE POP, ON THE FIRST PAINT AFTER IT ARRIVES, AND THEN NOTHING. A pulse would be a loop in the
     header of a panel that is open all day, which is the one thing the product's own rule about
     motion refuses (a mark that never stops is a mark the reader stops seeing). transform only, so
     it runs on the compositor and lays nothing out: a padding animation would be a layout a frame.
     The class is taken off on animationend (webview.js), so a later push cannot replay it. */
  .bubble.pop{animation:bubPop .24s cubic-bezier(.2,.8,.2,1);}
  @keyframes bubPop{0%{transform:scale(.6)}60%{transform:scale(1.14)}100%{transform:none}}
  /* the ring stands OUTSIDE the bubble, on the card, because the bubble is 26px of white with a
     glyph filling it and an inset ring would be drawn over the envelope. --focus is measured per
     editor theme (see the token) and is the one a theme may not move */
  .bubble:focus-visible{outline:2px solid var(--focus);outline-offset:2px;}
  /* ...and the pop is the only part of this that reduced motion takes: the border and the size are
     what SAYS a letter is waiting, and a reader who asked for less movement did not ask to be told
     less. The same split every other block in this file makes (.sparkle.beat, .cc-coin.flip). */
  @media (prefers-reduced-motion:reduce){.bubble.pop{animation:none;}}
  .warnbar{display:flex;align-items:flex-start;gap:8px;padding:9px 11px;margin-bottom:11px;border-radius:9px;background:rgba(229,72,77,.13);border:1px solid rgba(229,72,77,.55);color:var(--text);font-size:11px;line-height:1.35;}
  .warnbar[hidden]{display:none;}
  .warnbar svg{width:15px;height:15px;flex:none;}
  .warnbar .wbmsg{flex:1 1 auto;min-width:0;overflow-wrap:anywhere;}
  .warnbar .wbq{display:block;margin-top:4px;color:var(--muted);font-style:italic;font-size:11px;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
  .warnbar .wbx{flex:none;background:transparent;border:0;color:var(--muted);cursor:pointer;font-size:16px;line-height:1;padding:1px 5px;border-radius:5px;align-self:flex-start;}
  .warnbar .wbx:hover{background:rgba(255,255,255,.12);color:var(--text);}
  /* FIXED HEIGHT, and the drawing is bottom-aligned inside it (see .sparkle below).
     74px is the WORKING state's own height at 88px wide (320x268). The four APNGs have four
     different ratios, so at height:auto they rendered 49.5, 73.7, 104.5 and 49.5 and every state
     change shoved the stat tiles below. 74 is the designer's number and it is a choice, not the
     maximum: idle and stunned (160x90) are drawn 88x49.5 inside it with the slack above, working
     fills it, and DESPAIR (480x570) is the one state the box makes smaller, fitted to 62.3x74 from
     the 104.5 it used to take. It is still the tallest-looking of the four. What is pinned is the
     floor all four stand on. */
  .mascot-wrap{position:relative;display:inline-flex;align-items:flex-end;height:74px;margin-top:2px;}
  /* The bubble has a tail and the tail points down at the crab's head, so it is placed against the
     DRAWING and not against the box. The box is a fixed 74px and the drawing is fitted into it
     bottom-first, so where its top edge sits depends on the picture: working (424x286) and despair
     (423x298) are wider than they are tall and come out 59.4px and 62.0px tall, while idle and
     stunned (160x90) come out 49.5px tall and start 24.5px down. With one offset for all four the
     warning hung 24.5px above an idle
     crab with its tail on nothing. test/panel-css.test.js recomputes both numbers from the four
     PNGs' own headers, so a new drawing with a new ratio fails there rather than on screen. */
  .mwarn{position:absolute;top:-15px;left:50%;transform:translateX(-50%);background:#fff;border-radius:10px;padding:3px 5px 4px;box-shadow:0 3px 9px rgba(0,0,0,.25);cursor:pointer;z-index:6;}
  /* EIGHT DRAWINGS, EIGHT OFFSETS, and every one of them is read out of the file rather than chosen.
     The bubble has a tail pointing down at the crab's head, so it is placed against the top of the
     INK: contain fits each canvas into the 88x74 box and sits it on the bottom edge, and then the
     drawing starts wherever its own transparent padding ends. Those are two different things and
     treating them as one is a bug this file has had twice. The first time, one offset for four
     drawings left the bubble 24.5px above an idle crab with its tail on nothing. The second time,
     the offsets were computed from the CANVAS, which is why padding two of the canvases out to
     shrink the crab inside them (2026-11-19) moved the drawings down and left the bubbles where
     they were, pointing at empty space: coding's ink starts 40.63px down an unchanged 88x55.67
     canvas.
     -15 is the bubble's own lift, so each rule is (where the ink starts) - 15. The base value is
     what the box uses before any state has been drawn.
     test/panel-css.test.js recomputes all eight by DECODING THE FRAMES (test/apng.js) and fails if
     a rule and a drawing disagree by a pixel, so the next redraw breaks a test and not a screen.
     The black hole was cropped to its own ink before it came in (tools/fit-mascot.mjs), as the
     sleeping Claude was, and the desk pair when they were redrawn (2026-11-24): with no
     transparent border left, the drawing starts where its canvas does and differs from the base
     only by how much shorter than the box its canvas comes out. The sleeping Claude's canvas came
     out the box's full height, so its offset WAS the base value, until 1.58.2 withdrew it
     (shop.js, RETIRED) and its rule left with its picture. Written out anyway rather than left to
     the fallback, so the list is eight long and a reader does not have to work out which one is
     missing and why. */
  .mascot-wrap[data-state="idle"] .mwarn{top:20.5px;}
  .mascot-wrap[data-state="stunned"] .mwarn{top:12.8px;}
  .mascot-wrap[data-state="coding"] .mwarn{top:25.6px;}
  .mascot-wrap[data-state="float"] .mwarn{top:7.2px;}
  .mascot-wrap[data-state="blackhole"] .mwarn{top:-8.4px;}
  /* 1.57.0: the desk pair's two rules left with their drawings, and four came in. Each was cropped
     to its ink and then PADDED back out evenly (tools/fit-mascot.mjs --pad) so the crab's body
     comes out about 28.5px tall in this box, the height it has in the float, the laptop and the
     flat Claude on either side of it on the ladder: at their own crop the snowball's crab was 43px
     and the dozing one 47px, so the panel's crab grew by half going from Typing to Working. The
     padding is why every figure below sits under the base value: the ink starts that far down.
     The first stocking's rule stood here too, and left with its picture in 1.58.2, as the digging
     Claude's did (shop.js, RETIRED) */
  .mascot-wrap[data-state="snowball"] .mwarn{top:2.3px;}
  .mascot-wrap[data-state="dozing"] .mwarn{top:3.1px;}
  .mascot-wrap[data-state="merry"] .mwarn{top:0.3px;}
  /* 1.60.0: the fish-bun Claude, padded the same way to the same 28.4px of body (pad 164) */
  .mascot-wrap[data-state="fishbun"] .mwarn{top:3px;}
  .mwarn.calm{animation:none;cursor:default;}
  .mwarn.mid{animation:pulse 1.9s ease-in-out infinite;}
  .mwarn.high{animation:pulse 1.2s ease-in-out infinite;}
  .warnbar.mid{border-color:rgba(245,166,35,.6);}
  .mwarn[hidden]{display:none;}
  .mwarn svg{width:17px;height:17px;display:block;}
  .mwarn::after{content:'';position:absolute;bottom:-6px;left:50%;margin-left:-6px;width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:7px solid #fff;}
  .inner{position:relative;background:var(--inner);border:1px solid var(--iborder);border-radius:13px;padding:13px;}
  .ihead{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:12px;padding-right:5px;}
  /* The Usage tab's own header row, which is EMPTY unless there is something to say about how old
     the usage endpoint's answer is. Not there at all by default: an empty flex row would still
     hold its 12px of margin and leave a gap nothing explains.
     The pulsing dot belongs to ONE of the two states it does appear in. It means "live", which is
     true while the first call is still out and the opposite of true when the row is there to say
     the reading has gone old. */
  #uhead{display:none;}
  /* only while the FIRST call is in flight. The stale state was the other half of this rule and
     the reader asked for it to go (webview.js, renderFreshness, 2026-12-02) */
  #uhead.loading{display:flex;}
  #uhead .d{display:none;}
  #uhead.loading .d{display:block;}
  .ihead .it{display:flex;align-items:center;gap:7px;font-weight:600;font-size:12.5px;color:var(--text);white-space:nowrap;min-width:0;overflow:hidden;flex:0 1 auto;}
  .ihead .it svg{width:15px;height:15px;color:var(--accent);}
  .upd{color:var(--muted);font-size:10.5px;display:flex;align-items:center;gap:5px;white-space:nowrap;flex:none;}
  .upd .d{width:6px;height:6px;border-radius:50%;background:var(--accent);box-shadow:0 0 3px var(--accent);flex:none;}
  .body{display:flex;gap:14px;align-items:center;flex-wrap:nowrap;}
  .meters{flex:1 1 auto;min-width:0;}
  .meter{margin-bottom:10px;}
  .meter:last-child{margin-bottom:0;}
  .mtop{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:5px;}
  .mlabel{color:var(--muted);font-size:11px;}
  .mval{font-weight:700;font-size:12px;color:var(--text);}
  .mbar{position:relative;height:7px;border-radius:4px;background:var(--bartrack,var(--track));overflow:hidden;}
  .mfill{position:absolute;left:0;top:0;height:100%;border-radius:4px;
    background:linear-gradient(90deg,var(--accent),var(--accent-hi));transition:width .5s ease;width:0;}
  .msub{color:var(--muted);font-size:10.5px;margin-top:3px;text-align:right;opacity:.85;}
  /* THE SAME LINE WITH A WALL UNDER THE COUNTDOWN: the limit will fill before its window reopens
     (webview.js, paintWeeklySub). The countdown keeps its row and its look, and the wall is a row
     added beneath it. Until 1.52.0 the wall REPLACED the countdown, and the owner said on
     2026-12-17 that the week's time left was buried by it.
     The line itself goes to full opacity so the wall row can be at full strength, and the countdown
     row puts the .85 back on itself: the same muted colour at the same .85 it has on every other
     reading, so it does not brighten or move when a wall arrives. */
  .msub.wall{opacity:1;}
  .msub.wall .wc{display:block;opacity:.85;}
  .msub.wall .wc:empty{display:none;}
  /* THE WALL ROW steps up from muted to full text and 600, and it brings NO NEW COLOUR and no new
     size. The appearing is the alarm: this row is absent on nearly every reading, so a reader who
     sees it at all has been told something, and a red here would be a third severity colour on a
     panel that already has amber and red for the burn-rate banner and a theme underneath that may
     repaint neither. 10.5px is the supporting line's own size, which the type gate counts
     (test/panel-css.test.js, section 1).
     IT WRAPS BETWEEN ITS TWO PIECES AND NEVER INSIDE ONE. Measured: the seat is 172px at a 250px
     sidebar and 92px at the 170px this repo stress-tests, against 78px for the longest piece the
     host can send (forecast.js has the table and how it was taken). The longest PAIR is about 150px,
     so the figure and the ratio share one row on every sidebar from 232px up and take a row each
     below that. Each piece is a flex item, so a break can only fall between them; the gap is the
     word space they would have had in a sentence, and the weight change (600 against 400) is what
     separates them on one row, with no dot to strand at the end of a row when they wrap.
     IT IS NOT THE BANNER'S IDIOM, which is the opposite choice to .warnbar .wbq: that one is nowrap
     with an ellipsis. Here the row would ellipsis to "was 697x too f...", and a ratio with its
     digits cut off is worse than a ratio on its own row. */
  .msub .wl{display:flex;flex-wrap:wrap;justify-content:flex-end;column-gap:.3em;color:var(--text);font-weight:600;}
  /* HOW MANY TIMES THE AFFORDABLE PACE THIS ONE IS.
     IT DOES NOT STEP BACK DOWN TO --muted, and that is not a preference: it inherits --text from
     the wall row it sits in (.wl, the rule above), where muted on the light card is 4.38:1 against #ffffff and this is 10.5px
     body text, so it was under 4.5:1 for as long as it was a footnote nobody had to act on. This
     piece carries the only thing on the line a reader can do something about. The weight does
     the hierarchy on its own, 400 against the figure's 600, and no new colour is introduced. */
  .msub .wq{font-weight:400;}
  .ringbox{flex:0 0 auto;display:flex;flex-direction:column;align-items:center;}
  .ringside{display:flex;flex-direction:column;align-items:center;}
  .ringwrap{position:relative;width:88px;height:88px;}
  .ringwrap svg{transform:rotate(-90deg);}
  .rtrack{stroke:var(--ringtrack);}
  .rcenter{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;}
  .rpct{font-size:22px;font-weight:800;color:var(--accent);line-height:1;}
  .rpct span:last-child{font-size:12px;}
  .rtext{font-size:10.5px;color:var(--muted);margin-top:2px;}
  /* the session window's time left. It was the one thing the removed Session bar still owned */
  .rleft{font-size:10.5px;color:var(--muted);margin-top:4px;white-space:nowrap;}
  /* the mascot FILLS its fixed box and is fitted inside it, so the four states are one height and
     one floor. object-fit:contain keeps every pixel of the drawing (no crop) and
     object-position:bottom puts the crab's feet on the box's bottom edge. */
  .sparkle{width:88px;height:100%;object-fit:contain;object-position:bottom;image-rendering:pixelated;display:block;}
  /* THE DARK THEMES GIVE THE NEARLY-BLACK INK AN EDGE, because on a dark floor it is the floor.
     Measured off the files: mascot-coding's keystrokes are rgb(15..25) at alpha 255 and sit at
     1.21:1 on this card, 1.08:1 on --inner and 1.18:1 on the high-contrast black, against 18.6:1
     on the light card, where the same ink reads. The crab is bright and measures 11-17:1 either
     way, so what is needed is an edge on the DARK ink and nothing else. The filter is html.js's
     #cucInkEdge, and it is put here and not on the drawings because THE DRAWINGS ARE NOT OURS
     TO EDIT.
     ONE CLASS AND NO DRAWING NAMES. This file does not get to decide WHICH pictures are lifted,
     because that is a measurement and not a style: html.js states it once (INK_LIFT) beside the
     six it is about, and whatever draws one of them puts .ink-lift on the element. The first
     version of this rule named .sparkle, .sh-pic and #shArt instead, which lifted all six, and the
     ones that did not need it came back as stickers: the edge grows wherever near-black ink meets
     transparency, and five of the six are drawn with a black outline, so a drawing already reading
     at 5:1 gained a grey rim around the whole crab. It was worst in the shop's 36px cells.
     The three places a lifted drawing can appear are three different floors, and the edge clears
     3:1 on all of them: the Usage card (--card, 4.62:1), the shop's cells (--inner, 5.19:1), the
     shop's preview plate (--track, 3.34:1), and the high-contrast black (6.19:1).
     The theme half of the selector is "not light" rather than a list of dark themes, which is how
     the rest of this file splits the two (body.vscode-light above). */
  /* NO NEW COLOUR: --muted, the one this file already uses for everything that is present but not
     the point. The figures above are its contrast on each of those floors; the high-contrast theme
     does not redefine --muted, so it keeps this grey too. */
  #cucInkFlood{flood-color:var(--muted);}
  /* IT ASKS ABOUT THE SURFACE AND NOT ABOUT THE EDITOR, and that distinction only became real
     when a PANEL THEME could carry its own surface. This used to read body:not(.vscode-light),
     which is the editor's question: a reader on a LIGHT editor wearing a dark theme kept
     vscode-light on the body, so the lift never ran and mascot-coding's near-black keystrokes
     measured 1.1:1 on the theme's dark card. ink-dark is written by whatever knows the surface
     (webview.js: the editor's own dark themes, and every theme that carries a dark card) */
  body.ink-dark .ink-lift{filter:url(#cucInkEdge);}
  /* NOT display:none, which is what .sy-sprite uses two files over and what this had first.
     A <use> resolves out of a display:none sprite; a <filter> resolves too, but its flood-color
     does not: Chrome computes it as the initial black, so the edge comes out black on a black
     floor and the whole rule silently does nothing. Measured, not guessed. Out of flow at zero
     size costs the same nothing and keeps the colour. */
  .cuc-fx{position:absolute;width:0;height:0;overflow:hidden;}
  /* the state change: one cut, one beat. The whole sprite is pressed 2 whole pixels down and let
     back up over 160ms in exactly two frames (steps(2,jump-none) renders 2px then 0px and nothing
     between), so it reads as a thump rather than a slide. transform ONLY: a crossfade, an opacity
     ramp or a blur on pixel art smears it, which is why they are not in here.
     The standing #cucInkEdge above is not an exception to that: it is not animated, and measured
     against the unfiltered render every pixel it changes is a background pixel, so the art itself
     comes out identical to the byte. */
  @keyframes mascotBeat{from{transform:translateY(2px);}to{transform:translateY(0);}}
  .sparkle.beat{animation:mascotBeat .16s steps(2,jump-none);}
  @media (prefers-reduced-motion:reduce){.sparkle.beat{animation:none;}}
  /* THE SEPARATORS ARE A 1px GAP SHOWING THE ROW'S OWN BACKGROUND THROUGH OPAQUE TILES, which is
     why a theme has to move BOTH: make the tiles see-through alone and that background stops being
     a hairline and becomes a plate across the whole row, over the landscape. A theme sets both to
     transparent and draws the line on the tile instead (themes/<id>/meta.js, .stat + .stat) */
  .stats{display:flex;gap:1px;margin-top:13px;background:var(--statsbg,var(--iborder));border-radius:11px;overflow:hidden;}
  .stat{flex:1;background:var(--tilebg,var(--inner));padding:10px 8px;min-width:0;position:relative;}
  .stat .stop{display:flex;align-items:center;gap:6px;margin-bottom:4px;}
  .stat svg{width:14px;height:14px;color:var(--accent);flex:none;}
  .stat .sval{font-size:12px;font-weight:700;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
  .stat .slabel{color:var(--muted);font-size:10.5px;white-space:nowrap;}
  /* narrow panel: hide the stat tiles so values never truncate */
  body.narrow .stats{display:none;}
  /* TODAY BY HOUR AND THE LAST 7 DAYS (html.js, #pm_bars). The panel's own vocabulary and no new
     one: the label is a meter's .mlabel, the total a meter's .mval, the bars the meter fill's
     --accent. A bar that is not the one now is the same accent at .45, the weekly sheet's second
     shade (.wk-bar .sub), so the hour that is running and today read as the lit ones without a
     second colour. An empty slot (.z) keeps a 2px foot of --track, so a quiet hour is a place on
     the axis rather than a gap in it; only an empty one, since the foot shows through a .45 bar. Sizes are the gate's (test/panel-css.test.js): 12 and 10.5. */
  /* room (2026-12-17, the owner: the charts sat pressed against the meters and each other). A
     hairline of --track opens the block, as the stat row's card edge does, and each chart gets a
     head with air under it and a clear gap before the next one */
  .ub{margin-top:18px;padding-top:16px;border-top:1px solid var(--track);position:relative;
    display:flex;flex-direction:column;gap:24px;}
  /* the 24 between the two charts is a flex gap, not a margin, because a gap is not laid out
     beside a display:none block: hide either chart (Settings, hours/days) and no space is left
     for it. Hide both and the whole box goes, divider included (webview.js, applyPanelVis) */
  .ub-tip[hidden]{display:none;}
  .ub[hidden]{display:none;}
  .ub-head{display:flex;align-items:center;gap:8px;margin-bottom:10px;}
  .ub-head .mlabel{flex:1 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
  .ub-head .mval{flex:none;white-space:nowrap;}
  .ub-hours,.ub-axis{display:grid;grid-template-columns:repeat(24,minmax(0,1fr));gap:2px;}
  .ub-hours{height:40px;align-items:end;}
  .ub-b{height:100%;display:flex;align-items:flex-end;}
  .ub-b.z,.ub-col.z{background:linear-gradient(var(--track),var(--track)) bottom/100% 2px no-repeat;}
  .ub-b i,.ub-col i{display:block;width:100%;background:var(--accent);opacity:.45;border-radius:2px 2px 1px 1px;}
  .ub-b.now i,.ub-d.now .ub-col i,.ub-b.hot i,.ub-d.hot .ub-col i{opacity:1;}
  .ub-b.now.z,.ub-b.hot.z,.ub-col.z.hot{background-image:linear-gradient(var(--accent),var(--accent));}
  .ub-d.hot .d{color:var(--text);}
  /* THE HOVER CARD: one bar's models, in tokens (usagebars.js, rowsOf). The panel's
     own surfaces and sizes: --card on the --inner it floats over, 12 for the heading's total and
     10.5 for the rows. Placed and kept inside the box by webview.js (placeTip) */
  .ub-tip{position:absolute;z-index:6;pointer-events:none;background:var(--card);color:var(--text);
    border:1px solid var(--iborder);border-radius:8px;padding:7px 9px;box-shadow:0 4px 14px rgba(0,0,0,.25);
    min-width:110px;max-width:100%;white-space:nowrap;}
  .ub-tip .th{display:flex;justify-content:space-between;gap:12px;font-size:12px;font-weight:700;margin-bottom:3px;}
  .ub-tip .tr{display:flex;justify-content:space-between;gap:12px;font-size:10.5px;line-height:15px;}
  .ub-tip .tr span{color:var(--muted);overflow:hidden;text-overflow:ellipsis;}
  .ub-tip .tr b{font-weight:600;}
  .ub-axis{margin-top:5px;}
  .ub-axis span{grid-column:span 6;font-size:10.5px;color:var(--muted);white-space:nowrap;}
  .ub-days{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px;}
  .ub-d{display:flex;flex-direction:column;align-items:center;gap:3px;min-width:0;}
  .ub-d .d{font-size:10.5px;line-height:14px;height:14px;color:var(--muted);white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:clip;}
  .ub-d.now .d{color:var(--text);font-weight:700;}
  .ub-col{width:100%;max-width:30px;height:48px;display:flex;align-items:flex-end;}
  .mgrp{display:flex;align-items:baseline;gap:6px;}
  .srow{display:flex;align-items:baseline;gap:5px;}
  .delta,.sdelta{color:var(--accent);font-weight:700;opacity:0;}
  .delta{font-size:11px;}
  .sdelta{font-size:10.5px;position:absolute;top:7px;right:8px;}
  .delta.show,.sdelta.show{animation:flash 1.9s ease forwards;}
  /* the stroke is written on the element too (html.js), and this beats it: a presentation
     attribute loses to any rule. Same colour by default, so nothing moves without a theme */
  #ringArc{stroke:var(--accent);transition:stroke-dashoffset .6s ease, stroke .3s ease;}
  .roll{display:inline-block;animation:roll .45s ease;}
  .upd .d{animation:pulse 2.2s ease-in-out infinite;}
  .notrans *{transition:none !important;}
  .hactions{display:flex;align-items:center;gap:6px;flex:none;}
  .toggle{background:transparent;border:0;color:var(--muted);cursor:pointer;padding:4px;border-radius:6px;display:flex;line-height:0;}
  .toggle:hover{background:var(--track);color:var(--text);}
  .toggle svg{width:16px;height:16px;transition:transform .4s cubic-bezier(.34,1.56,.64,1);}
  .sheet{position:fixed;inset:0;background:rgba(0,0,0,.28);display:flex;align-items:flex-start;justify-content:center;padding:14px;z-index:1000;animation:fade .16s ease;}
  .sheet[hidden]{display:none;}
  .sheet-card{background:var(--inner);border:1px solid var(--iborder);border-radius:12px;width:100%;max-width:280px;padding:13px 15px;box-shadow:0 8px 28px rgba(0,0,0,.32);max-height:100%;overflow-y:auto;box-sizing:border-box;}
  .sheet-head{display:flex;align-items:center;justify-content:space-between;font-weight:700;font-size:13px;color:var(--text);margin-bottom:12px;}
  .sheet-x{background:transparent;border:0;color:var(--muted);cursor:pointer;padding:3px;border-radius:6px;display:flex;line-height:0;}
  .sheet-x:hover{background:var(--track);color:var(--text);}
  .sheet-x svg{width:15px;height:15px;transform:rotate(180deg);}
  .sheet-row{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:12px;color:var(--text);}
  .sheet-row + .sheet-row{margin-top:11px;}
  .sheet-row label{color:var(--muted);}
  .sheet-row select{background:var(--track);color:var(--text);border:1px solid var(--iborder);border-radius:7px;padding:5px 8px;font-size:12px;cursor:pointer;}
  @keyframes fade{from{opacity:0}to{opacity:1}}
  .sheet-sec{font-size:10px;text-transform:uppercase;letter-spacing:.6px;color:var(--muted);margin:15px 0 7px;font-weight:700;}
  .sheet-check{display:flex;align-items:center;gap:9px;font-size:12.5px;color:var(--text);cursor:pointer;padding:4px 0;}
  .sheet-check input{accent-color:#e8895a;cursor:pointer;width:14px;height:14px;flex:none;}
  /* .sparkle-hd is gone: it was a SECOND crab, a different drawing (sparkle.png), swapped in while
     compact hid the first one. Three crabs in one product is two too many, and a zero-width flex
     item still ate a gap on each side, which is where the 6px that nobody could account for
     between the crab and the chevron came from. Compact no longer hides the crab either. */
  .card,.inner{transition:padding .4s cubic-bezier(.4,0,.2,1),border-width .4s cubic-bezier(.4,0,.2,1);}
  .body{transition:gap .4s cubic-bezier(.4,0,.2,1);}
  .ttl .t2,.ihead,.stats{overflow:hidden;transition:max-height .4s cubic-bezier(.4,0,.2,1),opacity .3s ease,margin .4s cubic-bezier(.4,0,.2,1);}
  /* max-height, not just max-width: the collapsed box kept its full HEIGHT and only lost its
     width, so 27px of empty, unexplained band sat under the three bars in compact mode (the bars
     are 153 and the row was 180). 220 is above the box's real height so the open panel is
     unaffected, and it is a length rather than none because a transition needs two of them.
     THE 180 IN THAT MEASUREMENT WAS THE RING PLUS THE CRAB, AND THE CRAB HAS LEFT (2026-12-03,
     A3). Probed at a 294px sidebar the box was 88 x 180 with the crab in it and the ring part of
     that is 104 (180 less the crab's 74 and its 2px of margin), so the box is 104 tall now and 220
     still clears it with room to spare. The WIDTH is unchanged at 88, which is not luck: the ring
     (.ringwrap, 88) and the crab (.sparkle, 88) were the same width, so the only thing that can
     make this box wider than 88 is .rleft's nowrap line, and max-width:150 is what holds that.
     AND THIS IS WHY .inner DID NOT SHRINK BY THE CRAB'S HEIGHT. .body is align-items:center, so
     its height is max(.meters, .ringbox) and not a sum. Measured at 294px with the ring showing:
     .meters 159, .ringbox 180, .body 180 -- so taking the crab out drops .body to max(159, 104) =
     159, which is 21px and not 76. With the ring switched off in settings the box holds only the
     crab's 76 against the same 159, so .body is already 159 and the move costs .inner NOTHING.
     That is the configuration the band was reported from. The band is filled either way, because
     what fills it is the crab moving down and not the reading box getting shorter. */
  .ringbox{max-width:150px;max-height:220px;overflow:visible;transition:max-width .45s cubic-bezier(.4,0,.2,1),max-height .45s cubic-bezier(.4,0,.2,1),opacity .35s ease;}
  .ttl .t2{max-height:20px;}
  .ihead{max-height:34px;}
  .stats{max-height:90px;}
  /* compact mode is a Usage-tab concept (bars only). The Agents tab and the blackjack table
     have nothing to compress, so the hiding below applies on body.tab-usage only; otherwise
     switching views while compact leaves the section headers missing.
     WHAT COMPACT NO LONGER HIDES: the crab, and the credits. The crab is the product's mark and
     hiding it swapped in a second drawing (see .sparkle-hd above); the credits button is the ONLY
     way into the games, and one press of the chevron used to shut that door (header-fold-spec, 2-4).
     Neither is a reading, so neither is what a reader asked to compress. */
  body.tab-usage.compact .stats{max-height:0;opacity:0;margin-top:0;}
  /* The rule that hid .ihead in compact is gone with the title it was hiding. What is left in that
     row is the notice that the readings have gone old, and a folded panel is drawing those same
     readings, so folding may not be a way to make the notice go away. */
  /* FOLDED, the panel was half frame: 153px of bars inside 165px of card padding, headers, tabs,
     borders and that invisible box. The content is untouched and the frame is what goes:
     a border around a single block makes no hierarchy (design-craft, section 2), and 10px is
     already one of the panel's spacings (docs/game-panels.md, section 2). 440.59 -> 263. */
  .compact .ringbox{max-width:0;max-height:0;opacity:0;overflow:hidden;}
  .compact .body{gap:0;}
  .compact .card{padding:26px 10px 10px;}
  .compact .inner{padding:0;background:transparent;border-width:0;}
  .compact .head{margin-bottom:10px;}
  .compact .meter{margin-bottom:9px;}
  /* FOLDED IS THE BARS AND NOTHING UNDER THEM (1.60.3). The two charts came in with 1.56.0 and the
     fold never learned about them, so they stayed: 213px of the 384 a folded tab still held. The
     lines under the bars go too (the reset countdown, "/ 200K"), except one that carries the WALL,
     because that row only appears when the limit will run out before it resets, and folding must
     not be a way to lose an alarm. Each bar keeps its label, its percentage and its length. */
  .compact #pm_bars,.compact .msub:not(.wall){display:none;}
  @keyframes flash{0%{opacity:0;transform:translateY(5px);}12%{opacity:1;transform:translateY(0);}70%{opacity:1;}100%{opacity:0;transform:translateY(-3px);}}
  @keyframes roll{0%{opacity:.25;transform:translateY(6px);}100%{opacity:1;transform:translateY(0);}}
  @keyframes pulse{0%,100%{opacity:.4;}50%{opacity:1;}}
  /* THIS ACCOUNT HAS NO FIVE-HOUR WINDOW (webview.js, noSessionWindow writes this class and
     nothing else does). An authenticated Ultra is held by the week alone, so the ring draws the
     week and these two rules are the rest of that state.
     The weekly bar STAYS. It was hidden here for one release on the "a figure is not drawn twice"
     rule (docs/game-panels.md, section 2), and that was the wrong reading of the rule. Fable (7d)
     is still a bar, so hiding its sibling leaves a list of weekly limits with the main one missing,
     and the ring is not where the eye goes looking for it: the owner reported the panel as broken
     twice. A number repeated between a ring and its own bar costs a glance; a limit that is simply
     absent costs trust in every other figure on the page. Section 2 is about two drawings of one
     figure competing to BE the reading, which is the session bar the ring replaced in 1.31.x, not
     about a gauge and the row that names it. */
  /* no .body rule here any more: it top-aligned a two-bar column against the ring, and with the
     weekly bar back the column is three bars again, the same shape state 1 centres. */
  body.wrapcols .body{flex-wrap:wrap;}
  body.wrapcols .ringbox{margin:6px auto 0;}
  @media (max-width:270px){.stat .slabel{display:none;}.stat .sval{font-size:11px;text-overflow:clip;}.stat .sdelta{display:none;}.stat{padding:8px 6px;}.munit{display:none;}}
  /* --- tab switcher + agent roster (tide pool) --- */
  .tabs{display:flex;gap:3px;margin-bottom:11px;background:var(--tabsbg,var(--inner));border:1px solid var(--iborder);border-radius:10px;padding:3px;}
  .tab{position:relative;flex:1;display:inline-flex;align-items:center;justify-content:center;gap:5px;background:transparent;border:0;color:var(--muted);font-size:12px;font-weight:600;padding:6px 8px;border-radius:7px;cursor:pointer;font-family:inherit;transition:color .15s ease,background .15s ease;}
  /* a theme turns this plate into an accent chip (--tabon) and darkens the word on it
     (--tabonink). Both default to what the panel has always drawn */
  .tab.active{background:var(--tabon,var(--card));color:var(--tabonink,var(--text));box-shadow:0 1px 3px rgba(0,0,0,.18);}
  .tab:hover:not(.active){color:var(--text);}
  .inner.agents{padding:11px 11px 14px;}
  .ws-head{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:10px;min-width:0;}
  /* flex:1 0 auto, not 1 1 auto: it still takes the slack at a comfortable width, and it is the
     one thing in this row that may NOT be squeezed. At a 232px sidebar the row is 158px and the
     three children want 173, and with both able to shrink the loser was the section's name
     ("Room" came out 16.3px wide and cut) while the room PICKER kept its full 87.7px. The picker
     is what gives way now: it has an ellipsis of its own and the name it loses is also the picture
     directly below it. */
  .ws-head .it{display:flex;align-items:center;gap:7px;font-weight:600;font-size:12.5px;color:var(--text);min-width:0;overflow:hidden;flex:1 0 auto;}
  .ws-head .it svg{width:15px;height:15px;color:#e8895a;flex:none;}
  .ws-title{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
  .ws-map{display:flex;align-items:center;gap:3px;flex:0 1 auto;min-width:0;max-width:60%;color:var(--text);background:var(--inner);border:1px solid var(--iborder);border-radius:8px;padding:3px 5px 3px 8px;font-size:11px;font-weight:600;font-family:inherit;cursor:pointer;line-height:1.2;}
  .ws-map:hover{border-color:var(--track);}
  .ws-map span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
  .ws-map svg{width:13px;height:13px;flex:none;color:var(--muted);transform:rotate(180deg);}
  .sheet-wide{max-width:340px;}
  .room-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:7px;}
  .room-opt{display:flex;flex-direction:column;gap:4px;padding:0 0 5px;border:1px solid var(--iborder);border-radius:9px;background:var(--card);cursor:pointer;overflow:hidden;font-family:inherit;text-align:center;transition:border-color .15s ease,transform .15s ease;}
  .room-opt:hover{border-color:#e8895a;transform:translateY(-1px);}
  .room-opt.on{border-color:#e8895a;box-shadow:0 0 0 1px #e8895a inset;}
  .room-opt img{width:100%;height:auto;display:block;image-rendering:pixelated;}
  .room-opt span{font-size:9.5px;font-weight:700;color:var(--text);padding:0 4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
  .room-opt.on span{color:#e8895a;}
  /* wide interior vignette: the art is cropped inside the room, so the frame fills edge to
     edge — no backdrop showing through (which is what made light mode look broken), and
     less than half the height of the old square. */
  /* isolate + z-index:0 pins every room child (walkers, HUD, pops) inside one stacking
     context, so their z-index can never compete with panel-level overlays. Without it the
     transformed walkers leaked out and painted over the hover card and the modal. */
  .ws-room{position:relative;isolation:isolate;z-index:0;width:100%;aspect-ratio:1.8/1;border-radius:11px;overflow:hidden;background:#0c0c0d;border:1px solid var(--iborder);transition:max-height .34s cubic-bezier(.4,0,.2,1),opacity .28s ease,border-width .34s ease;max-height:380px;}
  .room-collapsed .ws-room{max-height:0;opacity:0;border-width:0;}
  .ws-fold{flex:none;background:transparent;border:0;color:var(--muted);cursor:pointer;padding:3px;border-radius:6px;display:flex;line-height:0;}
  .ws-fold:hover{background:var(--track);color:var(--text);}
  .ws-fold svg{width:14px;height:14px;transition:transform .3s ease;}
  .ws-fold.folded svg{transform:rotate(180deg);}
  /* on the Agents tab both sections fold from their own headers, so the panel-level
     chevron beside the mascot has nothing left to do there */
  body:not(.tab-usage) .toggle{display:none;}
  /* .ihead reserves 5px on the right for text; the Crew header ends in the same fold
     button as Room, so drop it or the two chevrons sit on different columns */
  .ihead.crew-head{padding-right:0;}
  /* space-between with three children stranded "N agents" in the middle — let the
     title eat the slack so the count sits next to the chevron it belongs with.
     1 0 auto, the same as the room header above: it takes the slack and it is not the thing that
     gets squeezed when the row runs out. "Crew" is short enough that nothing is squeezing it today,
     but the rule the two headers follow has to be one rule or only one of them stays fixed. */
  .ihead.crew-head .it{flex:1 0 auto;}
  .ws-run{display:inline-flex;align-items:center;gap:3px;margin-left:2px;font-size:9px;font-weight:800;color:#e5484d;flex:none;}
  .ws-run::before{content:'';width:6px;height:6px;border-radius:50%;background:#e5484d;box-shadow:0 0 4px #e5484d;animation:pulse 1.4s ease-in-out infinite;}
  #panelAgents:not(.room-collapsed) .ws-run{display:none;} /* redundant while the room itself is visible */
  /* the same question, the same answer: the room's plate follows the SURFACE (see .ink-lift
     above), so a dark theme on a light editor keeps the dark room it is drawn for */
  body:not(.ink-dark) .ws-room{background:#ececef;}
  .ws-bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;}
  .ws-stage{position:absolute;inset:0;overflow:hidden;}
  .ws-hud{position:absolute;top:6px;left:7px;z-index:8;display:flex;align-items:center;gap:5px;font-size:9.5px;font-weight:700;letter-spacing:.2px;color:#fff;background:rgba(0,0,0,.68);padding:2px 8px;border-radius:8px;pointer-events:none;box-shadow:0 1px 5px rgba(0,0,0,.5);white-space:nowrap;text-shadow:0 1px 2px rgba(0,0,0,.6);}
  /* narrow: the room is tiny, so the HUD scales down instead of covering it.
     WHAT GOES, AND WHAT STAYS. The header row is 96px wide at a 170px sidebar and three things
     wanted it, so something had to be dropped: it used to be the SECTION'S NAME (the whole .it
     group was hidden, so the word "Room" vanished and the row read as an unlabelled dropdown).
     The name is what tells a reader which block this is, so what goes instead is the glyph and
     then the picker's own label (below). Same rule on the Crew header, which truncated its own
     title to "Cr..." while keeping "7 agents": the roster right below it is already the count. */
  body.narrow .ws-hud{font-size:8px;padding:1px 6px;gap:4px;top:4px;left:5px;}
  body.narrow .ws-hud-delta{font-size:9.5px;top:19px;left:6px;}
  body.narrow .ws-head .it svg,body.narrow .crew-head .it svg{display:none;}
  body.narrow .ws-head .it,body.narrow .crew-head .it{gap:0;}
  body.narrow .crew-head .upd{display:none;}
  /* and the picker becomes a glyph, the same shape as the fold button beside it. "Room" needs 34px
     of the 96 this row has, the fold takes 20 and the gaps 12, which leaves 30: a picker with 20px
     of room name in it is two letters and an ellipsis. The name it was showing is on its tooltip
     (webview.js, syncMapName) and the room itself is the picture directly below. */
  body.narrow .ws-map span{display:none;}
  body.narrow .ws-map{max-width:none;padding:3px 4px;}
  body.narrow .ws-map svg{margin:0 auto;}
  .ws-hud-sep{opacity:.45;font-weight:400;}
  .ws-hud-delta{position:absolute;top:26px;left:9px;z-index:8;font-size:11px;font-weight:800;color:#e8895a;letter-spacing:.2px;opacity:0;pointer-events:none;text-shadow:0 1px 3px rgba(0,0,0,.7);}
  .ws-hud-delta.show{animation:flash 1.9s ease forwards;}
  /* sits over a photographic background, so it carries its own opaque plate rather than
     relying on a text shadow: at 9.5px a shadow is not contrast. Centred on the floor so it
     reads as the room speaking, not as another HUD badge in the corner. */
  /* wraps rather than nowrap: at 232px (body.narrow, a width this panel supports) a nowrap row
     pushed the button off the plate and out of .ws-room's overflow, so the one way out of the
     state this note describes was the part that got clipped. It only shows over an empty room,
     so the extra line height covers nothing. z-index clears the walkers (73-80), which stand on
     the same centre spot when the scope is widened. */
  .ws-note{position:absolute;left:50%;bottom:7px;transform:translateX(-50%);z-index:90;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;text-align:center;gap:5px 7px;max-width:calc(100% - 14px);font-size:9.5px;font-weight:600;letter-spacing:.1px;color:#e9e4de;background:rgba(0,0,0,.82);padding:4px 9px;border-radius:9px;box-shadow:0 1px 6px rgba(0,0,0,.55);}
  .ws-note button{flex:none;border:0;border-radius:6px;padding:2px 7px;font:inherit;font-weight:700;color:#1a1715;background:#e8895a;cursor:pointer;}
  .ws-note button:hover{background:#f0a078;}
  .ws-note button:focus-visible{outline:2px solid var(--focus-plate);outline-offset:1px;}
  body.narrow .ws-note{font-size:8px;padding:3px 7px;gap:5px;bottom:5px;}
  .walker{position:absolute;transform:translate(-50%,-100%);transition:left 1.6s ease-in-out,top 1.6s ease-in-out,opacity .45s ease;pointer-events:none;}
  .wk-sprite{image-rendering:pixelated;}
  .wk-role,.wk-name{position:absolute;left:50%;transform:translateX(-50%);font-size:8.5px;font-weight:700;white-space:nowrap;letter-spacing:.2px;padding:1px 5px;border-radius:6px;box-shadow:0 1px 3px rgba(0,0,0,.5);}
  .wk-role{bottom:100%;margin-bottom:3px;color:#ffcaa8;background:rgba(20,12,8,.82);}
  .wk-name{top:100%;margin-top:3px;color:#fff;background:rgba(20,12,8,.82);}
  .ws-stage.crowded .wk-role,.ws-stage.crowded .wk-name{display:none;}
  /* no role set: say nothing over the head. This tag is a filled pill with its own padding and
     shadow, so an empty one is not an empty space, it is a small dark blob painted on the room
     art. It is absolutely positioned, so dropping it moves nothing else. */
  .wk-role:empty{display:none;}
  /* working: a busy typing bob + a blinking "..." bubble so an agent at the desk
     reads as WORKING, not just standing there */
  .walker.working .wk-sprite{animation:wkBob .46s steps(2) infinite;}
  @keyframes wkBob{0%,100%{transform:translateY(0);}50%{transform:translateY(-1.5px);}}
  .wk-dots{display:none;position:absolute;bottom:100%;left:50%;transform:translateX(-50%);margin-bottom:3px;padding:2px 5px;border-radius:7px;background:rgba(20,12,8,.82);box-shadow:0 1px 3px rgba(0,0,0,.5);white-space:nowrap;line-height:0;}
  .walker.working .wk-dots{display:inline-flex;gap:2.5px;align-items:center;}
  .walker.working .wk-role{display:none;} /* dots take the overhead slot while working */
  .wk-dots i{width:3px;height:3px;border-radius:50%;background:#ffcaa8;display:inline-block;animation:wkDot 1.1s ease-in-out infinite;}
  .wk-dots i:nth-child(2){animation-delay:.18s;}
  .wk-dots i:nth-child(3){animation-delay:.36s;}
  @keyframes wkDot{0%,60%,100%{opacity:.25;transform:translateY(0);}30%{opacity:1;transform:translateY(-1.5px);}}
  .walker.stuck .wk-dots{display:none;} /* a wedged agent isn't typing */
  .walker.stuck .wk-sprite{animation:none;}
  /* display:block because this is a <span> inside the card's button (a <div> is not phrasing
     content and a button's content model is), and cropStyle gives it a width and a height */
  .cr-sprite{display:block;image-rendering:pixelated;cursor:pointer;}
  .pool{display:flex;flex-wrap:wrap;justify-content:center;row-gap:8px;padding:8px 2px 2px;overflow:hidden;max-height:600px;opacity:1;transition:max-height .34s cubic-bezier(.4,0,.2,1),opacity .24s ease;}
  .crew-mini{overflow:hidden;max-height:0;opacity:0;transition:max-height .34s cubic-bezier(.4,0,.2,1),opacity .24s ease;}
  .crew-collapsed .pool{max-height:0;opacity:0;padding-top:0;padding-bottom:0;}
  .crew-collapsed .crew-mini{max-height:420px;opacity:1;}
  /* the wrapper holds the ring, the gear and the two badges; the button inside it is the card a
     reader presses. The padding and the column stack went with the button, so the hover and the
     selected ring still cover the whole tile */
  .cr-card{position:relative;flex:0 0 25%;min-width:0;border-radius:10px;transition:opacity .3s ease,box-shadow .18s ease,background .18s ease;}
  .cr-pick{display:flex;flex-direction:column;align-items:center;width:100%;min-width:0;padding:5px 1px 8px;background:transparent;border:0;border-radius:10px;color:inherit;font-family:inherit;font-size:inherit;cursor:pointer;}
  .cr-pick:focus-visible{outline:2px solid var(--focus);outline-offset:-2px;}
  .cr-card:hover:not(.selected){background:rgba(127,127,127,.09);}
  .cr-card:hover .cr-sprite{filter:brightness(1.1);}
  .cr-card.selected{background:rgba(232,137,90,.13);box-shadow:0 0 0 1.5px #e8895a;}
  .cr-gear{position:absolute;top:2px;left:3px;display:none;align-items:center;justify-content:center;width:20px;height:20px;padding:0;border:0;border-radius:6px;background:rgba(232,137,90,.92);color:#fff;cursor:pointer;line-height:0;box-shadow:0 1px 4px rgba(0,0,0,.3);z-index:5;}
  .cr-card.selected .cr-gear{display:inline-flex;}
  .cr-gear:hover{background:#e8895a;}
  .cr-gear:focus-visible{outline:2px solid var(--focus);outline-offset:1px;}
  .cr-gear svg{width:12px;height:12px;}
  /* agent settings modal */
  .sheet-row input[type=text]{background:var(--track);color:var(--text);border:1px solid var(--iborder);border-radius:7px;padding:5px 8px;font-size:12px;font-family:inherit;width:130px;}
  .am-appearance{display:block;}
  .am-tabs{display:flex;gap:4px;margin-bottom:10px;}
  .am-tab{flex:1;background:var(--track);border:0;color:var(--muted);font-size:11px;font-weight:600;padding:6px 4px;border-radius:7px;cursor:pointer;font-family:inherit;white-space:nowrap;}
  .am-tab.on{background:#e8895a;color:#fff;}
  .am-tab:hover:not(.on){color:var(--text);}
  .am-row{display:flex;flex-wrap:wrap;gap:6px;}
  .am-npc{width:50px;height:50px;border-radius:9px;border:2px solid transparent;background:var(--track);display:flex;align-items:flex-end;justify-content:center;overflow:hidden;cursor:pointer;}
  .am-npc:hover{border-color:var(--muted);}
  .am-npc.on{border-color:#e8895a;background:rgba(232,137,90,.18);}
  .am-npc .cr-sprite{image-rendering:pixelated;}
  /* AN APPEARANCE THAT HAS NOT BEEN BOUGHT, and since 1.55.0 the place it is bought (shop.js,
     THE THIRD PREFIX). Four of the fifty have a price and the rest are free, and the cell for one
     of the four is drawn AT FULL STRENGTH and is not hidden. Both halves of that were measured and
     neither is a taste:
       FADING IT LOSES ONE OF THEM OUTRIGHT. The snowboarding crab is a white bobble hat over a
       cream body, and at reduced opacity on the plate these cells use it goes into the plate.
       HIDING IT IS THE 1.45.0 FAULT AGAIN, which was four drawings shipped in the package that no
       reader could reach, with nothing anywhere to say so.
     WHAT SAYS IT HAS A PRICE IS THE PRICE, written the way the shop writes one (.sh-tag: 10.5px,
     700, tabular figures, 100K) on a plate of the cell's own colour, at the body text colour
     rather than the muted one: it is the thing the cell is saying, not a footnote to it. It
     replaced a price-tag glyph that said "this has a price" and not which one.
     AND WHERE IT CAN BE PAID FOR, A POINTER OR THE KEYBOARD ON IT PUTS THE SHOP'S BUY IN THE
     MIDDLE OF THE CELL, over the drawing, with the price left where it is in the corner (the
     owner's call, 2026-12-17: Buy shows in the centre, and only on a cell not yet bought). It is
     the Buy button's own ember and its own dark ink (games/casino.js, .bj-btn.primary, where
     white on this orange is 2.6:1 and this pair is not). Nothing new to learn and nothing only a
     pointer can see: the price is always drawn, and the label says the price and that pressing it
     buys. One that cannot be paid for (.short) or is waiting on an answer (.wait) keeps its price
     and does not offer Buy, and its cursor stops being a pointer. It stays in the tab order, so
     the focus ring is on every priced cell and not only on the ones that can be paid for. */
  button.am-npc{padding:0;font:inherit;color:inherit;}
  .am-npc.locked{position:relative;}
  .am-npc.short,.am-npc.wait{cursor:default;}
  .am-npc.short:hover,.am-npc.wait:hover{border-color:transparent;}
  button.am-npc:focus-visible{outline:2px solid var(--focus);outline-offset:1px;}
  .am-price{position:absolute;top:1px;right:1px;display:block;pointer-events:none;}
  .am-npc .am-tag{display:block;padding:0 3px;border-radius:4px;background:var(--track);color:var(--text);}
  .am-buy{display:none;position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);pointer-events:none;
    padding:2px 6px;border-radius:4px;background:#e8895a;color:#1d1d1f;
    font-size:10.5px;line-height:12px;font-weight:700;text-transform:uppercase;letter-spacing:.4px;}
  .am-npc.buy:hover .am-buy,.am-npc.buy:focus-visible .am-buy{display:block;}
  /* the sheet's own warning bar sits between the grid and Hide, so it takes Hide's gap above it */
  .am-err{margin:10px 0 0;}
  .cr-modelsel.m-opus{background:rgba(232,137,90,.95);}
  .cr-modelsel.m-sonnet{background:rgba(90,154,232,.95);}
  .cr-modelsel.m-haiku{background:rgba(95,184,122,.95);}
  .cr-modelsel.m-other{background:rgba(127,127,127,.8);}
  .cr-badge{position:absolute;top:-3px;left:50%;transform:translateX(-50%) translateY(-4px);min-width:15px;height:15px;padding:0 2px;border-radius:8px;background:#4fae74;display:flex;align-items:center;justify-content:center;opacity:0;transition:opacity .2s ease,transform .2s ease;pointer-events:none;box-shadow:0 2px 6px rgba(0,0,0,.4);z-index:5;font-size:9px;font-weight:800;color:#fff;line-height:1;}
  .cr-badge svg{width:10px;height:10px;}
  .cr-card.stuck .cr-badge,.cr-card.done .cr-badge:not(:empty),.cr-card.active .cr-badge:not(:empty){opacity:1;transform:translateX(-50%) translateY(0);}
  .cr-card.active .cr-badge{background:#e5484d;}
  .cr-card.stuck .cr-badge{background:#f5a623;}
  .cr-card.active{animation:crPulseR 1.1s ease-in-out infinite;}
  .cr-card.done{animation:crPulseG 1.1s ease-in-out infinite;}
  .cr-card.stuck{animation:crPulseA 1.6s ease-in-out infinite;}
  @keyframes crPulseR{0%,100%{box-shadow:0 0 0 1.5px rgba(229,72,77,.5);}50%{box-shadow:0 0 0 2.5px rgba(229,72,77,1);}}
  @keyframes crPulseG{0%,100%{box-shadow:0 0 0 1.5px rgba(79,174,116,.5);}50%{box-shadow:0 0 0 2.5px rgba(79,174,116,1);}}
  @keyframes crPulseA{0%,100%{box-shadow:0 0 0 1.5px rgba(245,166,35,.5);}50%{box-shadow:0 0 0 2.5px rgba(245,166,35,1);}}
  .cr-card.active .cr-sprite{filter:drop-shadow(0 0 5px rgba(229,72,77,.55));}
  .cr-card.done .cr-sprite{filter:drop-shadow(0 0 5px rgba(79,174,116,.55));}
  .cr-card.stuck .cr-sprite{filter:grayscale(.55) drop-shadow(0 0 5px rgba(245,166,35,.55));}
  /* when any agent is active, dim the resting ones so the caller stands out */
  .pool.has-active .cr-card:not(.active):not(.done):not(.stuck){opacity:.42;}
  /* today's real per-agent cost (runs · tokens · median), parsed from the transcript */
  .cr-body{display:flex;align-items:flex-end;justify-content:center;width:100%;height:calc(52px * var(--cr-scale, 1));overflow:hidden;line-height:0;}
  .cr-body .cr-sprite{transform:scale(var(--cr-scale, 1));transform-origin:bottom center;}
  .cr-name{display:block;font-size:clamp(8px, calc(10.5px * var(--cr-scale, 1)), 10.5px);font-weight:600;color:var(--text);margin-top:3px;text-align:center;line-height:1.2;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
  /* min-height holds the role's line open on a card that has no role, so a crew where some are
     set and some are not still lines up: 1.2em is the line-height declared right here, which is
     exactly the height one line of text comes to, at every step of the clamp in the same rule.
     It is the measured height restated, not a new number. Without it the slot collapses and every
     card in that grid row loses the same 11.39px the text would have occupied. */
  .cr-role{display:block;font-size:clamp(7.5px, calc(9.5px * var(--cr-scale, 1)), 9.5px);font-weight:600;color:#e8895a;margin-top:2px;min-height:1.2em;text-align:center;line-height:1.2;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
  /* XP: level badge, "+N XP" float on completion, gold flash on level-up */
  .cr-lv{position:absolute;top:2px;right:3px;font-size:clamp(7px, calc(8.5px * var(--cr-scale, 1)), 8.5px);font-weight:800;color:var(--muted);background:var(--inner);border:1px solid var(--iborder);border-radius:6px;padding:1px 4px;line-height:1.2;pointer-events:none;z-index:4;font-variant-numeric:tabular-nums;}
  /* rises straight up over the head. The status badge shares that seat, so it waits
     out the 1.5s flash (.xp-flash) and lands after — a sequence, not a pile-up. */
  .xp-pop{position:absolute;top:6px;left:50%;font-size:10px;font-weight:800;color:#4fae74;background:var(--card);padding:0 4px;border-radius:5px;box-shadow:0 1px 3px rgba(0,0,0,.22);pointer-events:none;z-index:6;white-space:nowrap;animation:xpFloat 1.5s ease-out forwards;}
  .xp-pop.lvup{color:#e8b23a;letter-spacing:.4px;}
  /* On a white card these two are 2.75:1 and 2.21:1, both under 4.5. Same two roles, brought down
     for the light theme: this chip has an opaque --card background, so it is "the room" and the
     room follows the theme (docs/game-panels.md, section 4). The .wk variants below are not
     corrected here and must not be: they sit over the room art with a dark halo, not on --card */
  body.vscode-light .xp-pop{color:#1f7a49;}   /* 5.33:1 */
  body.vscode-light .xp-pop.lvup{color:#8a5a00;}  /* 4.84:1 */
  @keyframes xpFloat{0%{opacity:0;transform:translateX(-50%) translateY(7px);}15%{opacity:1;}100%{opacity:0;transform:translateX(-50%) translateY(-12px);}}
  .cr-card.xp-flash .cr-badge{opacity:0;}
  /* same pop over the room walker: sits above the head, where the role tag and the
     typing dots live, so those step aside for the 1.5s it is on screen */
  /* over the room art a filled chip reads as a sticker — bare text with a dark halo
     stays legible on both the light and the dark rooms */
  .xp-pop.wk{top:auto;bottom:100%;margin-bottom:5px;z-index:9;background:none;box-shadow:none;padding:0;font-size:11px;color:#7ee6a4;text-shadow:0 1px 3px rgba(0,0,0,.95),0 0 7px rgba(0,0,0,.8);}
  .xp-pop.wk.lvup{color:#ffd166;}
  .walker.xp-flash .wk-role,.walker.xp-flash .wk-dots{opacity:0;}
  .walker.done .wk-dots{display:none;}
  .walker.done .wk-sprite{animation:none;}
  .cr-card.levelup{animation:crLevelUp 1.4s ease;}
  @keyframes crLevelUp{0%,100%{box-shadow:none;}25%{box-shadow:0 0 0 2px rgba(232,178,58,.9),0 0 14px rgba(232,178,58,.55);background:rgba(232,178,58,.10);}70%{box-shadow:0 0 0 2px rgba(232,178,58,.45),0 0 8px rgba(232,178,58,.3);}}
  .cr-card.levelup .cr-lv{color:#e8b23a;border-color:rgba(232,178,58,.6);}
  /* hover profile: an employee-badge card — photo, name/role, XP bar, the level's receipts */
  .inner.agents{position:relative;}
  .prof-card{position:absolute;z-index:900;width:186px;background:var(--card);border:1px solid var(--iborder);border-radius:11px;padding:5px 11px 9px;box-shadow:0 8px 22px rgba(0,0,0,.4);pointer-events:none;opacity:0;transition:opacity .14s ease;font-size:10.5px;line-height:1.4;}
  .prof-card.show{opacity:1;}
  .pf-hole{width:24px;height:4px;border-radius:3px;background:var(--track);margin:2px auto 5px;}
  .pf-band{display:flex;align-items:center;justify-content:space-between;font-size:7.5px;font-weight:800;letter-spacing:1.2px;color:var(--muted);text-transform:uppercase;padding-bottom:5px;border-bottom:1px dashed var(--iborder);margin-bottom:7px;}
  .pf-band .pf-lvl{font-size:10.5px;letter-spacing:.3px;color:#e8895a;}
  .pf-main{display:flex;align-items:center;gap:9px;}
  .pf-photo{flex:none;width:42px;height:46px;display:flex;align-items:center;justify-content:center;background:var(--inner);border:1px solid var(--iborder);border-radius:7px;}
  .pf-id{min-width:0;}
  .pf-nm{font-size:12px;font-weight:800;color:var(--text);display:flex;align-items:center;gap:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
  .pf-tag{flex:none;font-size:7px;font-weight:800;color:var(--muted);border:1px solid var(--iborder);border-radius:4px;padding:0 3px;letter-spacing:.5px;}
  .pf-role{font-size:9.5px;font-weight:700;color:#e8895a;margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
  .pf-orig{font-size:8.5px;color:var(--muted);margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
  .pf-xpbar{height:5px;border-radius:3px;background:var(--track);margin-top:8px;overflow:hidden;}
  .pf-xpfill{height:100%;border-radius:3px;background:linear-gradient(90deg,#e8895a,#e8b23a);}
  .pf-xptxt{font-size:8.5px;font-weight:700;color:var(--muted);text-align:right;margin-top:2px;font-variant-numeric:tabular-nums;}
  .pf-stats{display:flex;margin-top:6px;border-top:1px dashed var(--iborder);padding-top:7px;}
  .pf-stats>div{flex:1;display:flex;flex-direction:column;align-items:center;gap:1px;min-width:0;}
  .pf-stats b{font-size:11px;font-weight:800;color:var(--text);font-variant-numeric:tabular-nums;white-space:nowrap;}
  .pf-stats span{font-size:7.5px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.6px;}
  /* hidden agents: restore row + dimmed mini cards */
  /* both of these are buttons: the restore path out of "every agent is hidden" cannot be the one
     part of the roster a keyboard never reaches */
  .hid-row{flex:1 1 100%;display:flex;align-items:center;gap:6px;margin-top:8px;padding:5px 8px;border:0;border-radius:8px;background:transparent;font-family:inherit;font-size:10.5px;font-weight:700;color:var(--muted);cursor:pointer;user-select:none;text-align:left;}
  .hid-row:hover{background:var(--inner);}
  .hid-row:focus-visible{outline:2px solid var(--focus);outline-offset:-2px;}
  .hid-chev{display:inline-block;transition:transform .18s ease;font-size:12px;line-height:1;}
  .hid-chev.open{transform:rotate(90deg);}
  .hid-pool{flex:1 1 100%;display:flex;flex-wrap:wrap;gap:5px;padding:2px 4px 4px;}
  .hid-card{display:flex;align-items:center;gap:6px;padding:3px 8px 3px 5px;border-radius:8px;background:var(--inner);border:1px solid var(--iborder);font-family:inherit;font-size:inherit;cursor:pointer;opacity:.62;transition:opacity .15s ease;}
  .hid-card:hover{opacity:1;}
  .hid-card:focus-visible{outline:2px solid var(--focus);outline-offset:1px;opacity:1;}
  .hid-name{font-size:10px;font-weight:600;color:var(--text);max-width:90px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
  .hid-restore{font-size:9px;font-weight:700;color:#e8895a;text-transform:uppercase;letter-spacing:.4px;}
  .am-hide{margin-top:10px;width:100%;padding:6px 0;border:1px solid var(--iborder);border-radius:8px;background:transparent;color:var(--muted);font-size:11px;font-weight:600;font-family:inherit;cursor:pointer;}
  .am-hide:hover{color:#e5484d;border-color:rgba(229,72,77,.45);}
  /* built-in Claude Code agents: present but visually second-class to the user's own */
  .cr-card.builtin .cr-role{color:var(--muted);text-transform:uppercase;letter-spacing:.5px;}
  .cr-card.builtin .cr-sprite{opacity:.85;}
  .pool-empty{flex:1 1 100%;color:var(--muted);font-size:11.5px;text-align:center;padding:22px 12px 14px;line-height:1.55;}
  /* collapsed Crew: compact "now running" strip */
  .crew-mini{padding:4px 2px 2px;}
  .crew-idle{color:var(--muted);font-size:11px;text-align:center;padding:12px 8px;}
  .cm-row{display:flex;align-items:center;gap:9px;padding:7px 4px;}
  .cm-row + .cm-row{border-top:1px solid var(--iborder);}
  .cm-sprite{flex:none;width:34px;height:38px;display:flex;align-items:flex-end;justify-content:center;overflow:hidden;}
  .cm-mid{flex:1 1 auto;min-width:0;}
  .cm-top{display:flex;align-items:baseline;gap:6px;}
  .cm-name{font-size:12px;font-weight:700;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
  .cm-model{font-size:9px;font-weight:700;color:var(--muted);letter-spacing:.2px;flex:none;}
  .cm-desc{font-size:10px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:1px;}
  .cm-bar{position:relative;height:4px;border-radius:3px;background:var(--track);overflow:hidden;margin-top:5px;}
  .cm-bar::after{content:'';position:absolute;top:0;left:0;height:100%;width:40%;border-radius:3px;background:linear-gradient(90deg,#e8895a,#f0a882);animation:cmSweep 1.3s ease-in-out infinite;}
  .cm-row.done .cm-bar::after{width:100%;animation:none;background:#4fae74;}
  .cm-row.stuck .cm-bar::after{background:linear-gradient(90deg,#f5a623,#f7c46a);animation-duration:2.4s;}
  .cm-row.stuck .cm-desc{color:#f5a623;}
  .walker.stuck .wk-sprite{filter:grayscale(.55) drop-shadow(0 0 4px rgba(245,166,35,.6));}
  .walker.stuck .wk-name{color:#f5a623;}
  .cm-time{flex:none;font-size:9.5px;font-weight:600;color:var(--muted);font-variant-numeric:tabular-nums;}
  @keyframes cmSweep{0%{left:-40%;}100%{left:100%;}}
  /* "Waiting on a result": the amber of the "?" badge, bordered rather than filled so it reads as
     a notice and not as an error. Sits between the room and the Crew heading. */
  .wait-box{margin-top:11px;padding:9px 10px;border:1px solid rgba(245,166,35,.42);border-radius:10px;background:rgba(245,166,35,.07);}
  .wb-head{display:flex;align-items:center;gap:6px;font-size:11px;font-weight:700;color:#f5a623;letter-spacing:.2px;}
  .wb-head svg{width:13px;height:13px;flex:none;}
  .wb-n{margin-left:auto;font-size:10px;font-weight:700;color:#f5a623;background:rgba(245,166,35,.16);border-radius:7px;padding:1px 6px;font-variant-numeric:tabular-nums;}
  .wb-note{margin-top:5px;font-size:10px;line-height:1.5;color:var(--muted);}
  .wb-row{display:flex;align-items:center;gap:8px;margin-top:7px;padding-top:7px;border-top:1px solid rgba(245,166,35,.22);}
  .wb-mid{flex:1 1 auto;min-width:0;}
  .wb-nm{display:flex;align-items:baseline;gap:6px;font-size:11.5px;font-weight:700;color:var(--text);}
  .wb-el{font-size:9.5px;font-weight:600;color:#f5a623;font-variant-numeric:tabular-nums;}
  .wb-desc{font-size:10px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:1px;}
  .wb-clear{flex:none;padding:4px 9px;border:1px solid rgba(245,166,35,.5);border-radius:7px;background:transparent;color:#f5a623;font-family:inherit;font-size:10px;font-weight:700;cursor:pointer;}
  .wb-clear:hover{background:rgba(245,166,35,.16);}
  /* --- the crossroads: four doors, TWO TO A ROW -------------------------------------------------
     The drawings stand on the same floor (align-items:end) and share the width equally, so no
     door is the bigger offer. The picture is the thing being pressed and the word under it is only
     its name. How MANY doors there are is the register's answer, not this file's (html.js).
     IT WAS ONE ROW UNTIL THE MARKET GOT ITS OWN DOOR (1.42.0), and one row of four was measured
     before it was given up on. The pair width is the sidebar less 78, so at the design width of 351
     it is 273px and at a sidebar dragged to 250 it is 172. Four columns and three 8px gaps leave
     62.25px a column at 351 and 37px at 250, and both figures fail twice over. Every number below
     was taken off the rendered page with that layout in place
     (tools/shoot-panels.mjs --only cross --probe, and its ink: form for the painted drawings):
       the drawing  at 62.25px wide the box is 36.61px tall, so the shop's door of the time (its
                    646x526 drawing, replaced in 1.60.0) paints 44.96x36.61 and
                    renders at 0.070x, which is BELOW the 0.081x this very row rejected in 1.39.0
                    (section 2-7 and below). At 250 the box is 37x21.75 and the shop is 0.041x,
                    where next to nothing of a 1px outline survives.
       the caption  at 12.5px/700 "Market" measures 39.53px and "Games" 37.31px, against a 37px
                    column: two of the four captions hang over their neighbours, and no ellipsis
                    would help, since the word is what tells the doors apart.
     Two to a row gives 132.5px a column at 351 and 82px at 250, which is the TWO-DOOR width this
     screen opened with, and the box comes back to 72px and 48.23px tall: the shop paints at 0.137x
     and 0.092x, the market at 0.141x and 0.094x, and all four doors come out the same height.
     What it costs is height: the screen goes from 81.38px to 214px at 351 and from 61.58 to 166.47
     at 250. That is the whole of the trade, and it is paid on a screen that holds nothing else -- no
     heading, no figure, no arrow (docs/shop-spec.md, 2-1) -- so there is nothing underneath it for
     the second row to push off the fold.
     A GRID AND NOT A WRAPPING FLEX ROW, because two per row has to be true at every width: a flex
     basis of 50% wraps the same way until a caption or a gap rounds the other direction, and then
     one width in the range is a 3+1 row with one door half the size of the others. Two columns are
     two columns. A fifth door would make it 2+2+1 rather than squeezing five across, which is the
     right failure for the same reason.
     THE BOX IS THE COLUMN'S AND 1.7 TIMES AS WIDE AS IT IS TALL, with max-height as a ceiling. The
     ratio is the whole rule: every hero is narrower than 1.7:1 (hero-games 592x386 = 1.534,
     hero-stall 599x501 = 1.196, hero-mine 458x286 = 1.601, hero-market 679x447 = 1.519), so inside
     the box HEIGHT ALWAYS BINDS and the four come out the same height on the same floor (measured:
     all four paint 72.00 tall at 351 and 48.23 at 250), each one only as wide as its own
     drawing needs. That is what makes them read as a set; before this they filled the column edge
     to edge and the shop stood 21.5px taller than the dealer (docs/shop-spec.md, section 2-2).
     The width left over inside each column is the air, and it is the point: the drawings no longer
     run wall to wall. max-height:72 is the ceiling, so a wider sidebar stops feeding the pictures
     instead of letting them eat the extra width.
     AND A HERO'S CANVAS HAS TO BE ITS DRAWING, which is the one condition above that is not about
     the ratio at all and the one that broke (1.45.0). \`contain\` fits the CANVAS into the box, so
     any transparent margin baked into the file is spent out of the box before the drawing gets
     any: hero-mine was a 457x286 drawing on a 646x446 canvas and painted 46.2px tall where the two
     trimmed heroes painted 72, and hero-market was 679x447 on 768x512 and painted 62.9. The reader
     read that as two doors drawn small and two drawn large, which is exactly what it was. BOTH
     FILES ARE NOW CUT TO THEIR OWN INK and not one pixel of either was redrawn or resampled. The
     threshold for the cut is alpha 8 rather than 0, because whatever removed the background left a
     ring of alpha 1..7 out to the canvas edge -- invisible at 0.4% opacity, and enough to make a
     trim at 0 do nothing at all.
     IT WAS 2/1 WHILE THERE WERE TWO DOORS IN ONE ROW (section 2-7) and 1.7 was bought in 1.39.0,
     when a third column took each box from 132.5 to 85.67 at a 351px sidebar: at 2/1 that is a
     42.83px box and the shop's drawing renders at 0.081x, where a 1px outline survives about one
     column in twelve. 1.7 bought back 5.6px of height and 0.096x. THE NUMBER IS KEPT NOW THAT THE
     COLUMNS ARE BACK TO TWO, and it is not idle: at 351 the ceiling binds instead (132.5/1.7 is
     77.9, over the 72), but at a sidebar dragged to 250 the column is 82px and this ratio is what
     makes the box 48.23px rather than the 41px that 2/1 would give: the shop paints at 0.092x here
     and would paint at 0.078x there, which is under the figure this row has already rejected once
     (0.081x). The condition is the paragraph above, so
     the number cannot go past 1.601 without breaking the set (it was 1.500 while hero-mine still
     carried its margin); test/panel-css.test.js section 2c reads the PNG headers and holds it.
     A redrawn hero WIDER than the box would bind on width instead and sit on the floor of it, so
     the row still cannot grow past the ceiling whatever picture arrives.
     NOT PIXELATED, measured: the heroes carry 1px outlines and dithering, and nearest-neighbour at
     this scale (0.092x for the shop at a 250px sidebar) drops most of them (section 2-4). The
     mascot and the tiles keep theirs. --- */
  .cr-pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:end;gap:8px;}
  .cr-door{position:relative;min-width:0;display:block;padding:0 0 8px;border:0;border-radius:12px;
    background:transparent;cursor:pointer;font-family:inherit;text-align:center;}
  .cr-door:hover{background:var(--track);}
  .cr-door:focus-visible{outline:2px solid var(--focus);outline-offset:-2px;}
  .cr-art{display:block;width:100%;aspect-ratio:1.7/1;max-height:72px;}
  .cr-art img{width:100%;height:100%;object-fit:contain;object-position:bottom;display:block;}
  /* THE SHOP'S DOOR MOVES (1.60.0) and its picture is wrapped in the element that swaps in the
     first frame for a reader without motion (html.js, doorArt). The wrapper takes no box of its
     own, so the image is laid out against the art box exactly as the other three are.
     ITS GROUND IS TRANSPARENT SINCE 1.60.2, like the other three. It came opaque black and shipped
     that way in 1.60.0; the owner then saw a black box round it on the card (2026-12-30) and the
     black was keyed out: every near-black patch reachable from the edge or showing through a gap
     (between the legs, the lantern hook) went to alpha 0, and Claude's eyes, the only black
     enclosed by his face, were kept, in all four frames. Not rounded: the image box
     is wider than the painted picture, so a radius here would round corners nobody can see */
  .cr-art picture{display:contents;}
  .cr-cap{display:block;margin-top:8px;font-size:12.5px;font-weight:700;color:var(--text);}
  /* HOW FINISHED THE ROOM BEHIND A DOOR IS, said before it is opened. Which doors wear it is the
     register's (games/registry.js's \`beta\`) and never this file's: a stylesheet that knew would
     be a stylesheet that knows a game's name.
     IT IS THE QUIETEST MARK ON THE CARD AND THAT IS THE POINT. A badge is a warning and not an
     offer, so it takes NO accent: ember is the one thing this panel highlights with and it is
     already spoken for twice over (the picked shop cell, and the mine's own reach line), and gold
     is money. Muted on the card's own surface with the inner border round it is the pair the
     panel already uses for a thing that is there to be read and not pressed, and both halves are
     tokens, so the light and high-contrast themes get it for free.
     IN THE TOP CORNER, which is air: every hero is bottom-aligned art on a transparent canvas,
     so the badge sits over none of the drawing. 7.5px with a little tracking, which is BELOW the
     six type sizes of docs/game-panels.md section 2 on purpose -- it is a stamp rather than a
     line of the page, the way a corner fold is not a paragraph. At a 250px sidebar a door is
     about 60px wide and the stamp is 30, so it stays inside its own column. */
  .cr-beta{position:absolute;top:0;right:0;padding:1px 4px;border-radius:5px;
    background:var(--card);box-shadow:inset 0 0 0 1px var(--iborder);
    font-size:7.5px;font-weight:700;letter-spacing:.06em;line-height:11px;color:var(--muted);
    pointer-events:none;}
  /* --- the shop. The casino's chrome is games/casino.js and every game's own CSS lives with that
     game, but the shop is not a game (docs/shop-spec.md, section 4-5), so its screen is here,
     beside the Agents tab's, and it borrows the chrome's heading, note, warning bar and button.
     It adds no colour and no type size: 12.5 for a scene's name, 11 for the price, 10.5 for when
     that scene shows and for a cell's word, which is three of the six (docs/game-panels.md,
     section 2). The one accent is the ember the roster's picked card already uses. --- */
  /* THE SCENES. Each is a line saying which moment it is and a row of cells saying what may
     be in it. The cells are a grid with the column count set from the DATA (webview.js), so a
     third drawing in any scene widens every row without a rule here changing, and a fifth scene
     (2026-11-24) added a row to the grid without one changing either */
  /* TWO SCENES ABREAST where there is room for two. A scene is as wide as its cells (two of 64 and
     the gap between them = 132), so the track is that and none of them can be half a scene; at a
     250px sidebar one track fits and they stack instead, which is what every other part of this
     panel does when the sidebar is narrow. WHAT THE TWO TRACKS ARE WORTH was measured on the
     version where the block and the button were always on screen: four scenes, the card 541 at a
     351px sidebar two-by-two against 703 in one column, and the difference is whether the button
     that buys something is above the fold on a 600px-tall sidebar. Neither figure is this version's,
     since nothing is on screen here until a price is pressed; the current ones are in
     docs/shop-spec.md section 3-1b, where the card opens at 616 with five scenes and 900 at 250. */
  .sh-slots{display:grid;grid-template-columns:repeat(auto-fit,minmax(132px,1fr));gap:11px 8px;}
  .sh-shead{display:flex;flex-direction:column;min-width:0;}
  .sh-sn{font-size:12.5px;font-weight:700;color:var(--text);white-space:nowrap;}
  .sh-sw{font-size:10.5px;line-height:13px;color:var(--muted);white-space:nowrap;overflow:hidden;
    text-overflow:ellipsis;}
  .sh-opts{display:grid;gap:4px;margin-top:5px;}
  .sh-cell{position:relative;display:flex;flex-direction:column;align-items:center;
    justify-content:flex-end;gap:2px;
    height:64px;padding:0 0 4px;border:0;border-radius:9px;background:var(--inner);
    box-shadow:inset 0 0 0 1px var(--iborder);font-family:inherit;font-size:inherit;}
  .sh-pic{width:100%;height:36px;object-fit:contain;object-position:bottom;
    image-rendering:pixelated;display:block;}
  /* THE ONE IN USE, in the shape the roster's picked card already has (.cr-card.selected above):
     the same ember, the same tint, no new colour and no gold. The word in the cell says it too, so
     this is not the only way to see it */
  .sh-cell.on{background:rgba(232,137,90,.13);box-shadow:inset 0 0 0 1.5px #e8895a;}
  /* ...and the word in it carries the same weight as the ring, so the ring is never the only way
     to see it. The scene cells already got this through .owned; the last row's do not, because
     there the question is not whether you have the drawing but whether it is in play at all */
  .sh-cell.on .sh-tag{color:var(--text);}
  /* WHAT THE ONE BUTTON IS AIMED AT, in the same ember and a different shape. The ring above says
     what IS; this bar lies on the bottom edge, directly under the price, and says what Buy pays.
     A SHAPE AND NOT A SECOND COLOUR: the screen has one accent and the two marks never land on one
     cell, so the only place they have to hold apart is the row that shows both, where they sit side
     by side as a box and an underline. The bar is a fill rather than an outline so it survives the
     high-contrast theme, where --card and --inner are both black and a lifted plate would say
     nothing. And it is not the only way to see which one it is: the block above the button is
     filled from the same drawing and writes its name and its price out. */
  .sh-cell.aim::after{content:'';position:absolute;left:8px;right:8px;bottom:0;height:2px;
    border-radius:2px 2px 0 0;background:#e8895a;}
  /* ...and a cell is pressable in two senses (webview.js): a scene with more than one drawing of
     its own chooses between them, and a price points the button below at itself. A scene with one
     drawing is settled and is neither */
  .sh-cell.pick,.sh-cell.buy{cursor:pointer;}
  .sh-cell.pick:hover:not(.on),.sh-cell.buy:hover:not(.aim){background:rgba(127,127,127,.09);}
  .sh-cell.pick:focus-visible,.sh-cell.buy:focus-visible{outline:2px solid var(--focus);
    outline-offset:1px;}
  /* --- THE LAST ROW, which is not one of the scenes and is not drawn as one.
     WHY IT IS NOT IN THE GRID ABOVE, in two parts. Mechanically: that grid is a RECTANGLE, every
     scene given as many cells as the widest one has (webview.js), so a four-cell row among them
     would make all five of them four wide, eleven of the twenty empty, and the shelf drop from two
     columns to one. And in meaning: a scene holds exactly one drawing and always holds one, while
     this holds a SET that may be empty, and empty is the useful state in it. Two shapes, two
     places. So it sits under them, across the whole width, with a hairline between.
     THE HAIRLINE IS THE DIVIDER, not a card and not a second accent: a box around it would make it
     the loudest thing on a screen whose subject is the scenes above. */
  .sh-rand{margin-top:11px;padding-top:11px;border-top:1px solid var(--iborder);}
  /* FOUR ACROSS WHERE THERE IS ROOM, two by two where there is not, by the same auto-fit the shelf
     above uses and with the same 64px cell. Four of them plus the gaps come to 268 against the 273
     this panel is built for; at a 250px sidebar four would be 40 wide, which is narrower than the
     word inside them, and the row folds instead, which is what the scenes above do at that width */
  .sh-rand .sh-opts{grid-template-columns:repeat(auto-fit,minmax(60px,64px));}
  /* --- THE SECOND SHELF: the panel themes, under the second prefix (shop.js).
     IT IS DRAWN AS THE LAST ROW IS and not as a scene, for the same two reasons: the grid above is
     a RECTANGLE sized to the widest scene, so a six-cell row among them would make all five six
     wide and drop the shelf to one column; and in meaning a theme is not one of five moments, it
     is what the whole panel is wearing. So it sits under them, across the width, behind the same
     hairline. */
  .sh-themes{margin-top:11px;padding-top:11px;border-top:1px solid var(--iborder);}
  .sh-themes .sh-opts{grid-template-columns:repeat(auto-fit,minmax(60px,64px));}
  /* WHAT A THEME'S CELL SHOWS, since it cannot show a panel. The cell is 64px square and the thing
     being sold is a card the size of this whole sidebar, so a thumbnail of it would be a smudge.
     What it shows instead is the three things that read at 48x34: the theme's own CARD COLOUR, its
     SCENE (the backdrop, at the panel's own scale so the texture is the texture and not a stretch)
     and a bar in its ACCENT.
     THE TOKENS ARE RESET HERE, not inherited. A reader browsing the shelf is WEARING one theme and
     looking at eight, so without this line every cell would be painted in the worn one and the
     shelf would be one colour. Each theme writes its own values on .th-chip[data-th="<id>"]:
     themes/registry.js puts the accent there and the theme's own CSS puts the rest. */
  .th-chip{--accent:#e8895a;--accent-hi:#f0a882;--card:#232326;--text:#ececec;--th-scene:none;
    position:relative;width:48px;height:34px;border-radius:5px;display:block;overflow:hidden;
    background:var(--card);box-shadow:inset 0 0 0 1px rgba(127,127,127,.3);}
  /* ...AND IT HAS TO SAY SO ITSELF. The display:block one line up out-ranks the browser's own
     [hidden] rule, so the chip the script hid stayed on the screen: a theme's cell showed the
     chip AND the drawing's img with nothing in its src, which is the broken-image box. Both
     halves of the block need this and neither had it, so the block had two pictures in it
     whichever shelf the aimed row came off (2026-11-26) */
  .th-chip[hidden]{display:none;}
  .th-chip::before{content:'';position:absolute;inset:0;background:var(--th-scene);
    background-size:250px 598px;}
  .th-chip::after{content:'';position:absolute;left:7px;bottom:7px;width:24px;height:4px;
    border-radius:2px;background:linear-gradient(90deg,var(--accent),var(--accent-hi));}
  /* ...and the same chip at the size the drawing would be, in the block beside the Buy button, so
     that block is the same shape whichever shelf the aimed row came off */
  .sh-try .th-chip{width:88px;height:74px;border-radius:10px;flex:none;}
  /* --- NO THIRD SHELF (1.55.0). The agents' appearances had a row here, a sprite in each cell and
     a sprite in the box beside Buy, until the owner moved them to the agent's settings sheet: the
     shop sells what is seen on the Usage tab. Their price and their Buy are drawn there now
     (.am-price above), in this screen's own words. */
  /* A THEME THAT IS NO LONGER SOLD AND WAS NEVER BOUGHT HAS NO CELL AT ALL, so it has no style
     either (2026-11-28, webview.js, shopThemeCellHtml). There was a greyed-out plate with the word
     "Gone" on it here, and it was the right answer to the wrong question: a shelf of eight cells
     where six say "Gone" is a shop that mostly advertises what it will not sell. The cell a
     reader WHO BOUGHT one gets is the ordinary owned cell, which is what lets them wear it. */
  /* AN EMPTY SLOT: the frame, and the word in the middle of it. NO PICTURE, which is the one thing
     that tells it from a drawing nobody can press: that one has a crab in it and says when the
     crab shows up, and this says only that something will go here */
  .sh-cell.soon{justify-content:center;}
  /* a cell says what it is in WORDS as well as in weight: free, own, what it costs, or Soon */
  .sh-tag{font-size:10.5px;line-height:12px;font-weight:700;color:var(--muted);
    font-variant-numeric:tabular-nums;}
  .sh-cell.owned .sh-tag{color:var(--text);}
  /* WHAT IS ON SALE, next to the button that buys it, DRAWN IN THE BOX IT WILL BE DRAWN IN: 88 x
     74, fitted with contain and stood on the bottom edge, which is the mascot's own box to the
     pixel (.sparkle above). A preview with any other geometry is a promise the panel then breaks,
     and this one cannot drift because the rules are the same three. The plate behind it is
     --track, the surface this stylesheet already uses to lift a block off a card. */
  /* IT WRAPS RATHER THAN SQUEEZING THE NAME. The picture is a fixed 88 and the words beside it ask
     for 100, so at a 250px sidebar (144 of content) the two cannot share a line and the words drop
     under the picture instead: measured, the name and the price were cut off at 44px wide before
     this, which is a price a reader cannot read. The height follows, so min-height and not height */
  .sh-try{display:flex;flex-wrap:wrap;align-items:flex-end;gap:12px;min-height:90px;margin-top:13px;
    padding:8px 14px;box-sizing:border-box;border-radius:12px;background:var(--track);}
  .sh-try[hidden]{display:none;}
  /* A PRESS ON A PRICE IS ANSWERED HERE. With one drawing on sale the cell it lands on is already
     the aimed one, so the shelf has nothing to move and the only honest answer is the block the
     price was sent to saying so. It is a step of attention and not decoration, which is the only
     reason there is motion on this screen at all */
  .sh-try.ping{animation:shPing .18s ease-out;}
  @keyframes shPing{0%{transform:scale(1);}45%{transform:scale(1.02);}100%{transform:scale(1);}}
  @media (prefers-reduced-motion:reduce){.sh-try.ping{animation:none;}}
  .sh-try img{width:88px;height:74px;object-fit:contain;object-position:bottom;
    image-rendering:pixelated;display:block;flex:none;}
  .sh-try img[hidden]{display:none;}
  .sh-what{flex:1 1 100px;display:flex;flex-direction:column;gap:3px;min-width:0;padding-bottom:7px;}
  .sh-nm{font-size:12.5px;font-weight:700;color:var(--text);
    white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
  .sh-price{display:inline-flex;align-items:center;gap:4px;
    font-size:11px;font-weight:700;color:var(--text);font-variant-numeric:tabular-nums;}
  /* --- credits: header second line. The coin fills bottom-up in 6 rows toward the next credit --- */
  /* no margin on top: it used to sit under a 16px title and it is the only line in .ttl now */
  .ttl .t2.cc{display:flex;align-items:center;gap:4px;font-size:12px;line-height:16px;}
  .cc-coin{width:16px;height:16px;flex:none;display:block;shape-rendering:crispEdges;}
  .cc-r{opacity:.3;transition:opacity .25s ease;}
  .cc-r.on{opacity:1;}
  .cc-bal{font-weight:700;color:var(--text);font-variant-numeric:tabular-nums;white-space:nowrap;}
  .cc-unit{color:var(--muted);white-space:nowrap;}
  .cc.counting .cc-bal{color:var(--muted);}
  .cc.counting .cc-coin{animation:pulse 1.4s ease-in-out infinite;}
  .cc-coin.flip{animation:ccFlip .4s ease-in-out;}
  @keyframes ccFlip{0%,100%{transform:scaleX(1);}50%{transform:scaleX(.12);}}
  /* the word goes by width, not by measurement, so it doesn't blink when switching tabs
     (the Agents tab has no chevron and is 30px wider) */
  @media (max-width:290px){.cc-unit{display:none;}}
  .cc.fit1 .cc-unit{display:none;}
  .cc.fit2 .cc-bal{display:none;}
  @media (prefers-reduced-motion:reduce){.cc-coin.flip,.cc.counting .cc-coin{animation:none;}.cc-r{transition:none;}}
  /* --- header credits: the way into the blackjack table --- */
  button.cc{background:transparent;border:0;font-family:inherit;color:inherit;text-align:left;cursor:pointer;padding:1px 6px 1px 3px;border-radius:6px;width:fit-content;max-width:100%;}
  button.cc:hover,button.cc[aria-pressed="true"]{background:var(--track);}
  /* the same token as the casino's rings: this button is the door into it, and ember measures
     2.57:1 on the light --card (#ffffff) the ring is drawn inside */
  .wk-more{margin-left:6px;background:var(--track);border:0;color:var(--muted);font-size:10.5px;font-weight:600;padding:1px 7px;border-radius:6px;cursor:pointer;font-family:inherit;vertical-align:1px;}
  .wk-more:hover{color:var(--text);}
  .wk-card{max-width:420px;}
  /* .wk-empty was declared here and written nowhere: one rule, no element, in the whole product.
     It is gone rather than kept for the day somebody needs it, and the reason is where it sat.
     This sheet is gated by NAME (test/panel-css.test.js, touchesWeekly), and the names come out of
     the markup webview.js builds -- so a rule for a class nobody writes is attributed to nothing,
     counted by nothing, and refused by nothing. At 12px it was harmless; at 9px it would have been
     a size this panel does not have, on a sheet the gate reads, passing. Dead code in the one
     blind spot of the check that covers this sheet is worse than dead code. */
  .wk-sheet{animation:wkFadeIn .2s ease-out;}
  .wk-sheet .sheet-card{animation:wkCardIn .26s cubic-bezier(.2,.8,.2,1);}
  .wk-sheet.closing{animation:wkFadeOut .18s ease-in forwards;}
  .wk-sheet.closing .sheet-card{animation:wkCardOut .18s ease-in forwards;}
  @keyframes wkFadeIn{from{opacity:0}to{opacity:1}}
  @keyframes wkFadeOut{from{opacity:1}to{opacity:0}}
  @keyframes wkCardIn{from{opacity:0;transform:translateY(12px) scale(.98)}to{opacity:1;transform:none}}
  @keyframes wkCardOut{from{opacity:1;transform:none}to{opacity:0;transform:translateY(8px) scale(.98)}}
  .wk-in{animation:wkFadeIn .22s ease-out;}
  .wk-wait{display:flex;justify-content:center;padding:6px 0;}
  .wk-wait.big{padding:26px 0;}
  .wk-spin{width:16px;height:16px;border-radius:50%;border:2px solid var(--track);border-top-color:#e8895a;animation:wkSpin .7s linear infinite;}
  .wk-wait.big .wk-spin{width:22px;height:22px;}
  @keyframes wkSpin{to{transform:rotate(360deg)}}
  .wk-fold > summary{list-style:none;cursor:pointer;display:flex;align-items:center;gap:6px;user-select:none;}
  .wk-fold > summary::-webkit-details-marker{display:none;}
  .wk-fold > summary::before{content:'';width:0;height:0;border-left:4px solid currentColor;border-top:3.5px solid transparent;border-bottom:3.5px solid transparent;transition:transform .18s ease;flex:none;}
  .wk-fold[open] > summary::before{transform:rotate(90deg);}
  .wk-fold > summary:hover{color:var(--text);}
  .wk-fold-top{margin-left:auto;text-transform:none;letter-spacing:0;font-weight:500;max-width:60%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
  .wk-fold[open] .wk-fold-top{visibility:hidden;}
  .wk-fold[open] > .wk-rows{animation:wkFold .22s ease-out;}
  @keyframes wkFold{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}
  .wk-right{text-align:right;}
  .wk-head-btns{display:flex;gap:2px;}
  .sheet-x.wk-refresh svg{transform:none;width:14px;height:14px;}
  .sheet-x.wk-refresh.busy svg{animation:wkSpin .8s linear infinite;}
  @media (prefers-reduced-motion:reduce){.wk-sheet,.wk-sheet .sheet-card,.wk-sheet.closing,.wk-sheet.closing .sheet-card,.wk-in,.wk-fold[open] > .wk-rows{animation:none;}}
  /* --- THE WEEKLY SHEET'S TYPE, WHICH IS THE PANEL'S SIX AND NOT A SCALE OF ITS OWN -------------
     This sheet is an overlay of the Usage tab, so the six sizes docs/game-panels.md section 2 fixed
     (22 / 16 / 12.5 / 12 / 11 / 10.5) are the six it gets. It PAINTED NINE until 2026-12-07 --
     28 / 16 / 14 / 13 / 12 / 11 / 10.5 / 10 / 9.5, with six of them inside one 1.368x band -- which
     is a sheet of one undifferentiated size with a 28 on top of it.
     NINE PAINTED AND TEN DECLARED, because the two questions have two answers and both get asked
     about this sheet. The tenth was 11.5px on .wk-row, and that class lived only inside the four
     folds this sheet opens closed, so no reader ever saw it: a count taken off the laid-out page
     says nine, and a count taken off these declarations says ten. test/panel-css.test.js reads
     declarations and therefore answers ten on that source; letterstyles.js carries the same pair.
     The reason it drifted is that
     test/panel-css.test.js only looked at the Usage tab's own markup, and #weeklyModal is written
     after it in html.js, so this sheet was the one screen outside the gate. The gate reads it now.
     THE 22 IS A CEILING AND NOT A TASTE: it is the Usage tab's own hero figure, and a sheet reached
     FROM that tab may not print a bigger number than the tab it came out of.
     .sheet-head and .sheet-sec are shared with the settings sheet, the room sheet and the agent
     sheet, so this sheet's two overrides are scoped to it rather than taken off those rules. */
  .wk-sheet .sheet-head{font-size:12.5px;}
  .wk-sheet .sheet-sec{font-size:10.5px;}
  .wk-host{color:var(--muted);font-size:11px;margin:-6px 0 12px;}
  .wk-share{display:flex;align-items:baseline;gap:8px;}
  .wk-big{font-size:22px;font-weight:800;color:var(--text);line-height:1;}
  .wk-big small{font-size:12px;font-weight:700;}
  .wk-tot{color:var(--muted);font-size:16px;font-weight:700;}
  .wk-mwrap{position:relative;--other:rgba(140,140,140,.45);}
  .wk-legend{--other:rgba(140,140,140,.45);}
  .wk-meter{display:flex;height:10px;border-radius:5px;background:var(--track);margin:9px 0 4px;overflow:hidden;}
  .wk-meter i{display:block;height:100%;flex:none;cursor:default;transition:filter .12s;}
  .wk-meter i + i{box-shadow:inset 1px 0 0 var(--card);}
  .wk-meter i:hover{filter:brightness(1.18);}
  .wk-tip{position:absolute;top:100%;margin-top:-1px;z-index:2;white-space:nowrap;pointer-events:none;background:var(--text);color:var(--card);font-size:11px;font-weight:600;padding:3px 7px;border-radius:5px;}
  .wk-legend{display:flex;gap:12px;color:var(--muted);font-size:10.5px;}
  .wk-legend b{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:4px;vertical-align:0;}
  .wk-note{color:var(--muted);font-size:10.5px;margin-top:6px;line-height:1.35;}
  /* THE THREE TOTALS ON ONE LINE, AND NOT IN THREE PLATES. Three filled boxes with a figure and a
     noun in each stood here until 2026-12-07 (.wk-stats and .wk-stat, deleted with this rule's
     arrival) and they came to 56px of the sheet. They were also three grey blocks arguing with the
     percentage above them for the first thing read, which is a contest a total should not enter.
     The letter's own foot had already settled it for the same three numbers (letterstyles.js,
     .lt-foot): the figure is the ink and the noun is the label.
     BOTH FIGURES ARE THE BLOCK, measured in Chrome on the real sheet at the house width of 351
     (tools/shoot-panels.mjs --only weekly, probed from the element above's bottom edge to this
     one's, so the collapsed margin is counted once): the plates ran 231.17 to 287.17, and this
     runs 225.17 to 255.17. 56.00 against 30.00. */
  .wk-line{display:flex;flex-wrap:wrap;gap:4px 16px;margin-top:15px;font-size:12px;color:var(--text);}
  .wk-line span{color:var(--muted);font-size:10.5px;}
  /* NO margin-top, because this chart is a fold's content now and the summary above it carries the
     7px every other fold on this sheet has (.sheet-sec's own margin). It had 6 of its own while it
     was a bare block under a heading, where the two collapsed to 7; inside a flex .wk-rows nothing
     collapses and the same 6 would have added to the 7 on this fold alone. */
  .wk-chart{display:flex;align-items:flex-end;gap:5px;height:96px;}
  .wk-col{flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;min-width:0;height:100%;justify-content:flex-end;}
  .wk-bar{width:100%;max-width:30px;display:flex;flex-direction:column;justify-content:flex-end;border-radius:4px 4px 2px 2px;overflow:hidden;background:transparent;}
  .wk-bar .sub{background:rgba(232,137,90,.45);}
  .wk-bar .main{background:#e8895a;}
  .wk-col .n{font-size:10.5px;color:var(--muted);white-space:nowrap;}
  .wk-col .d{font-size:10.5px;color:var(--muted);}
  .wk-col.today .d{color:var(--text);font-weight:700;}
  .wk-rows{display:flex;flex-direction:column;gap:6px;}
  .wk-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 8px;font-size:12px;color:var(--text);}
  .wk-row .nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
  .wk-row .val{color:var(--muted);font-size:10.5px;white-space:nowrap;}
  .wk-row .tr{grid-column:1 / -1;height:4px;border-radius:3px;background:var(--track);overflow:hidden;}
  .wk-row .tr i{display:block;height:100%;background:#e8895a;border-radius:3px;}
  .wk-team-form{display:flex;flex-wrap:wrap;gap:6px;}
  .wk-team-form input{flex:1 1 140px;min-width:0;background:var(--track);color:var(--text);border:1px solid var(--iborder);border-radius:7px;padding:5px 8px;font-size:12px;font-family:inherit;}
  .wk-team-form button{background:#e8895a;color:#fff;border:0;border-radius:7px;padding:5px 12px;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit;}
  .wk-team-form button.ghost{background:transparent;color:var(--muted);border:1px solid var(--iborder);}
  .wk-team{display:flex;flex-direction:column;gap:6px;}
  .wk-trow{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 8px;font-size:12px;color:var(--text);}
  .wk-trow .nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
  .wk-trow .pc{font-weight:700;}
  .wk-trow .tr{grid-column:1 / -1;height:5px;border-radius:3px;background:var(--track);overflow:hidden;}
  .wk-trow .tr i{display:block;height:100%;background:rgba(232,137,90,.55);border-radius:3px;}
  .wk-trow.me .tr i{background:#e8895a;}
  .wk-trow.me .nm{font-weight:700;}
  .wk-trow.stale{opacity:.55;}
  .wk-note a{color:#e8895a;}
  /* --- THE WAY BACK TO THE LETTER, AT THE FOOT OF THE SHEET ------------------------------------
     The header's bubble is the only other door and it is open for one week out of the two: it goes
     back to a heart the moment the letter has been read (webview.js, renderBubble), and after that
     there is no entrance to a letter that is still in the record. This is that entrance.
     THE HAIRLINE IS NOT DECORATION. Under five folds, a sixth line in a fold's own type is read as
     a sixth fold; the rule is what ends the list before this row starts. It is the same --border
     the card's own edge is drawn in.
     font:inherit COMES FIRST ON PURPOSE. It is a shorthand, so it resets font-size, font-weight and
     line-height to the body's values: written after them it silently undoes all three. That has
     already happened once in this file, to .bubble's line-height.
     AND IT IS FIRST IN THE QUEUE FOR THE LIGHT --muted, which is not a defect of this rule and is
     not being fixed here. Light --muted is #78787f, and it measures 4.38:1 on the light --card
     (#ffffff) and 4.06:1 on --inner (#f6f6f7); this sheet's body sits on --card, so 4.38 is the
     figure for this row. Both are under the 4.5:1 that 10.5px text asks for, and the token is worn
     by every muted line on every screen, so moving it is a whole-panel change with its own
     measurements. What puts this row at the head of that queue is that it is a DOOR and not a
     label: once the header's bubble has gone back to a heart (webview.js, renderBubble), this is
     the only way into a letter that is still in the record. Dark is clear either way
     (#8b8b90: 4.62:1 on --card, 5.19:1 on --inner). Measured 2026-12-07, WCAG relative luminance. */
  .wk-hr{height:1px;background:var(--border);margin-top:18px;}
  .wk-letter{display:flex;align-items:center;gap:6px;margin-top:15px;width:100%;
    font:inherit;font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.6px;
    background:none;border:0;padding:0;color:var(--muted);cursor:pointer;
    -webkit-appearance:none;appearance:none;}
  .wk-letter:hover{color:var(--text);}
  .wk-letter:focus-visible{outline:2px solid var(--focus);outline-offset:3px;border-radius:3px;}
  .wk-letter svg{flex:none;}
  button.cc:focus-visible{outline:none;box-shadow:inset 0 0 0 1.5px var(--focus);} /* .ttl clips outside outlines */
  /* The header crab used to be hidden in the games area, on the grounds that "the crab climbs down
     to deal". The one that deals is the dealer on the felt, a 16x22 drawing at card scale, and the
     two were never on screen together in a way a reader could confuse. A mark that disappears on
     two of three tabs is not a mark, so it stays on all of them (header-fold-spec, 3-4). The
     dealer crab is untouched. */
  /* Every game screen's CSS lives with that game: the casino chrome in games/casino.js and the
     rest in games/<id>/meta.js, appended after this stylesheet by games/registry.js. */
  /* ============================ THE CHRISTMAS GIFT OF 2026 =======================================
     gift.js decides, giftscene.js draws, and this is all of its CSS, in one block so it can be
     deleted in one piece once the window has closed (2027-01-01). Every number is the approved
     mockup's (docs/xmas-gift-mockup/index.html, layout A) and every colour is one the panel already
     has: games/tiles.js's red #d4453a and gold #e8b23a, the coin's #ffd166, the panel tokens.

     THE BUBBLE'S FOURTH STATE. The same geometry as the letter's (.bubble.letter above), written out
     again rather than grouped with it, so that taking the gift out touches no rule the recap uses.
     The border is the glyph's red, the letter's own rule (a waiting state reads as a different
     object, not the same one larger). */
  .bubble.gift{padding:5px 6px;border-color:#d4453a;cursor:pointer;}
  .bubble.gift svg{width:14px;height:14px;}
  .bubble.gift.say{right:auto;left:29px;display:flex;align-items:center;gap:5px;padding:3px 8px 3px 6px;}
  .bubble.gift.say .say1{display:block;}
  .bubble.gift.say.fit1 .say1{display:none;}
  .bubble.gift.say.fit1 .say2{display:block;}
  .bubble.gift.say.fit2{left:auto;right:-13px;padding:5px 6px;}
  .bubble.gift.say.fit2 .say2{display:none;}
  /* ONE WIGGLE AFTER THE POP AND ONE ON HOVER, then still: the .bubble.pop rule's reason, a mark that
     never stops moving is one the reader stops seeing. The axis is the box's foot */
  .bubble .gg{transform-origin:50% 100%;}
  .bubble .gg.wig,.bubble.gift:hover .gg{animation:gWig .3s ease-in-out;}
  @keyframes gWig{0%,100%{transform:none}25%{transform:rotate(-12deg)}50%{transform:rotate(10deg)}75%{transform:rotate(-6deg)}}
  /* the box has left the bubble: hidden for as long as the stage is up (the exit animation fills
     toward this, and a cancelled one lands on it) */
  .bubble.gx-gone{opacity:0;transform:scale(0);}
  @media (prefers-reduced-motion:reduce){.bubble .gg.wig,.bubble.gift:hover .gg{animation:none;}}

  /* THE STAGE IS A LAYER OF THE CARD, not a .sheet on the body. The card isolates, so nothing outside
     it can come between the header and the content, and the header has to stay ABOVE the stage: the
     coins fly under it into the header coin, and the balance counts up there. So while the stage is
     up (.card.gx-up) the header is lifted over it, and the stage sits over every layer of the card,
     the snow's included (5). The theme's frame is outside the card and stays over both, which is
     where it always is. Nothing changes for the 364 days the stage is never up.
     THE GROUND IS ERASED, NOT DIMMED: --card from 0 to 1. A dark veil let the usage figures show
     through the snow and the two Claudes, which read as dirt (spec 3).
     THE RESTING STYLE OF EVERY PART IS THE OPENED SCENE. The animations fill toward it, so a skip and
     a reader without motion land here by cancelling them; .shut is the closed box of the first second */
  .gx{position:absolute;inset:-1px;z-index:6;border-radius:16px;display:none;overflow:hidden;--gx-snow:#ffffff;}
  body.vscode-light .gx{--gx-snow:var(--track);}  /* white snow is invisible on the light card */
  .gx.on{display:block;}
  .card.gx-up > .head{z-index:7;}
  .gx-dim{position:absolute;inset:0;border-radius:16px;background:var(--card);}
  /* the letter's top is where the tab strip was: 30 padding + 44 header + 13 gap + 1 border */
  .gx-col{position:absolute;left:0;right:0;top:0;padding:88px 13px 0;display:flex;flex-direction:column;}
  .gx-card{position:relative;background:var(--inner);border:1px solid var(--iborder);border-radius:13px;
    padding:13px 15px 16px;transform-origin:50% 50%;}
  .gx-tag{display:flex;align-items:center;gap:6px;min-height:24px;}
  .gx-tag svg{width:16px;height:16px;flex:none;display:block;}
  .gx .cc-r{opacity:1;}   /* the header coin's drawing, every row lit */
  .gx-amt{font-size:16px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--text);}
  .gx-unit{font-size:12px;color:var(--muted);}
  /* another window opened it first: the letter is the same, but this window paid nothing */
  .gx.nocoin .gx-tag > .cc-coin,.gx.nocoin .gx-amt,.gx.nocoin .gx-unit{display:none;}
  .gx-x{margin-left:auto;background:transparent;border:0;color:var(--muted);cursor:pointer;padding:3px;border-radius:6px;display:flex;line-height:0;}
  .gx-x:hover{background:var(--track);color:var(--text);}
  .gx-x:focus-visible{outline:2px solid var(--focus);outline-offset:1px;}
  .gx-x svg{width:15px;height:15px;transform:rotate(180deg);}
  .gx-rule{height:1px;background:var(--border);margin:12px 0;}
  .gx-letter p{margin:0;font-size:12px;line-height:1.6;color:var(--text);text-wrap:pretty;}
  .gx-letter p + p{margin-top:10px;}
  .gx-letter .sign{font-weight:700;}
  /* the address: --text and an underline, because the light --focus is 4.05:1 on --inner and this
     is 12px text. A button the host answers (giftMail), drawn as the link it reads as */
  .gx-mail{font:inherit;font-weight:600;color:var(--text);text-decoration:underline;text-underline-offset:2px;
    cursor:pointer;background:transparent;border:0;padding:0;margin:0;-webkit-appearance:none;appearance:none;}
  .gx-mail:focus-visible{outline:2px solid var(--focus);outline-offset:2px;border-radius:2px;}
  .gx-ground{position:relative;height:calc(5px + 59px * max(1, var(--gx-k, 1)));margin-top:6px;}   /* never shorter than at 1x: the 56px box does not shrink with the cast */
  .gx-slot{position:absolute;inset:0;}
  .gx-snow{position:absolute;left:-4px;bottom:0;height:10px;display:block;}
  /* THE TWO CLAUDES, 36px of body each at --gx-k 1. The two APNGs have different canvases, so each is scaled by
     its own measured body box (spec 3): the box here is the body, and the img is placed so the body
     fills it. The snowball one is MIRRORED to face the box, on the img, because the entrance moves
     the outer box and two transforms on one element would overwrite each other */
  .gx-cl{position:absolute;bottom:0;}
  /* max-width/max-height none: VS Code puts img{max-width:100%;max-height:100%} in every webview (its
     vscode-default layer), and the img is MEANT to overflow its body box. Without this the editor shrank
     each Claude into that box and its bottom offset sank it under the snow (1.59.0 and 1.60.0, 2026-12-24) */
  .gx-cl img{position:absolute;display:block;image-rendering:pixelated;pointer-events:none;max-width:none;max-height:none;}
  /* --gx-k is giftscene.js's castK(): what fits the slot, from 0.3 in the narrowest sidebar up to 2 */
  .gx-merry{width:calc(47.1px * var(--gx-k, 1));height:calc(36px * var(--gx-k, 1));}
  .gx-merry img{width:calc(102.7px * var(--gx-k, 1));left:calc(-23.1px * var(--gx-k, 1));bottom:calc(-25.7px * var(--gx-k, 1));}
  .gx-snowc{width:calc(47.9px * var(--gx-k, 1));height:calc(36px * var(--gx-k, 1));}
  .gx-snowc img{width:calc(112.2px * var(--gx-k, 1));left:calc(-41.8px * var(--gx-k, 1));bottom:calc(-21.4px * var(--gx-k, 1));transform:scaleX(-1);}
  /* the box: flight > squash and wobble > parts, 12 columns at 4px */
  .gx-box{position:absolute;width:48px;height:56px;left:0;top:0;transform-origin:0 0;z-index:3;}
  .gx-bi{position:absolute;inset:0;transform-origin:50% 100%;}
  .gx-bi > *{position:absolute;left:0;}
  .gx-bow{top:0;z-index:4;opacity:0;}
  .gx-lid{top:16px;z-index:4;transform-origin:50% 50%;opacity:0;}
  .gx-bc{top:24px;z-index:2;opacity:0;}
  .gx-bo{top:12px;z-index:2;}
  .gx-bi > .gx-glow{left:-36px;top:-44px;width:120px;height:120px;border-radius:50%;z-index:1;opacity:0;
    background:radial-gradient(circle,rgba(255,209,102,.95) 0,rgba(255,209,102,.45) 34%,rgba(255,209,102,0) 68%);}
  .gx-bi > .gx-in{left:8px;top:24px;width:32px;height:4px;background:#ffd166;z-index:3;opacity:0;}
  .gx-bi > .gx-note{left:9px;top:20px;z-index:1;opacity:0;}
  .gx.shut .gx-bow,.gx.shut .gx-lid,.gx.shut .gx-bc{opacity:1;}
  .gx.shut .gx-bo,.gx.shut .gx-card,.gx.shut .gx-cl{opacity:0;}
  .gx-fx{position:absolute;inset:0;pointer-events:none;z-index:4;}
  .gx-fx > *{position:absolute;left:0;top:0;will-change:transform;}
  .gx-fx .cn svg{width:16px;height:16px;display:block;}
  /* the receipt under the credits button, in the header: the speech bubble's own material, and
     #1d1d1f for the reason .bubble.say gives (that ground is white on every theme) */
  .gx-chip{position:absolute;z-index:7;background:var(--bubble);border:1px solid var(--bubblebd);border-radius:8px;
    box-shadow:0 2px 5px rgba(0,0,0,.2);padding:2px 7px;font-size:11px;font-weight:700;line-height:14px;color:#1d1d1f;
    font-variant-numeric:tabular-nums;white-space:nowrap;opacity:0;pointer-events:none;}
`;
