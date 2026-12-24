// Inline SVG icon set injected into the webview HTML. Extracted from extension.js unchanged.
module.exports = {
  bars: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="3" y="12" width="4" height="8" rx="1.2"/><rect x="10" y="6" width="4" height="14" rx="1.2"/><rect x="17" y="3" width="4" height="17" rx="1.2"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5l3 1.8"/></svg>',
  bolt: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L4 14h6l-1 8 9-12h-6z"/></svg>',
  doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 2h8l4 4v16H6z"/><path d="M14 2v4h4"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="#e8895a"><path d="M12 21s-8-5-8-11a4 4 0 018-1 4 4 0 018 1c0 6-8 11-8 11z"/></svg>',

  // WHAT THE HEART BECOMES THE WEEK A LETTER ARRIVES (recap.js). The header's bubble is the one
  // surface in this product that does not follow the theme: --bubble is #ffffff in light and #fff
  // in dark alike (styles.js), which is why heart, warn and coin all bake a fill in, and this does
  // the same for one more reason on top of theirs. The bubble becomes a BUTTON while a letter is
  // waiting, so the glyph is an interactive element's only content and has to clear 3:1 rather than
  // a decoration's nothing. Measured on white: the panel's ember (#e8895a) is 2.57:1 and misses it;
  // #c25a34 is 4.37:1. That is not a new colour -- it is the light theme's own --focus (styles.js),
  // lowered for this exact problem, and the pixel coin's rim above. A var() cannot be used because
  // --focus flips BACK to ember on the dark theme while the bubble stays white, which would put
  // 2.57:1 on the one glyph that may not have it.
  //
  // READ AT 14 PIXELS, which is 0.583px per unit, so the fold is a HOLE in one evenodd path rather
  // than a stroke: a 1px line in a baked colour would be the first thing to disappear, and a hole
  // costs the theme nothing (the coin's rim is drawn the same way).
  //
  // AND 3.8 UNITS IS THE VERTICAL GAP, NOT THE THICKNESS, which is the number that matters here
  // because the fold is a chevron and not a bar. Each arm runs 9.4 across and 6.2 down, so it is
  // inclined atan(6.2/9.4) = 33.4 degrees, and the band's own width is the vertical gap times the
  // cosine of that: 3.8 x 0.835 = 3.17 units, which at 14px is 1.85px rather than the 2.22px the
  // vertical reading gives. That still clears this file's floor -- the block below puts it at about
  // 2.5 units at 15px, which is 1.56px rendered -- but by 0.29px and not by the 0.66 the wrong
  // number claims. The hole also stays strictly inside the body on every side (3 units of envelope
  // below its lowest point), because an evenodd subpath that crossed the outline would paint the
  // part of it that hangs out.
  letter: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#c25a34" fill-rule="evenodd" d="M3.2 5h17.6a2.2 2.2 0 0 1 2.2 2.2v9.6a2.2 2.2 0 0 1-2.2 2.2H3.2A2.2 2.2 0 0 1 1 16.8V7.2A2.2 2.2 0 0 1 3.2 5ZM2.6 6 12 12.2 21.4 6v3.8L12 16 2.6 9.8Z"/></svg>',
  // THE CHRISTMAS GIFT OF 2026 (gift.js): what the heart becomes from Christmas Eve to New Year's Day
  // on a PC that has not opened it. Seven by seven units at 2px, which is the header coin's own
  // pixel, so the two read as one set. Red #d4453a and gold #e8b23a are games/tiles.js's own red and
  // gold; the red is 4.46:1 on the bubble's white, which clears the 3:1 an interactive glyph needs,
  // for the same reason the envelope above bakes its colour in. `gg` is the hook the one-off wiggle
  // turns on (styles.js, .bubble .gg). Goes with the event: delete it with gift.js
  gift: '<svg class="gg" viewBox="0 0 7 7" width="14" height="14" shape-rendering="crispEdges" aria-hidden="true"><path fill="#d4453a" d="M0 2h3v2h-3zM4 2h3v2h-3zM1 4h2v3h-2zM4 4h2v3h-2z"/><path fill="#e8b23a" d="M0 0h2v1h-2zM5 0h2v1h-2zM1 1h2v1h-2zM4 1h2v1h-2zM3 2h1v5h-1z"/></svg>',
  warn: '<svg viewBox="0 0 24 24" fill="none"><path d="M12 3.2 22 20H2z" fill="#e5484d" stroke="#e5484d" stroke-width="1.5" stroke-linejoin="round"/><path d="M12 9.5v4.2" stroke="#fff" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="16.6" r="1.1" fill="#fff"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/></svg>',
  chevron: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>',
  room: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>',
  users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 20a5.5 5.5 0 0 1 11 0"/><path d="M16 5.2a3.2 3.2 0 0 1 0 5.6M18.5 20a5.5 5.5 0 0 0-3-4.9"/></svg>',
  coin: '<svg class="cc-coin" viewBox="0 0 8 8" width="16" height="16" shape-rendering="crispEdges" aria-hidden="true"><path fill="#c25a34" fill-rule="evenodd" d="M2 0h4v1h1v1h1v4h-1v1h-1v1h-4v-1h-1v-1h-1v-4h1v-1h1zM2 1v1h-1v4h1v1h4v-1h1v-4h-1v-1z"/><g class="cc-r" data-r="6"><rect x="2" y="1" width="4" height="1" fill="#e8b23a"/></g><g class="cc-r" data-r="5"><rect x="1" y="2" width="6" height="1" fill="#e8b23a"/><rect x="2" y="2" width="1" height="1" fill="#ffd166"/></g><g class="cc-r" data-r="4"><rect x="1" y="3" width="6" height="1" fill="#e8b23a"/><rect x="2" y="3" width="1" height="1" fill="#ffd166"/><rect x="4" y="3" width="1" height="1" fill="#c25a34"/></g><g class="cc-r" data-r="3"><rect x="1" y="4" width="6" height="1" fill="#e8b23a"/><rect x="2" y="4" width="1" height="1" fill="#ffd166"/><rect x="4" y="4" width="1" height="1" fill="#c25a34"/></g><g class="cc-r" data-r="2"><rect x="1" y="5" width="6" height="1" fill="#e8b23a"/></g><g class="cc-r" data-r="1"><rect x="2" y="6" width="4" height="1" fill="#e8b23a"/></g></svg>',
  cards: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="7" width="11" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h8.5a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-4"/></svg>',
  updown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 9l4-4 4 4"/><path d="M8 15l4 4 4-4"/></svg>',
  // The favourite toggle on a list row. ONE path, and the outline and the filled star are the same
  // path: two glyphs would have slightly different outer edges and starring a game would look like
  // a flicker rather than a fill. Neither fill nor stroke is set here on purpose — games/casino.js
  // paints it, because which of the two is drawn IS the state (.gm-row.fav fills it).
  // aria-hidden like `coin`: the button beside it carries the name
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.1l2.75 5.57 6.15.9-4.45 4.34 1.05 6.12L12 17.14l-5.5 2.89 1.05-6.12L3.1 9.57l6.15-.9z"/></svg>',

  // The shop's heading. A PRICE TAG, because that is the one thing on that screen that the five
  // game glyphs cannot be confused with, and NOT the coin: the header's credits button is already
  // that drawing, and the same picture in two places is two places a reader has to tell apart.
  // Read at 15px like the rest of this block, so the outline is 2 units and the hole is a FILLED
  // circle at r 1.9: a ring of 1 unit there is the first thing to disappear at that size.
  tag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M13.7 3.3h5.4a1.6 1.6 0 0 1 1.6 1.6v5.4a2 2 0 0 1-.6 1.4l-8 8a2 2 0 0 1-2.8 0l-6-6a2 2 0 0 1 0-2.8l8-8a2 2 0 0 1 1.4-.6z"/><circle cx="16.4" cy="7.6" r="1.9" fill="currentColor" stroke="none"/></svg>',

  // The credit mine's heading. A PICKAXE, because the one thing the reader presses on that screen
  // is a pick and the screen itself is a place rather than a table (docs/game-panels.md, 5-15).
  // Read at 15px like the rest of this block: the handle and the head are both 2.5 units, which is
  // the floor section 2 measured, and the head is one arc rather than a double-ended bar because at
  // 15px two 1.5-unit prongs merge into a blob. The handle stops 2 units short of the arc's apex;
  // at this size that gap is 0.7px and the two read as joined.
  pick: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M5.5 19L16.2 8"/><path d="M9.5 5.2a9 9 0 0 1 9.3 9.3"/></svg>',

  // --- the glyphs that only a game panel head uses ---
  //
  // `bomb`, `tower`, `grid` and `rocket` are not claimed by any game right now (the minefield, the
  // tower, keno and the crash left the floor on 2026-11-06). They stay: an unclaimed key costs the
  // webview nothing, and a glyph that has already passed the 15px squint is worth more than a redraw.
  // The glyphs of the nine games abolished on 2026-11-13 are gone instead (`spade`, `sword`, `pins`,
  // `lane`, `dice3`, `die1`, `slats`, `spread`), and the difference is deliberate: those four were
  // parked mid-redesign and could come back, while nine games removed on purpose will not. Git has
  // the paths. `doc` survives them because html.js uses it outside the casino.
  //
  // THEY HAVE TO RIDE currentColor. `.ihead .it svg` in styles.js paints the head glyph ember
  // (#e8895a) through `color`, so a baked fill arrives in its own colour instead and the panel ends
  // up with a second accent. That is why heart, warn and coin above cannot sit in a head.
  //
  // THEY ARE READ AT 15 PIXELS, not at the 48 the list tiles get: `.ihead .it svg` is 15x15. The
  // 24-unit box therefore renders at 0.625 px per unit, so a 2-unit stroke is 1.25px and anything
  // under about 2.5 units across disappears. Nothing in here is finer than that, and the detail a
  // tile can afford (the bomb's casing highlight, the wheel's 28 wedges) is simply not drawn.
  //
  // EACH ONE NAMES THE SAME OBJECT AS THAT GAME'S TILE in games/tiles.js, because the player sees
  // the tile in the list and the glyph one click later. The tile's own header records which objects
  // already failed a squint: rising steps read as a bar chart (so the tower is a tower, not a
  // ladder), and anything at twelve o'clock merges with the pointer into one arrow (so the wheel's
  // divisions stop at the rim and leave the top clear).
  //
  // ONE MORE READ WAS CAUGHT HERE, at 15px, and is the reason the wheel is not the obvious shape:
  // full-diameter spokes made it an encircled X, which is the cancel mark, so the divisions are six
  // rim ticks instead.
  reel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M9 5v14M15 5v14"/><circle cx="12" cy="12" r="2" fill="currentColor" stroke="none"/></svg>',
  tower: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.2v5.4"/><path fill="currentColor" stroke="none" d="M12.9 3.4l4.8 1.7-4.8 1.7z"/><path d="M8.6 20V8.6h6.8V20"/><path d="M6 20h12"/></svg>',
  bomb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="10.6" cy="14.6" r="6" fill="currentColor"/><path d="M14.8 9.2l1.7-1.9"/><path d="M16.5 7.3c2.1-.3 3.2-1.6 3.2-3.4"/><circle cx="20.2" cy="2.6" r="1.5" fill="currentColor" stroke="none"/></svg>',
  grid: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="2.6" y="2.6" width="5.6" height="5.6" rx="1.1"/><rect x="15.8" y="9.2" width="5.6" height="5.6" rx="1.1"/><rect x="9.2" y="15.8" width="5.6" height="5.6" rx="1.1"/><circle cx="12" cy="5.4" r="1.4"/><circle cx="18.6" cy="5.4" r="1.4"/><circle cx="5.4" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="5.4" cy="18.6" r="1.4"/><circle cx="18.6" cy="18.6" r="1.4"/></svg>',
  // tilted, as the tile's rocket is: stood upright it is a narrow pointed vertical with bars across
  // the bottom, which at 15px is a blade and not a rocket
  rocket: '<svg viewBox="0 0 24 24" fill="currentColor"><g transform="rotate(40 12 11.7)"><path d="M12 3.4c2.2 2.4 3.3 5.1 3.3 8.2v3.8H8.7v-3.8c0-3.1 1.1-5.8 3.3-8.2z"/><path d="M8.7 11.8L5.6 16.2h3.1zM15.3 11.8l3.1 4.4h-3.1z"/><path d="M12 20.6l-2.1-4.6h4.2z"/></g></svg>',
  wheel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="14" r="7.4"/><path d="M15.8 14h3.6M13.9 17.3l1.8 3.1M10.1 17.3l-1.8 3.1M8.2 14H4.6M10.1 10.7L8.3 7.6M13.9 10.7l1.8-3.1"/><circle cx="12" cy="14" r="1.8" fill="currentColor" stroke="none"/><path fill="currentColor" stroke="none" d="M12 7.4L8.6 1.6h6.8z"/></svg>',
  // The claw machine's heading: the CLAW, hanging. One line down from the top edge, the bar it hangs
  // from and two arms that bow out and turn back in, which is the one silhouette in this block with
  // an open mouth at the bottom. Every stroke is 2.5 units, the floor above, and the two tips stop 6
  // units apart (3.75px at 15) so the mouth stays open rather than closing into a loop. Nothing in it
  // is the pick's diagonal or the tag's outline
  claw: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v5.6"/><path d="M6.8 8.6h10.4"/><path d="M8 8.6l-2.6 5.6L9 20"/><path d="M16 8.6l2.6 5.6L15 20"/></svg>'
};
