const fs = require('fs');

// Build the NPC sprite catalog. Each entry is per-sprite metadata (cell size, columns,
// which rows/frames are front-facing idle vs walk, category, sheet URL/size). The webview
// crops to the measured bounding box so every sprite renders at a consistent size.
//
// Dependencies are injected so this stays free of vscode/path specifics:
//   spriteUri(name) -> webview-safe URL string for the given asset file
//   bboxPath        -> absolute path to sprite-bbox.json (measured character bboxes)
function buildNpcCatalog(spriteUri, bboxPath) {
  const D = (o) => Object.assign({ cell: 64, cols: 6, idleRow: 0, idleCol: 0, idleFrames: 6, walkRow: 1, walkFrames: 6, cat: 'human' }, o);
  // Kenmi front-facing character sheets: row0 = front idle/walk. Cell size & frames verified per sheet.
  const FRONT = { idleRow: 0, idleCol: 0, idleFrames: 1, walkRow: 0 };
  const npcs = {};
  // u may be a base64 data URI (filename not recoverable from it), so record filename per url
  const fileByUrl = {};
  const su = (n) => { const u = spriteUri(n); fileByUrl[u] = n; return u; };
  // --- human ---
  [['bartender', 384, 448], ['bartender2', 384, 448], ['chef', 384, 448], ['farmer', 384, 832], ['farmer2', 384, 832], ['fisherman', 576, 832], ['lumberjack', 384, 640], ['miner', 384, 640]]
    .forEach(([k, w, h]) => { npcs[k] = D({ u: su('npc-' + k + '.png'), w, h }); }); // NPCs: row0 idle / row1 walk
  npcs.witch = D(Object.assign({ u: su('hum-witch.png'), w: 192, h: 288, cell: 32, cols: 6, walkFrames: 6 }, FRONT));
  npcs.angel1 = D(Object.assign({ u: su('hum-angel1.png'), w: 512, h: 832, cell: 64, cols: 8, walkFrames: 6 }, FRONT));
  npcs.angel2 = D(Object.assign({ u: su('hum-angel2.png'), w: 512, h: 832, cell: 64, cols: 8, walkFrames: 6 }, FRONT));
  ['archer', 'spearman', 'swordman', 'templar'].forEach((k) => { npcs['knight_' + k] = D(Object.assign({ u: su('hum-knight-' + k + '.png'), w: 288, h: 624, cell: 48, cols: 6, walkFrames: 6 }, FRONT)); });
  // 32px front-facing humanoids (Santa, Desert NPCs, Player) — verified 32px, row0 front
  [['santa', 'hum-santa', 192, 320, 6], ['santa_helper', 'hum-santa-helper', 256, 320, 8], ['desert1', 'hum-desert1', 192, 320, 6], ['desert2', 'hum-desert2', 192, 320, 6], ['desert3', 'hum-desert3', 192, 320, 6], ['desert4', 'hum-desert4', 192, 320, 6], ['player', 'hum-player', 192, 320, 6], ['pharaoh', 'hum-pharaoh', 256, 320, 8]]
    .forEach(([k, file, w, h, cols]) => { npcs[k] = D(Object.assign({ u: su(file + '.png'), w, h, cell: 32, cols, walkFrames: 6 }, FRONT)); });
  // --- monster --- (insertion order = picker order: grouped by family)
  // slimes (directionless: idle row0 / move row1), 5 colours. The small green
  // mon-slime duplicated slime_big_green on screen, so only the big set ships.
  ['blue', 'green', 'pink', 'red', 'yellow'].forEach((c) => { npcs['slime_big_' + c] = D({ u: su('mon-slime-big-' + c + '.png'), w: 512, h: 256, cell: 64, cols: 8, idleFrames: 4, walkRow: 1, walkFrames: 8, cat: 'monster' }); });
  // skeletons
  npcs.skeleton = D(Object.assign({ u: su('mon-skeleton.png'), w: 192, h: 320, cell: 32, cols: 6, walkFrames: 6, cat: 'monster' }, FRONT));
  [['skel_bowman', 'mon-skel-bowman', 192, 416, 6], ['skel_mage', 'mon-skel-mage', 256, 416, 8], ['skel_swordman', 'mon-skel-swordman', 256, 512, 8]]
    .forEach(([k, file, w, h, cols]) => { npcs[k] = D(Object.assign({ u: su(file + '.png'), w, h, cell: 32, cols, walkFrames: 6, cat: 'monster' }, FRONT)); });
  // goblins
  npcs.goblin_thief = D(Object.assign({ u: su('mon-goblin-thief.png'), w: 192, h: 416, cell: 32, cols: 6, walkFrames: 4, cat: 'monster' }, FRONT));
  npcs.goblin_maceman = D(Object.assign({ u: su('mon-goblin-maceman.png'), w: 192, h: 416, cell: 32, cols: 6, walkFrames: 4, cat: 'monster' }, FRONT));
  npcs.goblin_archer = D(Object.assign({ u: su('mon-goblin-archer.png'), w: 288, h: 624, cell: 48, cols: 6, walkFrames: 4, cat: 'monster' }, FRONT));
  npcs.goblin_spearman = D(Object.assign({ u: su('mon-goblin-spearman.png'), w: 288, h: 624, cell: 48, cols: 6, walkFrames: 4, cat: 'monster' }, FRONT));
  // the rest
  npcs.mummy = D(Object.assign({ u: su('mon-mummy.png'), w: 192, h: 416, cell: 32, cols: 6, walkFrames: 6, cat: 'monster' }, FRONT));
  // frog folded into monsters for now (animal category held back)
  npcs.frog = D({ u: su('ani-frog.png'), w: 320, h: 128, cell: 32, cols: 10, idleFrames: 2, walkRow: 1, walkFrames: 8, cat: 'monster' });
  // --- crab ---
  // ...AND THESE TWO WERE ALREADY DRAWN. The mascot's own float and coding states are APNGs the
  // user made for the panel, four frames each; nothing new was drawn for the roster. ffmpeg split
  // them, one trim box per animation rather than per frame so the body does not jitter between
  // cells, and they were laid out as ordinary 64px sheets. The sheets are not in git for the
  // reason none of the others are: they ride in sprite-data.js as base64. What made them, so the
  // next person does not have to guess: ffmpeg -vsync 0 to split, crop 345x320+74+137 (float) or
  // 353x223+117+149 (coding), point-resize to 52x48 or 56x35, extent 64x64 gravity south,
  // +append. They have no walk cycle of their own,
  // so the walk row IS the idle row: a crab that drifts keeps drifting while it crosses the room,
  // which is what it does in the panel too. (2026-12-01)
  npcs.crab_float = D({ u: su('npc-crab-float.png'), w: 256, h: 64, cell: 64, cols: 4, idleFrames: 4, walkRow: 0, walkFrames: 4, cat: 'crab' });
  // THE CODING CLAUDE'S BOX IN sprite-bbox.json IS NOT ITS INK, and that is on purpose (2026-12-17).
  // Every context scales a sheet by its box HEIGHT (webview.js, cropStyle), and this drawing is a
  // desk scene, wide and low: its ink is 56x35, so at the 40px roster and picker height it was
  // scaled 1.14x and drew 64px wide beside crew 43 to 47 wide, the one figure on the shelf that
  // read as a size larger. Its box is the ink's width with the FLOATING one's height (48, bottom
  // kept on the cell's bottom row, so it is [4,16,56,48]): the two were cut from the mascot's own
  // APNGs at nearly one reduction (0.159 and 0.151, above), so one box height draws them at one
  // scale, 0.83x, and this one at 47px wide. The rows above its head are empty, as the float's
  // seven are. A re-measure of the file would put the ink box back; keep this one.
  npcs.crab_coding = D({ u: su('npc-crab-coding.png'), w: 256, h: 64, cell: 64, cols: 4, idleFrames: 4, walkRow: 0, walkFrames: 4, cat: 'crab' });
  // ...AND TWO MORE OF THEM, from GIFs the user drew: a machete swing through the brush (16 frames)
  // and a snowboard run (8). Neither was cut down, because both are drawn at 120ms a frame and the
  // walk clock here is 143ms: the whole machete arc is one swing with an anticipation and a follow
  // through, and dropping every other frame of it (frames 8-13 are where the blade actually travels,
  // 0.24-0.26 RMSE a step against 0.11 at the slowest) turns the swing into two jumps. The cost of
  // keeping them is sheet width and nothing else. The idle clock is 333ms, so a swing takes 5.3s
  // standing still, which is the same trade the two above already took.
  // WHAT MADE THEM, so the next person does not have to guess: ffmpeg -vsync 0 to split, then ONE
  // trim box for the whole animation (the union of every frame's alpha box: 299x257+7+41 for the
  // machete, 364x374+32+35 for the snowboard) rather than a box per frame, so the body does not
  // jitter from cell to cell and the ground line is the same in all sixteen. -filter Box to resize,
  // NOT -filter Point like the first two: at this reduction (0.16x and 0.11x) nearest sampling of
  // soft-edged art broke the dark outline into speckle, and Box kept it solid. 47x40 and 39x40, laid
  // into ordinary 64px cells at +8+24 and +12+24 (bottom of the box on the bottom of the cell), then
  // +append and -colors 128, which is 76% off the sheet for 1.5% RMSE. The trim box is 40 TALL on
  // purpose: the webview scales bb[3] to the render target, and the two largest targets are
  // ROSTER_T and PICKER_T at 40, so those two draw at 1:1 and the room's 39 drops one row of forty.
  // Neither has a walk cycle, so the walk row IS the idle row, same as the two above: the one with
  // the machete keeps cutting while it crosses the room and the one on the board keeps sliding.
  // The brush and the snow spray travel with them, because they are in the drawing. (2026-12-02)
  npcs.crab_machete = D({ u: su('npc-crab-machete.png'), w: 1024, h: 64, cell: 64, cols: 16, idleFrames: 16, walkRow: 0, walkFrames: 16, cat: 'crab' });
  npcs.crab_snowboard = D({ u: su('npc-crab-snowboard.png'), w: 512, h: 64, cell: 64, cols: 8, idleFrames: 8, walkRow: 0, walkFrames: 8, cat: 'crab' });
  // ...AND EIGHT RECOLOURS OF THE FIRST ONE, from GIFs the user drew: the same spacewalk as
  // crab_float, four frames, in eight bodies. It is literally the same animation -- the drawing
  // measures 345x320 in both, which is how this was confirmed rather than assumed (mascot-float.png
  // is 493x457 and holds it at +74+137; these GIFs are 543x724 and hold it at +74+211). Nothing is
  // duplicated by shipping them, because crab_float's body is BROWN, the mascot's own, and none of
  // these eight is: the set is red, yellow, green, blue, navy, purple, a nebula and a gradient.
  //
  // ONE TRIM BOX FOR ALL EIGHT, which is this file's "one box per animation" rule read over a set
  // that is one animation eight times. The union of every alpha box in all 32 frames is
  // 345x320+74+211 and seven of the eight hit it exactly; rainbow's own union stops short of it
  // (328x309), and what is missing there is the BUBBLES trailing below the crab rather than any
  // part of the crab. A box cut to rainbow's own frames would therefore have scaled its BODY up by
  // 3.4% against the other seven -- the one thing a set of recolours must not do -- so the shared
  // box is what keeps them the same size, and the cost is that rainbow's sheet is 39 rows tall
  // where the others are 40.
  //
  // -filter Box, NOT Point, same as the machete and the snowboard and for the same reason: this is
  // a 0.125x reduction (345x320 -> 43x40), which sits between those two (0.16x and 0.11x). Measured
  // both ways rather than taken on trust, and with a test that does not favour either filter: each
  // candidate was block-expanded back to 345x320 and compared with the source crop. Box 10.2-10.8%
  // RMSE, Lanczos 10.4-11.0%, Point 12.3-13.3%, over six frames that included the nebula and the
  // gradient -- Box best on every one of them. At 8x the Point frames lose the helmet rim to stray
  // pixels and stair-step the legs; Box keeps both solid.
  //
  // 43x40 BECAUSE OF THE 40, which is the rule the two above wrote down: the webview scales bb[3]
  // to the render target and the two largest targets (ROSTER_T, PICKER_T) are 40, so a 40-tall box
  // draws 1:1 there. It still holds, and it is worth more here than it was there, because
  // crab_float was baked at 48 and loses nine rows unevenly on the way down to 40. These eight do
  // not. Laid into ordinary 64px cells at +10+24 ((64-43)/2 floored, bottom on the bottom), then
  // +append and -colors 128, which is 70% off each sheet for 0.60-1.09% RMSE. The two patterned
  // ones are the worst of that range and were the ones looked at: the nebula's speckle and the
  // gradient's green-to-purple ramp both survive 128 colours.
  //
  // THE WHOLE RECIPE, per colour, so the next person does not have to guess:
  //   ffmpeg -vsync 0 -i <c>.gif f_%d.png            (GIF frames are delta-coded; this coalesces)
  //   magick f_N.png -crop 345x320+74+211 +repage -filter Box -resize 43x40! +repage r_N.png
  //   magick r_1 r_2 r_3 r_4 -background none -gravity south -extent 64x64 +append +repage \
  //          -colors 128 npc-crab-astro-<c>.png
  // The GIFs are kept in docs/sprite-sources/, the way the machete's and the snowboard's are.
  //
  // No walk cycle of their own, so the walk row IS the idle row, like the four above: a crab that
  // drifts keeps drifting while it crosses the room. (2026-12-03)
  //
  // SIX OF THE EIGHT ARE WHAT A FRESH ROSTER IS DEALT, and the order below is the order they are
  // dealt in (webview.js, NPC_ORDER, which reads red, float, yellow, green, blue, navy, purple:
  // the mascot's own brown body sits second because that is where its hue falls). The NEBULA and
  // the GRADIENT are not in the deal and are on the shop's third shelf instead (shop.js, CREW),
  // which is why they are LAST here: the list is read as six plain colours and then the two that
  // are not. Nothing in this file knows about the price -- that is shop.js's -- and the two lists
  // are compared by test/registry.test.js so a priced drawing cannot be dealt out for nothing.
  ['red', 'yellow', 'green', 'blue', 'navy', 'purple', 'cosmic', 'rainbow'].forEach((c) => {
    npcs['crab_astro_' + c] = D({ u: su('npc-crab-astro-' + c + '.png'), w: 256, h: 64, cell: 64, cols: 4, idleFrames: 4, walkRow: 0, walkFrames: 4, cat: 'crab' });
  });

  // ...AND THREE MORE, from the owner's GIFs of 2026-12-23 (1.57.0), drawings the mascot shop took
  // in too: the laptop typed at until the Claude falls asleep on it (8 frames), the snowball pushed
  // until it is bigger than the Claude (12), and the Christmas stocking shaken (6).
  // A fifth GIF came in the same mail and is crab_coding above, pixel for pixel.
  // Free, like all but four of the others, and NOT in the deal (webview.js, NPC_ORDER): they are
  // picked.
  //
  // THERE WERE FOUR until 1.58.1: `crab_stocking`, the stocking HELD UP, was taken out by the owner
  // on quality (2026-12-24), the same call that took its mascot off sale (shop.js, RETIRED). Do not
  // put it back. It was free, so nothing was bought and nothing is owed; an agent that had been
  // given it is dealt one of NPC_ORDER again, because buildSheetMap pins a stored choice only while
  // the sheet exists (webview.js). Its sheet left sprite-data.js and sprite-bbox.json with it.
  //
  // SIZED BY THE BODY AND NOT BY THE CANVAS, which is crab_coding's rule above read over four more
  // drawings of the same body. The four GIFs are drawn at four different scales (the body is 137 to
  // 251 source pixels tall), so a box fitted to each one's ink would draw four sizes of Claude. Each
  // was reduced until its body is 29 sheet pixels tall, crab_coding's own, and given crab_coding's
  // box height of 48 with the bottom on the cell's bottom, so all five draw their body at 24px in
  // the 40px roster. The box is the union of the ink across every frame horizontally.
  // THE RECIPE: PIL to coalesce the GIF frames, one crop to the union alpha box of all of them, then
  //   magick c_N.png -filter Box -resize WxH! r_N.png      (54x39 dozing, 59x43 snowball,
  //                                                          51x43 stocking, 47x44 merry)
  //   magick r_* -background none -gravity south -extent 64x64 +append -colors 128 npc-crab-<k>.png
  // The GIFs are kept in docs/sprite-sources/. No walk cycle of their own, so the walk row IS the
  // idle row, as for every crab here.
  //
  // ...AND ONE MORE OF THE SAME BODY, the owner's GIF of 2026-12-24 (1.60.0): the Claude in a scarf
  // eating a fish-shaped bun (8 frames), the drawing the mascot shop's quiet scene took in too.
  // Free and not in the deal, like the three above. Same recipe: union alpha box 353x345+78+74,
  // body 258 source pixels tall, Box-resized to 40x39 so the body is 29 sheet pixels, box
  // [12,16,40,48].
  [['dozing', 8], ['snowball', 12], ['merry', 6], ['fishbun', 8]].forEach(([k, n]) => {
    npcs['crab_' + k] = D({ u: su('npc-crab-' + k + '.png'), w: 64 * n, h: 64, cell: 64, cols: n, idleFrames: n, walkRow: 0, walkFrames: n, cat: 'crab' });
  });

  // attach measured character bounding boxes ([x,y,w,h] in cell px) so the webview can crop to the character
  try {
    const bbox = JSON.parse(fs.readFileSync(bboxPath, 'utf8'));
    Object.keys(npcs).forEach((k) => { const fn = fileByUrl[npcs[k].u]; if (fn && bbox[fn]) npcs[k].bb = bbox[fn]; });
  } catch (e) { /* no bbox file → renderer falls back to full cell */ }
  return npcs;
}

module.exports = { buildNpcCatalog };
