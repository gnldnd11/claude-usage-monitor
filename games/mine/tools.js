// WHAT THE BLOW KNOCKS LOOSE, AND WHAT IT LEAVES IN THE WALL.
//
// WHY THIS IS NOT games/mine/ore.js. That file is what stands IN the rock and this is what the
// blow does to it, which is a different question with a different answer: a seam is placed by
// the host and never moves, and everything here is pinned to the strike point and fires with the
// swing. They travel the same road (an SVG data URI in the mine's own stylesheet, because
// games/registry.js already concatenates every game's `css` into the page and a panel cannot ask
// the host for a URI), and the palette and the `uri()` escape are ore.js's so there is one copy
// of each.
//
// THE TEN PICK DRAWINGS ARE GONE (1.60.0), and this file used to be mostly them. The strip the
// crab is drawn from had no pick in it, so the tool was a second element laid over it and turned
// about the claw, and the ten tiers were ten drawings of that element plus five bands of light.
// The miner is now the user's own drawing (mine-swing.png, from docs/sprite-sources/
// mine-pick.gif), and that drawing holds its own pick: laying a second one over it would be two
// picks in one pair of hands. The user's decision (2026-12-24) was to keep their pick as drawn
// and to say what an upgrade bought with SPEED rather than with a new shape: the higher the tier,
// the faster the swing (games/mine/panel.js, MN_SWING). The tier's NAME is still printed when it
// changes (mine.js's TIER_NAMES, panel.js's mnRank: `Iron pick 4/10`), so nothing that ranked
// the tools is lost.
//
// NO SEMICOLON AND NO BRACE may appear in the SVG strings, for ore.js's reason: they are spliced
// into a stylesheet, and test/panel-css.test.js parses the root one by splitting on exactly those
// two characters. Everything inside an svg string below is presentation attributes for that reason.
'use strict';
const { C, uri } = require('./ore');

// --- where the blow lands ------------------------------------------------------------------------
//
// THE STRIKE POINT, in pixels from the face (x) and from the top of the band (y). Measured off
// the drawing and not chosen: frame 4 of the user's GIF is the head striking, and its right face
// (the edge that meets the rock) is at source x 585 at the height the drawn debris flies off
// (y 286, the debris' centre of mass). Through the crop and the scale games/mine/meta.js gives
// .mn-crab (left face - 50.4px, top 3.6px, 410 source px into 63 CSS px) that is face + 0.92px,
// y 39.56, written to a tenth. The grit flies from here and the bite is centred on it, so the two
// are always where the head actually hits, at every tier
const STRIKE = { x: 0.9, y: 39.6 };

// --- what the blow knocks loose -------------------------------------------------------------------
//
// FIVE PIECES AND ONE OF THEM IS THE STONE. Until 1.41.0 the only thing this screen drew at the
// moment of a blow was a star that stood 15px away from where the pick actually landed, and
// nothing on the whole screen ever CHANGED PLACE. "I cannot tell it is digging" was a true reading
// of that. These are the one thing here that moves away from the wall.
//
//   lump   5x5    the stone that just broke. There has to be a subject, or "a stone broke" has
//                 nothing in the picture that is the stone
//   chip   3x3    its grit, four of them
//
// THE DRAWING ALREADY THROWS DEBRIS AND THESE ARE STILL HERE. Frame 4 of the strip has four
// specks flying off the head, and it has them on EVERY swing, the way the old strip's sparks fired
// on every swing. So they cannot say "this blow broke a stone" -- a quiet swing that cut nothing
// and the blow that finished a stone would be the same picture. These fly only when the host says
// a stone broke (games/mine/panel.js, mnBreak), which is the one fact on this band worth a moving
// part of its own.
//
// steel CORE WITH A 1px ink RING, measured against the rock rather than chosen: the palette's own
// `stone` colour is 1.06:1 on the brightest boulder (invisible), and cream would outshine the
// relic. steel on ink is 10.06:1 and ink on the brightest rock is 4.60:1, so the RING is what
// holds the piece together over any floor (spec-dig.md, 2-1).
//
// NO TIER IS CARRIED HERE. Size, colour and count are the same at every tier; what the tier
// changes is how often the blow lands (the swing's duration), and that is the whole of it.
//
// THE DIRECTION IS OUT OF THE WALL AND TOWARDS THE CRAB -- up, left and down. Thrown right they
// would fly INTO the rock, which is where the information is (and where the drawing's own debris
// already goes). One piece goes right and low so the burst is not a fan.
//
// THE TIMES ARE THE STRIKE FRAME'S, cut in four. A burst starts the moment frame 4 of the strip
// comes up (the head on the rock) and runs for one swing, so the per cents below are of one swing
// and the strike frame is the first quarter of it: the pieces are at their four places at 0,
// 6.25, 12.5 and 18.75 per cent and gone at 25, which is the moment the strip turns to frame 1.
// That is the same share of the swing the grit flew for when the strip was sixteen frames (four
// sixteenths), so a piece crosses the same distance in the same fraction of a blow. There is no
// millisecond in this file: one swing is MN_SWING[tier] (games/mine/panel.js), which is the same
// number the crab, the step and the bite all ride. step-end and not an ease, because the strip is
// drawn in whole frames and smooth grit beside a stepped crab is grit from another screen.
const CHIP_F = [0, 6.25, 12.5, 18.75];       // the strike frame in four, in per cent of a swing
const CHIP_END = 25;                         // frame 1 comes up: gone
// Offsets from the strike point, in pixels, one row per piece and one pair per time above
const CHIPS = [
  { px: 5, at: [[-1, 0], [-5, -1], [-10, 2], [-15, 9]] },
  { px: 3, at: [[-2, -2], [-7, -3], [-13, -2], [-19, 3]] },
  { px: 3, at: [[0, -3], [-3, -6], [-6, -6], [-9, -2]] },
  { px: 3, at: [[2, -1], [5, -2], [9, 1], [12, 7]] },
  // ...and this one comes down on the floor: 17px under the strike point is band y56.6, which is
  // on the earth (its top is y54). That is the piece that fell
  { px: 3, at: [[-3, 1], [-9, 4], [-16, 9], [-23, 17]] }
];

// --- what the blow leaves in the wall -------------------------------------------------------------
//
// THE BITE, AND IT IS THE ONLY THING ON THIS BAND THAT CHANGES THE WALL (docs/mine-mockup/
// spec-ore.md, section 7). The reader's second line was "it does not feel like the stone is being
// cut at all", and the measurement behind it was blunt: when a stone broke, everything that moved
// moved in the air in front of the rock, and the face itself advanced by about a pixel.
//
// SO A PIECE OF THE FACE IS KNOCKED OUT AT THE STRIKE POINT. 12x10 units at 12x10 px, ink at .92
// with a `steel` top edge, and it is NOT a bright mark: a hole is darker than what is around it.
//
// CENTRED ON THE STRIKE POINT, which puts it at face - 5.1px to face + 6.9px and band y34.6 to
// y44.6. Between y35 and y43 the rock stands 5px proud of the face (the bitten edge, games/mine/
// meta.js's .mn-rock), so the whole width of the mark is on rock there, and above and below that
// course the rock's own clip-path cuts its left edge off at the face: the mark is bitten into the
// edge of the wall rather than floating on it.
//
// WHY IT IS ON .mn-rock::after AND NOT IN .mn-chips. The grit is z-index 4, which is above the
// crab: a bite drawn there would cover the head on the strike frame. Drawn on the rock it is UNDER
// the crab, so the strike frame has the head over it and the next frames, where the head comes
// off the wall, are where the hole comes out from behind it. "Strike, withdraw, and there is the
// dent" is that order, and it is free.
//
// AND THE TWO CONTRASTS ARE THE GRIT'S, INVERTED. A chip is a steel core in an ink ring because it
// is a piece of stone in the air; this is an ink body with a steel top edge because it is a hole.
// Whichever wall it lands on, one of the two clears 4.5:1 (ink is 4.58 on the brightest boulder and
// steel is 8.67 on the darkest), so neither face of the pair can be lost at once.
//
// NO NEW MILLISECOND. It rides --mn-digms, which is MN_SWING[tier] handed down by the panel -- the
// same number the crab, the step and the grit ride -- and the burst it belongs to starts at the
// strike, so its stops are: full at contact (0), half gone three frames later (75, the overhead
// frame of the next swing) and gone at 100, which is the next strike. It outlives the grit by
// three frames on purpose, because that is the part that says the wall KEEPS the mark for a moment
const BITE = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 10'>"
  + "<path d='M0.4 2.2 3.6 0.8 7.0 2.1 10.0 1.1 11.6 3.1 8.8 4.7 10.2 7.4 6.4 9.0 2.4 7.2 0.6 4.7Z' fill='"
  + C.ink + "' opacity='.92'/>"
  + "<path d='M0.4 2.2 3.6 0.8 7.0 2.1 10.0 1.1 11.6 3.1' fill='none' stroke='" + C.steel
  + "' stroke-width='.9' stroke-opacity='.8' stroke-linejoin='round'/>"
  + '</svg>';
const BITE_W = 12;
const BITE_H = 10;

// Contact, half gone, gone, as per cents of the one swing a burst lasts. The step-end curve is the
// strip's, so the mark does not dissolve smoothly beside a crab drawn in whole frames
const BITE_F = { hit: 0, half: 75, gone: 100 };

// A tenth of a pixel is what STRIKE is written to, and a difference of two tenths is not always a
// tenth in this language, so every figure worked out from it is rounded back before it is spliced
// into a stylesheet: a path built by subtraction without a round in it can put seventeen digits
// into a stylesheet, the one place the browser never complains about them
function tenth(v) { return Math.round(v * 10) / 10; }

const BITE_X = tenth(STRIKE.x - BITE_W / 2);
const BITE_Y = tenth(STRIKE.y - BITE_H / 2);
const BITE_CSS = `  .mn-rock::after{content:'';position:absolute;
    left:calc(40% + var(--mn-adv,0%) ${BITE_X < 0 ? '- ' + -BITE_X : '+ ' + BITE_X}px);
    top:${BITE_Y}px;width:${BITE_W}px;height:${BITE_H}px;background-image:url("${uri(BITE)}");
    background-size:contain;background-repeat:no-repeat;background-position:50% 50%;opacity:0;
    pointer-events:none;}
  .mn-rock.burst::after{animation:mnBite var(--mn-digms,1400ms) step-end 1 both;}
  @keyframes mnBite{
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
// last one interpolates against the element's own, which is a piece that slides back to the face.
// THE FIRST STOP IS 0% ITSELF, because the burst starts at contact: the lump is out of the wall
// the instant the head lands, and a separate "not yet" stop would be a second 0% keyframe
function chipKf(i, c) {
  const last = nudge(c.at[3][0], c.at[3][1]);
  let out = '  @keyframes mnChip' + i + '{\n';
  for (let f = 0; f < CHIP_F.length; f++) {
    out += '    ' + CHIP_F[f] + '%{opacity:1;transform:' + nudge(c.at[f][0], c.at[f][1]) + ';}\n';
  }
  return out + '    ' + CHIP_END + '%{opacity:0;transform:' + last + ';}\n'
    + '    100%{opacity:0;transform:' + last + ';}\n  }';
}

// The rules: each piece's size, its flight and the mark in the wall
const CSS = CHIPS.map((c, i) => `  .mn-chip.c${i}{width:${c.px}px;height:${c.px}px;}`)
  .concat(CHIPS.map((c, i) => `  .mn-chip.c${i}.burst{animation-name:mnChip${i};}`))
  .concat(CHIPS.map((c, i) => chipKf(i, c)))
  .concat([BITE_CSS])
  .join('\n') + '\n';

module.exports = { CSS, STRIKE, CHIPS, CHIP_F, CHIP_END, BITE, BITE_F, BITE_X, BITE_Y };
