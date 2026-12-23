// THE CUT THAT tools/record-room.mjs MAKES, and the two refusals it shares with the stills.
//
// The listing's moving picture (media/agents-room.gif) is real readings played into the real page,
// and the one edit is time: readings with the same people in the same states are one state, and
// the loop runs from the empty room before the first arrival to the first empty room after it.
// That is invisible in a diff and easy to get subtly wrong (the first draft refused a capture that
// began with another session's agent already in the room, which is the ordinary case when other
// sessions share the folder), so it is pinned here on readings built by hand.
//
// Run: node test/record-room.test.js
'use strict';
const assert = require('assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');

const ROOT = path.join(__dirname, '..');
// importing the recorder must not start Chrome: it guards its own entry point
const TOOL = pathToFileURL(path.join(ROOT, 'tools', 'record-room.mjs')).href;

const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

const CREW = [{ name: 'a' }, { name: 'b' }, { name: 'c' }, { name: 'd' }];
// one reading: who is in the room, as [key, agent, state] triples
function reading(people, extra) {
  return {
    file: 'r_' + (reading.n = (reading.n || 0) + 1) + '.json',
    data: Object.assign({
      agents: CREW,
      agentActivity: { instances: people.map(([key, agent, state]) => ({ key, agent, state: state || 'active', desc: 'typed by somebody' })) }
    }, extra || {})
  };
}
const shape = (runs) => runs.map((r) => r.sig || 'empty');

function run(mod) {
  const { cutLoop } = mod;

  test('identical consecutive readings are one state; the order is kept', () => {
    const runs = cutLoop([reading([]), reading([]), reading([['k1', 'a']]), reading([['k1', 'a']]),
      reading([['k1', 'a', 'done']]), reading([])]);
    assert.deepEqual(shape(runs), ['empty', 'k1:active', 'k1:done', 'empty']);
  });

  test('only NEIGHBOURS merge: one agent alone, joined, then alone again is three states', () => {
    const runs = cutLoop([reading([]), reading([['k1', 'a']]), reading([['k1', 'a'], ['k2', 'b']]),
      reading([['k1', 'a']]), reading([])]);
    assert.deepEqual(shape(runs), ['empty', 'k1:active', 'k1:active,k2:active', 'k1:active', 'empty']);
  });

  test('the cut ends at the first empty room after the first arrival; a second visit is not kept', () => {
    const runs = cutLoop([reading([]), reading([['k1', 'a']]), reading([]), reading([['k3', 'c']]), reading([])]);
    assert.deepEqual(shape(runs), ['empty', 'k1:active', 'empty']);
  });

  test('a capture that opens with somebody already in the room is trimmed, not refused', () => {
    // another session's agent was running when the capture started (the case the first draft refused)
    const runs = cutLoop([reading([['x', 'b']]), reading([]), reading([['k1', 'a']]), reading([])]);
    assert.deepEqual(shape(runs), ['empty', 'k1:active', 'empty']);
  });

  test('a recording that never empties again is refused: a GIF loops', () => {
    assert.throws(() => cutLoop([reading([]), reading([['k1', 'a']]), reading([['k1', 'a', 'done']])]),
      (e) => e.refusal && /start and end with an empty room/.test(e.message));
  });

  test('a recording with nobody in it is refused', () => {
    assert.throws(() => cutLoop([reading([]), reading([])]), (e) => e.refusal);
  });

  test('a stuck run anywhere in the capture is refused: the Waiting block prints typed task text', () => {
    // even outside the stretch the loop keeps, because the capture is one decision
    assert.throws(() => cutLoop([reading([]), reading([['k1', 'a']]), reading([]), reading([['k2', 'b', 'stuck']])]),
      (e) => e.refusal && /agentActivity\.stuck/.test(e.message));
  });

  test('a crew of fewer than four is refused, the same floor as the still', () => {
    const thin = (people) => reading(people, { agents: [{ name: 'a' }] });
    assert.throws(() => cutLoop([thin([]), thin([['k1', 'a']]), thin([])]),
      (e) => e.refusal && /fewer than four/.test(e.message));
  });
}

import(TOOL).then((mod) => {
  run(mod);
  let failed = 0;
  for (const t of tests) {
    try { t.fn(); console.log('PASS ' + t.name); }
    catch (e) { failed++; console.log('FAIL ' + t.name + '\n  ' + (e && e.stack || e)); }
  }
  console.log(failed ? failed + ' of ' + tests.length + ' FAILED' : 'ALL ' + tests.length + ' PASSED');
  process.exit(failed ? 1 : 0);
}).catch((e) => { console.log('FAIL could not load the recorder\n  ' + (e && e.stack || e)); process.exit(1); });
