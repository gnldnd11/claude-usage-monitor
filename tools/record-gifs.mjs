// THE LISTING'S MOVING PICTURES. Two kinds, recorded the same way: the real panel page in Chrome,
// messages played into it on a timeline, a frame taken about twelve times a second.
//
//   room    the Agents tab while real subagents walk in, work and leave (media/agents-room.gif)
//   games   one real round of each table game (media/<shot>.gif)
//   usage   the Usage tab while Claude Code is answering: the Laptop Claude typing (media/usage-panel.gif)
//
// ROOM
//
// WHY A MOVING PICTURE AT ALL. The room is the one screen in this product whose point is movement:
// a subagent is invoked, walks in from the door, types at the desk and walks out when it is done.
// A still of it is either an empty room (which is what media/agents-room.png is, because no agent
// is running when it is shot) or a frozen one, and neither shows the thing the README says.
//
// WHERE EVERY FRAME COMES FROM. Nothing on screen is typed here. Two steps, both on this machine:
//
//   capture   tools/live-readings.cjs, back to back, while you invoke subagents in Claude Code.
//             Each reading is the product's own push() over the real transcripts: who is in the
//             room, the crew, the levels, the weekly figure. Kept in tools/.record/<stamp>/.
//   room      the real panel page (tools/shoot-panels.mjs --only room --keep), opened in Chrome,
//             with those readings posted into it one after another, and a frame taken twelve times
//             a second over the DevTools protocol. ffmpeg turns the frames into a GIF.
//
// THE ONE EDIT IS TIME. Readings that show the same people in the same state are one state, and
// each state is held for a fixed beat instead of for as long as it really lasted (a review can sit
// at the desk for ten minutes). The ORDER is the order they were read in and no state is made up,
// dropped from the middle, or reordered. That is a cut, the way any screen recording is cut.
//
// WHAT IS REFUSED, so a recording cannot carry what a still may not:
//   - a reading with a run in the Waiting block: that block prints the task text somebody typed at
//     a subagent (live-readings.cjs, NO_TASK_TEXT, the same check the still shot makes)
//   - a crew of fewer than four (REQUIRED_ROOM, same again)
//   - a recording that does not start AND end with an empty room. A GIF loops, and an agent that is
//     sitting at the desk on the last frame vanishes on the first one
// The task text of a running agent is in every reading, and it is drawn in exactly two places: the
// Waiting block (refused above) and the folded crew strip, which this never folds. The frames are
// cropped to the tabs, the room and the crew, so nothing above the tabs is in them either.
//
// WHAT IS SET RATHER THAN READ, and the list is the still shot's list:
//   - the cosmetics (`shop`) and the sign-in bar (`signedIn`), copied off the page shoot-panels
//     built, which pushes the free ones for every listing picture (shoot-panels.mjs, the live branch)
//   - December's falling snow is hidden: a season, and a listing picture hangs all year
//   - transitions are ON. The still shot turns them off because a still is of an end state; a walk
//     IS a transition, so the page this plays into has that one rule taken out again
//
//   node tools/record-gifs.mjs capture [--seconds 900] [--folder <path>]
//        then invoke two or three subagents in Claude Code; it stops once the room is empty again
//   node tools/record-gifs.mjs room tools/.record/<stamp> [--beat 2000]
//        writes the GIF into the capture folder; to put it on the listing, add --out media/agents-room.gif
//
// GAMES
//
// The shots are tools/shoot-panels.mjs's own (blackjack, highlow, slots, wheel): the real
// engine, the real round driver, a seed searched for an ordinary round and printed. That harness
// posts every reply of the round at once and shoots the end. This posts the first one, then the
// rest a beat apart, which is the order and the gap a player's presses would have put between them,
// and lets the panel animate what it was sent. Nothing is added to the round.
//
//   node tools/record-gifs.mjs games [--only slots,wheel] [--into media]
//        writes tools/.record/games/<file>.gif, or media/<file>.gif with --into media
//
// NO DEPENDENCIES ARE ADDED. Chrome and ffmpeg are the ones already on the machine, and tools/ is
// kept out of the package by .vscodeignore.

import { execFileSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const require = createRequire(path.join(ROOT, 'package.json'));
const live = require(path.join(HERE, 'live-readings.cjs'));

const CHROME = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'
].find((p) => fs.existsSync(p));
// the house width and density of every media/*.png (shoot-panels.mjs, HOUSE), so the GIF sits in
// the README at the same zoom as the stills beside it
const WIDTH = 351, DPR = 2, FPS = 12;
const STILL_RULE = '<style>*,*::before,*::after{transition:none !important;}</style>';
const NO_SNOW = '<style>.sn-l{display:none !important;}</style>';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function flags(argv) {
  const f = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) f[argv[i].slice(2)] = argv[++i];
    else f._.push(argv[i]);
  }
  return f;
}
function folderWithAgents(start) {
  for (let d = start || ROOT; ; d = path.dirname(d)) {
    if (fs.existsSync(path.join(d, '.claude', 'agents'))) return d;
    if (path.dirname(d) === d) return null;
  }
}
// who is in the room and in what state; two readings with the same signature are the same picture
// as far as the room and the crew's highlights go
function signature(data) {
  return ((data.agentActivity || {}).instances || [])
    .map((s) => s.key + ':' + s.state).sort().join(',');
}

// ---------------------------------------------------------------------------------------------
// capture
// ---------------------------------------------------------------------------------------------
function readOnce(folder) {
  const out = execFileSync(process.execPath, [path.join(HERE, 'live-readings.cjs'), '--json', '--folder', folder],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'inherit'] });
  return JSON.parse(out);
}
async function capture(f) {
  const folder = f.folder || folderWithAgents();
  if (!folder) throw new Error('no folder with .claude/agents above this checkout; pass --folder');
  const dir = path.join(HERE, '.record', new Date().toISOString().replace(/[:.]/g, '-'));
  fs.mkdirSync(dir, { recursive: true });
  // `room` takes one more reading of the same folder to build the page, so the folder goes with
  // the capture rather than being found again (it could be found differently from another cwd)
  fs.writeFileSync(path.join(dir, 'capture.json'), JSON.stringify({ folder }));
  const end = Date.now() + Number(f.seconds || 900) * 1000;
  let seenEmpty = false, seenPeople = false;
  console.log('reading into ' + path.relative(ROOT, dir));
  console.log('invoke two or three subagents in Claude Code once the first line says the room is empty.');
  while (Date.now() < end) {
    const t = Date.now();
    const r = readOnce(folder);
    const inst = (r.data.agentActivity || {}).instances || [];
    fs.writeFileSync(path.join(dir, 'r_' + t + '.json'), JSON.stringify(r));
    console.log(new Date(t).toLocaleTimeString() + '  ' + (inst.length
      ? inst.map((s) => s.agent + ' ' + s.state).join(', ') : 'the room is empty'));
    if (!inst.length && !seenEmpty) seenEmpty = true;
    if (inst.length && seenEmpty) seenPeople = true;
    if (!inst.length && seenPeople) { console.log('\nempty again. Now:\n  node tools/record-gifs.mjs room ' + path.relative(ROOT, dir)); return; }
  }
  console.log('time ran out before the room emptied again; `room` will refuse this one');
}

// ---------------------------------------------------------------------------------------------
// room
// ---------------------------------------------------------------------------------------------
// THE CUT, and the only edit a recording gets. Readings in the order they were taken; consecutive
// ones with the same people in the same states become one state. The loop is the stretch from the
// empty room just before the first arrival to the first empty room after it. A capture may begin
// with somebody already there (another session's agent, say) and run on past the end; both ends are
// trimmed, nothing in between is.
export function cutLoop(readings) {
  const runs = [];
  for (const r of readings) {
    live.checkRequired(r.data, 'room'); // throws, naming what is missing, with e.refusal set
    const sig = signature(r.data);
    if (!runs.length || runs[runs.length - 1].sig !== sig) runs.push({ sig, data: r.data, file: r.file });
  }
  const empty = runs.findIndex((r) => !r.sig);
  const first = empty < 0 ? -1 : runs.findIndex((r, i) => i > empty && r.sig);
  // runs are collapsed, so the state just before an arrival that follows an empty one is empty
  const start = first - 1;
  const end = first < 0 ? -1 : runs.findIndex((r, i) => i > first && !r.sig);
  if (first < 0 || end < 0) {
    const e = new Error('a recording has to start and end with an empty room and have somebody in'
      + ' between, because a GIF loops (people per state read: '
      + runs.map((r) => (r.sig ? r.sig.split(',').length : 0)).join(' ') + ').'
      + '\nCapture again: start before invoking anything, and let it run until the room empties.');
    e.refusal = true; throw e;
  }
  return runs.slice(start, end + 1);
}
function readCapture(dir) {
  const files = fs.readdirSync(dir).filter((n) => /^r_\d+\.json$/.test(n)).sort();
  if (!files.length) throw Object.assign(new Error('no readings in ' + dir), { refusal: true });
  return files.map((n) => ({ file: n, data: JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')).data }));
}
function refuse(msg) { return Object.assign(new Error(msg), { refusal: true }); }

async function makeRoom(f) {
  // relative to the extension, like every path this prints and like --out, so the line `capture`
  // ends with works from wherever it is pasted
  const dir = path.resolve(ROOT, f._[1] || '');
  if (!f._[1] || !fs.existsSync(dir)) throw refuse('room <capture dir>: which capture? (tools/.record/...)');
  if (!CHROME) throw refuse('no Chrome, Chromium or Edge found');
  const runs = cutLoop(readCapture(dir));
  // a beat that is not a number makes the duration NaN, and `t >= NaN` never ends the frame loop:
  // it would write 2x PNGs until the disk was full
  const beat = Number(f.beat || 2000);
  if (!Number.isFinite(beat) || beat < 500 || beat > 10000) throw refuse('--beat is milliseconds, 500 to 10000');
  const saved = fs.existsSync(path.join(dir, 'capture.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'capture.json'), 'utf8')) : {};
  const folder = f.folder || saved.folder || folderWithAgents();
  if (!folder) throw refuse('no folder with .claude/agents to build the room from; pass --folder');
  // the first state is a short breath of the empty room, the last is long enough for the final walk
  // out (1.6s, styles.js .walker) and its fade (.45s) to finish before the loop comes round
  const events = []; let t = 0;
  runs.forEach((r, i) => { events.push({ t, data: r.data }); t += i === 0 ? 900 : beat; });
  const duration = t - beat + 2400;
  console.log(runs.length + ' states, ' + (duration / 1000).toFixed(1) + 's:');
  runs.forEach((r) => console.log('  ' + (r.sig ? r.sig.split(',').map((s) => s.split(':')[1]).join(' ') : 'empty')));

  // the page: the still shot's own, built by its own harness. It takes one more reading and writes
  // its PNG into the capture directory, never into media/
  execFileSync(process.execPath, [path.join(HERE, 'shoot-panels.mjs'), '--only', 'room', '--keep',
    '--out', dir, '--folder', folder], { stdio: ['ignore', 'ignore', 'inherit'] });
  let page = fs.readFileSync(path.join(HERE, '.shoot', 'agents-room-light.html'), 'utf8');
  if (page.indexOf(STILL_RULE) < 0) throw new Error('the room page has no still rule; shoot-panels changed, read it before going on');
  page = page.replace(STILL_RULE, '').replace('</head>', NO_SNOW + '</head>');
  // what every listing picture sets rather than reads, taken off the push the harness composed
  const msgs = /var MSGS = (\[[\s\S]*?\]);\n/.exec(page);
  if (!msgs) throw new Error('the room page has no MSGS boot list; shoot-panels changed, read it before going on');
  const boot = JSON.parse(msgs[1])[0].data;
  for (const e of events) { e.data.shop = boot.shop; e.data.signedIn = boot.signedIn; }
  // ...and the page's own first push is REPLACED by the recording's first state. The harness read
  // the machine again just now, so its push is whoever is in the room at `room` time: drawn first,
  // that agent would walk out across the opening frames, a scene the recording never had
  page = page.replace(msgs[0], 'var MSGS = ' + JSON.stringify([{ type: 'data', data: events[0].data }]) + ';\n');
  const pagePath = path.join(dir, 'room-moving.html');
  fs.writeFileSync(pagePath, page);

  const timeline = events.map((e) => ({ t: e.t, msg: { type: 'data', data: e.data } }));
  const frames = await play(pagePath, timeline, duration, path.join(dir, 'frames'), 'agents');
  toGif(frames, path.resolve(ROOT, f.out || path.join(dir, 'agents-room.gif')), dir);
}

// one palette for the whole clip (the background does not change, so a global palette loses
// nothing), no dithering (pixel art; dithering is what makes a GIF of it shimmer and grow), and only
// the rectangle that changed is written per frame. Written beside the frames and moved into place,
// so a run that dies halfway leaves the GIF that was there (the README serves media/ straight off
// GitHub) rather than half of a new one
function toGif(frames, out, workDir) {
  const tmp = path.join(workDir, path.basename(out, '.gif') + '.partial.gif');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', frames,
    '-vf', 'fps=' + FPS + ',split[a][b];[a]palettegen=max_colors=192:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle',
    tmp], { stdio: 'inherit' });
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.renameSync(tmp, out);
  console.log(path.relative(ROOT, out) + '  ' + (fs.statSync(out).size / 1048576).toFixed(2) + ' MB');
}

// ---------------------------------------------------------------------------------------------
// games
// ---------------------------------------------------------------------------------------------
// WHAT IS PRESSED FOR EACH REPLY AFTER THE FIRST, and when. A panel animates a reply only when it is
// the answer to the press it just made (games/slots/panel.js, slReceive: `m.n === sl.n`), and a
// reply nobody asked for is drawn where it stands. So each reply is earned the way it is in the
// product: the button is pressed, the panel posts its request with its own number, and the engine's
// reply comes back a quarter of a second later carrying that number, as the host's would.
// `gaps` is the time before each press: the panel's own animation for the reply before it
// (docs/game-panels.md, section 6) plus a moment to read it. `hold` is the last state before the loop.
const REPLY_MS = 250;
export const GAME_TAKES = {
  blackjack: { file: 'blackjack-table', press: ['#bjDeal', '#bjPlay [data-op="stand"]'], gaps: [1200, 2800], hold: 3200 },
  highlow: { file: 'highlow-run', press: ['#hlDeal', '#hlPlay [data-op="higher"]'], gaps: [1200, 2600], hold: 3000 },
  slots: { file: 'slots-reels', press: ['#slDeal'], gaps: [1200], hold: 4800 },
  wheel: { file: 'wheel-stopped', press: ['#whDeal', '#whPlay [data-op="spin"]'], gaps: [1200, 1400], hold: 7000 }
  // NO MARKET. It has no round to play, and watched for seven seconds on the still's own page its
  // price did not move once (281.83 from the first frame to the last), so a GIF of it is the PNG
  // again at forty times the size. media/market-coin.png stays the listing's picture of it
};
// THE FRAME IS THE STILL'S FRAME. shoot-panels sizes its window to the height the page reports once
// it has settled, and that is the picture's height. Read back off the PNG the same run just wrote,
// so a GIF and its still are cut the same: sizing from the page while it plays gets it wrong both
// ways (a round grows after its first reply, and the Usage tab's card is min-height:100vh, so a
// window sized from the page's scrollHeight grows the card with it, 3278px of mostly nothing)
function stillHeight(png) {
  const b = fs.readFileSync(png);
  if (b.toString('latin1', 12, 16) !== 'IHDR') throw new Error(png + ' is not a PNG');
  return b.readUInt32BE(20) / DPR;
}
async function games(f) {
  if (!CHROME) throw refuse('no Chrome, Chromium or Edge found');
  const only = f.only ? String(f.only).split(',') : Object.keys(GAME_TAKES);
  const bad = only.filter((id) => !GAME_TAKES[id]);
  if (bad.length) throw refuse('no take for ' + bad.join(', ') + '. There are: ' + Object.keys(GAME_TAKES).join(', '));
  const work = path.join(HERE, '.record', 'games');
  fs.mkdirSync(work, { recursive: true });
  const outDir = f.into === 'media' ? path.join(ROOT, 'media') : work;
  // the rounds: the still harness plays them, picks an ordinary one, and leaves its page behind
  execFileSync(process.execPath, [path.join(HERE, 'shoot-panels.mjs'), '--only', only.join(','), '--keep',
    '--out', work], { stdio: ['ignore', 'inherit', 'inherit'] });
  for (const id of only) {
    const take = GAME_TAKES[id];
    let page = fs.readFileSync(path.join(HERE, '.shoot', take.file + '-light.html'), 'utf8');
    const msgs = /var MSGS = (\[[\s\S]*?\]);\n/.exec(page);
    if (!msgs) throw new Error(id + ': the page has no MSGS boot list; shoot-panels changed, read it before going on');
    const all = JSON.parse(msgs[1]);
    if (all.length !== take.press.length + 1) {
      throw new Error(id + ': the round has ' + all.length + ' replies and this take presses for ' + (take.press.length + 1)
        + '. The shot\'s script changed; time the new reply in GAME_TAKES');
    }
    // the page boots with the first reply only
    page = page.replace(msgs[0], 'var MSGS = ' + JSON.stringify([all[0]]) + ';\n');
    page = page.replace('</head>', NO_SNOW + '</head>');
    const pagePath = path.join(work, take.file + '-moving.html');
    fs.writeFileSync(pagePath, page);
    const timeline = [{ t: 0, msg: all[0] }]; let t = 0;
    take.press.forEach((sel, i) => {
      t += take.gaps[i];
      timeline.push({ t, press: sel });
      timeline.push({ t: t + REPLY_MS, msg: all[i + 1], answers: true });
    });
    const frames = await play(pagePath, timeline, t + take.hold, path.join(work, take.file + '-frames'),
      stillHeight(path.join(work, take.file + '.png')));
    toGif(frames, path.join(outDir, take.file + '.gif'), work);
  }
}

// the real page in Chrome, driven over the DevTools protocol with the WebSocket Node already has
async function play(pagePath, events, duration, outDir, crop, ready) {
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cuc-rec-'));
  const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
    '--no-default-browser-check', '--disable-extensions', '--lang=en-US', '--remote-debugging-port=0',
    '--user-data-dir=' + profile, '--window-size=' + WIDTH + ',1600', 'about:blank'],
  { stdio: ['ignore', 'ignore', 'pipe'], env: Object.assign({}, process.env, { LANG: 'en_US.UTF-8' }) });
  try {
    const wsUrl = await new Promise((res, rej) => {
      let buf = '';
      chrome.stderr.on('data', (d) => { buf += d; const m = /DevTools listening on (ws:\/\/\S+)/.exec(buf); if (m) res(m[1]); });
      setTimeout(() => rej(new Error('Chrome did not start')), 15000);
    });
    const list = await (await fetch('http://127.0.0.1:' + new URL(wsUrl).port + '/json/list')).json();
    const ws = new WebSocket(list.find((x) => x.type === 'page').webSocketDebuggerUrl);
    await new Promise((r) => ws.addEventListener('open', r));
    let seq = 0; const pending = new Map(); const on = [];
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); if (m.error) p.rej(new Error(JSON.stringify(m.error))); else p.res(m.result); }
      else if (m.method) on.forEach((l) => l(m));
    });
    const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
    const evaluate = async (x) => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result.value;
    const metrics = (h) => send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: h, deviceScaleFactor: DPR, mobile: false });

    await send('Page.enable');
    await metrics(1600);
    const loaded = new Promise((r) => on.push((m) => { if (m.method === 'Page.loadEventFired') r(); }));
    await send('Page.navigate', { url: pathToFileURL(pagePath).href });
    await loaded;
    // the page posts its own boot list on a timer, which is the first event already (the callers
    // write it there), then presses whatever the shot presses; the rest are posted from here
    await sleep(2500);
    // a take that needs the page in a given state says so, and the answer is why it is not
    const notReady = ready ? await evaluate(ready) : null;
    if (notReady) throw refuse(notReady);
    await evaluate('window.__M = ' + JSON.stringify(events.map((e) => e.msg || null)) + '; true');
    await sleep(500);
    // crop is 'agents' (the tabs, the room and the crew, nothing higher) or a number: the still's
    // height, and the frame is the whole window at it, as the still is (stillHeight)
    let clip;
    if (typeof crop === 'number') {
      await metrics(crop);
      await sleep(300);
      clip = { x: 0, y: 0, width: WIDTH, height: crop, scale: 1 };
    } else {
      const h = await evaluate('Math.ceil(document.documentElement.scrollHeight)');
      await metrics(h + 40); // room under the crop's bottom pad, or the card's bottom edge is cut
      await sleep(300);
      const r = await evaluate(`(function () {
        var a = document.getElementById('panelAgents').getBoundingClientRect();
        var tabs = document.querySelector('.tabs'); var top = tabs ? tabs.getBoundingClientRect().top : a.top;
        return { x: a.left, y: Math.min(top, a.top), w: a.width, b: a.bottom };
      })()`);
      const PAD = 10;
      clip = { x: Math.max(0, r.x - PAD), y: Math.max(0, r.y - PAD), width: r.w + PAD * 2, height: (r.b - r.y) + PAD * 2, scale: 1 };
    }

    const t0 = Date.now(); const frames = []; let next = 1;
    for (;;) {
      const t = Date.now() - t0;
      while (next < events.length && events[next].t <= t) {
        const e = events[next];
        if (e.press) {
          // a real click on the real button: the panel's own handler runs and posts its request
          const hit = await evaluate(`(function () { var b = document.querySelector(${JSON.stringify(e.press)});
            if (!b || b.disabled || b.hidden) return false; b.click(); return true; })()`);
          if (!hit) throw new Error('could not press ' + e.press + ' at ' + e.t + 'ms (missing, hidden or disabled)');
        } else if (e.answers) {
          // the reply carries the number of the request it answers, which is the panel's last post
          await evaluate(`(function () { var p = window.__posted || [], last = p[p.length - 1];
            var m = Object.assign({}, window.__M[${next}]); if (last && last.n != null) m.n = last.n;
            window.postMessage(m, '*'); return true; })()`);
        } else {
          await evaluate(`window.postMessage(window.__M[${next}], '*'); true`);
        }
        next++;
      }
      if (t >= duration) break;
      const shot = await send('Page.captureScreenshot', { format: 'png', clip });
      const f = 'f' + String(frames.length).padStart(5, '0') + '.png';
      fs.writeFileSync(path.join(outDir, f), Buffer.from(shot.data, 'base64'));
      frames.push({ f, at: Date.now() - t0 });
    }
    ws.close();
    // each frame lasts until the next was taken: the clip runs at the speed it was played at,
    // whatever the capture rate managed
    let txt = '';
    frames.forEach((fr, i) => {
      const d = ((i + 1 < frames.length ? frames[i + 1].at : duration) - fr.at) / 1000;
      txt += "file '" + fr.f + "'\nduration " + d.toFixed(4) + '\n';
    });
    txt += "file '" + frames[frames.length - 1].f + "'\n";
    const listPath = path.join(outDir, 'frames.txt');
    fs.writeFileSync(listPath, txt);
    console.log(frames.length + ' frames, ' + (frames.length / (duration / 1000)).toFixed(1) + ' a second');
    return listPath;
  } finally {
    // a Chrome that has already died sends no second 'exit', and waiting on one would leave an empty
    // event loop and a silent exit 0
    if (chrome.exitCode === null && chrome.signalCode === null) {
      const gone = new Promise((r) => chrome.on('exit', r)); chrome.kill(); await gone;
    }
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* the OS's temp dir */ }
  }
}

// USAGE
//
// The Usage tab over this machine's own readings (shoot-panels.mjs `usage-live`, which refuses a
// reading with a figure missing), held for a few seconds so the mascot moves. Asked for on
// 2026-12-23: the listing should show the Laptop Claude typing on this tab.
//
// THE DRAWING IS NOT CHOSEN, IT IS WAITED FOR. The mascot stands on the rung the readings put it on
// (webview.js, mascotState): Typing is a reply in the last five minutes with the drive under 2.0,
// and Typing's free drawing is the Laptop Claude (shop.js, SLOTS). The listing reads no preference,
// so a fresh install's drawings are the ones in play. If the reading puts the mascot anywhere else
// (nothing answered lately, or a heavy hour) the take is refused by name and is simply run again
// while Claude Code is at work. The bars are not in motion: play() starts its frames after the boot
// push has settled, so the loop has no seam
async function usage(f) {
  if (!CHROME) throw refuse('no Chrome, Chromium or Edge found');
  const art = f.art || 'coding';
  if (!/^[a-z_]+$/.test(art)) throw refuse('--art is a drawing key, such as coding');
  const hold = Number(f.seconds || 5) * 1000;
  if (!Number.isFinite(hold) || hold < 2000 || hold > 15000) throw refuse('--seconds is 2 to 15');
  const work = path.join(HERE, '.record', 'usage');
  fs.mkdirSync(work, { recursive: true });
  execFileSync(process.execPath, [path.join(HERE, 'shoot-panels.mjs'), '--only', 'usage-live', '--keep',
    '--out', work], { stdio: ['ignore', 'inherit', 'inherit'] });
  let page = fs.readFileSync(path.join(HERE, '.shoot', 'usage-panel-light.html'), 'utf8');
  if (page.indexOf(STILL_RULE) < 0) throw new Error('the usage page has no still rule; shoot-panels changed, read it before going on');
  page = page.replace(STILL_RULE, '').replace('</head>', NO_SNOW + '</head>');
  const pagePath = path.join(work, 'usage-panel-moving.html');
  fs.writeFileSync(pagePath, page);
  const drawn = `(function () { var b = document.getElementById('pm_mascot');
    var s = b && b.getAttribute('data-state');
    return s === ${JSON.stringify(art)} ? null : 'the reading put the mascot on ' + (s || 'nothing')
      + ', not ${art}. Run it again while Claude Code is answering, outside a heavy hour'; })()`;
  const frames = await play(pagePath, [{ t: 0 }], hold, path.join(work, 'frames'), stillHeight(path.join(work, 'usage-panel.png')), drawn);
  toGif(frames, path.resolve(ROOT, f.out || path.join(work, 'usage-panel.gif')), work);
}

// RUN ONLY WHEN RUN, the way shoot-panels.mjs guards itself: test/record-gifs.test.js imports
// cutLoop from here, and an import must not start Chrome
const INVOKED = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (INVOKED) {
  const f = flags(process.argv.slice(2));
  const cmd = f._[0];
  const run = { capture, room: makeRoom, games, usage }[cmd];
  (run ? run(f) : Promise.reject(refuse(
    'node tools/record-gifs.mjs capture | room <dir> | games | usage   (the head of this file says what each does)')))
    .catch((e) => { console.error(e && e.refusal ? e.message : String((e && e.stack) || e)); process.exit(1); });
}
