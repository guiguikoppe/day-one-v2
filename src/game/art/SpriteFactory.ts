import Phaser from 'phaser';
import { CREATURES, ITEMS, NPC_LIST } from '../data';
import { OBJECT_DEFS } from '../utils/constants';
import { mk } from './draw';
import { packAtlas } from './atlas';
import { buildTiles, buildWaterFrames } from './tiles';
import { buildFire, buildObjectVariants, objectVariant, swayOf } from './objects';
import {
  buildCharacterSheet, CHAR_FPS, CHAR_H, CHAR_W, DIRS, FRAMES, outfitFromLook, outfitKey, PLAYER_LOOK, playerOutfit
} from './characters';
import type { EquipSnapshot, Outfit } from './characters';
import { buildCreatureSheet, CREATURE_ART } from './creatures';
import { buildIcon } from './icons';

/** Tiles do terreno (32x32): tileCanvases[terreno][variação]. Usado pelo renderizador de chunks. */
export let tileCanvases: HTMLCanvasElement[][] = [];
/** Quadro alternativo (B) dos tiles de água, na mesma ordem de tileCanvases. */
export let waterCanvases: HTMLCanvasElement[][] = [];

/** Textura (atlas) em que ficam todos os objetos do mundo. */
export const OBJECT_ATLAS = 'world_atlas';
/** Objetos cuja textura veio de um arquivo em assets/ (sem variações nem balanço). */
export const customObjectTex = new Set<string>();
const swayFramesOf = new Map<string, string[]>();

export interface ObjectSprite { key: string; frame?: string; sway?: string[] }
/** Textura/frame (e quadros de balanço) do objeto `type`, com a variação escolhida pela posição. */
/** Textura/frame de um objeto com variação escolhida explicitamente (usado pelas construções da aldeia: variação = nível). */
export function objectSpriteVariant(type: string, variant: number): ObjectSprite {
  const def = OBJECT_DEFS[type];
  if (customObjectTex.has(def.tex)) return { key: def.tex };
  const v = Math.max(0, Math.min((def.variants ?? 1) - 1, variant));
  return { key: OBJECT_ATLAS, frame: `${def.tex}#${v}#c` };
}

export function objectSprite(type: string, tx: number, ty: number, seed: number): ObjectSprite {
  const def = OBJECT_DEFS[type];
  if (customObjectTex.has(def.tex)) return { key: def.tex };
  const v = objectVariant(type, tx, ty, seed);
  const base = `${def.tex}#${v}`;
  const sway = swayFramesOf.get(base);
  return { key: OBJECT_ATLAS, frame: sway ? sway[0] : `${base}#c`, sway };
}
/** Ícones de itens por id (para a interface em DOM). */
export const iconCanvases = new Map<string, HTMLCanvasElement>();
const iconUrlCache = new Map<string, string>();

export function iconUrl(itemId: string): string {
  let url = iconUrlCache.get(itemId);
  if (!url) {
    const c = iconCanvases.get(itemId);
    url = c ? c.toDataURL() : '';
    iconUrlCache.set(itemId, url);
  }
  return url;
}

/** Registra um canvas como textura, a menos que um arquivo em assets/ já tenha fornecido essa chave. */
function register(scene: Phaser.Scene, key: string, canvas: HTMLCanvasElement): Phaser.Textures.CanvasTexture | null {
  if (scene.textures.exists(key)) return null;
  return scene.textures.addCanvas(key, canvas);
}

function registerSheet(
  scene: Phaser.Scene, key: string, canvas: HTMLCanvasElement,
  frames: { name: string; x: number; y: number; w?: number; h?: number }[], w: number, h: number
): void {
  const tex = register(scene, key, canvas);
  if (!tex) return;
  for (const f of frames) tex.add(f.name, 0, f.x, f.y, f.w ?? w, f.h ?? h);
}

// ---------- efeitos desenhados por cálculo de pixels (sem gradientes de canvas) ----------
function fxPixels(w: number, h: number, fn: (px: number, py: number) => [number, number, number, number] | null): HTMLCanvasElement {
  const { c, x } = mk(w, h);
  const img = x.getImageData(0, 0, w, h);
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const v = fn(px, py);
      if (!v) continue;
      const i = (py * w + px) * 4;
      img.data[i] = v[0]; img.data[i + 1] = v[1]; img.data[i + 2] = v[2]; img.data[i + 3] = v[3];
    }
  }
  x.putImageData(img, 0, 0);
  return c;
}

function buildFx(): Record<string, HTMLCanvasElement> {
  const shadow = fxPixels(24, 10, (px, py) => {
    const d = Math.pow((px - 11.5) / 11.5, 2) + Math.pow((py - 4.5) / 4.5, 2);
    return d <= 1 ? [0, 0, 0, d > 0.6 ? 50 : 85] : null;
  });
  const slash = fxPixels(64, 64, (px, py) => {
    const dx = px - 32 + 0.5;
    const dy = py - 32 + 0.5;
    const r = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx); // orientado para a direita
    const spread = 1.05;
    if (Math.abs(ang) > spread || r < 14 || r > 31) return null;
    const along = 1 - Math.abs(ang) / spread; // 0 nas pontas, 1 no meio
    const thick = 3 + along * 11;
    const center = 31 - along * 6;
    const dd = Math.abs(r - (center - thick / 2));
    if (r < center - thick || r > center) return null;
    const a = Math.min(1, (thick - dd * 0.5) / thick) * (0.35 + along * 0.65);
    return [255, 255, 255, Math.round(Math.max(0, a) * 255)];
  });
  const spark = fxPixels(4, 4, () => [255, 255, 255, 255]);
  const puff = fxPixels(16, 16, (px, py) => {
    const d = Math.hypot(px - 7.5, py - 7.5) / 7.5;
    return d <= 1 ? [255, 255, 255, Math.round((1 - d) * 200)] : null;
  });
  const glow = fxPixels(128, 128, (px, py) => {
    const d = Math.hypot(px - 63.5, py - 63.5) / 64;
    if (d >= 1) return null;
    const a = Math.pow(1 - d, 2.2);
    return [255, 170, 80, Math.round(a * 255)];
  });
  const ring = fxPixels(64, 64, (px, py) => {
    const d = Math.hypot(px - 31.5, py - 31.5);
    if (d < 27 || d > 31) return null;
    return [255, 255, 255, Math.round((1 - Math.abs(d - 29) / 2) * 255)];
  });
  const marker = fxPixels(12, 12, (px, py) => {
    const d = Math.hypot(px - 5.5, py - 5.5);
    return d <= 5.5 ? [255, 255, 255, 255] : null;
  });
  // marola que se abre sob os pés na água rasa
  const ripple = fxPixels(20, 10, (px, py) => {
    const d = Math.hypot((px - 9.5) / 9.5, (py - 4.5) / 4.5);
    return d > 0.72 && d <= 1 ? [255, 255, 255, Math.round((1 - Math.abs(d - 0.86) / 0.14) * 200)] : null;
  });
  return { shadow, fx_slash: slash, fx_spark: spark, fx_puff: puff, fx_glow: glow, fx_ring: ring, fx_marker: marker, fx_ripple: ripple };
}


/** Pequenas criaturas do ambiente (borboleta, pássaro, folha), em folhas de quadros. */
function buildAmbient(): { butterfly: HTMLCanvasElement; bird: HTMLCanvasElement; leaf: HTMLCanvasElement } {
  const bf = mk(24, 6);
  const wing = ['#ffffff', '#ffffff', '#ffffff'];
  const spans = [[1, 3], [2, 2], [3, 1]]; // abre -> fecha
  spans.forEach(([w, h], f) => {
    const x0 = f * 8;
    bf.x.fillStyle = wing[f];
    bf.x.fillRect(x0 + 3 - w, 2 - h + 1, w, h + 2);
    bf.x.fillRect(x0 + 4, 2 - h + 1, w, h + 2);
    bf.x.fillStyle = '#3a2a30';
    bf.x.fillRect(x0 + 3, 1, 2, 4);
  });
  const bd = mk(42, 10); // 3 quadros 14x10: asas para cima / meio / baixo
  const wy = [-3, 0, 3];
  for (let f = 0; f < 3; f++) {
    const x0 = f * 14;
    bd.x.fillStyle = '#1a1620';
    bd.x.fillRect(x0 + 5, 4, 5, 2);
    bd.x.fillRect(x0 + 10, 4, 2, 1);
    for (let i = 0; i < 5; i++) {
      bd.x.fillRect(x0 + 5 - i, 4 + Math.round(wy[f] * (i / 4)) , 2, 1);
      bd.x.fillRect(x0 + 8 + i, 4 + Math.round(wy[f] * (i / 4)), 2, 1);
    }
  }
  const lf = mk(8, 4);
  lf.x.fillStyle = '#ffffff';
  lf.x.fillRect(1, 1, 3, 2);
  lf.x.fillRect(4, 2, 2, 1);
  return { butterfly: bf.c, bird: bd.c, leaf: lf.c };
}

/** Gera e registra todas as texturas do jogo. Chaves já carregadas de arquivos (assets/manifest.json) são preservadas. */
export function generateAllTextures(scene: Phaser.Scene): void {
  tileCanvases = buildTiles();
  waterCanvases = buildWaterFrames();

  // objetos: todas as variações e quadros de balanço num único atlas (1 textura = menos trocas de batch)
  customObjectTex.clear();
  swayFramesOf.clear();
  for (const def of Object.values(OBJECT_DEFS)) if (scene.textures.exists(def.tex)) customObjectTex.add(def.tex);
  const variants = buildObjectVariants();
  const items: { name: string; canvas: HTMLCanvasElement }[] = [];
  for (const def of Object.values(OBJECT_DEFS)) {
    if (customObjectTex.has(def.tex)) continue;
    (variants[def.tex] ?? []).forEach((cv, v) => {
      const base = `${def.tex}#${v}`;
      if (def.sway) {
        const [l, c, r] = swayOf(cv, def.sway);
        items.push({ name: `${base}#c`, canvas: c }, { name: `${base}#l`, canvas: l }, { name: `${base}#r`, canvas: r });
        swayFramesOf.set(base, [`${base}#c`, `${base}#l`, `${base}#r`]);
      } else {
        items.push({ name: `${base}#c`, canvas: cv });
      }
    });
  }
  const atlas = packAtlas(items);
  registerSheet(scene, OBJECT_ATLAS, atlas.canvas, atlas.frames, 0, 0);

  const fire = buildFire();
  registerSheet(scene, 'fx_fire', fire, [0, 1, 2, 3].map((i) => ({ name: `f${i}`, x: i * 16, y: 0 })), 16, 24);

  const fx = buildFx();
  for (const key of Object.keys(fx)) register(scene, key, fx[key]);

  // jogador e NPCs
  const player = buildCharacterSheet(PLAYER_LOOK, {});
  registerSheet(scene, 'player', player.canvas, player.frames, CHAR_W, CHAR_H);
  for (const npc of NPC_LIST) {
    const s = buildCharacterSheet(npc.look, outfitFromLook(npc.look));
    registerSheet(scene, `npc_${npc.id}`, s.canvas, s.frames, CHAR_W, CHAR_H);
  }

  // guardas da aldeia (aliados)
  const guardLook = { skin: '#c98f66', hair: '#2a1a14', shirt: '#7a3a2a', pants: '#4a3a2a', style: 'short' as const, paint: '#2a7a8a', weapon: 'spear' as const, bones: true, cloak: '#5a3a2a' };
  const guard = buildCharacterSheet(guardLook, outfitFromLook(guardLook));
  registerSheet(scene, 'guard', guard.canvas, guard.frames, CHAR_W, CHAR_H);

  // ambiente
  const amb = buildAmbient();
  register(scene, 'amb_butterfly_sheet', amb.butterfly);
  register(scene, 'amb_bird_sheet', amb.bird);
  register(scene, 'amb_leaf', amb.leaf);
  const bfTex = scene.textures.get('amb_butterfly_sheet');
  if (!bfTex.has('f0')) for (let i = 0; i < 3; i++) bfTex.add(`f${i}`, 0, i * 8, 0, 8, 6);
  const bdTex = scene.textures.get('amb_bird_sheet');
  if (!bdTex.has('f0')) for (let i = 0; i < 3; i++) bdTex.add(`f${i}`, 0, i * 14, 0, 14, 10);

  // criaturas (uma folha por sprite distinto)
  const done = new Set<string>();
  for (const def of Object.values(CREATURES)) {
    if (done.has(def.sprite)) continue;
    done.add(def.sprite);
    const art = CREATURE_ART[def.sprite] ?? CREATURE_ART.compy; // sprite novo sem arte: usa o compy até ser criado
    const sheet = buildCreatureSheet(art);
    const frames = [];
    for (let f = 0; f < art.frames; f++) frames.push({ name: `f${f}`, x: f * art.w, y: 0 });
    registerSheet(scene, `cr_${def.sprite}`, sheet, frames, art.w, art.h);
  }

  // ícones de itens
  for (const item of Object.values(ITEMS)) {
    const c = buildIcon(item.icon, item.color);
    iconCanvases.set(item.id, c);
    register(scene, `icon_${item.id}`, c);
  }
  const coin = buildIcon('coin', '#e6c34a');
  register(scene, 'icon_gold', coin);
}

/** Roupa/equipamento do jogador: gera (uma vez) a folha de sprites da combinação e devolve a chave da textura. */
export function ensurePlayerOutfit(scene: Phaser.Scene, eq: EquipSnapshot): string {
  const outfit: Outfit = playerOutfit(eq);
  const key = `player_${outfitKey(outfit)}`;
  if (!scene.textures.exists(key)) {
    const sheet = buildCharacterSheet(PLAYER_LOOK, outfit);
    registerSheet(scene, key, sheet.canvas, sheet.frames, CHAR_W, CHAR_H);
  }
  createCharacterAnims(scene, key);
  return key;
}

export function createCharacterAnims(scene: Phaser.Scene, key: string): void {
  const anims = scene.anims;
  for (const dir of DIRS) {
    for (const f of FRAMES) {
      const animKey = `${key}_${f.kind}_${dir}`;
      if (anims.exists(animKey)) continue;
      const frames = [];
      for (let i = 0; i < f.count; i++) frames.push({ key, frame: `${f.kind}_${dir}_${i}` });
      anims.create({ key: animKey, frames, frameRate: CHAR_FPS[f.kind], repeat: f.kind === 'attack' ? 0 : -1 });
    }
  }
}

/** Cria todas as animações (depende das texturas já registradas). */
export function createAnimations(scene: Phaser.Scene): void {
  const anims = scene.anims;
  for (const key of ['player', 'guard', ...NPC_LIST.map((n) => `npc_${n.id}`)]) createCharacterAnims(scene, key);
  for (const sprite of new Set(Object.values(CREATURES).map((c) => c.sprite))) {
    const key = `cr_${sprite}`;
    const art = CREATURE_ART[sprite] ?? CREATURE_ART.compy;
    const frames = [];
    for (let f = 0; f < art.frames; f++) frames.push({ key, frame: `f${f}` });
    if (!anims.exists(`${key}_move`)) anims.create({ key: `${key}_move`, frames, frameRate: art.fps ?? 7, repeat: -1 });
  }
  if (!anims.exists('fx_fire_anim')) {
    anims.create({ key: 'fx_fire_anim', frames: [0, 1, 2, 3].map((i) => ({ key: 'fx_fire', frame: `f${i}` })), frameRate: 9, repeat: -1 });
  }
  if (!anims.exists('amb_butterfly')) {
    anims.create({ key: 'amb_butterfly', frames: [0, 1, 2, 1].map((i) => ({ key: 'amb_butterfly_sheet', frame: `f${i}` })), frameRate: 10, repeat: -1 });
  }
  if (!anims.exists('amb_bird')) {
    anims.create({ key: 'amb_bird', frames: [0, 1, 2, 1].map((i) => ({ key: 'amb_bird_sheet', frame: `f${i}` })), frameRate: 7, repeat: -1 });
  }
}
