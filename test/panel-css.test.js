// The panel's own stylesheet and markup, read as rules rather than as a diff.
//
// WHY THIS SUITE EXISTS. Everything it checks is a property of the RENDERED page, and nothing in
// this repository renders a page in `npm test`: the webview harness runs the real scripts on the
// real markup but minidom has no layout and no cascade. So this reads the two files that decide
// those properties (styles.js and html.js) and derives the outcome from them, together with real
// inputs where there are any: the four mascot PNGs are measured out of their own headers, which is
// exactly why a height that depends on the picture cannot pass here.
//
// WHAT IT IS NOT. It is a gate, not the measurement. It reads declarations and matches selectors
// structurally (minidom knows no cascade and no pseudo-classes), so where it counts things it can
// only undercount: a rule it cannot read, or one that loses the cascade, is left out. The authority
// on what the page renders is the browser, through `tools/shoot-panels.mjs --probe`, and the one
// number here that cannot be fooled by any of that is the mascot's geometry, which is computed from
// the PNGs themselves.
//
// It is also not a copy of the fix. Each check is a rule that several implementations would satisfy
// and the shipped one before 1.32.0 would not:
//   1. the Usage tab renders six type sizes, the number docs/game-panels.md section 2 fixed
//   2. the six mascot drawings come out the same height, whatever each drawing's own ratio is
//   3. the cut between two states moves the sprite and nothing else
//   4. a narrow sidebar drops a section's extras, never the section's name
//   5. the session has one showing, and the time left in the window is still on the page
'use strict';
const fs = require('fs');
const path = require('path');
const { createDocument } = require('./webview/minidom');

const ROOT = path.join(__dirname, '..');
let fails = 0;
function ok(name, cond, extra) { console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? '  | ' + extra : '')); if (!cond) fails++; }

// ---------------------------------------------------------------------------------------------
// the two files, as data
// ---------------------------------------------------------------------------------------------

// *** THE WHOLE OF styles.js IS ONE TEMPLATE LITERAL, and a stray backtick in it closes that
// literal early. The way it gets in is always the same: a comment naming a declaration or a
// selector in backticks, which is how prose reads everywhere else in this codebase. It has now
// happened three times (twice in this file's subject, once in html.js while the weekly letter was
// being built), and the third was 2026-12-06, in a comment explaining the font shorthand.
//
// IT IS READ AS TEXT, AND BEFORE THE require BELOW, which is the whole point of putting it here.
// A stray backtick is not a quiet failure -- every suite that loads styles.js dies on it -- but
// what it dies with is a SyntaxError pointing at a line of English in an unrelated file, which is
// a diagnostic that has cost three debugging sessions. One line, read off the bytes and in front of
// the load, says it in words instead. It also covers the half that IS quiet: an EVEN number of
// stray backticks can close the literal and open another, leaving a module that loads fine with
// rules missing out of the middle of a 138KB string nobody reads end to end.
// This is the rule test/letter.test.js keeps over letterstyles.js, for the same file shape.
//
// THE CHECK STOPS THE SUITE, because everything under it is a property of a stylesheet that could
// not be loaded. This is the one bail in the file, and it is here rather than at the end for that
// reason. ***
const STYLES_SRC = fs.readFileSync(path.join(ROOT, 'styles.js'), 'utf8');
const LITERAL = STYLES_SRC.slice(STYLES_SRC.indexOf('module.exports')).replace(/\\`/g, '');
ok('the stylesheet is one literal: two backticks in it, and every other one escaped',
  (LITERAL.match(/`/g) || []).length === 2,
  (LITERAL.match(/`/g) || []).length + ' unescaped backticks after module.exports'
  + ' -- name a selector or a declaration in plain words, never in backticks');
if (fails) { console.log('\n' + fails + ' FAILED'); process.exit(1); }

// Comments go first and they have to: a comment is carried into the served stylesheet, so a rule
// written about "the old 13px" would be found by any check that greps for a number
const CSS = require(path.join(ROOT, 'styles.js')).replace(/\/\*[\s\S]*?\*\//g, ' ');

// Every { selectors : declarations } pair, at-rules included: a rule nested in a @media or a
// @keyframes comes out as itself, without the wrapper, because the wrapper has a brace of its own
// and this only matches an innermost pair. Where the wrapper matters (reduced motion, the beat's
// frames) it is read with blocks() below instead.
// `at` says the rule sits inside an at-rule block, which makes it CONDITIONAL: the
// reduced-motion copy of .sparkle.beat says animation:none and applies only to a reader who asked
// for that, so it may not be merged with the unconditional rule of the same name (declOf below).
function atRanges(css) {
  const out = [];
  const re = /@[a-z-]+[^{]*\{/gi;
  let m;
  while ((m = re.exec(css))) {
    let depth = 0, j = m.index + m[0].length - 1;
    for (; j < css.length; j++) { if (css[j] === '{') depth++; else if (css[j] === '}' && --depth === 0) break; }
    out.push([m.index, j]);
    re.lastIndex = j;      // at-rules are not nested in this stylesheet
  }
  return out;
}
function rules(css) {
  const out = [];
  const ranges = atRanges(css);
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(css))) {
    out.push({ sel: m[1].trim(), body: m[2], at: ranges.some((r) => m.index > r[0] && m.index < r[1]) });
  }
  return out;
}
const RULES = rules(CSS);

// The inside of every at-rule block whose head starts with `needle`, by counting braces
function blocks(css, needle) {
  const out = [];
  let i = 0;
  for (;;) {
    const at = css.indexOf(needle, i);
    if (at < 0) break;
    const open = css.indexOf('{', at);
    if (open < 0) break;
    let depth = 0, j = open;
    for (; j < css.length; j++) {
      if (css[j] === '{') depth++;
      else if (css[j] === '}' && --depth === 0) break;
    }
    out.push(css.slice(open + 1, j));
    i = j + 1;
  }
  return out;
}

function decls(body) {
  const d = {};
  for (const part of body.split(';')) {
    const i = part.indexOf(':');
    if (i > 0) d[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return d;
}
// A type size this gate can read, in px, or null. ONE READER FOR ALL OF IT, which is the point:
// every size below comes through here, so a declaration written in a form this cannot read is
// invisible everywhere at once rather than in one check. Which forms those are, and what is done
// about them, is the refusal under the size count (THE FORMS THIS GATE CANNOT READ).
const SIZE_PX = /^\d+(?:\.\d+)?px$/;
function sizeOf(body) {
  const v = (decls(body)['font-size'] || '').trim();
  return SIZE_PX.test(v) ? parseFloat(v) : null;
}
// The declarations written for exactly this selector: every UNCONDITIONAL rule with it, merged in
// source order with the later one winning, which is what the browser does. .ringbox is declared
// once for its layout and again where the fold's transitions are collected, and reading only the
// first of the two said the fold had no height to animate down from.
function declOf(sel) {
  const rs = RULES.filter((x) => x.sel === sel && !x.at);
  if (!rs.length) return null;
  return rs.reduce((acc, r) => Object.assign(acc, decls(r.body)), {});
}
const groups = (sel) => sel.split(',').map((g) => g.trim()).filter(Boolean);
const lastCompound = (group) => group.trim().split(/\s+/).pop();

// The page the host renders, with the asset URIs standing in for themselves
const PAGE = require(path.join(ROOT, 'html.js')).renderHtml({
  csp: '*', scriptUri: 'webview.js', crabUri: 'crab-winter.png',
  mascotIdleUri: 'mascot-idle.png', mascotStunnedUri: 'mascot-stunned.png',
  mascotCodingUri: 'mascot-coding.png', mascotFloatUri: 'mascot-float.png',
  mascotBlackholeUri: 'mascot-blackhole.png',
  mascotSnowballUri: 'mascot-snowball.png', mascotDozingUri: 'mascot-dozing.png',
  mascotMerryUri: 'mascot-merry.png', mascotFishbunUri: 'mascot-fishbun.png',
  // the crossroads' doors, as the host hands them over (games/registry.js's `doors`), with the
  // asset names standing in for themselves
  doors: require(path.join(ROOT, 'games/registry.js')).doors((f) => f),
  heroShopUri: 'hero-stall.png', heroShopStillUri: 'hero-stall-still.png',
  roomMinecraftUri: 'room-minecraft.png',
  assetsJson: '{}', gameList: [], gameScripts: []
});
const DOC = createDocument(PAGE);

// ---------------------------------------------------------------------------------------------
// 1. the Usage tab's type sizes, and the weekly sheet's with them
// ---------------------------------------------------------------------------------------------
// docs/game-panels.md, section 2: six sizes and no more. 22 is the hero figure, 16 the brand,
// 12.5 a section heading, 12 a value, 11 a label, 10.5 the supporting line.
const SIZES = [22, 16, 12.5, 12, 11, 10.5];

// What the Usage tab is MADE of, taken off the page rather than listed here: the card header, the
// tab switcher and #panelUsage. Everything after it belongs to another tab or to an overlay.
//
// A rule counts if it MATCHES something in there, not if it merely mentions one of those class
// names: `.d` is the pulsing dot in this header and also a column in the weekly modal, and a name
// test put the modal's 10px on this tab's bill. So the selector is run against the page.
//
// THE WEEKLY SHEET IS NOT IN THIS LIST AND IS GATED ALL THE SAME, by name rather than by
// structure: see touchesWeekly below for why its markup is not on the page to be matched. Until
// 2026-12-07 it was gated by neither. It is the Usage tab's own overlay -- the only way in is the
// Details button inside the weekly meter -- and it was PAINTING NINE sizes, six of them inside one
// 1.368x band, while this gate passed.
// NINE PAINTED, TEN DECLARED, and the difference is worth the words because the code right here
// counts the second number. Run against the source as it stood before that day this gate answers
// 28 / 16 / 14 / 13 / 12 / 11.5 / 11 / 10.5 / 10 / 9.5 -- ten -- and 11.5px was .wk-row, which at
// the time lived only inside the four folds the sheet opens closed. Chrome hands a client rect to
// the children of a closed details, so a probe counting what is laid out saw it and a reader never
// did. Both figures are right about different questions: nine is what the sheet showed, ten is
// what it asked for. letterstyles.js's own heading carries the same pair and says which is which.
// The reason it drifted is the slice: the region stopped at the Agents
// tab and html.js writes the sheets after it, so the one screen reached from the gated tab was the
// one screen outside the gate.
const ROOTS = [DOC.querySelector('.head'), DOC.querySelector('.tabs'), DOC.getElementById('panelUsage')].filter(Boolean);
// Two slices and not one: the sheets sit after the Agents tab in html.js, so a single span from the
// header to #weeklyModal would take the Agents tab and the crossroads in with it. Only used for
// the inline sizes below, where a slice is the whole of what can be read.
//
// FOUR MARKERS, AND A SLICE IS ONLY A SLICE WHILE THEY ARE ALL FOUND AND IN THIS ORDER. A marker
// that has moved does not announce itself: indexOf answers -1, slice(-1, n) is a window one
// character wide at the end of the page or an empty string, and either way what comes back is a
// region with nothing in it that no check downstream can tell from a region with nothing wrong.
// The second pair reads NOTHING today -- html.js writes no inline size inside the weekly shell, so
// that half contributes zero sizes (measured, 2026-12-07) -- which makes it the half most likely to
// break silently: a class order changed to <div class="wk-sheet sheet" would leave it empty and
// nobody would see a difference. So the markers are asserted and the slice is built from the
// asserted offsets rather than from four more indexOf calls.
const MARKS = ['<div class="head">', '<div class="inner agents"',
  '<div class="sheet wk-sheet"', '<div class="sheet" id="agentModal"'].map((s) => PAGE.indexOf(s));
ok('the page is still written in the order this gate slices it',
  MARKS.every((i) => i >= 0) && MARKS.every((i, k) => k === 0 || i > MARKS[k - 1]),
  MARKS.join(' .. '));
const REGION = PAGE.slice(MARKS[0], MARKS[1]) + PAGE.slice(MARKS[2], MARKS[3]);

let skipped = 0;
function clean(sel) {
  // minidom matches structure, not state: a pseudo-class is dropped (`:not()` it does understand)
  // and a child or sibling combinator is widened to a descendant, which can only ever match MORE
  return sel
    .replace(/::?(?!not\()[a-z-]+(\([^)]*\))?/gi, '')
    .replace(/[>+~]/g, ' ')
    .trim();
}
function touchesRegion(sel) {
  const c = clean(sel);
  if (!c) return false;
  for (const g of c.split(',')) {
    let found = [];
    try { found = DOC.querySelectorAll(g.trim()); } catch (e) { skipped += 1; continue; } // minidom cannot read it
    if (found.some((e) => ROOTS.some((r) => r === e || r.contains(e)))) return true;
  }
  return false;
}

// --- the weekly sheet, which is almost none of it on the page ---------------------------------
// #weeklyModal's markup is a header, a close button and an empty #wkBody: everything this sheet is
// read for -- the percentage, the account's rows, the totals, the five folds -- is built by
// webview.js when it opens. So the structural matcher above sees none of it, and putting the modal
// into ROOTS on its own would have gated six rules out of forty. It is gated by NAME instead, and
// the names come off the page for the shell and out of webview.js's own strings for the body.
//
// WHAT THIS DOES NOT DO IS KEEP A COPY OF THAT MARKUP. The names are read out of webview.js's own
// strings, from wkRows to the end of renderWeekly, so a class this suite has never heard of is
// gated the moment that function writes it. The slice matters: `wk-` is TWO families in this
// stylesheet, the weekly sheet's and the room walkers' (.wk-sprite, .wk-role, .wk-name, which are
// 8.5px and belong to a tab with its own rules), and the slice is what tells them apart.
//
// *** IT IS A POSITION CONTRACT AND NOT A NAME CONTRACT, which is the one thing the sentence above
// does not say and the thing that has to be said. "Gated the moment that function writes it" holds
// only while that function is still at that place under that name. The two markers fail in
// OPPOSITE directions and only one of them is loud:
//   closeWeekly moved or renamed   -> indexOf is -1 -> the slice runs to the end of the file, which
//                                     over-attributes and therefore over-gates. Safe, and noisy.
//   wkRows moved or renamed        -> indexOf is -1 -> slice(-1, B) is the EMPTY STRING. Every name
//                                     this sheet has disappears, every rule aimed at one of them
//                                     stops being attributed to anything, and the count below goes
//                                     DOWN. Nothing says a word.
// Measured on a sandbox copy with wkRows renamed to wkList (call sites included): 55 names became
// 16 (the shell's own, which come off the page below), the rules attributed to this sheet dropped
// from 76 to 18, and the gate printed PASS at 22 / 12.5 / 12 / 11 / 10.5 -- five sizes, one of the
// six gone, and a 9px planted on .wk-row uncounted.
// So the markers come first, the floor below says the slice found the sheet and not some other
// 14KB of this file, and the count is an equality rather than a ceiling. All three are needed:
// the markers catch a marker that moved, the floor catches a slice that landed somewhere else, and
// the equality catches whatever gets past both by making the gate's subject smaller. ***
const WV_SRC = fs.readFileSync(path.join(ROOT, 'webview.js'), 'utf8');
const WK_FROM = WV_SRC.indexOf('function wkRows(');
const WK_TO = WV_SRC.indexOf('function closeWeekly(');
ok('the weekly sheet is still written between the two markers this gate slices on',
  WK_FROM >= 0 && WK_TO > WK_FROM,
  'wkRows at ' + WK_FROM + ', closeWeekly at ' + WK_TO
  + ' -- the code that builds this sheet lives between those two, and a marker that moves takes'
  + ' the whole of this section with it');
const WK_SRC = WK_FROM >= 0 && WK_TO > WK_FROM ? WV_SRC.slice(WK_FROM, WK_TO) : '';
const WK_NAMES = new Set();
// class="a b" and class="a' + (...), which is how a conditional class is written there: the match
// stops at either quote, so the static part of a built attribute still comes in
for (const m of WK_SRC.match(/class="[^"']*/g) || []) for (const c of m.slice(7).split(/\s+/)) if (c) WK_NAMES.add(c);
for (const m of WK_SRC.match(/id="[^"']*/g) || []) WK_NAMES.add(m.slice(4));
// ...plus what the shell itself puts on the page, so .sheet-head and .wk-card are this sheet's too
for (const e of [DOC.getElementById('weeklyModal'), ...DOC.querySelectorAll('#weeklyModal *')]) {
  if (!e || !e.getAttribute) continue;
  for (const c of (e.getAttribute('class') || '').split(/\s+/)) if (c) WK_NAMES.add(c);
  if (e.getAttribute('id')) WK_NAMES.add(e.getAttribute('id'));
}
// THE FLOOR, AND IT IS HERE BECAUSE THE COUNT BELOW CANNOT SEE WHAT IT SEES. Ten names the
// stylesheet aims this sheet's sizes at (.wk-big 22, .wk-tot 16, .wk-host 11, .wk-line and .wk-row
// 12, .wk-note and .wk-col and .wk-letter 10.5), plus .wk-sheet, which scopes the two shared sheet
// rules, plus .wk-chart, which carries no size and is the block those sizes sit around.
// What this is NOT is a list where every entry is load-bearing on its own. Measured, one name
// dropped at a time: only two of the ten move the count at all (.wk-tot, which is the only rule
// asking for 16px, and .wk-sheet, whose loss lets the shared 13px and 10px back in). The other
// eight share their size with another rule on this sheet, so losing one of them is a rule stopping
// being gated with NOTHING on the screen or in the count to say so -- which is the whole failure
// this gate is for, one size smaller. That is what the floor catches and the count cannot: the
// mutation that lifted the sheet's foot out of the slice left the six sizes exactly as they were
// and was caught here, by wk-letter going missing.
// And when the slice itself goes, all ten go together: 55 names become the shell's 16, and the
// rules attributed to this sheet drop from 76 to 18 (both measured).
const WK_FLOOR = ['wk-sheet', 'wk-big', 'wk-tot', 'wk-host', 'wk-line', 'wk-note',
  'wk-letter', 'wk-row', 'wk-col', 'wk-chart'];
ok('and the names it read out of there are that sheet’s',
  WK_FLOOR.every((n) => WK_NAMES.has(n)),
  WK_NAMES.size + ' name(s) read, missing: '
  + (WK_FLOOR.filter((n) => !WK_NAMES.has(n)).join(' ') || '(none)'));
// ...AND NO OTHER PART OF THIS SCRIPT WRITES A NAME OUT OF THIS FAMILY. The hole the checks above
// do not close is EXTRACTION: a helper parked above wkRows is outside the slice, so whatever class
// it writes is unattributed and any size aimed at that class is uncounted. Three mutations, and
// what is left of the hole after this check is the third of them:
//   the foot MOVED into a helper, keeping class="wk-hr"      killed, twice over: wk-letter is no
//     longer written inside the slice (the floor above), and wk-hr is now written only outside it
//   the same, renamed out of the family as well                killed by the floor alone
//   a NEW helper above the slice writing class="lastweek",     SURVIVES
//     with the foot left where it is
// So an extraction that CARRIES SOMETHING AWAY is caught, by whichever of the two notices first,
// and an ADDITION is not. That is the rule to write down for the next person: the code that builds
// this sheet's markup belongs between those two markers, and a helper above them is outside
// everything this suite can see.
// Every wk- name webview.js writes has to be written somewhere inside the slice as well; today two
// are written outside it too (wk-wait and wk-spin, in openWeekly's spinner) and both appear inside,
// so the fence is on the NAME and not on the position. It reads class="..." markup and
// nothing else, which is the same form WK_NAMES is collected from: a name set through className
// escapes both, as the room walkers' own three do (webview.js, .wk-sprite .wk-role .wk-name), and
// that is correct here -- those belong to another tab and must not be gated as this sheet's. If
// those ever grow a fourth name written as markup rather than through className, this check will
// name it, and the answer is not to loosen the check: two families sharing a prefix is what made
// the slice necessary in the first place, and the walkers are the ones with somewhere else to go.
// Membership of WK_NAMES is the whole of the fence, which is why there is no position test here:
// a name written inside the slice is in that set already, and one written only outside it is not.
const WK_OUTSIDE = new Set();
for (const m of WV_SRC.match(/class="[^"']*/g) || []) {
  for (const c of m.slice(7).split(/\s+/)) if (/^wk-/.test(c) && !WK_NAMES.has(c)) WK_OUTSIDE.add(c);
}
ok('and every name in this sheet’s family is written inside those markers',
  WK_OUTSIDE.size === 0, [...WK_OUTSIDE].join(' ') || '(none outside)');

// A selector belongs to this sheet when every NAMED compound in it is one of those names and at
// least one is. A bare tag (`small` in .wk-big small, `input` in .wk-team-form input) carries no
// name and is let through on its ancestor's word; `.head .d` is refused, because .head is not this
// sheet's, which is the same distinction the structural matcher above makes.
//
// ELEVEN OF THOSE NAMES ARE ORDINARY WORDS -- big, d, ghost, main, n, nm, pc, sheet, sub, tr, val
// -- because that is what this sheet calls its own cells, and a one-letter class is read as this
// sheet's wherever else it is written. THAT IS THE SAFE DIRECTION and it is deliberate: a name
// claimed too widely gates a rule that did not need gating, which can only make the count above
// higher, and the count is the thing being held down. False positives today: NONE, measured by
// listing every group this function accepts that carries no wk- name at all. There are eight and
// all eight are the shared sheet chrome (.sheet, .sheet[hidden], .sheet-card, .sheet-head,
// .sheet-x, .sheet-x:hover, .sheet-x svg, .sheet-sec), which this sheet really does wear. Not one
// rule reaches this sheet through any of the other ten words. Outside the wk- family those ten are
// the last compound of exactly three groups in the whole stylesheet (#uhead .d, #uhead.loading .d,
// .upd .d, measured), every one of them carries a foreign name in front, and a foreign name
// anywhere in a group refuses the whole group. Do not narrow this without re-running that list:
// the narrow version drops rules, and dropping rules is how this gate failed in the first place.
function touchesWeekly(sel) {
  const c = clean(sel);
  if (!c) return false;
  for (const g of c.split(',')) {
    let owned = false, foreign = false;
    for (const comp of g.trim().split(/\s+/)) {
      const names = comp.match(/[.#][A-Za-z0-9_-]+/g);
      if (!names) continue;                       // a bare tag: its ancestor decides
      for (const n of names) {
        if (WK_NAMES.has(n.slice(1))) owned = true; else foreign = true;
      }
    }
    if (owned && !foreign) return true;
  }
  return false;
}

// --- the one place this gate has to know about the cascade -------------------------------------
// .sheet-head and .sheet-sec are the settings sheet's, the room sheet's, the agent sheet's AND the
// weekly sheet's: four overlays, one pair of rules, and only one of the four is inside this gate.
// So the weekly sheet's two sizes are written as .wk-sheet .sheet-head and .wk-sheet .sheet-sec,
// which is what the design asks for -- lowering the shared rule would fire wider than the defect.
// Structurally both rules match, and reading only the matcher the sheet renders 13px and 10px that
// nothing on it paints. This is the file's rule about undercounting read the other way round, and
// it is kept NARROW on purpose. THE OVERRIDING RULE IS STILL COUNTED, so scoping is not a way out
// of the gate: a .wk-sheet-scoped 9px fails here exactly as a bare one does (checked by mutation).
// What scoping buys is which of two sizes gets counted, and nothing else.
//
// *** HOW NARROW, AND WHY IT HAD TO GET NARROWER. This read "aims at the same last compound through
// MORE NAMES" until 2026-12-07, and counting names is an escape hatch, because the beaten rule and
// the beating one never have to be about the same elements. Two rules, planted on a sandbox copy
// with a <span class="n"> added inside .wk-line, and the gate stayed green:
//     .wk-rows .wk-chart .n{font-size:10.5px;}   three names, a size the gate allows, paints nothing
//     .wk-line .n{font-size:9px;}                two names, and it is what the reader sees
// The first "beats" the second on the count, so the second is dropped and a tenth size walks in
// under a decoy. It is also just wrong about the cascade: .wk-rows .wk-chart .n cannot override
// anything on a .n inside .wk-line, because it does not match it.
// So the test is PREFIX EXTENSION: g2 beats g only when g2 IS g with more ancestors in front of
// it, compound for compound. That is exactly the case where the browser agrees -- extra ancestor
// compounds only ever add to specificity, and the elements g2 matches are a subset of g's -- and it
// is the shape the two real cases have (.wk-sheet .sheet-head over .sheet-head, .wk-sheet .sheet-sec
// over .sheet-sec, which is why those two are still the only rules dropped here). The decoy above
// is not a prefix extension of .wk-line .n and is refused. Measured both ways on the shipped source:
// names and prefix give the same six sizes and the same two drops. ***
const sizeRules = RULES.filter((r) => !r.at && sizeOf(r.body) != null);
const compoundsOf = (group) => group.trim().split(/\s+/).filter(Boolean);
function isPrefixExtension(outer, inner) {
  const a = compoundsOf(outer), b = compoundsOf(inner);
  if (a.length <= b.length || !b.length) return false;
  const off = a.length - b.length;
  for (let i = 0; i < b.length; i++) if (a[off + i] !== b[i]) return false;
  return true;
}
function beatenOnThisSheet(sel) {
  for (const g of clean(sel).split(',')) {
    if (!lastCompound(g)) continue;
    const beaten = sizeRules.some((r2) => r2.sel !== sel && clean(r2.sel).split(',').some((g2) => (
      isPrefixExtension(g2, g) && touchesWeekly(g2)
    )));
    if (!beaten) return false;   // one group of it still paints, so the size is on the sheet
  }
  return true;
}

const sizesSeen = new Map();   // px -> the selectors that ask for it
const gated = (sel) => touchesRegion(sel) || touchesWeekly(sel);
for (const r of RULES) {
  const px = sizeOf(r.body);
  if (px == null) continue;
  const inTab = touchesRegion(r.sel);
  if (!inTab && !touchesWeekly(r.sel)) continue;
  if (!inTab && beatenOnThisSheet(r.sel)) continue;
  (sizesSeen.get(px) || sizesSeen.set(px, []).get(px)).push(r.sel);
}
// html.js writes two sizes inline (the sign-in bar), which no stylesheet rule would catch
const inlineSizes = (REGION.match(/font-size:\s*[\d.]+px/g) || []).map((s) => parseFloat(s.replace(/[^\d.]/g, '')));
for (const px of inlineSizes) (sizesSeen.get(px) || sizesSeen.set(px, []).get(px)).push('(inline, html.js)');
// ...and so does webview.js, in the markup it builds for this sheet. A LITERAL AND NOTHING ELSE:
// style="font-size:' + n + 'px" is a size this regex cannot read, and a mutation that writes one
// survives (checked). It is left as a limitation rather than guessed at, because the figure in such
// an attribute is not in the source at all -- only the browser has it, which is the probe's job.
const wkInline = (WK_SRC.match(/font-size:\s*[\d.]+px/g) || []).map((s) => parseFloat(s.replace(/[^\d.]/g, '')));
for (const px of wkInline) (sizesSeen.get(px) || sizesSeen.set(px, []).get(px)).push('(inline, webview.js)');

const kinds = [...sizesSeen.keys()].sort((a, b) => b - a);
const strays = kinds.filter((px) => SIZES.indexOf(px) < 0);
// A SIZE THIS COUNT NAMES IS REALLY ON THE TAB; a size it misses may not be, which is why the
// browser is the authority (see the header) and this is the gate. What it is NOT is a count that
// can only err low in a way nobody has to care about, which is how it was read until 2026-12-07:
// everything that makes it miss a rule -- a marker that moved, an attribution that stopped
// matching, a declaration in a form it cannot parse -- makes it miss SEVERAL at once and prints a
// greener answer than before. So the drop is refused in the three places it can happen (the
// markers and the floor above, the forms below) and the count is an EQUALITY.
//
// WHY SIX AND NOT "SIX OR FEWER". The six are a fixed set and not a ceiling (docs/game-panels.md,
// section 2): this tab prints a hero figure, a brand, a section heading, a value, a label and a
// supporting line, and all six are on the screen. Five is therefore not a tidier tab, it is this
// gate having lost one of them, and that is the shape every mutation above takes. Measured on the
// shipped source: 22 / 16 / 12.5 / 12 / 11 / 10.5, all six, no strays.
if (skipped) console.log('note: ' + skipped + ' selector(s) the matcher could not read were left out');
ok('the Usage tab and its weekly sheet render the panel’s six type sizes, no more and no fewer',
  kinds.length === SIZES.length, kinds.join(' / ') + ' vs ' + SIZES.join(' / '));
ok('and every one of them is one of the six the panels agree on',
  strays.length === 0, strays.map((px) => px + 'px: ' + sizesSeen.get(px).join(', ')).join(' | '));

// --- THE FORMS THIS GATE CANNOT READ, refused instead of skipped -------------------------------
// sizeOf takes a bare px length and nothing else, and until 2026-12-07 everything else was simply
// not counted. Four ways of writing a size got past it, all four confirmed by mutation:
//   font-size:9px !important    the value does not end in px
//   font:700 9px/1.2 inherit    a shorthand, so there is no font-size key to read
//   font-size:0.5625rem         9px at this page's 16px root, in a unit sizeOf refuses
//   [data-fold]{font-size:9px}  no class and no id, so neither matcher can attribute it -- and on
//                               THIS sheet there is no structure to fall back on either, because
//                               every element of it is built at runtime (see touchesWeekly)
// The first three are refused by the two checks below: a gated rule's font-size has to be a bare px
// length, and a gated rule's `font` shorthand may not carry a size at all. Measured on the shipped
// stylesheet -- the three rules that use the shorthand all say font:inherit, which carries no size,
// and no gated rule has a font-size this reader cannot parse -- so both checks are at zero today.
// `inherit` is allowed through on purpose: it is not a size, it is the absence of one.
const unreadable = [];
for (const r of RULES) {
  const d = decls(r.body);
  const v = (d['font-size'] || '').trim();
  if (v && v !== 'inherit' && !SIZE_PX.test(v) && gated(r.sel)) {
    unreadable.push(r.sel + ' -> font-size:' + v);
  }
  const sh = (d.font || '').trim();
  if (sh && /(^|[\s/])\d*\.?\d+(px|rem|em|%|pt|ex|ch|vh|vw)\b/.test(sh) && gated(r.sel)) {
    unreadable.push(r.sel + ' -> font:' + sh);
  }
}
ok('every size on this tab and its sheet is written in a form this gate can read',
  unreadable.length === 0,
  unreadable.join(' | ') || 'no !important, no non-px unit, no size inside a font shorthand');
// ...AND THE FOURTH, which is not about a form but about ATTRIBUTION. A rule that names no class
// and no id is a rule neither matcher can place, and it applies to everything: on a sheet whose
// whole body is built at runtime there is no element on the page for the structural matcher to
// find and no name for the other one to recognise, so such a rule reaches this sheet with nothing
// in this file able to say it did. This stylesheet has exactly ONE and it is the page's own root
// (measured: body, 12px). A second one is either a global size nobody asked for or this hole being
// used, and both are worth stopping at. A size scoped to an attribute UNDER a named ancestor is a
// different thing and already handled: .wk-rows[data-fold] carries a name, so it is attributed and
// counted. body.no-session [data-fold] is the residual -- it names something, and something
// foreign, so it is attributed to neither side.
const nameless = [];
for (const r of RULES) {
  if (!/font-size/.test(r.body)) continue;
  for (const g of groups(clean(r.sel))) {
    if (!/[.#][A-Za-z0-9_-]/.test(g)) nameless.push(g.trim() + ' -> font-size:' + (decls(r.body)['font-size'] || '?'));
  }
}
ok('and the one rule that sets a size without naming anything is the page’s own root',
  nameless.length === 1 && /^body\b/.test(nameless[0]), nameless.join(' | '));

// ---------------------------------------------------------------------------------------------
// 2. the mascot: four pictures, one height
// ---------------------------------------------------------------------------------------------
// A PNG says how big it is in its own header, and an APNG is a PNG: bytes 16..23 of the file are
// the IHDR's width and height. This is the real input, so a layout that reads it comes out
// different per state and a layout that does not comes out the same.
//
// THE HEADER IS THE CANVAS AND THE CANVAS IS NOT THE DRAWING, which this file learned the hard way:
// two of the six were padded out with transparency on 2026-11-19 to bring the crab down to the size
// of the other four, the padding kept each canvas's ratio, and so every number derived from a header
// came out unchanged and every check here passed while the bubble on the screen was left pointing
// at the new empty space. So the geometry below comes in two kinds and they are kept apart:
// `pngSize` for what the BOX does with a canvas, and test/apng.js, which decodes the frames, for
// where the ink inside it starts.
function pngSize(name) {
  const b = fs.readFileSync(path.join(ROOT, name)).subarray(0, 24);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}
const apng = require('./apng');
const INK = {};   // per state: the canvas, the frame count, and the ink's union over the frames
// NINE, not four: the activity axis added `coding` and `float` beside the four steps, the quiet
// scene took a second drawing (`sleep`), `blackhole` belongs to no step or scene at all and covers
// whatever is there for four seconds now and then (webview.js, the cameo), and `digging` is the
// working scene's second cell (shop.js, SLOTS). They are in here because they go into the SAME BOX
// through the same attribute, so every geometry rule below applies to each of them exactly as it
// does to a scene's drawing. Nine ratios, 0.84 to 1.78, and every number is computed out of these
// files' own headers, so a tenth fails here rather than on screen.
// 1.57.0: the two desk drawings (`working`, `despair`) left and four came in (shop.js, ITEMS), so
// it was eleven: the snowball and the dozing laptop are the working and burning scenes' fallbacks
// and the two stockings went in the pool.
// 1.58.2: EIGHT. The sleeping Claude, the digging Claude and the first stocking were withdrawn from
// everybody (shop.js, RETIRED) and their files left the package, so a list that still named them
// would fail on a file that is not there.
// 1.60.0: NINE. The fish-bun Claude went into the quiet scene's second cell (shop.js, SLOTS).
const STATES = ['mascot-idle.png', 'mascot-stunned.png',
  'mascot-coding.png', 'mascot-float.png', 'mascot-blackhole.png',
  'mascot-snowball.png', 'mascot-dozing.png', 'mascot-merry.png', 'mascot-fishbun.png'];

const wrap = declOf('.mascot-wrap') || {};
const img = declOf('.sparkle') || {};
// What the browser lays the <img> out at. Only two cases exist here: a height that is a length (or
// the whole of a box that is one) is the same for every picture, and `auto` is the width divided by
// that picture's own ratio, which is not.
function renderedHeight(state) {
  const px = (v) => (v && /^[\d.]+px$/.test(v) ? parseFloat(v) : null);
  const boxH = px(wrap.height);
  if (img.height === '100%') return boxH;
  if (px(img.height) != null) return px(img.height);
  const w = px(img.width);
  const s = pngSize(state);
  return w == null ? null : w / (s.w / s.h);
}
const heights = STATES.map(renderedHeight);
ok('the ' + STATES.length + ' mascot drawings lay out at one height',
  heights.every((v) => v != null) && new Set(heights).size === 1,
  STATES.map((s, i) => s.replace(/^mascot-|\.png$/g, '') + ' ' + heights[i]).join(', '));
ok('and that height is the box’s, so no state can move what is under it',
  parseFloat(wrap.height) > 0 && heights[0] === parseFloat(wrap.height), 'box ' + wrap.height);
// the floor: the drawing is fitted whole into the box and sat on its bottom edge, which is what
// makes every state stand on the same line instead of being centred at four different sizes
ok('the drawing is fitted into the box rather than cropped or stretched', img['object-fit'] === 'contain', img['object-fit']);
ok('and it stands on the bottom of it', /bottom/.test(img['object-position'] || ''), img['object-position']);

// ---------------------------------------------------------------------------------------------
// 2a. the burn-rate bubble: it points at the crab, which is not the same as pointing at the canvas
// ---------------------------------------------------------------------------------------------
// One box, six drawings, six different places the ink starts. `contain` scales each canvas until it
// fits and `bottom` puts the slack above it, and then the drawing starts wherever its own
// transparent padding ends. The bubble's tail points down, so it is placed against the ink, and
// every figure below is READ OUT OF THE FILE: the canvas from the header, the ink by decoding every
// frame (test/apng.js). A redrawn mascot, a padded canvas or a moved crab therefore fails here.
const boxW = parseFloat(img.width), boxH2 = parseFloat(wrap.height);
const scaleOf = (p) => Math.min(boxW / p.w, boxH2 / p.h);
const paintedH = (state) => { const p = pngSize(state); return p.h * scaleOf(p); };
const warnBase = parseFloat((declOf('.mwarn') || {}).top);
const warnFor = (state) => {
  const r = RULES.filter((x) => /\.mwarn/.test(x.sel) && x.sel.indexOf('[data-state="' + state + '"]') >= 0)[0];
  return r ? parseFloat(decls(r.body).top) : warnBase;
};
for (const file of STATES) {
  const state = file.replace(/^mascot-|\.png$/g, '');
  let r = null;
  try { r = apng.read(path.join(ROOT, file)); } catch (e) { r = null; ok('the frames of ' + state + ' can be read', false, e.message); }
  if (!r) continue;
  INK[state] = r;
  const k = scaleOf(r);
  // every frame decoded, because an ink box taken from some of them is a bound that holds for some
  // of them
  ok('every frame of ' + state + ' was decoded (' + r.frames + ')', r.drawn === r.frames,
    r.drawn + ' of ' + r.frames);
  // AND IT IS STILL AN ANIMATION. Two of these files were rebuilt once already, to pad their
  // canvases, and a rebuild is where a frame count, a delay or the loop quietly goes missing.
  //
  // STUNNED PLAYS ONCE, and that is the drawing's meaning rather than a defect: the crab falls over
  // and stays down. The panel knows it, which is why poking it re-arms the file by dropping the
  // frame and setting the source again (webview.js), and why that state is the only one with a
  // pointer cursor on it (test/webview/games/_usage.js). Every other state loops for ever, or the
  // mascot is a still picture a second after the panel opens.
  const forever = state !== 'stunned';
  ok('and ' + state + (forever ? ' loops for ever' : ' plays its collapse once, as it is meant to'),
    r.frames >= 2 && r.plays === (forever ? 0 : 1)
    && r.delays.length === r.frames && r.delays.every((ms) => ms > 0),
    r.frames + ' frames, plays ' + r.plays + ', ' + r.delays.join('/') + 'ms');
  // the canvas sits on the box's floor; the ink starts further down by its own padding
  const canvasTop = boxH2 - r.h * k;
  const inkTop = canvasTop + r.ink.top * k;
  const want = inkTop + warnBase;        // the drawing's top edge, plus the bubble's own lift
  ok('the warning bubble points at the crab’s head in ' + state,
    Math.abs(warnFor(state) - want) < 1,
    'rule ' + warnFor(state) + 'px, ink at ' + inkTop.toFixed(2) + 'px'
      + (r.ink.top ? ' (' + (r.ink.top * k).toFixed(2) + 'px of that is padding inside a canvas drawn at ' + canvasTop.toFixed(2) + ')' : '')
      + ', ink moves ' + (r.spread * k).toFixed(2) + 'px over the animation');
  // AND IT POINTS AT THE MIDDLE OF IT. The bubble is centred on the box (left:50%), so a drawing
  // sitting off-centre inside its own canvas would be pointed at beside the head rather than above
  const inkMidX = (boxW - r.w * k) / 2 + ((r.ink.left + r.ink.right + 1) / 2) * k;
  ok('and at the middle of it in ' + state, Math.abs(inkMidX - boxW / 2) <= 2,
    'ink centre ' + inkMidX.toFixed(2) + ', box centre ' + (boxW / 2));
}
// The whole point of reading the pixels: a canvas says nothing about this. Two of the six are
// mostly padding, and if the test ever stops being able to tell that, it is back to passing while
// the screen is wrong
const padded = Object.keys(INK).filter((s) => INK[s].ink.top > 0);
ok('the ink is found inside the canvas, not assumed to fill it', padded.length >= 2,
  Object.keys(INK).map((s) => s + ' +' + INK[s].ink.top).join(' '));

// The page NAMES all six, because the script only ever swaps `src` for one of the drawings it was
// handed: a state with no data-* of its own would leave the picture on whatever was there before
const mascotEl = DOC.getElementById('mascot');
const named = STATES.map((f) => f.replace(/^mascot-|\.png$/g, ''));
ok('the page hands the script all ' + STATES.length + ' drawings by name, each pointing at its own file',
  named.every((s, i) => mascotEl.getAttribute('data-' + s) === STATES[i]),
  named.map((s) => s + '=' + mascotEl.getAttribute('data-' + s)).join(' '));
// ...AND NOTHING BEYOND THEM. A data-* naming a drawing that is not in the list above is a picture
// the package does not ship (1.58.2 took three out), so it is read off the markup rather than off
// the list, which could only ever agree with itself
const mascotTag = (PAGE.match(/<img id="mascot"[^>]*>/) || [''])[0];
const extraArt = (mascotTag.match(/data-[a-z]+(?==)/g) || []).map((a) => a.slice(5))
  .filter((k) => k !== 'lift' && named.indexOf(k) < 0);
ok('and it names no drawing beyond them', mascotTag !== '' && extraArt.length === 0,
  extraArt.length ? 'also named: ' + extraArt.join(' ') : 'none');

// ---------------------------------------------------------------------------------------------
// 2a-ii. the drawings against the floor they stand on
// ---------------------------------------------------------------------------------------------
// WHY THIS IS NOT COVERED BY ANYTHING ABOVE. Section 2a reads the pixels and every check it makes
// is about WHERE they are. None of them looks at what colour they are, so all of them passed
// while mascot-coding's keystrokes sat at 1.21:1 on the dark card: the same colour as the floor,
// at full alpha, in the one state the panel shows while the reader is working. A user reported it;
// no test could have.
//
// THE CONTRACT IS TWO-WAY, and it is two-way because of what happened next. The first fix put the
// edge on .sparkle, .sh-pic and #shArt, which is to say on all six drawings. Three of them measure
// 5:1 and up, needed nothing, and came back with a grey rim around the whole crab, worst in the
// shop's 36px cells. Testing only "the dim ones are lifted" would have passed that happily. So:
//
//   at or above 3:1 on the dark card   the drawing MUST NOT be lifted
//   below 3:1                          the drawing is lifted, OR html.js records why it is not
//
// Both halves are needed. The first stops the next person lifting everything again; the second
// stops a drawing being dropped by silence, and it is what makes a redrawn mascot fail here rather
// than on screen. The figures come out of the PNGs (test/apng.js), never out of this comment.
const DARK_CARD = [0x23, 0x23, 0x26];                                   // --card, dark themes
// 3:1 is the floor for a graphical object that has to be made out. The drawings sit either side of
// it by a mile, not by a hair: the three that fail measure 1.21 to 1.33 and the three that pass
// measure 4.97 to 15.67, so nothing here turns on where exactly the line is drawn.
const FLOOR = 3;
const dimmest = {};
for (const file of STATES) {
  const state = file.replace(/^mascot-|\.png$/g, '');
  let m = null;
  try { m = apng.marks(path.join(ROOT, file), DARK_CARD, 20); } catch (e) { m = null; }
  if (!m || !m.length) { ok('the marks of ' + state + ' can be measured', false); continue; }
  dimmest[state] = Math.min(...m.map((k) => k.peak));
}
const measured = Object.keys(dimmest);
ok('every drawing is measured against the dark card, not assumed to read on it',
  measured.length === STATES.length,
  measured.map((s) => s + ' ' + dimmest[s].toFixed(2) + ':1').join(', '));

// what the page says it does, read off the element that carries it rather than out of html.js's
// source: this is the value the webview will actually see
const lift = ((DOC.getElementById('mascot') || { getAttribute: () => '' }).getAttribute('data-lift') || '')
  .split(' ').filter(Boolean);
const declined = Object.keys(require(path.join(ROOT, 'html.js')).INK_LIFT_DECLINED || {});

const below = measured.filter((s) => dimmest[s] < FLOOR);
const above = measured.filter((s) => dimmest[s] >= FLOOR);
// ONE: nothing that reads may be lifted. This is the half that would have caught the sticker.
const wrongly = above.filter((s) => lift.indexOf(s) >= 0 || declined.indexOf(s) >= 0);
ok('a drawing that clears ' + FLOOR + ':1 on the dark card is left alone', wrongly.length === 0,
  above.map((s) => s + ' ' + dimmest[s].toFixed(2)).join(', ')
    + (wrongly.length ? '  | LIFTED ANYWAY: ' + wrongly.join(' ') : ''));
// TWO: nothing that fails may be passed over without saying so
const unanswered = below.filter((s) => lift.indexOf(s) < 0 && declined.indexOf(s) < 0);
ok('and one that does not is either lifted or written down as a decision not to',
  unanswered.length === 0,
  below.map((s) => s + ' ' + dimmest[s].toFixed(2) + ' -> '
    + (lift.indexOf(s) >= 0 ? 'lifted' : declined.indexOf(s) >= 0 ? 'declined' : 'unanswered')).join(', ')
    + (unanswered.length ? '  | NEITHER: ' + unanswered.join(' ') : ''));
ok('and the two lists do not both claim the same drawing',
  lift.every((s) => declined.indexOf(s) < 0), lift.join(' ') + ' vs ' + declined.join(' '));

// The stylesheet carries ONE rule and it names no drawing, because which pictures are lifted is a
// measurement and belongs where the measurement is written down (html.js, INK_LIFT). A selector
// naming .sparkle or a state would put the list in two places, which is how it came to be wrong.
const lifted = RULES.filter((r) => /filter\s*:\s*url\(#/.test(r.body) && !r.at);
const sels = lifted.map((r) => r.sel).join(' , ');
ok('the lift is one rule on one class, with no drawing named in the stylesheet',
  lifted.length === 1 && /\.ink-lift\s*$/.test(groups(lifted[0].sel)[0] || '')
    && !STATES.some((f) => sels.indexOf(f.replace(/^mascot-|\.png$/g, '')) >= 0),
  sels);
// ...AND IT ASKS ABOUT THE SURFACE RATHER THAN ABOUT THE EDITOR, which is the same question until
// a PANEL THEME carries its own card and a different one afterwards. It read
// body:not(.vscode-light) until 2026-11-26: a reader on a LIGHT editor wearing a dark theme kept
// that class, so the lift never ran and the ink that measures 18.6:1 on the light card measured
// 1.1:1 on the theme's dark one. ink-dark is written by whatever knows the surface (webview.js,
// which reads the card's own colour), so the light panel is still left exactly as it was AND a
// dark theme is covered wherever it is worn.
ok('and it is guarded by what the SURFACE is, not by what the editor is',
  groups(lifted[0] ? lifted[0].sel : '').every((g) => /^body\.ink-dark\b/.test(g.trim())),
  sels);
// ...and the same question, the same class, on the other rule that asked it
const roomPlate = RULES.filter((r) => /\.ws-room\s*$/.test(r.sel) && /background/.test(r.body)
  && /vscode-light|ink-dark/.test(r.sel));
ok('and the room plate follows the surface too, for the same reason',
  roomPlate.length === 1 && /ink-dark/.test(roomPlate[0].sel) && !/vscode-light/.test(roomPlate[0].sel),
  roomPlate.map((r) => r.sel).join(' , ') || '(no rule)');

// the rule names a filter; the page has to contain it, or the declaration is a no-op that no
// string check would notice
const ids = [...new Set(lifted.map((r) => (r.body.match(/filter\s*:\s*url\(#([A-Za-z0-9_-]+)\)/) || [])[1]).filter(Boolean))];
ok('the filter the stylesheet names is in the page', ids.length > 0 && ids.every((id) => DOC.getElementById(id)),
  ids.join(' '));

// MEASURED, NOT GUESSED, and the reason this check exists at all: a <filter> inside a
// display:none subtree still resolves, but Chrome computes its flood-color as the initial BLACK.
// The edge then comes out black on a black floor and the whole rule silently does nothing. The
// first version of this fix hid the holder with display:none, the same way games/casino.js hides
// the symbol sprite, and that is exactly what it did.
const fx = declOf('.cuc-fx') || {};
ok('the element holding it is out of the way without being display:none',
  !!DOC.querySelector('.cuc-fx') && fx.display !== 'none' && fx.position === 'absolute',
  JSON.stringify(fx));

// the edge is a theme colour and theme colours are tokens here, so a reader changing --muted
// changes this with it rather than leaving a second grey behind
const flood = declOf('#cucInkFlood') || {};
ok('and its colour is one of this file’s tokens rather than a new grey',
  /^var\(--[a-z-]+\)$/.test(flood['flood-color'] || ''), flood['flood-color']);

// ---------------------------------------------------------------------------------------------
// 2b. the crab's axis: one ladder, and no limit anywhere near it
// ---------------------------------------------------------------------------------------------
// A source-shape check, like the freshness writer below, and for the same reason: nothing here
// renders a page, and two of the three things below are properties of the SOURCE rather than of
// any one rendering.
//
// WHAT THIS IS FOR NOW (2026-11-24). The crab used to be measured against a limit, and the whole
// of the change is that it is measured against WORK instead: `drive`, which is the last hour of
// replies priced and decayed (drive.js), and nothing else. The limits all stayed exactly where
// they were, which means the only thing keeping the two apart is that nobody wires them back
// together. That is not a thing a rendering can check, so it is checked here, on the source: the
// functions that decide which crab is drawn may not mention a limit at all.
const CLIENT0 = fs.readFileSync(path.join(ROOT, 'webview.js'), 'utf8');
// the body of a top-level function in webview.js's one IIFE: two-space indent, so the closing
// brace is the first line that is exactly '  }'
const bodyOf = (name) => {
  const re = new RegExp('function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n  \\}');
  const m = re.exec(CLIENT0);
  return m && m[0];
};
// the threshold is counted off this reader's own transcripts (docs/shop-spec.md, section 5-2), so a
// second copy of it is a second answer to "is anything being answered at all"
ok('the quiet threshold is defined once and read once',
  (CLIENT0.match(/QUIET_MS/g) || []).length === 2, (CLIENT0.match(/QUIET_MS/g) || []).length + ' mention(s)');
// NO LIMIT REACHES THE CRAB. Every function on the path from a push to a drawing, each read whole:
// a limit named in any of them is the old two-axis product coming back. `paintMascot` is on the
// list because it is where the last one was found (it decided whether the crab had been drawn yet
// from whether a usage reading had arrived, which is what made the crab wait on the network)
const AXIS_FNS = ['mascotState', 'driveStep', 'mascotQuiet', 'mascotArt', 'paintMascot'];
for (const name of AXIS_FNS) {
  const body = bodyOf(name);
  const found = body && (body.match(/\bfh\b|\bsd\b|used_percentage/g) || []);
  ok(name + ' decides the crab without reading a limit',
    !!body && found.length === 0, body ? 'it reads ' + (found || []).join(' ') : name + ' not found');
}
// ...and the one place a rung is turned into a reading, for the same reason: `drive` and the clock
// are the only two inputs the crab has
const state = bodyOf('mascotState');
ok('and the rung is picked by the drive and the clock, which are the only two inputs it has',
  !!state && /\bdrive\b/.test(state) && /mascotQuiet/.test(state), state || 'mascotState not found');
// the ladder is FIVE RUNGS WITH ONE DRAWING EACH, not four steps with two columns. The second
// column was the activity axis, and it is the bottom rung now
const art = /var MASCOT_ART = \{[\s\S]*?\n  \};/.exec(CLIENT0);
const RUNGS = { quiet: 'float', typing: 'coding', work: 'snowball', burn: 'dozing', spent: 'stunned' };
ok('the fallback table is five rungs, each with one drawing',
  !!art && Object.keys(RUNGS).every((k) => new RegExp('\\b' + k + ": '" + RUNGS[k] + "'").test(art[0]))
  && !/busy:|quiet: \{/.test(art[0]), art ? art[0].replace(/\s+/g, ' ') : 'MASCOT_ART not found');
// AND THOSE FIVE NAMES ARE THE SHOP'S FIVE SCENES, which is what makes the map between them the
// identity and is the whole reason the second table could go. A sixth scene, or a renamed one,
// has to fail here rather than silently stop reaching a rung (webview.js, mascotArt)
const SHOP_SLOTS = require(path.join(ROOT, 'shop.js')).SLOTS;
ok('and they are the shop’s own scenes, in the same order, with the same free drawings',
  SHOP_SLOTS.map((s) => s.id).join(' ') === Object.keys(RUNGS).join(' ')
  && SHOP_SLOTS.every((s) => s.free === RUNGS[s.id]),
  SHOP_SLOTS.map((s) => s.id + '=' + s.free).join(' '));

// ---------------------------------------------------------------------------------------------
// 2c. the crossroads: one box, three drawings, one height
// ---------------------------------------------------------------------------------------------
// The doors used to give each picture the whole column and let its own ratio decide its height, so
// the shop stood 21.5px taller than the dealer and both ran wall to wall. Now the box is the column
// at a fixed ratio and each drawing is fitted into it, which makes the heights equal and turns the
// width each one does not need into air (docs/shop-spec.md, section 2-2).
//
// THAT ONLY HOLDS WHILE EVERY DRAWING IS NARROWER THAN THE BOX. A hero wider than the box ratio
// binds on width instead, comes out shorter than its neighbours and the set stops reading as a set.
// The user redraws these pictures, so the condition is checked against the files themselves rather
// than written down: a hero with a wider canvas fails here, not on screen. The box came down from
// 2/1 to 1.7/1 when the third door arrived (section 2-7), which tightened this by 11%: the widest
// drawing is 1.601 and the box is 1.7.
//
// AND THE RATIO WAS NEVER THE WHOLE CONDITION, which is what 1.45.0 cost. `contain` fits the
// CANVAS, so a drawing that does not fill its own file is shrunk by the margin before the box has
// any say: hero-mine was 457x286 of ink on a 646x446 canvas and painted 46.2px tall beside two
// heroes painting 72. Every ratio above was correct the whole time and the set still read as two
// small doors and two large ones. So the files are checked for their margin as well, and at
// alpha 8 rather than at any alpha at all: these drawings carry a ring of alpha 1..7 out to the
// canvas edge, which is invisible on screen and answers "no margin" to a test that looks for a
// fully transparent one (test/apng.js, `still`).
//
// THE LIST OF THEM IS THE PAGE'S OWN, so a fourth door is covered the day it is drawn rather than
// the day somebody remembers this file.
//
// AND A DOOR THAT MOVES CARRIES ITS FIRST FRAME (1.60.0, the shop's market stall), in a <picture>
// whose source is chosen on prefers-reduced-motion. Both files are read off the page and both are
// held to everything above, so the door a reader without motion sees is the same size as the others.
const crArt = declOf('.cr-art') || {};
const crImg = declOf('.cr-art img') || {};
const boxRatio = (() => {
  const m = /^\s*(\d+(?:\.\d+)?)\s*(?:\/\s*(\d+(?:\.\d+)?))?\s*$/.exec(crArt['aspect-ratio'] || '');
  return m ? parseFloat(m[1]) / (m[2] ? parseFloat(m[2]) : 1) : null;
})();
// Read off the page rather than listed: every door's drawing, in the order they stand in, and the
// still beside the one that moves
const DOOR_ART = [...PAGE.matchAll(/<span class="cr-art">(?:<picture><source media="([^"]*)" srcset="([^"]+)"\/>)?<img src="([^"]+)"/g)]
  .map((m) => ({ media: m[1] || null, still: m[2] || null, art: m[3] }));
const HEROES = DOOR_ART.map((d) => d.art).concat(DOOR_ART.filter((d) => d.still).map((d) => d.still));
const heroRatios = HEROES.map((f) => { const s = pngSize(f); return s.w / s.h; });
ok('the crossroads art sits in a box of its own with a fixed ratio',
  boxRatio > 0 && crArt.width === '100%', 'aspect-ratio ' + crArt['aspect-ratio'] + ', width ' + crArt.width);
ok('and the box has a ceiling, so a wider sidebar stops feeding the pictures',
  /^\d+(\.\d+)?px$/.test(crArt['max-height'] || ''), crArt['max-height']);
ok('the drawings fill that box rather than their column, fitted whole and stood on its floor',
  crImg.width === '100%' && crImg.height === '100%' && crImg['object-fit'] === 'contain'
  && /bottom/.test(crImg['object-position'] || ''),
  [crImg.width, crImg.height, crImg['object-fit'], crImg['object-position']].join(' / '));
ok('there is a drawing on every door the page draws',
  DOOR_ART.length === (PAGE.match(/<span class="cr-art">/g) || []).length && DOOR_ART.length >= 4,
  HEROES.join(', '));
// THE MOVING DOOR. Its picture is an animation that loops, its still is one frame of the same
// canvas, and the browser is told to swap them on the reader's own motion setting and nothing else
const moving = DOOR_ART.filter((d) => d.still);
ok('the shop\'s door moves, and keeps a still frame for a reader who asked for less motion',
  moving.length === 1 && moving[0].media === '(prefers-reduced-motion: reduce)'
  && /hero-stall\.png$/.test(moving[0].art) && /hero-stall-still\.png$/.test(moving[0].still),
  JSON.stringify(moving));
ok('and the moving one loops for ever while the still is one frame of the same canvas',
  moving.every((d) => {
    const r = apng.read(path.join(ROOT, d.art));
    const st = fs.readFileSync(path.join(ROOT, d.still));
    const a = pngSize(d.art), b = pngSize(d.still);
    return r.frames >= 2 && r.drawn === r.frames && r.plays === 0
      && st.indexOf('acTL') < 0 && a.w === b.w && a.h === b.h;
  }),
  moving.map((d) => d.art + ' ' + JSON.stringify(pngSize(d.art)) + ' / ' + d.still + ' ' + JSON.stringify(pngSize(d.still))).join(', '));
ok('every hero is narrower than the box, which is what makes them come out the same height',
  boxRatio > 0 && heroRatios.every((r) => r < boxRatio),
  HEROES.map((f, i) => f + ' ' + heroRatios[i].toFixed(3)).join(', ') + ' vs box ' + boxRatio);
// ...and that the height they come out at is the DRAWING's. A margin inside the file is a margin
// inside the box, and the box cannot see it
const heroFill = HEROES.map((f) => {
  const s = apng.still(path.join(ROOT, f));
  return { f, w: s.inkW / s.w, h: s.inkH / s.h, say: f + ' ' + s.inkW + 'x' + s.inkH + ' of ' + s.w + 'x' + s.h };
});
ok('and every hero fills its own canvas, so the box fits the drawing and not a margin round it',
  heroFill.every((p) => p.w > 0.99 && p.h > 0.99),
  heroFill.map((p) => p.say + ' (' + (p.h * 100).toFixed(1) + '% tall)').join(', '));
// ...AND NO HERO STANDS ON AN OPAQUE GROUND (1.60.2). The market stall came on opaque black and
// shipped that way in 1.60.0, which drew a black box round it on the card; the owner asked for it
// gone (2026-12-30) and the black was keyed out. The check above reads alpha, so a door that came
// back opaque would pass it with a full canvas of black: this is the one that catches that. A
// corner is where a ground shows first, and every hero's four are fully transparent
const opaqueGround = HEROES.filter((f) => {
  const s = apng.still(path.join(ROOT, f));
  return [[0, 0], [s.w - 1, 0], [0, s.h - 1], [s.w - 1, s.h - 1]]
    .some(([x, y]) => s.px[(y * s.w + x) * 4 + 3] !== 0);
});
ok('and no hero is drawn on an opaque ground: every corner of every door is transparent',
  opaqueGround.length === 0, opaqueGround.join(', ') || HEROES.length + ' heroes');
// the heroes are smooth-scaled and the pixel art is not: these two carry 1px outlines and
// dithering rather than a pixel grid, and nearest-neighbour at this scale drops most of them
ok('and the crossroads art is scaled smoothly, unlike the mascot and the tiles',
  !crImg['image-rendering'] && img['image-rendering'] === 'pixelated',
  'hero ' + crImg['image-rendering'] + ', mascot ' + img['image-rendering']);

// ---------------------------------------------------------------------------------------------
// 3. the cut between two states
// ---------------------------------------------------------------------------------------------
const beat = declOf('.sparkle.beat') || {};
const kfBody = (blocks(CSS, '@keyframes mascotBeat')[0] || '');
ok('a state change has an animation to play', !!kfBody && /mascotBeat/.test(beat.animation || ''), beat.animation);
ok('it moves the sprite and nothing else',
  /transform\s*:/.test(kfBody) && !/(opacity|filter|blur)/.test(kfBody + (beat.animation || '')), kfBody.replace(/\s+/g, ' '));
ok('it only ever translates on one axis', !!kfBody && !/translate[XZ3]|scale|rotate/.test(kfBody), kfBody.replace(/\s+/g, ' '));
const offsets = (kfBody.match(/translateY\(\s*(-?[\d.]+)px/g) || []).map((s) => parseFloat(s.replace(/[^-\d.]/g, '')));
ok('and in whole pixels, because this is pixel art',
  offsets.length > 0 && offsets.every((v) => Number.isInteger(v)), offsets.join(','));
ok('the beat is one beat long, not a slide', /(^|\s)(\.16s|160ms)(\s|$)/.test(beat.animation || ''), beat.animation);
ok('it is stepped rather than eased', /steps\(/.test(beat.animation || ''), beat.animation);
ok('and a reader who asked for less motion gets none',
  blocks(CSS, '@media (prefers-reduced-motion').some((b) => /\.sparkle\.beat\s*\{[^}]*animation\s*:\s*none/.test(b)));

// ---------------------------------------------------------------------------------------------
// 4. a narrow sidebar: what goes and what stays
// ---------------------------------------------------------------------------------------------
// A section's NAME is how a reader knows which block they are looking at, so it is the last thing
// to drop. `.it` is the heading group (glyph plus name) in both headers, `.ws-title` the room's name.
const narrowHides = RULES
  .filter((r) => /body\.narrow/.test(r.sel) && /display\s*:\s*none/.test(r.body))
  .flatMap((r) => groups(r.sel))
  .filter((g) => /body\.narrow/.test(g));
const hidesAName = narrowHides.filter((g) => {
  const last = lastCompound(g);
  return last === '.ws-title' || (last === '.it' && /\.ws-head|\.crew-head|\.ihead/.test(g));
});
ok('a narrow panel keeps each section its name', hidesAName.length === 0, hidesAName.join(' | '));
ok('and drops the agent count instead, which the roster below it already is',
  narrowHides.some((g) => /\.crew-head/.test(g) && lastCompound(g) === '.upd'), narrowHides.join(' | '));
ok('and at the narrowest width the picker drops its label, not the heading',
  RULES.some((r) => /body\.narrow/.test(r.sel) && /\.ws-map span/.test(r.sel) && /display\s*:\s*none/.test(r.body)));
// The same rule one notch wider, where there is no body.narrow to help: at a 232px sidebar the
// room header's three children want 173px of 158, and whichever of them can shrink is the one that
// loses letters. The section's name may not be it.
const shrink = (v) => { const p = String(v || '').trim().split(/\s+/); return p.length >= 2 ? parseFloat(p[1]) : null; };
const mapDecl = declOf('.ws-map') || {};
for (const head of ['.ws-head .it', '.ihead.crew-head .it']) {
  const flex = (declOf(head) || {}).flex;
  ok('the section name cannot be squeezed in ' + head, shrink(flex) === 0, String(flex));
}
ok('and the room picker is the one that gives way',
  shrink(mapDecl.flex) >= 1 && mapDecl['min-width'] === '0', mapDecl.flex + ' / min-width ' + mapDecl['min-width']);

// ---------------------------------------------------------------------------------------------
// 5. the session has one showing
// ---------------------------------------------------------------------------------------------
const id = (s) => DOC.getElementById(s);
ok('the Session bar is not in the page', !id('pm_session') && !id('s_pct') && !id('s_fill'));
ok('three bars are left in the meters column', DOC.querySelectorAll('#panelUsage .mbar').length === 3,
  String(DOC.querySelectorAll('#panelUsage .mbar').length));
ok('the ring is still there', !!id('ringArc') && !!id('ringPct'));
ok('and the window’s time left went with it, not away', !!id('s_sub') && id('pm_ring').contains(id('s_sub')));
// one reading, one switch: a second checkbox for the same block is a question nobody can answer
const keys = [...DOC.querySelectorAll('.pmk')].map((c) => c.getAttribute('data-k'));
ok('the settings sheet offers one switch for the session', keys.filter((k) => k === 'session' || k === 'ring').join(',') === 'session', keys.join(','));
ok('and every switch it offers is a declared setting value',
  keys.every((k) => (require(path.join(ROOT, 'package.json')).contributes.configuration.properties['claudeUsage.panel.hidden'].items.enum).indexOf(k) >= 0),
  keys.join(','));

// ---------------------------------------------------------------------------------------------
// 5b. A STATE MAY HIDE A FIGURE. IT MAY NOT KEEP A CONTROL.
// ---------------------------------------------------------------------------------------------
// The account with no five-hour window hides the Weekly bar, because the ring draws the week and
// the same figure may not be on the screen twice. What was inside that bar is #wkMore, and #wkMore
// is the ONLY entrance to the weekly sheet: no command contributes it and nothing else opens it
// except a one-off dialog after sharing is turned on. So hiding the bar took the sheet off that
// account altogether, which is a function lost to a rule about a duplicate number.
//
// What is gated here is the shape that made it possible, because the fix itself is a move the
// script makes and the webview page is what proves it (test/webview/games/_usage.js): one hidden
// region, the controls that are in it, and a mover that puts them somewhere visible. A SECOND
// region joining that rule changes the count and brings whoever added it back to this comment.
const noSessionHides = RULES
  .filter((r) => !r.at && /body\.no-session/.test(r.sel) && /display\s*:\s*none/.test(r.body))
  .flatMap((r) => groups(r.sel));
ok('the no-session state hides no region at all',
  noSessionHides.length === 0, noSessionHides.join(' | '));
const FOCUSABLE = ['button', 'a', 'input', 'select', 'textarea'];
const buried = FOCUSABLE.flatMap((t) => DOC.getElementById('pm_weekly').querySelectorAll(t));
ok('the weekly bar holds the only opener of the weekly sheet, which is why it may not be hidden',
  buried.length === 1 && buried[0].id === 'wkMore' && DOC.querySelectorAll('.wk-more').length === 1,
  buried.map((e) => e.localName + '#' + e.id).join(' ') + ', ' + DOC.querySelectorAll('.wk-more').length + ' in the page');
// The button has ONE seat. It had two for a release: the bar was hidden on an account with no
// five-hour window and the script moved #wkMore under the ring to keep the sheet reachable. The
// bar came back (the owner read the missing row as a broken panel, twice), so the mover is gone
// and this is what keeps it gone: a control whose address depends on the account shape is a
// control the reader has to learn twice, and the id that carries the listener can only be in one
// place at a time.
ok('and the script does not move it: one control, one seat',
  !/wkMoreSeat/.test(CLIENT0) && !/_wkHome/.test(CLIENT0) && !/\.wk-more\.on-ring/.test(CSS),
  'a second seat came back');

// ---------------------------------------------------------------------------------------------
// 6. the header: a row of controls, and a crab that cannot move
// ---------------------------------------------------------------------------------------------
// It used to open with a logo and "Claude Usage" at 16px/700, the largest text on the panel,
// directly under the VS Code view header that already says Claude Usage, and the first thing to be
// cut off at the 250px sidebar the panels are specified to survive. What is left is the three
// things that are not the product's name (docs/header-fold-spec.md, 2-2).
// the comments are stripped first, for the same reason the stylesheet's are at the top of this
// file: a comment explaining what the panel no longer prints is carried into the served page
const MARKUP = PAGE.replace(/<!--[\s\S]*?-->/g, ' ');
ok('the panel does not print the product’s name under the view header that already does',
  !DOC.querySelector('.t1') && MARKUP.indexOf('Claude Usage') < 0);
const brand = DOC.querySelector('.brand');
const headKids = DOC.querySelector('.head').childNodes.filter((n) => n.nodeType === 1);
ok('the crab leads the header, where nothing that comes and goes can push it',
  !!brand && brand.childNodes.filter((n) => n.nodeType === 1)[0] === DOC.querySelector('.mascot')
  && headKids[0] === brand);
// WHY THAT IS THE FIX AND NOT A MEASUREMENT: the chevron exists on the Usage tab and not on the
// others, so while the crab sat after it in .hactions, switching tabs moved the crab by the
// chevron's width plus a gap. On the left of the row it cannot be reached by that at all.
ok('and it is not in the actions group, which is the half of the row that changes per tab',
  !DOC.querySelector('.hactions .mascot') && !!DOC.querySelector('.hactions .toggle'));
ok('the second header crab is gone, element and rules',
  !DOC.querySelector('.sparkle-hd') && !/sparkle-hd/.test(CSS));

// The header's height is the crab's now, so the drawing's own ratio would decide how tall the
// whole panel is: a squarer drawing would push everything below it down, speech bubble included.
// Same derivation as the big mascot above: a box with a length for a height renders one height for
// every picture, and height:auto renders the picture's own.
// THE DRAWING IS crab-winter.png AND IT IS ALL BUT SQUARE (264x262, 1.46.0), which is what the
// second check below is for. `contain` crops nothing ever, so what it really asks is whether the
// box is tall enough for the picture to be fitted by its WIDTH: the header reserves 44px across
// for the crab, the crab's body is 92.4% of that width, and a box too short for 44/ratio fits the
// picture by height instead and hands the body back smaller than the header asked for.
const mas = declOf('.mascot') || {};
const masImg = declOf('.mascot img') || {};
function headCrabHeight(size) {
  const px = (v) => (v && /^[\d.]+px$/.test(v) ? parseFloat(v) : null);
  const boxH = px(mas.height);
  if (masImg.height === '100%') return boxH;
  if (px(masImg.height) != null) return px(masImg.height);
  const w = px(masImg.width);
  return w == null ? null : w / (size.w / size.h);
}
const crab = pngSize('crab-winter.png');
const square = { w: 200, h: 200 };
ok('the header crab stands in a box, so its drawing cannot set the header’s height',
  headCrabHeight(crab) != null && headCrabHeight(crab) === headCrabHeight(square),
  'crab-winter.png ' + headCrabHeight(crab) + ', a square drawing ' + headCrabHeight(square));
ok('and the box is tall enough that today’s drawing fills the 44px it reserves',
  parseFloat(mas.height) >= parseFloat(masImg.width) / (crab.w / crab.h),
  'box ' + mas.height + ', drawing ' + (parseFloat(masImg.width) / (crab.w / crab.h)).toFixed(2) + 'px tall');
ok('it is fitted whole and stands on the box’s floor, like the big one',
  masImg['object-fit'] === 'contain' && /bottom/.test(masImg['object-position'] || ''),
  masImg['object-fit'] + ' / ' + masImg['object-position']);
// a mark that disappears on two tabs out of three is not a mark (header-fold-spec, 3-4)
const hides = (name) => RULES
  .filter((r) => /display\s*:\s*none/.test(r.body))
  .flatMap((r) => groups(r.sel))
  .filter((g) => lastCompound(g) === name);
ok('nothing hides the crab: not a tab, not compact', hides('.mascot').length === 0, hides('.mascot').join(' | '));

// ---------------------------------------------------------------------------------------------
// 7. folding: the frame goes, the content stays
// ---------------------------------------------------------------------------------------------
// Folded, this panel was more frame than content: 153px of bars inside 165px of card padding,
// section header, tabs, borders, and 27px of a box that was not on screen at all, because the
// ring column lost its WIDTH and kept its 180px of height (header-fold-spec, 4-2).
const ringbox = declOf('.ringbox') || {};
const ringboxC = declOf('.compact .ringbox') || {};
ok('folded, the ring column gives up its height and not just its width',
  parseFloat(ringboxC['max-height']) === 0 && parseFloat(ringboxC['max-width']) === 0,
  JSON.stringify(ringboxC));
ok('and it has a height to animate down from, so the fold is still one movement',
  parseFloat(ringbox['max-height']) > 0 && /max-height/.test(ringbox.transition || ''),
  ringbox['max-height'] + ' / ' + ringbox.transition);
const innerC = declOf('.compact .inner') || {};
ok('a box around one block is not a box: folded, the inner frame is gone',
  parseFloat(innerC.padding) === 0 && parseFloat(innerC['border-width']) === 0
  && innerC.background === 'transparent', JSON.stringify(innerC));
ok('and the border is animated rather than snapped away',
  (declOf('.card,.inner') || {}).transition && /border-width/.test(declOf('.card,.inner').transition),
  (declOf('.card,.inner') || {}).transition);
// 4, 6, 8, 10, 12, 14 (docs/game-panels.md, section 2). A fold may use a smaller one of those; it
// may not invent a number
const SPACING = [4, 6, 8, 10, 12, 14];
const cardC = declOf('.compact .card') || {};
// EACH SIDE OF IT, because the card's padding stopped being one number on 2026-11-26: the top is
// 30 and the other three are 14, and the 16px of difference is the band a panel theme's frame
// spills into from the two top corners (styles.js, and docs/panel-themes/spec.md 5-1). So the
// check is per side: every side is one of the panel's own spacings or one of them plus that band,
// and every side of the folded card is smaller than the same side of the open one.
const sides = (v) => {
  const n = String(v || '').trim().split(/\s+/).map(parseFloat);
  return n.length === 1 ? [n[0], n[0], n[0], n[0]]
    : n.length === 2 ? [n[0], n[1], n[0], n[1]]
    : n.length === 3 ? [n[0], n[1], n[2], n[1]] : n;
};
const BAND = 16;
const padOpen = sides((declOf('.card') || {}).padding), padFold = sides(cardC.padding);
const spaced = (x) => SPACING.indexOf(x) >= 0 || SPACING.indexOf(x - BAND) >= 0;
ok('the card padding is the panel own spacings, plus the frame band at the top',
  padOpen.length === 4 && padOpen.every(spaced) && padOpen[0] - padOpen[2] === BAND,
  padOpen.join(' '));
ok('the folded card padding is one of them too, and smaller on every side',
  padFold.length === 4 && padFold.every(spaced) && padFold.every((v, k) => v < padOpen[k]),
  padFold.join(' ') + ' vs ' + padOpen.join(' '));
// WHAT FOLDING MAY NOT TAKE: the way into the games. #hdCredits is the only door to five of them
// and one press of the chevron used to shut it (header-fold-spec, 2-4)
const compactHides = RULES
  .filter((r) => /\.compact/.test(r.sel) && (/display\s*:\s*none/.test(r.body) || /max-height\s*:\s*0/.test(r.body)))
  .flatMap((r) => groups(r.sel))
  .filter((g) => /\.compact/.test(g));
const shutsTheDoor = compactHides.filter((g) => ['.ttl', '.t2', '#hdCredits', '.cc'].indexOf(lastCompound(g)) >= 0);
ok('folding does not shut the only door into the games', shutsTheDoor.length === 0, shutsTheDoor.join(' | '));
// nor the one notice on this tab that the numbers it is drawing have gone old: a folded panel is
// drawing the same readings, so folding may not be a way to lose the warning about them
const hidesFreshness = compactHides.filter((g) => ['#uhead', '.upd', '#upd', '.ihead'].indexOf(lastCompound(g)) >= 0);
ok('and it does not hide the notice that the readings are old', hidesFreshness.length === 0, hidesFreshness.join(' | '));
// FOLDING HAS TO MAKE THE CARD SMALLER (1.60.3). The card's full-height pin matches the free
// theme's id too, so it was on for everyone, and the folded card stayed 1292px tall at a 300px
// sidebar, exactly what it was open. The owner pressed the chevron, saw nothing shrink, and lost
// the big crab under a fold they did not know was on. The pin has to step aside while folded.
const pins = RULES.filter((r) => !r.at && /min-height\s*:\s*calc\(\s*100vh/.test(r.body))
  .flatMap((r) => groups(r.sel)).filter((g) => /\.card$/.test(g));
ok('folded, nothing pins the card to the sidebar height',
  pins.length > 0 && pins.every((g) => /:not\(\.compact\)/.test(g)), pins.join(' | ') || '(no pin found)');
// ...and what a folded tab holds is the bars. The two charts (1.56.0) were left standing under a
// fold that predates them, 213px of it; the lines under the bars go too, but not the WALL row,
// which only appears when the limit will run out before it resets
const foldHidden = RULES.filter((r) => !r.at && /display\s*:\s*none/.test(r.body))
  .flatMap((r) => groups(r.sel)).filter((g) => /\.compact/.test(g));
ok('folded, the charts go', foldHidden.indexOf('.compact #pm_bars') >= 0, foldHidden.join(' | '));
ok('and the lines under the bars go, except the one that warns the limit will run out first',
  foldHidden.indexOf('.compact .msub:not(.wall)') >= 0 && !foldHidden.some((g) => /\.wall/.test(lastCompound(g)) && !/:not\(\.wall\)/.test(g)),
  foldHidden.join(' | '));

// ---------------------------------------------------------------------------------------------
// 8. the freshness row: nothing to say, nothing on the screen
// ---------------------------------------------------------------------------------------------
// The Usage tab's section header said "Usage summary" over the tab called Usage, and beside it
// "Updated now", which was written by whichever of three writers ran last. What is left is one
// line about one thing (how old the usage endpoint's answer is), and it is on the screen only when
// that answer is old or has not arrived (docs/header-fold-spec.md, and webview.js renderFreshness).
ok('the Usage tab no longer heads itself with its own name',
  !DOC.querySelector('#panelUsage .it') && MARKUP.indexOf('Usage summary') < 0);
ok('and the class the other tabs head their sections with is left alone',
  !!DOC.querySelector('#panelAgents .ihead .it') && !!DOC.querySelector('#panelAgents .crew-head'));
const uhead = declOf('#uhead') || {};
ok('an empty freshness row takes no space, rather than holding its margin open',
  uhead.display === 'none', JSON.stringify(uhead));
// ONE state that is worth a row, and no second selector: a rule that showed it unconditionally
// would be the old "Updated now" back again, and a rule keyed on anything but `loading` would be
// the age the reader asked twice to be rid of (webview.js, renderFreshness, 2026-12-02)
const showsRow = RULES.filter((r) => !r.at && /#uhead/.test(r.sel) && /display\s*:\s*flex/.test(r.body))
  .flatMap((r) => groups(r.sel));
ok('and it appears for one state only, a condition on the row itself',
  showsRow.length === 1 && /#uhead\.loading$/.test(showsRow[0]), showsRow.join(' | '));
// the pulsing dot means "live", which is what the one remaining state is: a call still out
const dotOn = RULES.filter((r) => !r.at && /#uhead.*\.d$/.test(r.sel) && !/display\s*:\s*none/.test(r.body))
  .flatMap((r) => groups(r.sel));
ok('the live dot shows in the loading state only',
  (declOf('#uhead .d') || {}).display === 'none' && dotOn.length === 1 && /loading/.test(dotOn[0]),
  dotOn.join(' | '));

// ONE WRITER, read off the client script.
//
// This is a source-shape check and it says so: the field had THREE writers (render(), a 30s
// interval, and the 1s tick), and the last of them wrote the age of the PANEL'S PUSH over the
// other two. Since a push happens every ten seconds whatever the endpoint is doing, the field
// read "now" almost always, so a reading that had not moved in an hour called itself current.
// It cannot be checked by driving the page, because the webview harness stubs setInterval and
// therefore never runs the tick at all. So what is checked is the shape that made it possible:
// one place that touches the element, and `refreshedAt` (the push's own clock) not being in it.
const CLIENT = fs.readFileSync(path.join(ROOT, 'webview.js'), 'utf8');
const updWriters = (CLIENT.match(/el\('upd'\)/g) || []).length;
ok('one function writes the freshness field, not three', updWriters === 1, updWriters + ' place(s) touch #upd');
const fresh = /function renderFreshness\(d\) \{[\s\S]*?\n  \}/.exec(CLIENT);
ok('and it reads no clock at all, so no redraw can make a reading look young',
  !!fresh && !/refreshedAt|usageAt|Date\.now/.test(fresh[0]),
  fresh ? fresh[0].replace(/\s+/g, ' ').slice(0, 120) : 'renderFreshness not found');

// WHAT THE SCRIPT HIDES HAS TO BE ABLE TO HIDE.
//
// `el('x').hidden = true` asks for the browser's own rule, `[hidden]{display:none}`, and that rule
// is the weakest one on the page: ANY rule in this stylesheet that gives the same element a display
// beats it. The script is then right and the stylesheet overrules it, silently.
//
// Shipped in 1.43.0 and found by a reader: `.sh-try img` and `.th-chip` both carry `display:block`,
// so neither half of the shop's aimed block could be hidden. A theme's row showed its chip AND the
// drawing's <img> with nothing in its src, which the browser draws as a broken-image box: two
// pictures in a block that holds one, and one of them broken.
//
// THE WEBVIEW HARNESS CANNOT SEE THIS. minidom has no cascade, so `.hidden = true` is true there
// and the element counts as hidden whatever the stylesheet says; the shop's own suite asserts
// exactly that and passed throughout. So it is read here, off the two files, like everything else
// in this suite. It undercounts on purpose: only elements hidden through `el('<id>')` are
// collected, a selector carrying a pseudo-class or an unread attribute is skipped rather than
// guessed at, and the markup is matched on its LAST compound, which is the part that must fit.
const SRC = PAGE + '\n' + CLIENT;   // the host's page, and the markup the script builds itself
const hiddenIds = [...new Set((CLIENT.match(/el\('([A-Za-z0-9_]+)'\)\.hidden\s*=/g) || [])
  .map((s) => /el\('([A-Za-z0-9_]+)'\)/.exec(s)[1]))];
// The element as it is written, wherever it is written: the host page for what html.js renders,
// the client for the panels it builds on first open (the shop is one of those, so DOC has no #shArt)
function written(id) {
  const m = new RegExp('<([a-z]+)([^>]*\\bid="' + id + '"[^>]*)>', 'i').exec(SRC);
  if (!m) return null;
  const cls = /class="([^"]*)"/.exec(m[2]);
  return { tag: m[1].toLowerCase(), cls: cls ? cls[1].split(/\s+/).filter(Boolean) : [] };
}
// Does this selector's last compound fit that element? Anything it cannot read says no, which
// leaves the rule out of the count rather than inventing a match for it
function fits(group, el, id) {
  const last = lastCompound(group);
  if (/[:()>~+*]/.test(last)) return false;
  const tag = (/^[a-z][a-z0-9]*/.exec(last) || [''])[0];
  if (tag && tag !== el.tag) return false;
  if ((last.match(/#[A-Za-z0-9_-]+/g) || []).some((s) => s.slice(1) !== id)) return false;
  if ((last.match(/\.[A-Za-z0-9_-]+/g) || []).some((s) => el.cls.indexOf(s.slice(1)) < 0)) return false;
  return (last.match(/\[[^\]]+\]/g) || []).every((a) => a === '[hidden]');
}
const cannotHide = [];
for (const id of hiddenIds) {
  const el = written(id);
  if (!el) continue;
  let shows = null, escape = false;
  for (const r of RULES) {
    if (r.at) continue;
    const display = decls(r.body).display;
    if (!display) continue;
    for (const g of groups(r.sel)) {
      if (!fits(g, el, id)) continue;
      if (/\[hidden\]/.test(lastCompound(g))) { if (display === 'none') escape = true; }
      else if (display !== 'none' && !shows) shows = g + ' -> display:' + display;
    }
  }
  if (shows && !escape) cannotHide.push('#' + id + '  ' + shows);
}
ok('every element the script hides is one the stylesheet lets hide',
  cannotHide.length === 0, cannotHide.join('  |  ') || hiddenIds.length + ' element(s) read');

// ---------------------------------------------------------------------------------------------
// 9. the empty band under a themed card, and who is allowed to fill it
// ---------------------------------------------------------------------------------------------
// WHAT THE BAND IS. The card is stretched to the sidebar while a theme is worn and nothing inside
// it stretches, so the difference is a flat painted strip. It is the viewport less the card's own
// content height less the 21px the min-height gives back, and the content height moves with the
// WIDTH because the reading box does. Probed at dpr 1, forest, Usage: vh - 585 at a 170px sidebar,
// vh - 549 at 232 and 250, vh - 524 at 294, vh - 511 at 351 and 500. Before the crab moved out of
// the reading box it was vh - 456 at 294, which is 352px of an 808px sidebar -- the band this was
// opened for. THIS SUITE CANNOT RECOMPUTE THOSE: it has no layout, so the reading box's height is
// not available to it (see this file's header). The command that does is
//   node tools/shoot-panels.mjs --only usage --panel-theme forest --width 294 --probe '.card,.inner'
// What IS checkable here is the MECHANISM, and it is the half that broke in review: the drop has to
// stay opt-in and the two halves of it have to stay paired.
const mascotRule = declOf('#pm_mascot') || {};
ok('the crab claims the band through a property a theme has to set, not unconditionally',
  /var\(\s*--mascot-drop\s*,\s*0px\s*\)/.test(mascotRule['margin-top'] || ''),
  'margin-top: ' + (mascotRule['margin-top'] || '(none)'));
// WHY OPT-IN IS NOT A PREFERENCE. A crab that goes down has to land on something, and the ground
// belongs to the theme. The attribute is NOT the test for that: the free theme has an id of its own
// and the host resolves it like any other, so every reader carries the attribute and a rule written
// against it being non-empty drops the crab onto the floor of a blank card for everyone who has
// bought nothing. That is the misread this release already made once.
ok('the crab stands on the theme ground at an offset the theme sets',
  /var\(\s*--mascot-foot\s*,\s*0px\s*\)/.test(mascotRule['margin-bottom'] || ''),
  'margin-bottom: ' + (mascotRule['margin-bottom'] || '(none)'));
// ...AND NEITHER HALF IS ANY USE ALONE. A theme that asks for the drop without giving a foot stands
// its crab on the card's floor under its own grass; one that gives a foot without asking for the
// drop has written a value nothing reads. Checked against every theme the register lists.
const themeReg = require(path.join(ROOT, 'themes/registry.js'));
const halves = themeReg.THEMES.map((t) => ({
  id: t.id,
  drop: /--mascot-drop\s*:/.test(t.css || ''),
  foot: /--mascot-foot\s*:/.test(t.css || '')
})).filter((t) => t.drop !== t.foot);
ok('no theme asks for the drop without a foot, or sets a foot nothing reads',
  halves.length === 0,
  halves.map((t) => t.id + (t.drop ? ' drop but no foot' : ' foot but no drop')).join(' | ')
    || themeReg.THEMES.length + ' theme(s) read');
// AND THE SHELL NEVER NAMES THE WEATHER'S OWNER EITHER. The count of flakes is thinned for a theme
// that brings its own motion, and that too is a property the theme sets and the webview reads off
// the page (webview.js, snowBusy) rather than an attribute test or a list of names.
ok('the flake count is thinned by a class the webview derives, not by the theme attribute',
  RULES.some((r) => /body\.sn-busy/.test(r.sel) && /display:\s*none/.test(r.body))
  && !RULES.some((r) => /\.sn-l/.test(r.sel) && /data-theme/.test(r.sel)),
  (RULES.filter((r) => /\.sn-l/.test(r.sel) && /data-theme/.test(r.sel)).map((r) => r.sel).join(' | ')) || 'no theme-attribute rule reaches the snow');

// VS CODE'S OWN img RULE. The editor puts img{max-width:100%;max-height:100%} in every webview, in a
// layer of its own that any rule here outranks but only by saying so. A picture placed to overflow its
// box (a negative offset) is shrunk into that box unless its rules lift both: the Christmas gift's two
// Claudes shipped that way from 1.59.0 to 1.60.0 and stood tiny and sunk under the snow in every real
// panel, while Chrome, which has no such rule, drew them right. The box's class is looked up in the
// markup, so a lift written on a class the element also carries (.gx-cl beside .gx-merry) counts
const IMG_MARKUP = ['html.js', 'webview.js', 'giftscene.js']
  .concat(fs.readdirSync(path.join(ROOT, 'games')).filter((d) => fs.existsSync(path.join(ROOT, 'games', d, 'panel.js'))).map((d) => path.join('games', d, 'panel.js')))
  .map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
const CLASS_LISTS = [...IMG_MARKUP.matchAll(/class="([^"$]+)"/g), ...IMG_MARKUP.matchAll(/className\s*=\s*'([^']+)'/g)].map((m) => m[1].split(/\s+/));
const OUTSIDE = /(?:^|[\s(,])-\d|calc\(\s*-/;
const overflowing = RULES.filter((r) => !r.at).flatMap((r) => groups(r.sel)
  .filter((g) => /\s\.[\w-]+\s+img$/.test(' ' + g))
  .filter(() => ['left', 'right', 'top', 'bottom'].some((k) => OUTSIDE.test(decls(r.body)[k] || '')))
  .map((g) => g.split(/\s+/).slice(-2)[0].slice(1)));
const unlifted = [...new Set(overflowing)].filter((cls) => {
  const kin = new Set([cls]);
  CLASS_LISTS.filter((l) => l.includes(cls)).forEach((l) => l.forEach((c) => kin.add(c)));
  const d = [...kin].reduce((acc, c) => Object.assign(acc, declOf('.' + c + ' img') || {}), {});
  return d['max-width'] !== 'none' || d['max-height'] !== 'none';
});
ok('a picture placed outside its box lifts the editor\'s img max-width and max-height',
  overflowing.length > 0 && unlifted.length === 0,
  unlifted.length ? unlifted.map((c) => '.' + c + ' img is shrunk into its box by VS Code').join(' | ')
    : overflowing.length ? [...new Set(overflowing)].map((c) => '.' + c).join(', ')
    : 'no picture placed outside its box was read: the gift cast has one, so the selector reading here is out of date');

console.log(fails ? '\n' + fails + ' FAILED' : '\nALL PASS');
process.exit(fails ? 1 : 0);
