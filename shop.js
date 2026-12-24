// The crab's shop. Credits go OUT here and nothing comes back, which makes it the only place in
// this extension where money moves in one direction, and that is what every rule below is about.
//
// THREE THINGS WERE ON SALE when this was written (what is sold now is ITEMS, and what has left the
// price list is RETIRED). The floating crab and the sleeping crab were each an ALTERNATIVE
// inside a scene the panel already draws something for, so before either is bought that moment
// looks exactly as it did before this screen existed. The black hole is not an alternative to
// anything: it belongs to no scene and turns up on its own. It costs ten times as much because it
// is twice the drawing, eight frames against four, and the ladder is read off frames (PRICES).
//
// Nothing that was free has a price put on it, and that rule has held through every addition: all
// but four of the agents' appearances stay free, the rooms stay free, every scene keeps the free
// drawing it opened with, and the drawing shown WHILE the account is being used
// (mascot-coding.png) is free and is a scene's fallback rather than a catalog row anybody has to
// buy.
//
// THE COUNT WAS WRONG IN THIS HEADER FOR A YEAR (it said 34) and then again by a release (it said
// 42), so HOW TO COUNT IT is written down here rather than the habit of retyping a number:
//
//   node -e "const c=require('./sprites').buildNpcCatalog((n)=>n,null);
//            const b={};Object.keys(c).forEach(k=>b[c[k].cat]=(b[c[k].cat]||0)+1);
//            console.log(Object.keys(c).length,b)"
//
// 54 today, 23 human, 15 monster and 16 crab (1.48.0 added eight recoloured spacewalk crabs,
// 1.57.0 four drawings from the owner's GIFs, 1.58.1 took one of those four out again and 1.60.0
// added the fish-bun Claude; sprites.js). Four of the crabs are the THIRD SHELF below and are the
// only appearances with a price on them; each of them was free for at least one release and the
// readers who are already wearing one keep it for nothing, which is the same promise the first
// sentence of this paragraph makes (see `grant`).
//
// The shelf has room for more and the rest of it is empty on purpose. What goes there has not been
// decided, so the screen draws the empty slots as slots and this file does not invent names for
// them: a placeholder is not a catalog row, which is also why nothing can be bought by naming one
// (itemOf below believes the catalog and nothing else).
//
// 2026-11-20 added two drawings and neither is for sale: a sleeping crab, which joined the quiet
// scene beside the small one, and a crab going into a black hole, which belongs to no scene at all
// and is the first thing in the POOL (below). Both are free and the shelf still has one price on
// it. Where a new drawing goes is a question with three answers in this file now, and they are
// different shapes rather than three sizes of the same one: a scene's option, a scene's fallback,
// or the pool.
//
// --- the money, and why this file owns its own record -------------------------------------------
//
// A purchase outlives the window, several windows share one purse, and a message that acted on the
// copy in memory would be a purchase the merge then throws away. That is the market's situation
// exactly (market.js, section 7), so this keeps the market's shape and not the forge's:
//
//  - THE MONEY IS IN THE RECORD. `spent` is a field of the record, so netOf is -spent and a
//    purchase that loses the merge charges nothing. The bank (credits.js's grow-only counters per
//    window) is the wrong place for it twice over: a purchase can empty the whole purse, and two
//    windows buying the same thing would each bank the price of it. That bug has already been
//    written once in this repository, with a forge sale banked per window, and one sword minted
//    372,000 credits.
//  - BOTH HALVES OF THE TRADE ARE ONE RECORD. What was bought (`owned`) and what it cost (`spent`)
//    are fields of the same object, so they are adopted together and dropped together. Kept apart,
//    a collision could leave the money gone with nothing to show for it, or the drawing with
//    nothing paid.
//  - `owned` IS NEVER UNIONED ACROSS TWO COPIES. The later record wins WHOLE. A union would keep a
//    dropped purchase's item while its `spent` went with the record that lost, which is the shop's
//    own version of the 372,000 bug.
//  - NOTHING IS MAXED. MAX_FIELDS is empty, as it is in the market: every figure here is money or
//    made of money, so it has to travel with the record or be wrong.
//  - THERE IS NO REFUND. No selling back, no undo, no cancel. It is not on the screen and it is not
//    in the record: the market can be sold back and so it has an `earned`, and this cannot and so
//    it has only `spent`. A refund would make that model a lie.
//
// AND WHAT IS BOUGHT STAYS BOUGHT. The forge was abolished and its record is still read by
// credits.js, because deleting a game does not entitle anyone to delete what it paid out. The same
// holds the other way round here: an item taken off the price list keeps its place in RETIRED below
// rather than being cleaned out of the records that paid for it.
//
// This module is PURE: no vscode, no clock, no randomness. A record is a value and a move returns
// the next value. `at` is deliberately not a field: the market stores the time of its last move
// because a clock that runs backwards is a way to settle at a price already read off the chart, and
// nothing here is priced off a clock.
//
// THE ONE THING IT READS FROM DISK IS THE SECOND SHELF, and it does so for the reason
// games/registry.js does: a list of themes written out here is a line that four writers edit in the
// same minute. themes/registry.js reads its directory once at require time and hands this module a
// VALUE; nothing in this file calls fs, and no function in it does anything but take a value and
// return one.
'use strict';

// --- THE SECOND PREFIX --------------------------------------------------------------------------
//
// The header above has said since this file was written that a shop which one day sells something
// that is NOT a drawing of the crab needs a second prefix and not a migration. 2026-11-26 is that
// day: the shop sells PANEL THEMES, which repaint what is behind and around the Usage card and
// change nothing it says.
//
// NOT ONE SINGLE MASCOT KEY MOVED, which is what "not a migration" has to mean in practice. A
// drawing is still `mascot:float` in every record that ever held one; a theme is `theme:forest`.
// The two shelves share one record, one `spent`, one merge and one set of refusals, and they share
// nothing else: they are priced off different ladders (a drawing's rung is its frame count, a
// theme's is the pictures it ships), chosen in different ways (a drawing goes into a scene, a theme
// is worn by the whole panel) and drawn by different code.
//
// A THEME IS A DIRECTORY, exactly as a game is, and this file names none of them. See
// themes/README.md. The only thing this module knows about the second shelf is the shape of a
// catalog row, which is the same shape the first shelf's rows have.
const themes = require('./themes/registry');

// --- THE THIRD PREFIX ---------------------------------------------------------------------------
//
// 2026-12-03, and it is the SECOND time the paragraph above has come true rather than a new idea:
// the shop sells two of the agents' APPEARANCES, which are the sprites a reader puts on a
// subagent in the Crew roster (sprites.js). Again not one stored key moved. A drawing is still
// `mascot:float`, a theme is still `theme:forest`, and an appearance is `npc:crab_machete`.
//
// WHY THEY COULD NOT GO ON THE FIRST SHELF, since that is the question a reader of this file will
// ask and the answer is structural rather than a preference. Two reasons and either is enough:
//
//   they are not drawn the way a mascot is   the eight mascot drawings are APNGs and the screen
//                                           puts them in an <img>. These are SPRITE SHEETS: one
//                                           row of 64px cells, 1024x64 for the machete. In an
//                                           <img> that is sixteen crabs side by side
//   the first shelf has no room for a row    shop.js asserts at load that every drawing in ITEMS
//                                           stands in a scene or in the pool. A scene makes it a
//                                           mascot and the pool makes it turn up on the panel,
//                                           and this is neither: it is worn by an AGENT
//
// WHAT IS WORN IS NOT STORED HERE, exactly as it is not for the first two shelves. Which agent
// wears which appearance is a preference and lives in globalState beside the nicknames
// (extension.js, agentAppearanceV1). This shelf answers one question, "may they", and `whyNotNpc`
// is the one place that answers it.
//
// AND IT IS NOT SOLD ON THE SHOP SCREEN ANY MORE (1.55.0, 2026-12-17). The owner's words: buying
// crew in the shop felt off, the shop should sell only what is seen on the Usage tab, and an
// appearance should be bought where it is put on, in the agent's settings sheet. So `view` below
// carries no third block and the Shop screen draws two shelves; the appearance picker draws the
// price on the cell instead, and pressing it is THE SAME `buy` message this handler has always
// answered, with one more field naming the agent to put it on (see `settle`). Nothing else moved:
// the keys, the prices, the record and every refusal are the ones above, so nobody who bought one
// lost it and nobody can buy one twice. What the picker needs to draw a price rides the data push
// (`npcPrices`): the sheet hears the reply to its own purchase, but it has to draw the prices
// before anything has been bought, and a push is what every open sheet already reads.
//
// THE PRICE IS COUNTED AND NOT DECLARED, which is the second shelf's discipline applied to the
// first shelf's ladder: a drawing's rung is its FRAME COUNT (PRICES below), and a sprite sheet
// states its frame count in the catalog sprites.js builds. So the price of one of these is read
// off the sheet, the load check below holds it to a rung, and nobody writes a number down.
//
// IT ASKS sprites.js FOR THE CATALOG and hands it a uri function that returns the name it was
// given: the urls are the webview's business and this module wants the frame counts. The bbox path
// is left out, which sprites.js already treats as "no measurements" (it catches and falls back),
// so this reads no file of its own.
const npcSheets = require('./sprites').buildNpcCatalog((n) => n, null);

// extension.js makes these (16 hex characters). Anything else, "__proto__" included, is dropped
const REPLICA_RE = /^[0-9a-f]{16}$/;

// FOUR TIERS, TEN TIMES APART, AND NOTHING BETWEEN THEM. A price is a judgement, and a judgement
// made per item comes out differently every time; a ladder is a judgement made once, after which
// pricing an item is only choosing which rung it stands on. A row priced off the ladder refuses to
// load (the price check below ITEMS), so the ladder cannot be widened by one item quietly adding
// a rung of its own.
//
// Ten times apart rather than two, because the rungs have to be TELLABLE APART at a glance on a
// shelf where the price is a two or three character tag (`1K`, `10K`). Doubling reads as noise;
// an order of magnitude reads as a different kind of thing.
//
// WHICH RUNG AN ITEM STANDS ON IS ITS FRAME COUNT, which is the one thing about a drawing that is
// not an opinion: it is how much was drawn. Four frames is a rung, eight is the next one up. That
// also means the ladder cannot drift, because nobody has to argue about how good a drawing is.
//
//     1K      4 frames    the rainbow and cosmic crabs (CREW); on the first shelf nothing since 1.58.0
//                         retired the sleeping Claude (the floating one stood here until 1.53.1)
//             6 frames    the merry stocking (1.57.0), on the rung its frames reach
//     10K     8 frames    black hole crab, snowboarding crab, fish-bun Claude (1.60.0)
//     100K   16 frames    machete crab
//     1000K  32 frames    unclaimed
//
// 1.58.0 TOOK THREE DRAWINGS OFF THE PRICE LIST on the owner's call (quality) and 1.58.2 took them
// from their owners too: the sleeping Claude (4 frames, 1K), the first stocking (6, 1K) and the
// digging Claude (16, 100K). Their rows keep the price they were sold at, because their owners'
// `spent` was paid at it and the check under the catalog still holds every row to the ladder, and
// they are not to come back (RETIRED). Their pictures are gone, so that price is pinned by value in
// test/credits.test.js rather than read off a frame count.
//
// A COUNT BETWEEN TWO RUNGS STANDS ON THE LOWER ONE (1.57.0). The owner's GIFs stopped coming in
// powers of two: the stockings have six frames and the snowball twelve. Refusing them would make
// the ladder decide what may be drawn, and inventing a rung for six is the number pulled out of the
// air the paragraph above forbids, so a drawing stands on the highest rung its count REACHES, which
// is the rule the panel themes already keep for their own count (themes/registry.js, rungOf).
// Every count that was on the ladder before lands where it was.
//
// Frames double while the price goes up tenfold, which is on purpose: drawing twice as many
// frames is far more than twice the work, and the top of the ladder should be something somebody
// saved for rather than something they passed on the way.
//
// For scale, against this reader's own earning of 4,807 credits a day over 30 days: 1K is a
// quarter of a day, 10K is two days, 100K is three weeks, 1000K is seven months. The top rung is
// deliberately empty and may stay that way. A ladder with only its lower rungs used is still a
// ladder; a rung invented to fit one item is a number pulled out of the air.
//
// NOT RETUNED when CREDIT_UNIT moves. The ledger stores raw tokens and prices them on every read,
// so a changed rate re-prices the past and leaves this where it is, which is the same promise the
// casino's MIN_BET makes.
const PRICES = Object.freeze([1000, 10000, 100000, 1000000]);

// WHICH RUNG A FRAME COUNT STANDS ON, as a function rather than as a comment, because the third
// shelf prices itself off it (see CREW below) and test/credits.test.js holds the first shelf's
// declared prices to it. Four frames is the bottom rung and every doubling is one step up, which
// is exactly the table above read as arithmetic, and a count between two rungs stands on the lower
// one. Under four frames, or something that is not a count, returns null and the load check
// refuses the row; past the top rung it stays on the top rung.
function rungOf(frames) {
  if (!Number.isSafeInteger(frames) || frames < 4) return null;
  let step = 0;
  while (step + 1 < PRICES.length && frames >= 4 * Math.pow(2, step + 1)) step++;
  return PRICES[step];
}

// The prefix every record key carries (`mascot:float`). It names the KIND of thing bought, not the
// scene it is worn in, so the scenes below did not move a single stored key when they arrived:
// everything here is a drawing of the crab. A shop that one day sells something that is not is a
// second prefix, not a migration.
const SLOT = 'mascot';

// The catalog. `key` MAY NOT CHANGE: it is what a record holds, so renaming one would orphan
// everything bought. `name` is only what the screen prints.
//
// Each key is webview.js's name for the drawing as well (MASCOT_ART and #mascot's data-*
// attributes), and that is the whole of the wiring: the chosen key IS the picture that is drawn.
//
// WHAT IS FREE COMES WITH THE EXTENSION and is never in a record's `owned`: nothing was paid for
// it, and a record that held it could be made to un-hold it. It is on the shelf rather than off it
// because the reader CHOOSES it, and a shelf showing only what is on sale cannot tell "has not
// bought the floating crab" from "prefers the one that was always there".
const ITEMS = Object.freeze([
  // `idle` (the small Claude) STOOD HERE until 1.53.1. The floating Claude took its place as the
  // quiet scene's fallback (SLOTS), and a drawing that stands in no scene and not in the pool is a
  // row nobody can reach, which the shelf test refuses. It was free, so no record ever held it and
  // taking the row away orphans nothing: a stored `quiet: 'idle'` is a choice of a drawing the
  // scene does not hold, and carryFreed moves it to the floating one. The picture still ships
  // (html.js, data-idle) and the retired themes' badge is still drawn against it, but NOTHING CAN
  // SELECT IT NOW, SO THAT BADGE IS NO LONGER SEEN (styles.js, .th-badge). It is a hat placed on
  // the small Claude's head, and on the floating one's helmet it would sit beside the head, which
  // the badge's own rule calls worse than no hat. Accepted 2026-12-17, and in the 1.53.1 changelog.
  // `sleep` (the sleeping Claude, 1K) STOOD HERE until 1.58.0 and is in RETIRED now (see there)
  { key: 'coding', name: 'Laptop Claude', price: 0 },
  // `working` (Busy Claude) and `despair` (Sinking Claude) STOOD HERE until 1.57.0: the two desk
  // drawings, the working and burning scenes' fallbacks. The owner threw both out (12-23). They were
  // free, so no record ever held them and taking the rows away orphans nothing; a stored choice of
  // either is moved by SUCCEEDED below to the drawing that took its scene. Their files left too.
  //
  // THE FOUR THAT CAME IN, from the owner's GIFs (1.57.0). Two are scene fallbacks and so free: the
  // snowball, pushed until it is bigger than the crab, is load building up (Working), and the
  // laptop that is typed at until the crab falls asleep on it is burning out (Burning). The two
  // stockings are seasonal and so they are in the POOL rather than in a scene, where a reader who
  // wants one has bought it and one who has not sees nothing change. Six frames each, which reaches
  // the bottom rung (PRICES). The first of the two (`stocking`) left the price list a release
  // later and is in RETIRED, gone from its owners too since 1.58.2; the merry one is still sold
  { key: 'snowball', name: 'Snowball Claude', price: 0 },
  { key: 'dozing', name: 'Dozing Claude', price: 0 },
  { key: 'stunned', name: 'Flat Claude', price: 0 },
  // FREE SINCE 1.53.1, because it is the quiet scene's fallback now (SLOTS) and a fallback has to be
  // free. It was 1,000 on the burning scene's shelf until then. A record that bought it keeps its
  // `spent`, and `owns` answers yes for a free drawing anyway, BUT THAT ALONE LOSES ONE THING: a
  // buyer who never pressed it in the burning scene was wearing it there only because wornSlots
  // puts a BOUGHT drawing on by itself, and a free one is not bought. That is what FREED and
  // carryFreed (by wornSlots) are for
  { key: 'float', name: 'Floating Claude', price: 0 },
  { key: 'blackhole', name: 'Black hole Claude', price: 10000 },
  // `digging` (100K, the working scene's second cell) and `stocking` (1K, the pool) STOOD HERE
  // until 1.58.0 and are in RETIRED now (see there)
  { key: 'merry', name: 'Merry Claude', price: 1000 },
  // THE QUIET SCENE'S SECOND DRAWING AGAIN (1.60.0), from the owner's GIF of 2026-12-24: the
  // Claude in a scarf eating a fish-shaped bun. It takes the cell the sleeping Claude left empty
  // in 1.58.0, so it is an alternative to the floating one, and the mascot of a reader who does
  // not buy it does not change. Eight frames, which is the 10K rung (PRICES), the black hole's
  { key: 'fishbun', name: 'Fish-bun Claude', price: 10000 }
].map((s) => Object.freeze(s)));

// --- THE SECOND SHELF: the panel themes ---------------------------------------------------------
//
// Catalog rows of exactly the shape above, discovered from themes/ rather than written here. Each
// one carries its own `slot` (`theme:forest`), which is what makes two prefixes possible without a
// `kind` field on the wire: a row knows which prefix it belongs to and `slotOf` asks the row.
//
// THE PRICES ARE COUNTED AND NOT DECLARED. A theme's meta carries no price at all; the register
// counts the pictures it ships (frame, floor, badge) and reads the rung off that count, which is
// the same discipline the mascot ladder keeps and the same reason: a price nobody writes down
// cannot drift. The check below ITEMS holds these to the same four rungs, so a theme that somehow
// priced itself off the ladder refuses to load exactly as a drawing would.
//
// EVERY ONE OF THEM IS SOLD, except the free one, which is the panel as it has always looked. That
// row is on the shelf rather than off it for the reason the free drawings are on the first shelf:
// a shelf showing only what is on sale cannot tell "has not bought a theme" from "prefers the one
// that was always there"
const THEMES = Object.freeze(themes.items().map((t) => Object.freeze(t)));

// Which theme a reader who has chosen nothing is on. The register's, not this file's: naming it
// here would be the one shared file that knows a theme's name
const THEME_FREE = themes.FREE;

// The second prefix as a string, for `kindOf` below
const THEME_PREFIX = themes.PREFIX + ':';

// WHAT AN OWNED KEY LOOKS LIKE, under any prefix, including one no build has shipped yet. `clean`
// keeps a key of this shape that it has no row for (see there), so this is a promise made to every
// LATER build: whatever it sells, an older window will carry the receipt rather than drop it.
// It may be narrowed by nobody and widened only knowing that every build back to 1.49.0 drops a
// key outside it. The load check under the catalog holds every row this build sells to it.
//   prefix  `mascot`, `theme`, `npc`, and whatever comes next
//   name    a drawing's key, a theme's directory (themes/registry.js ID_RE), a sprite's key
const OWNED_KEY_RE = /^[a-z][a-z0-9]{0,15}:[a-z0-9][a-z0-9_-]{0,63}$/;
// ...and the ceiling on how many such keys a record may carry. Shared by every prefix, so a
// hand-edited store cannot get 64 per prefix by inventing prefixes
const UNKNOWN_KEY_CAP = 64;
// ...and the record keys this build DOES have a row for, so the pass-through can tell "this build
// has never heard of it" from "this build decided about it". Filled in below the catalog
const KNOWN_SLOTS = Object.create(null);
// A key this build cannot name and must not drop. The one test, asked by `clean` and `ownedList`
function foreignKey(k) {
  return !KNOWN_SLOTS[k] && OWNED_KEY_RE.test(k);
}

// ...and what the preference stores the chosen theme under. It shares one object with the scenes
// and the pool (extension.js, globalState), so like POOL_ID it may not collide with a scene's id,
// which is asserted at load below
const THEME_ID = 'theme';
// The heading over the shelf's last block. Three words on the screen and not one more: a theme's
// cell carries a tag and a label the way a drawing's does, and the NAME of each theme is in its
// aria-label rather than printed, because this product does not grow text for a decoration
const THEME_NAME = 'Panel';
const THEME_WHEN = 'Behind everything';

// --- THE THIRD SHELF: four of the agents' appearances -------------------------------------------
//
// Catalog rows of exactly the shape the first two shelves have, so one record, one merge and one
// set of refusals cover them. What is written here is WHICH appearances are sold and what they are
// CALLED; the price is counted off the sprite sheet (rungOf, above) and the drawing itself is
// sprites.js's. The name is what the appearance picker reads out on a priced cell ("Machete
// Claude, 100,000 credits"), and it rides the push for that (npcPrices, below).
//
// ONLY THE FOUR. Every other appearance is free and stays free (the header counts them), which is
// the rule the header states: nothing that was free has a price put on it. These four are the
// exception and the exception is paid for in `grant` rather than taken from anybody -- the first
// two shipped free in 1.45.0 and were unreachable in the picker until 1.47.0, the other two
// shipped free in 1.48.0, and every reader already wearing one of the four is handed it for
// nothing.
//
// WHY THE SPACEWALKERS SPLIT TWO OFF FROM SIX. The eight recolours arrived together and the first
// six are what a fresh roster is dealt from (webview.js, NPC_ORDER): six bodies in six plain
// colours, which is a set a reader can tell their agents apart by at a glance. The NEBULA and the
// GRADIENT are not plain colours and were never going to be dealt: next to the six they read as
// the two somebody picked rather than the two that were handed out. So what makes them rare is
// that they are not in the deal, and the price is what the shelf is for -- they are the bottom
// rung (four frames, 1K) and the cheapest thing in this file, because the ladder is read off how
// much was drawn and nothing else. Rarity is not a price here. It is "you have to go and get it".
//
// WHY A LIST HERE AND NOT A DISCOVERY like the themes'. A theme is a directory that exists in
// order to be sold; an appearance is one of the drawings that exist in order to be worn, and which
// of them is on the price list is a DECISION. There is nothing in a sprite sheet to read it off,
// and a `price: true` in sprites.js would put the shop inside the roster's own catalog.
//
// The third prefix, for the places that have to tell one shelf's key from another's (`kindOf`)
const NPC_SLOT = 'npc';
const NPC_PREFIX = NPC_SLOT + ':';
const CREW = Object.freeze([
  { key: 'crab_machete', name: 'Machete Claude' },
  { key: 'crab_snowboard', name: 'Snowboard Claude' },
  { key: 'crab_astro_rainbow', name: 'Rainbow Claude' },
  { key: 'crab_astro_cosmic', name: 'Cosmic Claude' }
].map((c) => Object.freeze(Object.assign({}, c, {
  slot: NPC_PREFIX + c.key,
  price: rungOf((npcSheets[c.key] || {}).idleFrames)
}))));
// THERE IS NO HEADING FOR IT ANY MORE. `Crew` / `Worn by an agent` stood over its block on the Shop
// screen until 1.55.0; the block left that screen (see THE THIRD PREFIX above), and the sheet it is
// sold in now already says whose appearance is being chosen in its own title.

// SOLD ONCE AND NO LONGER OFFERED. It was here, empty, before anything was in it, so that nobody
// would have to invent it on the day: `clean` below believes only keys it knows, so an item simply
// deleted from ITEMS would be cleaned out of the records of everyone who paid for it. An item
// leaving the shop MOVES HERE, and every row here carries `retired: true` because this list puts it
// there (below), so a row cannot be moved in and forget the flag `whyNot` refuses on.
//
// A ROW HERE IS A RECEIPT AND NOTHING ELSE, since 1.58.2. Its key stands in no scene (SLOTS) and
// not in the pool (POOL), and the check under the catalog refuses it if it does, so nothing can
// draw, wear or play it: wornSlots puts the scene's free drawing on in its place, whyNotWear and
// whyNotPool refuse it, randomPool never reaches it, `view` never lists it, and `whyNot` refuses its
// purchase to everybody, its owners included. What stays is the record: the key in `owned` and the
// price in `spent`, which `clean` and `merge` keep because the row is still in CATALOG, so the
// balance of whoever bought one does not move by a credit. That is the whole reason the row is here.
//
// THE THREE, AND THE TWO CALLS THAT PUT THEM HERE, both the owner's and both on 2026-12-24:
//
//   1.58.0   taken off the price list, because the owner judged the drawings not good enough to
//            sell. Whoever had bought one kept it, the way a retired theme is kept
//   1.58.2   taken from their owners as well, on the owner's word the same day: every scene that
//            held one shows its default drawing again. The pictures left the extension with them
//            (the three mascot-*.png, and their wiring in html.js, extension.js and styles.js)
//
//   sleep      the sleeping Claude, the bed one. Was the quiet scene's second cell, 1K
//   digging    the digging Claude. Was the working scene's second cell, 100K, the only first-shelf
//              drawing ever sold on that rung
//   stocking   the first of the two stockings, was in the pool, 1K. The merry one stays on sale:
//              the owner judged it the better of the two
//
// They are not to come back, on sale or otherwise. Their source GIFs stay in docs/sprite-sources/.
//
// AND THE SECOND SHELF DOES NOT DO THIS, ON PURPOSE. A retired THEME is still worn by whoever bought
// it (2026-11-26, five themes taken off the price list): the shelf draws it for its owner as the
// ordinary owned cell and refuses it to everybody else at the purchase. A retired DRAWING is worn by
// nobody. The two shelves differ because the owner decided them differently, on different days, and
// NEITHER IS TO BE "FIXED" TO MATCH THE OTHER. Bringing the themes into line would take from their
// buyers something the owner let them keep; bringing these three back would show what the owner
// took away.
//
// HOW EACH SHELF RETIRES A ROW also differs, and that part is the shelf and not the decision:
//
//   a drawing   is written down here, so leaving the shop means moving between two lists in this
//               file, and this list is what sets its flag. Its row stays in the catalog either way
//   a theme     is a directory, and nothing in this file names one. There is no list to move it
//               to, and taking the directory away would take its CATALOG row with it -- which is
//               the row `owns` answers off, so the reader who bought it could no longer wear it
//
// So a theme says so in its own meta (`retired: true`, themes/README.md), the register carries that
// onto its row, and the row stays in the catalog, drawn for its owner and for nobody else
// (webview.js, shopThemeCellHtml, and the reversal there).
//
// AND NOTHING IS REFUNDED, on either shelf. For the themes that was asked and settled on 2026-11-28,
// for two reasons:
//
//   there is nothing to refund   a withdrawal takes nothing away. The directory stays, `owns` goes
//                               on answering yes, the CSS is still served, the panel still wears
//                               it. What was bought is still had, in full
//   it would cost this file its one invariant   MONEY MOVES ONE WAY HERE (`netOf` below can never
//                               return a positive number), and a refund means either breaking that
//                               or writing a once-only marker into the record. TWO WINDOWS SHARE
//                               THAT RECORD: a marker that has to be applied exactly once, by
//                               whichever window reads it first, is the double-credit bug this
//                               file's whole merge discipline exists to avoid (see `merge` and
//                               `kept`, and the 372,000 bug the header tells)
//
// 1.58.2 does take something away, so the first reason does not cover these three; the second one
// still does, and nothing was refunded for them either.
//
// So there is no refund path in this module and there is not to be one. If a THEME is ever taken
// away from a reader for real -- a DIRECTORY deleted rather than retired -- that is the heavier
// decision themes/README.md section 7 names, and it would have to be answered then and not here.
const RETIRED = Object.freeze([
  { key: 'sleep', name: 'Sleeping Claude', price: 1000 },
  { key: 'digging', name: 'Digging Claude', price: 100000 },
  { key: 'stocking', name: 'Stocking Claude', price: 1000 }
].map((s) => Object.freeze(Object.assign({}, s, { retired: true }))));

// --- THE FIVE SCENES ----------------------------------------------------------------------------
//
// What the reader sees is five moments, and these are the ones they named: quiet, typing, working
// under a load that is building, burning through it, and spent. Each one is a SLOT holding one
// drawing, with the free drawing it has always held and whatever else may go in it.
//
// THE ORDER IS THE LADDER. The shelf draws them in this order (two abreast where there is room,
// then the next row) and `when` says HOW HARD THE ACCOUNT IS BEING DRIVEN, so reading it runs from
// "nothing answered" to "overloaded". It is a ladder of LOAD and not of the limit, which is the one
// thing about these five strings that is not a preference (see `when` below). Quiet stands first
// because it is the one scene that is not on that ladder: it crosses two steps and what it answers
// is the activity.
//
// ONE SCENE IS ONE RUNG, and that is the whole mapping (2026-11-25). webview.js's MASCOT_ART has
// five entries keyed by the five ids below and holds the drawing each rung falls back to; the
// reader's own choice is read over it. There is no second axis and no table of cells any more.
// test/panel-css.test.js requires shop.js and asserts the two lists are identical, in order and in
// fallback, so a sixth scene here fails there rather than quietly reaching nothing.
//
// IT TOOK THREE VERSIONS TO GET THE AXIS RIGHT and the three are worth keeping because each was
// wrong in a way the next one could not see:
//
//   1.36.1 and before   the step was how much of a limit was gone, crossed with whether a reply
//                       had landed. Four steps by two columns, and the working step's busy cell
//                       belonged to no scene at all, so a reader who put the laptop crab in the
//                       scene labelled `Replies landing` was shown a different drawing while
//                       replies were landing. They reported it.
//   1.37.0              that cell was given a scene of its own, which fixed the report and left
//                       the axis alone. `Limit used up` was then printed under a weekly bar
//                       reading 19%, because for an account with no five-hour window the number
//                       behind it was a weekly PACE and not a percentage of anything. Reported
//                       within a day. 1.38.0 reworded the four rungs to say load instead.
//   1.39.0              the owner said what the five had always been meant to be: nothing
//                       running, something running, a lot of it, harder than that, and genuinely
//                       overworked. One ladder read off recent activity (webview.js, drive.js).
//                       The two kinds of account stopped mattering, because what is measured is
//                       the machine's own work and not a limit.
//
// The lesson the first two share: the words under these names described a ladder the code was not
// climbing. Changing the words was treating it twice. The third change moved the ladder.
//
// `when` IS A RUNG and not a description of the activity. Typing and working are both "a reply is
// landing" and what tells them apart is how much of it there is, so stating the activity twice
// would leave one of the two rows with nothing to say. Quiet is the exception and may name the
// activity, because at the bottom of the ladder there is none.
//
// AND IT MAY NOT NAME A PERCENTAGE, A LIMIT OR A TIME. `drive` is a rate against the plan's weekly
// budget, and this account's own measured spend per dollar runs 0.054 to 0.068 against the 0.0364
// the code scales by (weekly.js REFERENCE_RATE, whose own header says the figure is not a
// constant). The ladder is sound and the conversion is not, so "two hours left" is a sentence this
// file may not write. The bar on the panel says how much of the limit is gone; this line says how
// hard the machine is working. They are not answers to one question.
//
// IT IS SHORT because of where it is drawn, under the scene's name in one cell of a two-column
// grid: 132.5px of 10.5px text at the sidebar width this panel is built for, and a line that
// ellipsizes explains nothing (measured 2026-11-24, docs/shop-spec.md section 3-1b; the earlier
// "about 90px" here predated the two-line heading)
//
// QUIET FALLS BACK TO THE FLOATING CLAUDE SINCE 1.53.1. `free` is what a reader
// who has pressed nothing sees, and the quiet scene is the one the panel is in most of the time, so
// that drawing is the most looked-at thing in this product: changing it redraws every installed
// copy without anybody pressing anything. That is why it only ever moves on the owner's word, and
// on 2026-12-17 the owner moved it: the extension was renamed Claude Usage Astro that day and the
// spacewalking Claude became its face, so it is what the panel shows at rest.
// IT REPLACED THE SMALL ONE RATHER THAN JOINING IT, which is the shelf's geometry and the owner's
// choice between the two: a third cell makes every row three wide (64px cells become 41.5, and the
// empty `Soon` cells go from four to nine). A reader who had chosen the small one is moved to the
// floating one at activation (carryFreed, SUCCEEDED: it was a choice of the scene's free drawing),
// and its row left ITEMS (see there). The sleeping Claude (2026-11-20) was the second cell until
// the owner withdrew it (1.58.0 from the shop, 1.58.2 from its buyers too; RETIRED), and a stored
// `quiet: 'sleep'` needs no carrying: wornSlots reads it against `opts` on every push, finds it
// missing and puts `free` on, and writes nothing (an entry in SUCCEEDED would be a write for the
// same answer). THE SECOND CELL WAS EMPTY FOR ONE RELEASE and holds the fish-bun Claude since
// 1.60.0, the owner's new drawing for it (ITEMS). A new key and not the old one: a receipt for the
// sleeping Claude buys nothing in this cell.
// The floating Claude ALSO stays in the burning scene, where it was sold until now: it is free, and
// a free key may stand in two scenes (see below), so whoever put it there keeps it there.
//
// THE WORK SCENE SOLD NOTHING UNTIL 1.48.0 and its second cell was `coding`, a drawing the typing
// scene also holds. That was a STOPGAP and was written down as one when the scene arrived: there
// was no new drawing for it, so it borrowed the one next door, and the note said reversing it
// would be one word (docs/shop-spec.md, 3-1b). The word was `digging`.
// AND IT SELLS NOTHING AGAIN, since the owner withdrew `digging` (1.58.0 from the shop, 1.58.2 from
// its buyers too; RETIRED). The working scene is the snowball alone, for everybody, and a stored
// `work: 'digging'` falls back to it the way a stored `quiet: 'sleep'` does (above). A new drawing
// for that cell is the owner's to give.
//
// REPLACED AND NOT ADDED, which is the measurement rather than the taste. A third cell would make
// the shelf three wide, and the shelf is a rectangle as wide as its widest scene: ten cells at
// 64px become ten at 41.5 (-35%) and the four empty `Soon` slots become nine. What is bought for
// that is a cell holding a drawing that is already on the screen one row up.
//
// WHAT THE RULES ABOVE STILL REQUIRE of a scene that sells something: a scene's `free` must be
// free, and a PRICED key may stand in only one scene (`shopForSale` in webview.js walks the shelf
// without de-duplicating, and one priced key in two scenes would put the single aiming bar on two
// cells). No scene sold anything from 1.58.2 until the fish-bun Claude went into quiet (1.60.0),
// and the check below the catalog asks both of every key a scene holds.
// `coding` is free and may still be shared, and it is not: it stands in typing alone now.
// The id is `work` and not `working`, because `working` is already a step's name and a drawing's
// key and a third meaning would make a typo in the rung table invisible (webview.js, MASCOT_ART).
// 1.57.0 TOOK THE DESK OUT OF THREE CELLS (the owner: the two desk drawings were badly made and
// were to go). `working` stood in typing's second cell and in work's first, `despair` in burn's
// first. The two fallbacks were replaced by two of the owner's new drawings and typing's second
// cell was LEFT EMPTY rather than given a drawing that is already on the shelf: every drawing now
// stands in one scene except the floating Claude, whose second place is the one readers bought.
const SLOTS = Object.freeze([
  { id: 'quiet', name: 'Quiet', when: 'Nothing answered', free: 'float', opts: ['float', 'fishbun'] },
  { id: 'typing', name: 'Typing', when: 'Light load', free: 'coding', opts: ['coding'] },
  { id: 'work', name: 'Working', when: 'Steady load', free: 'snowball', opts: ['snowball'] },
  { id: 'burn', name: 'Burning', when: 'Heavy load', free: 'dozing', opts: ['dozing', 'float'] },
  { id: 'spent', name: 'Spent', when: 'Overloaded', free: 'stunned', opts: ['stunned'] }
].map((s) => Object.freeze(Object.assign({}, s, { opts: Object.freeze(s.opts) }))));

// --- THE POOL: DRAWINGS WITH NO SCENE -----------------------------------------------------------
//
// A scene is a condition: nothing answered, a reply landing, the limit nearly gone, the limit gone.
// The pool is the absence of one. What is in it turns up now and then, for a few seconds, and then
// is not there any more, and the whole of it is that there is no rule to find. It holds four and
// there are two drawings in it since 1.58.2; the other two cells are empty on the shelf for the same
// reason the scenes' spare cells are, and nothing can be bought or stored under them.
//
// IT IS NOT A SCENE AND IT IS NOT A FIFTH SLOT, which is a shape decision and not a label. A slot
// holds exactly ONE drawing and always has one, because a moment the panel can be in must always
// have something to draw. The pool holds a SET, it may be empty, and empty is a legal and useful
// state: it is how a reader who does not want the panel changing under them turns the whole thing
// off, in the one place they would look for it. Those are different objects and one name for both
// would be a slot whose rules only half apply.
//
// NOTHING IS WON BY IT. Everything in here is free and stays free (see `price` below, and the
// header's rule about the single price): paying for a drawing nobody can summon would be the worst
// thing in this file. No credit is earned, spent or held by its appearing, nothing is recorded, and
// the timer that shows it is the window's own and reads nothing but a clock (webview.js).
const POOL_ID = 'pool';                 // what the preference stores the chosen set under
const POOL_NAME = 'Random';
// `when` answers the same question the scenes' does, with the only honest answer there is. The
// screen may not be told the rest (which steps it skips, how rare): that is the panel explaining
// itself, and this product does not do that on screen (docs/game-panels.md)
const POOL_WHEN = 'Now and then';
const POOL_CELLS = 4;                   // how many fit on the shelf's last row
// The two stockings joined the black hole in 1.57.0 (see ITEMS). The first of them, `stocking`, left
// this list in 1.58.2 (RETIRED). A stored set that still names it needs no carrying: randomPool walks
// this list and nothing else, so the name simply stops being played, and nothing is written
const POOL = Object.freeze(['blackhole', 'merry']);

const OPS = Object.freeze(['buy']);

// EVERYTHING THE SHOP HAS EVER SOLD, both shelves, in the order a record is read in. Every rule
// below that walks "the catalog" walks this, which is what keeps the two prefixes from being two
// shops: one `owned`, one `spent`, one merge, one set of refusals.
// The order is fixed (the first shelf, then what it has retired, then the second, then the third),
// so `ownedList` reads the same whichever window wrote the record
const CATALOG = Object.freeze(ITEMS.concat(RETIRED).concat(THEMES).concat(CREW));

const BY_KEY = new Map(CATALOG.map((s) => [s.key, s]));
const BY_SLOT = new Map(SLOTS.map((s) => [s.id, s]));
function itemOf(key) { return (typeof key === 'string' && BY_KEY.get(key)) || null; }
// A ROW KNOWS WHICH PREFIX IT BELONGS TO, which is the whole of what a second and a third prefix
// cost. The first shelf's rows carry none, because they are the ones that were here before there
// was more than one and a field added to them would be a field in every record that ever quoted
// one; the other two shelves' rows carry `slot`. A key the catalog has no row for falls back to the
// first prefix, so a stored `mascot:something` from a build that sold it still reads.
// `retired` is on the second shelf's rows for the same reason, and on the first shelf's rows ONLY
// IN RETIRED, where that list sets it (1.58.0). A drawing still on sale carries no such field, so it
// reads as false there and off the third shelf
function slotOf(key) {
  const it = itemOf(key);
  return (it && it.slot) || (SLOT + ':' + key);
}
for (const s of CATALOG) {
  const k = slotOf(s.key);
  // A row outside the shape would be a key every other installed build drops on sight
  if (!OWNED_KEY_RE.test(k)) throw new Error('shop: ' + k + ' is not the shape an owned key has (OWNED_KEY_RE)');
  KNOWN_SLOTS[k] = 1;
}

// --- WHICH SHELF A KEY IS OFF, ASKED IN ONE PLACE -----------------------------------------------
//
// *** THIS FUNCTION EXISTS BECAUSE `it.slot` WAS THE TEST FOR "IS THIS A THEME". ***
//
// With two shelves that was true by accident: only the second shelf's rows carried a `slot`, so
// `it.slot` meant "not the first shelf" and "the second shelf" at the same time. A THIRD shelf
// splits those two sentences apart, and every reader of the old one would have gone on believing
// the second. The worst of them was `settle`, which wears what was just bought if `bought.slot`:
// buying the machete crab would have written `crab_machete` into the panel's THEME preference, and
// the panel would then have tried to wear a theme that does not exist.
//
// So the test is the PREFIX, stated once, and nothing outside this block reads `slot` to decide
// what a row is. The prefixes are the three constants above, so a fourth shelf is one line here
// and a compile error at the three call sites rather than a silent fourth meaning.
// The three answers are the three prefixes themselves, read from where each one is already
// declared, so there is no second spelling of any of them in this file
function kindOf(key) {
  const it = itemOf(key);
  if (!it) return null;                                        // nothing is sold under that name
  if (!it.slot) return SLOT;                                   // the first shelf carries no slot
  if (it.slot.indexOf(THEME_PREFIX) === 0) return themes.PREFIX;
  if (it.slot.indexOf(NPC_PREFIX) === 0) return NPC_SLOT;
  return SLOT;
}
// ...and the one question two of the three call sites actually ask
function isTheme(key) { return kindOf(key) === themes.PREFIX; }

// every price has to be one of the table's or nothing at all, or the rule above is a comment
// rather than a rule. ALL THREE SHELVES: the second counts its own rungs (themes/registry.js) and
// the third counts frames off a sprite sheet (rungOf), and this is what stops either count from
// inventing one. A row whose price came back null, because the sheet it was counted off is missing
// or has a frame count no rung matches, fails here rather than being drawn for nothing
for (const s of CATALOG) {
  if (s.price !== 0 && PRICES.indexOf(s.price) < 0) throw new Error('shop: ' + s.key + ' is priced outside the table');
}
// ...and a retired drawing has to have been SOLD. A free drawing is owned by every reader, so
// retiring one would hide it from nobody, and `clean` keeps only priced keys, so the promise this
// list makes (what was bought stays bought) would have nothing to keep. A free drawing that is to go
// leaves ITEMS and its scene altogether, as the small Claude and the desk pair did
for (const s of RETIRED) {
  if (!s.price) throw new Error('shop: ' + s.key + ' is retired and was free, so nobody could have bought it');
}
// ...and the third shelf's rows have to be drawings that EXIST, which is the one thing its list
// above cannot check for itself: a typo in a key would otherwise be a cell with no sprite in it and
// a price counted off `undefined`. It is also the shelf's whole purpose, since nothing is worn here
// and the drawing is the thing bought
for (const c of CREW) {
  if (!npcSheets[c.key]) throw new Error('shop: ' + c.key + ' is on the crew shelf and is not an appearance');
  if (!c.price) throw new Error('shop: ' + c.key + ' is on the crew shelf for nothing, which is what free already is');
}
// and two rows may not claim one key: `owned` is keyed by it. ACROSS ALL THREE SHELVES, because the
// wire carries a bare key and `itemOf` is the only thing that resolves one: a theme called `float`
// would otherwise be bought by pressing a drawing
(function () {
  const seen = Object.create(null);
  for (const s of CATALOG) {
    if (seen[s.key]) throw new Error('shop: two rows claim the key ' + s.key);
    seen[s.key] = 1;
  }
  // ...and two rows may not claim one record key either, which is a different statement once there
  // are two prefixes: a second shelf that forgot its prefix would collide with the first
  const slots = Object.create(null);
  for (const s of CATALOG) {
    const k = slotOf(s.key);
    if (slots[k]) throw new Error('shop: two rows claim the record key ' + k);
    slots[k] = 1;
  }
  if (BY_SLOT.size !== SLOTS.length) throw new Error('shop: two slots claim one id');
  // the themes share the scenes' preference object, so their key may not be a scene's (the pool is
  // held to the same rule a few lines down), and there has to be a free theme for a reader who has
  // bought nothing to be on
  if (BY_SLOT.has(THEME_ID)) throw new Error('shop: the themes and a scene claim the id ' + THEME_ID);
  if (THEME_ID === POOL_ID) throw new Error('shop: the themes and the pool claim one id');
  if (THEMES.length && !itemOf(THEME_FREE)) throw new Error('shop: no theme is free, so nothing can be worn by default');
  if (THEME_FREE && itemOf(THEME_FREE).price) throw new Error('shop: the fallback theme is priced');
  // ...and a slot's options have to be rows, its default has to be one of its own options, and
  // that default has to be free: a slot whose fallback had a price would be a slot a reader who
  // bought nothing could not fill at all
  // ...and a drawing that stands in MORE THAN ONE scene has to be free, which is the condition the
  // fifth scene arrived under (docs/shop-spec.md, 3-1b). `shopForSale` in webview.js walks the whole
  // shelf without de-duplicating and the one aiming bar is chosen by KEY alone, so a priced key
  // standing in two scenes would put that bar on two cells at once and break "there is one mark on
  // the whole screen". Free keys may be shared and one is: `float` stands in quiet and in burn
  // (`working` stood in typing and in work until 1.57.0 took it out).
  // It throws here rather than only being tested because every other rule in this block does, and a
  // rule that lives in a test is a comment with a test beside it.
  const inScenes = new Map();
  for (const s of SLOTS) {
    if (s.opts.indexOf(s.free) < 0) throw new Error('shop: ' + s.id + ' falls back to something it does not hold');
    for (const k of s.opts) {
      const it = itemOf(k);
      if (!it) throw new Error('shop: ' + s.id + ' holds ' + k + ', which is not a row');
      // ...AND IT HAS TO BE OFF THE FIRST SHELF. A scene is a moment the mascot box is drawn in, so
      // what goes in it is a mascot drawing: a theme is worn by the whole panel and an appearance is
      // worn by an agent, and neither has anything the 88x74 box could draw. This was free with two
      // shelves (a scene's key resolving to a row at all meant the first shelf) and is a statement
      // now that there are three
      if (kindOf(k) !== SLOT) throw new Error('shop: ' + s.id + ' holds ' + k + ', which is not a mascot drawing');
      if (k === s.free && it.price) throw new Error('shop: ' + s.id + ' falls back to something priced');
      if (inScenes.has(k) && it.price) {
        throw new Error('shop: ' + k + ' is priced and stands in both ' + inScenes.get(k) + ' and ' + s.id);
      }
      inScenes.set(k, s.id);
    }
  }
  // ...and the pool: its key may not collide with a scene's (they share one preference object), it
  // may not outgrow the row it is drawn on, everything in it has to be a row of the catalog, and
  // nothing in it may ALSO belong to a scene. That last one is the rule worth stating: a drawing
  // that is both a scene's answer and a random one would turn up meaning "this is the state" and
  // meaning "this is nothing" and the reader could not tell the two apart.
  if (BY_SLOT.has(POOL_ID)) throw new Error('shop: the pool and a scene claim the id ' + POOL_ID);
  if (POOL.length > POOL_CELLS) throw new Error('shop: the pool holds more than its row shows');
  for (const k of POOL) {
    const it = itemOf(k);
    if (!it) throw new Error('shop: the pool holds ' + k + ', which is not a row');
    // and off the first shelf, for the reason a scene's drawings have to be: this one is drawn in
    // the same box, over whatever is in it
    if (kindOf(k) !== SLOT) throw new Error('shop: the pool holds ' + k + ', which is not a mascot drawing');
    // A POOL ITEM MAY BE PRICED, and the black hole is (10K, PRICES). It reads oddly at first,
    // since nobody can summon it to look at what they bought, and the answer is that randomPool
    // already filters by ownership: an unbought pool drawing is not in play, so buying it is what
    // puts it in play, which is the same bargain a scene's drawing makes. What it may NOT be is
    // the only thing in the pool while unbought AND the pool's whole default, which is checked a
    // line down rather than here: nothing stored means everything OWNED is in play, so a reader
    // who has bought nothing has an empty pool and sees nothing rather than a teaser.
    for (const s of SLOTS) {
      if (s.opts.indexOf(k) >= 0) throw new Error('shop: ' + k + ' is both a ' + s.id + ' drawing and a random one');
    }
  }
  // ...and the other way round: EVERY DRAWING ON SALE STANDS IN A SCENE OR IN THE POOL. A drawing in
  // neither is a row nobody can reach: bought, it would be worn nowhere
  const standsSomewhere = (key) => POOL.indexOf(key) >= 0 || SLOTS.some((sc) => sc.opts.indexOf(key) >= 0);
  for (const s of ITEMS) {
    if (!standsSomewhere(s.key)) {
      throw new Error('shop: ' + s.key + ' stands in no scene and not in the pool, so nobody can wear it');
    }
  }
  // ...and A RETIRED ONE STANDS IN NEITHER (1.58.2). That is the whole of what withdrawing it means:
  // its owners keep the receipt and not the drawing (RETIRED), and the only thing that could put it
  // back on a panel is its key in a scene or in the pool, so that is what is refused. Its pictures
  // left the extension with it, so a key let back in would also be a cell drawn with no picture
  for (const s of RETIRED) {
    if (standsSomewhere(s.key)) {
      throw new Error('shop: ' + s.key + ' is withdrawn and may not stand in a scene or in the pool');
    }
  }
})();

// --- the record ---------------------------------------------------------------------------------
//
//   owned  slot -> 1, for everything bought. A key is only ever 1: a count would mean something
//          nobody can buy twice
//   spent  credits this record has paid, ever. IN the record, so a dropped purchase charges nothing
//   moves  accepted moves. The merge clock: it only ever grows, so of two copies the one with more
//          moves is the later one, and a window writes exactly one record per move count, which is
//          what makes (moves, by) the record's name
//   by     the window that last wrote it. The host fills it in; this module invents nothing
//
// WHICH DRAWING IS IN WHICH SCENE IS NOT IN HERE. That is a preference and this is money: a reader
// changing their mind may not rewrite the record that says what they paid, and `owned` answering
// "what was bought" while a second field answered "what is worn" is one fact with two homes. The
// preference lives in globalState beside the nicknames and the agents' appearances
// (extension.js), and `wornSlots` below is what the two of them mean together.
const REC_FIELDS = Object.freeze(['moves', 'spent']);

// Empty, and that is the rule rather than an omission (see the header). The market's is empty for
// the same reason and the forge's is not, because the forge has lifetime figures a dropped attempt
// would walk backwards. There is no such figure here
const MAX_FIELDS = Object.freeze([]);

// What `clean` will believe. A figure outside these is not one `save` could have produced, so it
// reads as nothing at all: without them a hand-edited store can set `moves` to 1e15 and win every
// merge forever, which would leave every real window told that another window moved first.
// A purchase a second for thirty years is 1e9, and 1e15 credits is a trillion of the one item
const REC_CEIL = Object.freeze({ moves: 1e9, spent: 1e15 });

function fresh(by) {
  return { by: by == null ? '' : String(by), owned: {}, moves: 0, spent: 0 };
}

// THE ONE PLACE THAT ANSWERS "do they have it". Free is had by everyone from the first launch and
// is never in a record, priced is had only if the record says it was paid for. Asked by the screen,
// by the purchase rule, and by the slot resolver below, so two answers here would be two shops
function owns(rec, key) {
  const it = itemOf(key);
  if (!it) return false;
  return !it.price || !!(rec && rec.owned && rec.owned[slotOf(key)]);
}
// ...and the same question off the push's own list, which is all a window has when it has not read
// the record (extension.js composes the push from both)
function heldIn(ownedSlots, key) {
  const it = itemOf(key);
  if (!it) return false;
  return !it.price || (ownedSlots || []).indexOf(slotOf(key)) >= 0;
}
// The slots a record holds, in the catalog's own order rather than the object's: the same record
// has to read the same whichever window wrote it, and insertion order is whoever bought first
function ownedList(rec) {
  const out = [];
  for (const s of CATALOG) {
    if (s.price && rec && rec.owned[slotOf(s.key)]) out.push(slotOf(s.key));
  }
  // ...and the keys with no row in this build, which `clean` keeps (see there). They are sorted
  // rather than left in insertion order for the reason the catalog rows are walked in the
  // catalog's order: the same record has to read the same whichever window wrote it. Leaving them
  // out would be worse than a cosmetic bug -- `same()` is what decides whether there is a write to
  // make, and two records differing only in one of these would be called equal. And `newer` breaks
  // its last tie on this list's length, which is what lets the window that still holds one win
  // back the record an older build wrote without it
  const un = [];
  for (const k in (rec && rec.owned) || {}) {
    if (rec.owned[k] && foreignKey(k)) un.push(k);
  }
  return out.concat(un.sort());
}

// A stored record, field by field, or null for a reader who has never opened the shop. Only these
// fields travel, and the record is REBUILT rather than copied, so a "__proto__" in the stored JSON
// cannot ride along. The host calls this at the storage boundary, the way credits.js calls
// market.clean.
//
// `owned` takes the PRICED keys this build knows (ITEMS, RETIRED and the other two shelves), and
// that is the same rule that makes an empty shelf slot unbuyable: there is no key for it to be
// bought or stored under. A free drawing is dropped rather than kept, because `owns` already
// answers yes for it and a record that held it could be edited into one that does not.
// ...and, capped, the keys it has NO row for, as receipts it carries and never honours (below).
function clean(rec) {
  if (!rec || typeof rec !== 'object') return null;
  const out = fresh(REPLICA_RE.test(rec.by) ? rec.by : '');
  for (const k of REC_FIELDS) {
    const n = rec[k];
    out[k] = (Number.isSafeInteger(n) && n > 0 && n <= REC_CEIL[k]) ? n : 0;
  }
  const src = (rec.owned && typeof rec.owned === 'object') ? rec.owned : {};
  for (const s of CATALOG) {
    if (!s.price) continue;                           // free comes with the extension, not with a record
    if (src[slotOf(s.key)]) out.owned[slotOf(s.key)] = 1;
  }
  // ...AND EVERY KEY OF AN OWNED KEY'S SHAPE THAT THIS BUILD DOES NOT KNOW, under any prefix,
  // which is the one place this function keeps something it cannot name. Two reasons, either of
  // them enough:
  //
  // A NEWER BUILD SELLS WHAT THIS ONE HAS NEVER HEARD OF, and this build keeps running in every
  // window nobody has reloaded. Such a window rewrites this record on EVERY token write, not only
  // when it buys something (credits.js, createLedgerStore.record, merges storage through here and
  // writes the result back). Dropped here, a drawing or an appearance bought in the newer window
  // would vanish from the record while `spent`, a field and not a key, stayed: charged, and
  // nothing to show for it. See the block below this function for what that cost until 1.49.0.
  //
  // THE SECOND SHELF IS DISCOVERED, AND A DISCOVERY CAN FAIL. themes/registry.js drops a theme
  // whose accent slips under the contrast floor, whose CSS reaches out of its scope, whose meta
  // throws. Those are all edits somebody makes to a directory, and the SAME BUILD then reads a
  // record holding a key for it. This was the original reason the `theme:` prefix alone passed
  // through, and it is still a reason.
  //
  // IT MINTS NOTHING. `spent` is untouched, `owns()` still answers no for a key with no row (so
  // nothing unknown can be worn or drawn), and both halves of the trade are still in this one
  // record, adopted and dropped together. What is kept is the receipt. A key this build DOES know
  // never gets here: it was decided above, by its price, and the decision stands. The free theme
  // is free, and a record that held it could be edited into one that does not
  //
  // THE CAP IS WHAT `clean` WAS FOR. Without one a hand-edited store could hold a thousand keys
  // and this would copy them all. 64 is a power of two, several times the priced rows this product
  // has across all three shelves, so it does not truncate a real record, and it bounds the object.
  // The shape (OWNED_KEY_RE) bounds each key the same way, and it is also what keeps "__proto__"
  // and friends out, since none of them has a colon
  let extra = 0;
  for (const k in src) {
    if (!src[k] || out.owned[k] || !foreignKey(k)) continue;
    if (++extra > UNKNOWN_KEY_CAP) break;
    out.owned[k] = 1;
  }
  return out;
}

// *** WHAT AN OLDER WINDOW DID TO THIS RECORD, AND WHAT IS AND IS NOT FIXED. ***
//
// A window that is already open keeps the old code until it is reloaded (games/README.md,
// section 6). Up to 1.48.0, `clean` passed through unknown `theme:` keys and dropped every other
// key it had no row for. So an older window dropped a `mascot:` or `npc:` key bought in a newer
// one, and an earlier note here put the risk at "an old window that bought something after the
// upgrade". THAT WAS TOO NARROW. The older window does it on every token write: the credit sweep
// calls the ledger store's `record`, which merges storage through `clean` and writes the merged
// ledger back whole (credits.js, createLedgerStore). `spent` and `moves` survive, the key does not.
//
// The newer window still holds the key in its own copy of the ledger, and since the two records
// tie on moves, writer and spent, `newer` gives it to the longer `owned` and the next write puts
// the key back. So the key comes and goes while both windows are open. It is LOST for good if the
// newer window is reloaded at a moment when storage is the stripped copy, and then only a Crew
// appearance the reader is wearing comes back, through `grant` at activation.
// (Diagnosed 2026-12-04 by reproducing it, and the createHandler's `sync` now logs the keys a
// stored copy of the same record has lost, so the next report can be read off the log.)
//
// FROM 1.49.0 THE PASS-THROUGH COVERS EVERY PREFIX (clean, above), so this build carries what any
// later build sells. IT CANNOT REACH BACK. A 1.48.0 or older window that is still open keeps
// dropping keys it has no row for until it is reloaded, and nothing written here changes code
// already running. Rows added to the catalog from now on are only protected against windows on
// 1.49.0 or later.
//
// WHY NOT A SECOND LEDGER KEY, which is the one construction that would have survived the builds
// already installed (an unknown key at the top of the ledger is passed through untouched). It
// costs the rule this file is built on: the thing bought and the money it cost would be in two
// records that are adopted and dropped separately. That trade has not been made and should not be
// made quietly; the pass-through gets the same protection going forward without it.

// A record back into one this module will act on. Everything that can be wrong with a record is
// wrong in clean() rather than thrown: a missing one is a reader who has never bought anything
function load(rec) {
  return clean(rec) || fresh('');
}

// What the host stores. The same fields back out, so a record that goes through save(load(x)) is
// the record clean() believed
function save(rec) {
  return { by: rec.by, owned: Object.assign({}, rec.owned), moves: rec.moves, spent: rec.spent };
}

// Is `inc` the later of two records? More moves is later, full stop: a move only ever adds one and
// never takes it back, so this is a clock that cannot run backwards. A tie goes to the larger
// writer id, which is random per activation and so favours neither window and neither outcome: two
// windows buying in the same instant get one of the two purchases, not both.
// The last two comparisons only ever separate two records a hand-edited store put under the same
// pair, and they are here so the merge settles on one of them instead of two windows writing each
// other's copy back and forth forever. Same shape as market.newer and credits.js's forgeNewer
function newer(inc, cur) {
  if (!inc) return false;
  if (!cur) return true;
  if (inc.moves !== cur.moves) return inc.moves > cur.moves;
  if (inc.by !== cur.by) return inc.by > cur.by;
  if (inc.spent !== cur.spent) return inc.spent > cur.spent;
  return ownedList(inc).length > ownedList(cur).length;
}

// Are two records the same record? The host needs this to decide whether a merge changed anything
// and so whether there is a write to make at all (credits.js's mergeLedger asks the market exactly
// that question). Exported for that, and used nowhere in this file
function same(a, b) {
  if (!a || !b) return a === b;
  if (a.by !== b.by) return false;
  for (const k of REC_FIELDS) if (a[k] !== b[k]) return false;
  return ownedList(a).join() === ownedList(b).join();
}

// The later record, WHOLE. Nothing is lifted out of the loser and `owned` is not unioned: a union
// is the 372,000 bug wearing a different hat, because the item of a dropped purchase would stay
// while the `spent` that paid for it went with the record that lost.
// `owned` is copied rather than shared, so the result cannot be a record the host still holds
function merge(cur, inc) {
  if (!inc) return cur || null;
  const win = newer(inc, cur) ? inc : cur;
  const out = Object.assign({}, win, { owned: Object.assign({}, win.owned) });
  for (const k of MAX_FIELDS) {
    if (cur && cur[k] > out[k]) out[k] = cur[k];
    if (inc[k] > out[k]) out[k] = inc[k];
  }
  return out;
}

// Did the record THIS window wrote survive the merge? The host writes, reads the merged record back
// and asks this before it lets the purchase stand. The pair is (moves, by) and nothing else: a
// window writes exactly one record per move count, so that pair is the record's name. Comparing
// `spent` would answer a different question, and comparing the whole record would answer no when
// another window's merge had merely changed something else
function kept(mine, landed) {
  return !!mine && !!landed && landed.moves === mine.moves && landed.by === mine.by;
}

// What the shop has done to the balance. The host adds this the way it adds market.netOf, and it is
// never positive: this is the one direction money moves here
function netOf(rec) {
  return rec ? -rec.spent : 0;
}

// --- which drawing is in which scene ------------------------------------------------------------

// WHAT THE PREFERENCE AND THE RECORD MEAN TOGETHER, in one function, because every way of getting
// it wrong has to land in the same place. A stored choice can name a slot this build dropped, a
// drawing that slot does not hold, a drawing this build does not have at all, or a purchase whose
// record lost a merge in another window; a first launch has nothing stored; and the answer to all
// of those is the drawing the slot has always held. The host is the only thing that calls this and
// the screen and the panel are told the result, so no window works it out for itself.
//
// `ownedSlots` is the push's own list (`owned`), not a record: a window that has never opened the
// shop still has to be able to draw the right crab.
function wornSlots(ownedSlots, pref) {
  const out = {};
  for (const s of SLOTS) {
    const want = (pref && typeof pref[s.id] === 'string') ? pref[s.id] : '';
    if (s.opts.indexOf(want) >= 0 && heldIn(ownedSlots, want)) { out[s.id] = want; continue; }
    // NOTHING CHOSEN: what has been BOUGHT for this slot, and the free one otherwise. A purchase
    // that showed nothing until a second press would read as nothing having happened, and a reader
    // who then prefers the free drawing says so and is kept, because a choice is stored by name
    out[s.id] = s.free;
    for (const k of s.opts) {
      const it = itemOf(k);
      if (it && it.price && heldIn(ownedSlots, k)) { out[s.id] = k; break; }
    }
  }
  return out;
}
// *** A DRAWING THAT WAS SOLD AND IS FREE NOW, and the scene it was sold in. ***
// wornSlots puts a bought drawing on by itself when nothing was chosen, and that rule is by price,
// so the day a drawing turns free the readers who bought it and never pressed it stop wearing it.
// FREED names those drawings, and carryFreed turns the purchase into the choice it stood for,
// ONCE, at activation, from the RAW stored record: clean() drops a free key, so after the first
// write the purchase is no longer anywhere to be read.
// ONE WAY IT CAN STILL BE LOST, and it is left: a window still on the old build that stores a
// scene, a pool or a theme choice writes its own copy of the preference whole, without the carried
// scene in it. If the last ledger write was this build's (the free key gone), the next start has
// neither the key nor the choice and the burning scene is back on its fallback. It costs one press
// of a free cell and no credits, and closing it would mean clean() carrying a free key, which
// changes what `ownedList`, `same` and `newer` mean.
const FREED = Object.freeze({ float: 'burn' });
// ...AND A FREE DRAWING THAT LEFT A SCENE, with the free drawing that took its place there. A
// stored choice of it was a choice of THE SCENE'S FREE DRAWING (a reader with the sleeping Claude
// bought who pressed the small one back), and wornSlots keeps a choice by name, so it is moved by
// name to the drawing that is the scene's free one now. Left alone it would fall back to what was
// bought first, which is the opposite of what the reader pressed.
// The desk pair are the second and third (1.57.0). `working` also stood in typing's second cell,
// and a choice of it there needs no entry: typing sells nothing, so wornSlots already lands it on
// the laptop, which is the free drawing a reader who pressed nothing there has always had.
// THE THREE WITHDRAWN IN 1.58.2 NEED NO ENTRY, here or in FREED (RETIRED). A stored choice of one
// names a drawing its scene no longer holds, so wornSlots reads it as nothing chosen and randomPool
// skips it: the default, or in quiet the fish-bun Claude once that is bought (1.60.0), which is
// what nothing chosen means in every scene. An entry would only write that same answer into the
// preference. THE IDLE ENTRY CARRIES WEIGHT AGAIN since 1.60.0: quiet sells a drawing once more,
// so "what was bought first" above can happen there, and a reader who pressed the small Claude
// back is moved to the floating one rather than handed the fish-bun Claude they turned down. The
// working entry stays for the reason it always had: a write that has already happened for most.
const SUCCEEDED = Object.freeze({
  idle: Object.freeze({ at: 'quiet', by: 'float' }),
  working: Object.freeze({ at: 'work', by: 'snowball' }),
  despair: Object.freeze({ at: 'burn', by: 'dozing' })
});
// The preference with each freed purchase and each succeeded choice written in, or null when
// nothing changes. A scene the reader already chose a drawing for is left as it is, whichever
// drawing that was: only "nothing chosen" was being decided by the price. `rawShop` is the stored
// shop record as storage holds it, before clean(); anything that is not a record carries nothing
function carryFreed(rawShop, pref) {
  const owned = (rawShop && typeof rawShop === 'object' && rawShop.owned
    && typeof rawShop.owned === 'object') ? rawShop.owned : {};
  let out = null;
  for (const k of Object.keys(FREED)) {
    const at = FREED[k];
    const scene = SLOTS.find((s) => s.id === at);
    if (!scene || scene.opts.indexOf(k) < 0 || !owned[slotOf(k)]) continue;
    const had = (pref && typeof pref[at] === 'string') ? pref[at] : '';
    if (scene.opts.indexOf(had) >= 0) continue;                 // a choice that stands is kept
    out = Object.assign(out || Object.assign({}, pref || {}), { [at]: k });
  }
  for (const k of Object.keys(SUCCEEDED)) {
    const { at, by } = SUCCEEDED[k];
    if (!pref || pref[at] !== k) continue;
    out = Object.assign(out || Object.assign({}, pref), { [at]: by });
  }
  return out;
}
// WHAT IS IN PLAY, by the same discipline one line up: every way of being wrong lands in one
// place. A stored list can name a drawing this build dropped, one that was never in the pool, or
// one whose purchase lost a merge, and the answer to all of them is that it is not in play.
//
// NOTHING STORED MEANS EVERYTHING IS IN PLAY, which is the one default worth arguing. A gimmick
// nobody has seen is not one, and unlike a changed scene default this adds a four-second showing
// roughly three times in a working day and leaves every other second of the panel exactly as it
// was. It is also off again in one press, and that press is on the drawing itself.
function randomPool(ownedSlots, pref) {
  const want = (pref && Array.isArray(pref[POOL_ID])) ? pref[POOL_ID] : null;
  const out = [];
  for (const k of POOL) {
    if (!heldIn(ownedSlots, k)) continue;
    if (!want || want.indexOf(k) >= 0) out.push(k);
  }
  return out;
}
// The pool preference after one press, or null when the press changes nothing.
// A SET AND NOT A TOGGLE: the window says which state it wants rather than "the other one", so two
// windows pressing at the same moment land on a value instead of flipping past each other. The
// result is in the catalog's order, so one set reads the same whichever window wrote it.
function poolAfter(ownedSlots, pref, key, on) {
  if (POOL.indexOf(key) < 0) return null;
  const now = randomPool(ownedSlots, pref);
  const want = on ? now.concat([key]) : now.filter((k) => k !== key);
  const out = POOL.filter((k) => want.indexOf(k) >= 0);
  return (out.length === now.length && out.every((k, i) => k === now[i])) ? null : out;
}
// Why `key` cannot be switched, or null. Asked on the message for the reason whyNotWear is
function whyNotPool(ownedSlots, key) {
  if (POOL.indexOf(key) < 0) return 'that is not one of the random drawings';
  if (!heldIn(ownedSlots, key)) return 'that has not been bought';
  return null;
}
// --- WHICH THEME THE PANEL IS WEARING -----------------------------------------------------------
//
// The same discipline `wornSlots` keeps, one line up, and for the same reason: every way of getting
// it wrong has to land in the same place. A stored choice can name a theme this build dropped, one
// that was never a theme at all, or one whose purchase lost a merge in another window; a first
// launch has nothing stored; and the answer to all of them is the free theme, which is the panel as
// it has always looked.
//
// IT IS ONE AND NOT A SET, which is what makes it a scene rather than a pool: the panel is always
// wearing exactly one theme, and "none" is a theme (the free one) rather than an empty list. That
// is the shape decision, and it is why this sits beside wornSlots and not beside randomPool.
function wornTheme(ownedSlots, pref) {
  const want = (pref && typeof pref[THEME_ID] === 'string') ? pref[THEME_ID] : '';
  if (isTheme(want) && heldIn(ownedSlots, want)) return want;
  return THEME_FREE;
}
// Why `id` cannot be worn, or null. Asked on the message for the same reason whyNotWear is: a theme
// nobody bought cannot be worn however the press was made, and the screen is not what stops it.
// `isTheme` is the test for "is this a theme at all", and it reads the row's PREFIX rather than
// merely the presence of a `slot`: with three shelves, having one no longer means being a theme
// (kindOf, above). So a drawing's key cannot be worn by the panel, an appearance's cannot either,
// and a theme's key cannot be put into a scene
function whyNotTheme(ownedSlots, id) {
  if (!isTheme(id)) return 'that is not a theme';
  if (!heldIn(ownedSlots, id)) return 'that has not been bought';
  return null;
}
// --- AND WHETHER AN AGENT MAY WEAR AN APPEARANCE ------------------------------------------------
//
// The same discipline, and the shape of the answer is the one difference worth stating: only the
// four appearances on the third shelf have a price, so the DEFAULT IS YES. A key this file has no
// row for is one of the free ones (or a key the roster does not have either, which the host
// refuses on its own grounds), and the only thing this function stands in the way of is an
// unbought row of the shelf above.
//
// WHAT IS WORN IS NOT STORED HERE. This is asked by the host on the message that sets an agent's
// appearance and again when the push is composed (`npcLocked`), so the screen is not what stops it
function whyNotNpc(ownedSlots, key) {
  if (kindOf(key) !== NPC_SLOT) return null;          // not on the price list: free, as most are
  if (!heldIn(ownedSlots, key)) return 'that has not been bought';
  return null;
}
// ...and the same answer as a list, for the push: the appearances a reader may NOT use. The screen
// draws a lock on exactly these and works nothing out for itself
function lockedNpcs(ownedSlots) {
  return CREW.filter((c) => !heldIn(ownedSlots, c.key)).map((c) => c.key);
}
// ...and WHAT EACH OF THEM COSTS AND IS CALLED, for the picker that sells them (1.55.0). A price is
// the host's figure, so the sheet is handed it rather than working one out, and the name is what a
// priced cell reads out to a reader who cannot see it.
//
// IT IS THE WHOLE PRICE LIST AND NOT ONLY WHAT IS LOCKED, which is what keeps it from being a
// second answer to the question `lockedNpcs` answers: this says what the rows ARE, which no record
// changes, and the lock list stays the one verdict. Four rows, so carrying the owned ones costs
// nothing. A fresh object per call, because a push is handed to postMessage and a frozen shared
// one would be the same object in every push this host ever composed
function npcPrices() {
  const out = {};
  for (const c of CREW) out[c.key] = { name: c.name, price: c.price };
  return out;
}

// Why `slot` cannot be given `key`, or null. The host asks this on the message, so the screen is
// not what stops it: a drawing nobody bought cannot be worn however the press was made
function whyNotWear(ownedSlots, slot, key) {
  const s = (typeof slot === 'string' && BY_SLOT.get(slot)) || null;
  if (!s) return 'no such scene';
  if (s.opts.indexOf(key) < 0) return 'that does not go there';
  if (!heldIn(ownedSlots, key)) return 'that has not been bought';
  return null;
}

// --- what may be done ---------------------------------------------------------------------------

// Why `op` cannot be done, or null. Takes the message form, because every move here is about one
// item. `budget` is the credits the shop may spend; left out means no limit, which is how act()
// runs: the money rule is the host's and it checks the live balance before calling in.
// Written as !(a <= b) so a NaN budget, which is a broken ledger, refuses rather than allows
function whyNot(rec, op, budget) {
  const name = op && typeof op === 'object' ? op.op : null;
  if (OPS.indexOf(name) < 0) return 'unknown action';
  if (!rec) return 'there is nothing to spend';
  const it = itemOf(op.key);
  if (!it) return 'nothing is sold under that name';
  // A WITHDRAWN DRAWING IS GONE FOR ITS OWNER TOO (1.58.2, RETIRED), so its owner is told that and
  // not "you already have it": they hold the receipt and nothing they can wear
  if (it.retired && kindOf(it.key) === SLOT) return 'the ' + it.name + ' is no longer sold';
  if (owns(rec, it.key)) return 'you already have the ' + it.name;
  // ...AND NOTHING THAT HAS BEEN TAKEN OFF THE PRICE LIST, on either shelf: a retired theme, or a
  // drawing in RETIRED (both carry the flag, see there). It is asked HERE and not on the screen,
  // because the screen only ever draws what it was sent: a message naming a retired row is refused
  // whatever the page looks like, and `act` goes through this function too. For a THEME it is
  // checked after `owns` on purpose: its owner still wears it, so pressing it is told they already
  // have it rather than that it is gone
  if (it.retired) return 'the ' + it.name + ' is no longer sold';
  const room = budget == null ? Infinity : budget;
  if (!(it.price <= room)) return 'not enough credits';
  return null;
}

// act() never mutates its input and returns the very same object when the move is not allowed, so a
// host can test for identity rather than for a reason (the market's rule, and the forge's before it)
function act(rec, op) {
  if (whyNot(rec, op)) return rec;
  const it = itemOf(op.key);
  const owned = Object.assign({}, rec.owned);
  owned[slotOf(it.key)] = 1;
  return Object.assign({}, rec, { owned, spent: rec.spent + it.price, moves: rec.moves + 1 });
}

// --- WHAT WAS FREE YESTERDAY IS NOT TAKEN AWAY TODAY --------------------------------------------
//
// Every appearance on the third shelf shipped FREE at least one release before it was priced (two
// in 1.45.0, two in 1.48.0) and anybody could be wearing one when this build arrives. The header's rule is that nothing free has a price put on it, and the
// only way to put a price on these and still keep that rule is to hand them, for nothing, to the
// readers who already have them.
//
// FOUR PROPERTIES, and each one is a thing this function must not do:
//
//   IT IS IDEMPOTENT      a key already in `owned` is not granted again, so nothing is written and
//                         `moves` does not advance. Run it at every activation for the rest of this
//                         product's life and the second run onwards is a no-op
//   IT MINTS NOTHING      `spent` is untouched. A grant is not a purchase and not a refund: the
//                         balance is exactly what it was, which is what keeps `netOf` honest
//   IT IS ONE RECORD      what is held and what it cost stay the two fields of one object, adopted
//                         together and dropped together, as every other move here does
//   IT GRANTS ONLY ROWS   a key with no catalog row is ignored rather than stored, the same rule
//                         `clean` keeps. The caller hands it whatever the reader happens to be
//                         wearing, which is mostly the free appearances
//
// It returns the SAME OBJECT when there is nothing to grant, so the caller tests identity and does
// not write (act()'s convention, and the forge's before it).
function grant(rec, keys) {
  if (!rec || !Array.isArray(keys)) return rec;
  let owned = null;
  for (const k of keys) {
    const it = itemOf(k);
    if (!it || !it.price) continue;                  // free comes with the extension, not a record
    const s = slotOf(k);
    if (rec.owned[s]) continue;                      // already theirs: a second grant is not a move
    if (!owned) owned = Object.assign({}, rec.owned);
    owned[s] = 1;
  }
  if (!owned) return rec;
  return Object.assign({}, rec, { owned, moves: rec.moves + 1 });
}

// --- what the webview sees ----------------------------------------------------------------------

// Everything the screen needs and nothing more. There is nothing face down in a shop, so nothing is
// withheld either; what is NOT here is a verdict per row, and that is deliberate.
//
// The shelf is the scenes, each with what may go in it: a cell is four facts (what it is,
// what it costs, is it mine, can choosing it change anything) and the screen draws them.
// What the screen may not do is work out a PRICE, and it does not: the only comparison it makes is
// the stake chips' own, the price against what this screen may spend (webview.js, freeFor), and the
// figure in it is the one below. A second verdict sent from here would be a second answer to the
// same question that could disagree with the first between two replies, which is precisely what the
// chips read `free` rather than the header balance to avoid.
// WHICH ONE IS WORN IS NOT IN HERE: it is on every data push instead (`slots` below), because the
// panel's own crab needs it whether the shop was ever opened or not, and a second copy of it in
// this reply could disagree with that one between two messages.
// The HOST is still the only thing that can accept a purchase: whyNot() is asked again on the
// message, and its sentence is what the screen's warning bar shows.
//
// A RETIRED DRAWING IS NOT IN HERE AT ALL, for its owners either (1.58.2, RETIRED), and nothing has
// to filter it out: its key stands in no scene and not in the pool, which the check under the
// catalog enforces, so there is no cell to send. The 1.58.0 build left it out here for whoever had
// not bought it; that test went when the keys left SLOTS and POOL
function cellsFor(st, keys) {
  return keys.map((k) => {
    const it = itemOf(k);
    return { key: k, name: it.name, price: it.price, owned: owns(st, k) };
  });
}
function view(rec) {
  const st = rec || fresh('');
  const owned = ownedList(st);
  return {
    owned: owned,
    spent: st.spent,
    prices: PRICES.slice(),
    slots: SLOTS.map((s) => {
      const opts = cellsFor(st, s.opts);
      return {
        id: s.id, name: s.name, when: s.when, free: s.free, opts: opts,
        // CAN A PRESS CHANGE ANYTHING. One owned drawing means the scene is settled, and a cell
        // that cannot change the answer may not be a button: a keyboard would otherwise stop on
        // it and nothing would happen (docs/game-panels.md, section 2)
        pick: opts.filter((o) => o.owned).length > 1
      };
    }),
    // THE LAST ROW, and what is NOT in it: which of these is in play. That rides the push beside
    // the worn scenes (`push` below) for the same reason they do, and a second copy of it here
    // could disagree with that one between two messages. The cell count IS here, because an empty
    // cell is a shape and not a state
    pool: {
      id: POOL_ID, name: POOL_NAME, when: POOL_WHEN, cells: POOL_CELLS,
      opts: cellsFor(st, POOL)
    },
    // THE SECOND SHELF, in exactly the shape the first one's cells have, so the screen draws it
    // with the code it already has: what it is, what it costs, is it mine. There is no `pick` on
    // this block because the question it answers is not a scene's: a theme is always pressable
    // while it is owned, since the panel is always wearing exactly one of them and there is always
    // another one to move to (the free one, which is on the shelf).
    // WHICH ONE IS WORN IS NOT IN HERE, for the reason the scenes' is not: it rides every data
    // push (`push` below), because the panel it repaints is on the Usage tab and most readers
    // never open the shop at all, and a second copy here could disagree between two messages
    // ...with one field the first shelf's cells do not have: whether this row is still SOLD. A
    // retired theme is on the shelf (its owner has to be able to find what they are wearing) and
    // cannot be bought, so the cell has to be able to draw neither a price nor a button. The screen
    // still works out no verdict of its own: this says what the row IS, and the refusal that
    // matters is asked again on the message (`whyNot`)
    themes: {
      id: THEME_ID, name: THEME_NAME, when: THEME_WHEN, free: THEME_FREE,
      opts: THEMES.map((t) => ({
        key: t.key, name: t.name, price: t.price, owned: owns(st, t.key), retired: !!t.retired
      }))
    }
    // AND NO THIRD BLOCK (1.55.0). The agents' appearances were a block here, drawn as a third row
    // on the Shop screen, and the owner took it off that screen: the shop sells what is seen on the
    // Usage tab, and an appearance is seen on the Agents tab and bought in the sheet where it is put
    // on. That sheet reads its prices off the data push (`npcPrices`), not off this reply, so
    // nothing here would be read. `owned` above still lists what was bought on that shelf, because
    // it is the record's list and not a shelf's
  };
}

// What every data push carries: what was bought, and which drawing is in each scene. The panel's
// crab is drawn from this and nothing else, so it is right in a window that has never opened the
// shop and in a second window that did not make the purchase.
// `pref` is the reader's stored choice, which is the host's (globalState) and not this module's
// ...and `theme` for the same reason `slots` is here: the panel it repaints is drawn in a window
// that may never have opened the shop, and the window that did not make the purchase has to show
// it too. One field, one answer, resolved here and nowhere else
// ...and `npcLocked`, which is the third shelf's one answer: the appearances the reader may NOT put
// on an agent. It rides the push and not the shop's reply for the reason `slots` does -- the screen
// that draws a lock is the Crew roster, on the Agents tab, and most readers never open the shop at
// all. It is a list of what is REFUSED rather than of what is held, because the default is yes: all
// but four are free and a picker that had to be told about each of those would be a push carrying
// the whole roster
// ...and `npcPrices`, which is what the picker writes on a locked cell and reads out for it: what it
// costs and what it is called. The picker is where they are bought since 1.55.0, and the shop's
// reply goes to the Shop screen only
function push(rec, pref) {
  const owned = ownedList(rec || fresh(''));
  return {
    owned: owned, slots: wornSlots(owned, pref), pool: randomPool(owned, pref),
    theme: wornTheme(owned, pref), npcLocked: lockedNpcs(owned), npcPrices: npcPrices()
  };
}

// --- the host side ------------------------------------------------------------------------------
//
// The shop is NOT a game: no round, no stake, no return band, so it is not in games/registry.js and
// nothing in webview.js, html.js or styles.js has to learn a game's name for it (docs/shop-spec.md,
// section 4-5). It answers its own message type instead, and this is that handler, written against
// the same deps the market's is so the two can be read side by side.
//
// deps: reply, budget, replica, ensureReplica, record, storedShop, push, wear, wearNpc, log
function createHandler(deps) {
  let rec = null;      // rebuilt from the ledger whenever storage is ahead of it
  let reqN = null;

  // ...and the record THIS window writes: its own id settles a merge tie (newer), so a record
  // without one loses every tie, which is the right way round
  function mine() { return Object.assign(save(rec), { by: deps.replica() || '' }); }

  // Takes the stored record when it is the later one. Returns whether the record in memory moved
  function sync() {
    const stored = clean(deps.storedShop());
    noteLoss(stored);
    if (!rec || newer(stored, rec)) { rec = load(stored); return true; }
    return false;
  }

  // A DIAGNOSTIC AND NOTHING ELSE: it changes no record. Storage holding THE SAME RECORD as this
  // window (same moves, same writer) with fewer keys is what an older window's `clean` leaves
  // behind (see the block under `clean`), and nothing else in this product produces it. Logged
  // once per distinct loss, since sync() runs on every push. Only item keys are written, which
  // name catalog rows and nothing about the reader
  let lastLoss = '';
  function noteLoss(stored) {
    let lost = [];
    if (rec && stored && stored.moves === rec.moves && stored.by === rec.by) {
      lost = ownedList(rec).filter((k) => !stored.owned[k]);
    }
    const sig = lost.join(',');
    if (sig && sig !== lastLoss && deps.log) {
      deps.log('shop: stored record at move ' + rec.moves + ' is missing ' + sig
        + ' that this window holds (likely rewritten by a window on an older build)');
    }
    lastLoss = sig;
  }

  // gameReply calls engine.view(state, free), and that is this module's view exactly, so the host's
  // own reply builder is handed this module and needs nothing of its own
  function reply(error) {
    deps.reply('shop', { view: (st) => view(st) }, rec, reqN, error, false);
  }

  // ONE FORCED WRITE carries the purchase and the money together, because here they are one thing:
  // `spent` is a field of the record, so the bank is handed 0. What comes back is the merged ledger,
  // which is also how this window finds out whether its purchase is the one every window will see.
  //
  // A dropped purchase is shown as what it is: the record another window left, with a line saying
  // why. Nothing was banked for it, so there is nothing to take back.
  // A THEME IS WORN THE MOMENT IT IS BOUGHT, and `bought` is the catalog row that was paid for, or
  // nothing. It is settled HERE rather than by the caller because the purchase and the choice have
  // to be one write and one push: a wear asked for after this function had replied produced two
  // announcements for one press ("Forest bought", then "Forest is on the panel").
  //
  // IT WAS A SECOND PRESS UNTIL 2026-12-01 and the reasoning was that a purchase which repainted
  // the whole card under the reader would be the shop changing the thing they were looking at. That
  // holds for a DRAWING, which goes into one scene out of five and where the purchase does not
  // answer which; it does not hold for a theme, which IS the card. What the second press bought was
  // a reader who had paid 10,000 credits and whose panel looked exactly as it had before, with
  // nothing on the screen saying what was left to do.
  //
  // WHICH SHELF THE ROW IS OFF is `kindOf`, which reads the row's PREFIX. This used to read
  // `bought.slot`, which meant "a theme" only while the second shelf was the last one: the third
  // shelf's rows carry a `slot` too, so on the day they arrived that test would have written an
  // APPEARANCE's key into the theme preference and left the panel trying to wear a theme that does
  // not exist (kindOf, above). The two wears below are asked by prefix and by nothing else, so a
  // drawing reaches neither and an appearance can only reach its own.
  //
  // ONLY IF THE PURCHASE SURVIVED THE MERGE. A dropped purchase paid nothing and owns nothing, so
  // wearing it would point the preference at something the record does not hold -- wornTheme would
  // answer the free theme and the reader would have pressed a button that did nothing twice over.
  //
  // AND AN APPEARANCE IS PUT ON THE AGENT IT WAS BOUGHT FOR (1.55.0), for the theme's reason exactly:
  // it is bought from one agent's settings sheet, so the press means "this one, on this agent", and
  // a second press after paying would be the same two announcements for one act. `agent` is the
  // name the message carried, or null; a purchase with none owns the appearance and puts it on
  // nobody, which is what buying one on the Shop screen always did
  function settle(bought, agent) {
    const sent = mine();
    const ledger = deps.record(0, { shop: sent });
    const landed = ledger && ledger.shop;
    const dropped = !kept(sent, landed);
    if (dropped) rec = load(landed);
    // The merge lifts nothing out of the loser, so the only field to take back is `by`, which is
    // this window's now. Without it the next sync() would read storage's copy of this very purchase
    // as the later one and adopt it
    else rec = Object.assign({}, rec, { by: landed.by });
    if (!dropped && bought) wearBought(bought.key, agent);
    reply(dropped ? 'another window spent these credits first' : null);
    try { deps.push(); } catch (e) { deps.log('shop: push after a purchase failed: ' + (e && e.message)); }
  }
  // What a purchase puts on, by the shelf it is off: a theme on the panel, an appearance on the
  // agent it was bought for, a drawing on nothing (it goes into its scene by wornSlots' own rule,
  // which needs no write). A failure is logged and not thrown, because the money has already moved
  // and the reply saying so still has to go out
  function wearBought(key, agent) {
    const kind = kindOf(key);
    try {
      if (kind === themes.PREFIX && deps.wear) deps.wear(key);
      else if (kind === NPC_SLOT && agent && deps.wearNpc) deps.wearNpc(agent, key);
    } catch (e) {
      deps.log('shop: what was bought could not be put on: ' + (e && e.message));
    }
  }

  // ONE WRITE THAT IS NOT A PURCHASE, and the only one in this file. It hands over, for nothing,
  // the third shelf's rows the reader is ALREADY WEARING, because every one of them was free until
  // the build that priced it and the shop does not take back what it gave (see `grant`).
  //
  // IT IS SAFE TO CALL AT EVERY ACTIVATION. `grant` returns the same object when there is nothing
  // to hand over, so the usual case writes nothing at all, and on the one activation that does
  // write, the next one finds the keys already in `owned` and writes nothing again.
  //
  // THE RETRY IS THE ONE THING WORTH READING TWICE. Two windows opening together both compute the
  // same grant and one of them loses the merge. The loser adopts the winner's record, which already
  // holds the grant, so the second pass finds nothing to do and stops: the loop can only run twice,
  // and the second pass exists for the case where the winner is an OLDER build that granted nothing
  // (up to 1.48.0 its `clean` dropped keys it had no row for). Nothing is charged either way, so a grant that is
  // lost costs the reader a press in the shop and not a credit.
  function adopt(keys) {
    for (let pass = 0; pass < 2; pass++) {
      sync();
      const next = grant(rec, keys);
      if (next === rec) return pass > 0;
      rec = next;
      const sent = mine();
      const ledger = deps.record(0, { shop: sent });
      const landed = ledger && ledger.shop;
      if (kept(sent, landed)) { rec = Object.assign({}, rec, { by: landed.by }); return true; }
      rec = load(landed);
    }
    return false;
  }

  return {
    key: 'shop',
    // What the data push carries. Read through sync() so a window that has never opened the shop
    // still draws the crab another window bought, and handed the reader's own choice, which is the
    // host's (globalState) rather than this module's
    pushed() { sync(); return push(rec, deps.pref && deps.pref()); },
    // ...and the handover above, which the host calls once, at activation
    adopt(keys) { return adopt(keys); },
    // What the reader has bought, for the host's own refusals: the same list the push carries
    owned() { sync(); return ownedList(rec); },
    handle(m) {
      reqN = Number.isSafeInteger(m.n) ? m.n : null;
      sync();
      if (m.op === 'open') return reply(null);
      if (OPS.indexOf(m.op) < 0) return reply('unknown action');
      // only the fields named here are read, and a price is not one of them: the price is this
      // file's, so nothing off the wire can name what something costs
      const op = { op: m.op, key: typeof m.key === 'string' ? m.key : '' };
      const reason = whyNot(rec, op, deps.budget('shop'));
      if (reason) return reply(reason);
      deps.ensureReplica();
      rec = act(rec, op);
      // every accepted move settles, so this records exactly once per message. The row goes with
      // it because a theme is worn by the purchase that bought it, and the agent because an
      // appearance is put on the one whose sheet it was bought from (see settle). The agent is a
      // NAME and decides nothing about the money: it is read after every refusal above has passed
      settle(itemOf(op.key), agentOf(m));
    }
  };
}
// The agent a purchase is for, off the message, or null. A name the host stores a preference under
// (extension.js, agentAppearance), so it is held to what a name is there: a non-empty string. The
// length cap is a ceiling on what one message can write into that store, not a rule about names:
// an agent's name is its file name, and nothing on disk is near it
function agentOf(m) {
  const a = m && m.agent;
  return (typeof a === 'string' && a.length > 0 && a.length <= 128) ? a : null;
}

module.exports = {
  // the catalog, the scenes, and the pool that is not one
  ITEMS, SLOTS, RETIRED, PRICES, SLOT, OPS, CATALOG, slotOf, itemOf, owns, heldIn,
  POOL, POOL_ID, POOL_NAME, POOL_WHEN, POOL_CELLS,
  // ...and the second shelf, under the second prefix
  THEMES, THEME_ID, THEME_FREE, THEME_NAME, THEME_WHEN,
  // ...and the third, under the third. `kindOf` is which shelf a key is off, in one place
  CREW, NPC_SLOT, NPC_PREFIX, kindOf, isTheme, rungOf,
  // what the preference and the record mean together. The host's, and nobody else's
  wornSlots, whyNotWear, randomPool, poolAfter, whyNotPool, wornTheme, whyNotTheme, FREED, SUCCEEDED,
  carryFreed,
  whyNotNpc, lockedNpcs, npcPrices,
  // storage: the rules credits.js calls rather than copies
  clean, load, save, newer, merge, same, kept, netOf, REC_FIELDS, MAX_FIELDS,
  // the game that is not a game
  fresh, whyNot, act, grant, view, push, createHandler
};
