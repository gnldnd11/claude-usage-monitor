// The weekly letter's PAGE, as data: the stylesheet and the document letter.js serves.
// node's assert only. Run: node test/letter.test.js
//
// Nothing here renders. test/panel-css.test.js already does this for the sidebar and says why it is
// worth doing: a stylesheet is a value in this product (styles.js and letterstyles.js are template
// literals), so properties of the page it will produce can be read off it without a browser, and
// the ones worth reading are the ones a screenshot would not tell you about.
//
// Four of the five rules below exist because the thing they check has already been got wrong once,
// in this screen or in the sidebar's:
//
//   the cascade      the breakpoint was written at the TOP of the file, above the rule it
//                    overrides. A media query adds no specificity, so the folded layout was still
//                    two columns and the stylesheet read as though it worked. Only a measurement
//                    caught it, and only because one was taken
//   the floor        this product's floor is Chromium 102 (engines.vscode ^1.75.0), which is below
//                    :has(), @property and @container. @container is the natural tool for this
//                    page's one breakpoint and cannot be used
//   the colours      the letter wears a panel theme by being built out of tokens somebody else
//                    painted. One hex in here is one surface a bought theme cannot reach
//   the type         the design allows this page four sizes and the weekly sheet it exists to
//                    relieve renders ten. A fifth size is the thing that turns one into the other
'use strict';
const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const CSS = require(path.join(ROOT, 'letterstyles.js'));
const { renderLetter } = require(path.join(ROOT, 'letter.js'));

const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

// the file as text, for the two rules that are about where something is written rather than about
// what it declares
const SRC = fs.readFileSync(path.join(ROOT, 'letterstyles.js'), 'utf8');
// ...and the stylesheet with its prose taken out, for every rule that is about what it DECLARES.
// The comments name what the file may not use and why (@container is in there twice), so a check
// run over them as well finds every forbidden thing in the explanation of why it is forbidden
const BARE = CSS.replace(/\/\*[\s\S]*?\*\//g, '');

test('the breakpoint is the last thing in the stylesheet', () => {
  const at = BARE.indexOf('@media');
  assert.ok(at > 0, 'there is one');
  assert.equal(BARE.indexOf('@media', at + 1), -1, 'and only one: the fold is one decision');
  // EVERY RULE IT OVERRIDES IS ABOVE IT. This is the whole assertion: a media query carries no
  // extra specificity, so an unconditional rule written below it simply wins
  for (const sel of ['.lt-sheet{', '.lt-cols{']) {
    const i = BARE.indexOf(sel);
    assert.ok(i >= 0, sel + ' is declared');
    assert.ok(i < at, sel + ' is declared above the breakpoint, or the fold does not fold');
  }
  // AND NOTHING AT ALL IS WRITTEN AFTER THE BLOCK, which is what this test's name claims and what
  // `endsWith('}')` did not check: a rule appended below the breakpoint ends in a brace too, so
  // `.lt-cols{grid-template-columns:repeat(2,1fr)}` added at the bottom of the file left this
  // green while the fold had stopped folding (verified by mutation, 2026-12-06). The block's own
  // close is found by counting braces from the at-rule, and what follows it has to be whitespace
  let depth = 0, end = -1;
  for (let i = at; i < BARE.length; i++) {
    if (BARE[i] === '{') depth++;
    else if (BARE[i] === '}' && --depth === 0) { end = i; break; }
  }
  assert.ok(end > at, 'the breakpoint block closes');
  assert.equal(BARE.slice(end + 1).trim(), '', 'and nothing is declared after it');
  assert.ok(/max-width:\s*560px/.test(BARE), 'the fold is where the two 288 columns stop being columns');
});

test('nothing in it is newer than Chromium 102', () => {
  // the four this page would reach for first, and the one it would reach for hardest
  for (const bad of [':has(', '@property', '@container', 'text-wrap:', ':nth-child(-n']) {
    assert.ok(BARE.indexOf(bad) < 0, bad + ' is above the floor this product ships to');
  }
  // the transform longhands (translate: / scale: / rotate: as properties of their own) are
  // Chromium 104. The shorthand is what this product uses everywhere
  assert.ok(!/(^|[;{\s])(translate|scale|rotate)\s*:/.test(BARE), 'no transform longhand');
});

test('it declares no colour of its own', () => {
  // A BOUGHT THEME REACHES THIS PAGE WITHOUT ONE LINE BEING WRITTEN FOR IT, which only holds while
  // every surface here is a token. A hex, an rgb() or a named colour is a surface the theme's own
  // shell-scope override cannot repaint (themes/registry.js)
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(BARE), 'no hex');
  assert.ok(!/\b(rgba?|hsla?|color-mix)\s*\(/.test(BARE), 'no colour function');
  assert.ok(!/:\s*(white|black|red|gray|grey|orange)\b/.test(BARE), 'no named colour');
  // ...and the tokens it does use are the SURFACE ones. BOARD and the felts belong to the casino's
  // tables and are not declared outside them
  const used = Array.from(new Set((BARE.match(/var\(--[a-z-]+/g) || []).map((s) => s.slice(6))));
  const allowed = ['card', 'inner', 'text', 'muted', 'track', 'border', 'iborder', 'shell', 'focus', 'accent'];
  for (const v of used) assert.ok(allowed.indexOf(v) >= 0, '--' + v + ' is not a surface token');
  assert.ok(used.indexOf('card') >= 0 && used.indexOf('text') >= 0, 'the sheet is painted in tokens');
  assert.ok(!/--felt/.test(BARE), 'no felt: this is not a table');
});

test('the type is four sizes and every step between them is a step', () => {
  // BARE AND NOT CSS, which is the rule every other check here keeps: the prose above names these
  // sizes in order to explain them, so a comment that wrote one of them as a declaration would
  // either add a fifth size this file does not render or break the list while nothing had changed
  // on screen. This one read the prose until 2026-12-07
  const sizes = Array.from(new Set((BARE.match(/font-size:\s*([0-9.]+)px/g) || [])
    .map((s) => Number(s.replace(/[^0-9.]/g, ''))))).sort((a, b) => b - a);
  // 44 / 20 / 13 / 10. The 44 is the hero curve's end value and arrived with the curve; the design
  // allows this page four sizes and no more, which is the whole reason it exists as a page
  assert.deepEqual(sizes, [44, 20, 13, 10], 'the sizes on this page');
  const steps = sizes.slice(0, -1).map((v, i) => Math.round((v / sizes[i + 1]) * 100) / 100);
  assert.deepEqual(steps, [2.2, 1.54, 1.3], 'and the steps between them are the design\'s');
  // AND THE STEPS ARE WHAT THE LIST IS FOR. The weekly sheet this screen was built to relieve
  // rendered NINE sizes with SIX of them inside one 1.368x band when this page was written (13 over
  // 9.5, measured), so it read as one undifferentiated size. On 2026-12-07 that sheet was pulled
  // back to the panel's agreed six and four of those still sit inside one 1.19x band, so the
  // argument holds at a smaller number. letterstyles.js carries both sets and how each was taken;
  // this line said TEN and seven until that day and was one out on each, because Chrome gives a
  // client rect to the children of a CLOSED details. The sheet's four folded lists ADDED EXACTLY
  // ONE size between them, 11.5px on .wk-row, which was declared and never painted; the 10.5px
  // they also carry was already being painted outside them, so counting the folds moved the total
  // from nine to ten and not from nine to eleven.
  // A ratio under 1.3 between two neighbours is the first step onto that band
  for (let i = 0; i < steps.length; i++) {
    assert.ok(steps[i] >= 1.3, sizes[i] + ' over ' + sizes[i + 1] + ' is ' + steps[i] + ', under 1.3');
  }
  // the weights the design pins, which are what tell the 10px label from the 13px row: 44 is the
  // only one that is heavy, and the 10px rung is the uppercase one
  assert.ok(/font-size:44px;font-weight:800/.test(BARE.replace(/\s+/g, '')), 'the 44 is the heavy one');
});

test('the dashed run is capped square, and the solid line is not', () => {
  // A ROUND CAP EXTENDS EVERY DASH BY HALF THE STROKE AT BOTH ENDS. The first pattern tried was
  // 2.5 on and 3 off with the line's own round cap, and it rendered as 4.5 of ink with 1 between:
  // a fuzzy line and not a dashed one. It was found by drawing it and looking, which is why there
  // has to be a rule here. A later tidy-up that unified the caps, or dropped the one on the gap
  // for being a repeat of the line's, would put that back with nothing on screen to show for it
  // until somebody rendered the page again
  const rule = (sel) => {
    const m = new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\{([^}]*)\\}').exec(BARE);
    assert.ok(m, sel + ' is declared');
    return m[1];
  };
  const line = rule('.lt-line'), gap = rule('.lt-line.gap');
  const capOf = (decls) => (/stroke-linecap:\s*([a-z]+)/.exec(decls) || [])[1];
  assert.equal(capOf(line), 'round', 'the solid line is round: it is one stroke and has two ends');
  assert.equal(capOf(gap), 'butt', 'and the dashed one is squared off, or the dashes run together');
  assert.notEqual(capOf(line), capOf(gap), 'the two caps are not one decision to be unified');
  // ...and the pattern the butt cap is what makes readable: equal on and off, so the period is the
  // one recap.js measures the six hours against (3 and 3 is 6 units, 2.1 hours of that axis)
  const dash = /stroke-dasharray:\s*([0-9.]+)\s+([0-9.]+)/.exec(gap);
  assert.ok(dash, 'the gap run is dashed');
  assert.equal(dash[1], dash[2], 'equal ink and gap, which is what the cap was squared off for');
});

test('there is not one box on it, and no scrollbar', () => {
  // WHAT SEPARATES THE BLOCKS IS THREE HAIRLINES AND THE WHITESPACE. A border on a block is a
  // second edge to read before the block itself, and the sheet is meant to be the only surface
  assert.ok(!/border\s*:\s*[1-9]/.test(BARE), 'no 1px box');
  assert.ok(!/box-shadow\s*:\s*(?!none)/.test(BARE), 'and no shadow standing in for one');
  assert.ok(/\.lt-rule\{[^}]*height:\s*1px/.test(BARE), 'the hairline is the separator');
  // the rule this product keeps on every surface it draws
  assert.ok(/scrollbar-width:\s*none/.test(BARE), 'scrollbars hidden');
  assert.ok(/::-webkit-scrollbar\{display:none/.test(BARE), 'and hidden in the engine that ships');
  assert.ok(/max-width:\s*720px/.test(BARE), 'the sheet is 720 and centred');
});

test('the stylesheet is one literal, and every selector in its prose is in plain words', () => {
  // ONE ESCAPED BACKTICK ENDS THE STRING and takes the page with it. It has happened twice in
  // styles.js, and once in html.js while this screen was being built: a comment named a selector in
  // backticks inside a template literal and every webview mode failed to parse. The module above
  // loaded, so this file's own literal is closed; what this checks is the habit that keeps it so
  const body = SRC.slice(SRC.indexOf('module.exports'));
  assert.equal((body.match(/`/g) || []).length, 2, 'exactly the two that open and close it');
  assert.ok(SRC.indexOf('\\`') < 0, 'and none of them is escaped');
  // AND THE WHOLE FILE, not only the literal, because the habit is what this is about and the
  // habit is not kept by the part that would break. The header above the literal held a selector
  // in backticks until 2026-12-07 and this gate could not see it: it is safe there today, and it
  // is one cut-and-paste below the opening backtick away from not being. Two in the file, and both
  // of them are the literal's own
  assert.equal((SRC.match(/`/g) || []).length, 2, 'the file holds those two backticks and no other');
});

// ---------------------------------------------------------------------------------------------
// the document
// ---------------------------------------------------------------------------------------------
const VARS = {
  csp: 'vscode-resource://csp', scriptUri: 'vscode-resource://ext/letterview.js',
  title: 'Weekly letter', theme: '', themeOwned: []
};
const page = (over) => renderLetter(Object.assign({}, VARS, over));

test('the page is a document with one sheet, one script and no image', () => {
  const h = page();
  assert.ok(h.startsWith('<!DOCTYPE html>'), 'a document');
  assert.ok(h.indexOf('<div class="lt-sheet" id="ltSheet">') > 0, 'the sheet, empty until a message');
  assert.equal((h.match(/<script/g) || []).length, 1, 'one script');
  assert.ok(h.indexOf(VARS.scriptUri) > 0, 'and it is the one the host handed over');
  // NO img-src IN THE POLICY, because there is no picture on this page: a theme's frame and floor
  // are drawn for the Usage tab's 331px card and are not served here
  assert.ok(h.indexOf('img-src') < 0, 'no images, so no permission for any');
  assert.ok(h.indexOf('default-src \'none\'') > 0, 'everything is refused before anything is allowed');
  assert.ok(h.indexOf('unsafe-eval') < 0, 'and nothing may be built out of a string');
  assert.ok(h.indexOf('<img') < 0 && h.indexOf('<iframe') < 0);
});

test('the page carries the tokens and its own rules, in that order', () => {
  const h = page();
  // the tokens come from styles.js, which is served FIRST: the letter's rules read them, and a
  // theme's shell-scope overrides are between the two (themes/registry.js)
  assert.ok(h.indexOf('--card') > 0, 'the surface tokens are on the page');
  assert.ok(h.indexOf('--card') < h.indexOf('.lt-sheet{'), 'and they are declared before they are read');
  assert.equal((h.match(/<style>/g) || []).length, 1, 'one stylesheet, assembled once');
});

test('a theme id is checked again on the way into the attribute', () => {
  assert.ok(page({ theme: 'forest-floor' }).indexOf('<body data-theme="forest-floor">') > 0);
  // the host reads this off a record a person can hand-edit (shop.js). It is checked where it is
  // written, not only where it was read: an unchecked id here is an attribute injection
  for (const bad of ['"><script>x</script>', 'Forest', '-x', 'a'.repeat(40), null, undefined, 7]) {
    assert.ok(page({ theme: bad }).indexOf('<body data-theme="">') > 0, 'refused: ' + String(bad));
  }
});

test('the title is the tab\'s and cannot carry markup', () => {
  assert.ok(page().indexOf('<title>Weekly letter</title>') > 0);
  const h = page({ title: 'Week of <b>Nov 28</b> & after' });
  assert.ok(h.indexOf('<b>') < 0, 'no tag survives');
  assert.ok(h.indexOf('&') < 0, 'and no ampersand to open an entity with');
});

test('the client script parses, and asks for nothing it cannot have', () => {
  const whole = fs.readFileSync(path.join(ROOT, 'letterview.js'), 'utf8');
  new vm.Script(whole, { filename: 'letterview.js' });   // throws on a syntax error
  // the code without its prose, for the reason BARE exists above: this file's header explains what
  // it may not do, in the words it may not contain
  const src = whole.replace(/\/\*[\s\S]*?\*\//g, '').split('\n')
    .filter((l) => !/^\s*\/\//.test(l)).join('\n');
  // A WEBVIEW SCRIPT CANNOT require() ANYTHING. The formatters are copied from webview.js for
  // exactly that reason, and a require here would be a page that fails to load with one line in a
  // console nobody has open
  assert.ok(!/\brequire\s*\(/.test(src), 'no require');
  assert.ok(!/\bfetch\s*\(|XMLHttpRequest|new Worker|import\s*\(/.test(src), 'and nothing off the machine');
  // ...and it does no arithmetic on two weeks. Every sentence arrives finished (recap.js composes
  // them); what this file works out is a height in pixels
  assert.ok(!/week before|the same as|points (under|over)/.test(src),
    'the comparison is the host\'s sentence, not this file\'s');
  assert.ok(/\.head\b/.test(src), 'it draws the sentence it was given');
  // ...AND IT WORKS OUT NO DATES. It built each day column's weekday out of the row's YYYY-MM-DD
  // key, which is a page deciding what a date means; recap.js had already put MONTHS and label()
  // on the host's side of that line for the same reason, and the labels now arrive composed
  assert.ok(!/new Date|getDay\(|getMonth\(|toLocaleDateString/.test(src), 'no date arithmetic');
  assert.ok(/dayLabels/.test(src), 'the day labels arrive from the host');
  // ...and it does not add the token kinds up either: a page summing four named fields is a page
  // that under-reports the week a fifth is stored (recap.js, tokenTotal)
  assert.ok(!/cache_creation|cache_read/.test(src), 'the token total arrives added up');
});

// ---------------------------------------------------------------------------------------------
// the page, drawn
// ---------------------------------------------------------------------------------------------
// THE REAL CLIENT OVER THE REAL DOCUMENT, in the same small DOM the sidebar's suite runs
// webview.js in (test/webview/minidom.js). What this adds over reading the source is the only
// thing that matters about a chart: that the markup the host's answer produces is the markup the
// stylesheet above is written for. Everything the page is told arrives in the message, and
// test/recap.test.js is where the message itself is held to the week it describes.
//
// The stylesheet is emptied before parsing. It is 300KB of tokens and themes, nothing here reads a
// computed style (nothing is laid out), and parsing it on every case is the whole run time.
const { createDocument } = require('./webview/minidom');
const VIEW = fs.readFileSync(path.join(ROOT, 'letterview.js'), 'utf8');

function runPage(message) {
  const doc = createDocument(page().replace(/<style>[\s\S]*?<\/style>/, '<style></style>'));
  let onMessage = null;
  const posted = [];
  const sandbox = {
    document: doc, console,
    acquireVsCodeApi: () => ({ getState: () => ({}), setState: (s) => s, postMessage: (m) => posted.push(m) }),
    addEventListener: (t, f) => { if (t === 'message') onMessage = f; }
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(VIEW, sandbox, { filename: 'letterview.js' });
  if (message) onMessage({ data: message });
  return { doc, posted, sheet: doc.getElementById('ltSheet') };
}

const DAY = 24 * 3600 * 1000, HOUR = 3600 * 1000;
const FROM = Date.UTC(2026, 10, 28, 13, 0);
// A message in the shape extension.js posts, built the way recap.js builds it: the curve already
// split into runs with the gap flag on each. `hours` is [percentage, hours after the window opened]
function letterMsg(over) {
  return Object.assign({
    type: 'letter', range: 'NOV 28 - DEC 5', head: 'The week ended at 64%.', note: '', thin: '',
    nav: [], dayLabels: ['Sat 28', 'Sun'], tok: 1000,
    letter: {
      id: FROM + 7 * DAY, from: FROM, to: FROM + 7 * DAY, req: 7, cost: 1,
      days: [{ d: '2026-11-28', t: 600, m: 400 }, { d: '2026-11-29', t: 400, m: 400 }],
      projects: [], models: []
    },
    hero: null
  }, over);
}
function heroOf(pairs, gapsAt) {
  const pts = pairs.map(([p, h]) => [p, FROM + h * HOUR]);
  const runs = [];
  for (let i = 1; i < pts.length; i++) {
    const gap = (gapsAt || []).indexOf(i) >= 0 ? 1 : 0;
    const open = runs[runs.length - 1];
    if (open && !open.gap && !gap) { open.pts.push(pts[i]); continue; }
    runs.push({ gap, pts: [pts[i - 1], pts[i]] });
  }
  const last = pts[pts.length - 1];
  return {
    from: FROM, to: FROM + 7 * DAY, runs,
    // THE TICKS ARE DELIBERATE AND THE HOST NO LONGER SENDS THEM (recap.js, heroOf, 2026-12-07).
    // This is a letter as the shipped version wrote it, which is what is in globalState on the
    // machines that already have one, so the page has to ignore the field rather than depend on
    // nobody sending it. Do not delete this line to tidy the fixture up: it is the input
    ticks: [1, 2, 3, 4, 5, 6].map((k) => FROM + k * DAY),
    last: { p: last[0], at: last[1], label: last[0] + '%' }
  };
}

test('the curve is drawn as one polyline per run, and the gap is the dashed one', () => {
  // four readings, with the third-to-fourth stretch the one nobody was watching
  const hero = heroOf([[2, 1], [20, 30], [40, 60], [64, 150]], [3]);
  const { sheet } = runPage(letterMsg({ hero }));
  const lines = sheet.querySelectorAll('polyline');
  assert.equal(lines.length, 2, 'a solid run and the gap');
  assert.equal(lines[0].getAttribute('class'), 'lt-line', 'the watched stretch carries no dash');
  assert.equal(lines[1].getAttribute('class'), 'lt-line gap', 'and the unwatched one does');
  // AND THE DASH IS A RULE IN THE STYLESHEET AND NOT AN ATTRIBUTE HERE, which is what makes the
  // class above mean anything. A page that set stroke-dasharray inline would be a page that had to
  // know what a gap looks like
  assert.ok(/\.lt-line\.gap\{[^}]*stroke-dasharray/.test(BARE), 'the gap class is what dashes it');
  assert.ok(!/\.lt-line\{[^}]*stroke-dasharray/.test(BARE), 'and the ordinary line is not dashed');
  assert.ok(sheet.innerHTML.indexOf('dasharray') < 0, 'nothing on the page sets its own');
  // THE RUNS SHARE A POINT: the line is joined across a gap, because both of its ends are readings
  const a = lines[0].getAttribute('points').split(' ');
  const b = lines[1].getAttribute('points').split(' ');
  assert.equal(a[a.length - 1], b[0], 'the dashed segment starts where the solid one stopped');
});

test('the curve ends at the point the host pinned, and that point is the only mark on it', () => {
  const hero = heroOf([[2, 1], [20, 30], [40, 60], [64, 150]]);
  const { sheet } = runPage(letterMsg({ hero }));
  assert.equal(sheet.querySelectorAll('circle').length, 0, 'no reading is drawn as a circle');
  const dots = sheet.querySelectorAll('.lt-dot');
  assert.equal(dots.length, 1, 'one mark, at the end');
  const end = sheet.querySelectorAll('.lt-end');
  assert.equal(end.length, 1);
  assert.equal(end[0].textContent, '64%', 'the figure is the host\'s string');
  // x is the fraction of the window that had passed, y is a hundred less the percentage. 150 hours
  // of 168 is 89.29 per cent across; 64 per cent of the limit is 36 per cent down
  assert.equal(dots[0].getAttribute('style'), 'left:89.29%;top:36.00%');
  assert.equal(end[0].getAttribute('style'), dots[0].getAttribute('style'), 'both on the same point');
  // ...and the polyline's own last coordinate is that point, in the user units of the viewBox
  const pts = sheet.querySelectorAll('polyline')[0].getAttribute('points').split(' ');
  assert.equal(pts[pts.length - 1], '435.7,53.3', '488 x 148 at 89.29 per cent across');
});

test('the plot carries three horizontal references and nothing vertical', () => {
  // THE FIXTURE ABOVE STILL SENDS SIX DAY BOUNDARIES, and that is the point of this test: they
  // were drawn until 2026-12-07 (recap.js, heroOf, says why they went), the host stopped composing
  // them, and this is the OTHER half of that removal. A letter written by the version that shipped
  // them is still on disk in globalState and will still be opened, so the drawing side has to
  // ignore the field rather than rely on nobody sending it
  const { sheet } = runPage(letterMsg({ hero: heroOf([[2, 1], [20, 30], [40, 60], [64, 150]]) }));
  const plot = sheet.querySelectorAll('.lt-plot')[0];
  assert.equal(plot.querySelectorAll('i.h').length, 3, 'nought, fifty and a hundred');
  assert.equal(plot.querySelectorAll('i.v').length, 0, 'and not one day boundary');
  assert.equal(plot.querySelectorAll('i').length, 3, 'three hairlines in the box and no fourth');
  assert.ok(sheet.innerHTML.indexOf('class="v"') < 0, 'nothing on the page is drawn as one');
  // AND THE STYLESHEET DECLARES NO RULE FOR ONE EITHER, so a page that somehow emitted one would
  // draw an unstyled div rather than a convincing gridline
  assert.ok(!/\.lt-plot i\.v\{/.test(BARE), 'no rule for a vertical rule');
  // EVERY HAIRLINE IS EMPTY. The weekday belongs to the day row below, whose columns are calendar
  // days; this axis is time elapsed since the window opened, which is a different origin
  for (const v of plot.querySelectorAll('i')) assert.equal(v.textContent, '');
});

test('under four readings the bars take the curve\'s place and the host says why', () => {
  const thin = 'Three readings of the account\'s percentage were taken in this window.';
  const { sheet } = runPage(letterMsg({ hero: null, thin }));
  assert.equal(sheet.querySelectorAll('.lt-hero').length, 0, 'no curve, and no empty box for one');
  assert.equal(sheet.querySelectorAll('polyline').length, 0);
  assert.ok(sheet.textContent.indexOf(thin) >= 0, 'the sentence the host composed is printed');
  const chart = sheet.querySelectorAll('.lt-chart')[0];
  assert.ok(chart, 'the day row is still there');
  assert.ok(/\bwide\b/.test(chart.getAttribute('class')), 'and it takes the taller box');
  assert.ok(/\.lt-chart\.wide\{height:220px/.test(BARE.replace(/\s+/g, '')), '220, the design\'s');
  // the bars grow with the box: the tallest day fills the wider budget rather than sitting at the
  // height it had under a curve
  const bar = chart.querySelectorAll('.lt-bar')[0];
  assert.equal(bar.getAttribute('style'), 'height:180px', 'the budget the taller row is given');
});

test('with a curve above it the day row is the ordinary one', () => {
  const { sheet } = runPage(letterMsg({ hero: heroOf([[2, 1], [20, 30], [40, 60], [64, 150]]) }));
  const chart = sheet.querySelectorAll('.lt-chart')[0];
  assert.ok(!/\bwide\b/.test(chart.getAttribute('class')));
  assert.equal(chart.querySelectorAll('.lt-bar')[0].getAttribute('style'), 'height:110px');
  assert.equal(sheet.querySelectorAll('.lt-hero').length, 1);
});

test('a curve a hand-edited letter could produce is drawn inside its own box', () => {
  // a percentage past a hundred and a moment past the window's close: both are geometry, so they
  // are clamped to the edge of the plot rather than refused. Refusing is the host's half of this
  // and it has its own assertions (test/recap.test.js)
  const hero = heroOf([[2, 1], [20, 30], [40, 60], [400, 900]]);
  const { sheet } = runPage(letterMsg({ hero }));
  assert.equal(sheet.querySelectorAll('.lt-dot')[0].getAttribute('style'), 'left:100.00%;top:0.00%');
  const pts = sheet.querySelectorAll('polyline')[0].getAttribute('points').split(' ');
  assert.equal(pts[pts.length - 1], '488,0', 'the far corner of the plot and not past it');
  // ...and a curve with no runs in it draws nothing at all rather than an empty svg
  const { sheet: s2 } = runPage(letterMsg({ hero: Object.assign({}, hero, { runs: [] }) }));
  assert.equal(s2.querySelectorAll('.lt-hero').length, 0);
});

test('the page still names the letter it was sent, with the curve on it', () => {
  // the blocks that were there before the curve, so this file says when one of them has gone
  const { sheet, posted } = runPage(letterMsg({
    hero: heroOf([[2, 1], [20, 30], [40, 60], [64, 150]]), note: 'The first reading was late.'
  }));
  assert.ok(sheet.textContent.indexOf('NOV 28 - DEC 5') >= 0, 'the range');
  assert.ok(sheet.textContent.indexOf('The week ended at 64%.') >= 0, 'the head sentence');
  assert.ok(sheet.textContent.indexOf('The first reading was late.') >= 0, 'the coverage line');
  assert.ok(sheet.textContent.indexOf('Tokens per day') >= 0, 'the day row is named');
  // field by field: the object was made inside the vm, so it is a different realm's Object and
  // assert/strict compares prototypes before it compares anything a test cares about
  assert.equal(posted.length, 1, 'and the page asked for its contents on load, once');
  assert.equal(posted[0].type, 'ready');
});

let failed = 0;
for (const t of tests) {
  try { t.fn(); console.log('PASS ' + t.name); }
  catch (e) { failed++; console.log('FAIL ' + t.name + '\n  ' + (e && e.stack || e)); }
}
console.log(failed ? failed + ' of ' + tests.length + ' FAILED' : 'ALL ' + tests.length + ' PASSED');
process.exit(failed ? 1 : 0);
