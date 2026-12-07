// Gera prévias da arte do jogo (cenas compostas + folhas de sprites) sem abrir navegador.
//   npm run preview:art            -> art-preview/*.png
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { fileURLToPath } from 'node:url';
import { transpileAll } from './transpile.mjs';
import { installFakeDom, FakeCanvas, toPNG } from './fake-canvas.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { errors, outDir } = transpileAll(root);
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
installFakeDom();
const imp = (p) => import(pathToFileURL(path.join(outDir, p)).href);

const { MAP, NPC_LIST, CREATURES } = await imp('game/data/index.mjs');
const { generateWorld, terrainAtTile } = await imp('game/systems/WorldGen.mjs');
const { OBJECT_DEFS, TILE } = await imp('game/utils/constants.mjs');
const { hash2 } = await imp('game/utils/helpers.mjs');
const { buildTiles, buildWaterFrames } = await imp('game/art/tiles.mjs');
const { paintChunk } = await imp('game/art/terrainPainter.mjs');
const { buildObjectVariants, objectVariant, buildFire } = await imp('game/art/objects.mjs');
const C = await imp('game/art/characters.mjs');
const { CREATURE_ART, buildCreatureSheet } = await imp('game/art/creatures.mjs');

const out = path.join(root, 'art-preview');
fs.mkdirSync(out, { recursive: true });

function scaled(cv, k) {
  const o = new FakeCanvas(); o.width = cv.width * k; o.height = cv.height * k;
  const src = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height);
  const g = o.getContext('2d'); const dst = g.getImageData(0, 0, o.width, o.height);
  for (let y = 0; y < o.height; y++) for (let x = 0; x < o.width; x++) {
    const si = (Math.floor(y / k) * cv.width + Math.floor(x / k)) * 4; const di = (y * o.width + x) * 4;
    dst.data[di] = src.data[si]; dst.data[di + 1] = src.data[si + 1]; dst.data[di + 2] = src.data[si + 2]; dst.data[di + 3] = src.data[si + 3];
  }
  g.putImageData(dst, 0, 0); return o;
}
const save = (name, cv, k = 2) => { fs.writeFileSync(path.join(out, name), toPNG(scaled(cv, k))); console.log('  ->', `art-preview/${name}`); };

const world = generateWorld(MAP);
const tiles = buildTiles(); const water = buildWaterFrames();
const env = { terrain: (x, y) => terrainAtTile(world, x, y), seed: MAP.seed, tiles, water, chunkSize: MAP.chunkSize };
const objs = buildObjectVariants(); const fire = buildFire();
const sheets = new Map();
const sheetOf = (id, look) => { if (!sheets.has(id)) sheets.set(id, C.buildCharacterSheet(look, C.outfitFromLook(look)).canvas); return sheets.get(id); };
const playerSheet = C.buildCharacterSheet(C.PLAYER_LOOK, C.playerOutfit({ weapon: 'wooden_club', body: 'hide_vest', accessory: 'tooth_amulet' })).canvas;

function scene(name, [tcx, tcy], W = 480, H = 270, extra = []) {
  const S = MAP.chunkSize * TILE;
  const x0 = Math.round(tcx * TILE - W / 2), y0 = Math.round(tcy * TILE - H / 2);
  const cv = new FakeCanvas(); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  for (let cy = Math.floor(y0 / S); cy <= Math.floor((y0 + H) / S); cy++) for (let cx = Math.floor(x0 / S); cx <= Math.floor((x0 + W) / S); cx++) {
    const ch = new FakeCanvas(); ch.width = S; ch.height = S; const c2 = ch.getContext('2d');
    paintChunk(c2, env, cx, cy, 'base');
    const wa = new FakeCanvas(); wa.width = S; wa.height = S; paintChunk(wa.getContext('2d'), env, cx, cy, 'waterA');
    c2.drawImage(wa, 0, 0, S, S, 0, 0, S, S);
    g.drawImage(ch, 0, 0, S, S, cx * S - x0, cy * S - y0, S, S);
  }
  const items = [];
  for (const list of world.chunkObjects.values()) for (const o of list) {
    const def = OBJECT_DEFS[o.type]; const px = (o.tx + def.w / 2) * TILE, py = (o.ty + def.h) * TILE;
    if (px < x0 - 100 || px > x0 + W + 100 || py < y0 - 10 || py > y0 + H + 120) continue;
    const c = objs[def.tex][objectVariant(o.type, o.tx, o.ty, MAP.seed)];
    items.push({ y: py, draw: () => {
      g.drawImage(c, 0, 0, c.width, c.height, Math.round(px - c.width / 2 - x0), Math.round(py - c.height - y0), c.width, c.height);
      if (def.fire) g.drawImage(fire, 0, 0, 16, 24, Math.round(px - 8 - x0), Math.round(py - 4 - 24 - y0), 16, 24);
    } });
  }
  const sprite = (sheet, col, row, px, py, w, h, feet) => items.push({ y: py, draw: () => g.drawImage(sheet, col * w, row * h, w, h, Math.round(px - w / 2 - x0), Math.round(py - feet - y0), w, h) });
  for (const n of NPC_LIST) { const px = n.x * TILE + 16, py = n.y * TILE + 28; if (px > x0 - 40 && px < x0 + W + 40 && py > y0 - 40 && py < y0 + H + 60) sprite(sheetOf(n.id, n.look), 0, 0, px, py, 32, 40, 38); }
  for (const e of extra) {
    if (e.type === 'player') sprite(playerSheet, e.col ?? 0, e.row ?? 0, tcx * TILE + (e.dx ?? 0), tcy * TILE + (e.dy ?? 0), 32, 40, 38);
    else { const art = CREATURE_ART[e.type]; const sh = buildCreatureSheet(art); items.push({ y: tcy * TILE + e.dy, draw: () => g.drawImage(sh, (e.f ?? 0) * art.w, 0, art.w, art.h, Math.round(tcx * TILE + e.dx - art.w / 2 - x0), Math.round(tcy * TILE + e.dy - art.feetY - y0), art.w, art.h) }); }
  }
  items.sort((a, b) => a.y - b.y); items.forEach((i) => i.draw());
  save(`scene-${name}.png`, cv, 2);
}

console.log('Prévias de arte:');
scene('village', [100, 100], 480, 270, [{ type: 'player', dx: 20, dy: 40 }]);
scene('lake', [60, 70], 480, 270, [{ type: 'player', dx: 0, dy: 0 }]);
scene('mountain', [150, 54], 480, 270, [{ type: 'smilodon', dx: -40, dy: 50, f: 1 }, { type: 'raptor', dx: 60, dy: 70, f: 2 }]);
scene('forest', [55, 125], 480, 270, [{ type: 'trike', dx: 50, dy: 30, f: 1 }, { type: 'compy', dx: -50, dy: 60, f: 2 }]);

// folhas de sprites
{
  const names = Object.keys(CREATURE_ART);
  const cv = new FakeCanvas(); cv.width = 56 * 4; cv.height = 50 * names.length; const g = cv.getContext('2d');
  g.fillStyle = '#4a8a3c'; g.fillRect(0, 0, cv.width, cv.height);
  names.forEach((n, r) => { const a = CREATURE_ART[n]; const s = buildCreatureSheet(a); for (let f = 0; f < a.frames; f++) g.drawImage(s, f * a.w, 0, a.w, a.h, f * 56, r * 50, a.w, a.h); });
  save('sheet-creatures.png', cv, 3);
}
{
  const sets = [['jogador', C.PLAYER_LOOK, C.playerOutfit({ weapon: 'stone_axe', body: 'hide_vest', head: 'skull_helm', accessory: 'tooth_amulet' })], ...NPC_LIST.map((n) => [n.id, n.look, C.outfitFromLook(n.look)])];
  const cols = [0, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
  const cv = new FakeCanvas(); cv.width = cols.length * 32; cv.height = sets.length * 120; const g = cv.getContext('2d');
  g.fillStyle = '#4a8a3c'; g.fillRect(0, 0, cv.width, cv.height);
  sets.forEach(([, look, o], r) => { const s = C.buildCharacterSheet(look, o).canvas; cols.forEach((c, i) => g.drawImage(s, c * 32, 0, 32, 120, i * 32, r * 120, 32, 120)); });
  save('sheet-characters.png', cv, 3);
}
{
  const list = []; for (const v of Object.values(objs)) v.forEach((c) => list.push(c));
  const W = 640; let x = 4, y = 4, rowH = 0; const cv = new FakeCanvas(); cv.width = W; cv.height = 260; const g = cv.getContext('2d');
  g.fillStyle = '#4a8a3c'; g.fillRect(0, 0, W, 260);
  for (const c of list) { if (x + c.width + 4 > W) { x = 4; y += rowH + 4; rowH = 0; } g.drawImage(c, x, y); x += c.width + 4; rowH = Math.max(rowH, c.height); }
  save('sheet-objects.png', cv, 2);
}
console.log('Pronto.');
