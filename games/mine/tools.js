// WHAT THE CRAB IS HOLDING, what the blow knocks loose, and how five hundred steps show on a tool
// there are ten drawings of.
//
// WHY THIS IS NOT games/mine/ore.js. That file is what stands IN the rock and this is what hits
// it, which is a different question with a different answer: a seam is placed by the host and
// never moves, and everything here is pinned to the crab and swings with it. They travel the same
// road (an SVG data URI in the mine's own stylesheet, because games/registry.js already
// concatenates every game's `css` into the page and a panel cannot ask the host for a URI), and
// the palette, the 24-unit habit and the `uri()` escape are ore.js's so there is one copy of each.
//
// THE PICK IS NOT IN mine-dig.png. The 16 frames the user drew are a crab, a white arc and gold
// sparks, and there is no pick in any of them, so the tool is a second element laid over the strip
// and turned about the crab's claw. That is also what makes a step VISIBLE: the strip is one
// drawing for every step, and the thing that changes when 12,500 credits are spent has to be
// something the reader can point at.
//
// TEN DRAWINGS, AND WHAT CHANGED TO MAKE TEN POSSIBLE IS THE NAME (1.45.0). The rule that held
// this to four was a real one and it still is: A READER SEES ONE PICK AT A TIME, so two shades of
// one shape cannot be told apart, because brightness ranks only when the two are side by side.
// What follows from that is that the drawing cannot be the RANK -- and until 1.45.0 the drawing
// was all there was, so the number of drawings had to be the number of ranks the eye could hold.
//
// Now a purchase that changes the tool PRINTS ITS NAME AND ITS ORDINAL (mine.js's TIER_NAMES, and
// games/mine/panel.js's mnRank: `Iron pick 4/10`, for 1,400ms). So the two jobs have come apart:
// the name ranks and the drawing only has to be a DIFFERENT drawing, which the eye can do at ten
// without being able to order them. The reason to want ten is the reader's own: the fourth and
// last drawing was fitted on day 8 of a 94-day ladder, and they said the tool "ends at the glowing
// gold one".
//
// EACH ONE STILL ADDS A PART THAT CAN BE COUNTED rather than only a colour, because that is what
// makes two of them different at 28px:
//
//   1  Wood        one short blade                             the plainest tool there is
//   2  Stone       one blade becomes two                       (the shape itself)
//   3  Copper      a collar appears on the haft                (a part that was not there)
//   4  Iron        the blades lengthen                         (the same parts, further out)
//   5  Obsidian    dark glass with a lit top                   (the fill and the outline swap)
//   6  Diamond     a stone standing out of the head            (one part, above the outline)
//   7  Blacksteel  two rivets on a gold collar                 (two parts, countable)
//   8  Hellfire    three tongues of flame off the top edge     (three, upward, warm)
//   9  Glacier     three shards of ice off the lower one       (three, downward, cold)
//   10 Cosmic      four sparks around a gold head              (four, and the brightest fill)
//
// AND EVERY ADDED PART BREAKS THE OUTLINE. This was got wrong once and the render is what said so:
// the first set of these put the stone, the shards and a lit edge INSIDE the head, and at 28px
// against the rock not one of them existed -- the head is three units thick, so a part inside it
// is a single pixel of a slightly different colour and four of the ten tools were copies of the
// one below them. See the parts themselves.
//
// THE DARK FILLS CARRY A LIGHT OUTLINE AND THE LIGHT ONES A DARK OUTLINE, which is games/mine/
// ore.js's own prescription and not a new one: slab against steel is 7.20:1 and ink against steel
// is 10.06:1, so a dark head keeps its silhouette over any face of this wall, while ink against
// the rock itself is 1.40:1 and would lose it. Nothing here is a new colour.
//
// ...AND THE GLOW BANDS ARE STILL THE LADDER ITSELF (docs/mine-mockup/spec-dig.md, section 5).
// Ten drawings are not five hundred either, so the five GLOW bands go on carrying how far up the
// ladder the tool is, as a second axis off `step`. See GLOW below for why it is a drop-shadow and
// why it is gold.
//
// NO SEMICOLON AND NO BRACE may appear in the SVG strings, for ore.js's reason: they are spliced
// into a stylesheet, and test/panel-css.test.js parses the root one by splitting on exactly those
// two characters. Everything inside an svg() call below is presentation attributes for that reason.
'use strict';
const { C, uri } = require('./ore');

// The pick's own box. 28 units at 28px, so a unit is a pixel and the transform-origin the
// stylesheet turns it about (7.5px 25.9px, the crab's claw) is in the same numbers as these paths
function pickSvg(body) {
  return "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 28 28'>" + body + '</svg>';
}

// THE HAFT IS THE SAME LINE ON ALL FOUR, and it is a diagonal. A vertical haft with a horizontal
// head was rendered at 24px three ways and read as a hammer, an arrow and a mushroom: the diagonal
// is what says "swung" rather than "struck down with"
const HAFT = "<path d='M6.4 22.2 L15.8 8.0' stroke='" + C.ink + "' stroke-width='3.6' stroke-linecap='round' fill='none'/>";

// THE HEAD IS ONE PATH, always. Cut into a blade, an eye and a blade, each piece gets an outline
// of its own and the three read as a box with wings on it rather than as a tool.
// `line` IS THE OUTLINE AND IT IS NOT ALWAYS INK (1.45.0). Two of the ten tools are dark metal,
// and ink on ink against a 1.40:1 wall is a silhouette with no edge: those two take a steel line
// instead, which is 10.06:1 against their own fill. Every light fill keeps the ink one
function head(d, fill, line) {
  return "<path d='" + d + "' fill='" + fill + "' stroke='" + (line || C.ink)
    + "' stroke-width='1.2' stroke-linejoin='round'/>";
}
// The collar: the part that was not there at tier 2, and it is on every tool from tier 3 up
function collar(fill) {
  return "<path d='M15.2 15.0 L13.6 17.5 L7.9 13.8 L9.6 11.3 Z' fill='" + fill
    + "' stroke='" + C.ink + "' stroke-width='1.1' stroke-linejoin='round'/>";
}

const D1 = 'M7.0 4.0 L16.2 8.2 L14.8 11.4 L8.4 8.4 Z';                                  // one blade
const D2 = 'M5.8 2.6 L16.8 7.5 L20.2 12.8 L17.3 14.4 L14.5 9.6 L7.4 6.2 Z';             // two
const D3 = 'M4.4 1.4 L17.0 7.3 L22.6 15.4 L19.0 14.4 L14.4 9.4 L6.4 5.4 Z';             // two, longer

// --- the parts that are only on one tool ----------------------------------------------------------
//
// WHAT SURVIVES AT 28PX IS THE SILHOUETTE, and these were drawn twice to find that out. The first
// set put every part INSIDE the head -- a stone set in the middle of it, a hairline along its top,
// shards tucked under its edge -- and rendered at 1:1 against the rock not one of them was there:
// the head is three units thick, so a part inside it is one pixel of a slightly different colour,
// and the four tools that depended on one were four copies of the tool below them. So every part
// below BREAKS THE OUTLINE: it stands above the top edge or hangs below the lower one, and what
// tells two tools apart is the shape of the hole they punch in the rock behind them.
//
// NONE OF THEM IS OUTLINED, with one exception noted at it. A 1px stroke on a part this size is a
// grey haze rather than a line (the drop's own measurement, games/mine/idle.js), and these do not
// need one: gold is 6.97:1 against this wall and cream is 11.66:1.
//
// AND THEY ARE ALL BUILT ON THE D3 HEAD, which is what makes the coordinates checkable: that path
// is a diagonal strip from (4.4,1.4) to (22.6,15.4), its top edge is the segment (4.4,1.4)-(17.0,
// 7.3) and its lower one is (6.4,5.4)-(14.4,9.4)-(19.0,14.4). The flames and the shards stand on
// those two edges at a unit normal of (0.424,-0.906) and (-0.447,0.894), and nothing crosses the
// haft, which runs from (6.4,22.2) to (15.8,8.0) at a half width of 1.8

// The glint: the lit face along the top edge. It is the one part that is older than this release
// (it was the fourth and last band's, 1.40.0) and it is unchanged. IT IS INSIDE THE HEAD and is
// the exception that proves the rule above: it is a third of the head's own area rather than a
// detail in it, so what it changes is the head's colour over half its length
function glint(fill) {
  return "<path d='M6.0 3.2 L16.2 8.0 L15.0 9.9 L5.4 5.0 Z' fill='" + fill + "'/>";
}
// A STONE SET IN THE HEAD AND STANDING OUT OF THE TOP OF IT. Centred at (10.3,2.6) with a half
// width of 2, so its lowest point is inside the strip and the other three are above the top edge.
// THE INK OUTLINE IS THE ONE EXCEPTION to "no outline on a part this size", and it is here because
// this is the only part that sits on ANOTHER PART rather than against the rock: cream on steel is
// 1.62:1, which is the contrast that made the first version invisible twice over
function stone(fill) {
  return "<path d='M10.3 0.6 L12.3 2.6 L10.3 4.6 L8.3 2.6 Z' fill='" + fill
    + "' stroke='" + C.ink + "' stroke-width='0.9' stroke-linejoin='round'/>";
}
// TWO RIVETS ON THE COLLAR, on its own long axis at a third and two thirds of it. Ink, because a
// rivet at a radius of one pixel is a hole and a hole is the only thing it can be at that size
function rivets() {
  return "<circle cx='10.6' cy='13.8' r='1' fill='" + C.ink + "'/>"
    + "<circle cx='12.5' cy='15.0' r='1' fill='" + C.ink + "'/>";
}
// THREE TONGUES STANDING OFF THE TOP EDGE, at 45%, 68% and 88% along it with lengths 4.2, 4.6 and
// 3.6. They are on the RIGHT half of the edge because that is where there is headroom: the edge
// starts at y1.4, so a four-unit tongue off the left end of it is off the top of the box. Three
// lengths rather than one, or they are a comb. Drawn BEFORE the head, so the head's own outline
// cuts their bases off and they grow out of it rather than being stuck on
const FLAMES = "<path d='M9.16 3.64 L11.85 0.25 L10.98 4.48 Z' fill='" + C.gold + "'/>"
  + "<path d='M12.06 4.99 L14.85 1.19 L13.88 5.83 Z' fill='" + C.gold + "'/>"
  + "<path d='M14.58 6.17 L17.02 3.33 L16.4 7.01 Z' fill='" + C.gold + "'/>";
// ...AND THREE SHARDS HANGING OFF THE LOWER EDGE, the same construction pointing the other way.
// THEY STOP SHORT OF THE HAFT, which is what bounds the third one: its tip is at x11.53 and the
// haft's own left edge at that height (y10.65) is x11.89, so they clear it by a third of a unit
const SHARDS = "<path d='M6.71 5.55 L6.08 9.04 L8.49 6.45 Z' fill='" + C.cream + "'/>"
  + "<path d='M9.11 6.75 L8.3 10.6 L10.89 7.65 Z' fill='" + C.cream + "'/>"
  + "<path d='M11.71 8.05 L11.53 10.65 L13.49 8.95 Z' fill='" + C.cream + "'/>";
// FOUR SPARKS, two above the top edge and two past the head's point, so none of them lands on the
// strip. A four-point star rather than a dot: a dot at this size is the grit (CHIPS, below) and a
// tool that throws grit while it is being held is the one reading this may not have
function spark(cx, cy, r) {
  // ROUNDED TO THE HUNDREDTH, AND THAT IS NOT TIDYING. 1.8 - 1.5 is 0.30000000000000004 in this
  // language, and a path built by subtraction without a round in it puts seventeen digits into a
  // stylesheet (the only place the browser can never complain about them)
  const n = (v) => Math.round(v * 100) / 100;
  const t = n(r * 0.42);
  return "<path d='M" + cx + ' ' + n(cy - r) + ' L' + n(cx + t) + ' ' + n(cy - t)
    + ' L' + n(cx + r) + ' ' + cy + ' L' + n(cx + t) + ' ' + n(cy + t)
    + ' L' + cx + ' ' + n(cy + r) + ' L' + n(cx - t) + ' ' + n(cy + t)
    + ' L' + n(cx - r) + ' ' + cy + ' L' + n(cx - t) + ' ' + n(cy - t)
    + " Z' fill='" + C.cream + "'/>";
}
const SPARKS = spark(8.6, 1.8, 1.5) + spark(14, 3.2, 1.1) + spark(21.5, 9.4, 1.3)
  + spark(18.4, 16.6, 1);

// THE TEN TOOLS. Read the table in the file header beside this: each row is the row above it plus
// one part, one swap or one length, and the names are mine.js's TIER_NAMES in the same order --
// the engine sends the ordinal (`tier`) and the panel writes it as a class, so this array's order
// IS the ladder and test/webview/games/mine.js holds the two lengths together
const PICKS = [
  // 1  Wood        the plainest tool there is: one short blade and nothing else
  pickSvg(HAFT + head(D1, C.creamLo)),
  // 2  Stone       one blade becomes two
  pickSvg(HAFT + head(D2, C.stone)),
  // 3  Copper      the collar appears. The palette's only warm dark metal is emberLo
  pickSvg(HAFT + collar(C.emberLo) + head(D2, C.emberLo)),
  // 4  Iron        the blades lengthen
  pickSvg(HAFT + collar(C.steel) + head(D3, C.steel)),
  // 5  Obsidian    the fill and the outline swap over, and the lit face is the glint: dark glass
  pickSvg(HAFT + collar(C.stone) + head(D3, C.slab, C.steel) + glint(C.cream)),
  // 6  Diamond     a stone standing out of the top of a steel head
  pickSvg(HAFT + collar(C.steel) + head(D3, C.steel) + stone(C.cream)),
  // 7  Blacksteel  dark metal again, and two rivets to count on a gold collar
  pickSvg(HAFT + collar(C.gold) + rivets() + head(D3, C.ink, C.steel)),
  // 8  Hellfire    three tongues, upward and warm
  pickSvg(HAFT + collar(C.gold) + FLAMES + head(D3, C.emberLo)),
  // 9  Glacier     three shards, downward and cold
  pickSvg(HAFT + SHARDS + collar(C.steel) + head(D3, C.steel)),
  // 10 Cosmic      the gold head the ladder used to end on, with four sparks around it
  pickSvg(HAFT + collar(C.gold) + head(D3, C.gold) + glint(C.cream) + SPARKS)
];

// --- the light on the tool, five bands ------------------------------------------------------------
//
// THE RADII, 0 FIRST. Band 0 sets no filter at all, because an unlit tool is the baseline and a
// baseline that is itself a value has nothing to be read against. The ladder is x1.6 and stops at
// 6px because 6px is the last radius at which 28px of pick is still a pick: 8px was rendered and
// the tool is inside the lump rather than holding it (spec-dig.md, 5-4).
//
// WHY A drop-shadow AND NOT A box-shadow OR A SECOND ELEMENT. It follows the ALPHA and not the
// box, so what glows is the tool and not a 28px square; two of them are one declaration; and it
// is drawn OUTSIDE the silhouette, so the blade's own fill does not change by a single pixel at
// any band. That last one is the whole answer to "does the white not eat the band's colour".
//
// WHY gold WITH A cream KEYLINE AND NOT ember OR WHITE. ember was used exactly once in this band
// and it was the reach line (gone with the durability in 1.41.0, so the colour is now unused in
// the drift and stays that way); cream alone would outshine the relic it is lighting the way to;
// the band colours themselves do not work because band 2's grey glow is a smudge rather than a
// light.
// gold is already what value means in this panel (the header coin, .bj-chip.bj, the relic). The
// 1px cream keyline is what makes the gold stand on the brightest rock there is: gold bloom alone
// is 1.60:1 on #7f7c86 and the keyline holds the blade's outline over any floor (spec-dig.md, 5-2).
//
// IT NEVER BLINKS. This is a filter and not an animation, so it is the same at every frame and
// under prefers-reduced-motion: the light moving is the tool moving (spec-dig.md, 5-6).
const GLOW = [0, 1.5, 2.5, 4, 6];

// --- what the blow knocks loose -------------------------------------------------------------------
//
// FIVE PIECES AND ONE OF THEM IS THE STONE. Until 1.41.0 the only thing this screen drew at the
// moment of a blow was a star that stood 15px diagonally away from where the pick actually lands,
// and nothing on the whole screen ever CHANGED PLACE: the crab, the arc and the sparks all appear
// and vanish where they are. "I cannot tell it is digging" was a true reading of that. So the
// star is gone (meta.js) and these take its job, which is to be the one thing here that moves.
//
//   lump   5x5    the stone that just broke. There has to be a subject, or "a stone broke" has
//                 nothing in the picture that is the stone
//   chip   3x3    its grit, four of them
//
// steel CORE WITH A 1px ink RING, measured against the rock rather than chosen: the palette's own
// `stone` colour is 1.06:1 on the brightest boulder (invisible), and cream would outshine the
// relic. steel on ink is 10.06:1 and ink on the brightest rock is 4.60:1, so the RING is
// what holds the piece together over any floor. .mn-hit's halo and ore.js's socket are the same
// prescription twice already (spec-dig.md, 2-1).
//
// NO GRADE IS CARRIED HERE. Size, colour and count are fixed at every step, for tools.js's own
// reason: a reader sees one pick at a time and cannot count three pieces against four. The ladder
// is carried by GLOW above and by nothing else.
//
// THE DIRECTION IS OUT OF THE WALL AND TOWARDS THE CRAB -- up, left and down. Thrown right they
// would fly INTO the rock, which is where the information is. One piece goes right and low so the
// burst is not a fan.
//
// THE FRAMES ARE THE SWING'S OWN, 7 to 10 of the sixteen, and 11 is where they are gone. This is
// why there is no millisecond in this file: the burst is part of one swing, and one swing is
// MN_DIG[rung] (games/mine/panel.js), which is the same number the crab, the pick and the step all
// ride. step-end and not an ease, because the strip is steps(16) and smooth grit beside a stepped
// crab is grit from another screen.
const CHIP_F = [43.75, 50, 56.25, 62.5];     // frames 7, 8, 9, 10 of 16, in per cent
const CHIP_END = 68.75;                      // frame 11: gone
// Offsets from the strike point, in pixels, one row per piece and one pair per frame above
const CHIPS = [
  { px: 5, at: [[-1, 0], [-5, -1], [-10, 2], [-15, 9]] },
  { px: 3, at: [[-2, -2], [-7, -3], [-13, -2], [-19, 3]] },
  { px: 3, at: [[0, -3], [-3, -6], [-6, -6], [-9, -2]] },
  { px: 3, at: [[2, -1], [5, -2], [9, 1], [12, 7]] },
  // ...and this one is off the bottom of the band by frame 10 (band y61, 17px behind the face),
  // where it is CLIPPED. That is the piece that fell on the floor
  { px: 3, at: [[-3, 1], [-9, 4], [-16, 9], [-23, 17]] }
];

// --- what the blow leaves in the wall -------------------------------------------------------------
//
// THE BITE, AND IT IS THE ONLY THING ON THIS BAND THAT CHANGES THE WALL (docs/mine-mockup/
// spec-ore.md, section 7). The reader's second line was "it does not feel like the stone is being
// cut at all", and the measurement behind it is blunt: when a stone broke, FOUR things moved and
// not one of them was rock. The crab took a step, the grit flew, the strip's own arc and sparks
// fired, and the face advanced by between 0.95px and 1.56px. Three of those happen in the air and
// the fourth is a pixel. The wall itself was untouched.
//
// SO A PIECE OF THE FACE IS KNOCKED OUT AT THE STRIKE POINT. 12x10 units at 12x10 px, ink at .92
// with a `steel` top edge, and it is NOT a bright mark: a hole is darker than what is around it,
// which is the whole difference between this and the strike star 1.41.0 deleted (that one was the
// grade's colour with a cream heart, 15px diagonally away from where the pick actually lands).
//
// WHY IT IS ON .mn-rock::after AND NOT IN .mn-chips. The grit is z-index 4, which is above the crab
// AND the tool: a bite drawn there covers the pick's head on frame 7 (the head tip is face + 5.7px
// at y44.5 and the bite spans face -3 to +9 at y39..49). Drawn on the rock it is UNDER the crab, so
// frames 7 and 8 have the tool over it and frame 9 is where the tool lifts away and the hole comes
// out from behind it. "Strike, withdraw, and there is the dent" is that order, and it is free.
// The rock's own clip-path then cuts the bite's left 3px off at the face, so the mark is bitten
// into the edge of the wall rather than floating on it.
//
// AND THE TWO CONTRASTS ARE THE GRIT'S, INVERTED. A chip is a steel core in an ink ring because it
// is a piece of stone in the air; this is an ink body with a steel top edge because it is a hole.
// Whichever wall it lands on, one of the two clears 4.5:1 (ink is 4.58 on the brightest boulder and
// steel is 8.67 on the darkest), so neither face of the pair can be lost at once.
//
// NO NEW MILLISECOND. It rides --mn-digms, which is MN_DIG[rung] handed down by the panel -- the
// same number the crab, the pick, the step and the grit ride -- and its stops are frames of the
// same sixteen: 7 is contact, 12 it is half gone, 15 it is gone. It outlives the grit by four
// frames on purpose, because that is the part that says the wall KEEPS the mark for a moment
const BITE = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 10'>"
  + "<path d='M0.4 2.2 3.6 0.8 7.0 2.1 10.0 1.1 11.6 3.1 8.8 4.7 10.2 7.4 6.4 9.0 2.4 7.2 0.6 4.7Z' fill='"
  + C.ink + "' opacity='.92'/>"
  + "<path d='M0.4 2.2 3.6 0.8 7.0 2.1 10.0 1.1 11.6 3.1' fill='none' stroke='" + C.steel
  + "' stroke-width='.9' stroke-opacity='.8' stroke-linejoin='round'/>"
  + '</svg>';

// Frames 7 / 12 / 15 of the sixteen, as per cents, the way CHIP_F is written. The step-end curve is
// the strip's, so the mark does not dissolve smoothly beside a crab drawn in whole frames
const BITE_F = { hit: 43.75, half: 75, gone: 93.75 };
const BITE_CSS = `  .mn-rock::after{content:'';position:absolute;left:calc(40% + var(--mn-adv,0%) - 3px);
    top:39px;width:12px;height:10px;background-image:url("${uri(BITE)}");background-size:contain;
    background-repeat:no-repeat;background-position:50% 50%;opacity:0;pointer-events:none;}
  .mn-rock.burst::after{animation:mnBite var(--mn-digms,1760ms) step-end 1 both;}
  @keyframes mnBite{
    0%{opacity:0;}
    ${BITE_F.hit}%{opacity:1;}
    ${BITE_F.half}%{opacity:.55;}
    ${BITE_F.gone}%{opacity:0;}
  }`;

// A piece's own offset, as a transform. The element is centred on the strike point by a -50%
// translate, so each frame is that translate with the offset folded in: `calc(-50% - 5px)`, never
// a second transform function, because two translates on one property is the kind of thing that
// works until somebody reorders them
function nudge(dx, dy) {
  const ax = dx < 0 ? '- ' + -dx : '+ ' + dx;
  const ay = dy < 0 ? '- ' + -dy : '+ ' + dy;
  return 'translate(calc(-50% ' + ax + 'px),calc(-50% ' + ay + 'px))';
}

// One piece's keyframes. Both properties are written at every stop: a transform left out of the
// last one interpolates against the element's own, which is a piece that slides back to the face
function chipKf(i, c) {
  const last = nudge(c.at[3][0], c.at[3][1]);
  let out = '  @keyframes mnChip' + i + '{\n    0%{opacity:0;transform:translate(-50%,-50%);}\n';
  for (let f = 0; f < CHIP_F.length; f++) {
    out += '    ' + CHIP_F[f] + '%{opacity:1;transform:' + nudge(c.at[f][0], c.at[f][1]) + ';}\n';
  }
  return out + '    ' + CHIP_END + '%{opacity:0;transform:' + last + ';}\n'
    + '    100%{opacity:0;transform:' + last + ';}\n  }';
}

// The rules, in three groups. `t0` and `g0` are not here and are not drawings: bare hands hide the
// pick (games/mine/panel.js) and the bottom of the ladder sets no filter
const CSS = PICKS.map((s, i) => `  .mn-pick.t${i + 1}{background-image:url("${uri(s)}");}`)
  .concat(GLOW.slice(1).map((r, i) =>
    `  .mn-pick.g${i + 1}{filter:drop-shadow(0 0 1px ${C.cream}) drop-shadow(0 0 ${r}px ${C.gold});}`))
  .concat(CHIPS.map((c, i) => `  .mn-chip.c${i}{width:${c.px}px;height:${c.px}px;}`))
  .concat(CHIPS.map((c, i) => `  .mn-chip.c${i}.burst{animation-name:mnChip${i};}`))
  .concat(CHIPS.map((c, i) => chipKf(i, c)))
  .concat([BITE_CSS])
  .join('\n') + '\n';

module.exports = { CSS, PICKS, GLOW, CHIPS, CHIP_F, CHIP_END, BITE, BITE_F };
