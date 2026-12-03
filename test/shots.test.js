// THE LINE BETWEEN A PICTURE OF THIS PRODUCT AND A PICTURE OF SOMETHING MADE UP.
//
// tools/shoot-panels.mjs writes two kinds of file into two folders. media/ is the marketplace
// listing: the README serves those PNGs off raw.githubusercontent, so whatever lands there is what
// a stranger deciding whether to install this is looking at. tools/.measure is a scratch folder for
// geometry, and the figures in those shots are invented on purpose.
//
// The harness keeps the two apart with three rules, and all three are invisible in a diff:
//   1. media/usage-panel.png is written by ONE shot, and that shot reads this machine.
//   2. A shot carrying invented readings is a measuring shot and cannot write into media/.
//   3. A flag that invents a figure may not be combined with a shot that reads one.
// This suite is what makes them rules rather than intentions. The thing they prevent has already
// happened once in this file's history: an early draft of the invented-readings shot was called
// `usage-panel`, and one run of it would have replaced the listing's dashboard with a panel full
// of numbers nobody had ever had (tools/shoot-panels.mjs, MEASURING SHOTS).
//
// Run: node test/shots.test.js
'use strict';
const assert = require('assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');

const ROOT = path.join(__dirname, '..');
// the harness is a module, and importing it must not shoot anything: it guards its own main()
const TOOL = pathToFileURL(path.join(ROOT, 'tools', 'shoot-panels.mjs')).href;
const live = require(path.join(ROOT, 'tools', 'live-readings.cjs'));

const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

// A complete reading, as a push that passes every check: built here field by field so that adding
// a REQUIRED entry without adding it to this object fails loudly, instead of the check quietly
// becoming something no test ever satisfies
function wholeReading() {
  const sec = Math.floor(Date.now() / 1000);
  return {
    fh: { used_percentage: 42, resets_at: sec + 3600 },
    sd: { used_percentage: 61, resets_at: sec + 3 * 86400 },
    fable: { used_percentage: 12, resets_at: sec + 3 * 86400 },
    ctx: { used_percentage: 38, window: 200000 },
    today: { input: 1, output: 1, cache_creation: 0, cache_read: 0 },
    count: 3,
    last: { t: Date.now() - 1000 },
    firstT: Date.now() - 3600000,
    usageAt: Date.now() - 1000,
    credits: { balance: 10 },
    drive: 1.2,
    // the host says so on every push, and the five-hour check reads it: a reading that has not
    // arrived yet is not the same thing as a reading that does not exist
    usageLoading: false
  };
}

function run(mod) {
  const SHOTS = mod.SHOTS;

  // --- rule 1: one shot owns the listing's dashboard, and it is a reading ----------------------
  test('media/usage-panel.png is written by exactly one shot, and that shot reads this machine', () => {
    const owners = Object.keys(SHOTS).filter((k) => SHOTS[k].file === 'usage-panel');
    assert.deepEqual(owners, ['usage-live'],
      'usage-panel.png is the listing\'s dashboard; exactly one shot may write it');
    const shot = SHOTS['usage-live'];
    assert.equal(shot.live, true, 'the shot that writes it has to be the one that reads the machine');
    assert.ok(!shot.measure, 'and it is a listing shot, not a measuring one');
    assert.equal(shot.usage, undefined, 'a live shot carries no invented readings');
  });

  // --- rule 2: invented readings cannot reach the listing --------------------------------------
  test('every shot carrying invented readings is a measuring shot', () => {
    for (const [id, shot] of Object.entries(SHOTS)) {
      if (!shot.usage) continue;
      assert.equal(shot.measure, true,
        id + ' pushes a `usage` block, which is invented, so it may not be a listing shot');
    }
  });

  test('no live shot carries an invented reading, and no two shots share a file name', () => {
    const files = {};
    for (const [id, shot] of Object.entries(SHOTS)) {
      if (shot.live) assert.equal(shot.usage, undefined, id + ' is live and invents as well');
      assert.ok(!files[shot.file], shot.file + ' is written by both ' + files[shot.file] + ' and ' + id);
      files[shot.file] = id;
    }
  });

  test('the default run reaches neither a measuring shot nor a live one', () => {
    // what main() does with no --only. A live shot in the default run would make
    // `node tools/shoot-panels.mjs` depend on whose machine it is run on
    const def = Object.keys(SHOTS).filter((k) => !SHOTS[k].measure && !SHOTS[k].live);
    assert.ok(def.length >= 6, 'the listing still has its shots');
    assert.ok(def.indexOf('usage-live') < 0 && def.indexOf('measure-live') < 0);
    assert.ok(def.every((k) => SHOTS[k].file !== 'usage-panel'));
  });

  // --- the folder each kind lands in, asked of the rule itself ---------------------------------
  test('a live shot writes media/, a measuring shot writes tools/.measure', () => {
    const liveRun = mod.destination(['usage-live'], {});
    assert.equal(liveRun.measuring, false);
    assert.equal(path.basename(liveRun.outDir), 'media');
    assert.equal(liveRun.intoMedia.allowed, true);

    const measured = mod.destination(['measure-live'], {});
    assert.equal(measured.measuring, true);
    assert.equal(path.basename(measured.outDir), '.measure');

    const invented = mod.destination(['usage'], {});
    assert.equal(path.basename(invented.outDir), '.measure');
  });

  test('--out media cannot smuggle a measuring shot into the listing', () => {
    for (const only of [['measure-live'], ['usage'], ['mine']]) {
      const d = mod.destination(only, { out: 'media' });
      assert.equal(d.intoMedia.allowed, false, only[0] + ' got into media/ through --out');
    }
    // ...and a flag that turns a listing shot into a picture of a state does the same
    assert.equal(mod.destination(['wheel'], { out: 'media', plain: true }).intoMedia.allowed, false);
    assert.equal(mod.destination(['wheel'], { out: 'media', 'panel-theme': 'forest' }).intoMedia.allowed, false);
  });

  // --- rule 3: a reading with a thumb on it ----------------------------------------------------
  test('every flag that invents a figure is a flag the runner knows', () => {
    for (const k of mod.INVENTION_FLAGS) {
      assert.ok(mod.KNOWN.indexOf(k) >= 0,
        '--' + k + ' is listed as an invention but is not a flag any more; the guard is stale');
    }
  });

  test('the invented flags are spotted, and the harmless ones are not', () => {
    assert.deepEqual(mod.inventionsAskedFor({ pct: '95' }), ['pct']);
    assert.deepEqual(mod.inventionsAskedFor({ warn: true, stale: true }), ['warn', 'stale']);
    // the ones that say HOW to shoot rather than WHAT is on screen
    assert.deepEqual(mod.inventionsAskedFor({ theme: 'dark', width: '250', dpr: '2', still: true, keep: true, out: '/tmp/x', 'state-db': '/tmp/s.vscdb' }), []);
  });

  // --- what a live shot requires before it will draw -------------------------------------------
  test('a push with nothing in it is refused, and every reading is named', () => {
    assert.equal(live.missingReadings({}).length, live.REQUIRED.length);
    let err = null;
    try { live.checkRequired({}); } catch (e) { err = e; }
    assert.ok(err, 'an empty push has to be refused');
    assert.equal(err.refusal, true, 'a refusal says it is one, so the runner prints it as a sentence');
    for (const r of live.REQUIRED) {
      assert.ok(err.message.indexOf(r.what) >= 0, r.key + ' is required but is not named in the refusal');
      assert.ok(err.message.indexOf(r.from) >= 0, r.key + ' is named without saying where it comes from');
    }
  });

  test('a push with every reading in it is accepted', () => {
    const d = wholeReading();
    assert.deepEqual(live.missingReadings(d).map((m) => m.key), []);
    live.checkRequired(d);
  });

  test('each reading is required one at a time', () => {
    // one missing field is one refusal, which is what makes the message worth reading. A check
    // that only fired on an empty push would pass the suite above and never fire in use.
    // `fh` is the one reading allowed to be absent in one particular way, so it has its own
    // tests below rather than a line here
    for (const r of live.REQUIRED) {
      if (r.key === 'fh') continue;
      const d = wholeReading();
      assert.ok(r.key in d, r.key + ' is required but the whole reading above has no such field');
      d[r.key] = null;
      assert.deepEqual(live.missingReadings(d).map((m) => m.key), [r.key]);
    }
  });

  // --- the five-hour window: three states, and only one of them is drawable --------------------
  // An authenticated Ultra account has no five-hour limit (the plan changed on 2026-10-30) and
  // 1.32.0 gave the panel a screen for it. That screen is the product and may be published. The
  // other two ways `fh` can be absent are not screens, and the door opened for the first may not
  // let them through: that is the whole of what these three tests are for.
  test('an account that HAS no five-hour window is drawn', () => {
    const d = wholeReading();
    d.fh = null;                                   // no five-hour limit on this account
    assert.deepEqual(live.missingReadings(d).map((m) => m.key), [],
      'the no-window account is a shipped screen and has to be publishable');
    live.checkRequired(d);
  });

  test('a reading that has not arrived yet is still refused', () => {
    const d = wholeReading();
    d.fh = null;
    d.usageLoading = true;                         // the first answer is still in flight
    assert.deepEqual(live.missingReadings(d).map((m) => m.key), ['fh'],
      '"not known yet" must not pass as "there is none"');
  });

  test('a reading that failed outright is still refused', () => {
    // nothing was read at all: no five-hour AND no weekly. In `fh` alone this is indistinguishable
    // from the account above, which is why the check reads the other limit, the way the panel does
    const d = wholeReading();
    d.fh = null;
    d.sd = null;
    assert.deepEqual(live.missingReadings(d).map((m) => m.key).sort(), ['fh', 'sd'],
      '"nothing was read" must not pass as "there is none"');
    // ...and the same when the weekly reading is there but malformed
    const half = wholeReading();
    half.fh = null;
    half.sd = { resets_at: 1 };
    assert.ok(live.missingReadings(half).map((m) => m.key).indexOf('fh') >= 0);
  });

  test('the five-hour refusal says which two states it is about', () => {
    const fh = live.REQUIRED.find((r) => r.key === 'fh');
    assert.ok(fh, 'the five-hour window is one of the required readings');
    assert.match(fh.why, /has not arrived yet|usageLoading/);
    assert.match(fh.why, /HAS no five-hour window/);
  });

  // --- the storage boundary: readings travel, preferences do not -------------------------------
  test('only readings are restored from the editor\'s storage', () => {
    // A listing picture must not wear this machine's taste. The crabs chosen for each scene
    // (mascotSlotsV1), the agent nicknames and the rest are preferences, and the way they are kept
    // out is that they are never read in the first place.
    for (const k of ['mascotSlotsV1', 'agentNicknamesV1', 'agentRolesV1', 'agentAppearanceV1',
      'gameFavoritesV1', 'teamNameV1', 'agentDismissedV1']) {
      assert.ok(live.READING_KEYS.indexOf(k) < 0, k + ' is a preference and may not be restored');
    }
    assert.ok(live.READING_KEYS.indexOf('usageCacheV1') >= 0);
    assert.ok(live.READING_KEYS.indexOf('creditLedgerV1') >= 0);
    // and one key is read out of the whole database, which holds every extension's storage
    assert.equal(live.STORE_KEY, 'saegim.claude-usage-crab');
  });
}

// --- run --------------------------------------------------------------------------------------
// The harness is an ES module and this suite is not, so the table has to be imported rather than
// required, and that is a promise. Everything after it is the same sync runner as the others.
import(TOOL).then((mod) => {
  run(mod);
  let failed = 0;
  for (const t of tests) {
    try { t.fn(); console.log('PASS ' + t.name); }
    catch (e) { failed++; console.log('FAIL ' + t.name + '\n  ' + (e && e.stack || e)); }
  }
  console.log(failed ? failed + ' of ' + tests.length + ' FAILED' : 'ALL ' + tests.length + ' PASSED');
  process.exit(failed ? 1 : 0);
}).catch((e) => { console.log('FAIL could not load the harness\n  ' + (e && e.stack || e)); process.exit(1); });
