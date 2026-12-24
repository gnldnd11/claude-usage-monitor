// The crossroads and the shop: the two screens the coin button now leads to.
//
// Neither is a game, which is why this file is named for what it is rather than for an id in the
// register (there is no entry there and there must not be one: docs/shop-spec.md, section 4-5). It
// lives beside the games because the harness reads one directory and because every mode here is
// the same thing the games' modes are: one page, one script, one process.
//
// WHAT IS PINNED HERE, and why each one would be expensive to get wrong:
//   1. the coin opens a CHOICE, not a screen: two doors, no numbers, no arrow, and leaving forgets
//      which door was taken, because what the reader asked for is the two ways in.
//   2. ONE ARROW IS ONE STEP, from four depths: a game's own depth, a game, the list, the shop.
//   3. the shelf is THE SCENES, every one of them showing the same number of cells, and the
//      shop prices nothing: each cell arrives with its price, whether it is owned and whether a
//      press on it could change anything.
//   4. THREE KINDS OF CELL ARE TOLD APART. A drawing that can be chosen is a button; a PRICE is a
//      button too, and pressing it points the one control at that drawing (a ring says what is in
//      a scene, a bar under the price says what Buy pays, and no second colour is spent on the
//      difference); a drawing in a settled scene is not a button; an empty slot has NO PICTURE,
//      which is the one thing that separates it from a drawing nobody can press.
//   5. A PURCHASE IS CHARGED ONCE AND IS NOT A WIN. The balance falls by the price, the ledger
//      holds the purchase and the money in one record, and the header does not celebrate it.
//   6. what cannot be afforded SAYS WHY, and says which of the two reasons it is: there are none,
//      or a table is holding them.
//   7. CHOOSING IS NOT BUYING. The host refuses a drawing nobody bought and one that does not
//      belong to the scene, and the money record does not move for a choice at all.
//   8. A DRAWING OFF THE PRICE LIST (shop.js RETIRED) has no cell for anybody and is refused on the
//      message to everybody. Since 1.58.2 that includes a reader who bought it while it was sold:
//      they keep the receipt and the balance it left, and see, wear and buy none of it (`shop-gone`).
'use strict';

// WHAT THE WHOLE SHELF COSTS, read off the catalog rather than written down. The `shop` mode has to
// be able to buy all of it, because the last part of that run is what the screen does once there is
// nothing left to sell, and a figure written here would quietly turn that into a purse that ran out
// the day a row was added. It went from 11,000 to 61,000 on 2026-11-26 with the second shelf
// (shop.js, THEMES) and this line did not have to change for it.
// THE THIRD PREFIX IS NOT ON THIS SCREEN (1.55.0): the agents' appearances are sold in the agent's
// own settings sheet, so what this screen can sell is the catalog less that prefix
const SHOP_JS = require('../../../shop.js');
const SHELF = SHOP_JS.CATALOG.filter((i) => SHOP_JS.kindOf(i.key) !== SHOP_JS.NPC_SLOT)
  .reduce((n, i) => n + i.price, 0);

// THE READER `shop-gone` IS: somebody who bought all three of the drawings 1.58.0 took off the price
// list (shop.js, RETIRED), while they were still sold, and which 1.58.2 took from them as well.
// Seeded through storage, which is how a purchase made on an earlier build reaches this one, and
// named out here because the record has to be in storage before the host renders the page. `moves`
// is one per purchase, as save() writes it
const GONE_REC = {
  by: 'abcdef0123456789', moves: SHOP_JS.RETIRED.length,
  owned: SHOP_JS.RETIRED.reduce((o, i) => Object.assign(o, { [SHOP_JS.slotOf(i.key)]: 1 }), {}),
  spent: SHOP_JS.RETIRED.reduce((n, i) => n + i.price, 0)
};

module.exports = {
  id: 'shop',
  // `cross-beta` is the crossroads again and only about the stamp on a door. Its own mode rather
  // than four more lines in `cross`, because what it is checking is a rule about the page and not
  // a step of the walk `cross` makes: a door says how finished the room behind it is, and it says
  // so from DATA (games/registry.js's `beta`) so that no shared file has to know which game it is
  // `cross-market` is the crossroads a THIRD time and only about the market's door (1.42.0): that
  // a door with one game behind it opens that game's screen rather than a list of one, that the
  // list the Games door opens is four rounds with no market row on it, and that a view stored
  // before this release -- which names the game and knows nothing about a door -- comes back to the
  // market and not to the crossroads. Its own mode, because it needs that stored view to exist
  // before the first script runs
  // `shop-gone` is the shop of a reader who holds the RECEIPTS for the three drawings 1.58.0 retired
  // and 1.58.2 withdrew. Its own mode, because that needs a record holding purchases nobody can make
  // any more, which is a stored ledger and not a press (the theme register's `theme-gone` is the
  // same thing for the second shelf, where an owner still wears what they bought)
  modes: ['cross', 'cross-beta', 'cross-market', 'shop', 'shop-poor', 'shop-held', 'shop-gone'],
  // 3,000 buys the one thing on the shelf and leaves something over. 5 is a purse that cannot
  // reach it, and 1,500 is a purse that can until a table is holding 1,000 of it, which is what
  // the two different short-purse sentences need
  // `shop` has to be able to buy the WHOLE shelf, because the last part of that run is what the
  // screen does once there is nothing left to sell. It is the shelf's own total plus room, read
  // here rather than written, so a new drawing on a higher rung does not quietly turn that last
  // part of the run into a purse that ran out. `shop-poor` is the opposite case on purpose: five
  // credits reaches nothing at all
  start: { shop: SHELF + 5000, 'shop-poor': 5, 'shop-held': 1500, 'shop-gone': SHELF + 5000 },
  shop: { 'shop-gone': GONE_REC },
  // the two shop modes RESUME INTO THE SHOP, which also says that the stored door comes back
  state: {
    shop: { tab: 'games', door: 'shop', lastTab: 'usage' },
    'shop-poor': { tab: 'games', door: 'shop', lastTab: 'usage' },
    'shop-gone': { tab: 'games', door: 'shop', lastTab: 'usage' },
    // A VIEW STORED BY 1.41.0: it names the market and no door, because on that build the market
    // was a row behind the Games door and `door` was only ever 'games', 'mine' or 'shop'. The
    // reader shut the panel inside the market and the upgrade landed while it was shut
    'cross-market': { tab: 'games', game: 'market', lastTab: 'usage' }
  },

  run: function (h, MODE) {
    const { ok, advance, doc, $, showing, notShown, bodyTabs, openList, openDoor, doorBtn, openGame, active, activeName } = h;
    // the catalog, which every mode now reads: the two short modes price their own refusal off it
    // rather than writing a figure that a drawing changing rung would silently falsify
    const shop = require(h.path.join(h.EXT, 'shop.js'));
    const css = () => doc.querySelector('style').textContent;
    const scenes = () => doc.querySelectorAll('#shSlots .sh-slot');
    const cells = () => doc.querySelectorAll('#shSlots .sh-cell');
    const cell = (key) => doc.querySelector('#shSlots .sh-cell[data-key="' + key + '"]');
    // ...and the same cell named by its SCENE as well, which two scenes sharing a free drawing made
    // necessary: `working` stands in typing and in work, so a lookup by key alone finds whichever
    // comes first and cannot say which of the two it read (shop.js, SLOTS)
    const inScene = (slot, key) => doc.querySelector('#shSlots .sh-cell[data-slot="' + slot
      + '"][data-key="' + key + '"]');
    const soon = () => doc.querySelectorAll('#shSlots .sh-cell.soon');
    // the last row, which is NOT in #shSlots: a set rather than a scene, so it is its own block
    const rand = () => $('shRand');
    const randCells = () => doc.querySelectorAll('#shRand .sh-cell');
    const randSoon = () => doc.querySelectorAll('#shRand .sh-cell.soon');
    const poolCell = (key) => doc.querySelector('#shRand .sh-cell[data-pool="' + key + '"]');
    // ...and the SECOND SHELF, which is its own block again and for the same reason the last row
    // is: a theme is what the whole panel wears rather than what is in one moment of it
    const themes = () => $('shThemes');
    const themeCell = (key) => doc.querySelector('#shThemes .sh-cell[data-theme="' + key + '"]');
    // THERE IS NO THIRD BLOCK (1.55.0). The agents' appearances were one from 1.48.0, and they are
    // sold in the agent's own settings sheet now, where they are put on (_crew.js)
    const anyCell = (key) => cell(key) || poolCell(key) || themeCell(key);
    // EVERYTHING THE SHOP SCREEN SELLS, both of its prefixes, so a count written against it covers a
    // row added to either shelf the day it lands (shop.js, CATALOG). The third prefix is left out by
    // its kind rather than by a list, for SHELF's reason above.
    // A PRICE IS NOT ENOUGH TO BE ON SALE. A theme taken off the price list keeps its row and its
    // price, because the reader who bought it is wearing it, and is refused at the purchase
    // (shop.js, whyNot): it has no price written on its cell and the one button cannot be aimed at
    // it, so a count of what is for sale may not include it (2026-11-26, five themes retired)
    const SELLS = shop.CATALOG.filter((i) => i.price && !i.retired && shop.kindOf(i.key) !== shop.NPC_SLOT);
    // ...AND WHAT NOBODY IS SHOWN. GONE is the three drawings 1.58.0 retired and 1.58.2 withdrew
    // from everybody: they stand in no scene and not in the pool (shop.js, RETIRED), so the raw
    // lists below are what every reader is shown, and GONE is only ever asked about to say it is
    // nowhere (the 1.58.0 build filtered it out of the lists here, for readers who had not bought it)
    const GONE = shop.RETIRED.map((i) => i.key);
    const anyKeyOf = (c) => c.getAttribute('data-key') || c.getAttribute('data-pool') || c.getAttribute('data-theme');
    const worn = () => cells().filter((c) => c.classList.contains('on'));
    const wornKeys = () => worn().map((c) => c.getAttribute('data-key') || (c.querySelector('.sh-pic') || {}).src || '?');
    const btn = () => $('shAct');
    const note = () => $('shNote');
    const stored = () => h.gs.data.creditLedgerV1.shop || null;
    const srcOf = (e) => e && e.getAttribute('src');
    const picOf = (c) => srcOf(c && c.querySelector('.sh-pic'));
    const artOf = (key) => $('mascot').getAttribute('data-' + key);

    // --- the stamp on a door ---------------------------------------------------------------------
    //
    // A ROOM THAT IS STILL BEING FINISHED SAYS SO BEFORE IT IS OPENED, which is the only place
    // saying it is worth anything: a reader who is already inside has nothing left to decide.
    //
    // WHICH DOORS WEAR IT IS DATA. `beta` is a property of a door and travels on the register's
    // own list, so html.js draws the stamp without ever learning which game is behind the door it
    // is drawing. An `if (door.id === 'mine')` in a shared file is the one thing games/README.md
    // section 1 refuses, and making the doors data in 1.39.0 was for this. So the check below is
    // written against `registry.doors()` rather than against the word "Mine": mark a second door
    // tomorrow and this follows, unmark the mine and it follows that way too
    if (MODE === 'cross-beta') {
    $('hdCredits').click(); advance(20);
    const want = h.registry.doors((f) => f).filter((d) => d.beta).map((d) => d.id);
    const worn = [].slice.call(doc.querySelectorAll('#panelCross .cr-door'))
      .filter((d) => !!d.querySelector('.cr-beta'))
      .map((d) => d.getAttribute('data-door'));
    ok('the register says at least one room is still being finished, or this mode proves nothing',
      want.length > 0, JSON.stringify(want));
    ok('exactly the doors the register marks carry the stamp, and no others',
      worn.join() === want.join(), JSON.stringify(worn) + ' vs ' + JSON.stringify(want));
    // ...AND THE WHOLE ROW IS THE REGISTER'S ANSWER, not this page's. The same argument as `beta`
    // one line wider: the ids, the order, the captions and the drawings all travel on the data, so
    // html.js draws a button per door without ever learning which game is behind one. A hardcoded
    // door in that loop, or one skipped by its name, shows up here as the page and the register
    // disagreeing -- which is what makes a FOURTH door cost no edit in a shared file (1.42.0).
    // The shop's is html.js's own and comes last, because the shop is not a game (4-5). Its picture
    // is the market-stall Claude since 1.60.0, the one door whose picture moves
    const fromReg = h.registry.doors((f) => f).map((d) => d.id + ':' + d.name + ':' + d.art)
      .concat(['shop:Shop:hero-stall.png']);
    const onPage = [].slice.call(doc.querySelectorAll('#panelCross .cr-door')).map((d) =>
      d.getAttribute('data-door') + ':' + d.querySelector('.cr-cap').textContent + ':'
      + /[^/]+$/.exec(d.querySelector('.cr-art img').getAttribute('src'))[0]);
    ok('and the row itself is the register’s list of doors, in its order, with its own captions',
      onPage.join(' ') === fromReg.join(' '), onPage.join(' ') + '\n      vs ' + fromReg.join(' '));
    const badge = doc.querySelector('#panelCross .cr-beta');
    ok('it is one word, in letters, with no picture in it',
      badge.textContent === 'BETA' && !badge.querySelector('svg') && !badge.querySelector('img'),
      JSON.stringify(badge.textContent));
    // ON THE DOOR AND NOT ON THE PICTURE. Every hero is bottom-aligned art on a transparent
    // canvas, so the top corner is air: a stamp pinned to the button's corner covers none of the
    // drawing, and a stamp inside .cr-art would ride the picture's box instead of the card's
    ok('it hangs in the button\'s own top corner, which is the air above every drawing',
      badge.parentNode.className === 'cr-door'
      && /\.cr-door\{[^}]*position:relative/.test(css())
      && /\.cr-beta\{[^}]*position:absolute[^}]*top:0[^}]*right:0/.test(css()),
      (/\.cr-beta\{[^}]*\}/.exec(css()) || [''])[0]);
    // NO ACCENT. A badge is a warning, not an offer, and this panel's one highlight is already
    // spoken for twice (the shop's picked cell, and the mine's reach line). Gold is money. So it
    // is the muted token on the card's own surface, which both the light and the high-contrast
    // themes already define
    const beta = (/\.cr-beta\{([^}]*)\}/.exec(css()) || ['', ''])[1];
    ok('and it takes no accent colour: every value in it is a token this panel already has',
      !/#[0-9a-f]{3,8}/i.test(beta) && /color:var\(--muted\)/.test(beta)
      && /background:var\(--card\)/.test(beta),
      beta);
    ok('the crossroads still has no digit on it', !/\d/.test($('panelCross').textContent),
      JSON.stringify($('panelCross').textContent.trim()));
    ok('no handler threw', h.errors.length === 0, h.errors.map((e) => e && e.message).join(' | '));
    return;
    }

    // --- the market's own door (1.42.0) -----------------------------------------------------------
    if (MODE === 'cross-market') {
    const LISTED = h.registry.behind(h.registry.LIST_DOOR).map((g) => g.id);
    // ---------- 1. the stored view from the build before this one ----------
    // `door` was never written for the market, because it did not have one. doorOf() reads the
    // register instead of migrating anything, so the screen the reader was on is the screen they
    // come back to (webview.js, curDoor). Migrating would have cost them their place
    ok('a view stored before this release names the market and no door, and still comes back to it',
      doc.body.classList.contains('game-mk') && $('panelMarket').style.display === ''
      && !showing('panelCross') && !showing('panelGames'), bodyTabs());
    // ---------- 2. one step out is the crossroads, not the list ----------
    // A door holds one game, so there is no list of one to stand on: the arrow out of the market
    // climbs the whole way (webview.js's backStep, soleGame)
    $('mkBack').click(); advance(20);
    ok('and one step out of it is the crossroads, because a door of one has no list behind it',
      showing('panelCross') && !showing('panelGames'), bodyTabs());
    // ...and it said where it goes before it was pressed. The title is chosen off the DOOR and not
    // off the game (webview.js's frameHtml), so this reads "Games and shop" for the same reason the
    // list's own arrow and the shop's do, and the floor still learns no game's name
    ok('the arrow said where it goes before it was pressed, which is not "All games" any more',
      $('mkBack').title === 'Games and shop', $('mkBack').title);
    // ---------- 3. four doors, two to a row ----------
    const caps = doc.querySelectorAll('#panelCross .cr-door')
      .map((d) => d.getAttribute('data-door') + ':' + d.querySelector('.cr-cap').textContent);
    ok('four doors stand on it, the market among them, each with its own drawing',
      caps.join(' ') === 'mine:Mine market:Market games:Games shop:Shop', caps.join(' '));
    ok('and the market’s is its own picture rather than the games list’s',
      /hero-market\.png$/.test(doorBtn('market').querySelector('.cr-art img').getAttribute('src')),
      doorBtn('market').querySelector('.cr-art img').getAttribute('src'));
    // ---------- 4. the door IS the screen ----------
    doorBtn('market').click(); advance(20);
    ok('pressing it opens the market itself, with no list of one on the way',
      doc.body.classList.contains('game-mk') && $('panelMarket').style.display === ''
      && !showing('panelGames') && !showing('panelCross'), bodyTabs());
    ok('and it asked the host for the prices, which is what opening this screen means',
      h.sent('mk').filter((m) => m.op === 'open').length >= 1,
      h.sent('mk').map((m) => m.op).join());
    // Escape is the same one step the arrow takes, from the same place
    doc.pressKey('Escape'); advance(20);
    ok('Escape takes the same step the arrow did', showing('panelCross'), bodyTabs());
    // ---------- 5. the list it left ----------
    doorBtn('games').click(); advance(20);
    // five since the claw machine: a grab is settled the moment it is made, like a hand
    ok('the Games door opens a list of five rounds, and the market is not one of them',
      doc.querySelectorAll('#panelGames .gm-row').map((r) => r.getAttribute('data-game')).join()
        === LISTED.join() && LISTED.length === 5 && LISTED.indexOf('market') < 0,
      LISTED.join());
    ok('so there is no row for it to be starred on, and no figure slot either',
      !h.rowBox('market') && !h.rowFor('market') && !$('fig-market'), LISTED.join());
    ok('no handler threw', h.errors.length === 0, h.errors.map((e) => e && e.message).join(' | '));
    return;
    }

    if (MODE === 'cross') {
    // ---------- 1. the coin opens a choice ----------
    ok('the page starts on Usage, as it always has', bodyTabs() === 'tab-usage', bodyTabs());
    $('hdCredits').click(); advance(20);
    ok('the coin opens the crossroads and none of the screens behind it',
      showing('panelCross') && !showing('panelGames') && !showing('panelShop')
      && notShown('panelTable') && bodyTabs() === 'tab-games', bodyTabs());
    const doors = doc.querySelectorAll('#panelCross .cr-door');
    // FOUR SINCE 1.42.0, when the market left the games list for a door of its own
    // (docs/shop-spec.md, 2-7). The order is the register's doors and then the shop's, which is the
    // one html.js owns because the shop is not a game.
    //
    // NAMED RATHER THAN COUNTED OFF THE REGISTER, deliberately: which doors the crossroads has is
    // the decision this release IS, and a test that asked registry.doors() for the answer would
    // pass just as happily if the market quietly went back on the list tomorrow. The register's own
    // shape is test/registry.test.js's job, and the cross-beta mode above is the one that has to
    // follow the data, because what it checks is that a shared file reads it
    ok('four doors, each a picture with its name under it',
      doors.length === 4
      && doors.map((d) => d.querySelector('.cr-cap').textContent).join() === 'Mine,Market,Games,Shop'
      && doors.every((d) => !!d.querySelector('.cr-art img')),
      doors.map((d) => d.querySelector('.cr-cap').textContent).join());
    ok('and they are the four drawings, not a glyph or a tile',
      doors.map((d) => /[^/]+$/.exec(d.querySelector('.cr-art img').getAttribute('src'))[0]).join()
        === 'hero-mine.png,hero-market.png,hero-games.png,hero-stall.png',
      doors.map((d) => d.querySelector('.cr-art img').getAttribute('src')).join(' '));
    // ...AND THE SHOP'S MOVES (1.60.0, the market-stall Claude), with its first frame beside it for a
    // reader who asked for less motion. The browser picks between them off the media query, so the
    // page carries both and no script decides; the other three doors are still pictures and carry
    // one file each
    const shopPic = doorBtn('shop').querySelector('.cr-art picture');
    const shopSrc = shopPic && shopPic.querySelector('source');
    ok('the shop\'s door is the moving stall, with a still frame for reduced motion',
      !!shopSrc && shopSrc.getAttribute('media') === '(prefers-reduced-motion: reduce)'
      && /hero-stall-still\.png$/.test(shopSrc.getAttribute('srcset'))
      && shopPic.querySelector('img') === doorBtn('shop').querySelector('.cr-art img')
      && doors.filter((d) => d.querySelector('.cr-art picture')).length === 1,
      shopSrc ? shopSrc.getAttribute('media') + ' ' + shopSrc.getAttribute('srcset') : 'no picture element on the shop door');
    // ...AND TWO TO A ROW, which is what four doors cost. One row of four is 62.25px a column at the
    // design width and 37px at a sidebar dragged to 250, where the shop's drawing paints at 0.041x
    // and the word "Market" (39.53px at 12.5px/700) does not fit the column at all. A grid of two
    // and not a wrapping flex row, so that two per row is true at every width rather than at most
    // of them (styles.js, .cr-pair)
    ok('and they stand two to a row, which is a grid of two columns and not a row that wraps',
      /\.cr-pair\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/.test(css())
      && !/\.cr-pair\{[^}]*flex-wrap/.test(css()),
      (/\.cr-pair\{[^}]*\}/.exec(css()) || [''])[0]);
    // NO NUMBERS. The balance is in the button directly above this screen, and a figure here would
    // be the same number twice (docs/shop-spec.md, section 2-1)
    ok('there is not one digit on the screen', !/\d/.test($('panelCross').textContent),
      JSON.stringify($('panelCross').textContent.trim()));
    // NO ARROW either: the way out is the same button that was pressed to come in, and a second
    // control for one step is what section 4-2 refuses
    ok('and no second way back: the coin is the only one', !doc.querySelector('#panelCross .bj-back'));
    ok('the first door takes the focus', active() === doorBtn('mine'), activeName());
    // the pictures have no pixel grid to preserve, so nearest-neighbour would drop their outlines.
    // The box went from 2/1 to 1.7/1 when the third door arrived: at 2/1 a third column renders the
    // shop's drawing at 0.049x, where a 1px outline survives about one column in twenty (2-7)
    ok('the heroes are scaled smoothly while the pixel art is not',
      /\.cr-art\{[^}]*aspect-ratio:1\.7\/1[^}]*max-height:72px/.test(css())
      && !/\.cr-art img\{[^}]*image-rendering/.test(css())
      && /\.sparkle\{[^}]*image-rendering:pixelated/.test(css()),
      (/\.cr-art\{[^}]*\}/.exec(css()) || [''])[0]);
    // each drawing fills the BOX, not its column: that is what puts the two on one height and
    // leaves the width neither of them needs as air around them (docs/shop-spec.md, section 2-2)
    ok('and each one is fitted whole into that box rather than stretched across its column',
      /\.cr-art img\{width:100%;height:100%;object-fit:contain;object-position:bottom/.test(css()),
      (/\.cr-art img\{[^}]*\}/.exec(css()) || [''])[0]);

    // ---------- 2. one arrow is one step, from every depth ----------
    doorBtn('games').click(); advance(20);
    ok('the Games door opens the list', showing('panelGames') && !showing('panelCross'), bodyTabs());
    ok('and the list carries the arrow back to the crossroads', !!$('gmBack'));
    $('gmBack').click(); advance(20);
    ok('which is one step up, not out of the area', showing('panelCross') && bodyTabs() === 'tab-games', bodyTabs());
    doorBtn('shop').click(); advance(20);
    ok('the Shop door opens the shop', showing('panelShop') && !showing('panelCross') && !showing('panelGames'), bodyTabs());
    $('shBack').click(); advance(20);
    ok('and its arrow climbs to the same place', showing('panelCross'), bodyTabs());
    // a game is one step further in, and the arrow unwinds one depth at a time
    openGame('blackjack'); advance(20);
    ok('a game opens from the list, two steps in', h.atTable(), bodyTabs());
    $('bjBack').click(); advance(20);
    ok('its arrow goes to the list', showing('panelGames') && !h.atTable(), bodyTabs());
    $('gmBack').click(); advance(20);
    ok('and the next press to the crossroads', showing('panelCross'), bodyTabs());

    // ---------- the door is not remembered ----------
    doorBtn('shop').click(); advance(20);
    $('hdCredits').click(); advance(20);
    ok('the coin leaves for the tab it was pressed from', bodyTabs() === 'tab-usage', bodyTabs());
    $('hdCredits').click(); advance(20);
    ok('and coming back shows the choice again, not the door last taken',
      showing('panelCross') && !showing('panelShop'), bodyTabs());

    // ---------- Escape takes the same step the arrow does ----------
    doorBtn('games').click(); advance(20);
    doc.pressKey('Escape'); advance(20);
    ok('Escape in the list climbs to the crossroads', showing('panelCross'), bodyTabs());
    doc.pressKey('Escape'); advance(20);
    ok('and Escape on the crossroads leaves the area, like the coin', bodyTabs() === 'tab-usage', bodyTabs());

    ok('no handler threw', h.errors.length === 0, h.errors.map((e) => e && e.message).join(' | '));
    return;
    }

    // ---------- the shop ----------
    if (MODE === 'shop-held') {
      // 6. THE CREDITS ARE THERE AND STILL CANNOT BE SPENT, which is a different sentence from
      // having none. A bet of 1,000 against a purse of 1,500 leaves 500 free and the one thing on
      // the shelf out of reach, while the header still reads 1,500
      h.openTable();
      h.useSeed((st) => st.phase === 'player', 'held-');
      doc.querySelector('#bjStakes button[data-v="1000"]').click(); advance(5);
      $('bjDeal').click(); advance(2); advance(1200);
      ok('a round is live and holding its stake of 1,000',
        !$('bjPlay').hidden && h.sent('bj').filter((m) => m.op === 'deal').pop().bet === 1000, bodyTabs());
      openDoor('shop'); advance(20);
      // NOTHING IS ASKED FOR UNTIL A PRICE IS PRESSED, so the refusal is not on the screen yet
      // either. The reader aims at something first, exactly as they would with a full purse
      ok('the shop opens with no button and so with nothing refused yet',
        $('shCtl').hidden && note().hidden, ($('shCtl').hidden ? 'no button' : 'button'));
      // THE PRICE PRESSED IS ONE THE PURSE COVERS AND THE FREE CREDITS DO NOT, read off the catalog.
      // It was the first price on the shelf until 1.58.0 retired the sleeping Claude that stood
      // there; the first price is the 10K black hole now, which no 1,500 purse reaches
      const held = SELLS.filter((i) => i.price > 1500 - 1000 && i.price <= 1500)[0];
      ok('there is something for sale between what is free and what is held, or this mode proves nothing',
        !!held && !!anyCell(held.key) && anyCell(held.key).classList.contains('buy'),
        held ? held.key : '(none)');
      h.mouseClick(anyCell(held.key)); advance(40);
      ok('the purchase the balance covers is still refused', btn().disabled && !$('shCtl').hidden,
        btn().textContent + (btn().disabled ? ' (off)' : ' (on)'));
      ok('and the reason given is the table holding them, not an empty purse',
        !note().hidden && note().textContent === 'Another table is holding these credits.',
        JSON.stringify(note().textContent));
      ok('nothing was bought', stored() === null, JSON.stringify(stored()));
      ok('no handler threw', h.errors.length === 0, h.errors.map((e) => e && e.message).join(' | '));
      return;
    }

    if (MODE === 'shop-poor') {
      ok('the stored door comes back as the shop', showing('panelShop') && bodyTabs() === 'tab-games', bodyTabs());
      // THE SHELF IS THE SCREEN, and it is all of the screen until a price is pressed: what is in
      // each moment is the point of this place whether anything can be afforded or not
      ok('five credits: the scenes are still drawn, because what is in them is the point',
        scenes().length === shop.SLOTS.length && $('shTry').hidden && $('shCtl').hidden,
        scenes().length + ' scene(s), ' + ($('shCtl').hidden ? 'no button' : 'button'));
      ok('nothing says it was bought', !doc.querySelector('#shSlots .sh-cell.owned .sh-tag[data-x]')
        && cells().every((c) => c.textContent !== 'own'),
        cells().map((c) => c.textContent).join(' '));
      // AIMING IS NOT AFFORDING, so a purse of five still aims. What it cannot do is press
      const want = doc.querySelectorAll('#panelShop .sh-cell.buy')[0];
      const wantKey = want && (want.getAttribute('data-key') || want.getAttribute('data-pool'));
      h.mouseClick(want); advance(40);
      ok('five credits: a price still aims, and then the button asks for that price and is off',
        btn().disabled && !note().hidden
        && note().textContent === 'You need ' + shop.itemOf(wantKey).price.toLocaleString('en-US') + ' credits.',
        JSON.stringify(note().textContent));
      ok('and the button is on the screen, because a price was pressed',
        !$('shCtl').hidden && btn().textContent === 'Buy', btn().textContent);
      // AIMING IS NOT AFFORDING. What the button is pointed at is the reader's, what it may be
      // pressed for is the host's, and a purse that cannot reach the price takes neither away
      // which cell that is comes from the shelf rather than from a name written here: the aim
      // falls on the first thing still for sale, and what stands first moved when a second
      // priced drawing went into an earlier scene (2026-11-20)
      {
        // THE WHOLE SCREEN AND NOT ONLY THE SCENES: the first price is on the row that has no scene
        // since 1.58.0 retired the one priced drawing a scene still sold
        const forSale = doc.querySelectorAll('#panelShop .sh-cell').filter((c) => c.classList.contains('buy'));
        const first = forSale[0];
        ok('and the price is still a cell that can be pressed, and still the one aimed at',
          !!first && first.localName === 'button' && first.classList.contains('aim')
          && forSale.filter((c) => c.classList.contains('aim')).length === 1,
          (first ? first.localName + ' ' + (first.getAttribute('class') || '') : 'nothing for sale')
          + ' | for sale ' + forSale.length);
      }
      ok('no handler threw', h.errors.length === 0, h.errors.map((e) => e && e.message).join(' | '));
      return;
    }

    // ---------- the shop of a reader who holds the receipts for what was withdrawn (1.58.2) ----------
    // The owner took three drawings off the price list on quality (1.58.0) and then from the readers
    // who had bought them as well, with the default put back in their place (1.58.2).
    // This reader bought all three while they were sold (GONE_REC, seeded through storage). What they
    // keep is the RECEIPT: the record and the balance it left, to the credit. What they lose is every
    // cell, ring, choice and switch the three had, so their shelf is the shelf of a reader who never
    // bought any of them, which the `shop` mode pins at length and this mode reads against.
    // THE STORED CHOICE IS NOT SEEDED HERE (the harness seeds the ledger and not mascotSlotsV1); a
    // stored `quiet <- sleep` and a pool naming the stocking are read through a real activation in
    // test/withdrawn.test.js
    if (MODE === 'shop-gone') {
      const ledgerG = JSON.stringify(h.gs.data.creditLedgerV1);
      const balG = h.ledgerBalance();
      const sentG = h.sent('shop').length;
      const aimedG = () => doc.querySelectorAll('#panelShop .sh-cell.aim');
      const forSaleG = () => doc.querySelectorAll('#panelShop .sh-cell.buy');
      const keysIn = (id) => doc.querySelectorAll('#shSlots .sh-cell[data-slot="' + id + '"]')
        .map((c) => c.getAttribute('data-key') || 'soon');
      ok('the stored door comes back as the shop, and the record is the one bought before 1.58.0',
        showing('panelShop') && !!stored() && GONE.every((k) => stored().owned[shop.slotOf(k)] === 1)
        && stored().spent === GONE_REC.spent && stored().moves === GONE_REC.moves,
        bodyTabs() + ' / ' + JSON.stringify(stored()));
      // THE RECEIPTS COUNT: the balance is the purse less what the three cost, not a credit back
      ok('and the balance is what the purse was less what the three cost, so nothing was refunded',
        balG === (SHELF + 5000) - GONE_REC.spent,
        balG + ' vs ' + ((SHELF + 5000) - GONE_REC.spent));
      // NO CELL FOR ANY OF THEM, ANYWHERE, and no label naming one
      ok('no cell anywhere on the shop is one of the three it holds receipts for',
        doc.querySelectorAll('#panelShop .sh-cell').every((c) => GONE.indexOf(anyKeyOf(c)) < 0)
        && shop.RETIRED.every((i) => doc.querySelectorAll('#panelShop [aria-label]')
          .every((e) => e.getAttribute('aria-label').indexOf(i.name) < 0)),
        doc.querySelectorAll('#panelShop .sh-cell').map(anyKeyOf).filter((k) => GONE.indexOf(k) >= 0).join() || 'none');
      // ...so the two scenes that held one are their free drawing, in use, and settled: the same
      // row a reader who bought nothing is shown. Beside it, work has an empty slot and quiet the
      // fish-bun Claude for sale (1.60.0), which a receipt for the sleeping one does not buy
      ok('the quiet and working scenes are their free drawing in use, as for anybody',
        keysIn('quiet').join('/') === 'float/fishbun' && keysIn('work').join('/') === 'snowball'
        && inScene('quiet', 'float').classList.contains('on') && inScene('work', 'snowball').classList.contains('on')
        && inScene('quiet', 'float').getAttribute('aria-label') === 'Floating Claude, in use'
        && inScene('work', 'snowball').getAttribute('aria-label') === 'Snowball Claude, in use'
        && inScene('quiet', 'float').localName !== 'button' && inScene('work', 'snowball').localName !== 'button'
        && inScene('quiet', 'fishbun').classList.contains('buy') && !inScene('quiet', 'fishbun').classList.contains('on')
        && scenes().every((sc) => sc.querySelectorAll('.sh-cell').length === 2),
        ['quiet', 'work'].map((id) => id + ':' + keysIn(id).join('/') + '='
          + (inScene(id, shop.SLOTS.filter((x) => x.id === id)[0].free) || { getAttribute: () => '(none)' }).getAttribute('aria-label')).join(' '));
      // ...and the row that has no scene is the black hole and the merry stocking, both for sale, and
      // two empty cells: the first stocking is not there, in play or otherwise
      ok('the row with no scene holds what is in the pool now and two empty cells, and no stocking of theirs',
        randCells().filter((c) => c.hasAttribute('data-pool')).map((c) => c.getAttribute('data-pool')).join() === shop.POOL.join()
        && randSoon().length === 4 - shop.POOL.length && !poolCell('stocking')
        && shop.POOL.every((k) => poolCell(k).classList.contains('buy') && !poolCell(k).classList.contains('on')),
        randCells().map((c) => (c.getAttribute('data-pool') || 'soon') + (c.classList.contains('on') ? '*' : '')).join('/'));
      // THE AIM BAR NEVER OFFERS ONE: what is for sale is the price list, exactly as for anybody
      ok('nothing is aimed, and what is for sale is the price list and none of the three',
        aimedG().length === 0 && $('shCtl').hidden
        && forSaleG().length === SELLS.length && forSaleG().every((c) => GONE.indexOf(anyKeyOf(c)) < 0),
        forSaleG().map(anyKeyOf).join() + ', ' + aimedG().length + ' aimed');
      // A CHOICE OF ONE IS REFUSED BY THE HOST, the receipt notwithstanding, and nothing is stored
      const slotsG = JSON.stringify(h.gs.data.mascotSlotsV1);
      for (const [slot, key] of [['quiet', 'sleep'], ['work', 'digging']]) {
        h.hostSend({ type: 'mascotSlot', slot, key }); advance(20);
        // read as "no cell for it appeared and the free one is still worn", not as the scene's
        // whole list: quiet holds the fish-bun Claude for sale beside its free one since 1.60.0
        const freeG = shop.SLOTS.filter((x) => x.id === slot)[0].free;
        ok('the host refuses ' + slot + ' <- "' + key + '" to the reader who holds its receipt',
          keysIn(slot).indexOf(key) < 0 && keysIn(slot)[0] === freeG
          && inScene(slot, freeG).classList.contains('on')
          && JSON.stringify(h.gs.data.mascotSlotsV1) === slotsG,
          keysIn(slot).join('/') + ' / ' + JSON.stringify(h.gs.data.mascotSlotsV1));
      }
      h.hostSend({ type: 'mascotPool', key: 'stocking', on: true }); advance(20);
      ok('and refuses to put the first stocking in play for them',
        !poolCell('stocking') && JSON.stringify(h.gs.data.mascotSlotsV1) === slotsG,
        JSON.stringify(h.gs.data.mascotSlotsV1));
      // A BUY FOR ONE OF THEM IS ANSWERED AS A WITHDRAWAL, not as a second purchase: they hold the
      // receipt and nothing they can wear (shop.js, whyNot), and it charges nothing
      for (const it of shop.RETIRED) {
        h.hostSend({ type: 'shop', op: 'buy', key: it.key, n: 9300 }); advance(20);
        ok('a buy for "' + it.key + '" tells its owner it is no longer sold, and charges nothing',
          !$('shErr').hidden && $('shErr').textContent === 'the ' + it.name + ' is no longer sold'
          && JSON.stringify(h.gs.data.creditLedgerV1) === ledgerG,
          JSON.stringify($('shErr').textContent) + ' / ' + JSON.stringify(stored()));
      }
      ok('and none of it spent, refunded or wrote the record',
        JSON.stringify(h.gs.data.creditLedgerV1) === ledgerG && h.ledgerBalance() === balG
        && h.sent('shop').length === sentG,
        JSON.stringify(stored()) + ', balance ' + h.ledgerBalance());
      ok('no handler threw', h.errors.length === 0, h.errors.map((e) => e && e.message).join(' | '));
      return;
    }

    // ---------- 3. the shelf: the scenes ----------
    ok('the stored door comes back as the shop, and the list is not drawn under it',
      showing('panelShop') && !showing('panelGames') && !showing('panelCross'), bodyTabs());
    ok('and it asked the host once for what it sells',
      h.sent('shop').filter((m) => m.op === 'open').length === 1,
      h.sent('shop').map((m) => m.op).join(','));
    // the heading: one arrow, the shop's own glyph, and a corner that stays empty.
    // IT IS NAMED FOR WHAT IT SELLS. `Shop` is the DOOR's word, where it stands beside `Games` and
    // the two pictures say what each one is; the screen behind it has no picture to lean on and
    // sells one kind of thing, so it says which (docs/shop-spec.md, 1-1)
    ok('the heading is an arrow, a glyph and the name',
      !!$('shBack') && doc.querySelectorAll('#panelShop .bj-back').length === 1
      && !!doc.querySelector('#panelShop .ihead .it svg')
      && doc.querySelector('#panelShop .bj-ttl').textContent === 'Mascot shop'
      && doc.querySelector('#panelShop .bj-side').textContent === '',
      doc.querySelector('#panelShop .ihead').textContent.trim());
    // ...AND WHAT IT SAYS IS THE CATALOG'S OWN LINE, not merely something. This used to check that
    // the second line was not empty, which a line saying the wrong thing passes, and a line saying
    // the wrong thing is what was reported about this screen. The five lines themselves are pinned
    // where they are decided (test/credits.test.js); what is pinned here is that the screen prints
    // them rather than wording its own
    ok('the shelf is the scenes, named, each saying which moment it is',
      scenes().length === shop.SLOTS.length
      && scenes().map((s) => s.querySelector('.sh-sn').textContent).join() === shop.SLOTS.map((s) => s.name).join()
      && scenes().map((s) => s.querySelector('.sh-sw').textContent).join() === shop.SLOTS.map((s) => s.when).join(),
      scenes().map((s) => s.querySelector('.sh-sn').textContent + '/' + s.querySelector('.sh-sw').textContent).join(' '));
    // A RECTANGLE: every scene shows as many cells as the widest one has, so a scene with one
    // drawing is not a short row that reads as broken. The cell a withdrawn drawing stood in is a
    // spare one like any other (1.58.2)
    const widest = Math.max.apply(null, shop.SLOTS.map((s) => s.opts.length));
    ok('every scene shows the same number of cells, which is the widest scene’s',
      scenes().every((s) => s.querySelectorAll('.sh-cell').length === widest),
      scenes().map((s) => s.querySelectorAll('.sh-cell').length).join(','));
    ok('and the spare ones are empty slots, which is where the next drawing goes',
      soon().length === shop.SLOTS.reduce((n, s) => n + (widest - s.opts.length), 0) && soon().length > 0,
      soon().length + ' empty');
    // ---------- 3a. WHAT IS OFF THE PRICE LIST IS NOT ON THE SCREEN ----------
    // The three drawings 1.58.0 retired and 1.58.2 withdrew (shop.js, RETIRED) have no cell anywhere:
    // not in a scene, not on the row that has no scene, and no label naming one. A cell would be a
    // price the host refuses, or a picture the package no longer ships. Their owners see the same
    // shelf, which is the `shop-gone` mode
    ok('no cell anywhere on the shop is a drawing that has left the price list',
      GONE.length === 3 && doc.querySelectorAll('#panelShop .sh-cell').every((c) => GONE.indexOf(anyKeyOf(c)) < 0)
      && shop.RETIRED.every((i) => doc.querySelectorAll('#panelShop [aria-label]')
        .every((e) => e.getAttribute('aria-label').indexOf(i.name) < 0)),
      doc.querySelectorAll('#panelShop .sh-cell').map(anyKeyOf).filter((k) => GONE.indexOf(k) >= 0).join() || GONE.join());
    // ...and the working scene, which held one, is its free drawing beside an empty slot. Quiet
    // held the other and has a drawing for sale in that place again since 1.60.0 (the fish-bun
    // Claude), which the purchase block below buys and wears
    ok('and the working scene that held one shows its free drawing beside an empty slot',
      ['work'].every((id) => {
        const sc = scenes().filter((s) => s.querySelector('.sh-opts').getAttribute('aria-label')
          === shop.SLOTS.filter((x) => x.id === id)[0].name)[0];
        const cs = sc ? sc.querySelectorAll('.sh-cell') : [];
        return cs.length === 2 && cs[0].getAttribute('data-key') === shop.SLOTS.filter((x) => x.id === id)[0].free
          && cs[1].classList.contains('soon');
      }),
      scenes().map((s) => s.querySelectorAll('.sh-cell').map((c) => anyKeyOf(c) || 'soon').join('/')).join(' '));

    // ---------- 4. three kinds of cell ----------
    // a drawing with a picture: its own, out of the ones the panel itself points at
    // every drawing the shelf shows anywhere: the scenes, and the row under them that has no scene.
    // Both kinds take their picture from the ones the panel itself points at, so a cell can never
    // show something the crab box never draws.
    // WALKED CELL BY CELL AND NOT KEY BY KEY. A key may stand in two scenes (shop.js, SLOTS), so a
    // lookup by key alone reads one of its two cells twice and the other one never
    const shelfCells = shop.SLOTS.reduce((a, sc) => a.concat(sc.opts.map((k) => [sc.id, k])), []);
    const picOk = ([id, k]) => picOf(inScene(id, k)) === artOf(k);
    const poolShown = shop.POOL;
    ok('every drawing on the shelf is the picture the panel would draw',
      shelfCells.every(picOk) && poolShown.every((k) => picOf(poolCell(k)) === artOf(k)),
      shelfCells.map(([id, k]) => id + '/' + k + (picOk([id, k]) ? ' ok' : ' MISMATCH'))
        .concat(poolShown.map((k) => k + (picOf(poolCell(k)) === artOf(k) ? ' ok' : ' MISMATCH'))).join(' '));
    // ...and nothing in the catalog is MISSING from it, which walking the cells no longer says by
    // itself: every drawing is in a scene or in the pool, and a row in neither would be bought and
    // then be nowhere (shop.js states that as the condition the fifth scene arrived under, and
    // asserts it at load). THE WITHDRAWN ONES THE OTHER WAY ROUND (1.58.2): they stand nowhere,
    // and the page carries no picture for them, which is what a cell for one would be drawn from
    const DRAWN = shop.ITEMS;
    const standsAt = (k) => shop.SLOTS.filter((sc) => sc.opts.indexOf(k) >= 0).map((sc) => sc.id).join('+')
      || (shop.POOL.indexOf(k) >= 0 ? 'pool' : 'NOWHERE');
    ok('and every drawing on sale stands somewhere on the shelf',
      DRAWN.every((i) => standsAt(i.key) !== 'NOWHERE'),
      DRAWN.map((i) => i.key + ':' + standsAt(i.key)).join(' '));
    ok('and no withdrawn drawing does, nor has a picture on the page to be drawn from',
      GONE.every((k) => standsAt(k) === 'NOWHERE' && artOf(k) === null),
      GONE.map((k) => k + ':' + standsAt(k) + ' art=' + artOf(k)).join(' '));
    // AN EMPTY SLOT HAS NO PICTURE. That is the separator that matters: it and the laptop crab are
    // both unpressable, so what tells them apart is that one of them has a crab in it
    ok('an empty slot carries no picture, no price and no name for what might go in it',
      soon().every((c) => !c.querySelector('img') && c.textContent.trim() === 'Soon'),
      soon().map((c) => JSON.stringify(c.textContent)).join(' '));
    ok('and a drawing that cannot be chosen is not an empty slot: it has its picture and its word',
      !!picOf(inScene('quiet', 'float')) && inScene('quiet', 'float').textContent.trim() === 'free'
      && !inScene('quiet', 'float').classList.contains('soon'),
      JSON.stringify(inScene('quiet', 'float') && inScene('quiet', 'float').textContent));
    // NOT PRESSABLE AND NOT IN THE TAB ORDER: something that cannot be chosen should not be
    // counted through by a reader on a keyboard
    ok('an empty slot is not a button',
      soon().every((c) => c.localName !== 'button' && !c.hasAttribute('tabindex')),
      soon().map((c) => c.localName).join(' '));
    // ...but A PRICE IS. The reported fault was a cell with a figure on it that did nothing when it
    // was pressed, and the answer is that pressing it aims the one control at that drawing.
    // EVERY PRICE ON THE SCREEN, both rows under the scenes included: since 1.58.0 retired the one
    // priced drawing a scene still sold (the sleeping Claude, which this named), a reader who bought
    // nothing finds every price on the row that has no scene and on the panel's shelf
    const prices = () => doc.querySelectorAll('#panelShop .sh-cell.buy');
    ok('every unbought price is a button, because pressing a price points Buy at it',
      prices().length > 0 && prices().every((c) => c.localName === 'button' && !c.hasAttribute('disabled')),
      prices().map((c) => anyKeyOf(c) + ':' + c.localName).join(' '));
    ok('and an empty slot has no drawing to name, so there is nothing to send for it',
      soon().every((c) => !c.hasAttribute('data-key') && !c.hasAttribute('data-slot')),
      soon().map((c) => c.getAttribute('data-key') + '/' + c.getAttribute('data-slot')).join(' '));
    // A SCENE IS SETTLED UNTIL THE READER HAS TWO OF THEIR OWN IN IT, which is not the same as
    // its having two cells. Quiet shows the floating Claude beside a fish-bun one that costs 10K
    // (1.60.0), and until that is bought there is still only one drawing to put in that moment, so
    // its cell is not a choosing button. Read off the catalog rather than named here, so a
    // drawing changing rung or scene moves this with it.
    // BY SCENE AND KEY, NOT BY KEY: `choosable` is two scenes now and they SHARE both their
    // drawings, so a lookup by key alone would read the typing row twice and never look at the work
    // row at all (shop.js, SLOTS)
    const settled = shop.SLOTS.filter((sc) => sc.opts.filter((k) => !shop.itemOf(k).price).length < 2);
    const choosable = shop.SLOTS.filter((sc) => sc.opts.filter((k) => !shop.itemOf(k).price).length > 1);
    ok('and nor is a drawing in a scene with nothing to choose between YET',
      settled.length > 0
      && settled.every((sc) => sc.opts.every((k) => inScene(sc.id, k).localName !== 'button'
        || inScene(sc.id, k).classList.contains('buy'))),
      settled.map((sc) => sc.id + ':' + sc.opts.map((k) => k + '=' + inScene(sc.id, k).localName
        + (inScene(sc.id, k).classList.contains('buy') ? '(buy)' : '')).join('/')).join(' '));
    // ...while a scene that HAS two free ones is pressable on both of them
    ok('a scene with two drawings of their own is pressable on both',
      choosable.length > 0
      && choosable.every((sc) => sc.opts.every((k) => inScene(sc.id, k).localName === 'button')),
      choosable.map((sc) => sc.id + ':' + sc.opts.map((k) => k + '=' + inScene(sc.id, k).localName).join('/')).join(' '));
    // EVERY PRICE ON THE SHELF IS A RUNG OF THE LADDER and is written the way the stake chips
    // write a figure. Walked over the catalog so a new drawing on a higher rung is covered here
    // the day it lands, rather than the one priced drawing this used to name
    const forSaleKeys = SELLS.map((i) => i.key);
    ok('every unbought row says what it costs, as the stake chips write a figure',
      forSaleKeys.length > 1
      && forSaleKeys.every((k) => anyCell(k).textContent.trim()
        === (shop.itemOf(k).price / 1000) + 'K'),
      forSaleKeys.map((k) => k + ':' + anyCell(k).textContent.trim()).join(' '));
    ok('and every one of those prices is a rung of the ladder, not a number of its own',
      forSaleKeys.every((k) => shop.PRICES.indexOf(shop.itemOf(k).price) >= 0),
      forSaleKeys.map((k) => k + '@' + shop.itemOf(k).price).join(' ') + ' vs ' + shop.PRICES.join('/'));
    // ...and a price says the figure in full out loud, wherever it is on the screen (this read the
    // sleeping Claude's cell until 1.58.0 retired it; the row that has no scene pins its own below)
    ok('and every cell says what it is for a reader who cannot see it',
      cells().every((c) => c.getAttribute('role') === 'img' || c.hasAttribute('aria-pressed'))
      && cells().every((c) => !!c.getAttribute('aria-label'))
      && prices().every((c) => c.getAttribute('aria-label')
        === shop.itemOf(anyKeyOf(c)).name + ', ' + shop.itemOf(anyKeyOf(c)).price.toLocaleString('en-US') + ' credits'),
      cells().concat(prices()).map((c) => JSON.stringify(c.getAttribute('aria-label'))).join(' '));

    // ---------- 4a. the row that has no scene ----------
    // THE LAST ROW IS NOT A SCENE, and the two reasons it is drawn apart are both checked here.
    // In meaning: it has no moment to belong to, so what it says under its name is the only honest
    // answer there is. Mechanically: the scenes above are a RECTANGLE sized by the widest of them,
    // so a four-cell row inside it would make all five of them four wide and eleven of the twenty
    // empty. It is out of that grid, under a hairline, in its own block.
    ok('the last row is outside the shelf’s rectangle, so the scenes keep their two cells',
      !!rand() && !doc.querySelector('#shSlots [data-pool]')
      && scenes().every((s) => s.querySelectorAll('.sh-cell').length === widest),
      scenes().map((s) => s.querySelectorAll('.sh-cell').length).join(','));
    ok('and it is divided off with a hairline rather than a card or a second accent',
      /\.sh-rand\{[^}]*border-top:1px solid var\(--iborder\)/.test(css())
      && !/\.sh-rand\{[^}]*background/.test(css()),
      (/\.sh-rand\{[^}]*\}/.exec(css()) || ['(no rule)'])[0]);
    ok('it names itself and says when, with the only answer it has',
      rand().querySelector('.sh-sn').textContent === 'Random'
      && rand().querySelector('.sh-sw').textContent === 'Now and then',
      rand().querySelector('.sh-sn').textContent + '/' + rand().querySelector('.sh-sw').textContent);
    // ...and the first stocking's old place is a spare cell like the rest (1.58.2)
    ok('the last row holds four cells, the spare ones empty, as the scenes’ spare ones are',
      randCells().length === 4 && randSoon().length === 4 - poolShown.length,
      randCells().length + ' cells, ' + randSoon().length + ' empty');
    // A CELL ON THIS ROW HAS TWO LIVES AND BOTH ARE PINNED. Unbought it is a price like every
    // other price on the shelf; bought it is the switch that is the whole of the off button.
    // This is the first life, because nothing on this row has been bought yet; the second is
    // checked where it exists, right after the purchase below.
    //
    // THE FIRST LIFE IS NOT A SPECIAL CASE. Same class, same word, same mark, same press: a
    // reader who learned the scenes' priced cells has nothing new to learn here, and a cell that
    // behaved differently would be a second vocabulary for one question
    const priced = poolShown.filter((k) => shop.itemOf(k).price);
    ok('the row has something priced on it, which is what the rest of this block is about',
      priced.length > 0, shop.POOL.map((k) => k + '@' + shop.itemOf(k).price).join(' '));
    ok('an unbought drawing in it wears its price, off the same ladder as the rest',
      priced.every((k) => poolCell(k).classList.contains('buy')
        && poolCell(k).textContent.trim() === (shop.itemOf(k).price / 1000) + 'K'
        && shop.PRICES.indexOf(shop.itemOf(k).price) >= 0),
      priced.map((k) => k + ':' + JSON.stringify(poolCell(k).textContent.trim())).join(' '));
    ok('and it is a button with the same state every priced cell carries, not a switch',
      priced.every((k) => poolCell(k).localName === 'button'
        && poolCell(k).hasAttribute('aria-pressed')
        && !/in play|, off$/.test(poolCell(k).getAttribute('aria-label'))),
      priced.map((k) => k + ':' + JSON.stringify(poolCell(k).getAttribute('aria-label'))).join(' '));
    // AND IT SAYS THE FIGURE OUT LOUD, because a reader who cannot see the tag is being asked to
    // spend. The tag is `10K` and the label is the whole number, which is the scenes' rule
    ok('and it reads out the price in full rather than the tag',
      priced.every((k) => poolCell(k).getAttribute('aria-label')
        === shop.itemOf(k).name + ', ' + shop.itemOf(k).price.toLocaleString('en-US') + ' credits'),
      priced.map((k) => JSON.stringify(poolCell(k).getAttribute('aria-label'))).join(' '));
    // NOTHING UNBOUGHT IS IN PLAY. The ring means "this one is showing" everywhere on this screen,
    // and a drawing nobody paid for showing up would be a teaser for something unsummonable
    ok('and nothing unbought wears the ring, because nothing unbought is in play',
      priced.every((k) => !poolCell(k).classList.contains('on')),
      priced.map((k) => k + ':' + (poolCell(k).getAttribute('class') || '')).join(' '));
    // ---------- 4b. NO THIRD SHELF (1.55.0) ----------
    //
    // The agents' appearances were a third block on this screen from 1.48.0, and the owner took them
    // off it: this screen sells what the Usage tab wears, and an appearance is worn by an agent, so
    // it is sold in that agent's settings sheet, on the cell that puts it on (_crew.js, the
    // crew-locked and crew-buy modes, which carry what this block used to pin about the cells).
    // What is pinned HERE is that it is GONE rather than hidden: a block left in the page under
    // display:none is still a row of buttons for anything that does not read the stylesheet, and a
    // name read out with no way to act on it is the dead end the move was made to remove.
    const CREW = shop.CREW;
    const crewKeys = CREW.map((c) => c.key);
    const keyOf = (c) => c.getAttribute('data-key') || c.getAttribute('data-pool') || c.getAttribute('data-theme');
    ok('there is no Crew row on the shop, and no cell on it sells an appearance',
      CREW.length > 0 && !$('shCrew') && !doc.querySelector('#panelShop [data-crew]')
      && doc.querySelectorAll('#panelShop .sh-cell').every((c) => crewKeys.indexOf(keyOf(c)) < 0),
      ($('shCrew') ? '#shCrew is in the page, ' : '')
      + doc.querySelectorAll('#panelShop .sh-cell').filter((c) => crewKeys.indexOf(keyOf(c)) >= 0).map(keyOf).join());
    ok('and nothing on it names one, in print or out loud',
      CREW.every((c) => $('panelShop').textContent.indexOf(c.name) < 0
        && doc.querySelectorAll('#panelShop [aria-label]').every((e) => e.getAttribute('aria-label').indexOf(c.name) < 0)),
      CREW.filter((c) => $('panelShop').textContent.indexOf(c.name) >= 0).map((c) => c.name).join());
    // ...and the rules that drew it went with it, so nothing in the stylesheet is left waiting for
    // a block to come back
    ok('and the stylesheet has no rule for the row or for its sprite preview',
      !/\.sh-crew[\{\s]/.test(css()) && !/\.sh-sprite[\{\[]/.test(css()),
      ((/\.sh-crew[^}]*\}/.exec(css()) || /\.sh-sprite[^}]*\}/.exec(css()) || ['(none)'])[0]));
    // THE PRICES DID NOT MOVE WITH IT. The catalog is the same rows at the same rungs, counted off
    // the sheet's frames; where they are drawn is the only thing that changed (host.test.js pins
    // the push carrying them, _crew.js the cell that shows them)
    const SHEETS = require(h.path.join(h.EXT, 'sprites.js')).buildNpcCatalog((n) => n, null);
    ok('and the appearances are still priced, at the rung of each sheet\'s own frame count',
      CREW.every((c) => !!SHEETS[c.key] && c.price === shop.rungOf(SHEETS[c.key].idleFrames)
        && shop.PRICES.indexOf(c.price) >= 0),
      CREW.map((c) => c.key + ': ' + (SHEETS[c.key] || {}).idleFrames + ' frames @' + c.price).join(' '));

    // ---------- 5. what is worn, and what is on sale ----------
    // ONE RING PER SCENE AND IT IS ON THE FREE DRAWING, read off the catalog rather than listed
    // here: a scene whose fallback moved would otherwise pass this while redrawing every installed
    // copy. By scene and not by key, because two scenes share a free drawing (shop.js, SLOTS)
    ok('one drawing is in use in every scene, and it is the one that comes with the extension',
      worn().length === shop.SLOTS.length
      && shop.SLOTS.every((sc) => inScene(sc.id, sc.free).classList.contains('on')),
      cells().filter((c) => c.classList.contains('on')).map((c) => c.getAttribute('aria-label')).join(' | '));
    // ...and the shared drawing says which of its two cells is which, which is the whole of what a
    // reader could not tell before: the floating Claude is IN USE in the quiet scene it is the
    // fallback of and merely THEIRS in the burning scene (the busy desk crab made this point between
    // typing and work until 1.57.0 took it out)
    ok('and the one in use says so in words too, not only with a ring',
      inScene('quiet', 'float').getAttribute('aria-label') === 'Floating Claude, in use'
      && inScene('burn', 'float').getAttribute('aria-label') === 'Floating Claude, yours'
      && inScene('burn', 'dozing').getAttribute('aria-label') === 'Dozing Claude, in use',
      inScene('burn', 'float').getAttribute('aria-label') + ' / '
      + inScene('burn', 'dozing').getAttribute('aria-label'));
    // ---------- 5a. NOTHING IS AIMED UNTIL SOMETHING IS PRESSED ----------
    // The screen used to open with the first thing on the shelf already aimed at, so that a cell
    // being pressable was visible from the start. The reader threw it out, and the reason is the
    // better one: a live Buy on a screen nobody has touched is a button that will spend something
    // they did not choose, and what it was pointed at was a mark further up the shelf.
    const aimed = () => doc.querySelectorAll('#panelShop .sh-cell.aim');
    const forSale = () => doc.querySelectorAll('#panelShop .sh-cell.buy');
    // CHOOSING IS NOT AIMING, and this is the only place it can be seen: once a price has been
    // pressed the button is out and a choice could not be told from it. So it is checked here,
    // before anything has been pressed, and the scene is put back the way it was found.
    // A free cell has no price, nothing on this screen will ever charge for it, and a Buy button
    // appearing because somebody swapped which crab is in a moment would be a button offering to
    // sell them what they already have
    // the cell is named by its SCENE AND ITS KEY and looked up again after the press: a press
    // rebuilds the whole shelf, so the node pressed is detached by the answer to its own press, and
    // the key on its own no longer names one cell (two scenes share both of their drawings). By key
    // alone this reads correctly today only because of the order the scenes happen to be listed in,
    // and would turn into a test that presses one scene and puts ANOTHER one back the day that
    // order or `work.opts` moved
    const pickFrom = cells().filter((c) => c.classList.contains('pick') && !c.classList.contains('on'))[0];
    const pickSlot = pickFrom.getAttribute('data-slot');
    const pickKey = pickFrom.getAttribute('data-key');
    const backKey = cells().filter((c) => c.classList.contains('on')
      && c.getAttribute('data-slot') === pickSlot)[0].getAttribute('data-key');
    h.mouseClick(pickFrom); advance(40);
    ok('pressing a drawing with no price changes the scene and brings no button out',
      inScene(pickSlot, pickKey).classList.contains('on') && $('shCtl').hidden && $('shTry').hidden
      && doc.querySelectorAll('#panelShop .sh-cell.aim').length === 0,
      pickSlot + ': ' + inScene(pickSlot, pickKey).getAttribute('aria-label') + ' | '
      + ($('shCtl').hidden ? 'no button' : 'BUTTON') + ', ' + aimed().length + ' aimed');
    h.mouseClick(inScene(pickSlot, backKey)); advance(40);   // put that scene back as it was found
    ok('the shelf opens with things for sale on it and nothing aimed at',
      forSale().length === SELLS.length && aimed().length === 0,
      forSale().length + ' for sale, ' + aimed().length + ' aimed');
    ok('and so there is no block and no button, rather than a button nobody pointed',
      $('shTry').hidden && $('shCtl').hidden && note().hidden,
      ($('shTry').hidden ? 'no block' : 'block') + ', ' + ($('shCtl').hidden ? 'no button' : 'button'));
    // WHAT SAYS A CELL CAN BE PRESSED IS THE PRICE ON IT. That is the thing the old fallback was
    // there to replace, so it has to be on every one of them or the screen says nothing at all
    ok('what says a cell may be pressed is the price written on it',
      forSale().map((c) => c.textContent.trim()).every((t) => /^\d+K$/.test(t)),
      forSale().map((c) => (c.getAttribute('data-key') || c.getAttribute('data-pool')) + ':' + c.textContent.trim()).join(' '));
    // THE WHOLE SHELF IS ABOVE THE BUTTON, in DOM order, which is what makes a bar under a price
    // point DOWN at the button that pays it. The last row sat below the button for one version,
    // from when nothing in it had a price; a bar down there pointed up past the thing it meant
    const order = $('panelShop').children.map((e) => e.getAttribute('id') || e.getAttribute('class'));
    const at = (id) => order.indexOf(id);
    ok('the whole shelf, both extra rows included, comes before the button in the page',
      at('shSlots') >= 0 && at('shRand') > at('shSlots') && at('shThemes') > at('shRand')
      && at('shTry') > at('shThemes') && at('shCtl') > at('shTry'),
      order.join(' > '));
    // ---------- 5b. ...AND THEN IT IS PRESSED ----------
    // WHICH CELL IS READ OFF THE SHELF, not written here: what stands first for sale moved the day
    // a second priced drawing went into an earlier scene (2026-11-20, the sleeping crab in quiet)
    h.mouseClick(forSale()[0]); advance(40);
    const aim0 = doc.querySelector('#panelShop .sh-cell.aim');
    const aim0Key = aim0 && (aim0.getAttribute('data-key') || aim0.getAttribute('data-pool'));
    ok('a press on a price is what brings the block and the button out',
      !$('shTry').hidden && !$('shCtl').hidden && !!aim0Key, aim0Key);
    ok('what is on sale sits next to the button that buys it, at its real size',
      !!aim0Key && srcOf($('shArt')) === artOf(aim0Key)
      && $('shName').textContent === shop.itemOf(aim0Key).name
      && $('shPrice').textContent.indexOf(shop.itemOf(aim0Key).price.toLocaleString('en-US')) >= 0,
      $('shName').textContent + ' ' + $('shPrice').textContent);
    // ONE MARK ON THE WHOLE SCREEN, and that means both rows: the last row's priced cells can be
    // aimed at too, so counting only the scenes would miss a second bar appearing down there
    ok('and the cell it was filled from is marked, so the two point at each other',
      !!aim0 && aim0.getAttribute('aria-pressed') === 'true'
      && doc.querySelectorAll('#panelShop .sh-cell.aim').length === 1,
      doc.querySelectorAll('#panelShop .sh-cell.aim')
        .map((c) => c.getAttribute('data-key') || c.getAttribute('data-pool')).join());
    // ONE ACCENT, TWO SHAPES. A ring encloses the cell and says what is in that scene; a bar lies
    // on the bottom edge and says what Buy pays. The screen gains no second colour for it, and the
    // bar is a fill rather than a lifted plate so the high-contrast theme still shows it
    ok('the two marks are one colour in two shapes, and neither is a new colour',
      /\.sh-cell\.on\{[^}]*box-shadow:inset 0 0 0 1\.5px #e8895a/.test(css())
      && /\.sh-cell\.aim::after\{[^}]*background:#e8895a/.test(css())
      && !/\.sh-cell\.aim[^}]*box-shadow/.test(css()),
      (/\.sh-cell\.aim::after\{[^}]*\}/.exec(css()) || ['(no rule)'])[0]);
    ok('and the worn ring and the aimed bar are never on one cell',
      cells().every((c) => !(c.classList.contains('on') && c.classList.contains('aim'))),
      cells().filter((c) => c.classList.contains('aim')).map((c) => c.getAttribute('class')).join(' | '));
    ok('and it is the mascot box to the pixel, so the preview and the panel cannot disagree',
      /\.sh-try img\{[^}]*width:88px/.test(css()) && /\.sh-try img\{[^}]*height:74px/.test(css())
      && /\.sh-try img\{[^}]*object-fit:contain/.test(css())
      && /\.sh-try img\{[^}]*object-position:bottom/.test(css()),
      (/\.sh-try img\{[^}]*\}/.exec(css()) || [''])[0]);
    ok('nothing is spent by arriving or by aiming', stored() === null, JSON.stringify(stored()));
    // ---------- 5c. AND THE BLOCK IS BROUGHT TO WHERE IT CAN BE SEEN ----------
    // The shelf grew a row with the fifth scene, which puts this block below the fold of a 600px
    // sidebar, and a block that appears where nobody can see it does not keep the contract above
    // (docs/shop-spec.md, 3-3a). The fake DOM scrolls nothing and records the ask, which is the
    // part worth pinning: WHO asks and WHEN
    // THE ASK IS ALSO THE FIRST ONE ON THIS SCREEN, which is what says the press on a free cell a
    // few blocks up asked for nothing: a choice brings no block out, so there is nothing to bring
    // into view
    const scrolls = () => doc.scrollLog || [];
    ok('the press brought the block into view, and it is the only thing asked to move',
      scrolls().length === 1 && scrolls()[0].id === 'shTry' && scrolls()[0].block === 'nearest',
      JSON.stringify(scrolls()));
    // AND IT IS A JUMP, not a glide: there is no `behavior`, so this is outside the one piece of
    // motion this screen has and a reader who asked for no motion gets none.
    // READ THROUGH AN EMPTY OBJECT, so that a log with nothing in it is ONE failed check rather
    // than a TypeError thrown out of the middle of this run: a throw here took the whole file down
    // and the sixty-five checks below it were never reached
    ok('and it is not an animation, so reduced motion has nothing to turn off',
      !(scrolls()[0] || {}).behavior, JSON.stringify(scrolls()[0]));
    // NOT ON A REPAINT. The same repaint runs for another window's purchase and for credits
    // landing, and scrolling there would move what somebody is reading while they did nothing
    h.hostSend({ type: 'shop', op: 'open', n: 9050 }); advance(20);
    ok('a repaint nobody asked for leaves the view where it is',
      scrolls().length === 1 && !$('shTry').hidden, scrolls().length + ' ask(s)');
    // ---------- 5d. A DOM THAT CANNOT SCROLL ITSELF ----------
    // The product asks for the scroll rather than assuming it, for a webview old enough not to have
    // it, and that guard is now the one line on this screen no run reaches: this DOM has the method.
    // So the method is taken OFF the block for one press and the press is run again. What is checked
    // is that the press still does everything else it does, because the guard exists to stop a
    // missing method taking the whole press down with it, and that nothing was logged while it was
    // gone (webview.js, shopShowSale)
    const tryBlock = $('shTry');
    const realScroll = tryBlock.scrollIntoView;
    tryBlock.scrollIntoView = undefined;
    $('shTry').classList.remove('ping');
    // THE PRESS IS CAUGHT RATHER THAN LET THROW, which is this block's own subject turned on itself:
    // a press that throws is exactly what the guard prevents, and letting that throw out of here
    // would end the run and take every check below it with it. So the throw IS the failure, said in
    // one line, and the rest of the file still runs
    let threw = null;
    try { h.mouseClick(forSale()[0]); advance(40); } catch (e) { threw = (e && e.message) || String(e); }
    ok('a block with no scrollIntoView on it takes the press without throwing, and asks for nothing',
      !threw && scrolls().length === 1 && !$('shTry').hidden && !$('shCtl').hidden
      && $('shTry').classList.contains('ping')
      && doc.querySelectorAll('#panelShop .sh-cell.aim').length === 1,
      (threw ? 'THREW: ' + threw + ', ' : '') + scrolls().length + ' ask(s), '
      + ($('shTry').hidden ? 'no block' : 'block')
      + ', ' + doc.querySelectorAll('#panelShop .sh-cell.aim').length + ' aimed');
    tryBlock.scrollIntoView = realScroll;

    // ---------- 6. choosing, which is not buying ----------
    const ledger0 = JSON.stringify(h.gs.data.creditLedgerV1);
    const sent0 = h.sent('shop').length;
    // THE LAST ROW'S PRICE IS PRESSED THE WAY EVERY PRICE IS, because that is what it is until it
    // is bought: the press points the one button at it and sends nothing. The switch that cell
    // becomes afterwards is checked after the purchase, which is where it exists
    const poolBuy = poolShown.filter((k) => shop.itemOf(k).price)[0];
    h.mouseClick(poolCell(poolBuy)); advance(40);
    ok('a price on the last row aims the one button at itself, like every other price',
      poolCell(poolBuy).classList.contains('aim')
      && poolCell(poolBuy).getAttribute('aria-pressed') === 'true'
      && $('shName').textContent === shop.itemOf(poolBuy).name
      && doc.querySelectorAll('#panelShop .sh-cell.aim').length === 1,
      $('shName').textContent + ' | aim on ' + doc.querySelectorAll('#panelShop .sh-cell.aim')
        .map((c) => c.getAttribute('data-key') || c.getAttribute('data-pool')).join());
    ok('and it does not switch anything on, because nobody owns it yet',
      !poolCell(poolBuy).classList.contains('on') && h.sent('mascotPool').length === 0,
      JSON.stringify(h.sent('mascotPool')));
    ok('and aiming at it spent nothing and sent the host nothing',
      stored() === null && h.sent('shop').length === sent0, JSON.stringify(stored()));
    // ...and the aim goes back where it was, so the rest of this run reads the shelf as it found it.
    // THE FIRST PRICE ON THE WHOLE SCREEN and not in the scenes: no scene sells anything to a reader
    // who bought nothing since 1.58.0, so a lookup inside #shSlots finds no price at all
    h.mouseClick(forSale()[0]); advance(40);
    // NAMED BY SCENE, for the reason block 5a gives: the drawing pressed here stands in the burning
    // scene AND in the quiet scene, so this says which of the two rows is being pressed
    h.mouseClick(inScene('burn', 'float')); advance(20);   // a real press focuses what it presses
    ok('a choice swaps the drawing in that scene',
      inScene('burn', 'float').classList.contains('on')
      && !inScene('burn', 'dozing').classList.contains('on')
      && inScene('burn', 'float').getAttribute('aria-pressed') === 'true'
      && inScene('burn', 'dozing').getAttribute('aria-pressed') === 'false',
      wornKeys().join(' '));
    // ...AND IT SWAPPED ONE CELL. The other scene holding the floating Claude is untouched, which is
    // the trade 3-1b made in place of one choice covering both cells: what is read is the shared
    // drawing's other cell and the fact that one press wrote one key
    ok('and the other scene holding the floating Claude did not move with it',
      inScene('quiet', 'float').classList.contains('on')
      && Object.keys(h.gs.data.mascotSlotsV1).join() === 'burn',
      JSON.stringify(h.gs.data.mascotSlotsV1));
    ok('and it is stored where the nicknames are, not in the ledger',
      h.gs.data.mascotSlotsV1 && h.gs.data.mascotSlotsV1.burn === 'float',
      JSON.stringify(h.gs.data.mascotSlotsV1));
    // THE MONEY DID NOT MOVE. Not the record, not the balance, and not one shop message either:
    // a choice is a preference and it does not go through the shop's own channel at all
    ok('the money record did not move for it',
      JSON.stringify(h.gs.data.creditLedgerV1) === ledger0 && stored() === null,
      JSON.stringify(stored()));
    ok('and no shop message was sent for it', h.sent('shop').length === sent0,
      (h.sent('shop').length - sent0) + ' new shop message(s)');
    // the shelf is replaced wholesale by the repaint, so the cell the press was on is a DETACHED
    // node afterwards: what is read here is that the focus came back to the new one and not that
    // it was merely left on something with the same name
    ok('the keyboard lands back on the cell that was pressed, which is a new node',
      active() === inScene('burn', 'float') && $('shSlots').contains(active()),
      'on ' + (active() && active().getAttribute('data-slot'))
      + '/' + (active() && active().getAttribute('data-key'))
      + (active() && $('shSlots').contains(active()) ? ', attached' : ', DETACHED'));
    inScene('burn', 'dozing').click(); advance(20);
    ok('and choosing the other one back is the same move the other way',
      inScene('burn', 'dozing').classList.contains('on')
      && !inScene('burn', 'float').classList.contains('on')
      && h.gs.data.mascotSlotsV1.burn === 'dozing', wornKeys().join(' '));
    // 7. REFUSED BY THE HOST, not by the screen: a drawing that does not belong to the scene, one
    // nobody bought, and a scene that does not exist.
    // THE PAIRS MOVED WITH 1.53.1, when the floating Claude went free and into quiet beside burn.
    // `burn <- float` and `quiet <- float` stood here as "priced and unbought" and "not in that
    // scene"; both are allowed now, so the same two reasons are asked with the sleeping Claude: in
    // the scene it stood in, and in a scene it never stood in. Since 1.58.2 it stands in neither, so
    // both are refused as a drawing that does not go there, for its owners too (`shop-gone`).
    // THE OTHER TWO WITHDRAWN are asked the same way, in the scene and the pool they stood in.
    // `quiet <- idle` is the small Claude that left the catalog, which is what a stored choice of
    // it now is. `typing <- float` is a free drawing standing in TWO scenes, which still does not
    // make it a key every scene takes. The unknown scene is asked with a real key, so the scene is
    // the only thing wrong with that message.
    // THE STORED CHOICE IS READ TOO, not only the shelf. The shelf is composed by wornSlots, which
    // drops an unbought or misplaced choice on its own, so a host that STORED `quiet <- sleep` would
    // leave the rings exactly where they were and pass a check that read the rings alone
    const wornBefore = wornKeys().join(' ');
    const slotsBefore = JSON.stringify(h.gs.data.mascotSlotsV1);
    for (const [slot, key] of [['quiet', 'sleep'], ['burn', 'sleep'], ['work', 'digging'], ['quiet', 'idle'],
      ['typing', 'float'], ['burn', 'coding'], ['spent', 'working'], ['nope', 'float'],
      ['typing', 'working'], ['burn', 'despair'],
      ['typing', 'nothing'], ['typing', '']]) {
      h.hostSend({ type: 'mascotSlot', slot, key }); advance(20);
      ok('the host refuses ' + slot + ' <- "' + key + '", and nothing moves',
        wornKeys().join(' ') === wornBefore && JSON.stringify(h.gs.data.creditLedgerV1) === ledger0
        && JSON.stringify(h.gs.data.mascotSlotsV1) === slotsBefore,
        wornKeys().join(' ') + ' / ' + JSON.stringify(h.gs.data.mascotSlotsV1));
    }
    // ...and a withdrawn drawing cannot be switched into play, which is the pool's half of the same
    // rule (shop.js, whyNotPool). All three are asked: none of them is in the pool any more, the
    // first stocking that stood there included, so a loop over "the ones in the pool" would ask none
    for (const key of GONE) {
      h.hostSend({ type: 'mascotPool', key, on: true }); advance(20);
      ok('the host refuses to put "' + key + '" in play',
        !poolCell(key) && JSON.stringify(h.gs.data.mascotSlotsV1) === slotsBefore
        && JSON.stringify(h.gs.data.creditLedgerV1) === ledger0,
        JSON.stringify(h.gs.data.mascotSlotsV1));
    }

    // ---------- 7b. pressing a price, which is not buying either ----------
    // A PRESS IS ANSWERED EVEN WHEN THE SHELF HAS NOTHING TO MOVE: the cell pressed here is the
    // one already aimed at, and without this that press would look exactly like the fault that
    // was reported, a figure on a cell and nothing happening
    const ledger1 = JSON.stringify(h.gs.data.creditLedgerV1);
    const sent1a = h.sent('shop').length;
    const pool1a = h.sent('mascotPool').length;
    // THE CELL BLOCK 6 LEFT AIMED, read off the screen: the first price on it. That was the sleeping
    // Claude in quiet from 1.53.1 and the floating Claude on the burning scene's shelf before that;
    // since 1.58.0 retired the sleeping one it is the first priced drawing on the row with no scene
    const press7b = doc.querySelector('#panelShop .sh-cell.aim');
    const key7b = press7b && anyKeyOf(press7b);
    ok('there is a price aimed at from block 6, which is what this block presses again',
      !!key7b && press7b.classList.contains('buy'), key7b);
    $('shTry').classList.remove('ping');
    h.mouseClick(anyCell(key7b)); advance(20);
    ok('pressing the price answers in the block the price is in',
      $('shTry').classList.contains('ping') && srcOf($('shArt')) === artOf(key7b),
      $('shTry').getAttribute('class') || '(no class)');
    ok('and the aim stays where it was, because there is nothing else to aim at',
      anyCell(key7b).classList.contains('aim')
      && doc.querySelectorAll('#panelShop .sh-cell.aim').length === 1, wornKeys().join(' '));
    // ...and nothing it could belong to stored anything: a press on a price is not a choice of that
    // drawing, in a scene or in play
    ok('nothing was spent, nothing was sent and nothing was worn by it',
      JSON.stringify(h.gs.data.creditLedgerV1) === ledger1 && stored() === null
      && h.sent('shop').length === sent1a && h.sent('mascotPool').length === pool1a
      && !h.gs.data.mascotSlotsV1.quiet && !h.gs.data.mascotSlotsV1[shop.POOL_ID],
      JSON.stringify(stored()) + ' / ' + JSON.stringify(h.gs.data.mascotSlotsV1));
    ok('and the keyboard is still on the cell that was pressed',
      active() === anyCell(key7b) && $('panelShop').contains(active()), activeName());
    // the one piece of motion on this screen, and it is off where a reader asked for no motion
    ok('the answer is a step of attention, and it is off under reduced motion',
      /\.sh-try\.ping\{animation:shPing/.test(css())
      && /@media \(prefers-reduced-motion:reduce\)\{\.sh-try\.ping\{animation:none/.test(css()),
      (/\.sh-try\.ping\{[^}]*\}/.exec(css()) || ['(no rule)'])[0]);

    // ---------- 7c. TWO SHELVES, TWO PREVIEWS, ONE ON THE SCREEN ----------
    // A press on a theme aims the one button exactly as a press on a drawing does, and the block
    // beside that button shows what the row REALLY IS: a drawing is an img in the 88x74 box and a
    // theme is its colour chip. A preview that is not the real geometry is a promise this product
    // then breaks, so exactly one of them is on the screen at a time. There were three until 1.55.0;
    // the third was the appearances' sprite box, and it left with their row (block 4b)
    const theme0 = SELLS.filter((i) => shop.isTheme(i.key))[0];
    ok('there is a theme for sale, which is what the rest of this block needs', !!theme0 && !!themeCell(theme0.key),
      theme0 ? theme0.key : '(none)');
    h.mouseClick(themeCell(theme0.key)); advance(40);
    ok('a press on a theme aims the one button at itself, like every other price',
      themeCell(theme0.key).classList.contains('aim')
      && themeCell(theme0.key).getAttribute('aria-pressed') === 'true'
      && $('shName').textContent === theme0.name
      && $('shPrice').textContent.indexOf(theme0.price.toLocaleString('en-US')) >= 0
      && doc.querySelectorAll('#panelShop .sh-cell.aim').length === 1,
      $('shName').textContent + ' | aim on ' + doc.querySelectorAll('#panelShop .sh-cell.aim').map(keyOf).join());
    ok('and the block shows the chip, with the image box hidden and no third box in the page',
      !$('shChip').hidden && $('shArt').hidden && !srcOf($('shArt')) && !$('shSprite'),
      ($('shChip').hidden ? 'no chip' : 'chip') + ', ' + ($('shArt').hidden ? 'no img' : 'IMG')
      + ($('shSprite') ? ', a sprite box is still in the page' : ''));
    ok('and aiming at it spent nothing and changed nothing on any agent',
      stored() === null && h.sent('setAppearance').length === 0, JSON.stringify(stored()));
    // the aim goes back to where block 7b left it, so block 8 reads the shelf as it was written for
    h.mouseClick(anyCell(key7b)); advance(40);
    ok('and the aim goes back to the drawing it was on',
      anyCell(key7b).classList.contains('aim')
      && doc.querySelectorAll('#panelShop .sh-cell.aim').length === 1
      && !$('shArt').hidden && $('shChip').hidden,
      srcOf($('shArt')));

    // ---------- 8. the purchase ----------
    // EVERY PURCHASE IS TWO PRESSES: the cell, then the button. There is no aim until the first
    // of them, so this is the whole shape of buying anything now.
    // WHICH ITEM IS READ OFF THE SHELF, not written here. What stands first for sale moves
    // whenever a priced drawing joins an earlier scene (2026-11-20: the sleeping crab in quiet) or
    // leaves one (1.58.0: the same crab, off the price list)
    const bal0 = h.ledgerBalance();
    // THE AIM IS A CURSOR AND IT SURVIVES until something is bought: a press put it here a few
    // blocks up and nothing since has taken it away, so the button is still on the screen
    const aimCell = doc.querySelector('#panelShop .sh-cell.aim');
    const aimKey = aimCell && anyKeyOf(aimCell);
    const aimSlot = aimCell && aimCell.getAttribute('data-slot');
    const price = aimKey ? shop.itemOf(aimKey).price : 0;
    ok('the press from a few blocks up is still aimed, and the button is still there for it',
      !!aimKey && price > 0 && !$('shCtl').hidden && !$('shTry').hidden, aimKey + ' at ' + price);
    // A SCENE SELLS ONE AGAIN (1.60.0). 1.58.2 withdrew the two priced drawings scenes held, and
    // the fish-bun Claude went into quiet's free place beside the floating one, so the first price
    // is a scene's again and the checks of what a bought drawing does in its scene (worn at once,
    // the scene pressable, taken out and put back) are back here. The scene is read off the aim
    const aimFree = shop.SLOTS.filter((s) => s.id === aimSlot).map((s) => s.free)[0];
    ok('the first price is a drawing in a scene, beside that scene’s free one',
      !!aimCell && !!aimSlot && !!aimFree && !!inScene(aimSlot, aimFree)
      && shop.SLOTS.some((s) => s.id === aimSlot && s.opts.indexOf(aimKey) >= 0),
      aimKey + ' in ' + aimSlot + ' | scene prices: ' + doc.querySelectorAll('#shSlots .sh-cell.buy').map(anyKeyOf).join());
    ok('it can be afforded, which is what the next few checks need', !btn().disabled, btn().textContent);
    btn().click(); advance(20);
    ok('buying charges the price exactly once',
      h.ledgerBalance() === bal0 - price, bal0 + ' -> ' + h.ledgerBalance());
    ok('and the ledger holds the purchase and the money in ONE record',
      !!stored() && stored().spent === price
      && Object.keys(stored().owned).join() === shop.slotOf(aimKey) && stored().moves === 1,
      JSON.stringify(stored()));
    advance(700);   // the header counts down to its new figure; this is past the end of that
    ok('the header says the same thing the record does',
      h.hdrBal() === (bal0 - price).toLocaleString('en-US'), h.hdrBal());
    // A PURCHASE IS NOT AN EARNING: the coin does not flip and the figure does not roll, which is
    // what setCreditsQuiet is for (webview.js)
    ok('and the header does not celebrate it',
      !$('ccBal').classList.contains('roll')
      && !doc.querySelector('#hdCredits .cc-coin').classList.contains('flip'),
      $('ccBal').getAttribute('class') || '(no class)');
    // IT IS WORN AT ONCE. A purchase that showed nothing until a second press would read as
    // nothing having happened
    ok('what was bought is in its scene without a second press',
      inScene(aimSlot, aimKey).classList.contains('on')
      && !inScene(aimSlot, aimFree).classList.contains('on'),
      wornKeys().join(' '));
    ok('and the scene it went into can now be pressed, because there are two of their own in it',
      inScene(aimSlot, aimKey).localName === 'button' && inScene(aimSlot, aimFree).localName === 'button'
      && inScene(aimSlot, aimKey).textContent.trim() === 'own',
      inScene(aimSlot, aimKey).localName + '/' + inScene(aimSlot, aimFree).localName
      + ' ' + inScene(aimSlot, aimKey).textContent);
    ok('it said so out loud, once',
      new RegExp(shop.itemOf(aimKey).name + ' bought').test($('shLive').textContent), $('shLive').textContent);
    // AND THE BUTTON LEAVES AGAIN, with priced cells still on the shelf. That is the half of the
    // new rule that cost something to get wrong: the aim is cleared by the purchase taking its
    // drawing off the sale list, so the NEXT purchase starts from a press exactly like this one
    ok('the button goes away again after one purchase, though there is still plenty for sale',
      $('shTry').hidden && $('shCtl').hidden
      && doc.querySelectorAll('#panelShop .sh-cell.aim').length === 0
      && doc.querySelectorAll('#panelShop .sh-cell.buy').length > 0,
      doc.querySelectorAll('#panelShop .sh-cell.buy').length + ' still for sale, '
      + ($('shCtl').hidden ? 'no button' : 'BUTTON STILL THERE'));
    // THE SHOP STOPS BEING A SHOP, but only once there is nothing left. Buy the rest the way the
    // reader has to: press a price, press the button, and count the pairs rather than the items
    let more = 0;
    while (doc.querySelectorAll('#panelShop .sh-cell.buy').length && more < SELLS.length + 2) {
      h.mouseClick(doc.querySelectorAll('#panelShop .sh-cell.buy')[0]); advance(40);
      if ($('shCtl').hidden || btn().disabled) break;
      btn().click(); advance(20);
      more++;
    }
    ok('the rest of the shelf is bought the same way, a press on the cell and a press on the button',
      more === SELLS.length - 1, more + ' more purchase(s)');
    ok('with nothing left to sell, the sale block and the button leave together',
      $('shTry').hidden && $('shCtl').hidden && note().hidden,
      ($('shTry').hidden ? 'no block' : 'block') + ', ' + ($('shCtl').hidden ? 'no button' : 'button'));
    // ...and the mark that pointed at the button goes with them. A bar under a price with no
    // button under it would be a cursor on a control that is not there any more
    ok('and nothing anywhere on the screen is still a price or a mark',
      doc.querySelectorAll('#panelShop .sh-cell.aim').length === 0
      && doc.querySelectorAll('#panelShop .sh-cell.buy').length === 0,
      doc.querySelectorAll('#panelShop .sh-cell.aim,#panelShop .sh-cell.buy')
        .map((c) => c.getAttribute('data-key') || c.getAttribute('data-pool')).join());
    ok('and the stylesheet really hides a hidden sale block, which display:flex would not',
      /\.sh-try\[hidden\]\{display:none/.test(css()),
      (/\.sh-try\[hidden\][^}]*\}/.exec(css()) || ['(no rule)'])[0]);
    // WHAT THE WHOLE SHELF COST, summed off the catalog rather than written down, so a drawing
    // moving rung moves this with it
    const spentAll = SELLS.reduce((n, i) => n + i.price, 0);
    ok('the purse is down by the sum of the shelf and not a credit more',
      stored().spent === spentAll && h.ledgerBalance() === bal0 - spentAll,
      bal0 + ' -> ' + h.ledgerBalance() + ' against ' + spentAll);

    // ---------- 8b. BUYING EVERYTHING HERE BOUGHT NO APPEARANCE ----------
    // What an owned appearance looks like is the picker's to say now (_crew.js, crew-buy), and the
    // shop has one thing left to answer about them: emptying this whole screen spent nothing on the
    // third prefix, so a reader who bought every drawing and theme still has the appearances to buy
    // where they are worn, and nothing was put on an agent by any of it
    ok('the shop bought everything it sells and not one appearance',
      CREW.every((c) => !stored().owned[shop.slotOf(c.key)])
      && h.sent('setAppearance').length === 0
      && Object.keys(h.gs.data.agentAppearanceV1 || {}).length === 0,
      JSON.stringify(stored().owned) + ' / ' + JSON.stringify(h.gs.data.agentAppearanceV1 || {}));
    ok('and no purchase from this screen named an agent',
      h.sent('shop').every((m) => m.agent === undefined),
      h.sent('shop').filter((m) => m.agent !== undefined).map((m) => m.key + '->' + m.agent).join());

    // ---------- 8a. THE SECOND LIFE OF A POOL CELL ----------
    // A cell on the last row was a price a moment ago and is a switch now. That is the whole
    // bargain of selling something nobody can summon: buying it is what puts it in play, and the
    // off switch is the thing bought rather than a setting somewhere else
    ok('a drawing on the last row is in play the moment it is bought, with no second press',
      poolCell(poolBuy).classList.contains('on')
      && poolCell(poolBuy).getAttribute('aria-label') === shop.itemOf(poolBuy).name + ', in play',
      poolCell(poolBuy).getAttribute('aria-label'));
    ok('and its cell stopped being a price and became a switch',
      !poolCell(poolBuy).classList.contains('buy') && !poolCell(poolBuy).classList.contains('aim')
      && poolCell(poolBuy).textContent.trim() === 'on',
      (poolCell(poolBuy).getAttribute('class') || '') + ' ' + JSON.stringify(poolCell(poolBuy).textContent.trim()));
    const spentBefore = stored().spent;
    poolCell(poolBuy).focus();
    poolCell(poolBuy).click(); advance(40);
    ok('one press takes it out of play, and the screen waits for the host to say so',
      !poolCell(poolBuy).classList.contains('on')
      && poolCell(poolBuy).getAttribute('aria-pressed') === 'false'
      && poolCell(poolBuy).textContent.trim() === 'off',
      poolCell(poolBuy).getAttribute('aria-label'));
    // A PRESS REBUILDS THE WHOLE SHELF, so the cell the keyboard was standing on is detached by
    // the answer to its own press. The scenes' cells are handed back by name and this row's have
    // to be too, or a reader on a keyboard is put back at the top of the panel every time
    ok('and the keyboard is handed back to the cell that was pressed, not to the top of the panel',
      doc.activeElement === poolCell(poolBuy),
      doc.activeElement && (doc.activeElement.getAttribute('aria-label') || doc.activeElement.localName));
    poolCell(poolBuy).click(); advance(40);
    ok('and a second press puts it back', poolCell(poolBuy).classList.contains('on'),
      poolCell(poolBuy).getAttribute('aria-label'));
    // SWITCHING IS NOT SELLING BACK. Taking it out of play must not look like a refund, or the
    // one-direction promise this shop makes is a lie (shop.js, there is no refund)
    ok('and switching it off and on neither charged nor refunded anything',
      stored().spent === spentBefore && h.ledgerBalance() === bal0 - spentAll
      && stored().owned[shop.slotOf(poolBuy)] === 1, JSON.stringify(stored()));

    // ...and a bought drawing can be taken back out of its scene, by name, which is what keeps an
    // explicit choice of the free drawing from being overruled by the purchase. Which scene that
    // is comes off the aim the run started with rather than a name written here
    inScene(aimSlot, aimFree).click(); advance(20);
    ok('the bought drawing can be taken back out of its scene',
      inScene(aimSlot, aimFree).classList.contains('on')
      && !inScene(aimSlot, aimKey).classList.contains('on')
      && h.gs.data.mascotSlotsV1[aimSlot] === aimFree, wornKeys().join(' '));
    ok('and that did not refund anything',
      stored().spent === spentAll && h.ledgerBalance() === bal0 - spentAll, JSON.stringify(stored()));
    inScene(aimSlot, aimKey).click(); advance(20);
    ok('and put back in', inScene(aimSlot, aimKey).classList.contains('on'), wornKeys().join(' '));
    // the same press again is refused BY THE HOST, and the shelf does not move
    const ownedSig = Object.keys(stored().owned).sort().join();
    h.hostSend({ type: 'shop', op: 'buy', key: aimKey, n: 9001 }); advance(20);
    ok('the host refuses a second purchase of the same thing, and nothing is charged',
      stored().spent === spentAll && h.ledgerBalance() === bal0 - spentAll, JSON.stringify(stored()));
    // ...including, now, one of the last row's: it is sold like the rest, so it is refused like
    // the rest rather than through a rule of its own
    h.hostSend({ type: 'shop', op: 'buy', key: poolBuy, n: 9002 }); advance(20);
    ok('and a second purchase of the last row’s drawing is refused the same way',
      stored().spent === spentAll && Object.keys(stored().owned).sort().join() === ownedSig,
      JSON.stringify(stored()));
    for (const key of ['soon', 'witch', shop.slotOf(aimKey), '', shop.SLOTS[0].free]) {
      h.hostSend({ type: 'shop', op: 'buy', key, n: 9100 }); advance(20);
      ok('a message buying "' + key + '" buys nothing and costs nothing',
        stored().spent === spentAll && Object.keys(stored().owned).sort().join() === ownedSig
        && !$('shErr').hidden, JSON.stringify(stored()) + ' / ' + $('shErr').textContent);
    }
    // A DRAWING OFF THE PRICE LIST IS REFUSED, and in its own words. This reader has bought every
    // thing this screen sells and none of the three 1.58.0 retired, so what the host says is the
    // retirement and not the purse; and no cell for one appeared on the shelf the refusal repainted
    for (const it of shop.RETIRED) {
      h.hostSend({ type: 'shop', op: 'buy', key: it.key, n: 9200 }); advance(20);
      ok('the host refuses "' + it.key + '", which left the price list, and says that is why',
        stored().spent === spentAll && Object.keys(stored().owned).sort().join() === ownedSig
        && !$('shErr').hidden && $('shErr').textContent === 'the ' + it.name + ' is no longer sold'
        && !anyCell(it.key),
        JSON.stringify($('shErr').textContent) + ' / ' + JSON.stringify(stored().owned));
    }

    // ---------- the choice survives leaving the screen ----------
    const wornLeft = wornKeys().join(' ');
    openList(); advance(20); openDoor('shop'); advance(20);
    // what is worn is compared with what was worn on the way out, and the drawing the first
    // purchase put in a scene is read off the aim it started from rather than named
    ok('coming back to the shop shows the same drawings in the same scenes',
      wornKeys().join(' ') === wornLeft && inScene('typing', 'coding').classList.contains('on')
      && worn().length === shop.SLOTS.length && inScene(aimSlot, aimKey).classList.contains('on'),
      wornKeys().join(' ') + ' / was ' + wornLeft);

    // ---------- the keyboard: this screen repaints on other windows' purchases ----------
    // The market's reported bug in this screen's shape. It re-asks the host whenever a push says
    // the shelf moved, and a repaint that pulls the keyboard out of the editor while somebody is
    // typing is exactly what CUC.refocus exists to prevent (webview.js, refocusIn)
    h.hasFocus = false;
    const moves0 = (doc.focusLog || []).length;
    h.hostSend({ type: 'shop', op: 'open', n: 9003 }); advance(20);
    ok('a repaint while the editor holds the focus takes nothing',
      (doc.focusLog || []).length === moves0 && active() === doc.body,
      ((doc.focusLog || []).length - moves0) + ' focus move(s), on ' + activeName());
    h.hasFocus = true;
    h.hostSend({ type: 'shop', op: 'open', n: 9004 }); advance(20);
    ok('and the same repaint hands it back once the webview holds it',
      $('panelShop').contains(active()), activeName());

    // ---------- a reply that cannot describe the shelf ----------
    // the shelf is drawn from the last reply that had one, so a reply that is only a reason leaves
    // what is on the screen exactly where it is (games/README.md, section 5)
    const shelf0 = cells().length;
    h.intercept = (m) => {
      if (m.type !== 'shop') return false;
      h.toWebview({ type: 'shop', n: m.n, balance: h.ledgerBalance(), free: h.ledgerBalance(), error: 'the shelf could not be read' });
      return true;
    };
    openList(); advance(20); openDoor('shop'); advance(20);
    ok('a reply with no shelf shows the reason and keeps what is drawn',
      !$('shErr').hidden && /could not be read/.test($('shErr').textContent) && cells().length === shelf0,
      $('shErr').textContent);
    // and when nothing answers at all, it says so
    h.intercept = (m) => m.type === 'shop';
    openList(); advance(20); openDoor('shop'); advance(5);
    ok('a message nobody answers leaves a clock running', h.pending() > 0, h.pending() + ' timer(s)');
    advance(4100);
    ok('and four seconds later the screen says so', /respond/.test($('shErr').textContent), $('shErr').textContent);
    // ---------- walking out with a message in flight ----------
    // A game drops its clock when it is left, and this screen has one too: without that, leaving
    // while a message is out there leaves it locked for the rest of the four seconds, and a reader
    // who comes straight back gets the stale shelf and nothing asked for a new one
    h.intercept = (m) => m.type === 'shop';
    openList(); advance(20); openDoor('shop'); advance(5);
    h.intercept = null;
    const asked = h.sent('shop').filter((m) => m.op === 'open').length;
    openList(); advance(20);          // out of the shop, one step up and across
    openDoor('shop'); advance(20);
    ok('leaving and coming back asks the host again rather than sitting out the wait',
      h.sent('shop').filter((m) => m.op === 'open').length === asked + 1 && $('shErr').hidden,
      (h.sent('shop').filter((m) => m.op === 'open').length - asked) + ' new ask(s), warning bar '
        + ($('shErr').hidden ? 'clear' : 'showing'));
    // the bar is HIDDEN rather than emptied, so what is read here is that state and not its text:
    // the sentence from four seconds ago is still in the element and says nothing about now
    advance(5000);
    ok('and the clock it left behind cannot fire into the new screen', $('shErr').hidden,
      $('shErr').hidden ? 'clear' : $('shErr').textContent);
    ok('nothing is still waiting to fire', h.pending() === 0, h.pending() + ' timer(s)');

    ok('no handler threw', h.errors.length === 0, h.errors.map((e) => e && e.message).join(' | '));
  }
};
