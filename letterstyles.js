// The Weekly Recap page's own stylesheet (recap.js keeps the record, recappage.js composes the
// page, letter.js serves it, letterview.js draws it).
//
// *** THIS MODULE IS ONE TEMPLATE LITERAL, exactly as styles.js is, and a backtick anywhere in it,
// including in a comment, ends the string. *** Name a selector in plain words, never in backticks.
//
// WHY IT IS NOT IN styles.js, which is where every other rule in this product lives. Three reasons,
// and the first is the one that decided it:
//
//   1. THE TWO PAGES ARE NOT THE SAME PAGE. styles.js is served into the sidebar, whose <style>
//      was 296KB until the themes were trimmed out of it on purpose (themes/registry.js and its
//      wanted helper, which ships a theme's CSS only to a reader who can wear it). Fifty selectors
//      for a screen the sidebar has no element of would be that trim run backwards.
//   2. test/panel-css.test.js READS styles.js AS DATA and derives properties of the rendered
//      SIDEBAR from it: how many type sizes the Usage tab renders, which drawings carry the ink
//      lift, what a narrow sidebar drops. Those counts are the gate, and a second screen's rules
//      sitting in the same string are rules it would have to learn to ignore.
//   3. ONE ESCAPED BACKTICK IN styles.js TAKES EVERY WEBVIEW MODE DOWN AT ONCE. It has happened
//      twice (that file's own header says so). A second literal does not make the hazard smaller,
//      but it does stop this screen's prose from being able to cause it.
//
// WHAT IT DOES NOT CARRY IS THE COLOURS. The page serves styles.js as well, ahead of this file,
// for the surface tokens and nothing else: --card, --text, --muted, --track, --border, --focus and
// --accent are declared there once per editor theme, and a PANEL THEME overrides them under its own
// shell scope (themes/registry.js: body[data-theme=...] is in force on every screen). So a theme
// reaches this page without one line being written for it. Declaring the values here instead would
// be a second copy of the palette, and a second copy is the drift the one copy exists to prevent.
// The heat grid's levels are the one accent at five opacities for the same reason: a token cannot
// be given an alpha, and an rgba written here is a surface no theme can repaint.
//
// WHAT DOES NOT COME WITH IT, and this is correct rather than missing: a theme's FRAME and FLOOR
// are drawings scoped to body.tab-usage and composed against a 331px card's corners
// (themes/README.md). Stretched across 840px their corner ratios break. The colour and the
// material follow; the picture frame does not.
//
// THE LIGHT EDITOR THEME'S ACCENT IS UNDER 4.5:1 ON THE WHITE SHEET (2.57:1, the shipped ember).
// That is the product's and not this page's: styles.js's light block leaves --accent alone, and
// themes/registry.js's header says where its gate stops. The fix is a light --accent there, which
// reaches every screen at once, so it is not a line this stylesheet may take on its own.
//
// --- the type: three sizes ----------------------------------------------------------------------
// 20 / 13 / 10, steps of 1.54 and 1.30. 20 at 600 is the four summary figures (and at 400 the
// empty page's one sentence); 13 is list rows, the summary's captions and the host's notes; 10 at
// 600 uppercase is every label, and 10 at 400 the secondary text beside a figure. test/letter.test.js holds the list and the
// steps. The 44px end value went with the line chart it labelled (1.54.0).
//
// --- one box ------------------------------------------------------------------------------------
// The sheet is the sidebar card's own material at reading width: --card, one --border edge and a
// 16px radius. Nothing inside it is boxed. What separates the blocks is hairlines and whitespace,
// because a box around a block is a second edge to read before the block itself. Under the one
// breakpoint the sheet loses its edge and margin and becomes the page, which at that width it is.
'use strict';
module.exports = `
  /* NO SCROLLBAR, which is the rule everywhere in this product (styles.js says it at length). It
     is repeated here rather than relied on, because it is the one declaration of that file's that
     this page would silently lose if it ever stopped serving it */
  *{box-sizing:border-box;scrollbar-width:none;}
  *::-webkit-scrollbar{display:none;}
  /* 840 WIDE AND CENTRED, never closer than 18 to the editor's edge. The body is painted in
     --shell (styles.js), so what is beside the sheet is the panel's own backdrop */
  .lt-sheet{max-width:840px;margin:24px max(18px,calc((100% - 840px) / 2));
    padding:36px clamp(20px,5vw,48px) 44px;background:var(--card);color:var(--text);
    border:1px solid var(--border);border-radius:16px;}
  /* the week, and the way back to the ones before it, on one line */
  .lt-top{display:flex;align-items:baseline;justify-content:space-between;gap:24px;flex-wrap:wrap;}
  .lt-range,.lt-label,.lt-aside{font-size:10px;font-weight:600;letter-spacing:.9px;
    text-transform:uppercase;color:var(--muted);}
  .lt-range b{color:var(--text);font-weight:600;}
  .lt-mid{margin:0 8px;}
  .lt-nav{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;}
  /* A ROW OF BUTTONS AND NOT A SELECT, because what they do is redraw THIS tab: one week is open at
     a time and the others are one press away, so the tab strip never fills with weeks. Everything
     a button's own sheet brings is reset, since what this has to look like is the date beside it */
  .lt-nav button{font:inherit;font-size:10px;font-weight:600;letter-spacing:.9px;
    background:transparent;border:0;padding:0;margin:0;color:var(--muted);cursor:pointer;
    -webkit-appearance:none;appearance:none;}
  .lt-nav button:hover{color:var(--text);}
  .lt-nav button:focus-visible{outline:2px solid var(--focus);outline-offset:3px;border-radius:2px;}
  .lt-sep{font-size:10px;color:var(--muted);}
  /* the hairlines. --border is the token the panel's own card edge is drawn in */
  .lt-rule{height:1px;background:var(--border);margin:28px 0;}
  /* the host's sentences: the retention note under the hours, and the one line a week with no
     tokens on this PC says instead of its blocks */
  .lt-note{font-size:13px;font-weight:400;line-height:1.5;margin:14px 0 0;color:var(--muted);}
  .lt-empty{font-size:20px;font-weight:400;line-height:1.45;margin:0;color:var(--text);}

  /* --- the summary: four figures of one size ------------------------------------------------
     The account's limit first, then this PC's tokens, requests and cost. No figure is bigger than
     another: the limit is the one the account is about and the other three are this PC's, and a
     hero number would say one of them matters more */
  .lt-flat{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:20px 28px;}
  .lt-flat.n3{grid-template-columns:repeat(3,minmax(0,1fr));}
  .lt-stat .v{font-size:20px;font-weight:600;line-height:1.2;font-variant-numeric:tabular-nums;}
  .lt-stat .k{font-size:13px;color:var(--muted);margin-top:4px;}
  .lt-stat .d{font-size:10px;color:var(--muted);margin-top:6px;white-space:nowrap;}
  /* the limit's meter: this week's fill and a tick at last week's, which is the sidebar's Weekly
     meter finished. 4px, so it is a reading under the figure and not a second figure */
  .lt-mini{position:relative;height:4px;border-radius:2px;background:var(--track);margin-top:10px;}
  .lt-mini i{display:block;height:100%;border-radius:2px;background:var(--accent);}
  .lt-mini b{position:absolute;top:-3px;width:2px;height:10px;margin-left:-1px;background:var(--text);
    border-radius:1px;}

  /* --- section heads, and the one switch --------------------------------------------------- */
  .lt-sec{display:flex;align-items:baseline;justify-content:space-between;gap:16px;flex-wrap:wrap;}
  /* TOKENS | $, one for the whole page below the summary. The unpressed label stays in --text:
     --muted on the --track behind it measures 3.34:1 dark and 3.45:1 light, under 4.5. The pressed
     one is a chip of the sheet's own --card, which is what tells the two apart */
  .lt-seg{display:inline-flex;gap:2px;padding:2px;border-radius:7px;background:var(--track);}
  .lt-seg button{-webkit-appearance:none;appearance:none;border:0;margin:0;font:inherit;font-size:10px;
    font-weight:600;letter-spacing:.9px;text-transform:uppercase;color:var(--text);
    background:transparent;min-width:44px;height:22px;padding:0 10px;border-radius:5px;cursor:pointer;}
  .lt-seg button[aria-pressed="true"]{background:var(--card);}
  /* hover on the one that is not pressed: a 1px ring, inside the button, in the --card of the chip
     it would become. The panel's own hovers do not fit here: .toggle and .sheet-x fill with
     --track, which is already this switch's ground, and .tab brightens a --muted label, which this
     one cannot be. A fill would put the label on a new surface, and a panel theme repaints every
     surface (themes/registry.js), so its contrast would be a theme's to break; the ring leaves the
     label on the --track it was measured on. An outline and not a box-shadow or a border, which
     this sheet keeps for the sheet alone (test/letter.test.js). Not over keyboard focus, whose ring
     this rule would otherwise outrank */
  .lt-seg button:not([aria-pressed="true"]):not(:focus-visible):hover{outline:1px solid var(--card);
    outline-offset:-1px;}
  .lt-seg button:focus-visible{outline:2px solid var(--focus);outline-offset:1px;}

  /* --- by hour: the week as a grid of hours --------------------------------------------------
     A row per calendar day the window touches and a column per hour, the day's label on the left
     and its total on the right. The level of each cell is the host's (recappage.js, levelsOf):
     nought, and four quartiles of the hours that ran. An hour outside the window is not drawn at
     all, which is how the first and last rows show where the week began and ended */
  .lt-heat{display:grid;grid-template-columns:44px repeat(24,minmax(0,1fr)) 44px;gap:3px;
    align-items:center;margin-top:16px;}
  .lt-heat .ax{font-size:10px;color:var(--muted);padding-bottom:2px;}
  .lt-heat .dl{font-size:10px;color:var(--muted);white-space:nowrap;}
  .lt-heat .tot{font-size:10px;color:var(--muted);text-align:right;white-space:nowrap;
    font-variant-numeric:tabular-nums;}
  .lt-heat .tot.top{color:var(--text);font-weight:600;}
  .c{display:block;aspect-ratio:1;border-radius:3px;background:var(--track);opacity:.55;}
  .c.x{background:transparent;}
  .c.l1,.c.l2,.c.l3,.c.l4{background:var(--accent);opacity:1;}
  .c.l1{opacity:.34;}
  .c.l2{opacity:.55;}
  .c.l3{opacity:.78;}
  /* the busiest hour of the week, outlined in --text so it reads on every theme's accent */
  .c.pk{outline:2px solid var(--text);outline-offset:1px;}
  /* "All week": the same 24 columns summed over the days, as one row of bars under the grid. The
     busiest hour of the day is the full-strength one, and its clock is written in the right cell */
  .lt-heat .hb{position:relative;height:40px;margin-top:8px;}
  .lt-heat .hb i{position:absolute;left:50%;bottom:0;width:6px;margin-left:-3px;
    border-radius:3px 3px 0 0;background:var(--accent);opacity:.45;}
  .lt-heat .hb.top i{opacity:1;}
  .lt-heat .dl.hl,.lt-heat .tot.hl{align-self:end;margin-top:8px;}
  .lt-heat .tot.hl{color:var(--text);font-weight:600;}
  .lt-foot{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;
    margin-top:14px;}
  .lt-legend{display:flex;align-items:center;gap:3px;font-size:10px;color:var(--muted);}
  .lt-legend .c{width:10px;height:10px;border-radius:2px;}
  .lt-legend span{margin:0 4px;}

  /* --- tokens by day: a letter written before 1.54.0 -----------------------------------------
     Those letters hold day totals and the main sessions' share of each, and nothing per hour, so
     they are drawn as columns: main at the bottom, the subagents above it at less weight. The
     height of each bar is a per cent of the box the host scaled it to (recappage.js, dayCols) */
  .lt-days{display:flex;align-items:flex-end;gap:8px;margin-top:16px;}
  .lt-day{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;gap:6px;}
  .lt-day .col{width:100%;height:150px;display:flex;align-items:flex-end;justify-content:center;}
  .lt-day .bar{width:100%;max-width:36px;display:flex;flex-direction:column;gap:2px;}
  .lt-day .bar i{display:block;flex:1 1 0;min-height:0;background:var(--accent);}
  .lt-day .bar i:first-child{border-radius:4px 4px 0 0;}
  .lt-day .bar .sub{opacity:.45;}
  .lt-day .n,.lt-day .d{font-size:10px;color:var(--muted);white-space:nowrap;}
  .lt-keys{display:flex;align-items:center;gap:6px;margin-top:12px;font-size:10px;color:var(--muted);}
  .lt-keys i{display:block;width:10px;height:10px;border-radius:2px;background:var(--accent);}
  .lt-keys i.sub{opacity:.45;}
  .lt-keys span{margin-right:12px;}

  /* --- the lists, in two pairs ---------------------------------------------------------------
     Name, value and share on one line, then a 4px bar scaled to the longest row of that list. A
     row with no API price in dollar mode says local, has no bar, and stands at the bottom */
  .lt-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:28px 40px;}
  .lt-rows{display:flex;flex-direction:column;gap:12px;margin-top:14px;}
  .lt-row{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(44px,auto);column-gap:10px;
    row-gap:6px;align-items:baseline;font-size:13px;color:var(--text);}
  .lt-row .nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
  .lt-row .v{font-variant-numeric:tabular-nums;white-space:nowrap;}
  .lt-row .s{font-size:10px;color:var(--muted);text-align:right;white-space:nowrap;
    font-variant-numeric:tabular-nums;}
  .lt-row .tr{grid-column:1 / -1;height:4px;border-radius:2px;background:var(--track);overflow:hidden;}
  .lt-row .tr i{display:block;height:100%;background:var(--accent);border-radius:2px;}
  .lt-row.local .v{color:var(--muted);}
  .lt-row.local .tr{visibility:hidden;}

  /* --- THE ONE BREAKPOINT, AND IT IS LAST IN THE FILE ON PURPOSE -----------------------------
     An editor tab is as wide as the editor group, which a reader splits and drags. Under 560 the
     sheet becomes the page (no margin, edge or radius), the summary folds to two columns and the
     grid's side columns narrow so the 24 cells keep their room.
     IT IS A VIEWPORT QUERY AND MUST NOT BECOME A ResizeObserver. The sidebar uses one because a
     scrollbar gutter feeds back into the width it measures (webview.js, respWidth); this page
     paints no scrollbar at all, so that loop does not exist and the viewport is the whole input.
     @container is the natural tool and is Chromium 105, above this product's floor of 102
     (engines.vscode ^1.75.0).
     AND IT IS AT THE BOTTOM BECAUSE A MEDIA QUERY ADDS NO SPECIFICITY. Written above the rules it
     overrides, which is where it once was, it lost the cascade to them and the stylesheet read as
     though it worked. Every override in this file belongs after what it overrides. */
  @media (max-width:560px){
    .lt-sheet{margin:0;border-radius:0;border-width:0;}
    .lt-flat,.lt-flat.n3{grid-template-columns:repeat(2,minmax(0,1fr));}
    .lt-heat{grid-template-columns:36px repeat(24,minmax(0,1fr)) 36px;gap:2px;}
    .lt-row{column-gap:8px;}
  }
`;
