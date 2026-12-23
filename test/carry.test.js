// The real activate() over a record from before 1.53.1, when the floating Claude was sold for 1,000
// in the burning scene and the small Claude stood in the quiet one. No dependencies: node's assert
// only. Run: node test/carry.test.js
//
// WHY A FILE OF ITS OWN. shop.js's carryFreed is tested as a function in credits.test.js; what is
// tested here is the ORDER it runs in. It has to read the stored ledger RAW, before anything this
// window does writes it back through clean(), which drops the free key and with it the only record
// of who bought the drawing. host.test.js activates once, over a record that never bought it, and
// seeding this purchase there would move what its other tests expect, so this activates once more
// in a process of its own. A reader may skip 1.53.1 and arrive from 1.53.0 on any later build, so
// this order has to hold for as long as FREED does.
'use strict';
const assert = require('assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');

const ROOT = path.join(__dirname, '..');
const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cuc-carry-'));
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
function memento(init) {
  const data = Object.assign({}, init);
  return {
    data,
    get: (k, d) => (k in data ? data[k] : d),
    keys: () => Object.keys(data),
    update: (k, v) => { data[k] = v === undefined ? undefined : JSON.parse(JSON.stringify(v)); return Promise.resolve(); }
  };
}

const credits = require(path.join(ROOT, 'credits.js'));
const shop = require(path.join(ROOT, 'shop.js'));
// A 1.53.0 record: both 1K drawings bought (the floating one for burning, the sleeping one for
// quiet), the small Claude pressed back in quiet, a choice in typing, and nothing chosen for
// burning, which is the reader the carry is for
const gs = memento({
  [credits.LEDGER_KEY]: {
    days: { '2026-09-01': { input: 10000000, output: 0, cache_creation: 0, cache_read: 0 } },
    backfilled: true, sweptAt: Date.now(),
    shop: { by: '', owned: { 'mascot:float': 1, 'mascot:sleep': 1 }, moves: 2, spent: 2000 }
  },
  mascotSlotsV1: { quiet: 'idle', typing: 'working' }
});

const origLoad = Module._load;
Module._load = function (req) { return req === 'vscode' ? vscode : origLoad.apply(this, arguments); };
const ext = require(path.join(ROOT, 'extension.js'));
ext.activate({ subscriptions: [], globalState: gs, workspaceState: memento({}), secrets: { get: async () => undefined, delete: async () => {} }, extensionUri: { fsPath: ROOT } });

let failed = 0;
function test(name, fn) {
  try { fn(); console.log('PASS ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n  ' + e.message); }
}

test('the purchase and the pick are carried into the stored choice at activation', () => {
  assert.deepEqual(gs.data.mascotSlotsV1, { quiet: 'float', typing: 'working', burn: 'float' });
});
test('and the carry is written to the log, so a report can be read off it', () => {
  assert.ok(logged.some((l) => /shop: carried into the scene choice/.test(l)), logged.join('\n'));
});
test('nothing was spent or refunded by it', () => {
  assert.equal(gs.data[credits.LEDGER_KEY].shop.spent, 2000);
});

// ...and the scenes the panel is told, off the first push
const posted = [];
provider.resolveWebviewView({
  webview: {
    cspSource: 'csp', asWebviewUri: (u) => u,
    onDidReceiveMessage: () => noop(),
    postMessage: (m) => { posted.push(m); return Promise.resolve(true); }
  },
  visible: true, onDidChangeVisibility: noop
});
setTimeout(() => {
  test('the panel is told the floating Claude in both quiet and burning', () => {
    const d = posted.filter((m) => m.type === 'data').pop();
    assert.ok(d && d.data && d.data.shop, 'no push with the shop on it');
    // typing still holds the 1.53.0 pick of the desk, which 1.57.0 took out of every scene, so
    // the panel is told the laptop there: the stored pick is left as it is and read as stale
    assert.deepEqual(d.data.shop.slots,
      { quiet: 'float', typing: 'coding', work: 'snowball', burn: 'float', spent: 'stunned' });
  });
  // AND IT HAPPENS ONCE. Activating again over what the first activation stored writes nothing:
  // the purchase is still in the raw record until the first ledger write, and the choices it
  // stood for are already stored
  test('a second activation over the stored choice carries nothing', () => {
    assert.equal(shop.carryFreed(gs.data[credits.LEDGER_KEY].shop, gs.data.mascotSlotsV1), null);
  });
  try { ext.deactivate(); } catch (e) { /* the result is already in */ }
  console.log(failed ? failed + ' FAILED' : 'ALL PASSED');
  process.exit(failed ? 1 : 0);
}, 300);
