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
  for (const sel of ['.lt-sheet{', '.lt-flat{', '.lt-heat{', '.lt-row{']) {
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
  assert.ok(/max-width:\s*560px/.test(BARE), 'the fold is at 560, where the sheet becomes the page');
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

test('the type is three sizes and every step between them is a step', () => {
  // BARE AND NOT CSS, which is the rule every other check here keeps: the prose above names these
  // sizes in order to explain them, so a comment that wrote one of them as a declaration would
  // either add a size this file does not render or break the list while nothing had changed on
  // screen. This one read the prose until 2026-12-07
  const sizes = Array.from(new Set((BARE.match(/font-size:\s*([0-9.]+)px/g) || [])
    .map((s) => Number(s.replace(/[^0-9.]/g, ''))))).sort((a, b) => b - a);
  // 20 / 13 / 10 SINCE 1.54.0. The 44 was the line chart's end value and went with the chart: the
  // redesign's summary is four figures of ONE size, so nothing on the page outranks them
  assert.deepEqual(sizes, [20, 13, 10], 'the sizes on this page');
  const steps = sizes.slice(0, -1).map((v, i) => Math.round((v / sizes[i + 1]) * 100) / 100);
  assert.deepEqual(steps, [1.54, 1.3], 'and the steps between them are the design\'s');
  // AND THE STEPS ARE WHAT THE LIST IS FOR. The weekly sheet this screen was built to relieve
  // rendered NINE sizes with SIX of them inside one 1.368x band when this page was first written
  // (13 over 9.5, measured), so it read as one undifferentiated size; letterstyles.js carries how
  // that was taken. A ratio under 1.3 between two neighbours is the first step onto that band
  for (let i = 0; i < steps.length; i++) {
    assert.ok(steps[i] >= 1.3, sizes[i] + ' over ' + sizes[i + 1] + ' is ' + steps[i] + ', under 1.3');
  }
  // the weights that tell the rungs apart: the summary figure is the 20 at 600, and the 10px rung
  // is the uppercase label at 600
  const flat = BARE.replace(/\s+/g, '');
  assert.ok(/\.lt-stat\.v\{font-size:20px;font-weight:600/.test(flat), 'the figure is the 20 at 600');
  assert.ok(/\.lt-range,\.lt-label,\.lt-aside\{font-size:10px;font-weight:600;[^}]*text-transform:uppercase/.test(flat),
    'and the labels are the 10 at 600, in capitals');
});

test('the hour grid\'s levels are one accent at rising strength, and the peak is outlined in ink', () => {
  // THE LEVELS ARE CLASSES AND THE HOST PICKS THEM (recappage.js, levelsOf). What this file owns
  // is what each class looks like, and the one thing a tidy-up could break without anything on
  // screen saying so is the ORDER: five steps that are not monotonic are a legend that lies
  const flat = BARE.replace(/\s+/g, '');
  const op = (k) => {
    const m = new RegExp('\\.c\\.l' + k + '\\{opacity:([0-9.]+)').exec(flat);
    return m ? Number(m[1]) : null;
  };
  const steps = [op(1), op(2), op(3)];
  assert.deepEqual(steps, [0.34, 0.55, 0.78], 'the three middle levels');
  assert.ok(/\.c\.l1,\.c\.l2,\.c\.l3,\.c\.l4\{background:var\(--accent\);opacity:1/.test(flat),
    'every lit level is the accent, and the fourth is full strength');
  assert.ok(/\.c\{[^}]*background:var\(--track\);opacity:\.55/.test(flat), 'an idle hour is the track, faint');
  assert.ok(/\.c\.x\{background:transparent/.test(flat), 'and an hour outside the window is not drawn');
  // the busiest hour is marked by an OUTLINE in --text, which reads on every theme's accent; a
  // border would add two pixels to one cell and move its row
  assert.ok(/\.c\.pk\{outline:2pxsolidvar\(--text\)/.test(flat), 'the peak is outlined');
  assert.ok(!/\.c\.pk\{[^}]*border/.test(flat), 'and not bordered');
});

test('the sheet is the only box on it, and there is no scrollbar', () => {
  // THE SHEET IS THE SIDEBAR CARD'S OWN MATERIAL (1.54.0): one --border edge and a 16px radius.
  // Nothing inside it is boxed: what separates the blocks is hairlines and whitespace, because a
  // border on a block is a second edge to read before the block itself
  const boxes = BARE.match(/[^{}]+\{[^}]*border\s*:\s*[1-9][^}]*\}/g) || [];
  assert.equal(boxes.length, 1, 'one rule draws a border: ' + boxes.join(' | '));
  assert.ok(/^\s*\.lt-sheet\{/.test(boxes[0]), 'and it is the sheet\'s');
  assert.ok(/border:\s*1px solid var\(--border\)/.test(boxes[0]), 'in the panel card\'s own edge');
  assert.ok(!/box-shadow\s*:\s*(?!none)/.test(BARE), 'and no shadow standing in for one');
  assert.ok(/\.lt-rule\{[^}]*height:\s*1px/.test(BARE), 'the hairline is the separator');
  // the rule this product keeps on every surface it draws
  assert.ok(/scrollbar-width:\s*none/.test(BARE), 'scrollbars hidden');
  assert.ok(/::-webkit-scrollbar\{display:none/.test(BARE), 'and hidden in the engine that ships');
  assert.ok(/max-width:\s*840px/.test(BARE), 'the sheet is 840 and centred');
  // ...and under the one breakpoint the sheet stops being a card and is the page
  const fold = BARE.slice(BARE.indexOf('@media'));
  assert.ok(/\.lt-sheet\{margin:0;border-radius:0;border-width:0;\}/.test(fold.replace(/\s+/g, '')),
    'folded, the sheet loses its margin, radius and edge');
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
  title: 'Weekly Recap', theme: '', themeOwned: []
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
  assert.ok(page().indexOf('<title>Weekly Recap</title>') > 0);
  assert.ok(page({ title: '' }).indexOf('<title>Weekly Recap</title>') > 0, 'and that is the default too');
  const h = page({ title: 'Weekly Recap \u00b7 <b>Nov 28</b> & after' });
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
  // ...and it does no arithmetic on two weeks. Every sentence arrives finished (recappage.js
  // composes them); what this file works out is markup
  assert.ok(!/week before|vs last week|the same as|points (under|over)/.test(src),
    'the comparison is the host\'s sentence, not this file\'s');
  // ...AND IT WORKS OUT NO DATES, which it once did for the day columns' weekdays: the labels
  // arrive composed, as every name on the page does
  assert.ok(!/new Date|getDay\(|getMonth\(|getHours\(|toLocaleDateString/.test(src), 'no date arithmetic');
  // ...AND IT FORMATS AND RANKS NOTHING (1.54.0). Every figure arrives as a string and every list
  // arrives in the order it is drawn in, so a page that rounded or sorted would be a second answer
  // to a question the host has already answered (the lists were once drawn in an order nobody set)
  assert.ok(!/toFixed|toLocaleString|Math\.round/.test(src), 'no number is formatted here');
  assert.ok(!/\.sort\(/.test(src), 'and no list is ranked here');
  // ...and it does not add the token kinds up either: a page summing four named fields is a page
  // that under-reports the week a fifth is stored (recappage.js, tokenTotal)
  assert.ok(!/cache_creation|cache_read/.test(src), 'the token total arrives added up');
  // the record itself is not sent at all (extension.js, sendLetter), so nothing here reads it
  assert.ok(!/\.letter\b/.test(src), 'the page is drawn from the view, not from the letter');
});

// ---------------------------------------------------------------------------------------------
// the page, drawn
// ---------------------------------------------------------------------------------------------
// THE REAL CLIENT OVER THE REAL DOCUMENT, in the same small DOM the sidebar's suite runs
// webview.js in (test/webview/minidom.js), and since 1.54.0 over the REAL HOST'S ANSWER as well:
// the messages below are composed by recappage.js from a letter, exactly as extension.js sends
// them, so what is checked here is that the markup the host's answer produces is the markup the
// stylesheet above is written for. test/recap.test.js holds the answer itself to the week.
//
// The stylesheet is emptied before parsing. It is 300KB of tokens and themes, nothing here reads a
// computed style (nothing is laid out), and parsing it on every case is the whole run time.
const { createDocument } = require('./webview/minidom');
const VIEW = fs.readFileSync(path.join(ROOT, 'letterview.js'), 'utf8');
const P = require(path.join(ROOT, 'recappage.js'));

function runPage(message, state) {
  const doc = createDocument(page().replace(/<style>[\s\S]*?<\/style>/, '<style></style>'));
  let onMessage = null;
  const posted = [], states = [];
  const sandbox = {
    document: doc, console,
    acquireVsCodeApi: () => ({
      getState: () => (state ? JSON.parse(JSON.stringify(state)) : undefined),
      setState: (s) => { states.push(JSON.parse(JSON.stringify(s))); return s; },
      postMessage: (m) => posted.push(m)
    }),
    addEventListener: (t, f) => { if (t === 'message') onMessage = f; }
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(VIEW, sandbox, { filename: 'letterview.js' });
  const send = (m) => onMessage({ data: m });
  if (message) send(message);
  return { doc, posted, states, send, sheet: doc.getElementById('ltSheet') };
}

const DAY = 24 * 3600 * 1000, HOUR = 3600 * 1000;
// A local midnight plus 22 hours, so the window touches eight calendar days whatever zone the
// suite runs in: the first row holds two hours and the last twenty-two. Taken up to the next whole
// hour of the epoch, because that is where a letter's hours start (weekly.js, hourBase): in a zone
// half an hour off UTC every hour on the page reads :30, and this suite has to pass there too
const FROM = Math.ceil(new Date(2026, 10, 30, 22, 0, 0).getTime() / HOUR) * HOUR;
const MM = String(new Date(FROM).getMinutes()).padStart(2, '0');
const TO = FROM + 7 * DAY;

// A V2 letter in the shape recap.js writes. `active` is [hour index, tokens, cents]
function v2(active, over) {
  const t = new Array(168).fill(0), c = new Array(168).fill(0);
  for (const [i, tok, cents] of active) { t[i] = tok; c[i] = cents; }
  const sum = active.reduce((a, e) => a + e[1], 0);
  return Object.assign({
    v: 2, id: TO, from: FROM, to: TO, takenAt: TO, read: false, end: { p: 64, at: TO - HOUR },
    tokens: { input: 0, output: 0, cache_creation: 0, cache_read: sum }, req: 40, cost: 12.5,
    hours: { t, c },
    projects: [{ n: 'alpha', t: sum - 1000, c: 12.5 }, { n: 'qwen-run', t: 1000, c: 0, l: 1 }],
    models: [{ n: 'Opus 5.5', t: sum - 1000, c: 12.5 }, { n: 'qwen3.8:27b', t: 1000, c: 0, l: 1 }],
    agents: [{ k: 'main', t: sum, c: 12.5, r: 3 }],
    kc: { input: 0, output: 0, cache_creation: 0, cache_read: 12.5 },
    cover: { pts: 9, firstAt: FROM + HOUR, since: FROM }, tier: 'max_20x'
  }, over);
}
// ten active hours, so the quartiles are real and the legend is drawn
const TEN = [[2, 500, 10], [3, 900, 20], [26, 4000, 90], [27, 12000, 300], [28, 8000, 200],
  [50, 300, 5], [74, 7000, 150], [98, 20000, 400], [99, 1500, 25], [160, 2000, 40]];

// The message exactly as extension.js's sendLetter posts it
function msgOf(letter, prev) {
  const v = P.compose(letter, prev || null);
  return {
    type: 'letter', id: letter.id, range: P.span(letter.from, letter.to),
    nav: [{ id: FROM, label: P.label(FROM - 7 * DAY) }],
    sum: v.sum, units: v.units, blank: v.blank, note: v.note
  };
}

test('the page names the week, the other weeks, and asks for its contents once', () => {
  const { sheet, posted } = runPage(msgOf(v2(TEN)));
  assert.ok(sheet.textContent.indexOf('Weekly Recap') >= 0, 'the name');
  assert.ok(sheet.textContent.indexOf(P.span(FROM, TO)) >= 0, 'the range');
  const nav = sheet.querySelectorAll('.lt-nav button');
  assert.equal(nav.length, 1);
  assert.equal(nav[0].getAttribute('data-letter'), String(FROM), 'a date button carries an id and nothing else');
  // field by field: the object was made inside the vm, so it is a different realm's Object and
  // assert/strict compares prototypes before it compares anything a test cares about
  assert.equal(posted.length, 1, 'the page asked for its contents on load, once');
  assert.equal(posted[0].type, 'ready');
  nav[0].click();
  assert.equal(posted[1].type, 'openLetter');
  assert.equal(posted[1].id, FROM, 'and a date asks for that week by id');
});

test('the summary is four figures of one size, and the meter is the host\'s', () => {
  const prev = v2(TEN, { id: FROM, from: FROM - 7 * DAY, to: FROM, end: { p: 99, at: FROM - HOUR } });
  const { sheet } = runPage(msgOf(v2(TEN), prev));
  const flat = sheet.querySelectorAll('.lt-flat')[0];
  assert.ok(!/\bn3\b/.test(flat.getAttribute('class')), 'four cells, four columns');
  const cells = flat.querySelectorAll('.lt-stat');
  assert.deepEqual(cells.map((c) => c.querySelectorAll('.v')[0].textContent), ['64%', '56k', '40', '$13']);
  assert.equal(cells[0].querySelectorAll('.d')[0].textContent, 'last week 99%');
  const meter = cells[0].querySelectorAll('.lt-mini')[0];
  assert.equal(meter.getAttribute('role'), 'img');
  assert.equal(meter.querySelectorAll('i')[0].getAttribute('style'), 'width:64%');
  assert.equal(meter.querySelectorAll('b')[0].getAttribute('style'), 'left:99%', 'the tick is last week');
  assert.equal(cells[1].querySelectorAll('.d')[0].textContent, 'same as last week', 'the host\'s words');
  // ...and with no letter for the week before, no tick and no comparison at all
  const { sheet: s2 } = runPage(msgOf(v2(TEN)));
  assert.equal(s2.querySelectorAll('.lt-mini b').length, 0, 'no tick');
  assert.equal(s2.querySelectorAll('.lt-stat .d').length, 0, 'and no "vs" line under any figure');
  // ...and with no limit reading the figure is dropped and three remain, in three columns
  const { sheet: s3 } = runPage(msgOf(v2(TEN, { end: { p: null, at: TO } })));
  assert.equal(s3.querySelectorAll('.lt-stat').length, 3);
  assert.ok(/\bn3\b/.test(s3.querySelectorAll('.lt-flat')[0].getAttribute('class')));
});

test('the hour grid draws the host\'s levels, and an hour outside the window is not drawn', () => {
  const { sheet } = runPage(msgOf(v2(TEN)));
  const heat = sheet.querySelectorAll('.lt-heat')[0];
  assert.equal(heat.getAttribute('role'), 'img');
  assert.ok(/^Tokens by hour\. 10 active hours\./.test(heat.getAttribute('aria-label')), heat.getAttribute('aria-label'));
  // eight calendar days of 24 columns, every one of them a cell (drawn or not)
  assert.equal(heat.querySelectorAll('.c').length, 8 * 24);
  // the window opens at 22:00 on its first day and closes at 22:00 on its last, so 22 + 2 hours are
  // outside it and not drawn
  assert.equal(heat.querySelectorAll('.c.x').length, 22 + 2);
  assert.equal(heat.querySelectorAll('.c.l4').length, 3, 'the top quartile of ten hours');
  assert.equal(heat.querySelectorAll('.c.pk').length, 1, 'one peak');
  assert.ok(/\bl4\b/.test(heat.querySelectorAll('.c.pk')[0].getAttribute('class')), 'and it is lit full');
  // every drawn cell says what it was, and the page wrote none of it
  const first = heat.querySelectorAll('.c.l1')[0].getAttribute('title');
  assert.ok(first.endsWith(' 00:' + MM + ' · 500 tokens'), first);
  // the row totals, the biggest in ink, and the "All week" row under the same columns
  assert.equal(heat.querySelectorAll('.tot.top').length, 1);
  assert.equal(heat.querySelectorAll('.hb').length, 24);
  assert.equal(heat.querySelectorAll('.hb.top').length, 1);
  const foot = sheet.querySelectorAll('.lt-foot')[0];
  assert.ok(foot.textContent.indexOf('10 active hours') >= 0);
  assert.equal(foot.querySelectorAll('.lt-legend').length, 1, 'ten hours: the legend is drawn');
  // under eight lit hours there are no quartiles to explain: every lit cell is full and no legend
  const { sheet: s2 } = runPage(msgOf(v2(TEN.slice(0, 5))));
  assert.equal(s2.querySelectorAll('.lt-heat .c.l4').length, 5);
  assert.equal(s2.querySelectorAll('.lt-heat .c.l1').length, 0);
  assert.equal(s2.querySelectorAll('.lt-legend').length, 0);
});

test('one switch for the page, and a press redraws from the message already in hand', () => {
  const { sheet, posted, states, doc } = runPage(msgOf(v2(TEN)));
  const seg = sheet.querySelectorAll('.lt-seg button');
  assert.equal(seg.length, 2);
  assert.equal(seg[0].getAttribute('aria-pressed'), 'true', 'tokens by default');
  assert.equal(seg[1].getAttribute('aria-pressed'), 'false');
  assert.equal(sheet.querySelectorAll('.lt-row')[0].querySelectorAll('.v')[0].textContent, '55k', 'tokens');
  seg[1].click();
  assert.equal(posted.length, 1, 'no round trip: the host is not asked');
  assert.deepEqual(states, [{ unit: 'usd' }], 'the choice is remembered for the next load');
  const now = sheet.querySelectorAll('.lt-seg button');
  assert.equal(now[1].getAttribute('aria-pressed'), 'true');
  assert.equal(doc.activeElement, now[1], 'and the focus is back on the button that was pressed');
  assert.ok(/^API-equivalent dollars by hour/.test(sheet.querySelectorAll('.lt-heat')[0].getAttribute('aria-label')));
  // the summary is not redrawn: the press only replaces what it changes
  assert.equal(sheet.querySelectorAll('.lt-stat').length, 4);
  // A LOCAL ROW IN DOLLARS SAYS SO, HAS NO BAR AND STANDS LAST (the reported fault's other half)
  const rows = sheet.querySelectorAll('.lt-cols')[0].querySelectorAll('.lt-row');
  const last = rows[rows.length - 1];
  assert.ok(/\blocal\b/.test(last.getAttribute('class')));
  assert.equal(last.querySelectorAll('.v')[0].textContent, 'local');
  assert.equal(last.querySelectorAll('.tr i').length, 0, 'no bar');
});

test('a remembered unit is used where the week has it, and the switch is absent where it has not', () => {
  const { sheet } = runPage(msgOf(v2(TEN)), { unit: 'usd' });
  assert.equal(sheet.querySelectorAll('.lt-seg button')[1].getAttribute('aria-pressed'), 'true');
  // a week that cost nothing (local models only) has no dollar side, so there is no switch and the
  // remembered choice falls back to tokens
  const free = v2(TEN, { cost: 0 });
  const { sheet: s2 } = runPage(msgOf(free), { unit: 'usd' });
  assert.equal(s2.querySelectorAll('.lt-seg').length, 0);
  assert.ok(/^Tokens by hour/.test(s2.querySelectorAll('.lt-heat')[0].getAttribute('aria-label')));
});

test('a letter written before 1.54.0 draws day columns and two agent rows, with no switch', () => {
  const v1 = {
    v: 1, id: TO, from: FROM, to: TO, takenAt: TO, read: true, end: { p: 40, at: TO - HOUR },
    tokens: { input: 1000, output: 0, cache_creation: 0, cache_read: 0 }, req: 7, cost: 1,
    days: [{ d: '2026-11-30', t: 600, m: 400 }, { d: '2026-12-01', t: 400, m: 400 }],
    projects: [{ n: 'beta', t: 1000, c: 1 }], models: [{ n: 'Opus 5.5', t: 1000, c: 1 }],
    curve: [[1, FROM + HOUR], [40, TO - HOUR]], cover: { pts: 2, firstAt: FROM + HOUR, lastAt: TO - HOUR, days: 2 }
  };
  const { sheet } = runPage(msgOf(v1));
  assert.equal(sheet.querySelectorAll('.lt-heat').length, 0, 'no hours were stored, so no grid');
  assert.equal(sheet.querySelectorAll('.lt-seg').length, 0, 'and no cost per hour, so no switch');
  assert.ok(sheet.textContent.indexOf('Tokens by day') >= 0);
  const days = sheet.querySelectorAll('.lt-day');
  assert.equal(days.length, 2);
  assert.equal(days[0].querySelectorAll('.bar')[0].getAttribute('style'), 'height:100%');
  assert.equal(days[1].querySelectorAll('.bar')[0].getAttribute('style'), 'height:67%');
  assert.equal(days[0].querySelectorAll('.sub')[0].getAttribute('style'), 'flex-grow:33');
  assert.equal(days[0].querySelectorAll('.main')[0].getAttribute('style'), 'flex-grow:67');
  assert.equal(days[1].querySelectorAll('.sub').length, 0, 'a day with no subagents has no sub block');
  const agents = sheet.querySelectorAll('.lt-cols')[1].querySelectorAll('.lt-row .nm').map((e) => e.textContent);
  assert.deepEqual(agents.slice(0, 2), ['Main sessions', 'Subagents']);
  // the line chart is gone from every letter, the old ones included
  assert.equal(sheet.querySelectorAll('svg').length, 0);
  assert.equal(sheet.querySelectorAll('polyline').length, 0);
});

test('a week with no tokens on this PC says one sentence and draws no block', () => {
  const none = v2([], { cost: 0, req: 0, projects: [], models: [], agents: [] });
  const { sheet } = runPage(msgOf(none));
  assert.ok(sheet.textContent.indexOf(P._internal.BLANK) >= 0, 'the host\'s sentence');
  assert.equal(sheet.querySelectorAll('.lt-heat').length, 0);
  assert.equal(sheet.querySelectorAll('.lt-cols').length, 0);
  assert.equal(sheet.querySelectorAll('.lt-stat').length, 4, 'the summary still stands');
});

test('a width a hand-edited message could carry is drawn inside its box', () => {
  // geometry is clamped rather than refused: refusing is the host's half and has its own
  // assertions (test/recap.test.js)
  const m = msgOf(v2(TEN));
  m.sum[0].meter = { w: 400, tick: -5, aria: 'x' };
  m.units.tok.lists[0][0].rows[0].w = 'NaN';
  const { sheet } = runPage(m);
  assert.equal(sheet.querySelectorAll('.lt-mini i')[0].getAttribute('style'), 'width:100%');
  assert.equal(sheet.querySelectorAll('.lt-mini b')[0].getAttribute('style'), 'left:0%');
  assert.equal(sheet.querySelectorAll('.lt-row .tr i')[0].getAttribute('style'), 'width:0%');
  // ...and a name is somebody's folder: it reaches the markup as text
  const m2 = msgOf(v2(TEN));
  m2.units.tok.lists[0][0].rows[0].n = '<img src=x>';
  const { sheet: s2 } = runPage(m2);
  assert.equal(s2.querySelectorAll('img').length, 0);
  assert.ok(s2.textContent.indexOf('<img src=x>') >= 0);
});

test('the empty page prints the host\'s sentence and nothing else', () => {
  const { sheet, send } = runPage(msgOf(v2(TEN)));
  send({ type: 'empty', text: 'No week has ended on this PC yet.' });
  assert.equal(sheet.querySelectorAll('.lt-empty').length, 1);
  assert.equal(sheet.textContent, 'No week has ended on this PC yet.');
});

let failed = 0;
for (const t of tests) {
  try { t.fn(); console.log('PASS ' + t.name); }
  catch (e) { failed++; console.log('FAIL ' + t.name + '\n  ' + (e && e.stack || e)); }
}
console.log(failed ? failed + ' of ' + tests.length + ' FAILED' : 'ALL ' + tests.length + ' PASSED');
process.exit(failed ? 1 : 0);
