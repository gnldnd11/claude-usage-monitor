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

  // attach measured character bounding boxes ([x,y,w,h] in cell px) so the webview can crop to the character
  try {
    const bbox = JSON.parse(fs.readFileSync(bboxPath, 'utf8'));
    Object.keys(npcs).forEach((k) => { const fn = fileByUrl[npcs[k].u]; if (fn && bbox[fn]) npcs[k].bb = bbox[fn]; });
  } catch (e) { /* no bbox file → renderer falls back to full cell */ }
  return npcs;
}

module.exports = { buildNpcCatalog };
