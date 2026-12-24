// Host wiring for the crab's games: the real activate() and webview message handler under a fake vscode.
// No dependencies: node's assert only. Run: node test/host.test.js
// A temp HOME stands in for ~/.claude, so no real transcript or credential is touched.
'use strict';
const assert = require('assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');

const ROOT = path.join(__dirname, '..');
const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cuc-host-'));
fs.mkdirSync(path.join(HOME, '.claude', 'projects'), { recursive: true });
// A signed-in account, so sharing consent (which is per account) has an account to be about.
// Beside .claude, not inside it: that is where Claude Code keeps this file (claudedir.js)
fs.writeFileSync(path.join(HOME, '.claude.json'), JSON.stringify({ oauthAccount: { accountUuid: 'u-host-test' } }));
process.env.HOME = HOME; // extension.js reads os.homedir() when it loads
// A real CLAUDE_CONFIG_DIR on the machine running the tests would outrank the temp HOME, which is
// the whole point of it (claudedir.js), so this lane states that it has none
delete process.env.CLAUDE_CONFIG_DIR;
process.env.CUC_TEST = '1'; // exposes _test.setBjSeeds / setHlSeeds / setSeeds, used to pick the cards

// --- fake vscode ------------------------------------------------------------------------
const noop = () => ({ dispose() {} });
let provider = null;
let statusBar = null;   // the status bar item activate() makes, so a test can read its text
// Settings, empty: every reader gets the declared default unless a test puts a key in here. A
// setting that is only ever its default cannot tell "this mode prints the week" from "every mode
// prints the week", which is what the no-window fallback is about
const config = {};
const logged = []; // the output channel, kept: a fault the player is not shown has to be findable here
const opened = []; // every URI the host handed vscode.env.openExternal
const vscode = {
  window: {
    createOutputChannel: () => ({ appendLine: (l) => logged.push(l), show() {}, dispose() {} }),
    // kept, because what it PRINTS is a test: an account with no five-hour window used to leave
    // this saying "loading…" for ever (see the status-bar test at the end of this file)
    createStatusBarItem: () => (statusBar = { show() {}, hide() {}, dispose() {} }),
    registerWebviewViewProvider: (id, p) => { provider = p; return noop(); },
    onDidChangeWindowState: noop,
    setStatusBarMessage() {}, showInformationMessage() {}, showWarningMessage() {}
  },
  commands: { executeCommand: () => Promise.resolve(), registerCommand: noop },
  // what the Christmas letter's address opens. Kept, because WHERE it goes is the test
  env: { openExternal: (u) => { opened.push(String(u)); return Promise.resolve(true); } },
  workspace: { onDidChangeConfiguration: noop, getConfiguration: () => ({ get: (k, d) => (k in config ? config[k] : d), update: () => Promise.resolve() }), workspaceFolders: undefined },
  Uri: {
    joinPath: (base, ...p) => ({ fsPath: path.join(base.fsPath, ...p), toString() { return 'file://' + this.fsPath; } }),
    parse: (str) => ({ toString() { return str; } })
  },
  StatusBarAlignment: { Left: 1 },
  ConfigurationTarget: { Global: 1 },
  ThemeColor: function () {}
};

function memento(init) {
  const data = Object.assign({}, init);
  return {
    data,
    get: (k, d) => (k in data ? data[k] : d),
    update: (k, v) => { data[k] = v === undefined ? undefined : JSON.parse(JSON.stringify(v)); return Promise.resolve(); }
  };
}

const LEDGER = 'creditLedgerV1';
// three minutes ago: inside the seven days a stored stamp may claim, and past the five minutes the
// panel calls stale, so the one number this pins is the stamp itself and not a rounding of it
const RESTORED_AT = Date.now() - 3 * 60 * 1000;
const START_CREDITS = 1000; // 10M input tokens = 1,000 credits (10,000 weighted tokens a credit)
const gs = memento({
  agentXpV2: { agents: {}, seen: {}, backfilled: true },
  [LEDGER]: { days: { '2026-09-01': { input: 10000000, output: 0, cache_creation: 0, cache_read: 0 } }, backfilled: true, sweptAt: Date.now() },
  // what a PC upgrading from 1.28.0 holds: one answer, for no particular account
  teamShareV1: true,
  teamAskedV1: 1760000000000,
  // A last-good usage reading, as a window that has run before leaves behind. It is here rather
  // than in the test that reads it because the restore happens once, inside activate(), and the
  // thing being checked is that the stamp survives that path: a new window draws these figures
  // instantly and the panel's freshness row is the only thing that can say when they were read
  usageCacheV1: { at: RESTORED_AT, value: { five_hour: { used_percentage: 42, resets_at: Math.floor(Date.now() / 1000) + 3600 }, seven_day: { used_percentage: 61, resets_at: Math.floor(Date.now() / 1000) + 3 * 86400 }, fable: null } },
  // A PACE SERIES FOR THE WEEK THE RESTORED READING ABOVE BELONGS TO (forecast.js). Here for the
  // same reason: four points of gain take hours to earn and the load happens once, inside
  // activate(), so a test that built this itself would be testing the module and not the wiring.
  // Twenty-one rows, one per whole point, 41% to 61% over exactly the twenty-four hours the weekly
  // span floor asks for, ending a minute ago so the pace still counts as the current one. That is
  // 0.83 points an hour against the 39 points left, which is a wall about 47 hours out, inside the
  // three days this window has to run: the one shape that makes the sentence exist at all
  forecastV1: {
    seven_day: {
      r: (Math.floor(Date.now() / 1000) + 3 * 86400) * 1000,
      rows: Array.from({ length: 21 }, (_, i) => ({
        p: 41 + i,
        at: Date.now() - 60 * 1000 - (20 - i) * (24 * 3600 * 1000 / 20)
      }))
    }
  }
});

const origLoad = Module._load;
Module._load = function (req) { return req === 'vscode' ? vscode : origLoad.apply(this, arguments); };
const ext = require(path.join(ROOT, 'extension.js'));
const bj = require(path.join(ROOT, 'blackjack.js'));
const hl = require(path.join(ROOT, 'highlow.js'));
const whmod = require(path.join(ROOT, 'wheel.js'));
// first seed (from a fixed list) whose deal matches `want`
function findSeed(tag, want) {
  for (let i = 0; i < 5000; i++) { const seed = tag + i; if (want(bj.newRound({ seed, bet: 10 }))) return seed; }
  throw new Error('no seed for ' + tag);
}
const context = { subscriptions: [], globalState: gs, workspaceState: memento({}), secrets: { get: async () => undefined, delete: async () => {} }, extensionUri: { fsPath: ROOT } };
ext.activate(context);

// --- fake webview -------------------------------------------------------------------------
const posted = [];
let onMessage = null;
const webview = {
  cspSource: 'csp',
  asWebviewUri: (u) => u,
  onDidReceiveMessage: (f) => { onMessage = f; return noop(); },
  postMessage: (m) => { posted.push(m); return Promise.resolve(true); }
};
provider.resolveWebviewView({ webview, visible: true, onDidChangeVisibility: noop });

// Sends one message, returns the game reply it produced
function send(msg) {
  const from = posted.length;
  onMessage(msg);
  const replies = posted.slice(from).filter((m) => m.type === msg.type);
  assert.equal(replies.length, 1, 'one reply per message');
  return replies[0];
}
const bank = () => (gs.data[LEDGER].bank || {});
const bankSum = (f) => Object.values(bank()).reduce((s, c) => s + c[f], 0);
const lastHeaderBalance = () => posted.filter((m) => m.type === 'data').pop().data.credits.balance;

const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

// The settings really reach the readers: the fake vscode hands back every setting's default, so
// claudeUsage.configDir is empty, there is no CLAUDE_CONFIG_DIR, and the directory is this lane's
// temp HOME. A resolver nothing calls would leave this pointing at the real ~/.claude
test('the configuration directory is resolved, not hard-coded', () => {
  const cp = ext._test.claudePaths();
  assert.equal(cp.source, 'default');
  assert.equal(cp.dir, path.join(HOME, '.claude'));
  assert.equal(cp.projects, path.join(HOME, '.claude', 'projects'));
  assert.equal(cp.configJson, path.join(HOME, '.claude.json'));
  // and the ledger records which directory it was counted from, so a moved one is counted again
  assert.equal(gs.data.creditSweepDirV1, undefined); // not until a sweep finishes
});

// Sharing consent is about who will see the row, and that is the account, not this PC. These run
// against the real activate() that has just happened, so they also assert the upgrade path.
test('the one answer a PC upgrading from 1.28.0 held is now this account\'s answer', () => {
  const key = ext._test.teamCfg().key;
  assert.match(key, /^acct-[0-9a-f]{40}$/);      // a hash: the account id itself is never stored
  assert.ok(!JSON.stringify(gs.data).includes('u-host-test'));
  assert.equal(ext._test.shareConsent(key), true);
  assert.equal(ext._test.teamCfg().on, true);
  assert.equal(gs.data.teamShareMovedV1, true);
  // The older keys are KEPT. 1.30.0 deleted them here, which is tidy until the copy does not land:
  // a PC that had been sharing for weeks was asked to Share again with nothing left in storage to
  // say it ever had. They are the record of a choice already made, and teamAsk reads one as a last
  // resort before the question appears, so deleting them would remove that fallback too.
  assert.equal(gs.data.teamShareV1, true);
  assert.ok(gs.data.teamAskedV1);
});

test('a second account inherits nothing and starts off, answered or not', () => {
  const mine = ext._test.teamCfg().key;
  const other = 'acct-' + 'b'.repeat(40);
  assert.equal(ext._test.shareConsent(other), undefined); // never asked, which is not a no
  assert.equal(ext._test.setShareConsent(other, true), true);
  assert.equal(ext._test.shareConsent(other), true);
  assert.equal(ext._test.shareConsent(mine), true);       // and the first one is untouched
  ext._test.setShareConsent(other, false);
  assert.equal(ext._test.shareConsent(other), false);      // asked and declined, not "unasked"
  assert.equal(ext._test.shareConsent(mine), true);
  assert.equal(ext._test.teamCfg().on, true);             // `on` is only ever about this account
  ext._test.setShareConsent(mine, false);
  assert.equal(ext._test.teamCfg().on, false);
  ext._test.setShareConsent(mine, true);
});

test('a hand-edited consent store cannot put anything but an account\'s answer in', () => {
  const mine = ext._test.teamCfg().key;
  gs.update('teamShareByAccountV1', JSON.parse(
    '{"' + mine + '":true,"acct-short":true,"__proto__":true,"' + 'acct-' + 'c'.repeat(40) + '":"yes"}'));
  const m = ext._test.shareMap();
  assert.deepEqual(Object.keys(m), [mine]);
  assert.equal(ext._test.shareConsent('acct-short'), undefined);
  assert.equal(ext._test.shareConsent(null), undefined);
  assert.equal(({}).teamShareByAccountV1, undefined); // nothing reached Object.prototype
  assert.equal(ext._test.setShareConsent('nonsense', true), false);
});

test('open with no round: phase bet, full balance', () => {
  const r = send({ type: 'bj', op: 'open' });
  assert.equal(r.state.phase, 'bet');
  assert.equal(r.balance, START_CREDITS);
  assert.equal(r.error, undefined);
});

test('bad bets are refused and change nothing', () => {
  for (const bet of [9, 10.5, '10', null, -10, START_CREDITS + 1]) {
    const r = send({ type: 'bj', op: 'deal', bet });
    assert.ok(r.error, 'bet ' + JSON.stringify(bet));
    assert.equal(r.state.phase, 'bet');
  }
  assert.deepEqual(bank(), {});
});

test('rounds settle once into the bank, the balance and the header', () => {
  let expected = START_CREDITS;
  for (let i = 0; i < 25; i++) {
    let r = send({ type: 'bj', op: 'deal', bet: 10 });
    assert.equal(r.error, undefined);
    assert.ok(r.state.seq.length >= 4, 'the deal is in seq');
    while (r.state.phase === 'player') r = send({ type: 'bj', op: 'stand' });
    assert.equal(r.state.phase, 'done');
    expected += r.state.net;
    assert.equal(r.balance, expected);
    assert.equal(lastHeaderBalance(), expected);
    assert.equal(bankSum('hands'), i + 1);
    assert.equal(bankSum('won') - bankSum('lost'), expected - START_CREDITS);
    // anything after settlement is refused and does not settle again
    const again = send({ type: 'bj', op: 'stand' });
    assert.ok(again.error);
    assert.equal(bankSum('hands'), i + 1);
  }
  assert.equal(Object.keys(bank()).length, 1, 'one replica for this activation');
  assert.match(Object.keys(bank())[0], /^[0-9a-f]{16}$/);
});

test('a deal during a round is refused; open resumes the round without replaying seq', () => {
  let r;
  for (let i = 0; i < 50; i++) {
    r = send({ type: 'bj', op: 'deal', bet: 10 });
    if (r.state.phase === 'player') break;
  }
  assert.equal(r.state.phase, 'player');
  const refused = send({ type: 'bj', op: 'deal', bet: 10 });
  assert.equal(refused.error, 'a round is already in progress');
  assert.deepEqual(refused.state.hands, r.state.hands);
  const reopened = send({ type: 'bj', op: 'open' });
  assert.deepEqual(reopened.state.hands, r.state.hands);
  assert.deepEqual(reopened.state.seq, []);
  while (r.state.phase === 'player') r = send({ type: 'bj', op: 'stand' });
});

test('double and split need the extra stake inside the balance', () => {
  // over half the balance: a second stake of the same size cannot fit. Recomputed each try,
  // because a round that ends at once (a natural on either side) moves the balance
  let r, bet;
  for (let i = 0; i < 50; i++) {
    bet = Math.floor(send({ type: 'bj', op: 'open' }).balance / 2) + 1;
    r = send({ type: 'bj', op: 'deal', bet });
    assert.equal(r.error, undefined);
    if (r.state.phase === 'player') break;
  }
  assert.equal(r.state.phase, 'player');
  assert.equal(r.state.can.double, false);
  assert.equal(r.state.can.split, false);
  const d = send({ type: 'bj', op: 'double' });
  assert.equal(d.error, 'not enough credits');
  assert.equal(d.state.hands[0].bet, bet);
  while (r.state.phase === 'player') r = send({ type: 'bj', op: 'stand' });
});

// The mirror of the test above, and the only thing holding heldBy()'s "my own stake does not count
// against me": with nothing else live, half the purse is a bet that still leaves room to double.
// Counting the round's own stake as held would take it out of the budget twice and refuse the double
test('with no other game live, half the balance still leaves room to double', () => {
  const seed = findSeed('dbl-', (st) => st.phase === 'player' && bj.act(st, 'double').net >= 0);
  ext._test.setBjSeeds(() => seed);
  try {
    assert.equal(send({ type: 'hl', op: 'open' }).state.phase, 'bet', 'no high-low run is holding anything');
    const balance = send({ type: 'bj', op: 'open' }).balance;
    const bet = Math.floor(balance / 2);
    const r = send({ type: 'bj', op: 'deal', bet });
    assert.equal(r.error, undefined);
    assert.equal(r.state.phase, 'player');
    assert.equal(r.state.can.double, true, 'bet ' + bet + ' of ' + balance);
    const d = send({ type: 'bj', op: 'double' });
    assert.equal(d.error, undefined);
    assert.equal(d.state.hands[0].bet, bet * 2);
  } finally { ext._test.setBjSeeds(null); }
});

test('a deal that settles at once (a natural or the peek) is banked, and the reply comes before the push', () => {
  const seed = findSeed('natural-', (st) => st.phase === 'done' && st.net !== 0);
  ext._test.setBjSeeds(() => seed);
  try {
    const hands = bankSum('hands'), net = bankSum('won') - bankSum('lost'), from = posted.length;
    const r = send({ type: 'bj', op: 'deal', bet: 10 });
    assert.equal(r.state.phase, 'done');
    assert.equal(bankSum('hands'), hands + 1);
    assert.equal(bankSum('won') - bankSum('lost'), net + r.state.net);
    const kinds = posted.slice(from).map((m) => m.type);
    assert.ok(kinds.indexOf('bj') >= 0 && kinds.indexOf('data') > kinds.indexOf('bj'), 'order ' + kinds.join(','));
  } finally { ext._test.setBjSeeds(null); }
});

test('a bet equal to the whole balance is allowed', () => {
  // a live hand that standing does not lose, so the tests after this one still have credits
  const seed = findSeed('live-', (st) => st.phase === 'player' && bj.act(st, 'stand').net >= 0);
  ext._test.setBjSeeds(() => seed);
  try {
    const all = send({ type: 'bj', op: 'open' }).balance;
    let r = send({ type: 'bj', op: 'deal', bet: all });
    assert.equal(r.error, undefined);
    assert.equal(r.state.bet, all);
    while (r.state.phase === 'player') r = send({ type: 'bj', op: 'stand' });
  } finally { ext._test.setBjSeeds(null); }
});

test('nothing a live reply carries re-deals the shoe; the seed arrives at done, apart from the id', () => {
  let live = 0;
  for (let i = 0; i < 60; i++) {
    let r = send({ type: 'bj', op: 'deal', bet: 10 });
    if (r.state.phase !== 'player') continue;
    live++;
    const leaves = [];
    (function walk(x) { if (x == null) return; if (typeof x !== 'object') { leaves.push(String(x)); return; } for (const k in x) { leaves.push(k); walk(x[k]); } })(r);
    assert.equal('seed' in r.state, false);
    while (r.state.phase === 'player') r = send({ type: 'bj', op: 'stand' });
    const real = JSON.stringify(bj.newRound({ seed: r.state.seed, bet: 10 }).shoe.slice(0, 12));
    assert.notEqual(r.state.id, r.state.seed);
    for (const leaf of leaves) assert.notEqual(JSON.stringify(bj.newRound({ seed: leaf, bet: 10 }).shoe.slice(0, 12)), real);
  }
  assert.ok(live > 30);
});

// --- high-low --------------------------------------------------------------------------
// The safest call the board offers: whichever side the shoe prices nearer to 1
const safest = (st) => (st.odds.lower == null || (st.odds.higher != null && st.odds.higher <= st.odds.lower) ? 'higher' : 'lower');

// Pins the seed of the NEXT high-low run to one whose deal matches `want`.
// A seed does not name a run by itself: the host carries the shoe from run to run, and the same
// seed shuffling a different deck deals different cards (seed 'won-0' opens on an ace off a fresh
// shoe and on a four off the 311 cards the next run gets). So the search has to run against the
// deck the host is about to use, which _test.hlDeck() hands over
function pinHl(tag, want) {
  const deck = ext._test.hlDeck();
  for (let i = 0; i < 4000; i++) {
    const seed = tag + i;
    if (want(hl.newRun({ seed, bet: 100, deck }))) { ext._test.setHlSeeds(() => seed); return seed; }
  }
  throw new Error('no seed for ' + tag);
}
// A run whose first call lands, so the test keeps its stake
const pinWinner = (tag) => pinHl(tag, (st) => hl.act(st, safest(hl.view(st))).streak === 1);

test('hl open with no run: phase bet, nothing on the table', () => {
  const r = send({ type: 'hl', op: 'open' });
  assert.equal(r.state.phase, 'bet');
  assert.equal(r.state.card, null);
  assert.equal(r.error, undefined);
  assert.equal(r.balance, send({ type: 'bj', op: 'open' }).balance, 'one purse, one number');
});

test('hl bad bets are refused and change nothing', () => {
  const hands = bankSum('hands');
  const balance = send({ type: 'hl', op: 'open' }).balance;
  for (const bet of [9, 10.5, '10', null, undefined, NaN, -10, Infinity, balance + 1]) {
    const r = send({ type: 'hl', op: 'deal', bet });
    assert.ok(r.error, 'bet ' + JSON.stringify(bet));
    assert.equal(r.state.phase, 'bet');
  }
  assert.equal(bankSum('hands'), hands);
  assert.equal(send({ type: 'hl', op: 'open' }).balance, balance);
});

test('hl runs settle once into the bank, the balance and the header', () => {
  let expected = send({ type: 'hl', op: 'open' }).balance;
  try {
    for (let i = 0; i < 25; i++) {
      pinHl('bank-' + i, () => true); // any run will do, it just has to be the same one every time
      const hands = bankSum('hands');
      let r = send({ type: 'hl', op: 'deal', bet: 10 });
      assert.equal(r.error, undefined);
      assert.equal(r.state.pot, 10, 'the pot opens at the bet');
      assert.equal(bankSum('hands'), hands, 'a live run has settled nothing');
      // one call, then take whatever is left
      r = send({ type: 'hl', op: safest(r.state) });
      if (r.state.phase === 'play') r = send({ type: 'hl', op: 'cashout' });
      assert.equal(r.state.phase, 'done');
      assert.equal(r.state.net, r.state.pot - 10);
      expected += r.state.net;
      assert.equal(r.balance, expected);
      assert.equal(lastHeaderBalance(), expected);
      assert.equal(bankSum('hands'), hands + 1);
      // anything after settlement is refused and does not settle again
      const again = send({ type: 'hl', op: 'higher' });
      assert.equal(again.error, 'no run in progress');
      assert.equal(bankSum('hands'), hands + 1);
    }
  } finally { ext._test.setHlSeeds(null); }
  assert.equal(Object.keys(bank()).length, 1, 'both games share this activation\'s one bank key');
});

test('hl: a deal during a run is refused; open resumes it with nothing to replay', () => {
  pinWinner('resume-');
  try {
    const r = send({ type: 'hl', op: 'deal', bet: 10 });
    assert.equal(r.state.phase, 'play');
    const refused = send({ type: 'hl', op: 'deal', bet: 10 });
    assert.equal(refused.error, 'a run is already in progress');
    assert.deepEqual(refused.state.card, r.state.card);
    const reopened = send({ type: 'hl', op: 'open' });
    assert.deepEqual(reopened.state.card, r.state.card);
    assert.equal('seq' in reopened.state, false, 'one card a move: a high-low state has no sequence to pace');
    assert.equal(reopened.state.can.cashout, false, 'nothing called yet, so there is nothing to take');
    assert.equal(send({ type: 'hl', op: 'cashout' }).error, 'call the card first');
    const won = send({ type: 'hl', op: safest(reopened.state) });
    assert.equal(won.state.streak, 1);
    assert.equal(send({ type: 'hl', op: 'cashout' }).state.phase, 'done');
  } finally { ext._test.setHlSeeds(null); }
});

test('hl: cashing out pays the pot and the reply comes before the push', () => {
  // a run whose first call lands on a side the shoe prices well above 1, so the pot really grows
  pinHl('rich-', (st) => {
    const v = hl.view(st);
    const dear = v.odds.higher > v.odds.lower ? 'higher' : 'lower';
    return v.odds[dear] > 2 && hl.act(st, dear).streak === 1;
  });
  try {
    const before = send({ type: 'hl', op: 'open' }).balance;
    const opened = send({ type: 'hl', op: 'deal', bet: 100 });
    const dear = opened.state.odds.higher > opened.state.odds.lower ? 'higher' : 'lower';
    const from = posted.length;
    const called = send({ type: 'hl', op: dear });
    assert.equal(called.state.phase, 'play');
    assert.ok(called.state.pot > 100, 'a dear call that lands pays more than the bet: ' + called.state.pot);
    assert.equal(called.balance, before, 'nothing settles until the run ends');
    const out = send({ type: 'hl', op: 'cashout' });
    assert.equal(out.state.ended, 'cashout');
    assert.equal(out.state.net, out.state.pot - 100);
    assert.equal(out.balance, before + out.state.net);
    const kinds = posted.slice(from).map((m) => m.type);
    assert.ok(kinds.indexOf('hl') >= 0 && kinds.indexOf('data') > kinds.indexOf('hl'), 'order ' + kinds.join(','));
  } finally { ext._test.setHlSeeds(null); }
});

test('hl: a wrong call costs the opening bet and nothing else', () => {
  // the first call misses, after the pot had already grown once
  pinHl('miss-', (st) => {
    const one = hl.act(st, safest(hl.view(st)));
    if (one.streak !== 1 || one.pot <= 100) return false; // a clamped or floored call leaves the pot flat
    const v = hl.view(one);
    const wrong = v.odds.higher > v.odds.lower ? 'higher' : 'lower'; // the dear side, the one that usually misses
    return v.odds[wrong] != null && hl.act(one, wrong).ended === 'wrong';
  });
  try {
    const before = send({ type: 'hl', op: 'open' }).balance;
    const opened = send({ type: 'hl', op: 'deal', bet: 100 });
    const grown = send({ type: 'hl', op: safest(opened.state) });
    assert.ok(grown.state.pot > 100, 'pot ' + grown.state.pot);
    const dear = grown.state.odds.higher > grown.state.odds.lower ? 'higher' : 'lower';
    const lost = send({ type: 'hl', op: dear });
    assert.equal(lost.state.phase, 'done');
    assert.equal(lost.state.ended, 'wrong');
    assert.equal(lost.state.pot, 0, 'the grown pot was never the player\'s');
    assert.equal(lost.state.net, -100, 'only the opening bet goes');
    assert.equal(lost.balance, before - 100);
    assert.equal(lost.state.history[lost.state.history.length - 1].result, 'lose');
  } finally { ext._test.setHlSeeds(null); }
});

test('hl: the shoe carries from one run into the next', () => {
  let left = ext._test.hlDeck().length;
  assert.ok(left > 0 && left < 312, 'earlier runs left a part-used shoe: ' + left);
  try {
    for (let i = 0; i < 5; i++) {
      const before = left;
      const deck = ext._test.hlDeck();
      const seed = pinWinner('carry-' + i);
      const r = send({ type: 'hl', op: 'deal', bet: 10 });
      assert.equal(r.error, undefined);
      // the run dealt off exactly the deck the host was holding, not a fresh shoe: the same seed
      // on a fresh 312 gives a different card
      assert.deepEqual(r.state.card, hl.view(hl.newRun({ seed, bet: 10, deck })).card, 'the carried deck is what got shuffled');
      const won = send({ type: 'hl', op: safest(r.state) });
      assert.equal(won.state.streak, 1);
      assert.equal(send({ type: 'hl', op: 'cashout' }).state.phase, 'done');
      left = ext._test.hlDeck().length;
      // the same shoe, two cards shorter, or a fresh one once it got short. The cut is judged on the
      // deck the run was handed (`before`), not on what it left: measured the other way, a deck of
      // 21 or 22 would accept a reshuffle the engine must not have made
      assert.ok(left === before - 2 || (before < hl.MIN_DECK && left === 310), 'shoe ' + before + ' -> ' + left);
    }
  } finally { ext._test.setHlSeeds(null); }
});

// Three live stakes against one purse. Each game takes every credit the other two have not
// reserved, which is the tightest the purse can be: with heldBy() blind to any one of them, two
// losing rounds would take the balance under zero.
//
// THREE AND NOT TWO, deliberately, and this is the one test that needs a third table. Two live
// stakes cannot tell "the balance minus what the OTHERS hold" from "the balance minus what the
// other one holds": both read the same with one other game on the floor. The third stake is what
// makes heldBy() a sum. The third used to be draw poker; it went on 2026-11-13 and the wheel took
// the seat, because what the test needs of it is only that a deal leaves a round LIVE (so its stake
// is held) and that the round can be settled for its bet back.
//
// All three are pinned to outcomes that give the bet back (a blackjack push, a high-low call that
// lands, a wheel that stops on a times-one slice), so the purse ends each pass where it began and
// twenty passes cannot dry it out.
//
// THE WHEEL TAKES BETS IN STEPS OF TWO (wheel.js, BET_STEP), so it is the stake that is rounded and
// blackjack is the one squeezed into exactly what is left. The other way round, the squeeze would
// have to ask for an odd number and be refused for its step rather than for the money, which is a
// different refusal and would quietly stop testing the purse
test('three games, one purse: each is bet against what the other two left', () => {
  const push = findSeed('push3-', (st) => {
    if (st.phase !== 'player') return false;
    const stood = bj.act(st, 'stand');
    return stood.phase === 'done' && stood.net === 0;
  });
  // A spin that stops on a times-one slice hands the bet straight back. `net` there is
  // (bet / BET_STEP) * halves - bet with halves = 2, so it is 0 for EVERY legal bet and one seed
  // found against a probe bet keeps the promise at whatever the loop stakes
  const pinWh = (tag) => {
    for (let i = 0; i < 5000; i++) {
      const seed = tag + i;
      const st = whmod.newRound({ seed, id: 't', bet: whmod.MIN_BET });
      if (whmod.act(st, { op: 'spin', risk: 'mild' }).net === 0) { ext._test.setSeeds('wh', () => seed); return seed; }
    }
    throw new Error('no wheel seed that stops on a times-one slice');
  };
  let low = Infinity, all3 = 0;
  const check = (r) => {
    assert.ok(r.balance >= 0, 'the purse went to ' + r.balance);
    assert.equal(r.balance, START_CREDITS + bankSum('won') - bankSum('lost'), 'balance is the bank');
    low = Math.min(low, r.balance);
    return r;
  };
  ext._test.setBjSeeds(() => push);
  try {
    for (let i = 0; i < 20; i++) {
      const balance = check(send({ type: 'wh', op: 'open' })).balance;
      assert.ok(balance >= 60, 'three stakes of at least ten need this much: ' + balance);
      const third = Math.floor(balance / 3);
      const whBet = third - (third % whmod.BET_STEP);   // the wheel's step, taken off the top
      assert.ok(whBet >= whmod.MIN_BET, 'the wheel needs this much: ' + whBet);
      // the wheel holds a third open
      pinWh('three-wh-' + i + '-');
      let w = check(send({ type: 'wh', op: 'deal', bet: whBet }));
      assert.equal(w.error, undefined);
      assert.equal(w.state.phase, 'spin', 'the placed wheel is live, so its stake stays held');
      // high-low holds another third
      pinWinner('three-hl-' + i);
      let h = check(send({ type: 'hl', op: 'deal', bet: third }));
      assert.equal(h.error, undefined);
      assert.equal(h.state.phase, 'play');
      // and blackjack may have exactly what the two of them left, not a credit more
      const room = balance - whBet - third;
      assert.ok(room >= 10, 'room left for blackjack: ' + room);
      assert.equal(check(send({ type: 'bj', op: 'deal', bet: room + 1 })).error, 'not enough credits');
      const b0 = check(send({ type: 'bj', op: 'deal', bet: room }));
      assert.equal(b0.error, undefined);
      let b = b0;
      assert.equal(b.state.phase, 'player', 'the pinned hand is live, so its stake stays held');
      if (w.state.phase === 'spin' && h.state.phase === 'play') all3++;
      // nothing at all is free now: blackjack cannot double into what the other two are holding
      assert.equal(send({ type: 'bj', op: 'double' }).error, 'not enough credits');
      assert.equal(send({ type: 'bj', op: 'open' }).state.can.double, false);
      // what each one sees free is exactly its own stake, which is the whole purse accounted for
      // three ways. Counting a game's own stake as held would take it out twice (see the double
      // test above), and not counting the other two would offer credits the host is about to refuse
      assert.equal(check(send({ type: 'hl', op: 'open' })).free, third);
      assert.equal(send({ type: 'wh', op: 'open' }).free, whBet);
      assert.equal(send({ type: 'bj', op: 'open' }).free, room);
      // settle all three; none of them took credits another was holding
      const spun = check(send({ type: 'wh', op: 'spin', risk: 'mild' }));
      assert.equal(spun.state.phase, 'done');
      assert.equal(spun.state.net, 0, 'the pinned spin returns the bet');
      h = check(send({ type: 'hl', op: safest(h.state) }));
      if (h.state.phase === 'play') h = check(send({ type: 'hl', op: 'cashout' }));
      while (b.state.phase === 'player') b = check(send({ type: 'bj', op: 'stand' }));
    }
  } finally { ext._test.setBjSeeds(null); ext._test.setHlSeeds(null); ext._test.setSeeds('wh', null); }
  assert.ok(all3 >= 15, 'the three ran at the same time only ' + all3 + ' times');
  console.log('  purse: three games live at once ' + all3 + ' times, lowest balance seen ' + low);
});

test('the two games share one purse: a live round holds its stake back from the other', () => {
  let round;
  for (let i = 0; i < 50; i++) {
    round = send({ type: 'bj', op: 'deal', bet: 10 });
    if (round.state.phase === 'player') break;
  }
  assert.equal(round.state.phase, 'player');
  const balance = round.balance;
  assert.ok(balance >= 40, 'enough left to tell the two apart: ' + balance);
  pinWinner('purse-');
  try {
    // stakes do not leave the balance until a round settles, so high-low must not see blackjack's
    assert.equal(send({ type: 'hl', op: 'deal', bet: balance - 9 }).error, 'not enough credits');
    const ok = send({ type: 'hl', op: 'deal', bet: balance - 10 });
    assert.equal(ok.error, undefined);
    assert.equal(ok.state.phase, 'play');
    // and the same the other way: blackjack can no longer double into credits high-low is holding
    assert.equal(send({ type: 'bj', op: 'double' }).error, 'not enough credits');
    assert.equal(send({ type: 'bj', op: 'open' }).state.can.double, false);
    // both settle, and neither took credits the other was holding
    const won = send({ type: 'hl', op: safest(ok.state) });
    assert.equal(won.state.streak, 1);
    const out = send({ type: 'hl', op: 'cashout' });
    assert.equal(out.state.net, out.state.pot - (balance - 10));
    assert.equal(out.balance, balance + out.state.net);
    while (round.state.phase === 'player') round = send({ type: 'bj', op: 'stand' });
    assert.ok(send({ type: 'hl', op: 'open' }).balance >= 0);
  } finally { ext._test.setHlSeeds(null); }
});

// The reservation is the only thing standing between two live rounds and an overdrawn purse, so it
// is checked by playing against it rather than by reading it: both games bet everything they are
// allowed to, over and over, and the balance is asserted after EVERY reply. With heldBy() returning
// 0 this fails on the first pair of rounds that both lose.
//
// Both games are pinned, so the only thing still free to vary is the host code under test. Blackjack
// gets one hand that is live at the deal and a push when stood: its stake is held for the whole
// round and comes back whole, and a push is 0 whatever the stake, so forty greedy rounds cannot dry
// the purse out. Left unpinned, blackjack's own shuffle drained the purse instead, the loop broke out
// early, and the count below came in under ten about one run in ten
test('the purse never goes below zero, however greedily both games are played', () => {
  const push = findSeed('push-', (st) => {
    if (st.phase !== 'player') return false;
    const stood = bj.act(st, 'stand');
    return stood.phase === 'done' && stood.net === 0;
  });
  let low = Infinity, both = 0;
  const check = (r) => {
    assert.ok(r.balance >= 0, 'the purse went to ' + r.balance);
    assert.equal(r.balance, START_CREDITS + bankSum('won') - bankSum('lost'), 'balance is the bank');
    low = Math.min(low, r.balance);
    return r;
  };
  ext._test.setBjSeeds(() => push);
  try {
    for (let i = 0; i < 40; i++) {
      const balance = check(send({ type: 'bj', op: 'open' })).balance;
      assert.ok(balance >= 40, 'a pushing round and a winning run leave the purse full: ' + balance);
      // blackjack takes half the purse and holds it open
      const half = Math.floor(balance / 2);
      const b0 = check(send({ type: 'bj', op: 'deal', bet: half }));
      assert.equal(b0.error, undefined);
      let b = b0;
      assert.equal(b.state.phase, 'player', 'the pinned hand is live, so its stake stays held');
      const room = b.balance - half; // every credit blackjack has not reserved
      assert.ok(room >= 11, 'room left for high-low: ' + room);
      // high-low may not have a credit more than blackjack left it...
      assert.equal(check(send({ type: 'hl', op: 'deal', bet: room + 1 })).error, 'not enough credits');
      // ...but it may have every credit that is not spoken for, which is the tightest the purse gets:
      // if both rounds now lose, the balance lands on exactly zero and must not go past it
      pinWinner('greed-' + i);
      let h = check(send({ type: 'hl', op: 'deal', bet: room }));
      assert.equal(h.error, undefined);
      if (b.state.phase === 'player' && h.state.phase === 'play') both++;
      h = check(send({ type: 'hl', op: safest(h.state) }));
      if (h.state.phase === 'play') h = check(send({ type: 'hl', op: 'cashout' }));
      while (b.state.phase === 'player') b = check(send({ type: 'bj', op: 'stand' }));
    }
  } finally { ext._test.setBjSeeds(null); ext._test.setHlSeeds(null); }
  assert.ok(both >= 10, 'the two ran at the same time only ' + both + ' times');
  console.log('  purse: both games live at once ' + both + ' times, lowest balance seen ' + low);
});

test('hl: the reply echoes the request number, and unknown ops are refused', () => {
  assert.equal(send({ type: 'hl', op: 'open', n: 71 }).n, 71);
  assert.equal(send({ type: 'hl', op: 'higher', n: 72 }).n, 72);        // refused, still echoed
  assert.equal('n' in send({ type: 'hl', op: 'open', n: 'x' }), false); // not a number: nothing echoed
  assert.equal(send({ type: 'hl', op: 'surrender' }).error, 'unknown action');
});

test('deactivate writes the bank back over a stale copy', () => {
  const mine = JSON.parse(JSON.stringify(bank()));
  assert.ok(Object.keys(mine).length === 1);
  gs.data[LEDGER] = { days: gs.data[LEDGER].days, backfilled: true, sweptAt: 1 }; // another window's copy without the bank
  ext.deactivate();
  assert.deepEqual(bank(), mine);
});

test('the reply echoes the request number (the webview tells its reply from a late one)', () => {
  assert.equal(send({ type: 'bj', op: 'open', n: 41 }).n, 41);
  assert.equal(send({ type: 'bj', op: 'hit', n: 42 }).n, 42);       // refused, still echoed
  assert.equal('n' in send({ type: 'bj', op: 'open', n: 'x' }), false); // not a number: nothing echoed
});

test('unknown ops are refused', () => {
  assert.equal(send({ type: 'bj', op: 'surrender' }).error, 'unknown action');
});

// --- a view() that throws ------------------------------------------------------------------
// view() is the last engine call a reply makes, and it was the one left outside the driver's guard.
// An uncaught throw there leaves the message with NO reply, and the panel then sits out its
// four-second no-reply timeout, which the player reads as a screen that has stopped working.
// send() asserts exactly one reply per message, so every test here fails loudly if the reply stops
// going out at all: that, and not the wording, is what these are for
function withBrokenView(engine, thrown, fn) {
  const real = engine.view;
  engine.view = () => { throw thrown; };
  try { return fn(); } finally { engine.view = real; }
}
const loggedLike = (re) => logged.filter((l) => re.test(l));

test('a view() that throws still answers: no state, one plain sentence, the money and the number', () => {
  const before = send({ type: 'bj', op: 'open' }).balance;
  const mark = logged.length;
  const r = withBrokenView(bj, new TypeError('cannot read hole of undefined'), () => send({ type: 'bj', op: 'open', n: 73 }));
  assert.equal('state' in r, false, 'a reply that cannot describe the round carries no state');
  assert.equal(r.error, 'the table could not describe the round', 'a fault is one plain sentence, never its own message');
  assert.equal(r.n, 73, 'the request number is echoed, or the panel waits its timeout out anyway');
  assert.equal(r.balance, before, 'the money on the reply is still true');
  assert.equal(typeof r.free, 'number');
  // what the player is not shown is the log's, whole: the message AND the stack
  const lines = logged.slice(mark).filter((l) => /bj: could not describe the round/.test(l));
  assert.equal(lines.length, 1, 'one log line for the fault');
  assert.match(lines[0], /TypeError: cannot read hole of undefined/);
  assert.match(lines[0], /\n\s+at /, 'the stack is logged, not just the message');
  // and the host is intact: the next message is answered as if nothing had happened
  const after = send({ type: 'bj', op: 'open' });
  assert.ok(after.state, 'the message after a fault carries a table again');
  assert.equal(after.error, undefined);
});

test('a RangeError from view() is the engine\'s own ruling, so its sentence is passed through', () => {
  const r = withBrokenView(bj, new RangeError('the shoe is spent'), () => send({ type: 'bj', op: 'open' }));
  assert.equal(r.error, 'the shoe is spent');
  assert.equal('state' in r, false, 'a ruling the table cannot draw still carries no table');
});

test('a round survives a reply that could not describe it, and the ledger does not move twice', () => {
  const seed = findSeed('fault-live-', (st) => st.phase === 'player' && bj.act(st, 'hit').phase === 'player');
  ext._test.setBjSeeds(() => seed);
  try {
    const dealt = send({ type: 'bj', op: 'deal', bet: 10 });
    assert.equal(dealt.state.phase, 'player');
    const cards = dealt.state.hands[0].cards.length;
    const hands = bankSum('hands');
    const broke = withBrokenView(bj, new Error('boom'), () => send({ type: 'bj', op: 'hit' }));
    assert.equal('state' in broke, false);
    assert.equal(broke.error, 'the table could not describe the round');
    const back = send({ type: 'bj', op: 'open' });
    assert.equal(back.state.phase, 'player', 'the hand is still live: it was the describing that failed');
    assert.equal(back.state.hands[0].cards.length, cards + 1, 'and the hit that could not be drawn did happen');
    assert.equal(bankSum('hands'), hands, 'a live round settles nothing, broken view or not');
    send({ type: 'bj', op: 'stand' });
  } finally { ext._test.setBjSeeds(null); }
});

test('a refusal that cannot be drawn is sent as the fault, with the refusal it was carrying logged', () => {
  const mark = logged.length;
  const r = withBrokenView(bj, new Error('boom'), () => send({ type: 'bj', op: 'teleport' }));
  assert.equal(r.error, 'the table could not describe the round', 'one reason per reply, and this one is the fault');
  assert.equal('state' in r, false);
  assert.equal(logged.slice(mark).filter((l) => /the refusal it was carrying: unknown action/.test(l)).length, 1);
});

// The market keeps its own handler (createHandler) rather than running on the driver, so this is
// what says the state-less reply is the REPLY's rule and not the driver's. The forge was the game
// that proved it until 1.25.0; the market is the one stored game left
const mkmod = require(path.join(ROOT, 'market.js'));
test('mk: a view() that throws answers the same way (the reply is shared, not the driver)', () => {
  const r = withBrokenView(mkmod, new Error('no chart'), () => send({ type: 'mk', op: 'open', n: 55 }));
  assert.equal('state' in r, false, 'a game with its own handler still gets this for free');
  assert.equal(r.error, 'the table could not describe the round');
  assert.equal(r.n, 55);
  assert.equal(loggedLike(/mk: could not describe the round/).length, 1);
  assert.ok(send({ type: 'mk', op: 'open' }).state, 'and the wallet is still there');
});

// --- Agents tab: clearing a call that is waiting on a result ---------------------------------
// These run against the REAL message handler and a real transcript, because the rule worth pinning
// lives in the handler and nowhere else: a key is taken only while that invocation is showing as
// 'stuck' in what this window last pushed. That is what stands between a stray click and a healthy
// agent's row vanishing. The feature is a sweep of the LIST, never a stop: the extension has no
// hooks (CLAUDE.md), so there is deliberately nothing here that could reach an agent.
const AGENTS_PROJ = path.join(HOME, '.claude', 'projects', 'ws');
const MIN = 60000;
function agentCall(id, agent, atMs, desc) {
  return {
    type: 'assistant', timestamp: new Date(atMs).toISOString(),
    message: { content: [{ type: 'tool_use', id, name: 'Agent', input: { subagent_type: agent, description: desc || '' } }] }
  };
}
function writeTranscript(records) {
  fs.mkdirSync(AGENTS_PROJ, { recursive: true });
  fs.writeFileSync(path.join(AGENTS_PROJ, 'agents.jsonl'), records.map((r) => JSON.stringify(r)).join('\n') + '\n');
}
// the instances in the newest data push, by tool_use id
function instance(key) {
  const d = posted.filter((m) => m.type === 'data').pop();
  return ((d && d.data.agentActivity.instances) || []).find((s) => s.key === key);
}

test('one waiting call is swept by its tool_use id; its parallel sibling and a live run are not', () => {
  const NOW = Date.now();
  writeTranscript([
    // 40 and 30 minutes with nothing written back: both past STUCK_FLOOR, so both show "?"
    agentCall('toolu_wait1', 'code-reviewer', NOW - 40 * MIN, 'review the engine'),
    agentCall('toolu_wait2', 'code-reviewer', NOW - 30 * MIN, 'review the panel'),
    agentCall('toolu_live', 'test-runner', NOW - MIN, 'run the suite')      // a minute in: healthy
  ]);
  onMessage({ type: 'ready' }); // one push, so the host has fresh instances to judge a key against
  assert.equal(instance('toolu_wait1').state, 'stuck');
  assert.equal(instance('toolu_live').state, 'active');

  onMessage({ type: 'dismissAgentRun', key: 'toolu_wait1' });
  assert.equal(instance('toolu_wait1'), undefined, 'the swept row is gone from the list');
  assert.equal(instance('toolu_wait2').state, 'stuck', 'the other call of the same agent stays');
  assert.ok(gs.data.agentDismissedV1.toolu_wait1 > 0, 'and the sweep is stored with the call time');

  onMessage({ type: 'dismissAgentRun', key: 'toolu_live' });
  assert.equal(instance('toolu_live').state, 'active', 'a run that is going fine cannot be swept');
  assert.equal('toolu_live' in gs.data.agentDismissedV1, false, 'nothing stored for it either');

  onMessage({ type: 'dismissAgentRun', key: 'toolu_nothing' }); // a key from nowhere
  assert.equal('toolu_nothing' in gs.data.agentDismissedV1, false, 'an unknown key is dropped');
});

test('a result arriving after the sweep brings the run back as done, not as hidden', () => {
  const NOW = Date.now();
  const r = { 'toolu_wait2': { t: NOW - 2000, tokens: 4000, durMs: 30 * MIN } };
  const calls = [{ agent: 'code-reviewer', id: 'toolu_wait2', t: NOW - 30 * MIN, today: true, inProj: true, desc: 'review the panel' }];
  const out = ext._test.computeAgentActivity(calls, r, { 'toolu_wait2': NOW - 30 * MIN });
  assert.equal(out.instances.length, 1, 'it is shown, not swallowed');
  assert.equal(out.instances[0].state, 'done', 'as the done flash: it was alive after all');
  assert.equal(out.instances[0].swept, true, 'and marked as one that had been swept');
});

test('a sweep expires exactly when the row it hides would leave the list anyway', () => {
  const FOUR_H = 4 * 60 * 60 * 1000; // AGENT_RUN_WINDOW_MS: the list keeps a call this long
  const NOW = Date.now();
  const set = ext._test.dismissedRuns();
  for (const k in set) delete set[k];
  set.toolu_fresh = NOW - 30 * MIN;     // its call is 30 min old: the row would still be there
  set.toolu_aged = NOW - FOUR_H - 1000; // its call has aged out: the row is gone with or without us
  set.toolu_junk = 0;                   // a value a bad write could leave behind
  ext._test.pruneAgentDismissed(NOW);
  assert.deepEqual(Object.keys(set), ['toolu_fresh'], 'only the sweep that still hides something');
  assert.deepEqual(Object.keys(gs.data.agentDismissedV1), ['toolu_fresh'], 'and storage was rewritten');
});

// --- Agents tab: what an empty room is allowed to leave unsaid --------------------------------
// The reported fault was "XP rises, nobody walks in", and it held for seven weeks because the
// screen could not tell three situations apart: nobody invoked, still running, and ran but matched
// no open folder. XP is awarded over every call with no scoping; the room is scoped. This pins the
// counts the room needs to say which one it is, and the opt-out for the people it is wrong for.
function lastPush() { const d = posted.filter((m) => m.type === 'data').pop(); return d && d.data; }
function withWorkspace(fsPath, scope, fn) {
  const ws = vscode.workspace.workspaceFolders, cfg = vscode.workspace.getConfiguration;
  vscode.workspace.workspaceFolders = [{ uri: { fsPath } }];
  if (scope) vscode.workspace.getConfiguration = () => ({ get: (k, d) => (k === 'agents.scope' ? scope : d), update: () => Promise.resolve() });
  try { return fn(); } finally { vscode.workspace.workspaceFolders = ws; vscode.workspace.getConfiguration = cfg; }
}

test('a run from a folder this window has not opened is counted but not shown', () => {
  const NOW = Date.now();
  fs.mkdirSync(AGENTS_PROJ, { recursive: true });
  fs.writeFileSync(path.join(AGENTS_PROJ, 'scope.jsonl'),
    JSON.stringify(agentCall('toolu_scope', 'code-reviewer', NOW - 5 * MIN, 'review')) + '\n');
  // the window is open on /elsewhere, the transcript sits under projects/ws: the encoded names
  // cannot line up, which is the whole failure mode
  withWorkspace('/elsewhere', null, () => { onMessage({ type: 'ready' }); });
  const sc = lastPush().agentActivity.scope;
  assert.equal(instance('toolu_scope'), undefined, 'nobody walks in');
  assert.equal(sc.matched, 0, 'and nothing matched this window');
  assert.ok(sc.calls >= 1, 'but the room is told runs happened, which is what it must say out loud');
  assert.equal(sc.all, false);
});

test('agents.scope=all puts that same run in the room, and says so', () => {
  const NOW = Date.now();
  // a file of its own: the transcript cache reads appends, so rewriting one in place would
  // hand the parser a partial line rather than a new record
  fs.writeFileSync(path.join(AGENTS_PROJ, 'scope2.jsonl'),
    JSON.stringify(agentCall('toolu_scope2', 'code-reviewer', NOW - 5 * MIN, 'review again')) + '\n');
  withWorkspace('/elsewhere', 'all', () => { onMessage({ type: 'ready' }); });
  const sc = lastPush().agentActivity.scope;
  assert.equal(instance('toolu_scope2').state, 'active', 'the run is in the room now');
  assert.equal(sc.all, true, 'and the note can tell the user that is why');
  assert.equal(sc.matched, 0, 'matched still reports the truth about the folder, not the setting');
});

// --- the folder name Claude Code actually writes --------------------------------------------
// Issue #1 was not the scope test being too strict, it was the encoding being wrong. Claude Code
// replaces every character outside [A-Za-z0-9-], and this encoded only the separators, so a
// workspace with a dot or an underscore in it could never equal the folder its own transcripts
// sat in. The reporter's path had both: /home/vale/_GITHUB/.../valentinherrmann.github.io.
// Measured against the real CLI in three directories, including Hangul, which is 1:1 like the
// rest (the ancestor test indexes the raw path by the encoded length, so that has to hold).
const ENCODINGS = [
  ['/ws/_GITHUB/Valentin/site.github.io', '-ws--GITHUB-Valentin-site-github-io', 'dots and an underscore'],
  ['/ws/my project (old)', '-ws-my-project--old-', 'spaces and brackets'],
  ['/ws/한글폴더-테스트', '-ws---------', 'Hangul, one dash a syllable'],
  ['/ws/plain', '-ws-plain', 'a path that needed no replacing at all']
];
for (const [wsPath, folder, what] of ENCODINGS) {
  test('a run is matched to a workspace with ' + what, () => {
    const dir = path.join(HOME, '.claude', 'projects', folder);
    fs.mkdirSync(dir, { recursive: true });
    const id = 'toolu_enc' + folder.replace(/[^a-z0-9]/gi, '');
    fs.writeFileSync(path.join(dir, 'enc.jsonl'),
      JSON.stringify(agentCall(id, 'code-reviewer', Date.now() - 2 * MIN, 'review')) + '\n');
    withWorkspace(wsPath, null, () => { onMessage({ type: 'ready' }); });
    assert.ok(instance(id), 'nobody walked in from ' + folder + ' for a window open on ' + wsPath);
    assert.equal(lastPush().agentActivity.scope.verdict, 'matched');
  });
}

test('the counts the room quotes are today\'s, not the four hours of yesterday the list keeps', () => {
  // calls are collected from AGENT_RUN_WINDOW_MS BEFORE midnight so a run started last night and
  // still going can walk in. A sentence that says "today" may not count those, or the room reads
  // "3 runs today" at 00:05 on a day nothing has happened in yet.
  const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
  let before;
  withWorkspace('/elsewhere', null, () => { onMessage({ type: 'ready' }); });
  before = lastPush().agentActivity.scope.calls;
  fs.writeFileSync(path.join(AGENTS_PROJ, 'midnight.jsonl'), [
    agentCall('toolu_lastnight', 'code-reviewer', midnight.getTime() - 60 * MIN, 'started last night'),
    agentCall('toolu_today', 'code-reviewer', Date.now() - 3 * MIN, 'started today')
  ].map((r) => JSON.stringify(r)).join('\n') + '\n');
  withWorkspace('/elsewhere', null, () => { onMessage({ type: 'ready' }); });
  const sc = lastPush().agentActivity.scope;
  assert.equal(sc.calls, before + 1, 'only the one from today is counted');
  assert.ok(instance('toolu_lastnight') === undefined, 'and neither of them is in the room, being out of scope');
});

test('the scope log prints the folder the calls came from, not only the ones on disk', () => {
  logged.length = 0;
  ext._test.resetScopeLog();
  const NOW = Date.now();
  fs.writeFileSync(path.join(AGENTS_PROJ, 'scope3.jsonl'),
    JSON.stringify(agentCall('toolu_scope3', 'code-reviewer', NOW - 5 * MIN, 'review once more')) + '\n');
  withWorkspace('/elsewhere', null, () => { onMessage({ type: 'ready' }); });
  const lines = logged.filter((l) => l.indexOf('[scope]') === 0);
  const verdict = lines.filter((l) => l.indexOf('[scope] none-matched') === 0).pop();
  assert.ok(verdict, 'the verdict line is printed: ' + JSON.stringify(lines));
  // encoded vs from is the comparison the report needed and the old log never printed
  assert.ok(lines.some((l) => l.indexOf('encoded=["-elsewhere"]') >= 0), 'the encoded workspace: ' + JSON.stringify(lines));
  assert.ok(verdict.indexOf('from=["ws x') >= 0, 'and the folder the calls came from: ' + verdict);
});

test('the scope log is quiet while the verdict holds, and speaks again when it changes', () => {
  logged.length = 0;
  ext._test.resetScopeLog();
  // a transcript that WILL match /ws once the window is opened there. Claude Code encodes the
  // leading separator too, so the folder for /ws is "-ws"
  const match = path.join(HOME, '.claude', 'projects', '-ws');
  fs.mkdirSync(match, { recursive: true });
  fs.writeFileSync(path.join(match, 'here.jsonl'),
    JSON.stringify(agentCall('toolu_here', 'test-runner', Date.now() - 4 * MIN, 'run the suite')) + '\n');
  withWorkspace('/elsewhere', null, () => {
    onMessage({ type: 'ready' });
    const after1 = logged.filter((l) => l.indexOf('[scope]') === 0).length;
    onMessage({ type: 'ready' });
    assert.equal(logged.filter((l) => l.indexOf('[scope]') === 0).length, after1, 'an unchanged verdict says nothing');
    // the same window, now opened on the folder the transcript belongs to
    vscode.workspace.workspaceFolders = [{ uri: { fsPath: '/ws' } }];
    onMessage({ type: 'ready' });
    const lines = logged.filter((l) => l.indexOf('[scope]') === 0);
    assert.ok(lines.some((l) => l.indexOf('[scope] matched') === 0), 'the change is printed: ' + JSON.stringify(lines));
  });
});

// A test that throws mid-round leaves that round live, and every test after it then fails on
// 'a round is already in progress'. Closing what is open keeps one fault from being reported as four
// ---------------------------------------------------------------------------------------------
// the account with no five-hour window (an authenticated Ultra, 2026-10-30)
// ---------------------------------------------------------------------------------------------
// The host was already right about the reading itself: it keeps only the limits an account has and
// leaves the rest null. What it was not right about is what it then PRINTED.
test('the status bar of an account with no 5h window says the week, not "loading…" for ever', () => {
  const ULTRA = { fh: null, sd: { used_percentage: 61, resets_at: Math.floor(Date.now() / 1000) + 3 * 86400 } };
  const PRO = { fh: { used_percentage: 42, resets_at: Math.floor(Date.now() / 1000) + 2 * 3600 }, sd: ULTRA.sd };
  try {
    config['statusBar.show'] = 'session';
    ext._test.renderStatusBar(ULTRA);
    assert.equal(statusBar.text, 'wk 61%', 'session-only on an account with no session: the week');
    // and the account that HAS one is untouched by that fallback: session-only still means session
    ext._test.renderStatusBar(PRO);
    assert.equal(statusBar.text, '5h 42%');
    config['statusBar.show'] = 'session+weekly';
    ext._test.renderStatusBar(ULTRA);
    assert.equal(statusBar.text, 'wk 61%', 'both modes: the one reading there is');
    ext._test.renderStatusBar(PRO);
    assert.equal(statusBar.text, '5h 42% · wk 61%');
    // a call that came back with NEITHER limit is a failure and still says so: the fallback may
    // not turn "we could not read it" into a confident blank
    config['statusBar.show'] = 'session';
    ext._test.renderStatusBar({ fh: null, sd: null });
    assert.equal(statusBar.text, 'Claude usage: loading…');
  } finally { delete config['statusBar.show']; }
});

// ---------------------------------------------------------------------------------------------
// the wall in the status bar: only when it is close
// ---------------------------------------------------------------------------------------------
// The bar is always on screen and it is one line wide, with a percentage already in it. A forecast
// two days out belongs on the panel; inside a day it is the thing a reader needs without looking.
// The gate is the forecast's own `hours`, so the figure in the bar and the figure in the panel's
// sentence can never disagree about which side of the line they are on.
test('the wall reaches the status bar only inside a day, and never without one', () => {
  const soon = Math.floor(Date.now() / 1000);
  const ULTRA = { fh: null, sd: { used_percentage: 61, resets_at: soon + 3 * 86400 } };
  // THE FIXTURE IS BUILT WITH THE PRODUCT'S OWN WORDS, not with a string spelled out here. Spelled
  // out, this test asserted "wall ~24h" on the boundary, which forecast.js cannot produce: its
  // approx() calls a day a day. The boundary was being checked against a sentence that does not
  // exist, so the one assertion the gate needed was the one that could not fail
  const F = ext._test.forecast._internal;
  // `leftH` is how much of the window is still to run, which is the only other thing the sentence
  // needs: the second row is those two clocks divided (forecast.js, overBy). 72 is this fixture's
  // own weekly reset, so the default is the fixture rather than a number chosen here
  const W = (hours, win, leftH) => {
    const w = F.WINDOWS.filter((x) => x.name === (win || 'weekly'))[0];
    const figure = 'wall ' + F.approx(hours * 3600 * 1000);
    const bar = w.bar + figure;
    const over = F.overBy((leftH || 72) * 3600 * 1000, hours * 3600 * 1000);
    // the fixture borrows the product's formatter, so it has to refuse what the product refuses:
    // without this an hour-count the window reopens before would build "null× too fast" and the
    // assertions below would be checking a sentence that cannot be drawn
    assert.ok(over, 'fixture: ' + hours + 'h out needs a window with more than that left');
    const pace = over + '× too fast';
    return { win: w.name, hours, frozen: false, near: w.tag + figure, pace, bar, text: bar + ' · ' + pace };
  };
  try {
    config['statusBar.show'] = 'session+weekly';
    ext._test.renderStatusBar(ULTRA);
    assert.equal(statusBar.text, 'wk 61%', 'no forecast: the bar is what it always was');
    ext._test.renderStatusBar(Object.assign({}, ULTRA, { wall: W(40) }));
    assert.equal(statusBar.text, 'wk 61%', 'a wall nearly two days out stays on the panel');
    ext._test.renderStatusBar(Object.assign({}, ULTRA, { wall: W(24) }));
    assert.equal(statusBar.text, 'wk 61% · wk wall ~1d', 'a day is inside the line, and reads as one');
    ext._test.renderStatusBar(Object.assign({}, ULTRA, { wall: W(25) }));
    assert.equal(statusBar.text, 'wk 61%', 'an hour past a day is outside it');
    ext._test.renderStatusBar(Object.assign({}, ULTRA, { wall: W(3) }));
    assert.equal(statusBar.text, 'wk 61% · wk wall ~3h');
    assert.ok(/wk wall ~3h \u00b7 \d+\u00d7 too fast/.test(statusBar.tooltip), statusBar.tooltip);
    assert.ok(/Click to open the panel$/.test(statusBar.tooltip), 'and the standing line is still last');
    // THE SEGMENT NAMES ITS WINDOW, always. This line carries both limits and a dozen other
    // extensions' text, so a bare "wall ~3h" beside "5h 42%" reads as the session's when it is the
    // week's. The panel's own line may leave the week unnamed, because it sits under the bar that
    // says Weekly; this one has nothing above it
    config['statusBar.show'] = 'session';
    const PRO = { fh: { used_percentage: 42, resets_at: soon + 3540 }, sd: ULTRA.sd, wall: W(3) };
    ext._test.renderStatusBar(PRO);
    assert.equal(statusBar.text, '5h 42% · wk wall ~3h', 'the week named, beside the session percentage');
    assert.ok(/wk wall ~3h \u00b7 \d+\u00d7 too fast/.test(statusBar.tooltip), statusBar.tooltip);
    // THE SETTING IS ABOUT WHICH PERCENTAGE TO CARRY, and the wall is not a percentage. A reader
    // who asked for the week only still gets told the session's limit is about to close
    config['statusBar.show'] = 'weekly';
    ext._test.renderStatusBar({ fh: { used_percentage: 92, resets_at: soon + 3600 }, sd: ULTRA.sd, wall: W(1, 'session', 4) });
    assert.equal(statusBar.text, 'wk 61% · 5h wall ~1h');
  } finally { delete config['statusBar.show']; }
});

// ---------------------------------------------------------------------------------------------
// the forecast is wired to the panel, and it survives a reload
// ---------------------------------------------------------------------------------------------
// Everything above this reads the forecast module or a hand-made `wall` object. What was missing is
// the four joins between them, and each of the four was deleted from a copy of the product in turn
// with the whole suite still passing: the series load in activate(), the two observe() calls, and
// the one line of collect() that carries the answer to the panel. A feature nothing drew.
test('the stored pace series survives activate() and reaches the panel', () => {
  const d = ext._test.collect();
  assert.ok(d.wall, 'the series in globalState (see the memento at the top) makes a wall, and collect() carries it');
  assert.equal(d.wall.win, 'weekly', 'the week is the nearer of the two: the session has no series stored');
  assert.ok(/^wall ~1d\d*h?$/.test(d.wall.near), d.wall.near);
  // the last row is a minute old, so the claim is about now and the tense says so
  assert.match(d.wall.pace, /^\d[\d.]*× too fast$/, d.wall.pace);
  assert.ok(!/^was /.test(d.wall.pace), 'and not in the past tense: ' + d.wall.pace);
  assert.ok(d.wall.hours > 24, 'and at 47 hours out it stays off the status bar');
  // the panel is handed the finished sentence and nothing it could work the figure out from
  assert.equal(typeof d.wall.near, 'string');
  assert.equal(d.wall.bar, 'wk ' + d.wall.near, 'the bar form of the same figure, named');
});

test('a fresh reading extends the series, and an unchanged one does not rewrite the store', () => {
  // The second half is why take() reports whether it WROTE rather than whether it read: the answer
  // arrives every ten seconds, a point takes about an hour to earn, and VS Code replaces this
  // extension's whole globalState row (536KB here) on every update
  const F = ext._test.forecast;
  const before = F._internal.rows('seven_day').length;
  const resets = Math.floor(Date.now() / 1000) + 3 * 86400;
  const u = { seven_day: { used_percentage: 61, resets_at: resets } };
  let writes = 0;
  const seen = gs.update;
  gs.update = (k, v) => { if (k === 'forecastV1') writes++; return seen(k, v); };
  try {
    F.observe(u, Date.now() + 1000);
    assert.equal(F._internal.rows('seven_day').length, before, 'the same percentage adds no row');
    assert.equal(writes, 0, 'and writes nothing at all');
    F.observe({ seven_day: { used_percentage: 62, resets_at: resets } }, Date.now() + 2000);
    assert.equal(F._internal.rows('seven_day').length, before + 1, 'a point earned is a row');
    assert.equal(writes, 1, 'and that is what a write is for');
    // a tenth of a point is rounded on the way in, so it cannot fill the series one poll at a time
    F.observe({ seven_day: { used_percentage: 62.4, resets_at: resets } }, Date.now() + 3000);
    assert.equal(F._internal.rows('seven_day').length, before + 1, '62.4 is 62, which is not a new point');
    assert.equal(writes, 1);
  } finally { gs.update = seen; }
});

test('a window that restores a reading pushes the age it was READ at, not the age of the push', () => {
  // The whole path, not the rule: globalState held a stamped reading before activate() ran (see
  // the memento at the top of this file), and what the panel is handed has to carry that stamp.
  // It was read and dropped, so every new window drew restored figures with no reading time at
  // all, which is the dash a reader saw where the age belonged.
  withWorkspace('/elsewhere', null, () => { onMessage({ type: 'ready' }); });
  const d = lastPush();
  assert.equal(d.usageAt, RESTORED_AT, 'the stored stamp, to the millisecond');
  assert.ok(d.refreshedAt > d.usageAt, 'and it is older than this push, which is the point of having both');
  assert.equal(Math.round(d.sd.used_percentage), 61, 'the restored figures are what is being stamped');
});

test('a restored reading keeps its own age, and a stamp this window cannot place keeps none', () => {
  // A new window draws the stored figures instantly, and the panel's freshness row is the only
  // thing that can say they were read an hour ago. The restore path read the stamp and dropped it,
  // so every new window drew a dash where the age belonged.
  const NOW = Date.UTC(2026, 10, 19, 12, 0, 0);
  const at = (t) => ext._test.restoredUsageAt({ at: t }, NOW);
  assert.equal(at(NOW - 90 * 1000), NOW - 90 * 1000, 'a stamp from 90 seconds ago is the age');
  assert.equal(at(NOW), NOW, 'and one from this instant is too');
  // the two that really happen, and both would be read as "fresh for ever" if they were believed:
  // globalState is synced between machines and survives a clock change
  assert.equal(at(NOW + 60 * 1000), 0, 'a stamp from the future cannot be placed');
  assert.equal(at(NOW - 8 * 86400 * 1000), 0, 'nor one older than the longest window the data describes');
  assert.equal(at(NOW - 6.9 * 86400 * 1000), NOW - 6.9 * 86400 * 1000, 'just inside seven days is still a reading');
  assert.equal(at(0), 0);
  assert.equal(at(undefined), 0);
  assert.equal(at('not a time'), 0);
  assert.equal(ext._test.restoredUsageAt(null, NOW), 0, 'and nothing stored at all is no age');
});

test('the host pushes today\'s first message, which is the only span of activity it can read', () => {
  // The panel's Active tile reads the five-hour window's elapsed part. An account with no window
  // has no such number, and there is nothing to subtract it from, so the tile falls back to the
  // transcripts: today's first message to today's last.
  const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
  const FIRST = startOfToday.getTime() + 5 * 60 * 1000;   // 00:05, earlier than any other lane here
  const line = (id, t) => JSON.stringify({
    type: 'assistant', requestId: id, timestamp: new Date(t).toISOString(), cwd: '/elsewhere',
    message: { id, model: 'claude-opus-5-5', usage: { input_tokens: 10, output_tokens: 5, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }
  });
  fs.writeFileSync(path.join(AGENTS_PROJ, 'span.jsonl'),
    [line('req-first', FIRST), line('req-last', FIRST + 90 * 60 * 1000)].join('\n') + '\n');
  withWorkspace('/elsewhere', null, () => { onMessage({ type: 'ready' }); });
  const d = lastPush();
  assert.equal(d.firstT, FIRST, 'the earliest of today, not the latest and not yesterday');
  assert.ok(d.last && d.last.t >= d.firstT, 'and the span it is one end of is not negative');
});

// --- the shop: the one screen that spends -------------------------------------------------------
// It is not a game, so it is not in the register and it is not on the budget list: what it rides is
// gameReply (one balance read per reply, `free` measured against the live rounds) and
// recordGameResult (one forced write carrying the purchase and the money together).
const shop = require(path.join(ROOT, 'shop.js'));
const shopRec = () => (gs.data[LEDGER].shop || null);
const priceOf = (key) => shop.itemOf(key).price;
// Raise the stored day so there is something to spend. A day's cell is merged with max, so the
// store adopts this on its next read and the balance is this figure in credits
function fundTo(credits0) {
  gs.data[LEDGER].days['2026-09-01'].input = credits0 * 10000;
  return credits0;
}

test('shop: open answers with the catalog, nothing owned and nothing held', () => {
  const r = send({ type: 'shop', op: 'open', n: 11 });
  assert.equal(r.n, 11, 'the reply echoes the request number');
  assert.equal(r.error, undefined);
  assert.deepEqual(r.state.owned, [], 'a fresh install owns nothing');
  // the shelf is the scenes, each with what may go in it and what that costs. The screen is
  // handed those figures and prices nothing itself
  assert.deepEqual(r.state.slots.map((s) => s.id), shop.SLOTS.map((s) => s.id));
  assert.deepEqual(r.state.slots.map((s) => s.opts.map((o) => o.key)), shop.SLOTS.map((s) => s.opts));
  assert.deepEqual(r.state.slots.map((s) => s.opts.map((o) => o.price)),
    r.state.slots.map((s) => s.opts.map((o) => shop.itemOf(o.key).price)), 'the screen is not pricing anything');
  // everything free is had from the first launch and nothing priced is
  const row = (slot, key) => r.state.slots.filter((s) => s.id === slot)[0].opts.filter((o) => o.key === key)[0];
  assert.equal(row('quiet', 'float').owned, true);
  assert.equal(row('typing', 'coding').owned, true);
  assert.equal(row('burn', 'dozing').owned, true);
  assert.equal(row('burn', 'float').owned, true, 'the floating Claude is free since 1.53.1');
  // the sleeping Claude and the digging Claude (the working scene's own second drawing since 1.48.0)
  // were sold here until 1.58.0 took them off the price list, and since 1.58.2 they are on nobody's
  // shelf, their owners' included (the test after the live round below)
  assert.equal(row('quiet', 'sleep'), undefined, 'a withdrawn drawing was offered');
  assert.equal(row('work', 'digging'), undefined, 'a withdrawn drawing was offered');
  assert.equal(row('work', 'snowball').owned, true);
  // ...and the desk pair are on no row since 1.57.0 (the owner threw them out)
  assert.equal(row('typing', 'working'), undefined, 'a desk drawing is still on the shelf');
  assert.equal(row('burn', 'despair'), undefined, 'a desk drawing is still on the shelf');
  // EVERY SCENE FALLS BACK TO SOMETHING FREE, which is what stops a fresh install having a scene
  // it cannot fill. Read off the catalog rather than listed here, so a drawing moving rung cannot
  // leave a scene unfillable without this failing
  for (const s of r.state.slots) {
    assert.equal(shop.itemOf(s.free).price, 0, s.id + ' falls back to something priced');
    assert.ok(s.opts.some((o) => o.owned), s.id + ' has nothing in it a fresh install may wear');
  }
  // ...and a press can only change a scene that holds more than one drawing THE READER HAS. A
  // priced drawing beside a free one does not make the scene choosable until it is bought, which
  // is why quiet is settled here and not after the purchase a few tests down
  assert.deepEqual(r.state.slots.map((s) => s.pick),
    shop.SLOTS.map((s) => s.opts.filter((k) => !shop.itemOf(k).price).length > 1));
  // burn alone, since 1.57.0: typing lost its second cell with the desk, quiet and work lost theirs
  // when the sleeping and the digging Claude were withdrawn (1.58.2), and burn holds the floating
  // Claude beside its own, free since 1.53.1, so burn is the one scene with two drawings in it
  assert.deepEqual(r.state.slots.map((s) => s.pick), [false, false, false, true, false]);
  assert.equal(r.free, r.balance, 'nothing is riding, so the whole balance may be spent');
  assert.equal(shopRec(), null, 'opening the shop wrote a record');
});

// The last row of the shelf, which is not one of the scenes and is not the next one either: a set
// of drawings that belong to no moment at all. The reply carries what the cells ARE and not which of them are in play, exactly
// as it carries the scenes' drawings and not which one is worn: that half rides the data push, and
// a second copy here could disagree with it between two messages.
//
// IT IS SOLD LIKE ANY OTHER ROW. That is the part worth pinning, because it reads oddly at first:
// nobody can summon one of these to look at what they bought. What makes the bargain the same as a
// scene's is that an UNBOUGHT pool drawing is not in play at all, so buying it is what puts it in
// play. The cell therefore has two lives, and the second one is the switch (the test below).
test('shop: the shelf carries the row that has no scene, and it is sold like the rest', () => {
  const r = send({ type: 'shop', op: 'open', n: 12 });
  assert.equal(r.state.pool.id, shop.POOL_ID);
  assert.ok(r.state.pool.cells >= r.state.pool.opts.length, 'the row shows at least what is in it');
  // ...and the first stocking is not in it, for anybody, since 1.58.2 (shop.js, RETIRED)
  assert.deepEqual(r.state.pool.opts.map((o) => o.key), shop.POOL);
  assert.equal(r.state.pool.opts.some((o) => o.key === 'stocking'), false, 'a withdrawn drawing was offered');
  // ITS PRICES COME OFF THE SAME LADDER as every other row's, and the screen is handed them rather
  // than working one out. Read against the catalog, so a drawing moving rung moves both at once
  assert.deepEqual(r.state.pool.opts.map((o) => o.price), r.state.pool.opts.map((o) => shop.itemOf(o.key).price));
  for (const o of r.state.pool.opts) {
    assert.ok(o.price === 0 || shop.PRICES.indexOf(o.price) >= 0, o.key + ' is priced off the ladder');
  }
  // NOTHING PRICED IS HAD FOR NOTHING, here as everywhere: `owns` is the one place that answers it
  assert.deepEqual(r.state.pool.opts.map((o) => o.owned), r.state.pool.opts.map((o) => !shop.itemOf(o.key).price));
  assert.equal('on' in r.state.pool.opts[0], false, 'which ones are in play is not in the reply');
  assert.equal(shopRec(), null, 'reading the shelf wrote a record');
});

// THE THIRD SHELF (1.48.0): the agents' appearances, under a third prefix. What makes it a shelf of
// its own rather than a third kind of mascot is that NOTHING ON IT IS WORN BY THE PANEL -- an
// appearance goes on an agent, in the Crew roster. Since 1.55.0 the Shop screen does not show it at
// all: the shop sells what the Usage tab wears, and an appearance is sold where it is put on, in an
// agent's sheet. So the shop's reply carries no third block, and what the sheet needs to price a
// cell rides every push beside the refusals.
test('shop: the appearances are priced off the sheet, and the price rides the push, not the shop', () => {
  const r = send({ type: 'shop', op: 'open', n: 14 });
  assert.equal('crew' in r.state, false, 'the Shop screen was handed a Crew row to draw');
  assert.equal(shop.CREW_NAME, undefined, 'the shop still names a row it does not draw');
  const prices = lastPush().shop.npcPrices;
  assert.ok(prices, 'nothing on the push to price a locked cell with');
  assert.deepEqual(Object.keys(prices), shop.CREW.map((c) => c.key));
  assert.deepEqual(prices, shop.npcPrices(), 'the push priced them differently from shop.js');
  // THE PRICE IS COUNTED AND NOT DECLARED: the rung is the sprite sheet's own frame count, read off
  // the roster's catalog, so a sheet rebuilt with twice the frames moves its price with it
  const sheets = require(path.join(ROOT, 'sprites.js')).buildNpcCatalog((n) => n, null);
  for (const c of shop.CREW) {
    const o = prices[c.key];
    assert.ok(sheets[c.key], c.key + ' is sold and is not an appearance');
    assert.equal(o.price, shop.rungOf(sheets[c.key].idleFrames), c.key + ' is not priced off its frames');
    assert.equal(o.price, priceOf(c.key), c.key + ' is priced twice, two ways');
    assert.ok(shop.PRICES.indexOf(o.price) >= 0, c.key + ' is priced off the ladder');
    assert.equal(o.name, c.name, c.key + ' is read out under another name');
    assert.ok(o.name && /Claude$/.test(o.name), c.key + ' has no name a screen reader can say');
  }
  // ...and the list is the catalog, not the reader's state: it does not shrink as things are bought
  // (that is what npcLocked says), so a push can never price an owned cell by leaving it out
  assert.deepEqual(shop.push({ owned: Object.fromEntries(shop.CREW.map((c) => [shop.slotOf(c.key), 1])) }, {}).npcPrices,
    prices, 'what is owned changed the price list');
  // AND THE RECORD KEY IS THE THIRD PREFIX, which is the whole of what this shelf cost: not one
  // mascot key and not one theme key moved for it
  assert.deepEqual(shop.CREW.map((c) => shop.slotOf(c.key)),
    shop.CREW.map((c) => shop.NPC_PREFIX + c.key));
  assert.deepEqual(shop.CREW.map((c) => shop.kindOf(c.key)), shop.CREW.map(() => shop.NPC_SLOT));
  // ...and it is NOT a theme, which is the one place the old `it.slot` test would have got this
  // wrong: both shelves' rows carry a `slot`, so an appearance would have been worn by the panel
  for (const c of shop.CREW) {
    assert.equal(shop.isTheme(c.key), false, c.key + ' reads as a theme');
    assert.equal(shop.whyNotTheme([shop.slotOf(c.key)], c.key), 'that is not a theme');
  }
  assert.equal(shopRec(), null, 'reading the shelf wrote a record');
});

// AND THE REFUSAL IS THE HOST'S. 48 of the 50 appearances are free and this stands in the way of
// exactly two, which is why the default is YES: a key with no row on the shelf is one of the 48.
test('shop: an appearance nobody bought cannot be put on an agent, and the free ones are untouched', () => {
  const put = (name, appearance) => onMessage({ type: 'setAppearance', name, appearance });
  const worn = () => lastPush().appearance || {};
  const sold = shop.CREW[0].key;
  put('code-reviewer', sold);
  assert.equal(worn()['code-reviewer'], undefined, 'an appearance nobody bought was put on an agent');
  assert.equal((gs.data.agentAppearanceV1 || {})['code-reviewer'], undefined, 'it was stored anyway');
  assert.equal(shop.whyNotNpc([], sold), 'that has not been bought');
  assert.equal(shop.whyNotNpc([shop.slotOf(sold)], sold), null);
  // ...and a free one goes on without anything in the way, including a key the roster has that this
  // module has never heard of: the shop refuses what it SELLS and nothing else
  put('code-reviewer', 'miner');
  assert.equal((gs.data.agentAppearanceV1 || {})['code-reviewer'], 'miner', 'a free appearance was refused');
  assert.equal(shop.whyNotNpc([], 'miner'), null);
  assert.equal(shop.whyNotNpc([], 'nothing-at-all'), null);
  // and clearing it is never refused, whatever was on it
  put('code-reviewer', '');
  assert.equal((gs.data.agentAppearanceV1 || {})['code-reviewer'], undefined, 'it could not be cleared');
  // THE PUSH CARRIES THE REFUSALS AND NOT THE PERMISSIONS, because almost everything is free
  assert.deepEqual(lastPush().shop.npcLocked, shop.CREW.map((c) => c.key));
  assert.deepEqual(lastPush().shop.npcLocked, shop.lockedNpcs(lastPush().shop.owned),
    'the push worked the locks out differently from shop.js');
  assert.equal(shopRec(), null, 'a refused choice wrote a money record');
});

test('shop: credits riding on a live round cannot be spent, and a refusal writes nothing', () => {
  // THE BUDGET IS NOT THE HEADER BALANCE. A stake does not leave the balance until its round
  // settles, so the shop is measured against what the tables left, like every other screen
  // (docs/shop-spec.md, section 3-4). A bet of everything but one credit is the cheapest way to
  // say so through the real host.
  // The ROUND HAS TO STILL BE LIVE for anything to be held, and a deal can settle on the spot (a
  // natural, or the dealer's peek): three runs in twenty-five dealt one, and then the stake was
  // back in the purse and the purchase went through. So the seed is chosen, the way every other
  // test in this file that needs a particular hand chooses one
  const seed = findSeed('shop-held-', (st) => st.phase === 'player');
  ext._test.setBjSeeds(() => seed);
  try {
    const bal = send({ type: 'shop', op: 'open' }).balance;
    const live = send({ type: 'bj', op: 'deal', bet: bal - 1 });
    assert.equal(live.error, undefined, 'the test needs a live round to hold the stake');
    assert.equal(live.state.phase, 'player', 'the round settled at once, so nothing is held');
    // the merry stocking, 1K, which is still sold (the sleeping Claude stood here until 1.58.0)
    const r = send({ type: 'shop', op: 'buy', key: 'merry', n: 12 });
    assert.equal(r.error, 'not enough credits', 'a stake in progress was spent twice');
    assert.equal(r.balance, bal, 'the header balance alone would have allowed it');
    assert.equal(r.free, 1, 'the stake is what is held back');
    assert.equal(shopRec(), null, 'a refusal wrote a record');
    // the other refusals, which do not need a purse at all. AN EMPTY SHELF SLOT HAS NO NAME to be
    // bought under, and a name that is not in the catalog is where that is enforced
    assert.equal(send({ type: 'shop', op: 'buy', key: 'soon' }).error, 'nothing is sold under that name');
    assert.equal(send({ type: 'shop', op: 'buy', key: '' }).error, 'nothing is sold under that name');
    assert.equal(send({ type: 'shop', op: 'buy', key: 'mascot:sleep' }).error, 'nothing is sold under that name');
    assert.equal(send({ type: 'shop', op: 'buy' }).error, 'nothing is sold under that name');
    assert.equal(send({ type: 'shop', op: 'melt', key: 'sleep' }).error, 'unknown action');
    assert.equal(shopRec(), null, 'a refusal wrote a record');
    let st = live.state;
    while (st.phase === 'player') st = send({ type: 'bj', op: 'stand' }).state;  // give the stake back
  } finally { ext._test.setBjSeeds(null); }
});

// A DRAWING OFF THE PRICE LIST (shop.js RETIRED). 1.58.0 took three off for their quality, and
// 1.58.2 took them from their owners as well, on the owner's call (2026-12-24): the receipt stays
// and the drawing goes. Through the real host, both readers: neither is sold one, shown one or
// allowed to wear one, and the owner's record and balance do not move by a credit. The owner is
// seeded through STORAGE, which is how a purchase made on 1.57.0 reaches this build, and the rest
// of this file's shop tests run on that reader's record.
// TWO OF THE THREE, the two 1K ones, and not the digging Claude: its 100K would put this reader's
// purse under what the funded tests below were sized for. All three, with a stored choice naming
// each, are seeded through a real activation in test/withdrawn.test.js
test('shop: a withdrawn drawing is sold, shown and worn to nobody, and its owner keeps the receipt', () => {
  assert.equal(shopRec(), null, 'the test needs a reader who has bought nothing yet');
  for (const s of shop.RETIRED) {
    const r = send({ type: 'shop', op: 'buy', key: s.key, n: 16 });
    assert.equal(r.error, 'the ' + s.name + ' is no longer sold', s.key + ' was sold or refused for another reason');
  }
  assert.equal(shopRec(), null, 'a refused purchase wrote a record');
  const balance0 = send({ type: 'shop', op: 'open' }).balance;
  // THE OWNER: a record holding the sleeping Claude and the first stocking, written by another
  // window before this one read storage. More moves than nothing, so the merge takes it whole
  const HELD = ['sleep', 'stocking'];
  const paid = HELD.reduce((n, k) => n + priceOf(k), 0);
  const receipts = HELD.map((k) => shop.slotOf(k));
  gs.data[LEDGER].shop = { by: 'eeeeeeeeeeeeeeee', owned: { [receipts[0]]: 1, [receipts[1]]: 1 }, moves: 2, spent: paid };
  const r = send({ type: 'shop', op: 'open', n: 17 });
  const scene = (id) => r.state.slots.filter((s) => s.id === id)[0];
  // ...is shown neither of them: the quiet scene is the floating Claude beside the fish-bun one they
  // have not bought (1.60.0) and settled, the same shelf a reader who bought nothing is shown, and
  // the stocking is not in the row with no scene
  assert.deepEqual(scene('quiet').opts.map((o) => o.key + (o.owned ? '' : '?')), ['float', 'fishbun?']);
  assert.equal(scene('quiet').pick, false, 'a receipt made a scene pressable');
  assert.deepEqual(scene('work').opts.map((o) => o.key), ['snowball']);
  assert.deepEqual(r.state.pool.opts.map((o) => o.key), shop.POOL, 'a withdrawn drawing was offered to its owner');
  // ...STILL HOLDS BOTH RECEIPTS, and the balance is down by exactly what they cost: no refund
  // arrived and nothing was charged again
  assert.deepEqual(r.state.owned, receipts, 'a receipt was dropped');
  assert.equal(r.state.spent, paid);
  assert.equal(r.balance, balance0 - paid, 'the owner\'s balance moved by something other than what was paid');
  // ...and wears the defaults, on the push the panel's own crab is drawn from
  const FREE = { quiet: 'float', typing: 'coding', work: 'snowball', burn: 'dozing', spent: 'stunned' };
  onMessage({ type: 'ready' });
  assert.deepEqual(lastPush().shop.owned, receipts, 'the record the owner already had is not on the push');
  assert.deepEqual(lastPush().shop.slots, FREE, 'the owner is still wearing a withdrawn drawing');
  assert.deepEqual(lastPush().shop.pool, [], 'the withdrawn stocking is still in play for its owner');
  // ...and cannot put one back on: the choice is refused by the host and nothing is stored
  const prefBefore = JSON.stringify(gs.data.mascotSlotsV1);
  onMessage({ type: 'mascotSlot', slot: 'quiet', key: 'sleep' });
  onMessage({ type: 'mascotPool', key: 'stocking', on: true });
  assert.deepEqual(lastPush().shop.slots, FREE, 'its owner chose a withdrawn drawing back on');
  assert.deepEqual(lastPush().shop.pool, [], 'its owner switched the withdrawn stocking on');
  assert.equal(JSON.stringify(gs.data.mascotSlotsV1), prefBefore, 'a refused choice was stored');
  // ...and pressing buy on any of the three is told it is gone, not that they have it, and costs nothing
  for (const s of shop.RETIRED) {
    const again = send({ type: 'shop', op: 'buy', key: s.key, n: 18 });
    assert.equal(again.error, 'the ' + s.name + ' is no longer sold', 'its owner was told something else');
  }
  assert.equal(shopRec().spent, paid, 'a refused purchase moved money');
  assert.equal(shopRec().moves, 2, 'a refused purchase raised the clock');
  assert.deepEqual(Object.keys(shopRec().owned).sort(), receipts.slice().sort(), 'a receipt left storage');
  assert.equal(send({ type: 'shop', op: 'open' }).balance, balance0 - paid, 'the balance moved');
});

test('shop: a purchase is charged once, lands in the ledger, and the reply comes before the push', () => {
  fundTo(5000);                                         // enough for the merry stocking
  // ...AND THE MINE IS LET DIG FIRST. Funding this test raised the ledger's token count, which is
  // the mine's depth (mine.js), so the next push after it claims the ground those tokens dug and
  // that claim is a ledger write of its own. One push here leaves no backlog, so the counters below
  // are about the purchase and nothing else; without it this test measures two writes and blames
  // the shop for one of them
  onMessage({ type: 'ready' });
  const before = send({ type: 'shop', op: 'open' }).balance;
  const bankBefore = { won: bankSum('won'), lost: bankSum('lost'), hands: bankSum('hands') };
  // what this reader already had: the receipts for the two withdrawn drawings, from the test above
  const rec0 = shopRec();
  const from = posted.length;
  // THE MERRY STOCKING, 1K, the one 1K drawing still sold. The sleeping Claude stood here until
  // 1.58.0 took it off the price list
  onMessage({ type: 'shop', op: 'buy', key: 'merry', n: 13 });
  const after = posted.slice(from);
  const reply = after.filter((m) => m.type === 'shop');
  assert.equal(reply.length, 1, 'one reply per message');
  assert.equal(reply[0].error, undefined);
  // THE REPLY FIRST, THE PUSH AFTER: the other way round and the header says the credits are gone
  // before the screen has said what they bought
  assert.ok(after.indexOf(reply[0]) < after.findIndex((m) => m.type === 'data'), 'the push arrived first');
  // the money: exactly the price, in the record, once
  const rec = shopRec();
  assert.equal(rec.spent, rec0.spent + priceOf('merry'));
  assert.equal(rec.moves, rec0.moves + 1);
  assert.deepEqual(Object.keys(rec.owned).sort(), Object.keys(rec0.owned).concat([shop.slotOf('merry')]).sort(),
    'the purchase did not land beside what was already owned, or took something with it');
  const pool = reply[0].state.pool;
  assert.equal(pool.opts.filter((o) => o.key === 'merry')[0].owned, true, 'the reply does not say it is theirs');
  assert.equal(reply[0].balance, before - priceOf('merry'), 'the balance moved by something other than the price');
  assert.equal(lastHeaderBalance(), before - priceOf('merry'), 'the header and the reply disagree');
  // and NONE OF IT IS IN THE BANK. The bank is the grow-only counters a window keeps for hands it
  // won and lost, and a purchase banked there is the bug that mints money: two windows buying one
  // thing would each bank the price of it. What the bank sees is one more move and no money at all
  assert.equal(bankSum('won'), bankBefore.won, 'a purchase was banked as winnings');
  assert.equal(bankSum('lost'), bankBefore.lost, 'a purchase was banked as a loss');
  assert.equal(bankSum('hands'), bankBefore.hands + 1, 'the write that carried it is one write');
});

test('shop: it cannot be bought twice, and the second press costs nothing', () => {
  const before = shopRec().spent, moves = shopRec().moves;
  const r = send({ type: 'shop', op: 'buy', key: 'merry', n: 14 });
  assert.equal(r.error, 'you already have the Merry Claude');
  assert.equal(shopRec().spent, before, 'a second purchase was charged for');
  assert.equal(shopRec().moves, moves, 'a refused purchase raised the clock');
});

test('shop: there is one op, and a move that spends nothing cannot be asked for', () => {
  // `use` was a second op while the shop sold a seat that could be swapped. With one thing and no
  // way back, owning it is using it, so the op is gone and a message naming it is an unknown
  // action: a move that spent nothing would still raise `moves`, and two windows writing records
  // called (moves, by) without either of them having paid is how a merge settles on a lie
  const spent = shopRec().spent, moves = shopRec().moves;
  assert.deepEqual(shop.OPS, ['buy']);
  assert.equal(send({ type: 'shop', op: 'use', key: 'sleep', n: 15 }).error, 'unknown action');
  assert.equal(send({ type: 'shop', op: 'sell', key: 'sleep' }).error, 'unknown action', 'a refund arrived');
  assert.equal(shopRec().spent, spent, 'a refused move moved money');
  assert.equal(shopRec().moves, moves, 'a refused move raised the clock');
});

test('shop: a full purse buys nothing that is not on the shelf', () => {
  // the empty slots again, this time with the money to buy something: what refuses them is the
  // catalog and not the budget
  fundTo(200000);
  const before = send({ type: 'shop', op: 'open' }).balance;
  const spent = shopRec().spent, moves = shopRec().moves;
  assert.ok(before > 100000, 'the test needs a purse this cannot be blamed on');
  for (const key of ['soon', 'witch', 'coming_soon', '__proto__']) {
    assert.equal(send({ type: 'shop', op: 'buy', key }).error, 'nothing is sold under that name', key);
  }
  assert.equal(shopRec().spent, spent, 'something not on the shelf was charged for');
  assert.equal(shopRec().moves, moves);
  assert.equal(send({ type: 'shop', op: 'open' }).balance, before, 'the balance moved');
});

test('shop: a purchase that loses the merge is neither taken nor paid for', () => {
  // The handler on its own, because what is being checked is what it does when the ledger comes
  // back holding ANOTHER window's record: it adopts that record, says so, and the purchase it just
  // made is gone, money and item together. Through the real host this would need two windows.
  // The foreign record below owns nothing at nine moves, which one shelf row cannot produce; it is
  // the shape of a record from a build with more on sale, and it is here because what is being read
  // is that NOTHING is lifted out of the loser (shop.js, merge)
  const other = { by: 'ffffffffffffffff', owned: {}, moves: 9, spent: priceOf('merry') * 9 };
  const sent = [];
  let stored = null;
  const h = shop.createHandler({
    reply: (key, viewer, rec, n, error) => sent.push({ key, n, error, state: viewer.view(rec, 1e9) }),
    budget: () => 1e9,
    replica: () => 'aaaaaaaaaaaaaaaa',
    ensureReplica() {},
    // the write lands on a store another window has already moved past, so the merge keeps theirs
    record: (net, extra) => {
      assert.equal(net, 0, 'the bank was handed part of a purchase');
      stored = shop.merge(other, extra.shop);
      return { shop: stored };
    },
    storedShop: () => stored,
    push() {}, log() {}
  });
  h.handle({ type: 'shop', op: 'buy', key: 'merry', n: 21 });
  const last = sent[sent.length - 1];
  assert.equal(last.error, 'another window spent these credits first');
  assert.equal(stored.by, other.by, 'the two windows did not settle on one record');
  assert.equal(stored.spent, other.spent, 'the dropped purchase was charged for');
  assert.equal(shop.owns(stored, 'merry'), false, 'the dropped purchase left its item behind');
  // and what the screen is shown is the record that won, not the one it asked for
  assert.deepEqual(last.state.owned, []);
  assert.equal(last.state.pool.opts.filter((o) => o.key === 'merry')[0].owned, false);
  // the next move this window makes is made on the record that won, so it is offered again
  h.handle({ type: 'shop', op: 'buy', key: 'merry', n: 22 });
  // (this stub stores the handler's own argument, which is null for "nothing went wrong")
  assert.equal(sent[sent.length - 1].error, null, 'the window could not buy on the record that won');
  assert.equal(shop.owns(stored, 'merry'), true);
  assert.equal(stored.spent, other.spent + priceOf('merry'), 'the second purchase was not charged for');
});

// WHAT WAS FREE YESTERDAY IS HANDED OVER, NOT TAKEN BACK. Every appearance on the third shelf
// shipped free at least one release before it was priced, so a reader already wearing one is given
// it for nothing when the price arrives. The handler on its own again, because what is being checked is the WRITE: that it goes
// in once, that running it again does nothing at all, and that it mints no credit in either
// direction.
test('shop: an appearance that was free is handed over once, for nothing, however often it is run', () => {
  const sold = shop.CREW.map((c) => c.key);
  let stored = null, writes = 0, nets = [];
  const h = shop.createHandler({
    reply() {}, budget: () => 1e9, replica: () => 'bbbbbbbbbbbbbbbb', ensureReplica() {},
    record: (net, extra) => { writes++; nets.push(net); stored = shop.merge(stored, extra.shop); return { shop: stored }; },
    storedShop: () => stored, push() {}, log() {}
  });
  // what the reader is wearing: one of the ones that are now sold, and two that are not
  assert.equal(h.adopt([sold[0], 'miner', 'witch']), true, 'nothing was handed over');
  assert.equal(writes, 1, 'the handover was not one write');
  assert.deepEqual(nets, [0], 'the bank was handed something by a handover');
  assert.deepEqual(Object.keys(stored.owned), [shop.slotOf(sold[0])],
    'a free appearance was stored, or the sold one was not');
  assert.equal(stored.spent, 0, 'a handover charged credits');
  assert.equal(stored.moves, 1);
  // IDEMPOTENT: the second run finds the key already there, so there is no write and no move. This
  // runs at every activation for the rest of this product's life, so "no write" is the whole point
  assert.equal(h.adopt([sold[0], 'miner', 'witch']), false, 'the handover ran twice');
  assert.equal(writes, 1, 'the second run wrote to the ledger');
  assert.equal(stored.moves, 1, 'the second run moved the record\'s clock');
  assert.equal(stored.spent, 0);
  // ...and it is the record that answers afterwards, so the thing handed over can be used
  assert.equal(shop.whyNotNpc(h.owned(), sold[0]), null, 'what was handed over cannot be worn');
  assert.equal(shop.whyNotNpc(h.owned(), sold[1]), 'that has not been bought',
    'one they were NOT wearing was handed over too');
  // ...and everything else on the shelf is still locked, however long that shelf is
  assert.deepEqual(shop.lockedNpcs(h.owned()), sold.slice(1));
  // A HANDOVER IS NOT A PURCHASE, which is what keeps the one-direction promise honest: the balance
  // is exactly what it was
  // (=== rather than assert.equal, which is strict here and tells -0 from 0: netOf is -spent)
  assert.ok(shop.netOf(stored) === 0, 'a handover moved the balance');
  // and nothing at all happens for a reader wearing none of them
  let other = null;
  const h2 = shop.createHandler({
    reply() {}, budget: () => 1e9, replica: () => 'cccccccccccccccc', ensureReplica() {},
    record: (net, extra) => { other = extra.shop; return { shop: other }; },
    storedShop: () => other, push() {}, log() {}
  });
  assert.equal(h2.adopt(['miner', 'nothing-at-all']), false);
  assert.equal(other, null, 'a reader wearing none of them was written to storage');
  assert.equal(h2.adopt([]), false);
  assert.equal(h2.adopt(null), false, 'a missing list was treated as a handover');
});

test('shop: what every push carries is what was bought and what is worn', () => {
  const d = lastPush();
  assert.ok(d.shop, 'nothing about the shop on the push');
  assert.deepEqual(d.shop.owned, shop.view(shopRec()).owned);
  // the merry stocking bought above, and the receipts for the two drawings this reader bought
  // before 1.58.0 retired them, in the catalog's order (shop.js, CATALOG: what is sold, then what was)
  assert.deepEqual(d.shop.owned, [shop.slotOf('merry'), shop.slotOf('sleep'), shop.slotOf('stocking')],
    'the purchases above are not on the push');
  assert.equal('spent' in d.shop, false, 'the push carries money it has no use for');
  // and the scenes, worked out by shop.js out of the record and the stored choice: every one on its
  // free drawing, because nothing this reader holds stands in a scene (the receipts are for drawings
  // withdrawn in 1.58.2, and the merry stocking is in the pool)
  assert.deepEqual(d.shop.slots,
    { quiet: 'float', typing: 'coding', work: 'snowball', burn: 'dozing', spent: 'stunned' });
  // ...and what is in play with no scene at all. EVERYTHING OWNED, which for this reader is the
  // merry stocking bought above and nothing else: the pool's default is "everything owned", and
  // ownership is the same question `owns` answers everywhere else. Bought, it is in play with no
  // second press; a priced drawing showing up unbought would be a teaser for something nobody can
  // summon, which is why the black hole is not in it
  assert.deepEqual(d.shop.pool, ['merry']);
  assert.deepEqual(d.shop.pool, shop.randomPool(d.shop.owned, {}),
    'the push worked the pool out differently from shop.js');
});

test('shop: a scene takes only a drawing that goes in it and has been bought', () => {
  const worn = () => lastPush().shop.slots;
  // no reply to a choice, by design: the data push is what says which drawing is in which scene,
  // here as for the panel's own crab, so there is nothing for `send` to wait for
  const wear = (slot, key) => onMessage({ type: 'mascotSlot', slot, key });
  // A SCENE SELLS A DRAWING AGAIN (1.60.0): the fish-bun Claude, quiet's second cell. UNBOUGHT, a
  // press of it is refused and nothing is stored...
  assert.equal(shop.whyNot(shopRec(), { op: 'buy', key: 'fishbun' }, 1e9), null, 'the test needs it on sale and unbought');
  assert.equal((gs.data.mascotSlotsV1 || {}).quiet, undefined, 'the test needs nothing chosen in quiet');
  wear('quiet', 'fishbun');
  assert.equal(worn().quiet, 'float', 'a drawing nobody bought was put on');
  assert.equal((gs.data.mascotSlotsV1 || {}).quiet, undefined, 'a refused choice was stored');
  // ...and BOUGHT through the host it is on with no second press, because a purchase that showed
  // nothing would read as nothing having happened. The purchase stores no choice: wornSlots puts a
  // bought drawing on when nothing is chosen, and that is the whole of how it got there
  const paidBefore = shopRec().spent;
  const bun = send({ type: 'shop', op: 'buy', key: 'fishbun', n: 41 });
  assert.equal(bun.error, undefined, 'it could not be bought: ' + bun.error);
  assert.equal(shopRec().spent, paidBefore + priceOf('fishbun'));
  assert.equal(worn().quiet, 'fishbun', 'the purchase was not worn without a second press');
  assert.equal((gs.data.mascotSlotsV1 || {}).quiet, undefined, 'buying a drawing stored a choice');
  // ...and the scene it stands in is one a press can change now, with two of the reader's own in it
  const quietRow = bun.state.slots.filter((x) => x.id === 'quiet')[0];
  assert.deepEqual(quietRow.opts.map((o) => o.key + (o.owned ? '' : '?')), ['float', 'fishbun']);
  assert.equal(quietRow.pick, true, 'a scene with two of their own is settled');
  // EVERY CHOICE BELOW IS A PREFERENCE AND NOT MONEY, read from here
  const spent = shopRec().spent, owned = JSON.stringify(shopRec().owned), moves = shopRec().moves;
  // the free alternative in the burning scene, which needs no purchase (the floating Claude; the
  // typing scene's free alternative was the desk, which 1.57.0 took out)
  wear('burn', 'float');
  assert.equal(worn().burn, 'float');
  assert.equal(gs.data.mascotSlotsV1.burn, 'float', 'the choice is not in globalState');
  // ...AND THE SCENE BESIDE IT DID NOT MOVE WITH IT, which used to be checked by putting the shared
  // drawing into both scenes in turn. Two scenes do share a free drawing (`float` in quiet and burn
  // since 1.53.1), but which one a scene wears is stored per scene, so what is left to say is that
  // one press wrote one key, which is the same property read off the store
  assert.deepEqual(Object.keys(gs.data.mascotSlotsV1), ['burn'],
    'one press wrote more than one scene');
  assert.equal(worn().quiet, 'fishbun', 'a press on one scene moved another');
  // TAKING A BOUGHT SCENE DRAWING OUT AND PUTTING IT BACK (on the sleeping Claude until 1.58.2
  // withdrew it, on the fish-bun one since 1.60.0). A choice of the scene's free drawing is stored by
  // name like any other, and it holds over the purchase on every push after it
  wear('quiet', 'float');
  assert.equal(worn().quiet, 'float', 'the bought drawing could not be taken back out');
  assert.equal(gs.data.mascotSlotsV1.quiet, 'float');
  onMessage({ type: 'ready' });
  assert.equal(worn().quiet, 'float', 'the next push put the bought drawing back over a choice');
  wear('quiet', 'fishbun');
  assert.equal(worn().quiet, 'fishbun');
  // back on the free one, which is where the rest of this file reads this reader's quiet scene
  wear('quiet', 'float');
  assert.equal(worn().quiet, 'float');
  // REFUSED BY THE HOST, every one of them, and nothing moves
  const before = JSON.stringify(worn());
  // ...the two withdrawn scene drawings among them, `quiet` <- `sleep` for a reader who HOLDS ITS
  // RECEIPT, and `work` <- `digging`: neither stands in a scene since 1.58.2 (shop.js, RETIRED)
  // ...and the bought fish-bun Claude in a scene it does not stand in
  for (const [slot, key] of [['quiet', 'sleep'], ['quiet', 'idle'], ['typing', 'sleep'], ['burn', 'coding'],
    ['spent', 'sleep'], ['nope', 'idle'], ['burn', 'nothing'], ['burn', ''], ['quiet', 'mascot:idle'],
    ['work', 'digging'], ['work', 'coding'], ['typing', 'working'], ['burn', 'despair'], ['burn', 'fishbun']]) {
    wear(slot, key);
    assert.equal(JSON.stringify(worn()), before, slot + ' <- ' + key + ' was allowed');
  }
  // THE MONEY RECORD DID NOT MOVE for any of it: a preference is not a purchase
  assert.equal(shopRec().spent, spent, 'choosing a drawing cost credits');
  assert.equal(JSON.stringify(shopRec().owned), owned, 'choosing a drawing changed what is owned');
  assert.equal(shopRec().moves, moves, 'choosing a drawing moved the record\'s clock');
});

test('shop: a drawing nobody bought cannot be worn, whatever is stored', () => {
  // the stored choice is read against what the reader owns on EVERY push, so a record that loses a
  // merge in another window (or a store edited by hand) cannot leave a drawing on screen that was
  // never paid for
  const FREE = { quiet: 'float', typing: 'coding', work: 'snowball', burn: 'dozing', spent: 'stunned' };
  assert.deepEqual(shop.wornSlots([], { quiet: 'sleep' }), FREE);
  assert.deepEqual(shop.wornSlots([], { burn: 'nothing', typing: 'idle', quiet: 'sleep', bogus: 'x' }),
    FREE, 'a stored choice was believed');
  assert.equal(shop.whyNotWear([], 'quiet', 'sleep'), 'that does not go there');
  // ...and a receipt does not change that: the sleeping Claude is withdrawn from its owners too
  assert.equal(shop.whyNotWear([shop.slotOf('sleep')], 'quiet', 'sleep'), 'that does not go there');
  assert.equal(shop.whyNotWear([], 'burn', 'coding'), 'that does not go there');
  assert.equal(shop.whyNotWear([], 'nope', 'idle'), 'no such scene');
});

// A POOL CELL HAS TWO LIVES and this is the join between them: unbought it is a price like any
// other, and bought it is a switch. The switch is the only thing a reader can do about a drawing
// that turns up on its own, it is on the drawing itself rather than in a settings sheet, and
// emptying the row is how the whole thing is turned off, so off has to be a state the model holds.
test('shop: a drawing in that row is bought first and is a switch after', () => {
  const only = shop.POOL[0];
  const pool = () => lastPush().shop.pool;
  const set = (key, on) => onMessage({ type: 'mascotPool', key, on });
  assert.equal(shop.whyNot(shopRec(), { op: 'buy', key: only }, 1e9), null, 'the test needs ' + only + ' on sale and unbought');
  // WHAT IS ALREADY IN PLAY is the merry stocking bought above. It is the backdrop here and not the
  // subject, so every check below is about `only` against it
  const others = pool().filter((k) => k !== only);
  // UNBOUGHT IT IS NOT IN PLAY, and it cannot be switched into play either: the switch is for
  // something that was paid for, and the host says so rather than the screen
  assert.equal(pool().indexOf(only), -1, 'something nobody bought was in play');
  set(only, true);
  assert.equal(pool().indexOf(only), -1, 'an unbought drawing was switched on');
  assert.deepEqual(pool(), others, 'a refused switch moved the rest of the row');
  assert.equal(shop.whyNotPool([], only), 'that has not been bought');
  // ...so it is bought, off the same message and the same ladder as every other priced drawing
  const paid = shopRec() ? shopRec().spent : 0;
  const bought = send({ type: 'shop', op: 'buy', key: only, n: 61 });
  assert.equal(bought.error, undefined, 'the pool drawing could not be bought');
  assert.equal(shopRec().spent, paid + shop.itemOf(only).price, 'it was not charged its own price');
  assert.equal(shop.whyNotPool([shop.slotOf(only)], only), null);
  // AND BUYING IT PUTS IT IN PLAY, with no second press. A purchase that showed nothing would
  // read as nothing having happened, which is the scenes' rule too (wornSlots)
  assert.deepEqual(pool(), shop.POOL.filter((k) => k === only || others.indexOf(k) >= 0),
    'buying it did not put it in play');

  const spent = shopRec().spent, owned = JSON.stringify(shopRec().owned);
  set(only, false);
  assert.deepEqual(pool(), others, 'it could not be switched off on its own');
  // ...and the rest of the row after it, so the row is empty and the next checks are about that
  for (const k of others) set(k, false);
  assert.deepEqual(pool(), [], 'the last one could not be switched off');
  assert.deepEqual(gs.data.mascotSlotsV1[shop.POOL_ID], [], 'the switch is not in globalState');
  // AN EMPTY LIST IS NOT "NOTHING STORED". The default is everything OWNED, so a reader who
  // turned it off must not get it back on the next launch, however much they own
  assert.deepEqual(shop.randomPool([shop.slotOf(only)], gs.data.mascotSlotsV1), []);
  assert.deepEqual(shop.randomPool([shop.slotOf(only)], {}), [only], 'nothing stored is not everything off');
  set(only, true);
  assert.deepEqual(pool(), [only], 'it could not be switched back on');
  // REFUSED BY THE HOST, and nothing moves: a key that is not in the row, a scene's drawing, junk
  const before2 = JSON.stringify(pool());
  // ...and the first stocking, which this reader HOLDS THE RECEIPT FOR and which is not in the row
  // for anybody since 1.58.2 (shop.js, RETIRED), so switching it is refused like any key not in it
  for (const key of ['idle', 'sleep', 'nothing', '', 'mascot:blackhole', '__proto__', 'stocking']) {
    set(key, false);
    assert.equal(JSON.stringify(pool()), before2, key + ' was allowed into the row');
    set(key, true);
    assert.equal(JSON.stringify(pool()), before2, key + ' was switched into the row');
  }
  assert.equal(shop.whyNotPool([shop.slotOf(only), shop.slotOf('stocking')], 'stocking'),
    'that is not one of the random drawings');
  assert.equal(shop.whyNotPool([shop.slotOf(only)], 'idle'), 'that is not one of the random drawings');
  // a press that asks for the state it is already in writes nothing
  assert.equal(shop.poolAfter([shop.slotOf(only)], gs.data.mascotSlotsV1, only, true), null);
  // and no money moved for any of it
  assert.equal(shopRec().spent, spent, 'switching a drawing cost credits');
  assert.equal(JSON.stringify(shopRec().owned), owned, 'switching a drawing changed what is owned');
});

// AN APPEARANCE IS BOUGHT WHERE IT IS PUT ON (1.55.0). The Shop screen stopped selling the crew,
// and the agent's own settings sheet sells it instead, through the very message the shop sends: a
// `buy` with the agent's name beside the key. There is no second purchase path, so everything the
// tests above pin about a purchase (one write, the reply before the push, nothing in the bank) is
// this purchase's too, and what is pinned here is the one thing it adds: the appearance lands on
// THAT agent, in the same write and the same push, and on no other.
test('shop: an appearance bought from an agent\'s sheet is charged once and put on that agent', () => {
  fundTo(400000);
  // LET THE MINE CLAIM WHAT THE FUNDING DUG, as above, but to the end: this raise is large enough
  // that one push does not finish it (mine.js claims CLAIM_CELLS a message), and a claim left over
  // would land in the same push as the purchase and be counted as its write
  for (let i = 0, h0 = -1; i < 100 && bankSum('hands') !== h0; i++) { h0 = bankSum('hands'); onMessage({ type: 'ready' }); }
  const key = 'crab_astro_rainbow', who = 'code-reviewer';
  assert.ok(shop.whyNotNpc(shopRec() ? shop.view(shopRec()).owned : [], key), 'the test needs it unbought');
  const before = send({ type: 'shop', op: 'open' }).balance;
  const spent = shopRec().spent, moves = shopRec().moves, hands = bankSum('hands');
  const worn = Object.assign({}, gs.data.agentAppearanceV1 || {});
  const from = posted.length;
  onMessage({ type: 'shop', op: 'buy', key, n: 71, agent: who });
  const after = posted.slice(from);
  const reply = after.filter((m) => m.type === 'shop');
  const pushes = after.filter((m) => m.type === 'data');
  assert.equal(reply.length, 1, 'one reply per message');
  assert.equal(reply[0].error, undefined, 'the sheet could not buy it');
  assert.equal(pushes.length, 1, 'the purchase and the choice went out as two pushes');
  assert.ok(after.indexOf(reply[0]) < after.indexOf(pushes[0]), 'the push arrived first');
  // the money: exactly the price, in the record, once, and nothing in the bank
  assert.equal(shopRec().spent, spent + priceOf(key), 'it was not charged its own price');
  assert.equal(shopRec().moves, moves + 1);
  assert.equal(bankSum('hands'), hands + 1, 'the write that carried it is one write');
  assert.equal(reply[0].balance, before - priceOf(key));
  assert.equal(shop.owns(shopRec(), key), true);
  // ...and ON THAT AGENT, with no second press, stored where the picker's own press stores it
  const d = pushes[0].data;
  assert.equal(d.appearance[who], key, 'what was bought is not on the agent it was bought for');
  assert.equal(gs.data.agentAppearanceV1[who], key, 'it was put on and not stored');
  assert.deepEqual(Object.keys(gs.data.agentAppearanceV1).filter((n) => n !== who).sort(),
    Object.keys(worn).filter((n) => n !== who).sort(), 'another agent was dressed too');
  // ...and it is no longer locked, which is what takes the price off the sheet's cell
  assert.deepEqual(d.shop.npcLocked, shop.CREW.map((c) => c.key).filter((k) => k !== key));
  assert.equal(d.shop.npcPrices[key].price, priceOf(key), 'the price list shrank with the purchase');
  // A SECOND PRESS COSTS NOTHING and dresses nobody: the refusal is the shop's own
  const again = send({ type: 'shop', op: 'buy', key, n: 72, agent: 'Plan' });
  assert.equal(again.error, 'you already have the Rainbow Claude');
  assert.equal(shopRec().spent, spent + priceOf(key), 'a second purchase was charged for');
  assert.equal((gs.data.agentAppearanceV1 || {}).Plan, worn.Plan, 'a refused purchase dressed an agent');
  // and now it is a cell the reader owns, so the picker's plain press takes it off and puts it back
  onMessage({ type: 'setAppearance', name: who, appearance: '' });
  assert.equal(gs.data.agentAppearanceV1[who], undefined, 'it could not be taken off');
  onMessage({ type: 'setAppearance', name: who, appearance: key });
  assert.equal(gs.data.agentAppearanceV1[who], key, 'what was bought could not be put back on');
  // A PURCHASE WITH NO AGENT, OR ONE THAT IS NOT A NAME, OWNS IT AND DRESSES NOBODY. Each of these is
  // one of the other three appearances, so each is a real purchase that went through
  const rest = shop.CREW.map((c) => c.key).filter((k) => k !== key);
  const junk = [undefined, 42, 'x'.repeat(129)];
  rest.forEach((k, i) => {
    const snap = JSON.stringify(gs.data.agentAppearanceV1);
    const paid = shopRec().spent;
    const msg = { type: 'shop', op: 'buy', key: k, n: 80 + i };
    if (junk[i] !== undefined) msg.agent = junk[i];
    assert.equal(send(msg).error, undefined, k + ' could not be bought');
    assert.equal(shopRec().spent, paid + priceOf(k), k + ' was not charged its price');
    assert.equal(JSON.stringify(gs.data.agentAppearanceV1), snap, k + ' was put on ' + String(junk[i]));
  });
  assert.deepEqual(lastPush().shop.npcLocked, [], 'something bought is still locked');
  // ...and a NAME ON ANOTHER SHELF'S PURCHASE dresses nobody either: the agent is read for the third
  // shelf only, by the row's prefix (shop.js, wearBought). The first shelf has nothing left to sell
  // by this point in the file (the merry stocking and the black hole were bought above, and the rest
  // left the price list in 1.58.0), so this is a theme; a drawing is the handler test's below
  const other = shop.CATALOG.filter((i) => i.price && !i.retired && shop.kindOf(i.key) !== shop.NPC_SLOT
    && !shop.owns(shopRec(), i.key))[0];
  assert.ok(other, 'the test needs a row off another shelf that nobody has bought');
  const snap = JSON.stringify(gs.data.agentAppearanceV1);
  assert.equal(send({ type: 'shop', op: 'buy', key: other.key, n: 90, agent: who }).error, undefined);
  assert.equal(JSON.stringify(gs.data.agentAppearanceV1), snap, other.key + ' was put on an agent');
});

// THE PARTS OF THAT A PURSE CANNOT REACH: what is refused and what loses the merge dresses nobody.
// The handler on its own, for the merge test's reason above: through the real host this would need a
// second window, and a purse that is short of one price and not of another.
test('shop: a sheet that cannot pay, or loses the merge, puts nothing on anybody', () => {
  const dressed = [];
  let stored = null, budget = 500, writes = 0, against = null;
  const sent = [];
  const h = shop.createHandler({
    reply: (key, viewer, rec, n, error) => sent.push(error),
    budget: () => budget, replica: () => 'dddddddddddddddd', ensureReplica() {},
    record: (net, extra) => {
      writes++;
      stored = against ? shop.merge(against, extra.shop) : shop.merge(stored, extra.shop);
      return { shop: stored };
    },
    storedShop: () => stored, push() {}, log() {},
    wear() { throw new Error('an appearance reached the theme wear'); },
    wearNpc: (name, key) => dressed.push([name, key])
  });
  // SHORT: 500 credits against a 1,000 one is refused with the shop's own words, and writes nothing
  h.handle({ type: 'shop', op: 'buy', key: 'crab_astro_cosmic', n: 1, agent: 'Plan' });
  assert.equal(sent.pop(), 'not enough credits');
  assert.equal(writes, 0, 'a refusal was written');
  assert.deepEqual(dressed, [], 'a purchase that was refused dressed an agent');
  // ENOUGH: one write and exactly one wear, with the name the message carried
  budget = 5000;
  h.handle({ type: 'shop', op: 'buy', key: 'crab_astro_cosmic', n: 2, agent: 'Plan' });
  assert.equal(sent.pop(), null);
  assert.equal(writes, 1);
  assert.deepEqual(dressed, [['Plan', 'crab_astro_cosmic']]);
  // A DRAWING with a name on the message is bought and put on nobody: the agent is read for the third
  // shelf only, by the row's prefix (shop.js, wearBought). The first shelf's half of the real host's
  // check above, which runs out of drawings to buy before it gets there
  h.handle({ type: 'shop', op: 'buy', key: 'merry', n: 4, agent: 'Plan' });
  assert.equal(sent.pop(), null, 'the drawing could not be bought');
  assert.equal(writes, 2);
  assert.equal(shop.owns(stored, 'merry'), true);
  assert.deepEqual(dressed, [['Plan', 'crab_astro_cosmic']], 'a drawing was put on an agent');
  // LOST: another window's record wins the merge, so the purchase is gone and so is the wear
  against = { by: 'ffffffffffffffff', owned: {}, moves: 99, spent: 99000 };
  h.handle({ type: 'shop', op: 'buy', key: 'crab_astro_rainbow', n: 3, agent: 'Plan' });
  assert.equal(sent.pop(), 'another window spent these credits first');
  assert.deepEqual(dressed, [['Plan', 'crab_astro_cosmic']], 'a purchase that lost the merge dressed an agent');
});

// --- the mine: the one game that is played by working --------------------------------------------
//
// The judging and the record's own rules are test/mine.test.js's, and the five claims it proves are
// listed in mine.js's header. What is pinned HERE is the WIRING, which is the half that can mint
// money: the ground is swept off the ledger's own token count and not off a clock, the claim and
// the purchase travel in one write, the money lands in the record rather than in the bank, and the
// reply goes out before the push.
//
// Every figure below is the engine's own answer rather than a number typed twice: the layout is a
// pure function of the depth, so `mine.sweep` can be asked what this ledger is about to pay and the
// test then checks that the handler wired exactly that into the record and the reply.
const mine = require(path.join(ROOT, 'mine.js'));
const credits = require(path.join(ROOT, 'credits.js'));
const mineRec = () => (gs.data[LEDGER].mine || null);
const tokNow = () => credits.weightedTotal(credits.normalizeLedger(gs.data[LEDGER]));
// Another day in the ledger, in millions of weighted tokens. Input tokens weigh 1, so a million of
// them is a million weighted and ten metres of drift at full speed (mine.js, TOK_PER_M)
function digMt(day, mt) {
  gs.data[LEDGER].days[day] = { input: mt * 1000000, output: 0, cache_creation: 0, cache_read: 0 };
}

test('mine: open answers with the drift, and with nothing beyond the lookahead', () => {
  onMessage({ type: 'ready' });                 // no backlog left over from the shop's funding
  const r = send({ type: 'mn', op: 'open', n: 31 });
  assert.equal(r.n, 31, 'the reply echoes the request number');
  assert.equal(r.error, undefined);
  const v = r.state;
  assert.equal(v.unit, mine.UNIT, 'the screen would have to invent the word');
  // THE CAMERA'S STRIDE COMES THROUGH THE HOST AS WELL (docs/mine-mockup/spec-idle.md, section 9):
  // the screen parks every cell / 3 metres so that a cell boundary is one of its stops, and where
  // a seam may stand is this engine's judgment rather than something a 72px box may assume
  assert.deepEqual(v.window, { behind: mine.BEHIND_M, ahead: mine.AHEAD_M, cell: mine.CELL_M });
  // THE ONE THING THIS HOST KEEPS BACK. A webview holding the seam positions ten thousand metres
  // out is holding the rest of the deck (games/README.md, section 2)
  assert.ok(v.seam.every((s) => s.at > v.depth && s.at <= v.depth + v.window.ahead),
    'a seam outside the lookahead reached the webview: ' + JSON.stringify(v.seam));
  // THE KEY IN HAND IS PART OF THE ANSWER since 1.40.0: a seam carries whether this pick opens it
  // (mine.js, the seam table's `gate`), and this reader has bought nothing, so the window is the
  // one bare hands are shown
  assert.equal(v.step, mine.FIST, 'a reader who has bought nothing was sent a step');
  assert.equal(v.tier, 0, 'a reader who has bought nothing was given a look');
  assert.deepEqual(v.seam, mine.seamsAhead(v.depth, mine.FIST), 'the window the screen is shown is not the engine\'s');
  // ...and the fold's pay table says what things are worth and not how dense the rock is
  assert.ok(v.pays.every((p) => p.odds === undefined), 'the odds travelled with the pay table');
  assert.equal(v.offer.price, mine.priceOf(1), 'the screen is being offered a price of its own');
  // the stone in hand is the fist's, because nothing has been bought yet. The BAG is not empty by
  // now and that is not a fault: every push in the lanes above this one ran the mine's own hook, so
  // the wall has been giving up gems while the other screens were being tested
  assert.equal(v.stone.of, mine.swingsOf(1) * mine.FIST_DIV, 'bare hands break a stone at a pick\'s pace');
  assert.equal(v.got.length, mine.ROWS, 'the bag the screen is shown is not one count per row');
});

test('mine: a step is charged in the record, and the reply comes before the push', () => {
  const price = mine.priceOf(1);
  const before = send({ type: 'mn', op: 'open' }).balance;
  const bank0 = { won: bankSum('won'), lost: bankSum('lost'), hands: bankSum('hands') };
  const from = posted.length;
  onMessage({ type: 'mn', op: 'buy', n: 32 });
  const after = posted.slice(from);
  const reply = after.filter((m) => m.type === 'mn');
  assert.equal(reply.length, 1, 'one reply per message');
  assert.equal(reply[0].error, undefined);
  // THE REPLY FIRST, THE PUSH AFTER, like every table: the other way round and the header says the
  // credits are gone before the screen has said what they bought
  assert.ok(after.indexOf(reply[0]) < after.findIndex((m) => m.type === 'data'), 'the push arrived first');
  assert.equal(mineRec().step, 1, 'the step is not in the ledger');
  assert.equal(mineRec().spent, price, 'what it cost is not in the record');
  assert.equal(reply[0].balance, before - price, 'the balance moved by something other than the price');
  assert.equal(lastHeaderBalance(), before - price, 'the header and the reply disagree');
  // and none of it is in the bank, which is the grow-only counter per window: a purchase banked
  // there is the shape of the bug that minted 372,000 credits out of one sword
  assert.equal(bankSum('won'), bank0.won, 'a purchase was banked as winnings');
  assert.equal(bankSum('lost'), bank0.lost, 'a purchase was banked as a loss');
  assert.equal(bankSum('hands'), bank0.hands + 1, 'the write that carried it is one write');
});

test('mine: the ground the work broke yields once, into the bag, and nothing is banked', () => {
  const rec0 = mineRec();
  const bank0 = { won: bankSum('won'), lost: bankSum('lost'), hands: bankSum('hands') };
  // 20 MT of work: a thousand stones with the first step just fitted, which is ten cells of the
  // drift. The pick lasts 700 of them and the hands take the rest, which is why this is also the
  // lane where a worn pick is answered for
  digMt('2026-09-03', 20);
  const want = mine.sweep(mine.load(rec0, 0), tokNow());
  assert.ok(want.claim && want.claim.worth > 0, 'this ledger breaks no ground that yields: pick another figure');
  const from = posted.length;
  onMessage({ type: 'ready' });                 // the host's own push, which is what digs
  const sent = posted.slice(from).filter((m) => m.type === 'mn');
  assert.equal(sent.length, 1, 'one push, one redraw');
  const v = sent[0].state;
  assert.equal(v.depth, want.claim.depth, 'the depth the screen was shown is not the ground that was broken');
  assert.equal(v.found.pay, want.claim.worth, 'the find the screen was shown is not the one that landed');
  const rec = mineRec();
  // THE GEMS GO IN THE BAG AND NO CREDITS MOVE. The wall yields and the selling pays, which is the
  // two halves of claim (b): this lane is the first half
  assert.deepEqual(rec.got, want.rec.got, 'what the wall gave up is not in the record');
  assert.equal(rec.earned, rec0.earned, 'the wall paid credits without a sale');
  assert.equal(rec.claimedTo, want.rec.claimedTo, 'the boundary did not move with the gems');
  assert.equal(sent[0].balance, lastHeaderBalance(), 'a claim moved the balance');
  assert.equal(bankSum('won'), bank0.won, 'the wall paid into the bank instead of into the record');
  assert.equal(bankSum('hands'), bank0.hands + 1, 'one claim is one write');

  // ...AND THE SAME GROUND DOES NOT YIELD TWICE. `claimedTo` is a boundary, so a second push over
  // the same tokens has nothing to claim and nothing to say (mine.js, claim (b))
  const from2 = posted.length;
  onMessage({ type: 'ready' });
  assert.equal(posted.slice(from2).filter((m) => m.type === 'mn').length, 0,
    'a push with nothing new to say said something anyway');
  assert.deepEqual(mineRec().got, rec.got, 'the same ground yielded twice');
  assert.equal(bankSum('hands'), bank0.hands + 1, 'a push with nothing to claim still wrote to the ledger');
});

test('mine: selling is what pays, once, out of the one record', () => {
  // THE SECOND HALF OF CLAIM (b), wired. The row comes off the wire and the host checks it against
  // the table; the credits land in the record's own `earned`, never in the bank, because a sale the
  // merge drops has to take its money back with its gems
  const rec0 = mineRec();
  const row = rec0.got.findIndex((n, i) => n > 0 && mine.sellable(i));
  assert.ok(row >= 0, 'nothing in the bag to sell: this lane needs the one above it');
  const held = mine.heldOf(rec0, row);
  const price = mine.SEAMS[row].pay;
  const bank0 = { won: bankSum('won'), hands: bankSum('hands') };
  const before = send({ type: 'mn', op: 'open' }).balance;
  const r = send({ type: 'mn', op: 'sell', kind: row, n: 41 });
  assert.equal(r.error, undefined);
  assert.equal(r.balance, before + held * price, 'the sale did not pay the table\'s price');
  assert.equal(mineRec().earned, rec0.earned + held * price, 'the sale is not in the record');
  assert.equal(mineRec().sold[row], rec0.sold[row] + held, 'the sale was not written down');
  assert.equal(r.state.got[row], 0, 'the screen was shown gems that were just sold');
  assert.equal(bankSum('won'), bank0.won, 'the sale was banked per window');
  assert.equal(bankSum('hands'), bank0.hands + 1, 'one sale is one write');
  // ...and the second sale of the same gems is a refusal, not a payment
  const again = send({ type: 'mn', op: 'sell', kind: row, n: 42 });
  assert.equal(again.error, 'nothing to sell');
  assert.equal(mineRec().earned, rec0.earned + held * price, 'the same gems were sold twice');
  // a row that is not a row is refused before anything is counted
  assert.equal(send({ type: 'mn', op: 'sell', kind: 99, n: 43 }).error, 'there is nothing of that kind');
  assert.equal(send({ type: 'mn', op: 'sell', n: 44 }).error, 'there is nothing of that kind');
});

test('mine: a message is answered on the record another window left, not on the copy in memory', () => {
  // Another window digs: a later record in storage, which this window has to adopt before it
  // answers anything (games/README.md, section 3 point 4)
  const other = Object.assign({}, mineRec(), {
    by: 'ffffffffffffffff', moves: mineRec().moves + 5, earned: mineRec().earned + 777
  });
  gs.data[LEDGER].mine = other;
  const r = send({ type: 'mn', op: 'open', n: 33 });
  assert.equal(r.error, undefined);
  assert.equal(mineRec().by, other.by, 'the stored record was overwritten by the copy in memory');
  assert.equal(mineRec().earned, other.earned, 'the other window\'s money was dropped');
  // and the balance the reply carries has that window's earnings in it, because there is one purse
  assert.equal(r.balance, credits.creditSummary(credits.normalizeLedger(gs.data[LEDGER]), 'x', false).balance);
});

// --- the drive ring: what the crab is measured by -----------------------------------------------
//
// The arithmetic is test/drive.test.js's. What is pinned HERE is the plumbing between a transcript
// on disk and the `drive` field on a push, which is where every expensive mistake in this file's
// history has been:
//   1. the field on the push is the kernel over the ring, at the plan's own allowance.
//   2. ONE RESPONSE IS COUNTED ONCE. Claude Code writes one line per content block and only output
//      grows between them, so counting each line would read about twice the work.
//   3. ...INCLUDING ACROSS AN INCREMENTAL READ. Only appended bytes are parsed and a response's
//      later snapshot lands in a different read than its first, so the de-duplication has to
//      survive the boundary. This is the repository's core regression point (CLAUDE.md).
//   4. A FULL RE-READ MAY NOT POUR A WHOLE TRANSCRIPT IN. A file that shrank, or a day that rolled,
//      re-reads from byte zero, and the real transcripts run to hundreds of MB.
//   5. the ring is the MACHINE's, not this window's: the drive is how hard the machine is working.
const driveMod = require(path.join(ROOT, 'drive.js'));
const DRIVE_PROJ = path.join(HOME, '.claude', 'projects', 'drive-lane');
const MINUTE = 60000;
// Prices are weekly.js's (PRICES there), used here through round numbers: a million input tokens of
// Sonnet 5.5 is $2 and of Opus 5.5 is $4, so every figure below can be checked by hand
const SONNET = 'claude-sonnet-5-5-20260101';
const OPUS = 'claude-opus-5-5-20260101';
function usageLine(id, t, model, u) {
  return JSON.stringify({
    type: 'assistant', requestId: id + '-req', timestamp: new Date(t).toISOString(), cwd: '/drive-lane',
    message: {
      id, model,
      usage: Object.assign({ input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }, u)
    }
  });
}
// EVERY OTHER TRANSCRIPT IS TAKEN AWAY FIRST, because the ring is the machine's: the lanes above
// this one leave their own files behind and a sum over all of them is not a figure anyone can check
// by hand. Deleting them also drops their cache entries on the next pass (readTokens, `live`).
//
// THIS BLOCK HAS TO STAY LAST IN THE FILE. Every lane above writes the transcript it reads, so none
// of them is hurt by this, but a lane added AFTER this one that reads a file an earlier lane wrote
// would be emptied without being told. The guard is the temp HOME: this cannot reach a real ~/.claude
function onlyTranscript(name, lines) {
  assert.match(HOME, /cuc-host-/, 'this only ever empties the lane’s own temp HOME');
  const stack = [path.join(HOME, '.claude', 'projects')];
  while (stack.length) {
    const dir = stack.pop();
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) stack.push(p);
      else if (e.name.endsWith('.jsonl')) fs.unlinkSync(p);
    }
  }
  fs.mkdirSync(DRIVE_PROJ, { recursive: true });
  const p = path.join(DRIVE_PROJ, name);
  fs.writeFileSync(p, lines.join('\n') + '\n');
  return p;
}
const ringOf = () => ext._test.readTokens([]).recent;
const cells = (ring) => Object.keys(ring).map(Number).sort((a, b) => a - b);
function near(a, b, eps, why) {
  assert.ok(Math.abs(a - b) <= eps, (why || '') + ' got ' + a + ', wanted ' + b);
}

test('drive: the push carries the kernel over the last hour, at this plan’s own allowance', () => {
  const NOW = Date.now();
  const T_NEW = NOW - 2000;            // a reply that has just landed
  const T_OLD = NOW - 20 * MINUTE;     // ...and one two taus back
  onlyTranscript('drive.jsonl', [
    usageLine('m-old', T_OLD, OPUS, { input_tokens: 1000000 }),      // $4.00
    usageLine('m-new', T_NEW, SONNET, { input_tokens: 1000000 })     // $2.00
  ]);
  // THE RING, BY HAND: two cells, one cost each, nothing else on the machine
  const want = driveMod.emptyRing();
  driveMod.add(want, T_OLD, 4, NOW);
  driveMod.add(want, T_NEW, 2, NOW);
  assert.deepEqual(cells(ringOf()), cells(want), 'the cells the two replies fall in');
  for (const b of cells(want)) near(ringOf()[b], want[b], 1e-9, 'cell ' + b);

  // ...and the figure on the push. The kernel decays with the clock, so it is bracketed between the
  // same arithmetic a moment before the push and a moment after: a decaying figure can only be
  // inside that pair, and that is exact where comparing to one instant would be a race
  const before = driveMod.of(want, Date.now(), 'max_20x');
  onMessage({ type: 'ready' });
  const got = lastPush().drive;
  const after = driveMod.of(want, Date.now(), 'max_20x');
  assert.equal(typeof got, 'number');
  assert.ok(got <= before + 1e-12 && got >= after - 1e-12,
    'the push is not the kernel: ' + got + ' outside [' + after + ', ' + before + ']');
  // and the figure itself, written down: (2 + 4*e^-2)/10 dollars a minute over an even week's rate
  near(got, 0.9326, 0.02, 'the two replies');
  // THE TIER THIS LANE HAS IS NONE (no credentials file, and a .claude.json with no tier), so the
  // allowance above is the fallback. It is the largest one on purpose, which is the calm answer
  assert.equal(ext._test.teamCfg().plan, null, 'this lane reads no tier');
});

test('drive: one response written as several lines is one response', () => {
  const T = Date.now() - 5000;
  // three streaming snapshots of ONE response: the same id and requestId, only output growing
  onlyTranscript('stream.jsonl', [
    usageLine('m-s', T, SONNET, { input_tokens: 1000000, output_tokens: 10000 }),
    usageLine('m-s', T, SONNET, { input_tokens: 1000000, output_tokens: 50000 }),
    usageLine('m-s', T, SONNET, { input_tokens: 1000000, output_tokens: 100000 })
  ]);
  const ring = ringOf();
  assert.equal(cells(ring).length, 1);
  // $2 of input plus 100k of output at $10/M = $1. The maximum, not the sum of the three
  near(ring[cells(ring)[0]], 3, 1e-9, 'the response');
});

// A LOCAL MODEL ANSWERING IS WORK. Since 1.54.0 a model with no API price costs nothing (weekly.js,
// CLAUDE_RE), and the ring is fed by weekly.workOf, which weighs such a reply at the default rate,
// rather than by costOf, which would weigh it at nothing: drive.add refuses a weight of zero, so a
// machine running only a local model would read as idle while it worked. This goes through the
// real parse path (readTokens) to the ring and on to the push, which is the line in extension.js
// the CHANGELOG's "it does not change the mascot" rests on
test('drive: a local model\'s reply moves the ring, weighed as work although it costs nothing', () => {
  const T = Date.now() - 5000;
  onlyTranscript('local.jsonl', [usageLine('m-q', T, 'qwen3.8:27b', { input_tokens: 1000000 })]);
  const ring = ringOf();
  assert.equal(cells(ring).length, 1, 'the reply opened a cell');
  near(ring[cells(ring)[0]], 5, 1e-9, 'a million input tokens at the default rate');
  onMessage({ type: 'ready' });
  assert.ok(lastPush().drive > 0, 'and the push reads the machine as working: ' + lastPush().drive);
});

test('drive: ...and it is still one response when the snapshots land in different reads', () => {
  const T = Date.now() - 5000;
  // THE CORE REGRESSION POINT. Only appended bytes are parsed (CLAUDE.md), so the second snapshot
  // of a response is read in a later pass than the first, with nothing of the first left to compare
  // it against except the accumulator's own memory
  const p = onlyTranscript('incr.jsonl', [usageLine('m-i', T, SONNET, { input_tokens: 1000000, output_tokens: 10000 })]);
  const first = ringOf();
  near(first[cells(first)[0]], 2.1, 1e-9, 'the first snapshot alone');
  // append the rest of that response, and then a second response
  fs.appendFileSync(p, [
    usageLine('m-i', T, SONNET, { input_tokens: 1000000, output_tokens: 100000 }),
    usageLine('m-j', T, SONNET, { input_tokens: 500000 })
  ].join('\n') + '\n');
  const ring = ringOf();
  assert.equal(cells(ring).length, 1, 'all three lines are in the same ten seconds');
  // $3 for the first response at its maximum, $1 for the second. 5.1 would be the first one counted
  // twice, which is exactly what reading the appended line with no memory of the earlier one does
  near(ring[cells(ring)[0]], 4, 1e-9, 'the two responses');
  // and a partial trailing line waits for its own append rather than being parsed in half
  fs.appendFileSync(p, usageLine('m-k', T, SONNET, { input_tokens: 1000000 }).slice(0, 40));
  near(ringOf()[cells(ring)[0]], 4, 1e-9, 'half a line counted as a reply');
});

test('drive: a transcript that is re-read from byte zero does not count twice', () => {
  const T = Date.now() - 5000;
  const lines = [
    usageLine('m-a', T, SONNET, { input_tokens: 1000000 }),
    usageLine('m-b', T, OPUS, { input_tokens: 1000000 })
  ];
  const p = onlyTranscript('reparse.jsonl', lines);
  const b = cells(ringOf())[0];
  near(ringOf()[b], 6, 1e-9, '$2 and $4');
  // A FILE THAT SHRANK is the full re-parse this can force (readTokens, `fullParse`); the day
  // rolling takes the same branch and cannot be forced without moving the clock. The accumulator is
  // thrown away with the ring inside it, so the re-read has to rebuild the same figure and not add
  // to the old one
  fs.writeFileSync(p, lines[0] + '\n');
  near(ringOf()[b], 2, 1e-9, 'the file after it shrank');
  fs.writeFileSync(p, lines.join('\n') + '\n');
  near(ringOf()[b], 6, 1e-9, 'and grown again');
});

test('drive: a full re-read of an old transcript puts none of it in the ring', () => {
  const NOW = Date.now();
  // THE FAULT THIS WINDOW EXISTS FOR, at the scale it really happens: a day of replies in one file,
  // re-read from byte zero. Without the cutoff the crab would read last night's shift, and the ring
  // would hold a day of cells instead of an hour's
  const lines = [];
  for (let i = 1; i <= 24; i++) lines.push(usageLine('m-h' + i, NOW - i * 60 * MINUTE, OPUS, { input_tokens: 1000000 }));
  lines.push(usageLine('m-now', NOW - 3000, SONNET, { input_tokens: 1000000 }));
  onlyTranscript('long.jsonl', lines);
  const ring = ringOf();
  // exactly one cell: every hourly reply is an hour or more back, and the hour is exclusive at 3600s
  assert.equal(cells(ring).length, 1, 'the ring holds ' + cells(ring).length + ' cells of the day');
  near(ring[cells(ring)[0]], 2, 1e-9, 'only the reply from this minute');
  // and the accumulator does not carry keys for what it refused, which is the other half of the cost
  assert.ok(driveMod.of(ring, Date.now(), 'max_20x') < 1, 'a day of work read as the last hour');
});

test('drive: an empty machine reads zero rather than nothing', () => {
  onlyTranscript('quiet.jsonl', [JSON.stringify({ type: 'user', timestamp: new Date().toISOString(), message: { content: 'hello' } })]);
  assert.deepEqual(ringOf(), {}, 'a transcript with no reply in it opens no cell');
  onMessage({ type: 'ready' });
  assert.equal(lastPush().drive, 0, 'and the push says zero, which the crab reads as quiet');
});

// ---------------------------------------------------------------------------------------------
// the week that ended (recap.js)
// ---------------------------------------------------------------------------------------------
// WHAT THIS GUARDS IS AN ORDER, AND AN ORDER IS INVISIBLE FROM INSIDE EITHER MODULE. recap.js
// copies the finished week's rise out of forecast.js, and forecast.observe() throws that series
// away one line later and for good: swap the two lines in processTapped and the copy finds nothing.
// The refusal recap.js logs for an empty curve is written SYNCHRONOUSLY, before its aggregation is
// awaited, so a synchronous test can see it; what it cannot see is the letter itself, which lands a
// transcript scan later and is what test/recap.test.js reads field by field.
//
// LAST IN THE FILE ON PURPOSE: a tap replaces usageCache and, because these readings are of another
// window, forecast.js's restored pace series with it. Nothing after this would be reading what it
// was given at the top.
const recapSec = (ms) => Math.floor(ms / 1000);
const recapTap = (pct, resetMs) => ext._test.processTapped(JSON.stringify({
  five_hour: { utilization: 20, resets_at: recapSec(Date.now() + 3600 * 1000) },
  seven_day: { utilization: pct, resets_at: recapSec(resetMs) }
}));
// TWO READINGS IN ONE MILLISECOND ARE ONE READING. processTapped stamps with Date.now() and both
// recap.js and forecast.js drop an answer that is not newer than the one they hold (an answer CAN
// arrive behind one already taken, through the tap, the poll or a restored value). Two taps in a
// row take well under a millisecond here, so the clock is stepped between them rather than hoped
// for. Without this wait the same code passed in one checkout and failed "the roll was not
// noticed" in a copy of it, which is the only kind of failure that cannot be read off a diff
const recapStepClock = () => { const until = Date.now() + 2; while (Date.now() < until) { /* spin */ } };

test('a weekly reset is noticed through the tap, and the curve is still there when it is', () => {
  // a window whose reset has just gone by, and the one that replaces it. A real reading reports a
  // reset in the future right up to the roll and the next one reports the new window, so a second
  // past the old reset is where this transition always happens
  const A = Date.now() - 1000;
  const B = A + 7 * 86400 * 1000;
  const sec = recapSec;
  const tap = recapTap;
  const from = logged.length;
  const stepClock = recapStepClock;

  tap(61, A);
  stepClock();
  // the mark, under the key the letters are stored beside: this is the wiring, not the module
  assert.ok(gs.data.recapSeenV1, 'no mark was stored, so no reset can ever be noticed');
  assert.equal(gs.data.recapSeenV1.reset, sec(A) * 1000);
  assert.equal(gs.data.recapSeenV1.p, 61);
  const before = ext._test.forecast.curve('seven_day', A);
  assert.equal(before.length, 1, 'and the window has a curve to be copied');
  assert.equal(before[0][0], 61);

  tap(2, B);
  assert.equal(gs.data.recapSeenV1.reset, sec(B) * 1000, 'the roll was not noticed at all');
  // THE HAZARD IS LIVE, which is what keeps the assertion below from passing vacuously: by the time
  // the tap returns, the week that ended does not exist in forecast.js any more
  assert.equal(ext._test.forecast.curve('seven_day', A), null);
  // ...so had the copy been taken after that line, this refusal would be in the log
  const said = logged.slice(from).join('\n');
  assert.ok(said.indexOf('no curve left to copy') < 0, said);
});

// THE CHANNEL THE TEST ABOVE LEANS ON, PROVED IN THE ONE DIRECTION ABSENCE CANNOT PROVE. That test
// asserts a line is MISSING, and a log that was never wired up satisfies that for nothing: replacing
// `log: logLine` in activate's recap.init with `log: null` left it green. So one refusal has to be
// seen to ARRIVE. The one used here is the cheapest to provoke through a real tap: a reading that
// reports a different window while this one's reset is still hours away is a limit being
// reconfigured rather than a week ending, and recap.js says so in the caller's own tick.
test('a refusal recap.js writes reaches the output channel', () => {
  const F = Date.now() + 2 * 3600 * 1000;      // a reset two hours out: no week has ended
  const G = F + 7 * 86400 * 1000;
  recapStepClock();                            // the test above tapped in this millisecond
  recapTap(10, F);
  recapStepClock();
  assert.equal(gs.data.recapSeenV1.reset, recapSec(F) * 1000, 'the mark did not follow the reading');
  const from = logged.length;
  recapTap(11, G);                             // a different window, with the first still ahead
  const said = logged.slice(from).join('\n');
  assert.ok(/recap: the window ending .* has not ended yet/.test(said), said);
});

// THE OTHER READING PATH IS refreshUsage, AND NO TEST CAN DRIVE IT: it makes an HTTPS call for its
// answer. The test above covers the tap behaviourally and this covers both of them as text, which
// is the weaker guard of the two and the only one available for the half that cannot be run. It
// fails loudly rather than quietly if a third reading path appears, which is the point: a path that
// takes a reading and does not copy the week first is a path that eats a letter once a week.
test('both reading paths copy the week before forecast.js forgets it', () => {
  const src = fs.readFileSync(path.join(ROOT, 'extension.js'), 'utf8');
  // BOTH KINDS OF COMMENT, because only one of them was being dropped: the prose around these two
  // lines names them, so a `//` line had to go, and a call commented out with `/* */` was then
  // counted as a live one. A reading path that has been commented out is exactly the thing this
  // assertion is for
  const order = src.replace(/\/\*[\s\S]*?\*\//g, '').split('\n')
    .filter((l) => !/^\s*\/\//.test(l))
    .map((l) => (/\b(recap|forecast)\.observe\(/.exec(l) || [])[1])
    .filter(Boolean);
  assert.deepEqual(order, ['recap', 'forecast', 'recap', 'forecast'],
    'extension.js takes its readings as: ' + order.join(', '));
  // AND THE KEY THE LETTERS GO IN, which the test above cannot reach: the write lands a transcript
  // scan after the tap returns, and nothing reads the key yet (the page comes later), so a rename
  // or a typo there would be found by nobody at all. The mark's key IS reached, in that test
  assert.ok(/recapLettersV1/.test(src), 'the letters are no longer stored under the name the design fixed');
  // AND NEITHER PATH READS A PERCENTAGE RAW, which is the same weak guard for the same unrunnable
  // half: the fetch path read `u.seven_day.utilization` straight off the body, so the door that was
  // put on the tap would have been one wire out of two. Every line in this file that builds a limit
  // reading is listed, and each is either handed pctOf's answer or is the one exception, named here
  // so the gap is on the record: extractFable reads `l.percent`, whose figure is live only (the
  // Fable meter) and never reaches the letter, forecast.js or weekly.js
  const limits = src.split('\n').filter((l) => /used_percentage: /.test(l) && /resets_at:/.test(l));
  assert.equal(limits.length, 5, 'the lines that build a limit reading: ' + limits.length);
  assert.equal(limits.filter((l) => /pctOf\(/.test(l)).length, 4, 'four of them go through the door');
  assert.equal(limits.filter((l) => /l\.percent/.test(l)).length, 1, 'and the fifth is extractFable');
});

// WHAT A READING HAS TO BE BEFORE ANY OF THE ABOVE RUNS, which is the door both wires into
// usageCache go through (extension.js, pctOf). It belongs in this file and not in recap.test.js
// because the value is refused in extension.js and the damage was to four readers at once: the
// panel's own meter, the pace series, the weekly sample and the letter.
test('a percentage that is not a figure is no reading at all, and the log says so', () => {
  // THE FAULT. `Number('')` is nought, so a body answering an empty percentage used to be a
  // reading of nought everywhere at once: the weekly bar drew 0% over a reader's real week,
  // forecast.js filed a row at nought and read the window as freshly reset, and recap.js wrote
  // "The week ended at 0%." into a record that is permanent and cannot be corrected
  const H = Date.now() + 5 * 86400 * 1000;      // a window of its own, well clear of the ones above
  recapStepClock();
  const mark = JSON.stringify(gs.data.recapSeenV1);
  const from = logged.length;
  ext._test.processTapped(JSON.stringify({
    five_hour: { utilization: 20, resets_at: recapSec(Date.now() + 3600 * 1000) },
    seven_day: { used_percentage: '', resets_at: recapSec(H) }
  }));
  const d = lastPush();
  // WHAT IT BECOMES IS AN EMPTY FIELD AND NOT A DROPPED WINDOW: the meters already draw an em dash
  // for a null and the panel reads a MISSING five_hour as an account with no session limit at all
  assert.equal(d.sd.used_percentage, null, 'the weekly meter reads as unknown rather than as 0%');
  assert.equal(d.sd.resets_at, recapSec(H), 'and the window is still there: one field went, not the limit');
  assert.equal(d.fh.used_percentage, 20, 'the limit that did answer is untouched');
  assert.equal(JSON.stringify(gs.data.recapSeenV1), mark, 'no mark moved: nought is not a reading of the week');
  assert.equal(ext._test.forecast.curve('seven_day', H), null, 'and the pace series has no row at nought');
  const said = logged.slice(from).join('\n');
  assert.ok(/seven_day answer carried no percentage \(string:\)/.test(said), said);
  // ...AND A NUMERAL IN QUOTES IS STILL A READING. Nothing here has ever seen one, but every
  // consumer puts this field through Math.round or Number, so a string percentage draws a correct
  // panel today: refusing it would throw a working reading away to catch a defect
  recapStepClock();
  ext._test.processTapped(JSON.stringify({
    five_hour: null,
    seven_day: { utilization: '44', resets_at: recapSec(H) }
  }));
  assert.equal(lastPush().sd.used_percentage, 44, 'a string numeral is converted, not refused');
  const curve = ext._test.forecast.curve('seven_day', H);
  assert.ok(curve && curve.length === 1 && curve[0][0] === 44, 'and it reaches the pace series as a number');
});

// --- the Christmas gift of 2026, through the real dispatch ----------------------------------------
//
// The clock is set for each test and put back after it, so this lane says the same thing on any
// day it is run: the real one is inside the window on 2026-12-24 and outside it a week later.
// Moments are built off the local fields, which is how the window is read (gift.js)
const giftAt = (y, mo, d, h) => new Date(y, mo - 1, d, h || 0).getTime();
// the letter as it reaches the panel: the push and the reply both carry it while the box is offered
const GIFT_LETTER = JSON.parse(JSON.stringify(require(path.join(ROOT, 'gift.js')).LETTER));
function withGiftClock(t, fn) {
  ext._test.setGiftClock(() => t);
  try { return fn(); } finally { ext._test.setGiftClock(null); }
}
function openGift() {
  const from = posted.length;
  onMessage({ type: 'openGift' });
  const replies = posted.slice(from).filter((m) => m.type === 'gift');
  assert.equal(replies.length, 1, 'one reply per press');
  const pushes = posted.slice(from).filter((m) => m.type === 'data');
  assert.ok(pushes.length >= 1, 'no data push after the press');
  assert.ok(posted.indexOf(replies[0]) < posted.indexOf(pushes[0]), 'the push went out before the reply');
  return replies[0];
}
const giftRec = () => (gs.data[LEDGER] || {}).gift;

test('gift: before Christmas Eve the header offers nothing and a press writes nothing', () => {
  withGiftClock(giftAt(2026, 12, 23, 23), () => {
    onMessage({ type: 'ready' });
    assert.deepEqual(lastPush().gift, { waiting: false });
    const before = lastHeaderBalance();
    const bankBefore = JSON.stringify(bank());
    const r = openGift();
    assert.equal(r.granted, 0);
    assert.equal(r.reason, 'closed');
    assert.equal(r.letter, null);
    assert.equal(r.balance, before);
    assert.equal(lastHeaderBalance(), before);
    assert.equal(giftRec() == null, true, 'a closed window wrote a claim');
    assert.equal(JSON.stringify(bank()), bankBefore);
  });
});

test('gift: on Christmas Eve the box is offered, opens once for 122,500, and nothing else moves', () => {
  withGiftClock(giftAt(2026, 12, 24, 9), () => {
    onMessage({ type: 'ready' });
    assert.deepEqual(lastPush().gift, { waiting: true, letter: GIFT_LETTER });
    const before = lastHeaderBalance();
    const bankBefore = JSON.stringify(bank());
    const rest = () => { const l = JSON.parse(JSON.stringify(gs.data[LEDGER])); delete l.gift; return JSON.stringify(l); };
    const restBefore = rest();
    const r = openGift();
    assert.equal(r.granted, 122500);
    assert.equal(r.reason, null);
    assert.equal(r.balance, before + 122500, 'the reply\'s balance is not the old one plus the gift');
    assert.equal(lastHeaderBalance(), before + 122500, 'the header and the reply disagree');
    assert.deepEqual(r.letter, GIFT_LETTER);
    assert.deepEqual(giftRec(), { 'xmas-2026': 1 }, 'the claim was not written at once');
    assert.equal(JSON.stringify(bank()), bankBefore, 'the gift went through the bank');
    assert.equal(rest(), restBefore, 'another part of the ledger moved');
    assert.deepEqual(lastPush().gift, { waiting: false }, 'the box is still offered after it was opened');
    // the second press, on the same day and on New Year's Day: refused, nothing paid
    const r2 = openGift();
    assert.equal(r2.granted, 0);
    assert.equal(r2.reason, 'claimed');
    assert.equal(r2.balance, before + 122500);
  });
  withGiftClock(giftAt(2027, 1, 1, 22), () => {
    const was = lastHeaderBalance();
    const r3 = openGift();
    assert.equal(r3.granted, 0);
    assert.equal(r3.reason, 'claimed');
    assert.equal(lastHeaderBalance(), was);
    assert.deepEqual(lastPush().gift, { waiting: false });
  });
});

test('gift: after New Year\'s Day the box is gone by itself and a press is refused as closed', () => {
  // the balance with the Christmas Eve claim in it, read before the clock leaves the window: a figure
  // read after it would be compared with itself, and would pass with the claim fallen out
  assert.deepEqual(giftRec(), { 'xmas-2026': 1 }, 'the test above did not leave its claim');
  const paid = lastHeaderBalance();
  withGiftClock(giftAt(2027, 1, 2, 0), () => {
    onMessage({ type: 'ready' });
    assert.deepEqual(lastPush().gift, { waiting: false });
    assert.deepEqual(giftRec(), { 'xmas-2026': 1 }, 'the claim itself went with the window');
    assert.equal(lastHeaderBalance(), paid, 'the claim made on Christmas Eve fell out of the balance');
    const r = openGift();
    assert.equal(r.reason, 'closed');
    assert.equal(r.granted, 0);
    assert.equal(r.letter, null);
    assert.equal(lastHeaderBalance(), paid, 'a refused press moved the header');
  });
});

test('gift: the letter\'s address opens a mail draft to that address, and only that one', () => {
  const from = opened.length;
  // openExternal is called inside the dispatch, so what it was handed can be read straight after
  onMessage({ type: 'giftMail', to: 'someone@else.example' });
  assert.equal(opened.length, from + 1, 'no mail draft was opened');
  assert.ok(opened[from].startsWith('mailto:gnldnd125850@gmail.com?'), opened[from]);
  assert.ok(opened[from].indexOf('else.example') < 0, 'the address came off the wire');
});

function closeRounds() {
  try {
    ext._test.setHlSeeds(null);
    ext._test.setSeeds('wh', null);
    for (let i = 0; i < 20 && send({ type: 'bj', op: 'open' }).state.phase === 'player'; i++) send({ type: 'bj', op: 'stand' });
    if (send({ type: 'wh', op: 'open' }).state.phase === 'spin') send({ type: 'wh', op: 'spin', risk: 'mild' });
    for (let i = 0; i < 400; i++) {
      const st = send({ type: 'hl', op: 'open' }).state;
      if (st.phase !== 'play') break;
      send({ type: 'hl', op: st.can.cashout ? 'cashout' : (st.can.higher ? 'higher' : 'lower') });
    }
  } catch (e) { console.log('  cleanup: ' + (e && e.message)); }
}

let failed = 0;
for (const t of tests) {
  // A sync runner drops a promise on the floor: an async test would stop at its first await
  // and still be counted as a pass. Refuse one instead of reporting a result nobody produced.
  try {
    const r = t.fn();
    if (r && typeof r.then === 'function') throw new Error('async test in a sync runner: use await t.fn()');
    console.log('PASS ' + t.name);
  }
  catch (e) { failed++; console.log('FAIL ' + t.name + '\n  ' + (e && e.stack || e)); }
  closeRounds();
}
context.subscriptions.forEach((s) => { try { s.dispose(); } catch (e) { console.log('dispose: ' + e.message); } });
fs.rmSync(HOME, { recursive: true, force: true });
console.log(failed ? failed + ' of ' + tests.length + ' FAILED' : 'ALL ' + tests.length + ' PASSED');
process.exit(failed ? 1 : 0);
