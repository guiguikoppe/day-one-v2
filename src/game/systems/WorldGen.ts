import { BUILDINGS } from '../data';
import type { MapDef, Polyline } from '../data/types';
import { OBJECT_DEFS, TERRAIN as T, TILE } from '../utils/constants';
import { clamp, hash2, smoothstep } from '../utils/helpers';

export interface PlacedObject {
  type: string;
  tx: number; // tile do canto superior esquerdo da base
  ty: number;
  flip: boolean;
  shade: number; // 0..1 (variação de brilho)
}

export interface WorldData {
  width: number;
  height: number;
  chunkSize: number;
  chunksX: number;
  chunksY: number;
  ground: Uint8Array;
  blocked: Uint8Array;
  /** 1 = tile andável e conectado ao ponto de partida */
  reach: Uint8Array;
  chunkObjects: Map<number, PlacedObject[]>;
  objectCount: number;
}

// ---------- ruído ----------
function noise2(seed: number, x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed);
  const b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed);
  const d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(seed: number, x: number, y: number, octaves: number): number {
  let amp = 1;
  let freq = 1;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise2(seed + i * 101, x * freq, y * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

// ---------- geração ----------
export function generateWorld(map: MapDef): WorldData {
  const W = map.width;
  const H = map.height;
  const n = map.noise;
  const ground = new Uint8Array(W * H);
  const blocked = new Uint8Array(W * H);
  const noSpawn = new Uint8Array(W * H);
  const idx = (x: number, y: number): number => y * W + x;
  const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < W && y < H;

  // 1) terreno-base a partir de elevação, umidade e "cristas"
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let e = fbm(map.seed, x / n.scale, y / n.scale, 4);
      e = clamp((e - 0.5) * n.contrast + 0.5, 0, 1);
      let m = fbm(map.seed + 777, x / n.moistureScale, y / n.moistureScale, 3);
      m = clamp((m - 0.5) * 1.6 + 0.5, 0, 1);

      for (const inf of map.influences) {
        const d = Math.hypot(x - inf.x, y - inf.y);
        const t = clamp(1 - d / inf.radius, 0, 1);
        const w = t * t * (3 - 2 * t);
        if (inf.kind === 'elevation') e += inf.amount * w;
        else m += inf.amount * w;
      }

      // borda do mapa: oceano
      const d = Math.max(Math.abs(x - W / 2) / (W / 2), Math.abs(y - H / 2) / (H / 2));
      const edge = smoothstep(0.8, 0.97, d);
      e = e * (1 - edge) + 0.1 * edge;
      e = clamp(e, 0, 1);

      let t: number;
      if (e < n.deep) t = T.DEEP;
      else if (e < n.shallow) t = T.SHALLOW;
      else if (e < n.sand) t = T.SAND;
      else if (e < n.rock) t = m > n.forestMoisture ? T.FOREST : T.GRASS;
      else {
        const ridge = fbm(map.seed + 4242, x / n.ridgeScale, y / n.ridgeScale, 2);
        if (e >= n.cliff && ridge > 0.46) t = T.CLIFF;
        else if (e >= n.snow) t = T.SNOW;
        else t = T.ROCK;
      }
      ground[idx(x, y)] = t;
    }
  }

  // 1b) biomas especiais (pântano, planície ossária, caldeira vulcânica)
  const mudLike = (t: number): boolean => t === T.SAND || t === T.GRASS || t === T.FOREST || t === T.ROCK || t === T.DRY;
  for (const biome of map.biomes ?? []) {
    const R = biome.radius;
    for (let y = Math.max(0, Math.floor(biome.y - R)); y <= Math.min(H - 1, Math.ceil(biome.y + R)); y++) {
      for (let x = Math.max(0, Math.floor(biome.x - R)); x <= Math.min(W - 1, Math.ceil(biome.x + R)); x++) {
        const d = Math.hypot(x - biome.x, y - biome.y);
        if (d > R) continue;
        const w = smoothstep(0, 0.4, 1 - d / R); // 0 na borda, 1 no interior
        const edge = noise2(map.seed + 901, x / 6, y / 6);
        if (w * 1.3 + (edge - 0.5) * 0.7 < 0.5) continue;
        const i = idx(x, y);
        const cur = ground[i];
        if (cur === T.DEEP || cur === T.CLIFF) continue;
        if (biome.type === 'swamp') {
          if (!mudLike(cur) && cur !== T.SHALLOW) continue;
          const pond = fbm(map.seed + 910, x / 5, y / 5, 2);
          if (pond > 0.68) ground[i] = pond > 0.8 ? T.DEEP : T.SHALLOW;
          else if (cur === T.FOREST && fbm(map.seed + 920, x / 7, y / 7, 2) > 0.58) ground[i] = T.FOREST;
          else if (cur !== T.SHALLOW) ground[i] = T.MUD;
        } else if (biome.type === 'badlands') {
          if (!mudLike(cur)) continue;
          ground[i] = fbm(map.seed + 940, x / 6, y / 6, 2) > 0.7 ? T.ROCK : T.DRY;
        } else {
          if (!mudLike(cur) && cur !== T.SHALLOW && cur !== T.SNOW) continue;
          ground[i] = T.SNOW;
          const lava = fbm(map.seed + 930, x / 7, y / 7, 3);
          const pool = fbm(map.seed + 931, x / 5, y / 5, 2);
          if (w > 0.3 && (Math.abs(lava - 0.5) < 0.04 + 0.04 * w || pool > 0.73)) ground[i] = T.LAVA;
        }
      }
    }
  }

  // 2) rios
  const wobble = (seed: number, a: number, b: number): number => (noise2(seed, a, b) - 0.5) * 3;
  const walkLine = (line: Polyline, fn: (x: number, y: number) => void): void => {
    for (let i = 0; i < line.points.length - 1; i++) {
      const [x0, y0] = line.points[i];
      const [x1, y1] = line.points[i + 1];
      const len = Math.hypot(x1 - x0, y1 - y0);
      const steps = Math.max(1, Math.ceil(len * 2));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const x = x0 + (x1 - x0) * t + wobble(map.seed + 11, (x0 + x1) * 0.3, s * 0.07 + i);
        const y = y0 + (y1 - y0) * t + wobble(map.seed + 12, s * 0.07 + i, (y0 + y1) * 0.3);
        fn(x, y);
      }
    }
  };
  const disc = (cx: number, cy: number, r: number, fn: (x: number, y: number) => void): void => {
    const r2 = r * r;
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        if (inside(x, y) && (x - cx) * (x - cx) + (y - cy) * (y - cy) <= r2) fn(x, y);
      }
    }
  };

  for (const river of map.rivers) {
    const half = river.width / 2;
    walkLine(river, (x, y) => disc(x, y, half + 1, (tx, ty) => {
      if (ground[idx(tx, ty)] !== T.DEEP) ground[idx(tx, ty)] = T.SHALLOW;
    }));
    walkLine(river, (x, y) => disc(x, y, half, (tx, ty) => { ground[idx(tx, ty)] = T.DEEP; }));
  }

  // 3) áreas limpas (vilas, acampamentos, ruínas)
  for (const poi of map.pois) {
    const base = poi.terrain === 'rock' ? T.ROCK : poi.terrain === 'dry' ? T.DRY : poi.terrain === 'ash' ? T.SNOW : poi.terrain === 'sand' ? T.SAND : T.GRASS;
    disc(poi.x, poi.y, poi.clear, (x, y) => {
      ground[idx(x, y)] = base;
      noSpawn[idx(x, y)] = 1;
    });
  }

  // 4) estradas (pontes sobre a água, passagens por penhascos)
  for (const road of map.roads) {
    const r = road.width / 2;
    walkLine(road, (x, y) => disc(x, y, r, (tx, ty) => {
      const i = idx(tx, ty);
      const cur = ground[i];
      ground[i] = cur === T.DEEP || cur === T.SHALLOW || cur === T.BRIDGE ? T.BRIDGE : T.PATH;
    }));
    walkLine(road, (x, y) => disc(x, y, r + 1.2, (tx, ty) => { noSpawn[idx(tx, ty)] = 1; }));
  }

  // 5) colisão do terreno
  for (let i = 0; i < ground.length; i++) {
    blocked[i] = ground[i] === T.DEEP || ground[i] === T.CLIFF || ground[i] === T.LAVA ? 1 : 0;
  }

  // 6) objetos
  const chunksX = Math.ceil(W / map.chunkSize);
  const chunksY = Math.ceil(H / map.chunkSize);
  const chunkObjects = new Map<number, PlacedObject[]>();
  let objectCount = 0;
  const taken = new Uint8Array(W * H); // tiles já ocupados por algum objeto
  const addObject = (type: string, tx: number, ty: number, seedFlip: number): void => {
    const def = OBJECT_DEFS[type];
    const cx = Math.floor(tx / map.chunkSize);
    const cy = Math.floor(ty / map.chunkSize);
    const key = cy * chunksX + cx;
    let list = chunkObjects.get(key);
    if (!list) {
      list = [];
      chunkObjects.set(key, list);
    }
    list.push({ type, tx, ty, flip: seedFlip > 0.5, shade: 0.86 + hash2(tx, ty, map.seed + 3) * 0.14 });
    objectCount++;
    for (let yy = ty; yy < ty + def.h; yy++) for (let xx = tx; xx < tx + def.w; xx++) if (inside(xx, yy)) taken[idx(xx, yy)] = 1;
    if (def.solid) {
      for (let yy = ty; yy < ty + def.h; yy++) for (let xx = tx; xx < tx + def.w; xx++) if (inside(xx, yy)) blocked[idx(xx, yy)] = 1;
    }
  };

  // estruturas fixas
  const reserved = new Uint8Array(W * H);
  for (const s of map.structures) {
    const def = OBJECT_DEFS[s.type];
    if (!def) continue;
    for (let yy = s.y - 1; yy < s.y + def.h + 1; yy++) {
      for (let xx = s.x - 1; xx < s.x + def.w + 1; xx++) if (inside(xx, yy)) reserved[idx(xx, yy)] = 1;
    }
    addObject(s.type, s.x, s.y, 0);
  }

  // lotes de construção da aldeia: reservados (nada nasce neles) + faixa limpa da paliçada
  for (const plot of map.buildPlots ?? []) {
    const kind = BUILDINGS[plot.building]?.kind;
    const def = kind ? OBJECT_DEFS[kind] : undefined;
    if (!def) continue;
    for (let yy = plot.y - 1; yy < plot.y + def.h + 1; yy++) for (let xx = plot.x - 1; xx < plot.x + def.w + 1; xx++) if (inside(xx, yy)) reserved[idx(xx, yy)] = 1;
  }
  for (const d of map.village?.decor ?? []) {
    const def = OBJECT_DEFS[d.type];
    if (!def) continue;
    for (let yy = d.y - 1; yy < d.y + def.h + 1; yy++) for (let xx = d.x - 1; xx < d.x + def.w + 1; xx++) if (inside(xx, yy)) reserved[idx(xx, yy)] = 1;
  }
  if (map.village) {
    const v = map.village;
    for (let yy = v.cy - v.palisadeRadius - 3; yy <= v.cy + v.palisadeRadius + 3; yy++) {
      for (let xx = v.cx - v.palisadeRadius - 3; xx <= v.cx + v.palisadeRadius + 3; xx++) {
        if (inside(xx, yy) && Math.abs(Math.hypot(xx - v.cx, yy - v.cy) - v.palisadeRadius) <= 2.2) reserved[idx(xx, yy)] = 1;
      }
    }
  }
  const free = (type: string, x: number, y: number): boolean => {
    const def = OBJECT_DEFS[type];
    for (let yy = y; yy < y + def.h; yy++) {
      for (let xx = x; xx < x + def.w; xx++) {
        if (!inside(xx, yy)) return false;
        const k = idx(xx, yy);
        if (noSpawn[k] || reserved[k] || blocked[k] || taken[k]) return false;
      }
    }
    return true;
  };

  // vegetação e rochas
  for (let y = 2; y < H - 2; y++) {
    for (let x = 2; x < W - 2; x++) {
      const i = idx(x, y);
      if (noSpawn[i] || reserved[i] || blocked[i]) continue;
      const r = hash2(x, y, map.seed + 5);
      const f = hash2(x, y, map.seed + 6);
      switch (ground[i]) {
        case T.FOREST:
          if (r < 0.19) addObject(f < 0.4 ? 'tree_oak' : f < 0.78 ? 'tree_palm' : 'tree_pine', x, y, f);
          else if (r < 0.235) addObject('fern', x, y, f);
          else if (r < 0.245) addObject('rock', x, y, f);
          else if (r < 0.249) addObject('bones', x, y, f);
          break;
        case T.GRASS:
          if (r < 0.02) addObject(f < 0.6 ? 'tree_oak' : 'tree_palm', x, y, f);
          else if (r < 0.045) addObject('fern', x, y, f);
          else if (r < 0.052) addObject('rock', x, y, f);
          else if (r < 0.055) addObject('bones', x, y, f);
          break;
        case T.SAND:
          if (r < 0.01) addObject('rock', x, y, f);
          else if (r < 0.018) addObject('bones', x, y, f);
          break;
        case T.ROCK:
          if (r < 0.05) addObject('rock', x, y, f);
          else if (r < 0.065) addObject('tree_pine', x, y, f);
          else if (r < 0.078) addObject('bones', x, y, f);
          break;
        case T.SNOW: // cinzas vulcânicas
          if (r < 0.03) addObject('rock', x, y, f);
          else if (r < 0.05) addObject('bones', x, y, f);
          else if (r < 0.085 && free('obsidian', x, y)) addObject('obsidian', x, y, f);
          break;
        case T.MUD: // pântano
          if (r < 0.06) addObject('dead_tree', x, y, f);
          else if (r < 0.085) addObject(f < 0.5 ? 'tree_palm' : 'tree_oak', x, y, f);
          else if (r < 0.2) addObject('reeds', x, y, f);
          else if (r < 0.225) addObject('mushrooms', x, y, f);
          else if (r < 0.235) addObject('bones', x, y, f);
          break;
        case T.DRY: // planície ossária
          if (r < 0.022) addObject('rock', x, y, f);
          else if (r < 0.065) addObject('bones', x, y, f);
          else if (r < 0.08) addObject('dead_tree', x, y, f);
          else if (r < 0.0865 && free('giant_ribs', x, y)) addObject('giant_ribs', x, y, f);
          break;
        default:
          break;
      }
    }
  }

  // decoração de ambiente (não altera os objetos acima: usa outro hash e só ocupa tiles livres)
  const nearWater = (x: number, y: number): boolean =>
    [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => inside(x + dx, y + dy) && ground[idx(x + dx, y + dy)] === T.SHALLOW);
  for (let y = 2; y < H - 2; y++) {
    for (let x = 2; x < W - 2; x++) {
      const i = idx(x, y);
      if (noSpawn[i] || reserved[i] || blocked[i] || taken[i]) continue;
      const r = hash2(x, y, map.seed + 17);
      const f = hash2(x, y, map.seed + 18);
      switch (ground[i]) {
        case T.FOREST:
          if (r < 0.025) addObject('bush', x, y, f);
          else if (r < 0.033) addObject('mushrooms', x, y, f);
          else if (r < 0.04) addObject('stump', x, y, f);
          else if (r < 0.046) addObject('log', x, y, f);
          break;
        case T.GRASS:
          if (nearWater(x, y) && r < 0.4) addObject('reeds', x, y, f);
          else if (r < 0.012) addObject('bush', x, y, f);
          else if (r < 0.016) addObject('mushrooms', x, y, f);
          break;
        case T.SAND:
          if (nearWater(x, y) && r < 0.4) addObject('reeds', x, y, f);
          break;
        case T.ROCK:
          if (r < 0.012) addObject('dead_tree', x, y, f);
          break;
        case T.SNOW:
          if (r < 0.012) addObject('dead_tree', x, y, f);
          else if (r < 0.022) addObject('vent', x, y, f);
          break;
        default:
          break;
      }
    }
  }

  // 7) alcançabilidade a partir do ponto de partida (inimigos e itens só aparecem aqui)
  const reach = new Uint8Array(W * H);
  const stack: number[] = [];
  const start = idx(map.spawn.x, map.spawn.y);
  if (!blocked[start]) {
    reach[start] = 1;
    stack.push(start);
  }
  while (stack.length > 0) {
    const i = stack.pop() as number;
    const x = i % W;
    const y = (i - x) / W;
    const around = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1];
    for (const j of around) {
      if (j < 0 || reach[j] || blocked[j]) continue;
      reach[j] = 1;
      stack.push(j);
    }
  }

  return { width: W, height: H, chunkSize: map.chunkSize, chunksX, chunksY, ground, blocked, reach, chunkObjects, objectCount };
}

// ---------- consultas / colisão (usadas pelo jogo e pelos testes) ----------
export function terrainAtTile(w: WorldData, tx: number, ty: number): number {
  if (tx < 0 || ty < 0 || tx >= w.width || ty >= w.height) return T.DEEP;
  return w.ground[ty * w.width + tx];
}

export function terrainAtPx(w: WorldData, px: number, py: number): number {
  return terrainAtTile(w, Math.floor(px / TILE), Math.floor(py / TILE));
}

export function blockedPx(w: WorldData, px: number, py: number): boolean {
  const tx = Math.floor(px / TILE);
  const ty = Math.floor(py / TILE);
  if (tx < 0 || ty < 0 || tx >= w.width || ty >= w.height) return true;
  return w.blocked[ty * w.width + tx] === 1;
}

/** Caixa de colisão dos pés: largura 2r, altura ~1.2r. */
export function collides(w: WorldData, x: number, y: number, r: number): boolean {
  const hy = r * 0.6;
  return blockedPx(w, x - r, y - hy) || blockedPx(w, x + r, y - hy) || blockedPx(w, x - r, y + hy) || blockedPx(w, x + r, y + hy);
}

/** Move com colisão por eixo (deslizando nas paredes). `flying` ignora obstáculos, não os limites. */
export function moveWithCollision(
  w: WorldData, x: number, y: number, dx: number, dy: number, r: number, flying = false
): { x: number; y: number } {
  const maxX = w.width * TILE - r;
  const maxY = w.height * TILE - r;
  let nx = clamp(x + dx, r, maxX);
  if (!flying && collides(w, nx, y, r)) nx = x;
  let ny = clamp(y + dy, r, maxY);
  if (!flying && collides(w, nx, ny, r)) ny = y;
  return { x: nx, y: ny };
}

/** Sorteia um tile andável dentro de um círculo (em tiles). Retorna posição em pixels (centro do tile). */
export function findWalkable(
  w: WorldData, cx: number, cy: number, radius: number, rng: () => number
): { x: number; y: number } | null {
  for (let attempt = 0; attempt < 60; attempt++) {
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng()) * radius;
    const tx = Math.round(cx + Math.cos(a) * d);
    const ty = Math.round(cy + Math.sin(a) * d);
    if (tx < 2 || ty < 2 || tx >= w.width - 2 || ty >= w.height - 2) continue;
    const i = ty * w.width + tx;
    if (w.blocked[i] || !w.reach[i]) continue;
    const t = w.ground[i];
    if (t === T.SHALLOW || t === T.BRIDGE) continue;
    return { x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 };
  }
  return null;
}

/** Anel de troncos da paliçada em volta da aldeia (vazio nos portões, onde as trilhas cruzam). */
export function palisadeTiles(w: WorldData, map: MapDef): { tx: number; ty: number }[] {
  const out: { tx: number; ty: number }[] = [];
  const v = map.village;
  if (!v) return out;
  const R = v.palisadeRadius;
  const isRoad = (x: number, y: number): boolean => {
    const t = terrainAtTile(w, x, y);
    return t === T.PATH || t === T.BRIDGE;
  };
  for (let y = v.cy - R - 2; y <= v.cy + R + 2; y++) {
    for (let x = v.cx - R - 2; x <= v.cx + R + 2; x++) {
      if (Math.abs(Math.hypot(x - v.cx, y - v.cy) - R) > 0.75) continue;
      if (x < 1 || y < 1 || x >= w.width - 1 || y >= w.height - 1) continue;
      const t = terrainAtTile(w, x, y);
      if (t === T.DEEP || t === T.SHALLOW || t === T.CLIFF || t === T.LAVA || t === T.BRIDGE) continue;
      if (w.blocked[y * w.width + x]) continue;
      let gate = false;
      for (let dy = -1; dy <= 1 && !gate; dy++) for (let dx = -1; dx <= 1; dx++) if (isRoad(x + dx, y + dy)) { gate = true; break; }
      if (gate) continue;
      out.push({ tx: x, ty: y });
    }
  }
  return out;
}

/** Sorteia um tile andável e alcançável num anel (min..max tiles) ao redor de um centro. Posição em pixels. */
export function findWalkableRing(
  w: WorldData, cx: number, cy: number, rmin: number, rmax: number, rng: () => number
): { x: number; y: number } | null {
  for (let attempt = 0; attempt < 120; attempt++) {
    const a = rng() * Math.PI * 2;
    const d = rmin + rng() * (rmax - rmin);
    const tx = Math.round(cx + Math.cos(a) * d);
    const ty = Math.round(cy + Math.sin(a) * d);
    if (tx < 2 || ty < 2 || tx >= w.width - 2 || ty >= w.height - 2) continue;
    const i = ty * w.width + tx;
    if (w.blocked[i] || !w.reach[i]) continue;
    const t = w.ground[i];
    if (t === T.SHALLOW || t === T.BRIDGE) continue;
    return { x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 };
  }
  return null;
}
