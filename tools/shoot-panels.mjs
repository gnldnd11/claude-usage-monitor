// Marketplace captures, shot from the REAL webview.
//
// The listing had one game picture (media/blackjack.png) for five games, and the four it was
// missing are the four this makes. It is in the repository rather than in a scratch directory
// because the last set was made by a generator that no longer exists: six PNGs survived and the
// thing that made them did not, so the next release has no way to reshoot them.
//
// WHAT THIS IS NOT. It is not the extension. It is the extension's own page (html.js), its own
// stylesheet (styles.js), its own client (webview.js) and its own panel scripts, opened in Chrome
// with `acquireVsCodeApi` stubbed. Everything a reader sees is drawn by the shipped code; what is
// faked is the host on the other side of postMessage. The differences that remain are listed at
// the bottom of this file under KNOWN DIFFERENCES, and they belong in any report about these PNGs.
//
// WHY IT READS AND DOES NOT COPY. Every number on screen comes from the real engine, reached
// through the real round driver (games/tables.js) with the real table spec off games/<id>/meta.js.
// Nothing here writes a card, a multiplier, a payout or a balance. A capture that hard-coded them
// would keep showing last year's game after the next retune, which is exactly how a listing starts
// lying about the product.
//
// AND THE DASHBOARD IS SHOT THE SAME WAY, as of 2026-12-03. It could not be, for one reason: the
// readings on the Usage tab were invented here, so that shot was fenced off as a measuring shot
// (the fence is still below, and still says why). What changed is not the fence but the readings:
// tools/live-readings.cjs hands this file a `data` message in which every figure came off this
// machine -- the stored limit readings, the real transcripts, the real ledger -- built by the
// product's own push(). So `usage-live` is a listing shot and `usage` is still not.
//   The rule that keeps those two apart is one line: media/usage-panel.png is written by a shot
// that carries NO invented readings, and a shot that carries invented readings may not write into
// media/ at all. test/shots.test.js pins both.
//
// NO DEPENDENCIES ARE ADDED. This file is `tools/`, which .vscodeignore keeps out of the package,
// and it shells out to the Chrome that is already on the machine. package.json is untouched.
// (The live reader shells out once more, to the sqlite3 macOS ships, and says so if there is none.)
//
//   node tools/shoot-panels.mjs                      every shot, light, into media/
//   node tools/shoot-panels.mjs --only wheel,slots   just those
//   node tools/shoot-panels.mjs --only usage-live    the dashboard, with this machine's readings
//   node tools/shoot-panels.mjs --theme both         light and dark, dark suffixed -dark
//   node tools/shoot-panels.mjs --keep               leave the built pages in tools/.shoot/
//
//   node tools/shoot-panels.mjs --help               every flag, and what --only is for
//
// Flags: --only --theme (light|dark|both) --width --dpr --bg --out --keep --list --probe --click
//        --no-session --stale --pct --warn --purse --still --state-db --folder --help

import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const require = createRequire(path.join(ROOT, 'package.json'));
// THE READINGS THIS MACHINE ALREADY HAS, which is what makes a picture of the dashboard publishable
// (its own head explains where every one of them comes from and what it refuses to touch). Required
// here for the list of what a live shot needs; the reading itself is taken in a child process, for
// the reason written at the call site
const live = require(path.join(HERE, 'live-readings.cjs'));
// The forecast line's own formatters, so the invented wall below is drawn with the PRODUCT's
// strings rather than a copy of them here (usageData, `wall`)
const forecast = require(path.join(ROOT, 'forecast.js'))._internal;
const usagebars = require(path.join(ROOT, 'usagebars.js'));

// ---------------------------------------------------------------------------------------------
// THE EDITOR'S OWN DEFAULT STYLES, the part of them that moves a layout. VS Code puts a stylesheet
// in every webview before the page's own (workbench/contrib/webview/browser/pre/index.html, in a
// `@layer vscode-default`), and one rule in it, img/video max-width and max-height 100%, shrinks any
// picture that is meant to overflow its box. A plain Chrome page does not have it, so the Christmas
// gift's mockup and a Chrome probe of the real page drew its two Claudes right while every real panel
// shrank them into their body boxes and sank them under the snow (1.59.0 to 1.60.0, 2026-12-24).
// This file does not draw that scene; the rule is here so that no capture it makes differs the same
// way. The rest of that sheet is colours, scrollbars, a body margin and padding and the font, all of
// which styles.js sets itself
const VSCODE_DEFAULTS = '<style id="_defaultStyles">@layer vscode-default { img, video { max-width: 100%; max-height: 100%; } }</style>';

// the house style of the existing media/*.png, MEASURED off them rather than chosen here.
// usage-panel.png and agents-room.png both have a 331px .card, which is a 351px sidebar once the
// wrap's 10px padding is added back, and all three sample the same page background. A new capture
// at a different width sits next to them in the README at the same display width and reads as a
// different zoom level, which is worse than one picture missing.
// ---------------------------------------------------------------------------------------------
const HOUSE = {
  width: 351, dpr: 2, theme: 'light', purse: 20544,
  // body is transparent in the shipped page, so what sits behind it belongs to the editor theme.
  // The light value is sampled off the existing media/*.png (all three agree on rgb(214,216,223)),
  // which is what keeps a new capture on the same ground as the ones already in the README
  bg: { light: '#d6d8df', dark: '#1f1f22' }
};
// WHICH PANEL THEME IS WORN in this run, or '' for the free one. Set once from --panel-theme,
// because the page's first paint and the data push both have to say the same thing: the host
// resolves it in one place (shop.js, wornTheme) and so does this
let PANEL_THEME = '';
const HOUR = 3600e3;
const DAY = 24 * HOUR;

const CHROME = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'
].find((p) => fs.existsSync(p));

// ---------------------------------------------------------------------------------------------
// the host, faked only where it touches the operating system
// ---------------------------------------------------------------------------------------------

// A seeded stream, so a capture is the same picture on every machine and after every reshoot.
// The engines take a seed per round; this is what hands them out.
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

// games/tables.js's deps, with the two that reach the real world (the ledger, the webview) turned
// into a list of the messages a webview would have been sent. gameReply's shape is mirrored here
// rather than imported because extension.js does not export it; it is six fields and the test
// suite pins them.
function fakeHost({ balance, seed }) {
  const sent = [];
  const rand = rng(seed);
  let bal = balance;
  const deps = {
    reply(key, engine, round, reqN, error, withSeq) {
      const msg = { type: key, balance: bal, free: bal };
      if (reqN != null) msg.n = reqN;
      if (error) msg.error = error;
      const state = engine.view(round, bal);
      if (!withSeq && state.seq) state.seq = [];
      msg.state = state;
      sent.push(msg);
    },
    afterMove(settled, net, reply) { if (settled) bal += net; reply(); },
    budget: () => bal,
    random: () => Math.floor(rand() * 0xffffffff),
    ensureReplica() {},
    log() {}
  };
  return { deps, sent, seeds: () => Math.floor(rand() * 0xffffffff), balance: () => bal };
}

// Play one game through the real driver and keep every reply. `script` is the messages a panel
// would have posted, in order.
function playGame(id, script, { balance, seed }) {
  const { createTable } = require(path.join(ROOT, 'games/tables.js'));
  const meta = require(path.join(ROOT, 'games', id, 'meta.js'));
  if (!meta.table) throw new Error(id + ' has no table spec; this harness drives table games only');
  const host = fakeHost({ balance, seed });
  const t = createTable(meta.table, host.deps);
  t.setSeeds(host.seeds);
  let n = 0;
  for (const m of script) t.handle(Object.assign({ n: ++n }, m));
  return { sent: host.sent, key: meta.key, last: host.sent[host.sent.length - 1] };
}

// The market is not a table game: it has no round, it settles on the press and it stores what it
// settles, so it keeps its own handler (games/market/meta.js) and a driver of its own here.
//
// The position it shows is seeded through the STORAGE boundary rather than bought on the spot, and
// that is deliberate twice over. A position bought a second ago is worth the fee less than it cost,
// so a freshly-bought screen can only ever show a small loss, which is neither the common state nor
// a fair picture of the game. And the state this panel exists for is the one where the number moved
// while the panel was shut. So the harness hands the host a record the way the credit store would,
// holding a lot opened hours ago at the price the engine really had at that minute (priceAt), and
// every figure on screen is then the shipped payoutOf working on two real prices.
function playMarket({ purse, ticker, amount, agoMs }) {
  const engine = require(path.join(ROOT, 'market.js'));
  const meta = require(path.join(ROOT, 'games/market/meta.js'));
  const now = Date.now();
  const at = now - agoMs;
  const by = 'a1b2c3d4e5f60718';
  // cleaned by the engine's own storage boundary, so this is a record save() could have produced
  let store = engine.clean({
    pos: { [ticker]: { amount, entryTicks: engine.priceAt(ticker, at), at } },
    moves: 1, trades: 0, staked: amount, earned: 0, best: 0, at, by
  });
  const sent = [];
  const balance = () => purse + engine.netOf(store);
  const deps = {
    reply(key, viewer, wallet, reqN, error) {
      const bal = balance();
      const msg = { type: key, balance: bal, free: bal };
      if (reqN != null) msg.n = reqN;
      if (error) msg.error = error;
      msg.state = viewer.view(wallet, bal);
      sent.push(msg);
    },
    budget: () => balance(),
    replica: () => by,
    storedMarket: () => store,
    record(_net, extra) { store = engine.merge(store, extra.market); return { market: store }; },
    ensureReplica() {}, push() {}, log() {}, live: () => true,
    random: () => 0, afterMove() {}, storedForge: () => null
  };
  const h = meta.createHandler(deps);
  h.handle({ type: 'mk', op: 'open', n: 1, span: '1D' });
  const last = sent[sent.length - 1];
  const coin = last.state.coins.find((c) => c.code === ticker);
  return {
    sent,
    note: ticker + ' ' + coin.name + ', ' + (coin.position.unitsMilli / 1000).toFixed(1) + ' held, '
      + 'entry ' + (coin.position.entryTicks / last.state.ticksPerCredit).toFixed(2)
      + ', now ' + (coin.ticks / last.state.ticksPerCredit).toFixed(2)
      + ', P/L ' + coin.position.pl
  };
}

// The shop is not a game either: no round, no driver, no register entry (docs/shop-spec.md,
// section 4-5), so it has a driver of its own here, the way the market does. Like the market's, the
// record is seeded through the STORAGE boundary rather than bought on the spot, so that both states
// of the screen are reachable: `owned: []` is the one with something to buy and a button, and
// `ownAll` is the one with neither.
function playShop({ purse, owned, slots, ownAll }) {
  const shop = require(path.join(ROOT, 'shop.js'));
  // `ownAll` is every priced drawing there is, read off the catalog, so a drawing added on
  // a new rung joins this shot the day it lands rather than leaving it measuring a shelf
  // that still has something on it. ITEMS ONLY: a retired drawing is on no shelf for anybody since
  // 1.58.2 (shop.js, RETIRED), so owning one would change the record and not the screen
  if (ownAll) owned = shop.ITEMS.filter((i) => i.price).map((i) => i.key);
  const by = 'a1b2c3d4e5f60718';
  // cleaned by the module's own boundary, so this is a record save() could have produced
  let store = shop.clean({
    by,
    owned: (owned || []).reduce((o, k) => Object.assign(o, { [shop.slotOf(k)]: 1 }), {}),
    moves: (owned || []).length,
    spent: (owned || []).reduce((n, k) => n + shop.itemOf(k).price, 0)
  });
  const sent = [];
  const balance = () => purse + shop.netOf(store);
  const h = shop.createHandler({
    // which drawing is in which scene is a PREFERENCE and the host's (globalState), so the driver
    // stands in for that store the way it stands in for the ledger
    pref: () => slots || {},
    reply(key, viewer, rec, reqN, error) {
      const bal = balance();
      const msg = { type: key, balance: bal, free: bal };
      if (reqN != null) msg.n = reqN;
      if (error) msg.error = error;
      msg.state = viewer.view(rec, bal);
      sent.push(msg);
    },
    budget: () => balance(),
    replica: () => by,
    storedShop: () => store,
    record: (_net, extra) => { store = shop.merge(store, extra.shop); return { shop: store }; },
    ensureReplica() {}, push() {}, log() {}
  });
  h.handle({ type: 'shop', op: 'open', n: 1 });
  const v = sent[sent.length - 1].state;
  const worn = shop.wornSlots(v.owned, slots || {});
  // ...and the row that has no scene, which the push carries beside the worn ones: a shot without
  // it would draw that row switched off, and the measurement would be of a screen nobody has
  const pool = shop.randomPool(v.owned, slots || {});
  return {
    sent,
    owned: v.owned,
    slots: worn,
    pool,
    note: v.owned.length + ' bought, purse ' + balance() + ', spent ' + v.spent
      + ', worn ' + Object.keys(worn).map((k) => k + '=' + worn[k]).join(' ')
      + ', in play ' + (pool.join(' ') || 'nothing')
  };
}

// The mine is the third screen with no round, and like the other two its record is seeded through
// the STORAGE boundary rather than dug on the spot. It has to be: the depth is a function of the
// ledger's whole weighted token count (mine.js), so a mine shot on this machine's own ledger would
// be a different picture on every machine and on every run.
//
// THE LINE AND THE VEIL ARE GONE (1.41.0): a pick never wears out, so there is no distance from the
// face at which it stops cutting and nothing for a line to stand at. What is worth measuring here
// is therefore the band's own geometry plus the two things that do still vary with the record -- a
// marker standing in the lookahead and a bag with something in it -- so the depths below are chosen
// for a seam in the window rather than for where a line would have landed.
function playMine({ purse, tok, step, depth }) {
  const engine = require(path.join(ROOT, 'mine.js'));
  const meta = require(path.join(ROOT, 'games/mine/meta.js'));
  const by = 'a1b2c3d4e5f60718';
  // `anchorDepth` is set so that the depth comes out where this shot wants it: the cut part is the
  // stones this step breaks for `tok` and the rest is where the mine was when the pick was fitted
  const cut = Math.floor(tok / engine.workOf(step));
  // ...and a bag with something in it, because what the screen draws under the well is the gems in
  // hand rather than a credit figure (1.41.0). One of each of the rows this step can take
  const got = [];
  for (let i = 0; i < engine.ROWS; i++) got.push(engine.sellable(i) && engine.takes(step, engine.SEAMS[i]) ? 2 : 0);
  let store = engine.clean({
    by, moves: 3, step, anchorTok: 0, anchorDepth: depth - cut, claimedTo: depth,
    bonus: 0, spent: engine.priceOf(step), earned: 420, finds: 6, got, sold: got.map(() => 0)
  });
  const sent = [];
  const balance = () => purse + engine.netOf(store);
  const h = meta.createHandler({
    tokens: () => tok,
    reply(key, viewer, rec, reqN, error) {
      const bal = balance();
      const msg = { type: key, balance: bal, free: bal };
      if (reqN != null) msg.n = reqN;
      if (error) msg.error = error;
      msg.state = viewer.view(rec, bal);
      sent.push(msg);
    },
    budget: () => balance(),
    replica: () => by,
    storedMine: () => store,
    record: (_net, extra) => { store = engine.merge(store, extra.mine); return { mine: store }; },
    ensureReplica() {}, push() {}, log() {}, live: () => true
  });
  h.handle({ type: 'mn', op: 'open', n: 1 });
  const v = sent[sent.length - 1].state;
  return {
    sent,
    note: 'depth ' + v.depth + v.unit
      + ', a ' + v.window.ahead + v.unit + ' lookahead holding '
      + (v.seam.length ? v.seam.map((s) => s.kind + ' at +' + (s.at - v.depth)).join(', ') : 'bare rock')
      // the bag and the light, because both are things a still can be wrong about and neither is
      // in the geometry above. `offer.name` went with the pick names in 1.41.0 and reading it here
      // printed the word undefined into every report this tool made
      + ', bag ' + v.got.join('/') + ' worth ' + v.worth
      + ', step ' + v.step + ' of ' + v.steps + ' (band ' + v.tier + ')'
      + ', offer ' + (v.offer ? 'step ' + v.offer.step + ' for ' + v.offer.price : 'none')
  };
}

// ---------------------------------------------------------------------------------------------
// the shots
//
// `pick` lets a shot search seeds for an ordinary round instead of accepting whatever the first
// seed gave. It may NOT ask for a jackpot: the rule is that the listing shows a round the engine
// actually plays, not the best one it can be made to play. Each pick below says what it rejects
// and why, and the runner prints the outcome it settled on so the report can quote it.
//
// THREE KINDS, and which folder a shot may write is decided here and nowhere else:
//   a listing shot       no flag        media/            what the marketplace README serves
//   `measure: true`      measuring      tools/.measure/   geometry; its readings are invented
//   `live: true`         a reading      media/, if strict every figure came off this machine
// A shot carrying a literal `usage:` block is carrying INVENTED readings, and test/shots.test.js
// refuses to let such a shot exist without `measure: true`.
// ---------------------------------------------------------------------------------------------
export const SHOTS = {
  blackjack: {
    file: 'blackjack-table',
    tab: 'games', game: 'blackjack',
    // deal, then stand. Both hands are face up at the end, which is the thing the picture is for
    script: [{ op: 'open' }, { op: 'deal', bet: 1000 }, { op: 'stand' }],
    // An ordinary settled round that the player won. A listing may choose WHICH real round it
    // shows; it may not invent one, so this searches seeds and prints the one it used. Ruled out:
    // a natural (result 'blackjack', a 4.8% round and the exception), a bust, a split, and a
    // dealer who went over, because each of those is a picture of something other than the game's
    // ordinary shape. The capture already in the listing shows a loss, so this one shows a win
    pick: (st) => st.phase === 'done' && st.hands && st.hands.length === 1
      && st.hands[0].result === 'win' && st.hands[0].total <= 21
      && st.dealer && st.dealer.hole === false && st.dealer.total <= 21
      && st.hands[0].cards.length >= 2 && st.dealer.cards.length >= 2
  },
  highlow: {
    file: 'highlow-run',
    // the DIRECTORY is games/highlow and the game's id is 'hilo' (its meta). The page keys panels
    // by id, the harness loads a spec by directory, and they are not the same string here
    dir: 'highlow',
    tab: 'games', game: 'hilo',
    // deal and call it right once, so the screen is mid-run: a card is up, the two odds are on the
    // buttons and the streak has something in it. This is the state the game is normally LOOKED at
    // in, which a settled one is not
    script: [{ op: 'open' }, { op: 'deal', bet: 100 }, { op: 'higher' }],
    // BOTH sides have to be live. An ace or a two is a real card and a real state, but it kills
    // one of the two buttons, and a picture of this game with one button dead is a picture of the
    // one case where there is no choice to make. A middle card also keeps the two multipliers far
    // enough apart to read as a price rather than as decoration
    pick: (st) => st.phase === 'play' && (st.streak || 0) >= 1
      && st.can && st.can.higher && st.can.lower
      && st.pays && st.pays.higher > 0 && st.pays.lower > 0
      && Math.min(st.pays.higher, st.pays.lower) >= Math.round(st.pot * 1.15)
  },
  slots: {
    file: 'slots-reels',
    tab: 'games', game: 'slots',
    // one spin. The engine is born 'done', so the deal is the round
    script: [{ op: 'open' }, { op: 'deal', bet: 100 }],
    // reels stopped and readable. Not a three-of-a-kind: that is the 1-in-13,824 picture
    pick: (st) => st.phase === 'done' && (st.reels || []).length === 3
      && !(st.win && st.win.kind === 'three')
  },
  wheel: {
    file: 'wheel-stopped',
    tab: 'games', game: 'wheel',
    // deal then spin. 1.28.0's point is that the stop is not on screen until the wheel is there,
    // so the capture is the stopped wheel
    script: [{ op: 'open' }, { op: 'deal', bet: 100 }, { op: 'spin', risk: 'medium' }],
    // stopped on a slice that pays something. A dead slice is the commonest single outcome on the
    // medium wheel, and a listing picture of a wheel is a picture of where it stopped: a stop on
    // nothing says the game has no result rather than that this round had none
    pick: (st) => st.phase === 'done' && st.stop != null && st.mult >= 1
  },
  market: {
    file: 'market-coin',
    tab: 'games', game: 'market',
    // the market opens on its list of four. The picture worth having is the depth below it, which
    // is reached by pressing a row and needs no second reply: the open already carried all four
    // coins, so mkOpenCoin only repaints
    click: '#mkRow-CRAB',
    market: { ticker: 'CRAB', amount: 6000, agoMs: 5 * HOUR }
  },
  weekly: {
    file: 'weekly-details',
    tab: 'usage',
    weekly: true
  },
  // ...AND THE SAME SHEET WITH A LETTER IN THE RECORD, which is a different screen and not a
  // dressed-up version of this one: a hairline and a row appear at the foot of it (styles.js,
  // .wk-hr and .wk-letter), and that row is the only entrance to a letter once the header's
  // envelope has gone back to a heart. It was in NO picture until 2026-12-07, because the push this
  // harness sends carried no letter count at all (usageData, `recap`), and the shot above sends no
  // push whatever.
  // MEASURING SHOTS, both of them, for the reason the shot above is not one: they carry a `usage`
  // block, which is invented readings, so test/shots.test.js refuses them media/. The sheet itself
  // is the real builder's output in all three.
  // TWO AND NOT ONE. The pair is the same sheet with the row and without it, everything else held:
  // the absent state is a state -- a fresh install's first week has no letter and must not grow a
  // row that opens nothing -- and a picture of the row alone cannot show that the rest of the foot
  // is unchanged. 1 unread is what draws the envelope on the header too, so the shot that carries
  // it is also the one place this harness can measure that mark.
  // AND NOT THREE. The third state of `recap` is a letter that has been READ (n of 1, 0 unread):
  // the foot keeps its row and the header's mark turns back into a heart, so it is these two
  // pictures' geometry and nothing new between them. Probed on the pair below: the envelope is
  // 28x26 around a 14x14 glyph and the heart 22x20 around a 12x12 one, and that is the whole of
  // the difference the header has (styles.js, .bubble.letter).
  // `still` because these two push READINGS and the shot above pushes none: every bar on the Usage
  // tab is a width transition, and the sheet does not cover the whole of the card it opens over.
  'weekly-letter': {
    file: 'measure-weekly-letter', tab: 'usage', weekly: true, measure: true, still: true,
    usage: { pct: 42, weekly: 61, recap: { n: 1, unread: 1 } }
  },
  'weekly-plain': {
    file: 'measure-weekly-plain', tab: 'usage', weekly: true, measure: true, still: true,
    usage: { pct: 42, weekly: 61, recap: { n: 0, unread: 0 } }
  },
  // ...AND THE HEADER ITSELF WITH A RECAP WAITING, which the two above cannot show: their sheet is
  // open over it. Since 1.54.0 the bubble says so in words ("Check your weekly recap!", then
  // "Weekly recap", then the glyph alone as the sidebar narrows; webview.js, fitBubble), and which
  // of the three a width gets is a measurement, so this is the picture of it. Probe it at 351, 250
  // and 170 with rect:#bubble,rect:.hactions
  'bubble-letter': {
    file: 'measure-bubble-letter', tab: 'usage', measure: true, still: true,
    usage: { pct: 42, weekly: 61, recap: { n: 1, unread: 1 } }
  },
  // --- THE DASHBOARD, WITH THIS MACHINE'S OWN READINGS --------------------------------------
  // THE ONE SHOT THAT IS NOT THE SAME PICTURE TWICE, and the only one allowed to write
  // media/usage-panel.png. Every figure in it was read off this disk by tools/live-readings.cjs
  // (the stored limit readings, today's transcripts, the credit ledger) and assembled by the
  // product's own push(), so there is nothing here for this file to make up and nothing for it to
  // hard-code. That is the whole of what used to keep the dashboard off the listing.
  //
  // IT IS NOT IN THE DEFAULT RUN, on purpose. The twelve listing shots are byte for byte the same
  // picture on every machine and after every reshoot; this one is a reading of a particular
  // machine at a particular minute, and a default run that quietly depended on whose laptop it was
  // on would be a worse thing than a picture that has to be asked for. It is asked for by name:
  //
  //   node tools/shoot-panels.mjs --only usage-live
  //
  // IT REFUSES rather than draws when a reading is missing (tools/live-readings.cjs, REQUIRED).
  // A dashboard with a limit switched off is a picture of a screen the product does not have.
  // `still` IS NOT OPTIONAL HERE, and the first run of this into media/ is why. Every bar on this
  // tab reaches its width through a CSS transition, and under the virtual clock a transition may
  // make no progress at all (the note beside the injection, in renderPage). The picture that came
  // out said "Weekly (7d) 38%" over a bar with nothing in it: the figure was real and the drawing
  // of it was a frame nobody ever sees. The probe path had been pinning the page's own `notrans`
  // for exactly this reason since 1.32.0, and the shot path had no equivalent until it was asked
  // to publish a screen made of bars.
  'usage-live': {
    file: 'usage-panel', tab: 'usage', live: true, still: true
  },
  // --- THE APPEARANCE PICKER, THE SAME WAY ---------------------------------------------------
  // The two listing pictures of the sheet an agent's gear opens. They are live shots, and the
  // reason is not a number this time: the picker draws a LOCK on the appearances that are on the
  // shop's shelf, and which those are is the host's answer and nobody else's (shop.js, lockedNpcs,
  // through the push). A capture that invented it would be advertising two drawings as free.
  //
  // THEY NEED NO WORKSPACE, which is what makes them possible while the room shots wait. The sheet
  // holds the agent's own name, two EMPTY fields (the nickname and the role are preferences and
  // this harness does not restore them), the model, and the catalog. No path, no folder, no
  // sentence anybody typed. The roster behind it is dimmed by the sheet's own backdrop.
  //
  // `presenter` is the agent they are shot on: it is the one that lives in ~/.claude rather than
  // in a project, so the sheet is of an agent every window has rather than of this repository's.
  // If it is not there the run stops by name, which is what the first required reading is for.
  //
  // THE ROUTE IS THREE PRESSES AND HAS TO BE. The gear is display:none until its card is selected,
  // and the tab has to be chosen rather than assumed: the picker opens on whichever category the
  // agent's current drawing is in, so a shot that trusted the default would be of a different tab
  // the day that drawing changes.
  'appearance-human': {
    file: 'agents-appearance-human', tab: 'agents', live: true, still: true, tall: true,
    needs: 'agents', agent: 'presenter',
    click: ['.cr-card[data-agent="presenter"] .cr-pick',
      '.cr-card[data-agent="presenter"] .cr-gear', '.am-tab[data-cat="human"]']
  },
  'appearance-monster': {
    file: 'agents-appearance-monster', tab: 'agents', live: true, still: true, tall: true,
    needs: 'agents', agent: 'presenter',
    click: ['.cr-card[data-agent="presenter"] .cr-pick',
      '.cr-card[data-agent="presenter"] .cr-gear', '.am-tab[data-cat="monster"]']
  },
  // ...and the third tab, which is a MEASURING shot because the listing has no file for it. It is
  // here because it is the only screen on which a priced cell can be seen at all, and since 1.55.0
  // the only place one is bought: every appearance that is sold is a crab (shop.js, lockedNpcs),
  // the Shop screen no longer has a row for them, and the two pictures above are of the other two
  // categories. What a cell shows is this machine's own reading: its price always, and whether it
  // is drawn as payable is the real balance against that price. The price turning into Buy under a
  // pointer or the keyboard is not in this shot (no :hover, and the focus is let go before it). It is also the tab the picker now OPENS on,
  // since 1.49.0 deals a fresh roster crabs (webview.js, NPC_ORDER and CAT_ORDER), which is why
  // the two above press their tab rather than trusting the default. Whether the listing should carry it is a
  // decision about the listing, so this writes to tools/.measure and waits for one.
  'measure-appearance-crab': {
    file: 'measure-appearance-crab', tab: 'agents', live: true, measure: true, still: true, tall: true,
    needs: 'agents', agent: 'presenter',
    click: ['.cr-card[data-agent="presenter"] .cr-pick',
      '.cr-card[data-agent="presenter"] .cr-gear', '.am-tab[data-cat="crab"]']
  },
  // THE ROOM AND THE CREW CARD. These two are pictures of a FOLDER's crew, which is what `folder`
  // says: the roster comes from the open folder's `.claude/agents`, so with no folder open the
  // grid holds whatever is in ~/.claude/agents and nothing else. The folder is found by walking up
  // from this checkout (folderWithAgents), never written down.
  //
  // What makes them publishable is the same boundary as everywhere else, read from the other end:
  // of the strings on this tab, the nicknames and the roles are a PREFERENCE and are never read,
  // so the cards fall back to the agent's own file name (webview.js, displayName). The only other
  // string a person wrote is the task description typed at a subagent, and it is drawn in exactly
  // two places -- the collapsed crew strip, which these shots do not open, and the Waiting block,
  // which REQUIRED_ROOM refuses to shoot around. The panel renders no path and no folder name.
  'room': {
    file: 'agents-room', tab: 'agents', live: true, still: true, folder: true, needs: 'room'
  },
  // ...and the crew card, which is the same screen with one card hovered. It is a HOVER and not a
  // press because the card opens on mouseover and CLOSES on click (webview.js, _profPool), so the
  // obvious gesture is the one gesture that cannot take this picture.
  'crew-card': {
    file: 'agents-crew-card', tab: 'agents', live: true, still: true, folder: true, needs: 'room',
    click: ['hover:.cr-card[data-agent="test-runner"] .cr-sprite']
  },
  // ...and the same reading with nothing required of it, which is a MEASURING shot: this is the
  // panel as this machine's own account really draws it, gaps and all, and it is the only way to
  // look at a screen the strict shot above refuses to publish (an account with no five-hour
  // window draws a layout of its own: webview.js, noSessionWindow). It writes to tools/.measure
  // like every other measuring shot, and `measure` is what puts it there.
  'measure-live': {
    file: 'measure-live', tab: 'usage', live: true, measure: true, still: true
  },
  // --- MEASURING SHOTS ---------------------------------------------------------------------
  // These two exist to be probed, not published: a picture of the dashboard with invented
  // readings in it has no business on a listing, so `measure` keeps them out of the default run
  // and only --only reaches them. What they are FOR is the question a stylesheet cannot answer:
  // how tall the mascot's box comes out, how many type sizes the tab really renders, and whether
  // a heading fits at a 170px sidebar (docs/game-panels.md, section 9: count it in the browser).
  //
  //   node tools/shoot-panels.mjs --only usage --probe 'fonts:#panelUsage' --theme dark
  //   node tools/shoot-panels.mjs --only usage --pct 95 --probe '#mascot,.mascot-wrap'
  //   node tools/shoot-panels.mjs --only agents --width 170 --probe '.ws-head .it,.crew-head .it'
  // The names begin with `measure-` and the output goes to tools/.measure, not media/: the first
  // draft of this called itself `usage-panel`, which is the name of the dashboard screenshot the
  // README serves off raw.githubusercontent, so one run of it would have replaced the listing's
  // own picture with one full of invented numbers and the next subtree push would have shipped it.
  //   node tools/shoot-panels.mjs --only usage --no-session --probe '.card,.meters,.rtext'
  usage: {
    file: 'measure-usage', tab: 'usage', measure: true,
    usage: { pct: 42, weekly: 61 }
  },
  agents: {
    file: 'measure-agents', tab: 'agents', measure: true,
    usage: { pct: 42, weekly: 61 }
  },
  // The two screens the coin button leads to. Both are measuring shots for the same reason the two
  // above are: what is read off them is geometry (how tall the crossroads comes out, how many
  // columns the shelf makes at a 250px sidebar), and the readings behind them are invented.
  // `door` is which side of the crossroads the stored view is on, and without it there is no way
  // into either screen: the crossroads is what `tab: 'games'` alone now shows.
  cross: {
    file: 'measure-cross', tab: 'games', measure: true,
    usage: { pct: 42, weekly: 61 }
  },
  // ...and the step between them: the list of games the first door opens onto. A measuring shot for
  // the same reason, and it was missing until 2026-12-01, when a panel theme started painting every
  // screen and this was one of the five that had to be looked at (themes/README.md, section 9).
  // `door` is the register's own id for the list (games/registry.js, LIST_DOOR)
  games: {
    file: 'measure-games', tab: 'games', door: 'games', measure: true,
    usage: { pct: 42, weekly: 61 }
  },
  shop: {
    file: 'measure-shop', tab: 'games', door: 'shop', measure: true,
    // NOTHING BOUGHT, which is the state every reader sees first: the block saying what is on sale
    // is on the screen and so is the button
    shop: { owned: [] }
  },
  // ...and the same screen with nothing left to buy, which is the OTHER state and not a smaller
  // version of this one: the sale block and the control row both go, so which of the two is taller
  // is a question only a measurement answers
  // ...and the same screen with nothing left to buy. WHAT THAT TAKES IS READ OFF THE CATALOG
  // rather than listed here: there were one priced drawing, then three (2026-11-20), and a list
  // written out would have quietly turned this back into "most of the shelf bought"
  'shop-own': {
    file: 'measure-shop-own', tab: 'games', door: 'shop', measure: true,
    shop: { ownAll: true, slots: { burn: 'float' } }
  },
  // ...and the third door. A measuring shot for the same reason: what is read off it is the band's
  // geometry (how much rock the lookahead really is, where the crab's box lands against the face,
  // how tall the card comes out), and the depth behind it is invented.
  // 13 MT at the first step, which is 650 stones. The depth is invented and the one thing asked of
  // it is that A MARKER IS STANDING IN THE LOOKAHEAD: an empty window says the least about the
  // geometry, and it is what the band is most of the time (the lookahead holds something at 62% of
  // depths). 1,301 m puts a gem at +99, which is the far edge of the window
  mine: {
    file: 'measure-mine', tab: 'games', door: 'mine', measure: true,
    mine: { tok: 13000000, step: 1, depth: 1301 }
  },
  // THE SAME BAND WITH THE LADDER CLIMBED, which is a second shot because the two states share no
  // pixels where it matters. The shot above is step 1 of 100: the first drawing, no light on it,
  // and the only row the wall gives up is a gem. This one is step 88, which is the fourth drawing
  // under the top light (6px of gold over a 1px cream keyline) with both kinds in the bag.
  // IT IS MEASURED AND NOT LISTED, like the one above: the depth behind it is invented, and the
  // reason to have it at all is that a light nobody has looked at is a light nobody has checked
  // (1.39.0 and 1.40.0 both shipped this band on a machine check alone).
  // 101,112 stones at step 88, and the same one thing asked of the depth as above: 101,201 m puts
  // a RELIC at +99, which is the 48px marker rather than the 24px one
  'mine-lit': {
    file: 'measure-mine-lit', tab: 'games', door: 'mine', measure: true,
    mine: { tok: 924365904, step: 88, depth: 101201 }
  },
  // THE CAMERA, AS A PAIR OF STILLS ONE STRIDE APART (docs/mine-mockup/spec-idle.md, section 4).
  // Nothing else in this file is a pair and this one has to be: what the band is now saying is
  // "the crab is walking towards that", a sentence no single frame can carry, and the spec that
  // designed it shipped with "whether the crab reading as walking is actually readable has not
  // been looked at" as its first known gap. Two stills a metre of digging apart answer it -- the
  // whole world is one stride to the left in the second one and the crab is back at its own mark.
  //
  // IT IS THREE AND NOT TWO, because there are two different movements to look at and a pair can
  // only show one of them. The first two stills are the WALK: same camera stop, same marker in the
  // same place, and the crab 30px further on. The third is the STRIDE: one stone later, the whole
  // world a stride to the left and the crab back at its own mark.
  //
  // THE DEPTHS ARE THE ARITHMETIC OF THE LAYOUT AND NOT A CHOICE. A seam stands on a cell boundary
  // (mine.js, seamAt) and the camera's stride is a third of a cell, so cell 47 holds a gem at
  // 1,410m and the camera's stops around it are 1,390 and 1,400. 1,391 is the first depth after
  // the first of those, 1,399 the last before the second, and 1,400 one stone past it.
  //
  // THEY MOVED IN 1.41.0 BECAUSE THE WINDOW DID, and the figures that were here (1,334 / 1,366 /
  // 1,367) were the arithmetic of the OLD cell: a cell was 100m and a stride 33.33, so those three
  // sat either side of 1,333.33 and 1,366.67. A cell is 30m now and a stride is 10, which puts all
  // three of them in the middle of a stop rather than on the edges of one, and the pair of stills
  // this set exists for would have shown the same camera twice.
  // WHAT THE SHOTS ARE OF IS UNCHANGED, and so is the distance walked: a stride is cell / 3 and the
  // band is `behind + ahead` metres wide whatever those are, so 33.33m at 0.945 px/m and 10m at
  // 3.12 px/m are both about 31px of band. The marker stands at 80% of the band in the first two
  // and at 60% in the third, which is one stride of world movement
  'mine-walk': {
    file: 'measure-mine-walk', tab: 'games', door: 'mine', measure: true,
    mine: { tok: 13000000, step: 1, depth: 1391 }
  },
  'mine-walk-on': {
    file: 'measure-mine-walk-on', tab: 'games', door: 'mine', measure: true,
    mine: { tok: 13000000, step: 1, depth: 1399 }
  },
  'mine-walk-step': {
    file: 'measure-mine-walk-step', tab: 'games', door: 'mine', measure: true,
    mine: { tok: 13000000, step: 1, depth: 1400 }
  },
  // THE BAND WITH NOBODY WORKING, which is the state the reader called a bug. It is the same mine
  // at the same depth as `mine` above and the only thing changed is the WINDOW: the last reply is
  // ten minutes old, so the rung is quiet, the swing stops, the crab steps 12.6px off the face,
  // the tool goes down and the bubble comes up (games/mine/idle.js).
  // IT IS A SHOT AND NOT A MODE'S JOB. The webview modes assert that the rules exist and that the
  // classes land, which is what a harness with no layout in it can do; whether a 28px bubble over
  // a 60px crab is cute or is a smudge is a question only a rendered pixel answers, and that
  // question is the whole reason this drawing was asked for
  'mine-rest': {
    file: 'measure-mine-rest', tab: 'games', door: 'mine', measure: true,
    quiet: true, mine: { tok: 13000000, step: 1, depth: 1301 }
  },
  // --- THE WEEKLY RECAP, WHICH IS NOT THE SIDEBAR --------------------------------------------
  // A different document (letter.js, an editor tab) and the only shots in this file that do not go
  // through renderPage. All of them are MEASURING shots and have to be, for two reasons that agree:
  // the letters behind them are invented, which is rule 2 of this file; and a real one's project
  // rows are the reader's own FOLDER NAMES, so a picture of this screen taken from a record would
  // publish somebody's directory tree. Nothing about this screen may reach media/.
  //
  // WIDTH IS THE SHOT'S OWN, which nothing else here needs: every other picture is a 351px sidebar
  // and this is an 840px sheet centred in an editor group. 900 is the width the design was drawn at
  // (30 either side of the sheet). --width still overrides it, and 600 is the other width it is
  // measured at, just over the one breakpoint (560px).
  // `still` because every bar on the page is a block with a width, and a transition caught
  // mid-flight under the virtual clock is the defect that shipped a listing picture of an empty
  // bar once already (see `usage-live`).
  recap: {
    file: 'measure-recap', letter: true, measure: true, still: true,
    width: 900, bg: { light: '#ffffff', dark: '#1f1f1f' }
  },
  // ...and the first seven days of every install, which is a screen and not an absence: no letter
  // is written until a week has ended (recap.js refuses a made-up one), so the command opens the
  // tab and the page says so. It is the one state of this screen a letter cannot produce.
  'recap-empty': {
    file: 'measure-recap-empty', letter: 'empty', measure: true, still: true,
    width: 900, bg: { light: '#ffffff', dark: '#1f1f1f' }
  },
  // ...and the week this PC was barely on, which is the design's THIN state: a handful of active
  // hours drawn at full strength rather than split into quartiles, and hours the transcripts no
  // longer held left out of the grid with one sentence saying so (recappage.js, FEW_HOURS and
  // hoursNote). It is a layout only a short week produces, and the fixture above cannot be short
  // and long at once
  'recap-thin': {
    file: 'measure-recap-thin', letter: 'thin', measure: true, still: true,
    width: 900, bg: { light: '#ffffff', dark: '#1f1f1f' }
  },
  // ...and a letter 1.53 wrote, which every reader who updates has on their machine and which is
  // never rewritten. It has no hours, so it is drawn with the day columns it stored and with no
  // dollar switch (recappage.js, dayCols)
  'recap-v1': {
    file: 'measure-recap-v1', letter: 'v1', measure: true, still: true,
    width: 900, bg: { light: '#ffffff', dark: '#1f1f1f' }
  },
  // ...and the same week in dollars, as a reader who last left the switch on $ opens it: the tab
  // remembers the unit (letterview.js, vscode.setState), so `state` is what the page is reopened
  // with. The lists re-rank by cost and the local model drops to the bottom with no bar
  'recap-usd': {
    file: 'measure-recap-usd', letter: true, measure: true, still: true, state: { unit: 'usd' },
    width: 900, bg: { light: '#ffffff', dark: '#1f1f1f' }
  }
};

// One `data` message, the shape push() sends. Every number in it is made up, which is why the two
// shots that use it are measuring shots: what is being read off them is geometry, and geometry does
// not care whose tokens they are. The readings are chosen to put the panel in its ordinary state
// (nothing at a threshold, no warning bar), and --pct moves the session to reach the other three
// mascot states.
// `session: false` is the account the panel could not be measured in before: an authenticated Ultra
// has no five-hour limit, so the host pushes five_hour: null for ever and half of the Usage tab is
// drawn from a reading that is not there. This harness always filled it, so that half had no way of
// being seen at all (docs/header-fold-spec.md, 7-2).
// `stale: true` is the other state that cannot otherwise be reached here: the usage endpoint has
// not answered in a while (a 429, an expired token, a sign-out), which is the only condition that
// puts the freshness row on the screen. Without it the row is never measurable, since every
// reading this file invents is stamped "now".
// What the host's own push carries about the shop, built by the module that builds it there: the
// reader's stored choice read against what they own, in one place (shop.js, wornSlots)
function shopPush(owned, pref) {
  const shop = require(path.join(ROOT, 'shop.js'));
  // THE WHOLE BLOCK, BUILT BY THE MODULE THAT BUILDS IT IN THE HOST (shop.js, push). It used to be
  // assembled field by field here -- the worn scenes, the pool, the theme -- and that is exactly
  // how it came to be missing one: the third shelf added `npcLocked` (which of the appearances are
  // sold) and this harness went on sending a push without it, so every cell in the
  // picker drew as free. A list of refusals that is absent looks identical to a list that refuses
  // nothing, so nothing on screen could say it had gone. Asking the module is the fix and the
  // guard: a field added there arrives here the day it lands.
  const rec = shop.clean({
    by: 'a1b2c3d4e5f60718',
    owned: (owned || []).reduce((o, k) => Object.assign(o, { [shop.slotOf(k)]: 1 }), {}),
    moves: (owned || []).length,
    spent: (owned || []).reduce((n, k) => n + shop.itemOf(k).price, 0)
  });
  return shop.push(rec, pref || {});
}
function usageData({ pct, weekly, warn, session, stale, quiet, bought, worn, shop, hide, snow, wall, recap }) {
  const now = Date.now(), sec = Math.floor(now / 1000);
  const agents = [
    { name: 'code-reviewer', model: 'opus', description: 'Reviews a change.' },
    { name: 'test-runner', model: 'sonnet', description: 'Runs the suite.' },
    { name: 'designer', model: 'opus', description: 'Draws the screen.' },
    { name: 'librarian', model: 'haiku', description: 'Finds things.' },
    { name: 'Explore', model: 'inherit', description: 'Built in.', builtin: true },
    { name: 'Plan', model: 'inherit', description: 'Built in.', builtin: true },
    { name: 'general-purpose', model: 'inherit', description: 'Built in.', builtin: true }
  ];
  const xp = {};
  agents.forEach((a, i) => { xp[a.name] = { xp: 40 + i * 25, level: 1 + (i % 3), runs: 3 + i, tokens: 120000 * (i + 1), ms: 90000 * (i + 1) }; });
  return {
    fh: session === false ? null : { used_percentage: pct, resets_at: sec + 2 * 3600 + 55 * 60 },
    sd: { used_percentage: weekly, resets_at: sec + 3 * 86400 },
    // today's first message, which is what the Active tile falls back to without a window. Four
    // hours and twelve minutes before the last one, so the tile has a span to print
    firstT: now - (4 * 3600 + 12 * 60) * 1000,
    // THE SECOND MASCOT AXIS reads this stamp and nothing else: 90 seconds ago is inside the
    // threshold, so the ordinary capture is the busy column (webview.js, QUIET_MS). --quiet pushes
    // it ten minutes back, which is the only way the float drawing can be measured at all
    last: { t: now - (quiet ? 10 * 60 : 90) * 1000, input: 42000, output: 1200, cache_creation: 0, cache_read: 310000 },
    fable: { used_percentage: 12, resets_at: sec + 3 * 86400 },
    ctx: { used_percentage: 38, window: 200000 },
    usageLoading: false, signedIn: true,
    today: { input: 812000, output: 54000, cache_creation: 120000, cache_read: 9900000 },
    // 18 minutes with --stale, which is past the five the panel calls old (webview.js,
    // STALE_AFTER_MS), and a fresh answer otherwise
    count: 143, refreshedAt: now, usageAt: stale ? now - 18 * 60 * 1000 : now, avg: 74000,
    // --warn puts the burn-rate bubble on screen (webview.js wants a peak 2.5x the average over at
    // least four requests). It is off by default because the ordinary panel has no warning on it,
    // and it is reachable because the bubble hangs over the mascot and the mascot's box changed
    peak: warn ? { total: 420000, t: now - 120000, prompt: 'a long paste' } : null,
    agents, xp,
    agentActivity: {
      instances: [{ key: 'toolu_a', agent: 'test-runner', state: 'active', since: now - 42000, desc: 'Run the suite.' }],
      stats: {}, scope: { all: false, calls: 6, matched: 6, verdict: 'matched' }
    },
    // THE FORECAST LINE UNDER THE WEEKLY BAR (forecast.js). Off by default, because the ordinary
    // panel has no wall to announce and the line is not drawn at all when there is none. It is an
    // invention flag for the same reason --pct is: the hours in it are typed by whoever ran the
    // command, and the only reason the flag exists is that the sentence had to be measured in its
    // box rather than counted in a comment. `--wall 69` draws the figure a real series produced.
    //
    // ONLY THE HOURS ARE TYPED. The ratio on the second row is divided out of the weekly reset
    // THIS SAME FIXTURE carries (three days, `sd` above), and both rows are formatted by the
    // product's own functions. The two strings used to be spelled out again here, which is how
    // this comment came to claim a seat width that the product had not had since 1.32.0
    wall: wall == null ? null : (() => {
      // `--wall <hours>[,<hours of window left>][,frozen]`. The window defaults to this fixture's
      // own three days. The other two exist because the WORST case is what the seat has to be
      // measured against and it was not reachable: the ratio runs to three digits (a point left at
      // the slowest believable pace is a wall six hours out inside a week), and the frozen form
      // carries "was " in front of it, so `--wall 1,697,frozen` is the longest line this can draw
      const parts = String(wall).split(',');
      const h = Number(parts[0]);
      const leftH = parts[1] ? Number(parts[1]) : 3 * 24;
      const frozen = parts.indexOf('frozen') >= 0;
      const ms = h * 3600 * 1000;
      const over = forecast.overBy(leftH * 3600 * 1000, ms);
      // AND IT MAY NOT DRAW WHAT THE PRODUCT REFUSES. A wall at or past the reset is not a wall
      // (forecast.js: `at >= resetMs` and there is no sentence at all), so a ratio of 1 or less is
      // a picture of a state that cannot occur. This also catches `--wall abc`, which used to draw
      // "wall ~NaNd" rather than say anything
      if (!over || !(Number(over) > 1)) {
        throw new Error('--wall ' + wall + ': ' + h + 'h out with ' + leftH + 'h of window left is not a wall, '
          + 'because the window reopens first and the product draws no line. Try --wall ' + (Number(h) || 1) + ','
          + Math.ceil((Number(h) || 1) * 2));
      }
      const near = 'wall ' + forecast.approx(ms);
      const pace = (frozen ? 'was ' : '') + over + '× too fast';
      return { win: 'weekly', hours: h, frozen, near, pace, bar: 'wk ' + near, text: 'wk ' + near + ' · ' + pace };
    })(),
    nicknames: {}, roles: {}, appearance: {}, hidden: {}, favGames: [],
    // WHAT THE SHOP HAS SOLD AND WHICH CRAB IS IN WHICH SCENE. A push carries this whether the
    // shop has ever been opened or not (extension.js), and every drawing but one is chosen by it.
    // --worn reaches a scene with more than one FREE drawing in it (the burning one, which holds
    // the floating Claude too), which cannot be measured any other way, because the drawing it
    // falls back to is the one that was always there.
    // --bought buys the fish-bun Claude (1.60.0), the one drawing a scene sells, which is the only
    // way to reach it here: a bought drawing is worn when nothing is chosen (shop.js, wornSlots),
    // so buying is all it takes and no choice is stored. Add --quiet to see it in the mascot box.
    // The flag bought the sleeping Claude until 1.58.2 withdrew that one from everybody.
    // --panel-theme buys the theme and chooses it, which is the only way to reach a repainted
    // card here: the free theme wins every other way, the same as a scene's fallback does.
    //
    // THE CATALOG KEY, NOT THE SLOT. `shopPush` buys by KEY and reads the price off `itemOf`
    // (shop.js), and a theme's key is its bare id: `itemOf('theme:space')` is null and the `.price`
    // behind it threw, so --panel-theme threw on every theme in the register. The `owned` map it
    // builds was never wrong, because `slotOf('space')` answers `theme:space` either way, which is
    // why this only ever showed up as a crash and never as a mis-drawn card.
    shop: shop || shopPush((bought ? ['fishbun'] : []).concat(PANEL_THEME ? [PANEL_THEME] : []),
      Object.assign(PANEL_THEME ? { theme: PANEL_THEME } : {}, worn || {})),
    credits: { balance: 1240, today: 86, frac: 3, perCredit: 10000, counting: false },
    // the weather as the host sends it, and only when it is asked for: a push with no `snow` on it
    // leaves the panel exactly as a push from an older host does (webview.js, applySnow)
    snow: snow ? { on: true } : undefined,
    // HOW MANY WEEKLY LETTERS ARE IN THE RECORD, AND HOW MANY ARE UNREAD (extension.js, which reads
    // recap.counts). Two numbers on every push, and the only two the panel has about the weeks that
    // are over. They draw two things and this harness drew NEITHER of them until 2026-12-07,
    // because the field was simply absent: the header's envelope (webview.js, renderBubble -- the
    // bubble is left untouched at n of 0, becomes a heart at n with nothing unread, and an envelope
    // with a pop when one is waiting) and the row at the foot of the weekly sheet (renderWeekly,
    // #wkLetter, the only entrance to a letter once the bubble has gone back to a heart).
    // ZERO IS THE DEFAULT AND THAT IS A DECISION. It is a fresh install's first seven days, the one
    // state in which neither mark exists, and it is what every shot in this file was already
    // drawing -- so the default changes no picture, and the states that DO draw something are
    // reached by a shot asking for them (weekly-letter below). The other way round would have put
    // an envelope on the header of every measuring shot and made the ordinary panel the odd one.
    recap: { n: (recap && recap.n) || 0, unread: (recap && recap.unread) || 0 },
    // THE USAGE TAB'S TWO CHARTS, composed by the product's own usagebars.js from an invented day
    // (fixtureBars below). Invented like every other figure in this push, which is why only the
    // live shots may go to media/; the composition, the formats and the heights are the product's
    bars: usagebars.compose(fixtureBars(now)),
    cfg: { statusBar: 'session+weekly', panelHidden: hide || [], burnRate: true }
  };
}

// AN INVENTED DAY FOR THE CHARTS: work from 09:00 with a lunch dip and a busy afternoon, scaled so
// the day adds up to this push's own `today` (10.886M, above), at a cache-heavy
// $0.6 a million. Six earlier days around it. The hour now is the one being drawn as running.
function fixtureBars(now) {
  const shape = [0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 6, 8, 2, 5, 9, 10, 7, 4, 2, 0, 0, 3, 1, 0];
  const dayT = 10886000, per = dayT / shape.reduce((a, b) => a + b, 0), usd = 0.6 / 1e6;
  const hours = shape.map((w) => ({ t: Math.round(w * per), c: Math.round(w * per) * usd }));
  hours[15].t += dayT - hours.reduce((a, e) => a + e.t, 0);
  const past = [8.2e6, 0, 14.1e6, 6.5e6, 11.9e6, 3.1e6];
  const days = past.concat([dayT]).map((t, i) => {
    const d = new Date(now); d.setDate(d.getDate() - 6 + i);
    const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    return { day: key, t, c: t * usd };
  });
  // the hover card's split: most of it Opus, a share Sonnet, as one machine's mix might be
  const split = (e) => {
    const o = Math.round(e.t * 0.85);
    e.m = e.t ? { 'Opus 5.5': { t: o, c: o * usd, local: false }, 'Sonnet 4': { t: e.t - o, c: (e.t - o) * usd / 2, local: false } } : {};
    return e;
  };
  hours.forEach(split); days.forEach(split);
  return { at: now, hour: 15, minute: 0, hours, days };
}

// One shot's `usage` block and the flags that override it, as the push and the line printed
// beside it. IT IS A FUNCTION BECAUSE TWO BRANCHES NEED IT: the plain Usage-tab shots, and the
// weekly sheet, which is drawn over a panel and reads that panel's last push for the one thing on
// it the sheet's own message does not carry (the letter count; see `recap` above).
function usagePush(shot, f) {
  // --worn burn=float: which drawing is in which scene, as the reader's own
  // stored choice. Unknown scenes and drawings are dropped by shop.js, not here
  const worn = String(f.worn || '').split(',').filter(Boolean).reduce((o, pair) => {
    const [k, v] = pair.split('=');
    if (k && v) o[k.trim()] = v.trim();
    return o;
  }, {});
  // --hide weekly,tiles: THE READER'S OWN HIDDEN LIST, which no other flag can reach. Every
  // one of these switches takes a BOX off the Usage tab, and a box that is gone is the one
  // thing a stylesheet written against the boxes that are there cannot be checked against.
  // 1.47.0 shipped a defect on exactly such a screen (2026-12-03, reported off a real install)
  // and this harness had no way to draw it.
  // --snow: DECEMBER FORCED ON. The host only ever sends the weather in December, so eleven
  // months of the year the falling snow is unreachable here and cannot be shot at all.
  const hide = String(f.hide || '').split(',').map((s) => s.trim()).filter(Boolean);
  const want = Object.assign({ warn: !!f.warn, session: !f['no-session'], stale: !!f.stale, quiet: !!f.quiet, bought: !!f.bought, worn, hide, snow: !!f.snow, wall: f.wall != null ? f.wall : null }, shot.usage, f.pct != null ? { pct: Number(f.pct) } : null);
  const r = want.recap || {};
  return {
    data: usageData(want),
    note: (want.session === false ? 'no 5h limit on this account' : 'session ' + want.pct + '%')
      + ', weekly ' + want.weekly + '%' + (want.warn ? ', burn-rate warning' : '')
      + (want.stale ? ', usage 18m old' : '') + (want.quiet ? ', last reply 10m ago' : '')
      + (want.bought ? ', the fish-bun Claude bought' : '')
      + (hide.length ? ', hidden: ' + hide.join('+') : '')
      + (want.snow ? ', December, snow falling' : '')
      + (want.wall != null ? ', the forecast line at ' + String(want.wall).split(',')[0] + 'h' : '')
      // the letter count is printed whichever way it falls, because "no letter yet" is a state of
      // this panel and not a missing field: a report that only mentioned it when it was non-zero
      // would read exactly like the harness that never sent it at all
      + ', letters ' + (r.n || 0) + (r.n ? ' (' + (r.unread || 0) + ' unread)' : '')
      + ' (invented readings)'
  };
}

// ---------------------------------------------------------------------------------------------
// the weekly report: the real builder, over transcripts this file writes
//
// weekly.report() scans ~/.claude and stamps os.hostname() and os.userInfo().username onto the
// result. Both of those are the person using the machine, and this picture goes on a public
// listing, so the scan is pointed at a temporary directory of synthetic sessions and the two
// personal fields are replaced. Everything between those two ends is the shipped code: the same
// parser, the same model prices, the same ranking, the same per-day split.
// ---------------------------------------------------------------------------------------------

function writeTranscripts(dir, now) {
  const rand = rng(20261113);
  const line = (id, req, t, model, cwd, v) => JSON.stringify({
    type: 'assistant', requestId: req, timestamp: new Date(t).toISOString(), cwd,
    message: { id, model, usage: { input_tokens: v[0], output_tokens: v[1], cache_creation_input_tokens: v[2], cache_read_input_tokens: v[3] } }
  });
  const ask = (t, cwd, text) => JSON.stringify({
    type: 'user', timestamp: new Date(t).toISOString(), cwd, message: { role: 'user', content: text }
  });
  // three projects with names that are obviously not anybody's, and a day shape that rises into
  // midweek and falls off: a flat chart says nothing about what the chart is for
  const projects = [
    { slug: '-work-orchard', cwd: '/work/orchard', weight: 1.0, titles: ['rewrite the import step', 'why does the queue stall'] },
    { slug: '-work-lantern', cwd: '/work/lantern', weight: 0.55, titles: ['settings sheet layout'] },
    { slug: '-work-sandbar', cwd: '/work/sandbar', weight: 0.25, titles: ['bump the parser'] }
  ];
  const shape = [0.45, 0.8, 1.0, 0.9, 0.6, 0.2, 0.35];
  let req = 0;
  for (const p of projects) {
    const proj = path.join(dir, p.slug);
    fs.mkdirSync(path.join(proj, 'sess-a', 'subagents'), { recursive: true });
    const main = [];
    p.titles.forEach((title, k) => {
      const t0 = now - (6 - k) * DAY + 10 * HOUR;
      main.push(ask(t0, p.cwd, title));
    });
    for (let d = 6; d >= 0; d--) {
      const scale = shape[6 - d] * p.weight;
      for (let k = 0; k < 3; k++) {
        const t = now - d * DAY - new Date(now).getHours() * HOUR + (9 + k * 4) * HOUR;
        if (t > now) continue;
        const model = rand() < 0.62 ? 'claude-opus-5-5' : 'claude-sonnet-5-5';
        req += 1;
        main.push(line('m' + req, 'r' + req, t, model, p.cwd, [
          Math.round(scale * (9000 + rand() * 14000)),
          Math.round(scale * (900 + rand() * 2200)),
          Math.round(scale * (4000 + rand() * 9000)),
          Math.round(scale * (120000 + rand() * 260000))
        ]));
      }
    }
    fs.writeFileSync(path.join(proj, 'sess-a.jsonl'), main.join('\n') + '\n');
    // one subagent stream, so the per-day bars split into main and subagents the way they do in
    // real use and the legend under the chart has something to point at
    const sub = [];
    for (let d = 5; d >= 1; d--) {
      const t = now - d * DAY + 14 * HOUR;
      req += 1;
      sub.push(line('s' + req, 'sr' + req, t, 'claude-sonnet-5-5', p.cwd, [
        Math.round(p.weight * (3000 + rand() * 5000)),
        Math.round(p.weight * (400 + rand() * 900)),
        Math.round(p.weight * (1500 + rand() * 3000)),
        Math.round(p.weight * (40000 + rand() * 90000))
      ]));
    }
    fs.writeFileSync(path.join(proj, 'sess-a', 'subagents', 'agent-impl.jsonl'), sub.join('\n') + '\n');
    fs.writeFileSync(path.join(proj, 'sess-a', 'subagents', 'agent-impl.meta.json'), JSON.stringify({ agentType: 'implementer' }));
  }
}

async function buildWeekly() {
  const weekly = require(path.join(ROOT, 'weekly.js'));
  const team = require(path.join(ROOT, 'team.js'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cuc-shoot-'));
  const now = Date.now();
  try {
    writeTranscripts(dir, now);
    weekly.setProjectsDir(dir);
    // windowStartOf steps back seven days from the reset, so this puts the window's first hour at
    // 02:00 six days ago: every synthetic session below falls inside it and no column is empty
    const midnight = new Date(now); midnight.setHours(0, 0, 0, 0);
    const resetsAt = Math.floor((midnight.getTime() + DAY + 2 * HOUR) / 1000);
    const r = await weekly.report({ used_percentage: 41, resets_at: resetsAt }, now, 'max_20x');
    // the only two fields that carry the real person
    r.host = 'studio-mini';
    r.user = 'dev';
    // two PCs, split by the shipped splitter. The names are made up and the second PC's spend is
    // this one's scaled, so the bar has two pieces that add to the account total
    const mine = r.plan.windowCost;
    const summary = {
      account_pct: r.plan.pct,
      pcs: [
        { pc_id: 'me', name: 'studio-mini', cost: mine, tokens: r.total.input + r.total.output + r.total.cache_creation + r.total.cache_read },
        { pc_id: 'other', name: 'bench-tower', cost: mine * 0.58, tokens: Math.round((r.total.input + r.total.output) * 0.58) }
      ]
    };
    r.team = team.split(summary, 'me', r.plan.rate, r.plan.pct);
    r.teamCfg = { on: true, account: 'demo' };
    return r;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------------------------------------
// this machine's own readings
// ---------------------------------------------------------------------------------------------
// The reader runs on its own (see the call site for why it is a child process and not a call), and
// what comes back is the `data` message the product's own push() built.
//
// THE ONE THING IT SAYS OUT LOUD. The panel used to print how old its limit reading was and does
// not any more: the reader asked for "Usage 9m ago" to go, twice, and it went (webview.js,
// renderFreshness). So an old reading now draws exactly like a current one, which is fine in use --
// a push arrives every ten seconds -- and is not fine in a picture that will sit on a listing for
// months. There is nothing on screen to say the figure is stale, so the only place it can be said
// is here. It is a warning and not a refusal: an old reading is still a reading, and five minutes
// is the extension's own word for "too old to sit on" (its two opportunistic refreshes throttle on
// exactly that number).
const STALE_READING_MS = 5 * 60 * 1000;
// ONE RUN, ONE READING. Both live shots in one command would otherwise boot the reader twice and
// come back with two readings taken seconds apart, so the strict picture and the measuring one
// would disagree about the same machine at what is supposed to be the same moment.
// WHICH FOLDER THE WINDOW HAS OPEN, for the shots that are a picture of a folder's crew. Walked
// up from this checkout rather than written down: a path typed into a tool that ships to a public
// mirror is one machine's path, and it would be wrong on every other. `.claude/agents` is the
// thing being looked for because it is the thing the panel reads.
function folderWithAgents(start) {
  let dir = path.resolve(start || ROOT);
  for (;;) {
    if (fs.existsSync(path.join(dir, '.claude', 'agents'))) return dir;
    const up = path.dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

// ONE RUN, ONE READING PER FOLDER. Two shots of the same folder share a reading, so a pair taken
// in one command cannot disagree about the same moment; two shots of different folders are two
// different screens and get one reading each.
const LIVE_CACHE = new Map();
function liveReading(stateDb, folder) {
  const key = folder || '';
  if (LIVE_CACHE.has(key)) return LIVE_CACHE.get(key);
  const args = [path.join(HERE, 'live-readings.cjs'), '--json'];
  if (stateDb) args.push('--state-db', String(stateDb));
  if (folder) args.push('--folder', String(folder));
  let out;
  try {
    // stderr straight to the console: when the reader refuses, its sentence is the whole point
    out = execFileSync(process.execPath, args,
      { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'inherit'] });
  } catch (e) {
    throw new Error('the readings could not be taken, so nothing was shot (see above)');
  }
  let r;
  // a truncated answer is a different fault from a refusal and says so: the reader writes one
  // JSON object and nothing else, so anything unparseable means it did not all arrive
  try { r = JSON.parse(out); }
  catch (e) {
    throw new Error('the reading came back incomplete (' + out.length + ' bytes, not valid JSON), '
      + 'so nothing was shot');
  }
  if (r.meta && r.meta.ageMs > STALE_READING_MS) {
    const mins = Math.round(r.meta.ageMs / 60000);
    console.log('NOTE: the stored limit reading is ' + mins + ' minutes old, and the panel no longer');
    console.log('      prints how old a reading is, so this picture will show it as if it were now.');
    console.log('      Focus the VS Code window with the panel open, wait for it to refresh, reshoot.');
  }
  LIVE_CACHE.set(key, r.data);
  return r.data;
}

// ---------------------------------------------------------------------------------------------
// the page
// ---------------------------------------------------------------------------------------------

// A seeded round id/seed pair makes the same picture every time; searching for one that passes the
// shot's `pick` makes it an ORDINARY picture. Caps out rather than looping forever, and says so.
function playUntil(id, shot, balance) {
  let out = null, tried = 0;
  for (let seed = 1; seed <= 400; seed++) {
    tried = seed;
    const r = playGame(id, shot.script, { balance, seed });
    const st = r.last && r.last.state;
    if (st && (!shot.pick || shot.pick(st))) { out = Object.assign(r, { seed }); break; }
  }
  if (!out) throw new Error(id + ': no seed in ' + tried + ' gave a round this shot would show');
  return out;
}

// THE PROBE'S OWN FUNCTIONS, AS ONE STRING, because there are two pages to measure now and only
// one probe grammar. The sidebar's page (renderPage) and the weekly letter's (renderLetterPage) are
// different documents with different boots, and a selector that answered one thing on one of them
// and another on the other would make every figure in a report ambiguous about which page it came
// off. Injected into both boots after each has defined its own PROBE list.
const PROBE_JS = `
  // how many LINES a flex row wrapped into, by grouping its children on vertical overlap. The
  // question "is the amount row two lines or three" is not answerable from the stylesheet
  function lines(box) {
    var ks = [].slice.call(box.children).map(function (c) { var r = c.getBoundingClientRect(); return [r.top, r.bottom]; });
    var rows = [];
    ks.forEach(function (k) {
      for (var i = 0; i < rows.length; i++) if (k[0] < rows[i][1] && k[1] > rows[i][0]) {
        rows[i][0] = Math.min(rows[i][0], k[0]); rows[i][1] = Math.max(rows[i][1], k[1]); return;
      }
      rows.push([k[0], k[1]]);
    });
    return rows.length;
  }
  // Every type size one root RENDERS, and what asks for it. A stylesheet cannot be counted by
  // hand: a rule may be overridden, may never match anything, or may sit in a subtree that is
  // not on screen, and none of those is a size the reader sees.
  function fontsUnder(sel) {
    var root = document.querySelector(sel);
    if (!root) return null;
    var seen = {};
    [root].concat([].slice.call(root.querySelectorAll('*'))).forEach(function (e) {
      if (!e.getClientRects().length) return;      // hidden, or inside something hidden
      var own = [].slice.call(e.childNodes).some(function (n) { return n.nodeType === 3 && n.data.trim(); });
      if (!own) return;                            // a wrapper's size is not on screen
      var k = getComputedStyle(e).fontSize;
      var cls = e.getAttribute && e.getAttribute('class');
      var who = e.id ? '#' + e.id : (cls ? '.' + String(cls).split(/\\s+/)[0] : e.localName);
      if (!seen[k]) seen[k] = [];
      if (seen[k].indexOf(who) < 0) seen[k].push(who);
    });
    return seen;
  }
  function probe() {
    // SETTLED GEOMETRY, not a frame of an animation. The panel's fold runs 450ms of transition and
    // this harness runs under Chrome's virtual clock, where a transition sometimes advances with
    // the clock and sometimes makes no progress at all: measured over four runs of the same
    // command at a 700ms delay, one came back with the ring column still at its full 88x180 and
    // the card 141px taller than its folded height, while the properties that are NOT animated
    // (the meter margins) were already final. Waiting longer does not fix that, because the frames
    // the transition needs may never be produced.
    // So the measurement pins the page's own no-animation class first (styles.js, .notrans, which
    // the product uses for its first paint): transition:none resolves every property to its target
    // at once, which is the value a reader ends up looking at and the only value worth printing.
    try { document.body.classList.add('notrans'); void document.body.offsetWidth; } catch (e) {}
    var out = {};
    PROBE.forEach(function (sel) {
      if (sel.indexOf('fonts:') === 0) { out[sel] = fontsUnder(sel.slice(6)); return; }
      // "ink:<sel>" is the PAINTED size of an object-fit:contain image, which is not its box.
      // Once a picture is given a box of its own (.cr-art), getBoundingClientRect answers with the
      // box for every ratio alike and the drawing's real size on screen becomes invisible to a
      // probe. This is the one question those rows of docs/shop-spec.md are actually asking.
      // "rect:<sel>" is the plain box of an element, in CSS pixels of the page. It is what a
      // PIXEL measurement needs: the contrast of a figure against a theme's landscape cannot be
      // computed from tokens (the landscape is a stack of gradients), so it is read off the
      // rendered PNG, and the crop has to come from the page rather than from a guess
      if (sel.indexOf('rect:') === 0) {
        var re = document.querySelector(sel.slice(5));
        if (!re) { out[sel] = null; return; }
        var rb = re.getBoundingClientRect();
        out[sel] = { w: +rb.width.toFixed(2), h: +rb.height.toFixed(2),
          x: +rb.left.toFixed(2), y: +rb.top.toFixed(2), lines: 1, font: '', color: '',
          clipped: false, text: '' };
        return;
      }
      if (sel.indexOf('ink:') === 0) {
        var im = document.querySelector(sel.slice(4));
        if (!im || !im.naturalWidth) { out[sel] = null; return; }
        var ib = im.getBoundingClientRect(), ar = im.naturalWidth / im.naturalHeight;
        var iw = Math.min(ib.width, ib.height * ar), ih = Math.min(ib.height, ib.width / ar);
        out[sel] = { w: +iw.toFixed(2), h: +ih.toFixed(2), x: +ib.left.toFixed(2), y: +ib.top.toFixed(2),
          lines: 1, font: im.naturalWidth + 'x' + im.naturalHeight, color: '', clipped: false,
          text: 'ratio ' + ar.toFixed(3) + ', box ' + ib.width.toFixed(2) + ' x ' + ib.height.toFixed(2) };
        return;
      }
      var e = document.querySelector(sel);
      if (!e) { out[sel] = null; return; }
      var r = e.getBoundingClientRect(), cs = getComputedStyle(e);
      out[sel] = {
        w: +r.width.toFixed(2), h: +r.height.toFixed(2),
        // page coordinates too: a question like "does this bubble point at that head" is about
        // where two boxes are relative to each other, which a width and a height cannot answer
        x: +r.left.toFixed(2), y: +r.top.toFixed(2),
        lines: e.children.length ? lines(e) : 1,
        font: cs.fontSize + '/' + cs.fontWeight, color: cs.color,
        clipped: e.scrollWidth > e.clientWidth + 1,
        text: (e.textContent || '').trim().slice(0, 60)
      };
    });
    var tag = document.createElement('script');
    tag.type = 'application/json'; tag.id = 'cuc-probe';
    tag.textContent = JSON.stringify(out);
    document.body.appendChild(tag);
  }
`;

function renderPage({ messages, tab, game, door, theme, width, bg, openWeekly, click, probe, tall, plain, still }) {
  const html = require(path.join(ROOT, 'html.js'));
  const registry = require(path.join(ROOT, 'games/registry.js'));
  const themes = require(path.join(ROOT, 'themes/registry.js'));
  const IC = require(path.join(ROOT, 'icons.js'));
  const { buildNpcCatalog } = require(path.join(ROOT, 'sprites.js'));
  const spriteData = require(path.join(ROOT, 'sprite-data.js'));
  const uri = (n) => n;                       // <base> below makes these the repository's own files
  const gameList = registry.view(uri, (k) => IC[k]);
  // The card tables sit a player sprite at the felt (CUC.npc('player')), and it comes out of this
  // catalog. An empty one is not an empty chair, it is a missing piece of the product: the first
  // run of this harness shot a blackjack table with nobody at it. Built by the shipped builder,
  // off the shipped sprite sheet, exactly as extension.js does it.
  // One room, because the Agents tab's header measures itself against the name of the room that is
  // on: with none the picker falls back to the word "Room" and reads 11px narrower than it is in
  // use. The default room and its real name, taken no further: the picker's grid is a sheet and
  // nothing here opens it.
  const npcs = buildNpcCatalog((n) => spriteData[n] || n, path.join(ROOT, 'sprite-bbox.json'));
  const assetsJson = JSON.stringify({
    rooms: { cave: { name: 'Blocky Cave', dark: 'room-minecraft.png', light: 'room-minecraft-light.png', thumb: 'thumb-cave.png', entry: [0.08, 0.72], desk: [0.3, 0.64] } },
    npcs, ui: { crab: 'crab.png', chevron: IC.chevron, tag: IC.tag, games: gameList }
  }).replace(/&/g, '&amp;').replace(/'/g, '&#39;').replace(/</g, '&lt;');
  let page = html.renderHtml({
    csp: '*',
    scriptUri: 'webview.js', crabUri: 'crab-winter.png',
    mascotIdleUri: 'mascot-idle.png', mascotStunnedUri: 'mascot-stunned.png',
    // the activity axis's two drawings and the crossroads' two doors: the page names them all, so
    // leaving one out here measures a box with a broken image in it
    mascotCodingUri: 'mascot-coding.png', mascotFloatUri: 'mascot-float.png',
    mascotBlackholeUri: 'mascot-blackhole.png',
    mascotSnowballUri: 'mascot-snowball.png', mascotDozingUri: 'mascot-dozing.png',
    mascotMerryUri: 'mascot-merry.png', mascotFishbunUri: 'mascot-fishbun.png',
    // the crossroads' doors, the register's own list of them: leaving one out measures a box with
    // a broken image in it, and the register is where a door's picture is named. The shop's door
    // moves since 1.60.0 and this harness asks for reduced motion, so its still is the one painted
    doors: registry.doors(uri), heroShopUri: 'hero-stall.png', heroShopStillUri: 'hero-stall-still.png',
    roomMinecraftUri: 'room-minecraft.png',
    assetsJson, gameList, gameScripts: registry.panels(),
    // THE PANEL THEME ON THE FIRST PAINT, which is what the host sends (extension.js). It is
    // `--panel-theme`'s doing and the free one otherwise, so an unflagged shot is the card as it
    // has always been, which is the state every listing picture is of
    theme: PANEL_THEME, themeVars: themes.artCss((n) => n)
  });
  // the asset catalog the page carries is built above, and the shop's heading glyph travels in it
  // the way the back arrow's does

  // The CSP meta is written for a vscode-webview:// origin and refuses file:// scripts. Dropping it
  // changes nothing a reader sees; it is the one line of the shipped page this harness removes.
  page = page.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '');

  const boot = `
<base href="${pathToFileURL(ROOT + path.sep).href}">${VSCODE_DEFAULTS}
<style>
  /* the page background is the VS Code sidebar's, which the webview does not own: body is
     transparent in styles.js. Sampled off the existing media/*.png so a new capture sits on the
     same colour as the ones already in the README */
  html,body{background:${bg};margin:0;}
  html{-webkit-font-smoothing:antialiased;}
  /* the sidebar, as a real viewport: the transform makes this the containing block for the
     position:fixed sheets, which otherwise resolve against a window this platform will not make
     narrower than about 500px */
  #shot-vp{position:relative;width:${width}px;min-height:${tall ? 1000 : 1}px;transform:translateZ(0);}
</style>
<script>
(function () {
  // The weekly header prints a time with toLocaleTimeString([], ...), which means "whatever locale
  // the viewer has". That is right in the product and undecided in a picture, so the capture picks
  // one: en-US, because the listing is in English. Chrome's --lang does not move this on macOS,
  // where the renderer takes its locale from the system.
  ['toLocaleTimeString', 'toLocaleDateString', 'toLocaleString'].forEach(function (k) {
    var orig = Date.prototype[k];
    Date.prototype[k] = function (loc, opt) { return orig.call(this, loc && loc.length ? loc : 'en-US', opt); };
  });
  // THE SIDEBAR'S WIDTH, as the page asks for it.
  // #shot-vp below is ${width}px wide, but body is as wide as the window, and this platform will
  // not make a Chrome window narrower than about 500px. So without this a 170px capture renders the
  // 500px layout inside a 170px box: every heading squeezed, and body.narrow (which is what decides
  // what gets dropped at that width) never set. Rather than set those classes here, which would be
  // this file guessing at the product's rule, the numbers the rule READS are answered with the width
  // being pretended.
  //
  // THERE ARE TWO OF THEM AND THERE USED TO BE ONE. applyResponsive() read
  // document.body.clientWidth until 1.32.0 and reads window.innerWidth from then on (webview.js,
  // respWidth), so for nineteen releases this patched a number nobody was asking and every --width
  // below 340 silently measured the wide layout. Both are answered now, and the pair is the whole
  // fix: the classes the product then sets are its own, not this file's.
  //
  // IT DOES NOT MOVE THE PUBLISHED PICTURES, which is why it could be fixed in passing. Every shot
  // in media/ is taken at the house width of 351, and 351 and the ~500 the window really is sit on
  // the same side of both thresholds (340 and 232) and both saturate --cr-scale at 1
  // (webview.js, applyResponsive: colW/52 > 1 either way). Checked at 180/200/232/250/339/351.
  var VPW = ${width};
  try {
    Object.defineProperty(window, 'innerWidth', { configurable: true, get: function () { return VPW; } });
  } catch (e) { /* a sealed window means the old behaviour, not a failed capture */ }
  (function () {
    var native = Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth');
    Object.defineProperty(Element.prototype, 'clientWidth', {
      configurable: true,
      get: function () { return this === document.body ? VPW : native.get.call(this); }
    });
  })();
  // The door is which side of the crossroads this view is on, and it is part of the stored view:
  // without it there is no way to shoot either screen behind the coin button, because the tab
  // 'games' on its own is now the crossroads itself (docs/shop-spec.md, section 4-4)
  var STATE = ${JSON.stringify({ tab, game: game || null, door: door || null, lastTab: 'usage' })};
  window.acquireVsCodeApi = function () {
    return {
      getState: function () { return STATE; },
      setState: function (s) { STATE = s; return s; },
      postMessage: function (m) { (window.__posted = window.__posted || []).push(m); }
    };
  };
  var MSGS = ${JSON.stringify(messages)};
  var OPEN_WEEKLY = ${openWeekly ? 'true' : 'false'};
  // always a list, so the page has one shape to drive: one press and three are the same loop
  var CLICK = ${JSON.stringify([].concat(click || []))};
  var PROBE = ${JSON.stringify(probe || null)};
${PROBE_JS}
  window.addEventListener('load', function () {
    // the replies the host would have sent, in the order it would have sent them. A panel tells its
    // own reply from a late one by \`n\`, and the numbers here are the ones the driver answered with
    setTimeout(function () {
      if (OPEN_WEEKLY) window.postMessage({ type: 'openWeekly' }, '*');
      MSGS.forEach(function (m) { window.postMessage(m, '*'); });
      // a depth inside a game is reached the way a player reaches it: by pressing the thing that
      // opens it. Nothing is posted for this, so it runs once the replies above have been drawn.
      // MORE THAN ONE PRESS, because some screens are three deep and no shorter route exists: the
      // appearance picker's gear is display:none until its card is selected (styles.js,
      // .cr-card.selected .cr-gear), so reaching it means selecting, then pressing the gear, then
      // choosing a tab. Each press may rebuild the thing the next one looks for, so they are
      // spaced rather than fired together, and a selector that matches nothing stops the run by
      // name instead of shooting whatever was underneath it.
      // A step may also be a HOVER ("hover:<selector>"), because one screen has no press at all:
      // the crew card opens on mouseover and closes on click (webview.js, _profPool), so clicking
      // the thing that shows it is the one gesture that cannot show it. The event is dispatched
      // rather than faked with a class, so the shot goes through the product's own code path,
      // including its 300ms delay -- which is why the measure below waits 700.
      if (CLICK.length) setTimeout(function next() {
        var step = CLICK.shift();
        var hover = step.indexOf('hover:') === 0;
        var sel = hover ? step.slice(6) : step;
        var el = document.querySelector(sel);
        if (!el) { document.title = 'CUCERR:' + sel; return; }
        if (hover) {
          el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
          el.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }));
        } else el.click();
        if (CLICK.length) setTimeout(next, 80);
      }, 120);
      // the page is as tall as its content; the runner reads this back to size the window
      setTimeout(function () {
        // panels hand the focus to the button a player would press next, which is correct in use
        // and reads as a stuck highlight in a still picture
        try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (e) {}
        if (PROBE) probe();
        var w = document.querySelector('#shot-vp');
        var m = document.querySelector('.wk-sheet:not([hidden]) .wk-card');
        // ...AND ANY OTHER SHEET THAT IS OPEN, for the same reason and with its own margin. A
        // sheet is position:fixed, so it adds nothing to the flow and #shot-vp measures the page
        // UNDERNEATH it: the window would be sized to the roster and the sheet over it cut off at
        // whatever height that came to. The weekly sheet has had this branch since it was shot;
        // the agent sheet needs it the day it is published. 14 is the sheet's own padding
        // (styles.js, .sheet), so the picture keeps the same margin above the card and below it.
        // The weekly selector stays first and keeps its 20: that picture is already in media/.
        var sh = m ? null : document.querySelector('.sheet:not([hidden]) .sheet-card');
        var h = m ? m.getBoundingClientRect().bottom + 20
          : (sh ? sh.getBoundingClientRect().bottom + 14 : w.getBoundingClientRect().height);
        // THE USAGE TAB'S CARD FILLS THE SIDEBAR, and that is a rule of the product rather than an
        // accident: styles.js gives a themed card min-height:calc(100vh - 21px) on body.tab-usage,
        // so in a sidebar the panel reaches the bottom instead of floating in a gap. In a CAPTURE
        // it makes the picture as tall as the window the capture happens to use, and the window is
        // sized from the picture: the first pass runs at 1400 and the card measures 1292, of which
        // 830 is nothing at all. The listing's own dashboard shot would have been a panel with a
        // page of white under it.
        // So on that tab the height is taken from the card's CONTENT: the lowest bottom edge among
        // its laid-out, in-flow children, plus what the card and the wrap put below it. Positioned
        // children are skipped because that is what the theme's layers and the sheets are, and a
        // sheet that is on screen has already been answered by the branch above.
        // NO OTHER SHOT CHANGES. The rule this undoes only exists under body.tab-usage, and so
        // does this: the twelve listing pictures are shot on other tabs and come out byte for byte
        // what they were.
        var card = document.querySelector('body.tab-usage .card');
        if (!m && !sh && card) {
          var cs = getComputedStyle(card), cb = card.getBoundingClientRect(), low = 0;
          [].slice.call(card.children).forEach(function (k) {
            if (!k.getClientRects().length) return;
            var ks = getComputedStyle(k);
            if (ks.position === 'absolute' || ks.position === 'fixed') return;
            low = Math.max(low, k.getBoundingClientRect().bottom);
          });
          if (low) {
            var below = parseFloat(cs.paddingBottom) + parseFloat(cs.borderBottomWidth) + (h - cb.bottom);
            h = Math.min(h, low + below);
          }
        }
        h = Math.ceil(h + 2);
        document.title = 'CUCH:' + h;
        document.documentElement.setAttribute('data-shot-height', String(h));
        // 700, not 400. A --click lands at 180ms (the 60 below plus the 120 above) and the panel's
        // own transitions run 450, so nothing is still until 630. At 400 this measured a box
        // mid-flight: the same fold came out 427 one run and 318 the next
      }, 700);
    }, 60);
  });
})();
</script>`;
  // --plain: THE SCENE WITH THE READINGS TAKEN OFF IT. A theme's contrast cannot be computed
  // from its tokens, because what a figure sits on is a stack of gradients and a drawing; it has
  // to be read off the render. visibility rather than display, so every band stays exactly where
  // it is and a crop taken from the lit page lines up with the same crop taken from this one.
  // The badge goes because it is drawn ON the crab rather than under a figure; the frame STAYS,
  // because the fold button sits on it and that is one of the places the spec measures
  // (docs/panel-themes/spec.md, section 6-2).
  if (plain) {
    page = page.replace('</head>', '<style>'
      + '.head,.tabs,.body,.stats,.warnbar,#uhead{visibility:hidden;}'
      + '.th-badge{display:none;}</style></head>');
  }
  // --still: EVERY CSS TRANSITION AT ITS END STATE, which is what a still picture is of.
  //
  // --force-prefers-reduced-motion stops the page's own animations and does NOT stop a transition,
  // and virtual time does not reliably carry one to its end. Found on 2026-12-01: a shot whose
  // stored tab is not Usage has the webview move the `.active` class after the first paint, and
  // `.tab{transition:color .15s ease}` was caught at its START value, so the chosen tab's word came
  // out in the muted grey while the computed style on the same page said the theme's dark ink. A
  // longer --virtual-time-budget did not fix it; taking the transition away does, because there is
  // then nothing between the class landing and the colour being final.
  // OPT-IN, so the listing captures in media/ are byte for byte what they have always been. It
  // belongs on any shot used to JUDGE a colour.
  if (still) {
    page = page.replace('</head>',
      '<style>*,*::before,*::after{transition:none !important;}</style></head>');
  }
  page = page.replace('<meta charset="utf-8">', '<meta charset="utf-8">' + boot);
  // THE OPENING TAG IS MATCHED AND NOT ASSUMED. It used to be the literal `<body>`, and the day
  // the page started writing an attribute on it (html.js, the panel theme) that replace silently
  // did nothing: no #shot-vp, no height, and the run died two steps later saying the page never
  // reported one. A pattern that keeps whatever is already on the tag cannot do that again
  page = page.replace(/<body([^>]*)>/, (_m, attrs) =>
    '<body' + attrs + (theme === 'light' ? ' class="vscode-light"' : '') + '><div id="shot-vp">')
             .replace('</body>', '</div></body>');
  if (page.indexOf('id="shot-vp"') < 0) throw new Error('the page has no <body> to wrap');
  return page;
}

// ---------------------------------------------------------------------------------------------
// the weekly letter's page, which is a DIFFERENT DOCUMENT
// ---------------------------------------------------------------------------------------------
// letter.js serves an editor TAB and not the sidebar (recap.js writes what is on it), so it has
// its own markup, its own stylesheet and its own client. It is shot the same way everything else
// here is -- the real page, the real script, Chrome, with acquireVsCodeApi stubbed -- and the boot
// below is the small half of renderPage's: there is no stored view to restore, no game to open and
// nothing to press on the way in, so what is left is the locale, the API stub, one message and the
// height.
//
// THE VIEWPORT IS NOT PRETENDED HERE, and that is the one real difference from the page above. The
// sidebar's width is faked because this platform will not make a Chrome window narrower than about
// 500px and the panel's own responsive rule reads window.innerWidth. The letter's one breakpoint is
// a MEDIA QUERY (letterstyles.js, 560px), which the browser answers off the real viewport and no
// script can lie to. So a letter is measured at whatever --width the window really is, and the
// folded layout cannot be shot below about 500px at all. Said rather than worked around: a faked
// innerWidth would move nothing here and would read as though it had.
function renderLetterPage({ message, theme, width, bg, probe, still, state }) {
  const letter = require(path.join(ROOT, 'letter.js'));
  let page = letter.renderLetter({
    csp: '*', scriptUri: 'letterview.js', title: 'Weekly Recap',
    // the same resolution the host makes, from the same flag the sidebar's shots use: --panel-theme
    theme: PANEL_THEME, themeOwned: null
  });
  // the shipped CSP is written for a vscode-webview:// origin and refuses file:// scripts. The one
  // line of the page this harness removes, exactly as above
  page = page.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '');
  const boot = `
<base href="${pathToFileURL(ROOT + path.sep).href}">${VSCODE_DEFAULTS}
<style>
  /* the editor's background, which this page does not own: body is transparent in styles.js and
     what is beside the 840px sheet belongs to the editor theme */
  html,body{background:${bg};margin:0;}
  html{-webkit-font-smoothing:antialiased;}
  /* flow-root, so the sheet's own margins are inside the box whose height is the picture's: they
     collapsed through it and the last 24px of the sheet, its bottom edge, were cut off */
  #shot-vp{position:relative;display:flow-root;}
</style>
<script>
(function () {
  ['toLocaleTimeString', 'toLocaleDateString', 'toLocaleString'].forEach(function (k) {
    var orig = Date.prototype[k];
    Date.prototype[k] = function (loc, opt) { return orig.call(this, loc && loc.length ? loc : 'en-US', opt); };
  });
  window.acquireVsCodeApi = function () {
    return {
      // what the tab remembered (letterview.js keeps the reader's unit here), or nothing
      getState: function () { return ${JSON.stringify(state || {})}; },
      setState: function (s) { return s; },
      postMessage: function (m) { (window.__posted = window.__posted || []).push(m); }
    };
  };
  var MSG = ${JSON.stringify(message)};
  var PROBE = ${JSON.stringify(probe || null)};
${PROBE_JS}
  window.addEventListener('load', function () {
    setTimeout(function () {
      // the one message the host would have sent, which is what the page asked for on load
      window.postMessage(MSG, '*');
      setTimeout(function () {
        if (PROBE) probe();
        var w = document.querySelector('#shot-vp');
        document.title = 'CUCH:' + Math.ceil(w.getBoundingClientRect().height + 2);
      }, 400);
    }, 60);
  });
})();
</script>`;
  if (still) {
    page = page.replace('</head>',
      '<style>*,*::before,*::after{transition:none !important;}</style></head>');
  }
  page = page.replace('<meta charset="utf-8">', '<meta charset="utf-8">' + boot);
  page = page.replace(/<body([^>]*)>/, (_m, attrs) =>
    '<body' + attrs + (theme === 'light' ? ' class="vscode-light"' : '') + '><div id="shot-vp">')
             .replace('</body>', '</div></body>');
  if (page.indexOf('id="shot-vp"') < 0) throw new Error('the letter page has no <body> to wrap');
  return page;
}

// ONE FIXED RECORD, DRAWN THROUGH THE REAL READER. The four letters below are invented (which is
// why the shots that use them are measuring shots and may never write into media/), but the page
// is not assembled here: they are handed to recap.init as the record, and recap.page() produces
// the title, the date range, the row of older dates and, through recappage.js, EVERY FIGURE AND
// SENTENCE. So these shots measure the shipped composer and not a copy of its output, which is the
// same discipline every game shot in this file keeps about its engine.
//
// WHY FOUR. The summary compares with the week before, so one letter cannot produce it; the date
// row is the OTHER letters, so it cannot be seen with fewer than two. Four shows the row as a
// reader with a month of weeks has it.
//
// THE NEWEST IS V2 AND THE OLDER THREE ARE V1, which is the record of every reader who updates to
// 1.54.0: the weeks 1.53 wrote stay as they were written and the next one is written in the new
// shape. `recap-v1` draws the newest as a V1 letter instead, which is the fallback page.
//
// THE NAMES ARE MADE UP ON PURPOSE. A real letter's project rows are the reader's own folder names,
// which is the second reason these shots are fenced off from the listing: a picture of this screen
// taken from a real record would publish somebody's directory tree.
//
// AND MADE UP MEANS CHECKED AGAINST THE FOLDERS NEXT TO THIS ONE, because this file is the one part
// of the fence that goes out either way: the shots stay in tools/.measure/, but tools/ is in the
// subtree that is pushed to the public mirror, so a name invented out of the room it was written in
// ships as source whether or not a picture of it does. One of these was `room-planner`, which is a
// real sibling of this checkout, sitting directly under a comment declaring that none of them are.
const LETTER_WEEKS = [
  // oldest first, one week apart; `end` is where the account's percentage finished
  { from: Date.UTC(2026, 10, 7, 9, 0), end: 58 },
  { from: Date.UTC(2026, 10, 14, 9, 0), end: 71 },
  { from: Date.UTC(2026, 10, 21, 9, 0), end: 75 },
  { from: Date.UTC(2026, 10, 28, 9, 0), end: 64 }
];
// The newest week as V1 wrote it (`recap-v1`). Its day rows sum to the token total above them,
// because they are two readings of one aggregation in a real letter and a picture in which they
// disagree is a picture of a bug nobody has
const LETTER_DAYS = [
  ['2026-11-28', 420000, 300000], ['2026-11-29', 180000, 180000],
  ['2026-11-30', 1250000, 820000], ['2026-12-01', 980000, 610000],
  ['2026-12-02', 1540000, 960000], ['2026-12-03', 1120000, 780000],
  ['2026-12-04', 1310000, 870000], ['2026-12-05', 300000, 240000]
];
// How a working day is shaped, by hour of the day counted from the window's opening hour
// (09:00 UTC). Shares of a busy hour, zero for the hours nobody works
const DAY_SHAPE = [
  0.7, 0.9, 0.4, 0.2, 0.6, 0.8, 0.5, 0.3, 0.1, 0, 0, 0,
  0, 0, 0, 0, 0, 0.5, 0.9, 1, 0.8, 0.4, 0.7, 0.9
];
// one multiplier per day of the week, the second day a quiet one
const DAY_LOAD = [0.9, 0.15, 1.1, 0.9, 1.3, 1.0, 1.2, 0.6];
// Shares of the week's tokens and of its cost, which differ on purpose: the lists are sorted by
// the value shown, and the order changing with the switch is the fix this version is about
const LETTER_PROJECTS = [
  ['usage-crab', 0.34, 0.30], ['ledger-api', 0.19, 0.22], ['atlas-viewer', 0.14, 0.12],
  ['pixel-town', 0.11, 0.13], ['bench-runner', 0.08, 0.07], ['notes', 0.06, 0.07],
  ['kiosk-ui', 0.05, 0.06], ['tide-tables', 0.03, 0.03]
];
// a model with no API price runs on this PC too: it is a token figure and, in dollars, `local`
const LETTER_MODELS = [
  ['claude-opus-5-5', 0.52, 0.71], ['claude-sonnet-4-6', 0.30, 0.24],
  ['claude-haiku-4-5', 0.10, 0.05], ['qwen3:32b', 0.08, 0, true]
];
// [key, token share, cost share, runs]. `main` is the reader's own sessions
const LETTER_AGENTS = [
  ['main', 0.58, 0.62, 23], ['general-purpose', 0.17, 0.15, 41], ['Explore', 0.11, 0.08, 64],
  ['Plan', 0.06, 0.07, 9], ['doc-writer', 0.05, 0.05, 12], ['lint-fixer', 0.03, 0.03, 18]
];
const KIND_COST = [['input', 0.12], ['output', 0.38], ['cache_creation', 0.31], ['cache_read', 0.19]];

// recap.js's money(): dollars to four places, which is what a letter stores
function money4(v) { return Math.round(v * 10000) / 10000; }
// Shares of a whole, rounded, with the last one taking what rounding left over so the parts add up
function split(total, shares, round) {
  let left = total;
  return shares.map((f, i) => {
    const v = i === shares.length - 1 ? round(left) : round(total * f);
    left -= v;
    return v;
  });
}

// The newest week hour by hour, as recap.js's build() stores it: tokens and whole cents per hour
// from the window's first whole hour. Deterministic, so every run draws the same grid
function v2Hours(thin) {
  const t = new Array(168).fill(0), c = new Array(168).fill(0);
  for (let i = 0; i < 168; i++) {
    const shape = DAY_SHAPE[i % 24] * DAY_LOAD[Math.floor(i / 24) % DAY_LOAD.length];
    // the thin week is five hours on its last day and nothing else
    const on = thin ? (i >= 150 && i < 155) : shape > 0;
    if (!on) continue;
    const jitter = 0.75 + ((i * 37) % 11) / 20;
    t[i] = Math.round((thin ? 60000 : 95000 * shape) * jitter);
    // dollars per million tokens move from hour to hour (cache reads are cheap, output is not),
    // so the dollar grid is not the token grid at another scale
    c[i] = Math.max(1, Math.round(t[i] * (0.4 + ((i * 13) % 7) / 10) / 1e4));
  }
  return { t, c };
}

function v2Letter(w, to, thin) {
  const HOUR = 3600 * 1000;
  const hours = v2Hours(thin);
  const T = hours.t.reduce((s, v) => s + v, 0);
  const cost = money4(hours.c.reduce((s, v) => s + v, 0) / 100);
  const [input, output, cache_creation, cache_read] = split(T, [0.06, 0.045, 0.16, 0.735], Math.round);
  const kcv = split(cost, KIND_COST.map((k) => k[1]), money4);
  const list = (rows) => {
    const tk = split(T, rows.map((r) => r[1]), Math.round);
    const ck = split(cost, rows.map((r) => r[2]), money4);
    return rows.map((r, i) => Object.assign({ n: r[0], t: tk[i], c: r[3] ? 0 : ck[i] }, r[3] ? { l: 1 } : {}));
  };
  const at = (rows) => {
    const tk = split(T, rows.map((r) => r[1]), Math.round);
    const ck = split(cost, rows.map((r) => r[2]), money4);
    return rows.map((r, i) => ({ k: r[0], t: tk[i], c: ck[i], r: r[3] }));
  };
  const firstAt = w.from + 2 * HOUR;
  // THE THIN WEEK WAS WRITTEN FOUR DAYS LATE, which is the one way a recap loses hours: the editor
  // was not opened until then, and weekly.js reads eight days back, so the window's first three
  // days were past its reach. `since` is worked out the way build() works it
  const takenAt = thin ? to + 4 * 24 * HOUR : to + 60000;
  const since = Math.max(w.from, Math.ceil((takenAt - 8 * 24 * HOUR) / HOUR) * HOUR);
  return {
    v: 2, id: to, from: w.from, to, takenAt, read: true,
    end: { p: w.end, at: to - HOUR },
    tokens: { input, output, cache_creation, cache_read },
    req: thin ? 38 : 1605,
    cost,
    hours,
    projects: thin ? [{ n: 'notes', t: T, c: cost }] : list(LETTER_PROJECTS),
    models: thin ? [{ n: 'claude-sonnet-4-6', t: T, c: cost }] : list(LETTER_MODELS),
    agents: thin ? [{ k: 'main', t: T, c: cost, r: 2 }] : at(LETTER_AGENTS),
    kc: { input: kcv[0], output: kcv[1], cache_creation: kcv[2], cache_read: kcv[3] },
    // hours before `since` are not drawn, and the page says why (recappage.js, hoursNote)
    cover: { pts: w.end - 1, firstAt, since },
    tier: 'max_20x'
  };
}

// A week as 1.53 wrote it: a curve of one pair per whole point and a row per day. The newest of
// these (`recap-v1`) carries the full day rows; the older ones are what the summary compares with
function v1Letter(w, to, newest) {
  const DAY_MS = 24 * 3600 * 1000;
  const HOUR = 3600 * 1000;
  const curve = [];
  for (let p = 2; p <= w.end; p++) {
    curve.push([p, w.from + 2 * HOUR + Math.round((p - 2) / (w.end - 2) * 6.6 * DAY_MS)]);
  }
  const days = newest ? LETTER_DAYS.map(([d, t, m]) => ({ d, t, m }))
    : [{ d: '2026-11-21', t: 6150000, m: 4100000 }];
  return {
    v: 1, id: to, from: w.from, to, takenAt: to + 60000, read: true,
    curve, end: { p: curve[curve.length - 1][0], at: curve[curve.length - 1][1] },
    tokens: newest ? { input: 420000, output: 310000, cache_creation: 1120000, cache_read: 5250000 }
      : { input: 380000, output: 270000, cache_creation: 990000, cache_read: 4510000 },
    req: newest ? 1605 : 1480,
    cost: newest ? 4.0218 : 3.6204,
    days,
    projects: newest ? LETTER_PROJECTS.slice(0, 6).map(([n, f, g]) => ({ n, t: Math.round(7100000 * f), c: money4(4.0218 * g) }))
      : [{ n: 'usage-crab', t: 6150000, c: 3.6204 }],
    models: newest ? LETTER_MODELS.slice(0, 3).map(([n, f, g]) => ({ n, t: Math.round(7100000 * f), c: money4(4.0218 * g) }))
      : [{ n: 'claude-opus-5-5', t: 6150000, c: 3.6204 }],
    cover: { pts: curve.length, firstAt: curve[0][1], lastAt: curve[curve.length - 1][1], days: days.length },
    tier: 'max_20x'
  };
}

function letterFixture(kind) {
  const empty = kind === 'empty';
  const recap = require(path.join(ROOT, 'recap.js'));
  const DAY_MS = 24 * 3600 * 1000;
  const letters = LETTER_WEEKS.map((w, i) => {
    const to = w.from + 7 * DAY_MS;
    const newest = i === LETTER_WEEKS.length - 1;
    if (newest && kind !== 'v1') return v2Letter(w, to, kind === 'thin');
    return v1Letter(w, to, newest);
  });
  const record = empty ? [] : letters;
  recap.init({
    letters: { load: () => record, save() {} },
    seen: { load: () => null, save() {} },
    log() {}
  });
  if (empty) {
    // the host's own empty page, with the next reset it would have read off usageCache
    const e = recap.emptyPage(Date.UTC(2026, 11, 12, 9, 0));
    return { message: { type: 'empty', text: e.text }, note: 'no letter in the record: ' + e.text };
  }
  const p = recap.page();
  const v = p.view;
  const when = v.units ? v.units.tok.when : null;
  return {
    // the message extension.js's sendLetter posts, field for field
    message: {
      type: 'letter', id: p.letter.id, range: p.range, nav: p.nav,
      sum: v.sum, units: v.units, blank: v.blank, note: v.note
    },
    note: p.title + ' / ' + p.range + ' / ' + p.nav.length + ' older (invented letters) / v' + p.letter.v
      + ' / ' + v.sum.map((c) => c.v + (c.d ? ' (' + c.d + ')' : '')).join(', ')
      + (when ? ' / ' + when.kind + (when.rows ? ' ' + when.rows.length + ' rows' : ' ' + when.cols.length + ' cols') : '')
      + ' / units ' + (v.units ? Object.keys(v.units).join('+') : 'none')
      + (v.note ? ' / note: ' + JSON.stringify(v.note) : '')
  };
}

// ---------------------------------------------------------------------------------------------
// chrome
// ---------------------------------------------------------------------------------------------
// WHY ONE FLAG IS ALLOWED TO TAKE THE REDUCED-MOTION FORCE AWAY. Every run of this harness is
// launched with the browser's reduced-motion preference forced on, which is what makes a still
// deterministic (the note under this function). December is now movement and nothing else -- the
// settled snow was taken out on 2026-12-03 -- and under that preference the panel draws no snow
// at all, on purpose. So a run that asks for snow and keeps the force is asking for a picture of
// nothing, and --snow hands the motion back for that run only. Every listing shot keeps the force,
// because none of them passes it.
let MOTION = false;
function chrome(args) {
  return execFileSync(CHROME, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
    '--no-default-browser-check', '--disable-extensions',
    ...(MOTION ? [] : ['--force-prefers-reduced-motion']),
    '--lang=en-US',
    '--run-all-compositor-stages-before-draw', ...args
  ], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 90000,
    // THE FIRST PASS IS --dump-dom AND THAT IS THE WHOLE PAGE AS TEXT, stylesheet included. Node's
    // default stdout buffer for a sync child is 1MB and the served <style> passed it, so every run
    // died on `spawnSync ... ENOBUFS` with nothing about the page in the message. It is the size of
    // what this reads rather than a limit worth having, so it is raised far past the page instead
    // of being tuned: a dump that does not fit here is a dump this tool cannot measure at all
    maxBuffer: 64 * 1024 * 1024,
    // toLocaleTimeString in the weekly header follows the process locale, and these PNGs go on an
    // English listing
    env: Object.assign({}, process.env, { LANG: 'en_US.UTF-8', LC_ALL: 'en_US.UTF-8' })
  });
}

// Two passes. The first asks the page how tall it is (the shots differ by hundreds of pixels and a
// fixed window leaves a band of background under the short ones); the second shoots it.
// --force-prefers-reduced-motion is what makes the second pass safe: every panel draws its final
// state in one step under it (docs/game-panels.md, section 6), so there is no pacing to race.
//
// ...EXCEPT FOR A CSS TRANSITION, which it does not stop. That is what `--still` is for and the
// finding behind it is written out beside the injection (renderPage, above). RAISING THIS NUMBER IS
// NOT THE ANSWER TO IT: measured on 2026-12-01, 4000 and 20000 produced the same wrong ink.
const SETTLE_MS = 4000;
function shoot(pagePath, outPath, { width, dpr, profile, probe }) {
  const url = pathToFileURL(pagePath).href;
  const ms = SETTLE_MS;
  const dom = chrome([`--virtual-time-budget=${ms}`, `--user-data-dir=${profile}`,
    `--window-size=${width},1400`, '--dump-dom', url]);
  if (probe) {
    const j = /<script type="application\/json" id="cuc-probe">([\s\S]*?)<\/script>/.exec(dom);
    if (!j) throw new Error('the page never reported its measurements: ' + path.basename(pagePath));
    return { probe: JSON.parse(j[1]) };
  }
  const bad = /<title>CUCERR:([^<]+)<\/title>/.exec(dom);
  if (bad) throw new Error('the shot could not press ' + bad[1] + ': ' + path.basename(pagePath));
  const m = /<title>CUCH:(\d+)<\/title>/.exec(dom);
  if (!m) throw new Error('the page never reported its height: ' + path.basename(pagePath));
  const height = Math.max(120, Number(m[1]));
  chrome([`--virtual-time-budget=${ms}`, `--user-data-dir=${profile}`,
    `--force-device-scale-factor=${dpr}`, `--window-size=${width},${height}`,
    `--screenshot=${outPath}`, url]);
  return { height };
}

// ---------------------------------------------------------------------------------------------
// run
// ---------------------------------------------------------------------------------------------
// A flag that takes no value has to be LISTED here, or it swallows the next argument as its value
// and whatever that was is lost. Every switch belongs in the first line.
const BOOLS = ['keep', 'list', 'warn', 'no-session', 'stale', 'quiet', 'bought', 'help', 'plain', 'still', 'snow'];
function flags(argv) {
  const f = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const k = a.slice(2);
    if (BOOLS.indexOf(k) >= 0) f[k] = true;
    else f[k] = argv[++i];
  }
  return f;
}

// WHY AN UNKNOWN FLAG STOPS THE RUN. `--help` was not a flag, so it was read as a stray argument,
// the run fell through to its default (every listing shot, into media/) and overwrote the six
// PNGs the marketplace README serves off raw.githubusercontent. A subtree push would have shipped
// them. The default run is the destructive one, so it may not be what a typo lands on.
export const KNOWN = BOOLS.concat(['only', 'theme', 'width', 'dpr', 'bg', 'out', 'purse', 'probe', 'pct', 'click', 'worn', 'panel-theme', 'hide', 'state-db', 'folder', 'wall']);

// EVERY FLAG THAT PUTS A FIGURE ON THE SCREEN THAT NOBODY READ OFF THIS MACHINE. A live shot is a
// reading, and a reading with a thumb on it is an invention wearing a reading's name: `--pct 95`
// over a real push would produce media/usage-panel.png with a session percentage chosen by whoever
// typed the command. So the two may not be combined, and the run stops rather than quietly
// ignoring the flag -- a flag that is silently dropped is a flag somebody will keep typing.
// `--purse` is in the list because the credit balance is one of the readings; `--state-db` is NOT,
// because it says which editor's storage to read and invents nothing.
export const INVENTION_FLAGS = ['pct', 'warn', 'no-session', 'stale', 'quiet', 'bought', 'worn',
  'hide', 'purse', 'snow', 'plain', 'panel-theme', 'wall'];
export function inventionsAskedFor(f) {
  return INVENTION_FLAGS.filter((k) => f[k] != null && f[k] !== false);
}

// WHICH FOLDER A RUN WRITES, as one function, because it is the rule that decides what a reader
// can end up looking at. It is here rather than inside main() so that test/shots.test.js can ask
// it the question directly: a guard nothing can interrogate is a guard nobody checks.
//
// media/ is the listing's folder, so only the shots the listing uses default into it. A measuring
// shot writes beside the harness instead: nothing it draws should be able to reach a reader.
// ...AND A FLAG CAN MAKE A LISTING SHOT A MEASURING ONE. `--plain` renders the panel with every
// reading hidden and `--panel-theme` renders it wearing something the reader has to buy: both are
// pictures of a state, and neither is the product's own front page. Without this line
// `node tools/shoot-panels.mjs --plain` overwrites the whole of media/ with panels that have no
// text on them, which is the same rule this file already keeps about invented figures.
// `--snow` is in that list for the same reason and one more: it is the one flag that lets the page
// move (chrome, above), so its shots are not repeatable and the listing's PNGs want to be.
// A LIVE SHOT IS NOT A MEASURING SHOT, which is the whole point of it: its figures are real, so
// media/ is where it belongs. `measure-live` carries `measure` as well and lands with the rest.
export function destination(only, f) {
  const measuring = only.some((id) => SHOTS[id] && SHOTS[id].measure)
    || !!f.plain || !!f['panel-theme'] || !!f.snow;
  const outDir = f.out ? path.resolve(ROOT, f.out) : (measuring ? path.join(HERE, '.measure') : path.join(ROOT, 'media'));
  // ...and the belt to that brace: whatever was asked for, a measuring shot does not land in the
  // listing's folder. `--out media` is the way this would be got round by accident
  const media = path.join(ROOT, 'media');
  const inside = outDir === media || outDir.indexOf(media + path.sep) === 0;
  return { outDir, measuring, intoMedia: { inside, allowed: !(measuring && inside) } };
}
// One measurement, printed. Written once because there are two pages to measure (the sidebar's and
// the weekly letter's) and a report whose columns depend on which page it came off is a report
// nobody can compare across the two
function printProbe(got) {
  for (const [sel, v] of Object.entries(got)) {
    // a fonts: probe answers with a size -> who-asked-for-it map, not one box
    if (sel.startsWith('fonts:')) {
      if (!v) { console.log('   ' + sel + '  not in the page'); continue; }
      const sizes = Object.keys(v).sort((a, b) => parseFloat(b) - parseFloat(a));
      console.log('   ' + sel + '  ' + sizes.length + ' size(s) rendered');
      for (const s of sizes) console.log('      ' + s.padEnd(9) + v[s].join(' '));
      continue;
    }
    console.log('   ' + sel.padEnd(18) + (v ? (v.w + ' x ' + v.h).padEnd(16) + ('at ' + v.x + ',' + v.y).padEnd(18)
      + v.lines + ' line(s)  ' + v.font.padEnd(10) + (v.clipped ? 'CLIPPED  ' : '') + v.text : 'not in the page'));
  }
}

const USAGE = [
  'node tools/shoot-panels.mjs [--only <shot,shot>] [--theme light|dark|both] [--probe <sel,sel>]',
  '',
  '  --only <ids>     just these shots (--list names them). WITHOUT it every listing shot is',
  '                   reshot into media/, which is what the marketplace README serves. The two',
  '                   live shots are NOT in that default: they read this machine, so they are',
  '                   asked for by name (--only usage-live)',
  '  usage-live       the dashboard with THIS MACHINE\'S readings, into media/usage-panel.png.',
  '                   Nothing in it is invented, so none of the flags below may be combined',
  '                   with it, and a missing reading stops the run instead of being filled in',
  '  measure-live     the same reading with nothing required of it, into tools/.measure: the',
  '                   panel as this account really draws it, gaps and all',
  '  --state-db <p>   which editor\'s state database the readings are in (default: the first of',
  '                   Code, Insiders, VSCodium, Cursor that exists)',
  '  --folder <p>     which folder the window has open, for the shots of a folder\'s crew',
  '                   (default: the nearest folder above this checkout with .claude/agents)',
  '  --probe <sels>   measure instead of shooting: no file is written at all. "fonts:<sel>"',
  '                   answers with the type sizes rendered under one root, "ink:<img sel>" with',
  '                   the painted size of a contained image rather than the size of its box',
  '  --no-session     push five_hour: null, the account with no five-hour limit',
  '  --wall <h[,left][,frozen]>  draw the forecast line under the weekly bar: a wall that many',
  '                   hours out, read against a window with `left` hours still to run (default 72,',
  '                   this fixture\'s own weekly reset). "frozen" puts it in the past tense. Refused',
  '                   where the window would reopen first, which the product draws no line for',
  '  --stale          push a usage reading 18 minutes old, which shows the freshness row',
  '  --quiet          push the last reply as ten minutes old, which is the mascot\'s quiet drawing',
  '  --bought         the fish-bun Claude is bought, so the quiet scene wears it (with --quiet)',
  '  --plain          the scene with every reading taken off it, which is how a theme\u2019s',
  '                   contrast is measured: what a figure sits on is a stack of gradients and',
  '                   has to be read off the render rather than computed from tokens',
  '  --panel-theme <id>  a PANEL THEME is bought and worn (themes/<id>). Not --theme, which is',
  '                   light or dark. The card itself is repainted; nothing it says moves',
  '  --worn <s=k,..>  which drawing is in which scene, as a stored choice (burn=float). The only',
  '                   way to reach the second FREE drawing in a scene, since the fallback wins',
  '  --hide <keys>    the reader\'s own hidden list (weekly,fable,context,session,tiles,mascot,',
  '                   credits). A box switched off is a screen no other flag can draw',
  '  --snow           December forced on, so the flakes are falling, and the one flag that lets',
  '                   the page MOVE: snow is movement and the harness otherwise forces the',
  '                   reduced-motion preference, under which the panel draws none. Without it the',
  '                   push carries no weather, which is what the panel sees for eleven months',
  '  --click <sel>    press something once the replies have been drawn, then measure',
  '  --out <dir>      write the PNGs somewhere other than media/',
  '  --still          every CSS transition at its end state. A shot whose tab is not Usage\n'
+ '                   can otherwise catch the tab bar mid-transition and draw the chosen\n'
+ '                   tab in the wrong ink. Use it on any shot you judge a COLOUR from\n'
+ '  --width --dpr --bg --pct --purse --warn --theme --keep --list'
].join('\n');

async function main() {
  const f = flags(process.argv.slice(2));
  if (f.help) { console.log(USAGE); return; }
  const unknown = Object.keys(f).filter((k) => KNOWN.indexOf(k) < 0);
  if (unknown.length) { console.error('unknown flag: --' + unknown.join(' --') + '\n\n' + USAGE); process.exit(2); }
  if (f.list) { console.log(Object.keys(SHOTS).join('\n')); return; }
  if (!CHROME) throw new Error('no Chrome, Chromium or Edge found; this harness shoots with the browser already on the machine');

  const width = Number(f.width || HOUSE.width);
  const dpr = Number(f.dpr || HOUSE.dpr);

  const themes = (f.theme || HOUSE.theme) === 'both' ? ['light', 'dark'] : [f.theme || HOUSE.theme];
  // the measuring shots are reached by name only, and so are the live ones: see SHOTS
  const only = f.only
    ? String(f.only).split(',').map((s) => s.trim())
    : Object.keys(SHOTS).filter((k) => !SHOTS[k].measure && !SHOTS[k].live);
  // A LIVE SHOT AND AN INVENTED FIGURE DO NOT SHARE A RUN. The flag is not ignored and the shot is
  // not quietly dropped: both would leave somebody believing a picture carries something it does
  // not (INVENTION_FLAGS, above, says which flags and why).
  const liveAsked = only.filter((id) => SHOTS[id] && SHOTS[id].live);
  const invented = inventionsAskedFor(f);
  if (liveAsked.length && invented.length) {
    console.log(liveAsked.join(', ') + ' reads this machine, so nothing in it may be made up, but '
      + invented.map((k) => '--' + k).join(' ') + ' would make something up.');
    console.log('Drop the flag, or drop the live shot. (The invented-reading shot is --only usage.)');
    process.exit(1);
  }
  const { outDir, intoMedia } = destination(only, f);
  if (!intoMedia.allowed) {
    console.log('refusing to write a measuring shot into media/: that folder is the marketplace');
    console.log('listing and is not written by this tool except for the shots it ships.');
    process.exit(1);
  }
  const work = path.join(HERE, '.shoot');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cuc-chrome-'));
  const purse = Number(f.purse || HOUSE.purse);
  // --panel-theme, checked against the register rather than taken on trust: a typo would otherwise
  // shoot the plain card and be reported as the theme, which is the one mistake a picture of a
  // theme must not make
  if (f['panel-theme']) {
    const reg = require(path.join(ROOT, 'themes/registry.js'));
    if (!reg.themeOf(String(f['panel-theme']))) {
      console.log('no such panel theme: ' + f['panel-theme'] + '. There are: '
        + reg.THEMES.map((t) => t.id).join(', '));
      process.exit(1);
    }
    PANEL_THEME = String(f['panel-theme']);
  }
  const probeSel = f.probe ? String(f.probe).split(',').map((x) => x.trim()) : null;
  // ...and the snow is the one thing that needs the page to be allowed to move (chrome, above)
  if (f.snow) MOTION = true;

  fs.mkdirSync(work, { recursive: true });
  fs.mkdirSync(outDir, { recursive: true });

  // The register drops a game it cannot load rather than throwing (games/registry.js), so a game
  // being edited in another window costs its own row and not this run. Say so instead of shooting
  // a list with a hole in it and calling it done.
  const problems = require(path.join(ROOT, 'games/registry.js')).PROBLEMS;
  if (problems && problems.length) {
    console.log('NOTE: the register could not list ' + problems.length + ' game(s):');
    for (const p of problems) console.log('  ' + p);
  }

  const made = [];
  for (const id of only) {
    const shot = SHOTS[id];
    if (!shot) { console.log('skip ' + id + ': no such shot (try --list)'); continue; }
    let messages = [], note = '';
    // THE LETTER IS A PAGE OF ITS OWN and leaves this loop early: it is a different document with
    // a different boot (renderLetterPage), so it shares the theme loop and the shoot below and
    // nothing else. Everything the page draws comes out of the real reader (letterFixture)
    if (shot.letter) {
      const fx = letterFixture(shot.letter);
      const lw = f.width ? Number(f.width) : (shot.width || width);
      for (const theme of themes) {
        const page = renderLetterPage({
          message: fx.message, theme, width: lw,
          bg: f.bg || (shot.bg || HOUSE.bg)[theme],
          probe: probeSel, still: !!f.still || !!shot.still, state: shot.state
        });
        const pagePath = path.join(work, shot.file + '-' + theme + '.html');
        fs.writeFileSync(pagePath, page);
        const name = shot.file + (theme === 'dark' ? '-dark' : '') + '.png';
        const r = shoot(pagePath, path.join(outDir, name), { width: lw, dpr, profile, probe: probeSel });
        if (probeSel) {
          console.log('\n-- ' + id + ' / ' + theme + ' / letter ' + lw + ' / ' + fx.note);
          printProbe(r.probe);
          continue;
        }
        made.push({ name, theme, h: r.height, note: fx.note });
        console.log(name.padEnd(26) + ' ' + lw + 'x' + r.height + ' css @' + dpr + 'x  ' + fx.note);
      }
      continue;
    }
    if (shot.weekly) {
      const r = await buildWeekly();
      // ...AND THE PANEL UNDERNEATH IT, when the shot asks for one. The sheet is an overlay of the
      // Usage tab and its foot is drawn from the PUSH and not from this message: `recap` says
      // whether a letter is in the record, and without a push there is none, so the row that is the
      // only way back to a letter was in no picture this harness could take (webview.js,
      // renderWeekly, #wkLetter). THE PUSH GOES FIRST -- renderWeekly reads the last one it was
      // handed, so a sheet built before the push arrived draws the no-letter foot whatever the shot
      // asked for. A shot with no `usage` block is unchanged: it sends the sheet's message alone,
      // which is what media/weekly-details.png was shot with.
      const p = shot.usage ? usagePush(shot, f) : null;
      messages = (p ? [{ type: 'data', data: p.data }] : []).concat([{ type: 'weekly', data: r }]);
      note = r.days.length + ' days, ' + r.team.rows.length + ' PCs, account ' + r.plan.pct + '%'
        + (p ? '\n     ' + p.note : '');
    } else if (shot.live) {
      // THE READING, TAKEN IN A CHILD PROCESS. The reader boots the real extension, and the real
      // extension owns timers: a credit sweep over the whole of ~/.claude three seconds after
      // activation, and a usage loop that reschedules itself. Chrome's two passes take longer than
      // three seconds, so in this process that sweep would be reading a gigabyte of transcripts
      // underneath the render. The child takes its reading and exits, which stops all of it.
      // A shot that is a picture of a folder's crew says so (`folder: true`) and is given one;
      // the dashboard and the appearance sheets are not, and are shot with no folder open.
      let folder = null;
      if (shot.folder) {
        folder = f.folder || folderWithAgents();
        if (!folder) {
          const e = new Error(id + ' is a picture of a folder\'s crew, and no folder with'
            + ' .claude/agents was found above this checkout. Pass --folder <path>.');
          e.refusal = true;
          throw e;
        }
      }
      const data = liveReading(f['state-db'], folder);
      // WHAT IS DELIBERATELY NOT THIS MACHINE'S, and the list is two long:
      //   the cosmetics, because they are a PREFERENCE and not a reading. This account has bought
      //   a panel theme and chosen crabs for its scenes; a listing picture wearing them shows a
      //   panel no fresh install looks like. Every other shot in this file pushes the free ones
      //   and so does this, through the same call.
      data.shop = shopPush([], {});
      //   ...and the sign-in prompt, which is the one thing on this screen that cannot be read off
      //   the disk at all: the token lives in the editor's keychain, which this tool may not open
      //   and does not guess at. The bar it controls is not a reading, it is a sentence addressed
      //   to the person holding the panel ("Sign in for live session & weekly %"), and a listing
      //   picture is addressed to somebody who has not installed it. So it is drawn off, which is
      //   also what the capture this replaces showed. It is the ONLY field here with no source,
      //   and it belongs in any report about this picture.
      data.signedIn = true;
      // ...and a measuring shot may draw a screen with gaps in it; a listing shot may not.
      // WHICH readings are required is the SHOT's question and not this file's: the dashboard
      // needs every figure on it, and a sheet over the roster needs the things that sheet draws
      // (live-readings.cjs, REQUIRED and REQUIRED_AGENTS)
      if (!shot.measure) live.checkRequired(data, shot.needs || 'usage', { agent: shot.agent });
      messages = [{ type: 'data', data }];
      note = live.describe(data) + (shot.folder ? '\n     ' + live.describeCrew(data) : '');
    } else if (shot.usage) {
      const p = usagePush(shot, f);
      messages = [{ type: 'data', data: p.data }];
      note = p.note;
    } else if (shot.market) {
      const m = playMarket(Object.assign({ purse }, shot.market));
      messages = m.sent;
      note = m.note;
    } else if (shot.mine) {
      const m = playMine(Object.assign({ purse }, shot.mine));
      // the data push first, because the swing's speed is the window's own rung (webview.js's
      // driveStep) and a screen with no push on it would be measured with the crab standing still
      // ...AND A SHOT MAY ASK FOR THE QUIET RUNG, which is the one state of this band that cannot
      // be reached by digging: resting is what the WINDOW is doing and not what the mine is, so
      // the only way to it is a reading that is ten minutes old (`mine-rest`, below)
      messages = [{ type: 'data', data: usageData({
        pct: 42, weekly: 61, session: true, quiet: !!f.quiet || !!shot.quiet }) }].concat(m.sent);
      note = m.note + (shot.quiet || f.quiet ? ', and nobody is working: the quiet rung' : '');
    } else if (shot.shop) {
      const s = playShop(Object.assign({ purse }, shot.shop));
      // the data push first (what the shop has sold, and the readings the header needs), then the
      // shop's own reply: the screen asks for itself on entry, and this is that answer
      messages = [{ type: 'data', data: usageData({ pct: 42, weekly: 61, session: true, quiet: !!f.quiet, shop: { owned: s.owned, slots: s.slots, pool: s.pool } }) }].concat(s.sent);
      note = s.note;
    } else {
      const played = playUntil(shot.dir || shot.game, shot, purse);
      messages = played.sent;
      const st = played.last.state;
      note = 'seed ' + played.seed + ', ' + (st.outcome || (st.win && st.win.kind) || st.phase)
        + (st.net != null ? ', net ' + st.net : '');
    }
    for (const theme of themes) {
      const page = renderPage({
        messages, tab: shot.tab, game: shot.game, door: shot.door, theme, width,
        bg: f.bg || HOUSE.bg[theme],
        // --click reaches a state that only a press can reach, and a measuring shot needs it for
        // the same reason a game shot does: "how much does the fold actually fold" is a question
        // about the page AFTER the chevron, and no stylesheet rule answers it
        // --click takes a list too, separated by commas: a shot's own route is written as an
        // array, and the flag has to be able to reach the same depths by hand
        openWeekly: !!shot.weekly,
        click: f.click ? String(f.click).split(',').map((s) => s.trim()).filter(Boolean) : shot.click,
        // A SHEET NEEDS A SIDEBAR TO BE FIXED TO. #shot-vp is the containing block for every
        // position:fixed sheet (the transform on it, above), so with no minimum it is only as tall
        // as the page behind the sheet, and .sheet-card's max-height:100% then clamps the card to
        // that: the first run of the picker came out with the last row of sprites and the Hide
        // button cut off. The weekly sheet has always asked for this; any sheet needs it.
        probe: probeSel, tall: !!shot.weekly || !!shot.tall,
        // ...and a shot may ask for stillness itself, which is what a screen made of animated
        // bars has to do: the flag is for judging a colour by hand, the property is for a shot
        // that cannot be correct without it (SHOTS, `usage-live`)
        plain: !!f.plain, still: !!f.still || !!shot.still
      });
      const pagePath = path.join(work, shot.file + '-' + theme + '.html');
      fs.writeFileSync(pagePath, page);
      const name = shot.file + (theme === 'dark' ? '-dark' : '') + '.png';
      const outPath = path.join(outDir, name);
      const r = shoot(pagePath, outPath, { width, dpr, profile, probe: probeSel });
      if (probeSel) {
        console.log('\n-- ' + id + ' / ' + theme + ' / sidebar ' + width + (note ? ' / ' + note : ''));
        printProbe(r.probe);
        continue;
      }
      made.push({ name, theme, h: r.height, note });
      console.log(name.padEnd(26) + ' ' + width + 'x' + r.height + ' css @' + dpr + 'x  ' + note);
    }
  }

  if (!f.keep) fs.rmSync(work, { recursive: true, force: true });
  fs.rmSync(profile, { recursive: true, force: true });
  console.log('\n' + made.length + ' file(s) in ' + outDir);
}

// KNOWN DIFFERENCES from a capture taken inside VS Code. These are the honest caveats and they go
// in any report about the output:
//  - FONT. styles.js asks for var(--vscode-font-family) first and nothing defines it here, so the
//    stack falls through to -apple-system. VS Code on macOS resolves --vscode-font-family to the
//    same family, so the two agree on this machine; on a machine whose editor font is set to
//    something else they would not.
//  - THEME TOKENS. A real webview also inherits VS Code's own --vscode-* variables. styles.js
//    defines every colour it uses itself and only reads the body theme class, which this sets, so
//    nothing here depends on the missing ones. body.vscode-high-contrast is not shot.
//  - PAGE BACKGROUND. body is transparent in the shipped page and the colour behind it belongs to
//    the editor theme. HOUSE.bg is sampled off the existing media/*.png so the new files match
//    them, which means it matches THAT editor theme and not every reader's.
//  - CSP. The page's Content-Security-Policy meta is removed so file:// scripts load.
//  - EDITOR DEFAULTS. Of the stylesheet VS Code puts in every webview only the img/video rule is
//    mirrored (VSCODE_DEFAULTS); the rest is colours, scrollbars, body margin, padding and font,
//    which styles.js sets itself.
//  - MOTION. Shot under prefers-reduced-motion, which is a state the product really has; every
//    panel is specified to draw its final frame in one step under it.
//  - WEEKLY. Built by the shipped report() over synthetic transcripts in a temp directory. The
//    hostname and username it stamps on are replaced with made-up ones before rendering.

// RUN ONLY WHEN RUN. test/shots.test.js imports this file for the table above, and an import that
// shot every listing picture into media/ would make the test suite the most destructive command in
// the repository. `process.argv[1]` is the script node was given; when that is this file, this is
// the thing being run.
const INVOKED = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (INVOKED) main().catch((e) => {
  console.error(e && e.refusal ? e.message : String((e && e.stack) || e));
  process.exit(1);
});
