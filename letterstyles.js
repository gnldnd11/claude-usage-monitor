// The weekly letter's own stylesheet (recap.js writes the letter, letter.js serves the page).
//
// *** THIS MODULE IS ONE TEMPLATE LITERAL, exactly as styles.js is, and a backtick anywhere in it,
// including in a comment, ends the string. *** Name a selector in plain words, never in backticks.
//
// WHY IT IS NOT IN styles.js, which is where every other rule in this product lives. Three reasons,
// and the first is the one that decided it:
//
//   1. THE TWO PAGES ARE NOT THE SAME PAGE. styles.js is served into the sidebar, whose <style>
//      was 296KB until the themes were trimmed out of it on purpose (themes/registry.js and its
//      wanted helper, which ships a theme's CSS only to a reader who can wear it). Forty selectors
//      for a screen the sidebar has no element of would be that trim run backwards.
//   2. test/panel-css.test.js READS styles.js AS DATA and derives properties of the rendered
//      SIDEBAR from it: how many type sizes the Usage tab renders, which drawings carry the ink
//      lift, what a narrow sidebar drops. Those counts are the gate, and a second screen's rules
//      sitting in the same string are rules it would have to learn to ignore.
//   3. ONE ESCAPED BACKTICK IN styles.js TAKES EVERY WEBVIEW MODE DOWN AT ONCE. It has happened
//      twice (that file's own header says so). A second literal does not make the hazard smaller,
//      but it does stop this screen's prose from being able to cause it.
//
// WHAT IT DOES NOT CARRY IS THE COLOURS. The letter page serves styles.js as well, ahead of this
// file, for the surface tokens and nothing else: --card, --inner, --text, --muted, --track,
// --border, --iborder, --shell, --focus and --accent are declared there once, per editor theme, and
// a PANEL THEME overrides them under its own shell scope (themes/registry.js: body[data-theme=...]
// is in force on every screen). So a theme reaches this page without one line being written for it,
// which is the whole of the design's "no theme file changes": the letter is built out of tokens
// somebody has already painted. Declaring the nine values here instead would be a second copy of
// the palette, and a second copy is the drift the one copy exists to prevent.
//
// WHAT DOES NOT COME WITH IT, and this is correct rather than missing: a theme's FRAME and FLOOR
// are drawings scoped to body.tab-usage and composed against a 331px card's corners
// (themes/README.md). Stretched across 720px their corner ratios break. The colour and the
// material follow; the picture frame does not.
//
// --- the type, which is four sizes and is now all four of them ----------------------------------
// 44 / 20 / 13 / 10, steps of 2.20, 1.54 and 1.30, with weights 800 / 400 / 400 / 600. The 44 is
// the hero curve's end value and it arrived with the curve; every step is above 1.3, which is the
// whole of the point. test/letter.test.js holds the list and the steps.
//
// THE WEEKLY SHEET THIS SCREEN EXISTS TO RELIEVE RENDERED NINE SIZES when this page was written:
// 28 / 16 / 14 / 13 / 12 / 11 / 10.5 / 10 / 9.5, of which SIX sat inside one 1.368x band (13 over
// 9.5). That is why it read as one undifferentiated size and why this page is allowed only four.
// On 2026-12-07 that sheet was pulled back to the panel's own agreed six, 22 / 16 / 12.5 / 12 / 11
// / 10.5, and four of the six still sit inside one 1.19x band (12.5 over 10.5), so the comparison
// holds at a smaller number rather than going away.
//
// HOW BOTH SETS WERE MEASURED, because an earlier version of this line said TEN and seven and was
// one out on each: in Chrome, on the real page, with
//     node tools/shoot-panels.mjs --only weekly --theme light --probe fonts:.wk-card
// The extra size in each old figure was the probe counting text inside a CLOSED details element --
// Chrome hands the children of one client rects, so the sheet's four folded lists went on the bill
// while nothing on screen painted them. The probe's count and the painted count agree today, and
// that is a property of the new set rather than a fix to the probe: every size that appears only
// inside a fold (12 in a list row, 10.5 in its value) is one the open part of the sheet paints too.
//
// --- and no cards -------------------------------------------------------------------------------
// There is not one 1px box on this page. What separates the blocks is three hairlines and the
// whitespace, because a box around a block is a second edge to read before the block itself; the
// sheet is the only surface. It is also why the sheet has no border and no shadow: on a light
// editor theme its --card is white on white and the text column IS the page, which is what a letter
// looks like.
'use strict';
module.exports = `
  /* NO SCROLLBAR, which is the rule everywhere in this product (styles.js says it at length). It
     is repeated here rather than relied on, because it is the one declaration of that file's that
     this page would silently lose if it ever stopped serving it */
  *{box-sizing:border-box;scrollbar-width:none;}
  *::-webkit-scrollbar{display:none;}
  /* 720 WIDE AND CENTRED, with the editor's own background on either side. The body is transparent
     in styles.js, so what is beside the sheet belongs to the editor theme and not to this page.
     The inner column is 624 (720 less 48 either side), which is what the two lists below divide. */
  .lt-sheet{width:100%;max-width:720px;margin:0 auto;padding:44px 48px 54px;
    background:var(--card);color:var(--text);}
  /* the date of the week, and the way back to the ones before it, on one line */
  .lt-top{display:flex;align-items:baseline;justify-content:space-between;gap:24px;flex-wrap:wrap;}
  .lt-range{font-size:10px;font-weight:600;letter-spacing:.9px;color:var(--muted);}
  .lt-nav{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;}
  /* A ROW OF BUTTONS AND NOT A SELECT, because what they do is redraw THIS tab: one letter is open
     at a time and the others are one press away, so the tab strip never fills with weeks.
     Everything a button's own sheet brings is reset, since what this has to look like is the date
     beside it. The separator is its own element, so no button carries a character it does not own */
  .lt-nav button{font:inherit;font-size:10px;font-weight:600;letter-spacing:.9px;
    background:transparent;border:0;padding:0;margin:0;color:var(--muted);cursor:pointer;
    -webkit-appearance:none;appearance:none;}
  .lt-nav button:hover{color:var(--text);}
  .lt-nav button:focus-visible{outline:2px solid var(--focus);outline-offset:3px;border-radius:2px;}
  .lt-sep{font-size:10px;color:var(--muted);}
  /* the three hairlines. --border is the token the panel's own card edge is drawn in */
  .lt-rule{height:1px;background:var(--border);margin:22px 0;}
  /* the head sentence: at most two of them, and every one of them derived from two numbers
     (recap.js composes them; nothing on this page compares anything) */
  .lt-head{font-size:20px;font-weight:400;line-height:1.45;margin:0;color:var(--text);}
  .lt-note{font-size:13px;font-weight:400;line-height:1.5;margin:11px 0 0;color:var(--muted);}
  .lt-label{font-size:10px;font-weight:600;letter-spacing:.9px;text-transform:uppercase;
    color:var(--muted);}
  /* --- the hero curve -------------------------------------------------------------------------
     THE ACCOUNT'S PERCENTAGE ACROSS THE WINDOW, and both of its axes are FIXED: x is the seven
     days from the window opening and y is nought to a hundred. So there is no scale to fit, no
     tick algorithm, no tooltip layer and nothing for a chart library to sell; what is here is one
     polyline per run (recap.js, heroOf) and nine hairlines.
     THE BOX IS A FIXED HEIGHT AND ONLY THE WIDTH GROWS, which is the design's. 200 tall, of which
     the plot band is 148: the 26 above and below are what stop the 44px end value, centred on its
     own point, from leaving the box when the week ended at nought or at a hundred.
     THE 136 ON THE RIGHT IS THAT VALUE'S COLUMN, and it is a measurement. The editor's font is
     this page's font, and a rendered three-character label measures 90.2 wide at 44px (probed in
     Chrome), which is 30.1 a character; a week that ended at a hundred is four of them, 120, and
     the label starts 14 past the point it belongs to. A narrower column would push that number
     into the sheet's own padding on the one week it matters for. */
  .lt-hero{position:relative;height:200px;margin-top:26px;}
  .lt-plot{position:absolute;left:0;right:136px;top:26px;bottom:26px;}
  /* preserveAspectRatio is none on the element, so the user units below are CSS pixels at the
     unfolded width (488 x 148, probed) and are squeezed horizontally when the group is narrower. overflow
     is visible so a 2px stroke sitting on nought or a hundred is not cut in half by the viewport */
  .lt-plot svg{position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;}
  /* THE THREE HORIZONTAL REFERENCES (0 / 50 / 100), AND NOTHING VERTICAL. Divs and not SVG lines,
     because a hairline inside a non-uniformly scaled viewBox is half a pixel of rounding away from
     two pixels in one place and none in another.
     SIX VERTICAL RULES, ONE PER DAY OF THE WINDOW, STOOD HERE UNTIL 2026-12-07. The comment above
     them said that three horizontals and six verticals at one strength is a cage and that the line
     is meant to be the figure, and drew them at half weight: that was the middle of the thought
     rather than the end of it. The deciding reason is upstream of weight and is written out in
     recap.js at heroOf, which is where they were composed. DO NOT ADD THEM BACK as a tidy-up for a
     bare axis: they carried no text, so nothing was ever read off them, and an unlabelled rule
     above the day row's named columns is an invitation to read one coordinate across two charts
     that share neither origin, nor cell count, nor y axis. */
  .lt-plot i{position:absolute;background:var(--track);}
  .lt-plot i.h{left:0;right:0;height:1px;}
  /* --accent AND NOT --focus, which is the one place this page departs from the design's 4th
     section. IT IS A CHOICE, AND NOT A CHOICE MADE BECAUSE THIS TOKEN IS THE SAFE ONE. An earlier
     version of this comment said the opposite, so what the gate covers is written out here.
     WHAT THE GATE COVERS IS THE DARK SIDE ONLY. themes/registry.js measures a theme's accent at
     4.5:1 against that theme's own --card, and it takes that measurement on the DARK surfaces: the
     fallback it uses when a theme moves no surface is the shipped dark card. The light side is a
     separate field (accentLight, gated at 3:1 on white) and NOT ONE OF THE EIGHT THEMES SHIPPED
     TODAY DECLARES IT, so that branch emits no CSS at all. Measured here with that file's own
     contrast(), 2026-12-07: the seven themes that carry their own card run 6.70:1 (space) to
     13.09:1 (matrix) on it, and that card is the one in force on a light editor theme too: the
     shell scope and styles.js's light block have the same specificity, and letter.js serves the
     theme's CSS after styles.js. So a reader who bought a theme is covered on either editor theme.
     A DEFAULT INSTALL ON A LIGHT EDITOR THEME IS NOT. styles.js's body.vscode-light block moves
     --card, --text, --muted, --track and --focus and leaves --accent alone, so the shipped ember
     sits on the white sheet at 2.57:1 while the lowered light --focus measures 4.37:1 there. The
     eighth theme (plain) declares no surface of its own and is that same pair. registry.js's own
     header names the 2.57 and says why the gate stops where it does.
     SO WHY THIS TOKEN ANYWAY. Because --accent is also what paints the end point, the day bars,
     the subagents' share of them and the two lists' fill bars on this page, so a line in --focus
     would put a second accent colour on one screen, which is what the design's 4th section
     forbids. And the shortfall is older than this page: the sidebar's own weekly bars are drawn in
     the ember LITERAL rather than in the token (styles.js, the wk-bar rules), and the sheet they
     stand on is painted in --inner, where on a light editor theme the same ember measures 2.38:1.
     So what is under 4.5:1 here is the product's and not this curve's. --focus keeps the job that
     token exists for, which is the focus ring on the date buttons.
     AND THE FIX IS NOT ON THIS PAGE. It is a light --accent in styles.js's body.vscode-light
     block, which reaches every screen at once and has to be measured against the panel's own
     drawings before it is written, so it is not a line this stylesheet may take on its own. */
  .lt-line{fill:none;stroke:var(--accent);stroke-width:2;stroke-linecap:round;stroke-linejoin:round;
    vector-effect:non-scaling-stroke;}
  /* MORE THAN SIX HOURS BETWEEN TWO READINGS AND THE SEGMENT IS DASHED (recap.js, MAX_GAP_MS, where
     the six is measured). The line is not broken: both ends are real readings and only the stroke
     changes, because what is not known is what happened BETWEEN them. The period is 6 units, which
     is 2.1 hours of the axis, so six hours reads as three dashes.
     THE CAP IS SQUARED OFF HERE AND ROUND EVERYWHERE ELSE, and that is not a taste. A round cap
     extends every dash by half the stroke at BOTH ends, so the first pattern tried (2.5 on, 3 off,
     round) rendered 4.5 of ink with 1 between: a fuzzy line rather than a dashed one. It was drawn
     and looked at before it was believed */
  .lt-line.gap{stroke-dasharray:3 3;stroke-linecap:butt;}
  /* the only point drawn as a point, at r=3. A circle per reading would be up to 128 of them on
     one line, which is a rosary and not a curve */
  .lt-dot{position:absolute;width:6px;height:6px;border-radius:50%;background:var(--accent);
    transform:translate(-50%,-50%);}
  /* ...and the fourth type rung, which is this one element: where the week ended, beside the point
     where it ended. The head sentence says the same figure in prose; this is the reading */
  .lt-end{position:absolute;font-size:44px;font-weight:800;line-height:1;color:var(--text);
    white-space:nowrap;transform:translate(14px,-50%);}
  /* --- the days -------------------------------------------------------------------------------
     THE SAME TECHNIQUE THE WEEKLY SHEET ALREADY RUNS (webview.js, renderWeekly): a column per day,
     a stack of two divs whose HEIGHTS are set in pixels, main at the bottom and the subagents'
     share above it. No SVG and no chart library: both axes are fixed, the scale is one division by
     the largest day, and there is nothing for a library to sell.
     The colour is --accent and not the panel's ember literal, and the reason is the token and not
     a contrast floor: a baked ember is a surface a bought theme's shell scope cannot repaint, so
     on a dark panel theme these bars would stay the shipped orange while everything around them
     moved. What the accent gate does and does not promise is written out at .lt-line above, which
     is the one place on this page that had to weigh it. */
  .lt-chart{display:flex;align-items:flex-end;gap:10px;height:148px;margin-top:14px;}
  /* ...AND THE SAME ROW, TALLER, WHEN THERE IS NO CURVE ABOVE IT. Fewer than four readings is not a
     shape (recap.js, MIN_HERO_PTS), and these bars are then the only measurement on the page, so
     they take the space the curve would have had. 220 is the ceiling the design gives this chart's
     box and the bars grow with it (letterview.js passes the budget) */
  .lt-chart.wide{height:220px;}
  .lt-cell{flex:1;min-width:0;height:100%;display:flex;flex-direction:column;align-items:center;
    justify-content:flex-end;gap:6px;}
  .lt-bar{width:100%;max-width:56px;display:flex;flex-direction:column;justify-content:flex-end;
    border-radius:3px 3px 1px 1px;overflow:hidden;}
  .lt-bar .main{background:var(--accent);}
  /* the subagents' share, as the same colour at less weight. opacity on the block rather than an
     rgba, because the colour arrives as a token and a token cannot be given an alpha */
  .lt-bar .sub{background:var(--accent);opacity:.45;}
  .lt-cell .n{font-size:10px;color:var(--muted);white-space:nowrap;}
  .lt-cell .d{font-size:10px;color:var(--muted);}
  /* --- what it went on, in two columns of 288 ------------------------------------------------- */
  .lt-cols{display:grid;grid-template-columns:repeat(2,1fr);gap:48px;}
  .lt-rows{display:flex;flex-direction:column;gap:11px;margin-top:14px;}
  .lt-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 12px;font-size:13px;
    color:var(--text);}
  .lt-row .nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
  .lt-row .val{color:var(--muted);font-size:10px;white-space:nowrap;}
  .lt-row .tr{grid-column:1 / -1;height:4px;border-radius:2px;background:var(--track);overflow:hidden;}
  .lt-row .tr i{display:block;height:100%;background:var(--accent);border-radius:2px;}
  /* --- and the three totals, on one line ------------------------------------------------------
     A ROW OF WORDS AND NOT THREE TILES. The weekly sheet puts these in three plates with a
     background each, which is three boxes to read at the bottom of a page whose whole structure is
     whitespace. The figure is the ink and the noun is the label. */
  .lt-foot{display:flex;flex-wrap:wrap;gap:8px 40px;font-size:13px;color:var(--text);}
  .lt-foot span{color:var(--muted);}
  .lt-empty{font-size:20px;font-weight:400;line-height:1.45;margin:0;color:var(--text);}
  /* --- THE ONE BREAKPOINT, AND IT IS LAST IN THE FILE ON PURPOSE -----------------------------
     An editor tab is as wide as the editor group, which a reader splits and drags; 560 is where
     the two 288 columns stop being columns. Two columns at 216 are not columns, they are a table
     with the names cut off.
     IT IS A VIEWPORT QUERY AND MUST NOT BECOME A ResizeObserver. The sidebar uses one because a
     scrollbar gutter feeds back into the width it measures (webview.js, respWidth); this page
     paints no scrollbar at all, so that loop does not exist and the viewport is the whole input.
     @container is the natural tool and is Chromium 105, above this product's floor of 102
     (engines.vscode ^1.75.0).
     AND IT IS AT THE BOTTOM BECAUSE A MEDIA QUERY ADDS NO SPECIFICITY. Written above .lt-cols,
     which is where it was first, its grid-template-columns lost the cascade to the unconditional
     rule below it and the folded layout was two 216px columns with the padding already folded: the
     probe measured it (tools/shoot-panels.mjs --only recap --width 520) and the stylesheet read as
     though it worked. Every override in this file belongs after what it overrides. */
  @media (max-width:560px){
    .lt-sheet{padding-left:20px;padding-right:20px;}
    .lt-cols{grid-template-columns:1fr;gap:26px;}
  }
`;
