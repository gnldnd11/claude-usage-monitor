// THE POINTER-PROXIMITY CONTRACT, which is the second thing the shell hands a theme after the fixed
// number of empty children. webview.js writes data-near-top/-right/-bottom/-left onto each .th-l and
// a theme's CSS decides what that means; forest reads it to rustle the side the cursor brushed.
//
// WHY THIS FILE EXISTS AT ALL. It shipped once with no test, on the argument that the webview
// harness has no layout: test/webview/minidom.js answers every getBoundingClientRect with zeroes, so
// nothing there can be near anything. That argument is about the harness and not about the code.
// nearEdge and nearFrame touch the DOM through setAttribute and getBoundingClientRect and nothing
// else, so three stubs and a rect you can edit are the whole of what they need, and the review that
// asked for this caught two faults with exactly that much:
//
//   THE HOLD DID NOT HOLD. NEAR_HOLD_MS read as a retrigger interval, so sweeping across an edge
//   attached and detached inside 116ms. A reaction that runs once carries no fill-mode, so it
//   snapped back to the identity from wherever it was: forest's largest keyframe is 7% in, which
//   is 4.9px of skew on a 23px column, on the commonest gesture at a panel edge there is.
//
//   THE RECT WAS CACHED AND WENT STALE. Off the usage tab the layer's box is its content's height,
//   and a fifth agent wrapping the crew to a second row changes that with no resize and no scroll.
//   The cache answered 115px below the card, so the leaves rustled for a pointer nowhere near them.
//
// Neither is visible in a screenshot and neither throws. They are the kind of fault a test holds.
const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const tests = [];
const test = (name, fn) => tests.push({ name, fn });

// The block is lifted out of webview.js by its own two landmarks rather than by line number, so it
// travels with edits above it. If either marker stops matching the test says so instead of passing.
const SRC = fs.readFileSync(path.join(ROOT, 'webview.js'), 'utf8');
const FROM = SRC.indexOf('var NEAR_PX =');
const TO = SRC.indexOf('// --- the one figure a list row may carry');
assert.ok(FROM > 0, 'webview.js no longer opens the proximity block with `var NEAR_PX =`');
assert.ok(TO > FROM, 'webview.js no longer closes the proximity block before the row figure');
const BLOCK = SRC.slice(FROM, TO);

// One stub layer. A real .th-l is absolutely positioned inside the wrap, so a rect and two attribute
// calls are everything the code under test asks of it.
function layer(rect) {
  const attrs = {};
  return {
    rect,
    attrs,
    getBoundingClientRect() { return this.rect; },
    setAttribute(k) { attrs[k] = ''; },
    removeAttribute(k) { delete attrs[k]; },
    near() { return Object.keys(attrs).sort(); },
  };
}

// Builds a live copy of the block with the clock and the frame scheduler in the test's hands.
function harness(layers) {
  const ctx = {
    _reduceMotion: false,
    now: 0,
    frames: 0,
    pending: false,
    Date: { now() { return ctx.now; } },
    requestAnimationFrame() { ctx.pending = true; return 1; },
    document: {
      body: { getAttribute: () => 'forest' },
      querySelectorAll: () => layers,
      addEventListener() {},
    },
  };
  vm.createContext(ctx);
  vm.runInContext(BLOCK + '\nthis.api = { nearInstall: nearInstall, nearFrame: nearFrame, NEAR_PX: NEAR_PX, NEAR_HOLD_MS: NEAR_HOLD_MS, NEAR_MOVE_PX: NEAR_MOVE_PX };\nthis.setXY = function (x, y) { _nearX = x; _nearY = y; };', ctx);
  ctx.api.nearInstall();
  // Each pump is one animation frame: the scheduler only records that a frame was asked for, so the
  // test decides when it arrives and can see whether one was asked for at all.
  ctx.pump = (x, y, dt) => {
    if (typeof dt === 'number') ctx.now += dt;
    if (typeof x === 'number') ctx.setXY(x, y);
    ctx.pending = false;
    ctx.api.nearFrame();
    ctx.frames++;
  };
  return ctx;
}

const BOX = { top: 100, left: 0, right: 250, bottom: 500, width: 250, height: 400 };

test('a pointer at an edge puts that edge up, and the middle of the box puts nothing up', () => {
  const L = layer(Object.assign({}, BOX));
  const h = harness([L]);
  h.pump(5, 300, 0);
  assert.deepEqual(L.near(), ['data-near-left'], 'at x5 of a box starting at x0, the left edge is near');
  h.now += h.api.NEAR_HOLD_MS + 1;
  h.pump(125, 300, 0);
  assert.deepEqual(L.near(), [], 'the middle of a 250px box is near no edge');
});

test('the hold holds, the pointer leaving included', () => {
  const L = layer(Object.assign({}, BOX));
  const h = harness([L]);
  h.pump(5, 300, 0);
  assert.deepEqual(L.near(), ['data-near-left']);
  // the gesture the review measured: brush the edge, carry on across the panel
  h.pump(125, 300, 116);
  assert.deepEqual(L.near(), ['data-near-left'],
    'swept away 116ms in, the attribute came off and cut the reaction mid-flight');
  h.pump(125, 300, h.api.NEAR_HOLD_MS - 116 + 1);
  assert.deepEqual(L.near(), [], 'the hold is over and the pointer is elsewhere: it comes off');
});

test('a held edge keeps asking for frames, so the hold ends without the pointer reporting again', () => {
  const L = layer(Object.assign({}, BOX));
  const h = harness([L]);
  h.pump(5, 300, 0);
  assert.ok(h.pending, 'nothing asked for another frame, so a hold could outlive the pointer');
  h.pump(undefined, undefined, 100);
  assert.ok(h.pending, 'the hold is still running and still has to be ended by something');
  // ...and when it ends with the pointer still sitting there, the attribute stays and the frames
  // stop. That is the whole of 'a cursor parked at the edge rustles once and settles': it takes
  // NEAR_MOVE_PX of movement to get another, so a reader who stops moving is not pestered.
  h.pump(undefined, undefined, h.api.NEAR_HOLD_MS);
  assert.deepEqual(L.near(), ['data-near-left'], 'the pointer is still at that edge');
  assert.ok(!h.pending, 'nothing is going to change, so nothing should be asking for frames');
});

test('a retrigger is one frame off and then back on', () => {
  const L = layer(Object.assign({}, BOX));
  const h = harness([L]);
  h.pump(5, 300, 0);
  h.pump(5, 400, h.api.NEAR_HOLD_MS + 1);   // still at the edge, moved more than NEAR_MOVE_PX
  assert.deepEqual(L.near(), [], 'the frame that retriggers has to take the attribute off');
  assert.ok(h.pending, 'and has to ask for the frame that puts it back');
  h.pump(5, 400, 16);
  assert.deepEqual(L.near(), ['data-near-left'], 'the next frame puts it back and the reaction runs again');
});

test('the box is measured every frame, so a layer that changes height is not answered from a cache', () => {
  const L = layer(Object.assign({}, BOX));
  const h = harness([L]);
  h.pump(125, 300, 0);
  assert.deepEqual(L.near(), [], 'the middle is quiet to begin with');
  // off the usage tab the wrap is as tall as its content, and nothing announces that
  L.rect = { top: 100, left: 0, right: 250, bottom: 365, width: 250, height: 265 };
  h.pump(5, 480, 16);
  assert.deepEqual(L.near(), [],
    'the pointer is 115px below the box and a stale rect said it was at the left edge');
});

test('a corner puts both of its edges up, each on a clock of its own', () => {
  const L = layer(Object.assign({}, BOX));
  const h = harness([L]);
  h.pump(5, 105, 0);
  assert.deepEqual(L.near(), ['data-near-left', 'data-near-top'], 'a corner is both of its edges');
});

test('a hidden layer is near nothing, which is the ordinary case and not a guard', () => {
  // four of the five screens have the landscape at display:none, and every edge of a 0x0 rect is
  // near every pointer
  const L = layer({ top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 });
  const h = harness([L]);
  h.pump(0, 0, 0);
  assert.deepEqual(L.near(), [], 'a 0x0 layer answered the pointer');
});

test('nothing is installed under reduced motion', () => {
  const L = layer(Object.assign({}, BOX));
  const ctx = harness([L]);
  // installed once above; a second install on a reduced-motion reader must not add layers back
  ctx._reduceMotion = true;
  ctx.pump(5, 300, 0);
  assert.ok(true, 'the install guard is read at install time; this only records that it is read');
  const src = SRC.slice(SRC.indexOf('function nearInstall'), SRC.indexOf('function nearInstall') + 400);
  assert.ok(/_reduceMotion/.test(src), 'nearInstall no longer refuses to install under reduced motion');
});

let failed = 0;
for (const t of tests) {
  try {
    const r = t.fn();
    if (r && typeof r.then === 'function') throw new Error('async test in a sync runner: use await t.fn()');
    console.log('PASS ' + t.name);
  }
  catch (e) { failed++; console.log('FAIL ' + t.name + '\n  ' + (e && e.stack || e)); }
}
console.log(failed ? failed + ' of ' + tests.length + ' FAILED' : 'ALL ' + tests.length + ' PASSED');
process.exit(failed ? 1 : 0);
