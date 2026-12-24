# Adding a game to the casino

> This is the contract. A game that keeps it needs **no change** to `extension.js`, `webview.js`,
> `html.js`, `styles.js` or `games/registry.js`. **A game is a directory and nothing else.**
> Where it sits on the list is a number in its own `meta.js`, so two people can add two games in
> the same minute without either of them touching a line the other is editing.
>
> **That held for the mine too, except once.** A game behind a door of its own (`door`, section 3)
> is a kind of place the page did not have, so the door itself cost one edit each to `html.js`,
> `webview.js`, `styles.js` and the register. **The second one cost none of the three** (the
> market, 1.42.0): the doors are a table in `games/registry.js` and the page is built from it, so
> that move was one line in a meta and one row in that table. `styles.js` did change in the same
> release, but for the crossroads rather than for the market -- a fourth button does not fit one
> row -- and a fifth door costs it nothing either.

The stack is the extension's: **plain JavaScript, no dependencies, no build step.** No TypeScript,
no bundler, no new package. That is deliberate (see the project `CLAUDE.md`) and a change to it is
rejected before the code is read.

---

## 1. What you write

```
blackjack.js            the ENGINE, at the repository root beside the others
games/<id>/meta.js      node side: the list row, the host wiring, the game's CSS
games/<id>/panel.js     webview side: the screen
test/<id>.test.js       the engine's own tests, including the return band
test/webview/games/<id>.js   the screen's own check (section 8)
```

**There is no list to add your suite to either.** `test/run.js` reads `test/` and runs every
`*.test.js` it finds, so a suite is a file and nothing else. The line in `package.json` that used to
name each one is gone, and so is the failure mode it had: ten suites were outside that line at once
and a pay table typo would have shipped.

The engine stays at the **root**, not in `games/<id>/`. The suites address engines there and moving
them doubles every diff for nothing. Everything else lives in your directory.

**There is no list to join.** `games/registry.js` reads this directory: a directory holding a
`meta.js` is a game. Nothing in it names any game, which is the point of it, because an array with
one line per game is one line four writers edit at the same minute and a lost line is a game that
is simply not there with nothing to say why.

`id` is the list row, the stored view and the panel. `key` is the message type on the wire and the
prefix on your element ids. For a new game, make them the same string unless you have a reason.

---

## 2. The engine

The host owns every ruling, and the engine is where a ruling is made. It is a **pure module**: no
`vscode`, no `fs`, no clock, no randomness of its own. A round is a value; a move returns the next
value.

```js
MIN_BET                      // or a cost table, if the game has no bet
OPS                          // ['hit','stand',...]: every move that is not open or deal
newRound({ seed, id, bet })  // -> round. Also newRun / newHand: name it after the thing
act(round, op)               // -> the next round. Never mutates its argument
whyNot(round, op, budget)    // -> null, or the sentence the player is shown
view(round, budget)          // -> what the webview is allowed to see
idleView()                   // -> the same shape with nothing in play
stake(round)                 // optional: what a live round has riding, if a move can grow it
```

### Seeds are the whole game, so they are secrets

- **The host makes the seed, one per round, and it never leaves the host.** `seed` goes into
  `newRound` and stays in the round. The `id` the webview sees is a *separate* random value.
- `view()` may put `seed` in its result **only when `phase === 'done'`.** A seed on a live round is
  the rest of the deck: a webview holding it can read the next card. This has happened (the round
  `id` was the seed once, and the whole deck leaked); the review caught it and the test for it is
  in every engine suite. Do not undo it.
- The same seed must always deal the same round. Everything random comes from
  `cards.js` (`shuffledShoe`, `rollsFrom`) or your own seeded derivation of it, never `Math.random`.

### Phases

A round is in exactly one phase, and there are **two shapes of game**, not one:

```
a round the player plays     your live phase -> done      blackjack, high-low, the wheel
a round born settled         done                         the slots
```

The second shape is not a special case to be worked around. A spin of the slots has nothing to
decide after the press: the deal **is** the round, so `newRound` returns `phase: 'done'` and the
engine's `OPS` is empty. There is no bet phase in either shape; `idleView()` is what the screen
shows before a round exists.

For the first shape, the live phase's name is yours (`player`, `play`, `spin`)
and `table.livePhase` tells the driver which it is. For the second, **leave `livePhase`
out.** Naming `'done'` there would deal exactly one round per window and refuse every deal after it
with "a round is already in progress", forever; the driver refuses that spec at load (`whyNotSpec`)
rather than letting it ship, and the two halves are checked against each other: a live phase with
no `OPS` can never be left, and `OPS` with no live phase can never be played.

`done` is where the money moves, and it may happen exactly once per round.

---

## 3. `games/<id>/meta.js` (node)

```js
'use strict';
const engine = require('../../mygame');

module.exports = {
  id: 'mygame',
  key: 'mg',                      // the message type, and your element prefix
  name: 'My Game',                // the list row
  sub: 'Min bet 10',              // the line under it
  icon: 'cards',                  // a key in icons.js (add one there if nothing fits)
  thumb: 'game-mygame.png',       // 96px art in the repository ROOT (media/** is not published)
  title: 'My Game',               // the panel heading
  hint: 'how the game pays',      // the heading's tooltip: the rules in one line
  panel: 'games/mygame/panel.js',
  cls: 'mg',                      // goes on the panel element next to .inner
  order: 70,                      // WHERE ON THE LIST. See below
  rowTitle: '',                   // optional tooltip on the list row
  door: 'mine',                   // optional: WHICH DOOR, if not the list's. See below
  art: { dig: 'mine-swing.png' }, // optional: your own pictures, by your own names (CUC.art)

  // EITHER a round-based game (games/tables.js drives it)...
  table: {
    key: 'mg', id: 'mygame', engine: engine, minBet: 10,
    livePhase: 'play',            // the phase that means "a round is in progress". LEFT OUT by a
                                  // game born 'done' (the slots): see section 2
    noun: 'round',                // the refusals read "a <noun> is already in progress"
    start: (a, carry) => engine.newRound({ seed: a.seed, id: a.id, bet: a.bet }),
    stakeOf: (st) => st.bet,      // what a LIVE round holds back from the other games
    carryOf: (st) => engine.remaining(st), // optional: what the next round starts from (a shoe)
    opArg: (m) => m.op,           // optional: what whyNot/act are handed (the wheel sends its risk)
    startArg: (m) => ({}),        // optional: what the DEAL chose. See "the deal's selection"
    badStart: (a) => null         // optional: why that selection is refused. See the same section
  },

  // ...OR a game that settles on the press and has no round. See games/market/meta.js
  // createHandler(deps) { return { key, handle(m), held(), onPush?(), setSeeds(fn) }; },

  css: `
  /* only your own selectors. The shared chrome is games/casino.js */
  .mg-thing{color:var(--felt-ink);}
`
};
```

**Prefer `table`.** `createHandler` is for a game whose settlement is genuinely not a round (the
market pays for a coin the instant it is bought and the position is stored), and it then has to keep
every rule in section 6 by hand.

### `order`: where it goes on the list

`order` is a number, and the register sorts on it. **The existing games are spaced by ten**
(blackjack 10, high-low 30, the slots 50, the wheel 70, the claw machine 80, the market 140, the
mine 200), so a game
that belongs
between two of them takes 20 or 60 and nothing is renumbered. The gaps are the nine games removed on
2026-11-13, left open on purpose: a game put back where one was takes the number it had.
A game with no `order` goes after every game that has one. Two
games on the same number are ordered by their `id`, alphabetically, never by the directory: the file
system's order differs between APFS, ext4 and a `.vsix` unpacked by another version, and a list that
is in a different order in every window is a list nobody can learn.

**That is the whole of where a row goes. THE LIST IS FLAT.** There was a `group` field beside
`order` until 1.28.0: an optional heading the row sat under, which the list drew wherever the group
changed down the sorted rows and which was also the button that folded the block away. It is gone,
along with the three rules that hung off it (`order` had to keep a group contiguous or the heading
printed twice; the fold was remembered by the heading's own string; a block the stars emptied drew
no heading). The reasoning is in `docs/game-panels.md`, section 7-2, and the short version is that
five rows whose names and pictures are all different were being told which family they belonged to.

A new game therefore declares no family and inherits none: `order` puts it somewhere, and what says
what it is, is its name and its tile. The one place a row can still differ from the others is the
figure on its right, which is for what MOVED while the panel was shut (section 7-4 of the same
document), and it reads as a figure **because** every other row is shaped identically.

### `door`: which door of the crossroads, if not the list's

The coin button opens a crossroads and the list is one step inside it, behind the **Games** door
(`docs/shop-spec.md`, section 2). A game with no `door` of its own stands behind that one, which is
every game that was here before 2026-11-24.

**A game that names a door gets a door of its own, and no row.** The register holds the doors
(`games/registry.js`'s `DOORS`: an id, a name and a picture each) and builds the crossroads out of
the ones that have something behind them, so a door is DATA the same way `order` is. The shared
files learn the door's name and nothing else: `html.js` draws a button per door and `webview.js`
asks how many games are behind the one that was pressed. **A door with one game behind it IS that
game's screen** (there is no list of one, and the heading's arrow goes back to the crossroads from
it); a door with more opens the list. One game to a side door, because there is one list in the
page: a second meta claiming the same door costs itself its row rather than inventing a screen.

Name a door only for a game the list's own question does not fit. The list asks *what shall I
play*, and the answer to that is a stake laid down and a round that ends. **Two games are not an
answer to it.** The mine (`docs/game-panels.md`, 5-15) wagers nothing and digs whether anybody
opens it or not. The market (1.42.0) is bought once and then owned: a position moves on the clock
while the panel is shut, which is why it was the only row ever allowed a figure on the right.

**A door and the game behind it have to be declared in BOTH places**, and each half is useless
alone. A `door` naming an id that is not in `DOORS` costs the game its row *and* its door -- it is
dropped from the register with a line in `PROBLEMS`, because a game behind a button nobody draws is
a game nobody can reach. A row in `DOORS` with nothing behind it is simply not drawn. Both failures
are quiet on the screen and loud in `test/registry.test.js`, which is where they are meant to land.

**Two edits, and that is the whole of it.** Moving the market out of the list in 1.42.0 was one
line in `games/market/meta.js` and one row in `DOORS`. Nothing in `extension.js`, `webview.js` or
`html.js` was touched for it; the list shrank from five rows to four because those rows are
whichever games stand on `LIST_DOOR`. `styles.js` changed, but for the doors and not for the market:
four buttons do not fit one row, so the crossroads is a grid of two columns (`docs/shop-spec.md`,
2-8). A fifth door costs that file nothing.

### `art`: a picture of your own

A list row's `thumb` is resolved into a webview URI by the host. `art` is the same thing for the
pictures a PANEL draws with, by names you choose: the host resolves each one and your panel reads it
with `CUC.art('<id>', '<name>')`. A panel cannot make a URI itself, and a shared file holding your
game's filename is a shared file that knows your game, so this is the way through.

### What the register does with it

`games/registry.js` reads this directory once, at require time, and from then on it concatenates
`games/casino.js`'s CSS and every game's `css` into the page's stylesheet, builds the list rows,
emits one `<script src>` per `panel`, and builds one handler per game.

What it does when something is wrong matters more than what it does when nothing is:

- a `meta.js` that throws, is missing a field the list needs, names a panel that is not there, or
  carries a table spec the driver cannot run **costs that one game its row.** It does not throw.
  569 installs load this file and a throw here is a sidebar that never draws, usage monitor included
- what dropped out is in `registry.PROBLEMS`, which `extension.js` copies into the output channel at
  activation, and which `test/registry.test.js` asserts is **empty**. That assertion is what keeps
  "it drops quietly" from meaning "nobody finds out"
- a directory with no `meta.js` is not a game and says nothing: a leftover branch copy or a game's
  own assets are simply skipped

### The deal's selection: `startArg` and `badStart`

Some games let the player choose something **before the round exists**: which board, how steep the
prices are, what the bead is dropped through. That choice has to reach `newRound`, and the webview
sends it on the `deal` message. Two hooks carry it, and the shape is `opArg`'s:

```js
// a game where the player picks a board before the round exists
table: {
  key: 'xx', id: 'mygame', engine: engine, minBet: engine.MIN_BET,
  noun: 'drop',
  // read off the deal message, and ONLY the fields you name. The driver writes `seed`, `id` and
  // `bet` over whatever this returns, so nothing off the wire can reach them
  startArg: (m) => ({ risk: m.risk }),
  // ...and why that selection is refused, asked BEFORE anything is staked and before the purse is
  // read. Call the engine's own check where it exports one; the sentence is shown to the player
  badStart: (a) => engine.badRisk(a.risk),
  start: (a) => engine.newRound({ seed: a.seed, id: a.id, bet: a.bet, risk: a.risk }),
  // a board that settles on the press is never live. See the shapes above
  stakeOf: () => 0
}
```

**No game ships `startArg`/`badStart` today.** Every game that chose before the deal went on
2026-11-13, and the pair is kept rather than deleted because the driver still runs it and
`test/registry.test.js` still proves what it does: the selection reaches `start()`, nothing off the
wire can overwrite `seed`, `id` or `bet`, and a refused selection is refused before the purse is read
or a bank key is minted. The example above is therefore written against no file; read it next to the
test.

A choice that travels with a **move** rather than with the deal uses `opArg` instead, which is what
the wheel's risk does. Which of the two a game uses is the engine's decision and not a style choice:
read where the engine takes the field.

| game | what is chosen | how it travels | the check to call first |
|---|---|---|---|
| wheel | `risk`: mild, medium, wild | `opArg` with `spin` | `badRisk()`, inside its own `whyNot` |
| blackjack, high-low, slots | nothing | - | - |

**A game whose move carries a field needs `opArg` spelled out**, and that is easy to miss: the
default is `(m) => m.op`, which hands the engine the bare string and drops the field with it. The
refusal that comes back then names something the message *did* carry, which reads like a bad message
rather than a missing hook. The wheel is the live example and its own header says so: without
`opArg: (m) => ({ op: m.op, risk: m.risk })` the engine is handed `'spin'` and answers "pick a
wheel: mild, medium, wild" for a message that named one. A game that chooses before the deal *and*
on the move needs both hooks.

**A game that exports no check of its own leaves the engine to throw instead, and that path is
handled rather than avoided.** `newRound` raises a `RangeError` whose message is already the
sentence the player should read. The driver catches every
call into an engine for exactly that reason: an uncaught throw leaves the message with **no reply**,
and the panel then sits out its four-second no-reply timeout, which the player reads as a hang. A
caught `RangeError` is passed through as the refusal; anything else is a fault rather than a ruling,
so the player gets one plain sentence and the log gets the detail. Either way the round is left
exactly as it was.

The reply's own `view()` is caught the same way, one layer out, in `extension.js`'s `gameReply()`:
there is no round to refuse by then, so the reply goes out **without `state`**. See section 5.

So `badStart` is not how a bad selection is *caught*; it is how a bad selection is **refused like a
bad bet**, before the purse is read and before a bank key is minted. Write it where the engine gives
you something to call.

### A game that stores something: the ledger

A round lives in memory and a reload voids it, which is why the card games need none of this. A
game whose state is the player's **property** (the market's coin positions) is stored in the credit
ledger instead, several windows share one copy, and it keeps its own handler (`createHandler`)
rather than running on the driver. The rules, in the order they bite:

1. **The record's own rules live with the game, not in `credits.js`.** `market.js` exports
   `clean`, `newer`, `merge`, `same`, `save`, `load`, `kept` and `netOf`; `credits.js` calls them.
   A record whose merge is written twice is a record with two answers.
2. **`credits.js` wires three lines per stored game** and nothing else: `normalizeLedger` cleans the
   key at the storage boundary, `mergeLedger` merges it and asks `same()` whether there is a write
   to make, and `creditSummary` adds its `netOf` to the balance. That is where the market is wired;
   copy those three lines.
3. **Money that can be taken back goes IN the record.** The bank (`credits.js`'s grow-only counters
   per window) is right for a fee: a window that paid for an attempt paid for it, whichever copy the
   merge keeps. It is wrong for anything a dropped move has to undo. A sale banked per window pays
   twice when two windows sell one thing, and it has: the forge's sale was banked per window once
   and **one sword minted 372,000 credits.** The market puts *both* halves of a trade in the record
   (`staked` and `earned`) because a dropped buy would otherwise charge a stake that can be the whole
   purse and hand back nothing.
4. **Read the stored record before every message**, because another window may have moved it since
   the last one this window answered. `extension.js` hands you the door: `deps.storedMarket()`, and
   a door per stored game beside it. Take the stored copy when it is the later one (`newer`).
5. **Write, read the merged record back, and only then let the move stand.** One forced
   `deps.record(net, { <key>: mine })` carries the state and the money together, and it returns the
   merged ledger. `kept(mine, landed)` says whether your record survived; it compares `(moves, by)`
   and **nothing else**, because a window writes exactly one record per move count so that pair is
   the record's name. Comparing `earned` answers a different question, and comparing the whole
   record answers no when the merge merely raised a lifetime figure.
6. **`held()` is 0.** A stake that has already left the balance is not riding on anything, so it
   holds nothing back from the other games. The market answers 0 in both directions: a coin bought
   is paid for the instant it is bought.
7. **`onPush()`** redraws when another window moved the shared state. The push already runs on a
   timer, so it costs nothing, and it says nothing when nothing moved.

`games/market/meta.js` is the worked example: its `settle()` is points 4, 5 and the
reply-before-push rule. The mine (`games/mine/meta.js`) and the claw machine (`games/claw/host.js`)
keep the same list, and the claw is the one to read for point 3's fee: a press goes to the bank in
the same write as the record. The forge was a stored game too, and it went on 2026-11-13.

### Adding a field to a stored record: the two rules that come with it

A record in the ledger is in the field, on other people's machines, written by a version that did
not have your new field. So a field added to one costs exactly two things, and the mine's pick
(1.39.0 to 1.41.0) is the worked example of both:

1. **`clean` has to answer for the record that has no such field.** It cleans field by field against
   `REC_CEIL`, so an absent field reads as 0, and 0 has to be either a legitimate value or a state
   you repair. The mine's pick is the worked example and it has been through four shapes: `pick`
   1..4 with the durability derived from the tier (1.39.0), `pick` plus `durTok` in TOKENS (1.40.0),
   `step` 1..100 plus `durM` in METRES (1.41.0), and `step` alone (1.41.0, because a pick stopped
   wearing out). Read as 0, `step` is bare hands, so **every reader's purchase would be gone on
   upgrade**: `clean` therefore migrates it (`migrateStep` turns an old tier into the first step of
   its band, which is the step with exactly the rows that tier could take). Write the repair where
   `clean` is and not in the readers, and **repair in the direction that cannot take something away
   from a reader who paid for it.**
2. **A FIELD THAT GOES IS FREE, AND THAT IS WORTH KNOWING.** `durM` and `durTok` were dropped
   rather than migrated: they are not in `REC_FIELDS`, so `clean` never reads them and a record
   written by any older build comes across with its step intact. Nothing had to be converted,
   because the field that was removed was the one carrying the thing that no longer exists.
3. **Decide whether it may be maxed across a merge, and say why in `MAX_FIELDS`'s own comment.**
   Anything a dropped move has to take back may not be (point 3 above). The mine's `step` is money:
   it is paid for and it is what the wall is opened with, so a merge that kept the larger figure
   would leave a window holding the pick its dropped purchase bought.

**And a field added to `view()` is a contract with the panel, not an internal detail.** The mine's
view grew `tier`, `tiers` and a `locked` flag per seam in 1.40.0, then `step`, `stone`, `broke`,
`got` and `worth` in 1.41.0 while losing every name the screen used to PRINT, and `name`, `fitted`
and `offer.name` in 1.45.0 while printing none of them in a standing place; the shape lives in
`docs/game-panels.md` section 5-15 and that is the copy a panel is written against, so it moves in
the same change as the engine.

**A FIELD THAT IS A COUNT OF DRAWINGS IS THE HOST'S TOO, AND SO IS THE JUDGMENT THAT ONE CHANGED
(1.45.0).** The mine draws ten tools over five hundred steps and the thresholds are in `mine.js`
(`TIERS`), so `tier` is a figure the panel is HANDED: a screen that worked the drawing out of
`step` would be holding the ladder, which is the same leak as a screen that worked out a payout.
The harder half is the EVENT. "The tool just changed" is `engine.fitted(before, after)`, computed
in the handler from the two records the engine itself produced, and it rides the view for exactly
one reply -- a panel that compared this reply's `tier` with the last one it drew would announce a
tool on its first open, on a reload and on a reply that arrived out of order, and would announce
nothing at all to a window that was shut while another window bought the step. It is also gated on
the merge beside the claim (`up = kept ? up : null`), because a purchase the merge threw away
bought nothing.

**A THIRD RULE ARRIVED WITH THE MINE'S BAG (1.41.0): a count per kind is money, so it lives under
the same rules as the cash.** The mine keeps `got[]` and `sold[]`, one count per row of its table,
and what is held is the difference. Two monotone counters rather than one mutable count, for the
reason point 3 gives: a window that sold and then lost the merge has to give the credits back AND
get the gems back, and that is only true when `sold` and `earned` are fields of one record that is
adopted whole. Nothing is unioned and nothing is maxed per row. The test that catches a union is
not the obvious one: two windows that dug the same stretch hold the same gems, so the case to write
is a winner whose bag is EMPTY (it bought rather than dug) against a loser who had found something.
A merge that took the larger count per row passes every other test in the file.

**There is a third record in that ledger and it is not a game's.** `shop.js` keeps what the shop
sold (`owned`, `seat`, `spent`), and it is wired into `credits.js` through the same three lines and
owns the same seven rules. It is worth reading next to the market's, because it is the strictest
case of point 3: the money a purchase costs can be the whole purse and nothing can be sold back, so
BOTH halves of it (the seat and the price) are in one record, nothing is maxed across a merge, and
the winning record is adopted whole rather than having its `owned` unioned with the loser's. The
shop itself is not a game and has no entry here, which is the point: `games/registry.js` is a
register of games.

**The forge's record is still in `credits.js` and that is not an oversight.** `cleanForge`,
`forgeNewer`, `mergeForge` and the `forgeEarned` term in the balance all stayed, because `earned` is
money the shop really paid for swords that were really made. Deleting a game does not entitle anyone
to delete what it paid out. Read that block as a closed ledger: it merges and it is read, nothing
writes to it, and `test/credits.test.js` is what keeps it honest for the records still out there.

---

## 4. `games/<id>/panel.js` (webview)

```js
(function () {
  var CUC = window.CUC;
  var el = CUC.el;
  var mg = { st: null, busy: false, op: null, n: 0, timers: CUC.timers(), to: null };
  var SU = CUC.stakeUi('mg');          // the chips, Deal, and the "not enough credits" note

  CUC.game('mygame', {
    key: 'mg',
    cls: 'mg',
    markup: function () {              // built the first time the game is opened
      return CUC.frame('mygame')       // heading: back arrow, glyph, title, the side corner
        + '<div class="bj-felt">...</div>'
        + '<div class="bj-sr" id="mgLive" aria-live="polite"></div>'
        + '<div class="bj-note" id="mgNote" hidden></div>'
        + '<div class="warnbar" id="mgErr" hidden></div>'
        + '<div class="bj-ctl" id="mgBet">' + CUC.stakesHtml('mg')
        + '<button type="button" class="bj-btn primary" id="mgDeal" title="Deal (Enter)">Deal</button></div>';
    },
    init: function () { /* listeners, once the markup is in the document */ },
    enter: function () { /* the screen was opened: ask the host, take the focus */ },
    leave: function () { /* drop your timers and your in-flight request */ },
    receive: function (m) { /* a reply or a broadcast of your message type */ },
    keys: function (e) { /* only called while YOUR game is the open one */ },
    credits: function () { /* optional: a credit minted while the bet screen is up */ },
    resize: function () { /* optional: the panel's width changed */ },
    seat: function () { /* optional: who sits at the player's side changed. See below */ },
    step: function (rung) { /* optional: the window's rung changed. See CUC.step below */ },
    up: function () { /* optional: the heading's arrow. See below */ return false; }
  });
})();
```

### `up`: a game with a depth inside itself

**The heading's arrow is one step, and `up` is how a game says it has a step of its own.** It returns
`true` when it climbed one level inside the game, and the arrow stops there; `false`, or no `up` at
all, and the arrow leaves the game the way it always has. Four of the five games have one depth and
are untouched by this.

```js
up: function () { if (!mk.coin) return false; mkOpenList(); return true; }
```

**Write it rather than a second back button on the screen.** The market had both for a while, an
arrow in the heading and a `← Coins` crumb under it, and two arrows on one screen are two things the
player has to tell apart before pressing either. It is also the same step the screen's own Escape
takes, so there is one answer to "what does going back do here" instead of three.

Two things to keep:

- **the heading has to say which depth is open**, or the arrow is unlabelled: the title is
  `<key>Ttl` and the corner `<key>Side` (`CUC.frame` builds both), and the market puts the coin's
  code in the title while a coin is open
- **`up` is a contract and not a name.** Nothing in `webview.js` knows which game has depths, the
  same way nothing there knows a game's name (`CLAUDE.md`): the arrow asks whichever panel is open

`test/webview/table.test.js`'s own `openList()` presses the arrow until the game is actually left, so
a game that grows a depth needs no change there either.

`markup()` is called once; `panelId` defaults to `panel-<id>`. **Do not put your markup in
`html.js`.** Every panel in the first paint is the thing this structure exists to prevent.

### What `window.CUC` gives you

| | |
|---|---|
| `game(id, def)` | register this panel |
| `frame(id)`, `stakesHtml(key)`, `stakeUi(key, extra)` | the shared markup and the chips' config. `extra.min` is **this table's floor** (your engine's `MIN_BET`): it closes every chip under it, opens the screen on the lowest chip at or above it, and asks for that figure in the short-purse note. Leave it out and the chips are 10/100/1000 with no minimum |
| `el(id)`, `esc(s)` | elements and escaping (**escape everything you interpolate**) |
| `fmtInt(n)`, `signed(n)` | numbers the way the rest of the panel writes them |
| `coin()`, `pot(v, preview)` | the pixel coin, and the pot line every game shares |
| `cardFace(c, cell)`, `cardBack()`, `cardWord(c)` | the pixel cards and their names |
| `symWord(sym, n)` | the ten sea symbols' names, singular or plural. `n` is not an `s` rule: four of them do not take one |
| `npc(key, px)` | a still frame of an agent sprite, for whoever sits at your table |
| `seat()` | WHO sits at the player's side: the sprite key the shop sold, or the free one. It is answered for every screen whether the shop has ever been opened or not (the host sends it with every push), and a key whose sprite this build no longer ships falls back to the free seat rather than drawing nothing. A table that draws a player takes `seat()` and not a key of its own, and adds the optional `seat` hook so a purchase made in ANOTHER window reaches it: blackjack's is a redraw of the felt and nothing else |
| `crab()` | the dealer image |
| `art(id, key)` | one of YOUR OWN pictures, by the name your meta gave it (`art` above). A webview URI is the host's to make, so this is the only way a panel reaches an asset of its own |
| `step()` | which rung the window is on (`quiet` / `typing` / `work` / `burn` / `spent`), for a screen that draws a Claude of its own. It is settled once per push with its deadband and its dwell floor (`webview.js`, `mascotState`), so a panel READS it and never works one out: two crabs in one window that disagreed about whether it is quiet would be two answers to one question. The optional `step(rung)` hook is called when it changes while your screen is open |
| `stake(ui)`, `renderStakes(ui, locked)`, `wireStakes(ui, redraw)` | the bet controls |
| `setHeld(key, m)`, `heldElsewhere`, `balance()` | the purse: see section 6 |
| `live(id, text)`, `err(id, msg)`, `note(id, text)` | the read-out line, the warning bar, the note |
| `rowFig(id, text, dir)` | the one figure a list row may carry. See section 7 of `docs/game-panels.md`: it is for what MOVED while the panel was shut, so `null` is the answer whenever nothing has. **No game uses it as of 1.42.0**: the market was the one that did and it stands behind a door of its own now, where there is no row. The hook is kept wired because the question is the list's rather than that game's |
| `why(whyId, paysId)` | wires the folded paytable's `?` toggle (`.bj-why` / `.bj-pays`). One call in `init()`, and `aria-expanded` and `aria-controls` are kept for you |
| `post(key, op, extra)` | a message to the host. **The request number is added for you**; keep what it returns |
| `hold()`, `settle(m)` | the header balance waits, then lands. See section 6 |
| `timers()` | one bag of pacing timers: `at(ms, fn)` and `clear()` |
| `reduceMotion()` | true: draw the final state at once, no pacing |
| `press(e, panelSel, op, dealId, betId)` | the shared key press (an action, or Enter deals) |
| `refocus(root, target, want)` | **the only way a panel moves the focus.** It hands the keyboard back when your own repaint dropped it inside `root`, and it does nothing at all while `document.hasFocus()` is false, because then the focus is in the editor and not in this webview. `want` is your own ask (you entered, or the controls under the focus were swapped out) and it does **not** override that: `activeElement === document.body` reads the same for "my repaint lost it" and "it was never here", and the second one was reported as not being able to type in the chat input |
| `current()` | the open game's id |
| `state()`, `setState(s)` | the webview's own memory, if your game has a choice to remember |

The heading's own elements are built for you and addressed by key: `<key>Back` is the arrow,
`<key>Ttl` the title and `<key>Side` the corner figure. A game with one depth touches only the
corner; a game with two writes the title as well (see `up` above).

This list is what the games actually use, no more. Something you need that is missing belongs in the
floor (`webview.js`, the `window.CUC` block) rather than copied into two panels, and that is the one
case where editing it is right. Adding it there is also how it reaches this table.

**Two panels is the threshold, in both directions.** A thing one game uses stays in that game, or
the floor becomes the games' lumber room; a thing two games use goes here, even when the second
copy was only three lines. Half this table arrived the second way: the chips' `min`, `symWord` and
`why` were each written twice in two panels before they were written once here, and the copies had
already started to differ by the time they were collected.

**And the threshold cuts the other way when games leave.** Three entries went on 2026-11-13 with the
nine games abolished that day: `die(n, px)` (the die faces, which only the dice family drew) and
`xMult`/`xMult100` (a multiple printed from the host's own figure, whose last readers were the
plinko cup and the dice paytables). Zero panels is below the threshold too, and a helper the floor
keeps for nobody is the lumber room arriving from the other direction. Git has all three if a game
that pays in multiples turns up again; `symWord` stayed because the symbol sheet it names is still
in the page.

The back arrow is wired for you. `aria-live`, `aria-label` and `title` are not decoration here: the
cards are drawn as `aria-hidden` art, so whatever shows a card has to carry its name.

---

## 5. Timing and feel

The host answers in a millisecond; the pacing is the panel's. Read one existing panel before
inventing your own timings, and keep the numbers in one `*_T` object at the top, with a comment
naming any CSS animation that has to match. Every panel does this:

- 4,000 ms with no reply: say so, hand the buttons back (`noReply`).
- A reply that is not the one awaited (a late one, or a broadcast) is drawn **as it stands**: no
  pacing, nothing read out, no reaction. Pacing it would deal the same cards a second time.
- A refused move changed nothing, so nothing moves.
- A reply with **no `state`** is a reason, not a table: show it and keep what is drawn (below).
- `reduceMotion()` skips the pacing and keeps the state.
- **What the host withheld and what the screen has not drawn yet are two different rules.** The
  host keeps a live round's `seed` and the wheel's `stop` back, and that is section 6 below. What a
  panel does with an answer it has been *sent* is its own: a reel that rings itself as it stops, or
  a wedge painted on the first frame of a turn, is the answer arriving before the pacing that was
  supposed to deliver it. Both of those shipped. The test is to pick a frame in the middle of your
  pacing and ask whether that frame alone gives the result away (`docs/game-panels.md`, section 6).

### A reply with no `state`

**A reply may arrive without `state`, and that is not a broken message.** It means *the host cannot
describe the table right now, and this is why*: `view()` threw, or answered with nothing. The round
itself is untouched, because it is the describing that failed and not the playing, and the next
message finds the round exactly where it was.

Such a reply carries `{ type, error, balance, free, n }`. The money on it is still true, so the
purse and the header take it as they would any other. What it does not carry is any claim about the
table, so the panel:

- **shows the `error`** in its warning bar, and moves nothing else
- **keeps what is drawn.** Cards, chips, pot, reels, the open position: all of it stays. A screen wiped back
  to an empty table is the one reading the player cannot tell from "my round is gone"
- **keeps the state it already had.** `st` is not set from `m.state`, because there is none to set
  it from, and every redraw after this one is then still drawn against the round the host holds
- **releases the wait.** The no-reply timer is cleared and the buttons come back, or the panel sits
  out its four seconds and reads as exactly the hang this rule exists to prevent
- **paces nothing, and does not touch the pacing already running.** For a reply nobody asked for,
  that pacing is drawing a state this reply says nothing about, so it is left to finish

`state` and `error` are two separate facts on one reply, and the pair of them is the whole contract:

| `state` | `error` | what it says | what the screen does |
|---|---|---|---|
| yes | no | here is the table | draw it, pace it |
| yes | yes | your move was refused, here is the table as it still stands | show the reason, move nothing |
| no | yes | I cannot show you the table, and this is why | show the reason, keep what is drawn |

A refusal is a ruling and a state-less reply is a fault, and the sentence the player reads is split
the same way in both places: `games/tables.js`'s `refusal()` is the one place that split is written,
and `extension.js`'s `gameReply()` calls it for a `view()` that throws. A `RangeError` is an
engine's own ruling, so its message is shown as it stands; anything else is a fault, so the player
gets one plain sentence and the log keeps the original with its stack. **A fault's own message is
never shown to the player**: `view()` throwing is a defect here, not something they did.

**This rule is measured for every screen at once**, in `test/webview/games/_fault.js` (the
`stateless` mode): it is the floor's rule, so a page per game would be a page per game proving one
thing. Your game is a row in that file's `GAMES` list and nothing else, and it is not optional:
this is the rule whose absence cost a four-second freeze. Do not measure it a second time in your
own mode file, because the second copy of a rule is where the two copies start to differ.

---

## 6. The five rules a review will check

1. **The host judges.** A panel never computes a result, a payout or a probability. If the screen
   needs a number, the host's `view()` sends it.
2. **No seed on a live round.** `view()` carries `seed` only at `phase === 'done'`.
3. **Reply first, `push()` after.** The host's reply goes out before the data push, or the header
   balance tells the player the result before the cards do. The driver does this; a
   `createHandler` game must do it itself.
4. **Stakes move only at settlement**, and a live round's stake is held back from the other games
   (`stakeOf` -> `held()` -> every other game's budget). Never measure a bet against the header
   balance: use the `free` the reply carries (`CUC.setHeld`).
5. **One ledger write per move.** A fee and a state change that happen together go in one
   `recordGameResult(net, extra)`.

And on the webview side: `CUC.hold()` before you pace a reply, `CUC.settle(m)` at the end of it.
Between those two the header is frozen, which is what stops a win being celebrated as earned
credits.

**Also rejected:** emojis anywhere (icons are inline SVG), em dashes, a new npm dependency, markup
in `html.js`, game CSS in `styles.js`, a `game-<key>` body class used to route keys, and a game that
has to be named in `games/registry.js` to appear.

### A field written for a build that is already shipped

**Two builds share one store for as long as one window is unreloaded.** VS Code replaces an
extension globally, but a window that is already open keeps the old code until it is reloaded, so
the old build goes on reading and WRITING BACK the same record. That is not a rare case: it is
every update, for as long as the reader leaves that window up.

**So a field whose meaning changes needs a shape the shipped build can still read.** The mine is
the worked example (1.42.0, `mine.save`): its ladder went from a hundred rungs to five hundred, a
step of 350 is past 1.41.0's own `REC_CEIL.step`, and 1.41.0's `clean` drops a figure like that to
zero rather than clamping it. The reader would have been handed bare hands and the old window would
have written that back, with `spent` still charged for the climb. What fixes it is one small
integer: `save` writes a `pick` of 1 to 4, the field 1.41.0's own `migrateStep` reads, so the old
window lands on a band instead of on nothing.

Three rules come with such a field, and they are what a review checks:

1. **Write-only.** This build's truth is the new field. If `clean` reads the compatibility field, a
   stale value from an older window can overrule a figure this build knows exactly.
2. **Never in `MAX_FIELDS`.** It is derived, so lifting it out of a losing record carries the state
   of a move the merge threw away.
3. **A comment saying it is not dead code**, because the next reader will see a field that is
   written and never read and delete it. Say which build reads it, which line of that build reads
   it, and what the reader loses without it.

---

## 7. Proving the return

A game that pays out needs its band proved, not asserted. The house keeps **3 to 4%**: the return to
the player lands in **96 to 97%**, the band every game with a pay table sits in.

**Three games are outside it, and none of them is a bug.** Blackjack under basic strategy is about
99.5% (`test/blackjack.test.js`), and the market charges **0.5%** on a round trip. The market's case
is structural: it has no round, so "the return of one play" is not defined for it, and what is proved
instead is that the price is a supermartingale, which makes every rule for selling worth the same.
Its fee is then solved against how far a price moves while a position is held, not against this band.
Do not drag either game back into 96 to 97% on the strength of this paragraph.

**The mine is the third and it is the market's case again.** Nothing is wagered and it has no round,
so what is proved in place of a return is five claims, listed in `mine.js`'s own header and made one
block each in `test/mine.test.js`. The one to copy if you build another game with no round is the
first: **what the mine adds to the balance is capped at a fraction of what the same tokens earn in
the ledger** (`EARN_CAP`, **200%** since 1.42.0), enumerated as an exact rational over the seam
table rather than sampled, and enumerated **once per step of its ladder** (five hundred of them)
because a step is both a speed and a key, so each one takes a different set out of the wall at a
different cost in tokens. A cap against the game's own input is what a game played with work that
was done anyway can be held to; a percentage return is not defined for it.

**THE CAP IS NOT A HOUSE EDGE AND MAY GO ABOVE 1:1.** It was 15% from the mine's first release to
1.41.0, and the reader's verdict on that was that the ore is far too cheap. They were right by
arithmetic rather than by taste: 15% of this reader's own throughput is 522 credits a day against
4,310 the ledger hands over for the same tokens, so no find on the screen could be worth looking
at. 1.42.0 took it to 200%, which is twice what the work earns, and the thing the cap protects is
untouched by that -- **every term in the sum is a number of weighted tokens times a rate**, so a
reader who stops working stops being paid however deep they are and however long the pick sat in
the wall. What a ceiling above 1:1 may NOT be is the only reason to open the screen, and that is
a judgment about the product rather than a property the suite can hold.

**AND THE CEILING AND THE TABLE ARE ONE CHANGE, IN BOTH DIRECTIONS.** The enumeration reads both
figures off the engine, so it passes whatever they are: a ceiling raised with the table left behind
ships the screen the reader rejected, and a table raised with the ceiling left behind ships a mine
paying sixteen times what it is allowed. `test/mine.test.js` freezes 1.41.0's five pays AND
1.41.0's 15/100 as literals and requires each one to disagree with the engine in its own
direction, and the main block's band is **two-sided**: the worst step has to come in under the
ceiling and at four fifths of it or better. That second side is the one that was missing -- 1.41.0
realised 6% of what 1.42.0's ceiling allows, and the cheapness was a number nothing in the suite
was looking at.

**THAT CAP IS ALSO WHAT DECIDES HOW THE SCREEN FEELS, and that is worth knowing before anybody asks
for a faster one.** Two lines fall straight out of it: a find worth P credits costs at least
P x CREDIT_UNIT / EARN_CAP weighted tokens, and the fraction of the lookahead a reply moves is
`(what the cap allows a reply to pay) / E_cell / (cells in the window)`. So "make it dig faster"
and "make the finds bigger" are the same dial pulled in opposite directions, and the only way to
get visible movement without breaking the cap is to make each find smaller or to make the thing
that moves pay nothing at all. The mine's stones are the second of those: a stone breaking is a
free event, so the drift can advance ten times a minute while a find stays rare.

**AND THERE IS A THIRD WAY, WHICH IS TO CHANGE THE UNIT AND THE TABLE TOGETHER** (1.41.0, and the
sentence to read before the next "make it faster"). The cap bounds CREDITS PER TOKEN and says
nothing about METRES per token, so dividing the work a step of ground costs by k and dividing every
pay by the same k multiplies the speed by k and leaves the enumerated rate where it was: the two
divisions cancel inside `E_cell x CREDIT_UNIT / (cell x work)`. What it costs is a pay table that
has to stay in whole credits, so k is bounded by the smallest pay on it, and **the two halvings are
one change**: `test/mine.test.js` re-enumerates with the table left alone and requires the ceiling
to BREAK, because a suite that reads both figures off the engine passes either way.

**AND A FOURTH, WHICH IS NOT A FOURTH: MAKE THE LADDER LONGER** (1.42.0, and the sentence to read
before the next "there are not enough upgrades"). The cap bounds credits per token and the window
bounds the fastest step, so **a longer ladder cannot be a faster one**: both ends of the mine's
work column are pinned (ten swings at the bottom, six ordinary replies of the lookahead at the
top), and five hundred rungs between the same two stones is a FINER ladder rather than a taller
one. What that buys is real and it is worth saying plainly -- a press is paid for in credits, not
in rungs, so five rungs at a fifth of the speed gain and half the price are the same climb with
five times as many places to stand on it. What it costs is a storage boundary: a `step` is a
number on a ladder of a known length, so the record carries `rungs` and `clean` rescales a stored
rung into the fraction of the climb it was. **Round that rescale UP**, always: the depth is derived
from the work curve, so a rung rounded down is a slower stone and a reader's depth would come back
shallower than it went in.

**Enumerate if you can. Sample only what you cannot enumerate.** This is the order, and it is not a
preference: an enumeration is a proof of the pay table and a simulation is a measurement of it with
an error bar, so where both are available the error bar is a weaker statement about the same fact.
Every engine in the table below is proved that way; the market is the one newer engine that cannot
be, and the paragraph above says why.

### Enumeration, which is what most games can do

The outcome space is usually small enough to walk whole:

| game | what is enumerated | how many |
|---|---|---|
| slots | every stop of three rings | 13,824 |
| wheel | every slice of every wheel, by width | exact fraction, no count needed |
| claw | every draw in `[0, price)` of every kind, then every pile a week can be in with every place still standing | 88,000 draws; 4,096 piles in each of three weeks |

Two engines that are gone are worth keeping on this list as shapes to copy, because the ones above do
not cover them: the scratch card enumerated every tally of nine draws (48,620, as an exact `BigInt`
fraction) and Red Dog enumerated every opening and third card together with all 2,048 ways of
choosing where to raise (48,516). A pay table whose outcome space is a multiset or a strategy space
is still enumerable; read `git log` for either if you build one.

What that buys: the return comes out as an exact rational rather than a figure with a `+-` on it, so
the assertion is an equality and the test does not get slower as the claim gets tighter. Keep the
arithmetic in integers (`BigInt` where it overflows) and print the per-row breakdown: a jackpot row
that is most of the return is a design fact worth seeing, and the test should also show the return
holds up without it.

### Sampling, for the one thing an enumeration cannot see

An enumeration believes something it cannot check: that the engine's own dealer really produces the
distribution the enumeration assumed. A shoe that is not shuffled, a wheel whose stops are not
uniform in the slices' widths, a seed that correlates two rounds, all of these leave the enumerated
table exactly as it is and change what the game pays. **That** is what a Monte Carlo is for here,
and it is the only thing it is for. The model of it was `test/reddog.test.js`, which went with Red
Dog: beside an exact solve of 48,516 openings it played 200,000 rounds from fixed seeds under three
strategies and held the measured return against the solved one, which is a check on the shuffle
rather than on the table. `test/slots.test.js` and `test/wheel.test.js` keep the same pairing on a
smaller outcome space.

Where sampling is the only option (`test/market.test.js`, whose price is a random walk with no
finite outcome space), the shape is:

- play N trips from fixed seeds (`tag + '-' + i`) with the best strategy a player would use, and sum
  what comes back per credit staked
- report the **standard error** with the mean: `se = sqrt((sumSq/n - rtp*rtp)/n)`
- assert the error bar is small enough to judge the claim *before* asserting the claim:
  `assert.ok(se <= want)` then `assert.ok(rtp - 4 * se <= FEE)`. Write the bound against the engine's
  own fee rather than against a literal: the market's round trip is **0.5%**, not the 96 to 97% band
  above, because there is no round to return a percentage of, and an assertion written as `rtp < 0.98`
  would have quietly gone from a check to a tautology when that fee moved
- pick N as the smallest count that clears the band, and write the measured numbers in a comment so
  the next reader does not have to re-run it. High-low needs 120,000 runs, and draw poker needed
  1,500,000 hands for 97.24% +-0.26% before it went: a wide pay table costs sample size
- make the count an env override (`HL_MC_RUNS`, and `MK_MC` as a multiplier) so a tighter reading is
  one flag away
- measure separate histories rather than slices of one. Trips cut from a single walk are not
  independent, and an error bar read off them as if they were is a fiction

### And in every suite

Every move's refusal sentence, that a settled round cannot be settled twice, that the same seed
deals the same round, and that `view()` carries no seed while the round is live.

**Your suite is a file in `test/` and nothing else.** `test/run.js` reads the directory, so there is
no list to join and no dangling name left behind when a suite goes. That used to be a line in
`package.json`'s `scripts.test`, and ten suites were missing from it at once: a pay table typo would
have shipped. The webview suite (`test/webview/run.js`) stays **last**.

---

## 8. Running it

```bash
npm test          # every suite. Nothing is built; there is nothing to build
```

Then load the extension and look at the screen. `npm test` does not prove a layout.

### The webview suite

`test/webview/run.js` runs one **mode** per process, each with a 60-second limit. A mode is one page:
`table.test.js` loads the real `renderHtml`, the real host and every registered panel into a small DOM
on a fake clock, then hands a **handle** to the file that owns that mode. It reads the script tags out
of the HTML, so your panel is loaded there the moment it is in the register.

**Your screen's check is its own file: `test/webview/games/<id>.js`.** Nothing else is touched. The
register (`test/webview/modes.js`) reads that directory, `run.js` runs every mode it finds, and
`table.test.js` dispatches to the file that claims the name. Neither of those two files has a list in
it, which is the point: they used to, and every new game had to queue there.

There are **two** shared pages, and each is a rule rather than a game: `games/_fault.js` holds the
state-less reply contract for every screen at once (section 5), and `games/_focus.js` holds the
keyboard rule (`CUC.refocus`, in the table above). Add your row to both as well as writing your own
file. Neither rule is measured a second time in your own mode file, because the second copy of a
rule is where the two copies start to differ.

```js
'use strict';
module.exports = {
  id: 'mygame',
  modes: ['mygame', 'mygame-reduce', 'mygame-poor'],   // unique across every file; a clash throws
  start: { 'mygame-poor': 5 },      // credits the ledger starts with, by mode. 1,000 if left out
  // state: { 'mygame': {...} },    // optional: what the webview had STORED when the page loaded
  // focused: { 'mygame': false },  // optional: the editor's focus was NOT in this webview at load
  // html: (html, mode) => html,    // optional: break the page before it is parsed
  run: function (h, MODE) {
    const { ok, advance, doc, $, openList, bodyTabs, ext, EXT, path } = h;
    const engine = require(path.join(EXT, 'mygame.js'));
    const sent = h.sent('mg');      // every message this panel posted, whole
    h.openGame('mygame');           // the list row, found by id and not by its place in the list
    ok('what you are claiming', /* the condition */ true, 'what it actually was');
  }
};
```

A mode ending `-reduce` is served `prefers-reduced-motion`, so that is the name to use for it.

`h` is everything the page has: `ok`, `advance`, `later`, `doc`, `$`, the navigation (`openGame`,
`openList`, `rowFor`, `bodyTabs`), the purse (`ledgerBalance`, `hdrBal`), the host (`ext`, `gs`,
`config`, `hostSend`, `toWebview`), `h.sent(key)` for your own messages, `h.pending(ms)` for pacing
timers still to fire, and four that move under you: `h.now` (the fake clock), `h.idleSrc`, and the two
you ASSIGN to, `h.intercept = fn` (answer a message yourself) and `h.hostDelay = ms` (stretch the
host's replies). `h.hasFocus = false` is a third one you assign to: it puts the editor's focus
outside this webview, which is the state the keyboard rule above is about. The handle's own comment
in `table.test.js` is the full list.

Copy the nearest existing file rather than starting from this sketch. `games/market.js` is the one to
read if your game stores something; `games/blackjack.js` if it paces a deal.
