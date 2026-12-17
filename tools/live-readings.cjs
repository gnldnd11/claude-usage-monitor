// THE PANEL'S OWN READINGS, taken off this machine instead of invented.
//
// WHAT THIS IS FOR. tools/shoot-panels.mjs can draw every screen in the product, and until now it
// could not publish the Usage tab: the figures it pushes are made up, and a listing picture full
// of made-up figures is a listing that lies. So that shot was fenced off as a measuring shot. This
// file removes the reason for the fence rather than the fence: it hands the harness a `data`
// message in which every number came from somewhere real, and the harness then has a picture of
// the dashboard it is allowed to ship.
//
// WHERE THE NUMBERS COME FROM. Nowhere new. Every one of them is already on this disk, because the
// extension put it there while the reader was working:
//
//   the three limit readings   globalState: usageCacheV1 (extension.js, saveUsage)
//   tokens, requests, context  ~/.claude transcripts, through the shipped parser
//   the credit balance         globalState: creditLedgerV1, through the shipped summary
//
// WHAT IT DOES NOT DO, and may not be made to do:
//   - IT NEVER REACHES THE NETWORK. `https` and `http` are replaced for the three modules that
//     could use them with a request that fails the way an unreachable endpoint does, which is a
//     state the extension already handles (refreshUsage keeps the last values).
//   - IT NEVER OPENS A CREDENTIAL. fetchUsage() falls back to reading Claude Code's
//     .credentials.json when it has no token of its own; `fs` is replaced for extension.js so that
//     one path answers ENOENT before the file is touched. The keychain is never asked either: the
//     secret store handed to activate() answers undefined.
//   - IT NEVER WRITES. The memento below is memory. globalState.update() lands in this process and
//     dies with it, and the state database is COPIED before it is read, so nothing can lock or
//     change the editor's own file.
//   - IT READS ONE KEY. The state database holds every extension's storage; the query names
//     `saegim.claude-usage-crab` and nothing else is selected, printed or kept.
//
// HOW IT GETS THE PUSH. It runs the real activate() under a fake vscode and keeps the `data`
// message the real push() sends, which is the same thing the panel gets in use. That is the point:
// a hand-built push would be this file's idea of the dashboard rather than the product's, and the
// day the panel grows a box this file does not know about, the picture would quietly lose it.
//
// Run on its own to see what it would hand over:
//   node tools/live-readings.cjs            the readings, as a sentence, on stderr
//   node tools/live-readings.cjs --json     the whole push, on stdout (what the harness reads)
'use strict';
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');

const ROOT = path.join(__dirname, '..');
// The extension's own storage key inside the editor's state database. One row, ours.
const STORE_KEY = 'saegim.claude-usage-crab';

// ---------------------------------------------------------------------------------------------
// the state database
// ---------------------------------------------------------------------------------------------
// WHICH KEYS ARE SEEDED, and why it is a list rather than the whole record. What is restored here
// is every stored thing that is a READING of work already done; what is left out is every stored
// thing that is a PREFERENCE. A reader's bought panel theme, the crab they chose for a scene, the
// nickname they gave an agent: those are this machine's taste, and a marketplace picture wearing
// them shows a product nobody else's install looks like. The readings are the opposite -- they are
// the whole reason to shoot this screen at all.
const READING_KEYS = [
  'usageCacheV1',      // the three limit readings, as the endpoint last answered them
  'creditLedgerV1',    // the weighted token ledger the credit balance is built from
  'agentXpV2',         // what the agents on this machine have earned (the Agents tab)
  'weeklySamplesV1'    // the weekly report's own samples
];

function editorStorageCandidates() {
  const home = os.homedir();
  const mac = path.join(home, 'Library', 'Application Support');
  const lin = path.join(home, '.config');
  const dirs = [];
  for (const base of [mac, lin]) {
    for (const app of ['Code', 'Code - Insiders', 'VSCodium', 'Cursor']) {
      dirs.push(path.join(base, app, 'User', 'globalStorage', 'state.vscdb'));
    }
  }
  return dirs;
}

// The one row, read off a COPY. sqlite3 ships with macOS; a machine without it says so rather than
// growing a dependency, because this repository has none and is not about to buy one for a picture.
function readStore(dbPath) {
  const db = dbPath || editorStorageCandidates().find((p) => fs.existsSync(p));
  if (!db) {
    throw new Error('no editor state database found. Looked in:\n  '
      + editorStorageCandidates().join('\n  ')
      + '\nPass --state-db <path> if the editor keeps it somewhere else.');
  }
  if (!fs.existsSync(db)) throw new Error('no state database at ' + db);
  let sqlite;
  try { sqlite = execFileSync('/usr/bin/which', ['sqlite3'], { encoding: 'utf8' }).trim(); }
  catch (e) { sqlite = ''; }
  if (!sqlite) {
    throw new Error('sqlite3 is not on this machine, and the stored readings are in a SQLite file.\n'
      + 'macOS ships one at /usr/bin/sqlite3; install sqlite3 or pass the readings another way.');
  }
  // A COPY, so a running editor cannot be locked out and nothing of its own can be changed. The
  // write-ahead log travels with it when there is one: without it a copy can be minutes behind.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cuc-state-'));
  try {
    const copy = path.join(tmp, 'state.vscdb');
    fs.copyFileSync(db, copy);
    for (const suffix of ['-wal', '-shm']) {
      if (fs.existsSync(db + suffix)) fs.copyFileSync(db + suffix, copy + suffix);
    }
    const sql = "select value from ItemTable where key='" + STORE_KEY + "'";
    const out = execFileSync(sqlite, [copy, sql], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    if (!out.trim()) {
      throw new Error('the extension has never saved anything in ' + db + '.\n'
        + 'Open the panel in VS Code once and let it take a reading, then run this again.');
    }
    return { record: JSON.parse(out), db: db };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------------------------------------
// what has to be there before a picture of this screen is worth shipping
// ---------------------------------------------------------------------------------------------
// EVERY FIGURE ON THE USAGE TAB IS IN THIS LIST. A missing one is not filled in and not estimated:
// the run stops and says which, because a dashboard drawn with a reading switched off is a picture
// of a screen the product does not have.
const REQUIRED = [
  {
    key: 'fh', what: 'the five-hour window',
    from: 'globalState usageCacheV1.value.five_hour',
    // THE ONE READING THAT IS ALLOWED TO BE ABSENT, and only in the one way that means something.
    //
    // There is no five-hour limit on an authenticated Ultra account. That is not this extension's
    // doing and not a gap in the reading: the plan changed on 2026-10-30, the host has always been
    // right about it (usageCache is rebuilt per answer and only the limits that exist are filled
    // in), and 1.32.0 built the panel a screen for it -- `body.no-session`, in which the ring
    // draws the week and says so. A picture of that screen is a picture of the product.
    //
    // WHICH IS WHY THIS IS NOT `d.fh == null`. The panel's own rule tells three states apart and
    // only one of them is "there is none" (webview.js, noSessionWindow):
    //   the answer has not come yet   usageLoading === true          still unknown
    //   the account has no window     a weekly reading, no five-hour  NONE, and drawable
    //   nothing was read at all       no weekly reading either        a failure
    // Those last two look identical in `fh` and are not the same picture, so the test for "none"
    // is the presence of the OTHER limit, exactly as the panel decides it. Reading this as
    // "null is fine" would reopen for a whole screen the door this file closes for a figure.
    noneOf: (d) => d.usageLoading !== true && !!(d.sd && d.sd.used_percentage != null) && d.fh == null,
    ok(d) { return !!(d.fh && d.fh.used_percentage != null) || this.noneOf(d); },
    why: 'the reading has not arrived yet (usageLoading), or nothing was read at all. An account'
      + ' that simply HAS no five-hour window is not this case and is drawn: it is told apart by'
      + ' the weekly reading being there, which is how the panel tells them apart.'
  },
  {
    key: 'sd', what: 'the weekly window',
    from: 'globalState usageCacheV1.value.seven_day',
    ok: (d) => !!(d.sd && d.sd.used_percentage != null),
    why: 'the endpoint has never answered on this machine, or the stored reading was cleared.'
  },
  {
    key: 'fable', what: 'the Fable window',
    from: 'globalState usageCacheV1.value.fable',
    ok: (d) => !!(d.fable && d.fable.used_percentage != null),
    why: 'the account has no Fable allocation, or no answer has carried one yet.'
  },
  {
    key: 'ctx', what: 'the context window',
    from: 'the newest ~/.claude transcript message',
    ok: (d) => !!(d.ctx && d.ctx.used_percentage != null),
    why: 'no transcript was found, so there is no last message to measure a context against.'
  },
  {
    key: 'today', what: "today's tokens",
    from: "today's ~/.claude transcripts",
    ok: (d) => !!d.today && (d.today.input || d.today.output || d.today.cache_creation || d.today.cache_read) > 0,
    why: 'nothing has been run through Claude Code today on this machine.'
  },
  {
    key: 'count', what: "today's requests",
    from: "today's ~/.claude transcripts",
    ok: (d) => d.count > 0,
    why: 'nothing has been run through Claude Code today on this machine.'
  },
  {
    key: 'last', what: 'the last reply',
    from: '~/.claude transcripts',
    ok: (d) => !!(d.last && d.last.t),
    why: 'no transcript message carried a timestamp.'
  },
  {
    key: 'firstT', what: "today's first message",
    from: "today's ~/.claude transcripts",
    // the Active tile's span is last.t - firstT on an account with no window, so a zero here draws
    // a tile with a dash in it
    ok: (d) => !!d.firstT,
    why: "nothing has been run through Claude Code today, so today's span has no start."
  },
  {
    key: 'usageAt', what: 'when the limits were read',
    from: 'globalState usageCacheV1.at',
    ok: (d) => !!d.usageAt,
    why: 'the stored reading carries no stamp, or the stamp was refused for being in the future'
      + ' or more than seven days old (extension.js, restoredUsageAt).'
  },
  {
    key: 'credits', what: 'the credit balance',
    from: 'globalState creditLedgerV1, through credits.creditSummary',
    ok: (d) => !!(d.credits && d.credits.balance != null),
    why: 'the ledger has never been written on this machine.'
  },
  {
    // ALWAYS THERE ONCE weekly.js HAS SCANNED, and this file scans before it reads (capture,
    // afterScan). Null is the extension still waiting on that first scan, which is a picture
    // without the two charts, not a picture of an idle day
    key: 'bars', what: 'today by hour and the last 7 days',
    from: 'the last eight days of ~/.claude transcripts (weekly.js, recentHours)',
    ok: (d) => !!(d.bars && d.bars.hours && d.bars.week),
    why: 'the transcripts were not scanned before the push was taken.'
  },
  {
    key: 'drive', what: 'how hard the machine is being worked (the crab)',
    from: 'the last hour of ~/.claude replies (drive.js)',
    ok: (d) => d.drive != null,
    why: 'no recent replies, so there is no pace to measure.'
  }
];

// THE PRIVACY LINE, CHECKED RATHER THAN TRUSTED, and it belongs to the AGENTS TAB rather than to
// the room: it is declared here, on its own, because both of the lists below carry it.
//
// Of the strings on that tab only three are written by the reader. The nickname and the role are
// never read (READING_KEYS), and the third is the task description typed at a subagent, which the
// panel prints in exactly two places: the collapsed crew strip and the Waiting block. The strip is
// not drawn while the crew is expanded, which every shot here leaves it; the Waiting block is not
// foldable by design (html.js) and sits at the bottom of the tab.
//
// IT WAS ON THE ROOM'S LIST ALONE UNTIL 2026-12-04 and the reasoning for that was that the Waiting
// block would print over the room. It would, and it also prints UNDER THE APPEARANCE SHEET, which
// is a modal over the tab and not a page of its own: the sheet is as tall as its own catalog, so a
// short tab leaves the block showing below it. A reshoot of the monster tab taken with a run
// waiting came out with a subagent's name and the Korean sentence it had been given legible under
// the sheet, and that picture is the market listing. It was caught by eye and not by this file,
// which is the whole argument for moving the check up here.
//
// So: a stuck run is not a thinner picture, it is a picture with someone's work in it.
const NO_TASK_TEXT = {
  key: 'agentActivity.stuck', what: 'a tab with nobody\'s task text in it',
  from: 'the transcript (extension.js, computeAgentActivity -> state "stuck")',
  ok: (d) => !((d.agentActivity || {}).instances || []).some((s) => s && s.state === 'stuck'),
  why: 'a run is waiting on a result, and the Waiting block prints the task text that was typed'
    + ' at it. It is drawn under the appearance sheet as well as beside the room.'
    + ' Clear the row in the panel, or shoot once it has dropped off.'
};

// ...AND WHAT THE AGENTS TAB NEEDS, which is a different list and not a longer one. The appearance
// picker shows no percentage, no token count and no balance: it is a sheet over the roster, and
// requiring the usage endpoint for a picture of a sprite grid would mean a reader whose endpoint is
// quiet could not reshoot a picture that has nothing to do with it. What it does need is the two
// things that WOULD go silently missing, and the line above.
const REQUIRED_AGENTS = [
  {
    key: 'agents', what: 'the agent this sheet is for',
    from: "the agent files Claude Code reads (~/.claude/agents and the workspace's)",
    // `ctx.agent` is which one the shot opens. A sheet for an agent that is not there is not a
    // thinner picture, it is a picture of nothing: the click that opens it has nowhere to land.
    ok: (d, ctx) => !!(d.agents || []).some((a) => a && a.name === (ctx && ctx.agent)),
    why: 'this machine has no agent by that name, so there is no card to open the sheet from.'
  },
  {
    key: 'shop.npcLocked', what: 'which appearances are sold rather than free',
    from: 'the push the host composes (shop.js, push -> lockedNpcs)',
    // THE READING THAT WOULD HAVE BEEN LOST IN SILENCE. Four of the fifty are sold (in the agent's
    // own sheet since 1.55.0) and the picker marks them with their price; the webview asks the HOST which ones and
    // works nothing out (webview.js, npcLocked). A push with no such list locks nothing and looks
    // exactly like a push that says nothing is locked, so a picture taken from one would quietly
    // advertise the sold drawings as free. It was missing from this harness's own push until 2026-12-03.
    ok: (d) => !!(d.shop && Array.isArray(d.shop.npcLocked)),
    why: 'the push carried no locked list, so every cell would draw as free whether it is or not.'
  },
  NO_TASK_TEXT
];

// ...AND WHAT THE ROOM NEEDS. The room and the crew grid are a picture of the open folder's
// roster, so the one thing that empties them is having no folder open (readAgents reads the
// workspace's `.claude/agents` first and the user-level one after). The second entry is the
// privacy line in the shape of a requirement, and it is explained where it is checked.
const REQUIRED_ROOM = [
  {
    key: 'agents', what: 'the crew',
    from: "the agent files Claude Code reads (the open folder's .claude/agents, then ~/.claude/agents)",
    // A room with one agent in it is not the product's room, it is a picture of a machine with no
    // folder open. Two is still thin; the grid is four to a row, so a row is the floor.
    ok: (d) => (d.agents || []).filter((a) => a && !a.builtin).length >= 4,
    why: 'fewer than four agents are visible, so the crew grid would not fill a row.'
      + ' Open a folder that has .claude/agents (--folder).'
  },
  // ...and the privacy line, which is the same object the agents list carries (NO_TASK_TEXT above)
  NO_TASK_TEXT
];

const BY_SCREEN = { usage: REQUIRED, agents: REQUIRED_AGENTS, room: REQUIRED_ROOM };
function requirementsFor(screen) { return BY_SCREEN[screen || 'usage'] || REQUIRED; }

function missingReadings(data, screen, ctx) {
  return requirementsFor(screen)
    .filter((r) => { try { return !r.ok(data, ctx); } catch (e) { return true; } });
}

// Throws naming every reading that is not there, each with where it would have come from and what
// would put it there. One sentence per reading, because "something is missing" is not actionable.
function checkRequired(data, screen, ctx) {
  const gaps = missingReadings(data, screen, ctx);
  if (!gaps.length) return;
  const lines = gaps.map((g) => '  - ' + g.what + ' (' + g.key + ') is not there.\n'
    + '      source: ' + g.from + '\n'
    + '      why:    ' + g.why);
  const e = new Error('this picture would have ' + gaps.length + ' of the panel\'s readings missing, '
    + 'so it is not drawn:\n' + lines.join('\n')
    + '\n\nNothing is filled in by this tool. A listing picture carries what this machine really'
    + ' holds, or it is not taken.');
  // a refusal is a decision this tool made and not a fault in it, so the runner prints the
  // sentence and not a stack: a stack over a sentence reads as a crash and sends the reader to
  // the wrong question
  e.refusal = true;
  throw e;
}

// ---------------------------------------------------------------------------------------------
// the real extension, under a fake editor
// ---------------------------------------------------------------------------------------------
const noop = () => ({ dispose() {} });

// The editor, as much of it as activate() touches. Every setting answers with its declared
// default: a listing picture is of the product as it is installed, and a reader's own settings are
// theirs. (That is also why nothing here reads their settings.json.)
// `folder` is which folder the window has open, and it is handed in rather than guessed. The
// extension reads it for exactly three things: which `.claude/agents` to list, which runs count as
// this window's, and which sessions the context gauge sums. NONE OF THE THREE PUTS THE PATH ON THE
// SCREEN -- the panel never renders a path or a folder name, and the fake folder's `name` below is
// never read by extension.js (it takes `uri.fsPath` and nothing else). Checked by reading all three
// call sites (activeProjectPaths, readAgents, the agents watcher) on 2026-12-03.
function fakeEditor(folder) {
  const logged = [];
  const held = { provider: null };
  const vscode = {
    window: {
      createOutputChannel: () => ({ appendLine: (l) => logged.push(l), show() {}, dispose() {} }),
      createStatusBarItem: () => ({ show() {}, hide() {}, dispose() {} }),
      registerWebviewViewProvider: (id, p) => { held.provider = p; return noop(); },
      onDidChangeWindowState: noop,
      setStatusBarMessage() {}, showInformationMessage() {}, showWarningMessage() {}
    },
    commands: { executeCommand: () => Promise.resolve(), registerCommand: noop },
    workspace: {
      onDidChangeConfiguration: noop,
      getConfiguration: () => ({ get: (k, d) => d, update: () => Promise.resolve() }),
      workspaceFolders: folder
        ? [{ uri: { fsPath: path.resolve(folder) }, name: path.basename(path.resolve(folder)), index: 0 }]
        : undefined
    },
    Uri: { joinPath: (base, ...p) => ({ fsPath: path.join(base.fsPath, ...p), toString() { return 'file://' + this.fsPath; } }) },
    StatusBarAlignment: { Left: 1 },
    ConfigurationTarget: { Global: 1 },
    ThemeColor: function () {}
  };
  return { vscode, logged, held };
}

// Storage, in memory: reads answer with what the editor had, writes go nowhere. Only the keys that
// hold READINGS are put in; the rest of the record is this machine's taste and is not restored.
function fakeStorage(record) {
  const seeded = {};
  for (const k of READING_KEYS) if (record[k] !== undefined) seeded[k] = record[k];
  return {
    globalState: {
      get: (k, d) => (k in seeded ? seeded[k] : d),
      update: (k, v) => { seeded[k] = v; return Promise.resolve(); }
    },
    workspaceState: { get: (k, d) => d, update: () => Promise.resolve() }
  };
}

// THE TWO DOORS TO THE OUTSIDE, SHUT, and shut for the extension's own modules only. Returns the
// function that puts the loader back, so nothing after this call is affected.
function closeOutsideWorld(vscode) {
  // an unreachable endpoint, which is a state the extension is written for (refreshUsage keeps the
  // last values). Nothing is sent, and there is nothing to send: no token was ever fetched.
  const deadRequest = () => {
    const req = {
      on(ev, fn) { if (ev === 'error') setImmediate(() => fn(new Error('the live reader does not reach the network'))); return req; },
      setTimeout() { return req; }, end() { return req; }, write() { return req; },
      destroy() {}, getHeader() { return undefined; }, setHeader() {}
    };
    return req;
  };
  const netStub = (real) => Object.assign({}, real, { request: deadRequest, get: deadRequest });
  const httpsStub = netStub(require('https'));
  const httpStub = netStub(require('http'));
  // ...and the credentials file. fetchUsage() reads it only when it has no token of its own, which
  // is exactly this run, so the one path that would open it answers ENOENT before it is touched.
  const realFs = require('fs');
  const CREDENTIALS = /\.credentials\.json$/;
  const fsStub = Object.assign({}, realFs, {
    readFileSync(p, ...rest) {
      if (typeof p === 'string' && CREDENTIALS.test(p)) {
        const e = new Error('ENOENT: the live reader does not open credentials');
        e.code = 'ENOENT';
        throw e;
      }
      return realFs.readFileSync(p, ...rest);
    }
  });
  const NET_USERS = /[/\\](extension|auth|team)\.js$/;
  const origLoad = Module._load;
  Module._load = function (req, parent) {
    if (req === 'vscode') return vscode;
    const from = parent && parent.filename;
    if (from && from.indexOf(ROOT) === 0) {
      if (req === 'https' && NET_USERS.test(from)) return httpsStub;
      if (req === 'http' && NET_USERS.test(from)) return httpStub;
      if (req === 'fs' && /[/\\]extension\.js$/.test(from)) return fsStub;
    }
    return origLoad.apply(this, arguments);
  };
  return () => { Module._load = origLoad; };
}

function capture(opts) {
  const o = opts || {};
  const { record, db } = readStore(o.stateDb);
  const { vscode, logged, held } = fakeEditor(o.folder);
  const { globalState, workspaceState } = fakeStorage(record);
  const reopen = closeOutsideWorld(vscode);

  const ext = require(path.join(ROOT, 'extension.js'));
  const context = {
    subscriptions: [],
    globalState, workspaceState,
    // the keychain is never asked: there is no token here, which is what sends fetchUsage down the
    // path the two stubs above close
    secrets: { get: async () => undefined, delete: async () => {}, store: async () => {} },
    extensionUri: { fsPath: ROOT }
  };
  ext.activate(context);

  const posted = [];
  const webview = {
    cspSource: 'csp', asWebviewUri: (u) => u,
    onDidReceiveMessage: (f) => { onMessage = f; return noop(); },
    postMessage: (m) => { posted.push(m); return Promise.resolve(true); }
  };
  let onMessage = null;
  held.provider.resolveWebviewView({ webview, visible: true, onDidChangeVisibility: noop });

  const lastData = () => (posted.filter((m) => m.type === 'data').pop() || {}).data;
  const data = lastData();
  reopen();
  if (!data) throw new Error('the extension did not push a reading; nothing was captured');
  const metaOf = (d) => ({
    db,
    configDir: (logged.find((l) => /config dir:/.test(l)) || '').replace(/^.*config dir: /, ''),
    ageMs: d.usageAt ? Date.now() - d.usageAt : null,
    missing: missingReadings(d).map((m) => m.key)
  });
  return {
    data,
    meta: metaOf(data),
    // THE USAGE TAB'S CHARTS WAIT FOR weekly.js's FIRST SCAN, which the extension starts twenty
    // seconds after activation on a timer this run does not wait for (extension.js, usageBars).
    // So the push above carries `bars: null`, and this is the same scan run now, followed by the
    // page's own 'ready', which is what makes the real provider push again. Async, and the
    // synchronous capture above is left as it was for whoever reads only the limits.
    async afterScan() {
      await require(path.join(ROOT, 'weekly.js')).scan();
      if (onMessage) onMessage({ type: 'ready' });
      const d = lastData();
      return { data: d, meta: metaOf(d) };
    }
  };
}

// A sentence a person can check: what this machine would have put on the picture.
function describe(data) {
  const pct = (v) => (v && v.used_percentage != null ? Math.round(v.used_percentage) + '%' : 'none');
  const tot = data.today
    ? (data.today.input + data.today.output + data.today.cache_creation + data.today.cache_read) : 0;
  const age = data.usageAt ? Math.round((Date.now() - data.usageAt) / 1000) : null;
  return 'session ' + pct(data.fh) + ', weekly ' + pct(data.sd) + ', fable ' + pct(data.fable)
    + ', context ' + pct(data.ctx)
    + ', ' + Math.round(tot / 1000) + 'k tokens over ' + data.count + ' requests today'
    + ', ' + (data.credits ? data.credits.balance : '?') + ' credits'
    + (age == null ? '' : ', read ' + (age < 120 ? age + 's' : Math.round(age / 60) + 'm') + ' ago')
    + ' (read off this machine)';
}

// The only strings on the agents tab that a PERSON wrote are the agent names (the nicknames are
// never read). Printing them makes the privacy check something a reader does with their eyes
// instead of something this tool asserts: if a name on this line should not go on a listing
// picture, the picture should not be taken.
function describeCrew(data) {
  const names = (data.agents || []).filter((a) => a && !a.builtin).map((a) => a.name);
  const live = ((data.agentActivity || {}).instances || []);
  return 'crew: ' + (names.join(', ') || 'nobody')
    + ' | in the room: ' + (live.length ? live.map((s) => s.agent + ' (' + s.state + ')').join(', ') : 'nobody');
}

module.exports = {
  REQUIRED, REQUIRED_AGENTS, REQUIRED_ROOM, requirementsFor, READING_KEYS, STORE_KEY,
  readStore, capture, checkRequired, missingReadings, describe, describeCrew
};

if (require.main === module) {
  const argv = process.argv.slice(2);
  const dbAt = argv.indexOf('--state-db');
  const fdAt = argv.indexOf('--folder');
  const first = capture({
    stateDb: dbAt >= 0 ? argv[dbAt + 1] : null,
    folder: fdAt >= 0 ? argv[fdAt + 1] : null
  });
  first.afterScan().then((r) => emit(r), (e) => { process.stderr.write(String(e && e.stack || e) + '\n'); process.exit(1); });
}
function emit(r) {
  const argv = process.argv.slice(2);
  // THE READING LEAVES BEFORE THE PROCESS DOES, and that is why the exit is in a callback. The
  // extension's own timers (the credit sweep over the whole of ~/.claude, the usage loop) hold
  // this process open, so it has to be told to go; but a write to a pipe is not finished when
  // write() returns, and process.exit() throws away whatever is still queued. A push grew past
  // the pipe's buffer on 2026-12-04 and the parent got 4,949 bytes of a JSON object and a parse
  // error with nothing in it about where the rest went.
  const done = () => process.exit(0);
  if (argv.indexOf('--json') >= 0) {
    process.stdout.write(JSON.stringify(r), done);
  } else {
    process.stderr.write(describe(r.data) + '\n');
    process.stderr.write(describeCrew(r.data) + '\n');
    if (r.meta.missing.length) process.stderr.write('missing: ' + r.meta.missing.join(', ') + '\n');
    done();
  }
}
