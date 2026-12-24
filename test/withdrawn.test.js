// The real activate() over a reader who bought all three drawings 1.58.0 took off the price list,
// and who had chosen each of them, as 1.58.1 left that reader in storage. No dependencies: node's
// assert only. Run: node test/withdrawn.test.js
//
// WHAT 1.58.2 DID TO THAT READER (shop.js, RETIRED; the owner's call on 2026-12-24): the three were
// taken from their owners too. The receipt stays and the drawing goes, with no refund. So after an
// activation over that storage:
//   every scene that held one wears its default again, and the first stocking is not in play
//   the stored choice naming them is NOT rewritten: it is read as stale on every push (wornSlots,
//     randomPool), so a write would only store the same answer, and an older window sharing the
//     preference would read the rewrite as a choice
//   the record is exactly what was stored: every receipt, `spent` and `moves`
//   the balance is the tokens less what was paid, to the credit
//   none of the three can be bought, chosen or switched into play, by message
//
// WHY A FILE OF ITS OWN. The stored choice is read ONCE, inside activate(), and host.test.js
// activates once over a reader who chose nothing; seeding this reader there would move what every
// later test in that file expects. The webview harness seeds the ledger and not the choice, so the
// `shop-gone` mode cannot reach the stored half of this either.
'use strict';
const assert = require('assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');

const ROOT = path.join(__dirname, '..');
const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cuc-withdrawn-'));
fs.mkdirSync(path.join(HOME, '.claude', 'projects'), { recursive: true });
process.env.HOME = HOME; // extension.js reads os.homedir() when it loads
delete process.env.CLAUDE_CONFIG_DIR;

const noop = () => ({ dispose() {} });
let provider = null;
const logged = [];
const vscode = {
  window: {
    createOutputChannel: () => ({ appendLine: (l) => logged.push(l), show() {}, dispose() {} }),
    createStatusBarItem: () => ({ show() {}, hide() {}, dispose() {} }),
    registerWebviewViewProvider: (id, p) => { provider = p; return noop(); },
    onDidChangeWindowState: noop,
    setStatusBarMessage() {}, showInformationMessage() {}, showWarningMessage() {}
  },
  commands: { executeCommand: () => Promise.resolve(), registerCommand: noop },
  workspace: { onDidChangeConfiguration: noop, getConfiguration: () => ({ get: (k, d) => d, update: () => Promise.resolve() }), workspaceFolders: undefined },
  Uri: { joinPath: (base, ...p) => ({ fsPath: path.join(base.fsPath, ...p), toString() { return 'file://' + this.fsPath; } }) },
  StatusBarAlignment: { Left: 1 },
  ConfigurationTarget: { Global: 1 },
  ThemeColor: function () {}
};
// Every write is counted per key, so "nothing was written" is a number and not an absence
const writes = {};
function memento(init) {
  const data = JSON.parse(JSON.stringify(init));
  return {
    data,
    get: (k, d) => (k in data ? data[k] : d),
    keys: () => Object.keys(data),
    update: (k, v) => {
      writes[k] = (writes[k] || 0) + 1;
      data[k] = v === undefined ? undefined : JSON.parse(JSON.stringify(v));
      return Promise.resolve();
    }
  };
}

const credits = require(path.join(ROOT, 'credits.js'));
const shop = require(path.join(ROOT, 'shop.js'));
const GONE = shop.RETIRED.map((s) => s.key);
// THE READER: the three withdrawn drawings and the merry stocking, bought one each, so `moves` is
// four and `spent` is their prices. The merry stocking is here so that a pool still in play is
// told apart from a pool that came out empty for the wrong reason
const HELD = GONE.concat(['merry']);
const PAID = HELD.reduce((n, k) => n + shop.itemOf(k).price, 0);
const SHOP_REC = {
  by: 'dddddddddddddddd',
  owned: HELD.reduce((o, k) => Object.assign(o, { [shop.slotOf(k)]: 1 }), {}),
  moves: HELD.length, spent: PAID
};
// ...and what they had chosen while they could: the sleeping Claude for quiet, the digging Claude
// for working, and both stockings in play
const PREF = { quiet: 'sleep', work: 'digging', [shop.POOL_ID]: ['stocking', 'merry'] };
// 1.2e9 input tokens is 120,000 credits (10,000 weighted tokens a credit), comfortably over PAID
const DAYS = { '2026-09-01': { input: 1200000000, output: 0, cache_creation: 0, cache_read: 0 } };
const balanceOf = (led) => credits.creditSummary(credits.normalizeLedger(led), 'x', false).balance;
const TOKENS_ONLY = balanceOf({ days: DAYS, backfilled: true });

const gs = memento({
  [credits.LEDGER_KEY]: { days: DAYS, backfilled: true, sweptAt: Date.now(), shop: SHOP_REC },
  mascotSlotsV1: PREF
});

const origLoad = Module._load;
Module._load = function (req) { return req === 'vscode' ? vscode : origLoad.apply(this, arguments); };
const ext = require(path.join(ROOT, 'extension.js'));
ext.activate({ subscriptions: [], globalState: gs, workspaceState: memento({}), secrets: { get: async () => undefined, delete: async () => {} }, extensionUri: { fsPath: ROOT } });

let failed = 0;
function test(name, fn) {
  try { fn(); console.log('PASS ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n  ' + e.message); }
}
const storedShop = () => gs.data[credits.LEDGER_KEY].shop;
const sameRecord = (label) => {
  assert.deepEqual(Object.keys(storedShop().owned).sort(), Object.keys(SHOP_REC.owned).sort(), label + ': a receipt left storage');
  assert.equal(storedShop().spent, PAID, label + ': what was paid moved');
  assert.equal(storedShop().moves, HELD.length, label + ': the record\'s clock moved');
};

test('activation leaves the stored choice alone: no carry, no write, no log line', () => {
  assert.deepEqual(gs.data.mascotSlotsV1, PREF, 'the stored choice was rewritten');
  assert.equal(writes.mascotSlotsV1 || 0, 0, 'the stored choice was written');
  assert.equal(logged.some((l) => /shop: carried into the scene choice/.test(l)), false, logged.join('\n'));
  assert.equal(shop.carryFreed(SHOP_REC, PREF), null, 'shop.js would carry something for this reader');
});
test('and the record is the one that was stored: every receipt, what was paid, the clock', () => {
  sameRecord('after activation');
});

const posted = [];
let onMessage = null;
provider.resolveWebviewView({
  webview: {
    cspSource: 'csp', asWebviewUri: (u) => u,
    onDidReceiveMessage: (f) => { onMessage = f; return noop(); },
    postMessage: (m) => { posted.push(m); return Promise.resolve(true); }
  },
  visible: true, onDidChangeVisibility: noop
});
const lastData = () => { const d = posted.filter((m) => m.type === 'data').pop(); return d && d.data; };
function send(msg) {
  const from = posted.length;
  onMessage(msg);
  return posted.slice(from).filter((m) => m.type === msg.type);
}

setTimeout(() => {
  test('the panel is told every scene\'s default and the merry stocking alone in play', () => {
    const d = lastData();
    assert.ok(d && d.shop, 'no push with the shop on it');
    assert.deepEqual(d.shop.slots, { quiet: 'float', typing: 'coding', work: 'snowball', burn: 'dozing', spent: 'stunned' },
      'a withdrawn drawing is still worn by its owner');
    assert.deepEqual(d.shop.pool, ['merry'], 'the withdrawn stocking is still in play for its owner');
  });
  test('the push still lists every receipt, in the catalog\'s order', () => {
    assert.deepEqual(lastData().shop.owned, ['merry'].concat(GONE).map((k) => shop.slotOf(k)));
  });
  test('and the balance is the tokens less what was paid, not a credit back', () => {
    assert.equal(balanceOf(gs.data[credits.LEDGER_KEY]), TOKENS_ONLY - PAID, 'the stored ledger balance moved');
    assert.equal(lastData().credits.balance, TOKENS_ONLY - PAID, 'the header balance is not the stored one');
  });
  test('the shelf the owner opens has no cell for any of the three', () => {
    const r = send({ type: 'shop', op: 'open', n: 1 });
    assert.equal(r.length, 1, 'one reply per message');
    const keys = r[0].state.slots.reduce((a, s) => a.concat(s.opts.map((o) => o.key)), [])
      .concat(r[0].state.pool.opts.map((o) => o.key));
    assert.deepEqual(keys.filter((k) => GONE.indexOf(k) >= 0), [], 'a withdrawn drawing is on its owner\'s shelf');
  });
  test('a buy for each of the three is refused as gone, and charges nothing', () => {
    for (const s of shop.RETIRED) {
      const r = send({ type: 'shop', op: 'buy', key: s.key, n: 2 });
      assert.equal(r.length, 1, 'one reply per message');
      assert.equal(r[0].error, 'the ' + s.name + ' is no longer sold', s.key);
    }
    sameRecord('after the refused purchases');
  });
  test('a choice of one is refused by the host, and nothing is stored', () => {
    const before = writes.mascotSlotsV1 || 0;
    onMessage({ type: 'mascotSlot', slot: 'quiet', key: 'sleep' });
    onMessage({ type: 'mascotSlot', slot: 'work', key: 'digging' });
    onMessage({ type: 'mascotPool', key: 'stocking', on: true });
    assert.equal(writes.mascotSlotsV1 || 0, before, 'a refused choice was written');
    assert.deepEqual(gs.data.mascotSlotsV1, PREF);
    assert.deepEqual(lastData().shop.slots.quiet, 'float');
    assert.deepEqual(lastData().shop.slots.work, 'snowball');
    assert.deepEqual(lastData().shop.pool, ['merry']);
    sameRecord('after the refused choices');
    assert.equal(balanceOf(gs.data[credits.LEDGER_KEY]), TOKENS_ONLY - PAID, 'the balance moved');
  });
  try { ext.deactivate(); } catch (e) { /* the result is already in */ }
  console.log(failed ? failed + ' FAILED' : 'ALL PASSED');
  process.exit(failed ? 1 : 0);
}, 300);
