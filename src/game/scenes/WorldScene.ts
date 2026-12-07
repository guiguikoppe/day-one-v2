import Phaser from 'phaser';
import { BUILDINGS, CREATURES, ITEMS, MAP, NPC_LIST, QUEST_LIST } from '../data';
import type { CreatureMove, NpcDef, PickupZone } from '../data/types';
import { Enemy } from '../entities/Enemy';
import { NPC } from '../entities/NPC';
import type { MarkerKind } from '../entities/NPC';
import type { Guard } from '../entities/Guard';
import { Pickup } from '../entities/Pickup';
import { ProjectileSystem } from '../entities/Projectiles';
import type { ProjectileSpec } from '../entities/Projectiles';
import { VillageView } from '../entities/VillageView';
import { Player } from '../entities/Player';
import { AmbientSystem } from '../systems/AmbientSystem';
import { balance } from '../systems/Balance';
import { RAID_MAX_SECONDS } from '../systems/RaidSystem';
import { CombatSystem } from '../systems/CombatSystem';
import { DialogueSystem } from '../systems/DialogueSystem';
import { FxSystem } from '../systems/FxSystem';
import { GameState } from '../systems/GameState';
import { SaveSystem } from '../systems/SaveSystem';
import { findWalkableRing, generateWorld } from '../systems/WorldGen';
import { WorldSystem } from '../systems/WorldSystem';
import { DialogueUI } from '../ui/DialogueUI';
import { GameMenu } from '../ui/GameMenu';
import type { TabId } from '../ui/GameMenu';
import { HUD } from '../ui/HUD';
import { Minimap } from '../ui/Minimap';
import type { MapDot } from '../ui/Minimap';
import { setLight, uiRoot } from '../ui/dom';
import { DEPTH, TERRAIN as T, TILE, WORLD_ZOOM } from '../utils/constants';
import { bus } from '../utils/events';
import { mulberry32 } from '../utils/helpers';
import { input } from '../utils/input';
import { keyLabel, settings } from '../utils/settings';
import { sfx } from '../utils/sfx';

interface EventSite {
  kind: 'nest' | 'hunter';
  x: number;
  y: number;
  objs: Phaser.GameObjects.GameObject[];
}

interface AshFlake {
  img: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
}

const AWAKE_AT_NIGHT = new Set(['kaia', 'torg', 'rok']);
const NEAR_ENEMY_PX = 720;
const INTERACT_RANGE = 54;
const PICKUP_RANGE = 22;
const AUTOSAVE_EVERY = 45;
const DAY_SECONDS = 600;
const FIRE_RANGE = 58;

// cor de multiplicação do dia/noite: [hora, r, g, b]
const LIGHT_KEYS: [number, number, number, number][] = [
  [0, 72, 86, 150], [5, 72, 86, 150], [6.5, 255, 196, 150], [8, 255, 255, 255],
  [17, 255, 255, 255], [18.5, 255, 176, 116], [20, 96, 104, 162], [24, 72, 86, 150]
];

/** 0 = dia pleno, 1 = noite profunda (para luzes e ambiente). */
function nightFactor(t: number): number {
  const keys: [number, number][] = [[0, 1], [5, 1], [6.5, 0.4], [8, 0], [17, 0], [18.5, 0.3], [20, 0.9], [24, 1]];
  const hour = t * 24;
  for (let i = 0; i < keys.length - 1; i++) {
    if (hour >= keys[i][0] && hour <= keys[i + 1][0]) {
      const f = (hour - keys[i][0]) / (keys[i + 1][0] - keys[i][0]);
      return keys[i][1] + (keys[i + 1][1] - keys[i][1]) * f;
    }
  }
  return 0;
}

function lightColor(t: number, ash = false): string {
  const hour = t * 24;
  for (let i = 0; i < LIGHT_KEYS.length - 1; i++) {
    const a = LIGHT_KEYS[i];
    const b = LIGHT_KEYS[i + 1];
    if (hour >= a[0] && hour <= b[0]) {
      const f = (hour - a[0]) / (b[0] - a[0]);
      const c = (k: number): number => Math.round(a[k] + (b[k] - a[k]) * f);
      return ash ? `rgb(${Math.round(c(1) * 0.78)},${Math.round(c(2) * 0.74)},${Math.round(c(3) * 0.72)})` : `rgb(${c(1)},${c(2)},${c(3)})`;
    }
  }
  return '#ffffff';
}

/** Cena principal: mundo aberto, combate, NPCs, itens, missões e interface. */
export class WorldScene extends Phaser.Scene {
  private st!: GameState;
  private wsys!: WorldSystem;
  private fx!: FxSystem;
  private combat!: CombatSystem;
  private dialogue!: DialogueSystem;
  private ply!: Player;
  private enemies: Enemy[] = [];
  private npcs: NPC[] = [];
  private pickups: Pickup[] = [];
  private zones = new Map<string, PickupZone>();
  private barGfx!: Phaser.GameObjects.Graphics;
  private hud!: HUD;
  private menu!: GameMenu;
  private dlgUI!: DialogueUI;
  private minimap!: Minimap;
  private rng: () => number = Math.random;
  private offs: (() => void)[] = [];
  private region = '';
  private regionT = 0;
  private mapT = 0;
  private lightT = 0;
  private amb!: AmbientSystem;
  private stepFxT = 0;
  private markerT = 0;
  private autosaveT = 0;
  private sinceHurt = 99;
  private fullMsgT = 0;
  private dying = false;
  private spawnPx = { x: 0, y: 0 };
  private fires: { x: number; y: number }[] = [];
  private proj!: ProjectileSystem;
  private village!: VillageView;
  private raiders: Enemy[] = [];
  private temp = new Set<Enemy>();
  private raidTotal = 0;
  private lastDay = 1;
  private brasaPx = { x: 0, y: 0 };
  private bossT = 0;
  private telGfx!: Phaser.GameObjects.Graphics;
  private wasInVillage = false;
  private packT = 0;
  private villT = 0;
  private sites: EventSite[] = [];
  private ash: AshFlake[] = [];
  private ashOn = false;
  private onUnload = (): void => {
    if (settings.data.autosave && this.st && !this.dying) SaveSystem.save(this.st);
  };

  constructor() {
    super('World');
  }

  create(data: { mode?: 'new' | 'continue' }): void {
    this.dying = false;
    this.enemies = [];
    this.npcs = [];
    this.pickups = [];
    this.zones = new Map();
    this.raiders = [];
    this.temp = new Set();
    this.raidTotal = 0;
    this.region = '';
    this.sinceHurt = 99;
    this.rng = mulberry32(MAP.seed + 1);
    this.spawnPx = { x: MAP.spawn.x * TILE + TILE / 2, y: MAP.spawn.y * TILE + TILE / 2 };
    this.brasaPx = { x: (MAP.village.brasa.x + 0.5) * TILE, y: (MAP.village.brasa.y + 1) * TILE };
    this.fires = MAP.structures.filter((s) => s.type === 'campfire').map((s) => ({ x: (s.x + 0.5) * TILE, y: (s.y + 1) * TILE }));

    // ----- mundo -----
    const worldData = generateWorld(MAP);
    this.wsys = new WorldSystem(this, MAP, worldData);

    // ----- estado do jogo -----
    this.st = new GameState();
    let loaded = false;
    if (data?.mode === 'continue') loaded = SaveSystem.load(this.st);
    if (!loaded) this.st.newGame(this.spawnPx.x, this.spawnPx.y);
    if (this.wsys.isBlocked(this.st.x, this.st.y) || (this.st.x === 0 && this.st.y === 0)) {
      this.st.x = this.spawnPx.x;
      this.st.y = this.spawnPx.y;
    }

    this.fx = new FxSystem(this);
    this.combat = new CombatSystem(this.st);
    this.dialogue = new DialogueSystem(this.st);
    this.proj = new ProjectileSystem(this);
    this.lastDay = this.st.day;
    this.barGfx = this.add.graphics().setDepth(DEPTH.FX);
    this.telGfx = this.add.graphics().setDepth(DEPTH.FX - 5);

    this.ply = new Player(this, this.st, this.st.x, this.st.y);
    this.wsys.forceLoad(this.ply.x, this.ply.y);
    this.amb = new AmbientSystem(this, this.wsys);
    this.village = new VillageView(this, this.wsys, this.st, MAP, this.proj);
    this.village.setActors(() => [this.ply, ...this.enemies.filter((e) => e.alive)]);
    this.village.refresh();

    this.st.village.checkVillagers();
    this.syncNpcs();
    this.spawnCreatures();
    this.spawnPickupZones();

    // ----- câmera -----
    const cam = this.cameras.main;
    cam.setZoom(WORLD_ZOOM);
    cam.setBounds(0, 0, this.wsys.widthPx, this.wsys.heightPx);
    cam.startFollow(this.ply.sprite, true, 0.14, 0.14);
    cam.setRoundPixels(true);
    cam.fadeIn(600, 0, 0, 0);

    // ----- interface -----
    const root = uiRoot();
    this.hud = new HUD(root, this.st);
    this.minimap = new Minimap(this.hud.minimapBox, worldData);
    this.dlgUI = new DialogueUI(root, this.dialogue);
    this.menu = new GameMenu(root, this.st, {
      onSave: () => this.save(true),
      onQuit: () => this.scene.start('Menu'),
      region: () => this.region,
      onSettingsChanged: () => this.applySettings()
    });
    this.applySettings();

    // ----- entrada e eventos -----
    this.input.mouse?.disableContextMenu();
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!p.leftButtonDown() || this.paused() || this.ply.dead) return;
      const wp = this.cameras.main.getWorldPoint(p.x, p.y);
      this.ply.setFacing(wp.x - this.ply.x, wp.y - (this.ply.y - 14));
      this.startAttack();
    });
    this.offs.push(bus.on('dropItem', (id: string, qty: number) => this.dropNearPlayer(id, qty)));
    this.offs.push(bus.on('levelup', () => {
      this.fx.ring(this.ply.x, this.ply.y - 4);
      this.fx.damageText(this.ply.x, this.ply.y - 40, 'NÍVEL ' + this.st.level + '!', '#ffe08a', true);
      sfx.levelUp();
      this.save(false);
    }));
    this.offs.push(bus.on('healFx', () => this.fx.ring(this.ply.x, this.ply.y - 4, 0x86d96e)));
    this.offs.push(bus.on('questComplete', () => { sfx.quest(); this.save(false); }));
    this.offs.push(bus.on('quests', () => { this.markerT = 0; }));
    this.offs.push(bus.on('village', () => {
      this.village.refresh();
      sfx.build();
      this.fx.ring(this.ply.x, this.ply.y - 4, 0xe8a64c);
      this.save(false);
    }));
    this.offs.push(bus.on('raidWarn', () => {
      sfx.horn();
      this.hud.showBanner('Fumaça no horizonte', 'Uma horda ataca ao anoitecer');
      this.hud.toast('Prepare a defesa: a horda chega ao anoitecer!', 'bad');
    }));
    this.offs.push(bus.on('raidStart', () => this.spawnRaid()));
    this.offs.push(bus.on('villagerJoined', (id: string) => {
      const n = NPC_LIST.find((x) => x.id === id);
      if (n) {
        this.hud.toast(`${n.name} (${n.title}) se mudou para a aldeia!`, 'quest');
        sfx.quest();
      }
      this.syncNpcs();
    }));
    this.offs.push(bus.on('tierUp', (t: number) => {
      this.village.refresh();
      this.hud.showBanner(this.st.village.tierName(t), 'A aldeia evoluiu!');
      this.hud.toast(`A aldeia agora é: ${this.st.village.tierName(t)}`, 'level');
      sfx.levelUp();
    }));
    this.offs.push(bus.on('eventStart', (id: string) => this.onEventStart(id)));
    this.offs.push(bus.on('eventEnd', (id: string) => this.onEventEnd(id)));
    window.addEventListener('beforeunload', this.onUnload);
    this.events.once('shutdown', () => this.cleanup());

    this.refreshMarkers();
    this.save(false);
    if (!loaded) {
      this.time.delayedCall(900, () => this.hud.toast('Dia Um. Fale com a Anciã Ugra, junto à fogueira da aldeia.', 'quest'));
    }
  }

  // ------------------------------------------------------------------ setup
  private spawnCreatures(): void {
    for (const z of MAP.spawnZones) {
      const def = CREATURES[z.creature];
      if (!def) continue;
      if (def.boss && this.st.flags[`boss_${def.id}`]) continue; // chefes derrotados não voltam
      for (let i = 0; i < z.count; i++) {
        const pos = this.wsys.randomWalkable(z.x, z.y, z.radius, this.rng);
        if (!pos) continue;
        const elite = !def.boss && z.elite !== undefined && this.rng() < z.elite;
        this.enemies.push(new Enemy(this, def, pos.x, pos.y, { power: z.power, elite }));
      }
    }
  }

  private spawnPickupZones(): void {
    for (const z of MAP.pickupZones) {
      this.zones.set(z.id, z);
      for (let i = 0; i < z.count; i++) this.spawnZonePickup(z);
    }
  }

  private spawnZonePickup(z: PickupZone): void {
    const pos = this.wsys.randomWalkable(z.x, z.y, z.radius, this.rng);
    const qty = z.qty ? z.qty[0] + Math.floor(this.rng() * (z.qty[1] - z.qty[0] + 1)) : 1;
    if (pos) this.pickups.push(new Pickup(this, z.item, qty, pos.x, pos.y, z.id));
  }

  private applySettings(): void {
    this.hud.setMinimapVisible(settings.data.minimap);
    this.hud.renderHint();
  }

  private cleanup(): void {
    window.removeEventListener('beforeunload', this.onUnload);
    for (const off of this.offs) off();
    this.offs = [];
    this.hud.destroy();
    this.minimap.destroy();
    this.dlgUI.destroy();
    this.menu.destroy();
    this.amb.destroy();
    this.clearAsh();
    for (const sIt of this.sites) for (const o of sIt.objs) o.destroy();
    this.sites = [];
    this.proj.clear();
    this.village.destroy();
    this.wsys.destroy();
    setLight('#ffffff');
  }

  // ------------------------------------------------------------------ helpers
  private paused(): boolean {
    return this.menu.isOpen || this.dialogue.active || this.dying;
  }

  private save(manual: boolean): boolean {
    const ok = SaveSystem.save(this.st);
    if (manual) this.hud.toast(ok ? 'Jogo salvo.' : 'Não foi possível salvar.', ok ? 'info' : 'bad');
    return ok;
  }

  private markerFor(npcId: string): MarkerKind {
    const q = this.st.quests;
    let kind: MarkerKind = 'none';
    for (const quest of QUEST_LIST) {
      if (quest.turnIn === npcId && q.status(quest.id) === 'ready') return 'turnin';
      if (quest.giver === npcId && q.canStart(quest.id)) kind = 'offer';
    }
    return kind;
  }

  private refreshMarkers(): void {
    for (const n of this.npcs) n.setMarker(this.markerFor(n.def.id));
  }

  private spawnDrop(id: string, qty: number, x: number, y: number, locked = false): void {
    const ox = (Math.random() - 0.5) * 28;
    const oy = (Math.random() - 0.5) * 18;
    let px = x + ox;
    let py = y + oy;
    if (this.wsys.isBlocked(px, py)) {
      px = x;
      py = y;
    }
    this.pickups.push(new Pickup(this, id, qty, px, py, null, 120, locked));
  }

  /** Itens largados ficam travados até o jogador se afastar (senão ele os recolheria de volta na hora). */
  private dropNearPlayer(id: string, qty: number): void {
    const p = this.ply;
    let x = p.x + p.fx * 36;
    let y = p.y + 4 + p.fy * 24;
    if (this.wsys.isBlocked(x, y)) {
      x = p.x;
      y = p.y + 6;
    }
    this.spawnDrop(id, qty, x, y, true);
  }

  private startAttack(): void {
    if (this.ply.tryAttack(this.combat.cooldown(), this.combat.energyCost())) sfx.swing();
  }

  private onPlayerHit(): void {
    const w = this.combat.weapon();
    const p = this.ply;
    const ang = Math.atan2(p.fy, p.fx);
    if (w.ranged) {
      const hit = this.combat.rollPlayerHit();
      sfx.shoot();
      this.proj.spawn({
        x: p.x + p.fx * 10, y: p.y - 12 + p.fy * 6, tx: p.x + p.fx * w.range, ty: p.y - 12 + p.fy * w.range, speed: w.ranged.speed,
        damage: hit.damage, friendly: true, kind: 'stone', range: w.range, crit: hit.crit, knockback: this.combat.knockback()
      });
      return;
    }
    this.fx.slash(p.x + p.fx * w.range * 0.5, p.y - 10 + p.fy * w.range * 0.5, ang, 0xffffff, Math.max(0.7, w.range / 46));
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (!CombatSystem.inCone(p.x, p.y, p.fx, p.fy, e.x, e.y, w.range, w.arc, e.def.size)) continue;
      const hit = this.combat.rollPlayerHit();
      this.damageEnemy(e, hit.damage, hit.crit, p.x, p.y, this.combat.knockback());
    }
  }

  /** Aplica dano a um inimigo (golpe, projétil, torre ou guarda) com todos os efeitos. */
  private damageEnemy(e: Enemy, dmg: number, crit: boolean, fromX: number, fromY: number, knock: number): void {
    const died = e.takeDamage(dmg, fromX, fromY, knock);
    this.fx.hitSpark(e.x, e.y - 10, crit ? 0xffd23a : 0xffe9b0, crit ? 9 : 5);
    this.fx.damageText(e.x, e.y - 26 - (e.sprite.displayHeight > 40 ? 14 : 0), crit ? `${dmg}!` : String(dmg), crit ? '#ffd23a' : '#ffffff', crit);
    this.fx.flash(e.sprite);
    sfx.hit();
    if (crit) this.cameras.main.shake(90, 0.003);
    if (died) this.onEnemyKilled(e);
  }

  private onEnemyKilled(e: Enemy): void {
    const d = e.def;
    const mult = e.power * (e.elite ? 2 : 1);
    const xp = Math.max(1, Math.round(d.xp * mult * balance().xp));
    this.fx.deathPuff(e.x, e.y);
    sfx.kill();
    this.fx.damageText(e.x, e.y - 34, `+${xp} XP`, '#9ec9ff');
    const gold = Math.round((d.gold[0] + Math.floor(Math.random() * (d.gold[1] - d.gold[0] + 1))) * e.power * (e.elite ? 1.6 : 1));
    for (const dr of d.drops) {
      if (Math.random() < Math.min(1, dr.chance * (e.elite ? 1.5 : 1)) && ITEMS[dr.item]) {
        this.spawnDrop(dr.item, dr.min + Math.floor(Math.random() * (dr.max - dr.min + 1)), e.x, e.y);
      }
    }
    if (e.elite) this.spawnDrop('hide', 1 + Math.floor(Math.random() * 2), e.x, e.y);
    if (d.boss) {
      this.st.flags[`boss_${d.id}`] = true;
      this.hud.showBanner(d.name, 'Chefe derrotado');
      this.cameras.main.shake(400, 0.008);
      this.hud.setBoss(null);
      this.save(false);
    }
    this.st.addGold(gold);
    this.st.recordKill(d.id);
    this.st.addXp(xp);
    // criaturas temporárias (hordas e invocadas) não renascem
    if (e.raidTarget || this.temp.has(e)) {
      this.time.delayedCall(700, () => {
        const i = this.enemies.indexOf(e);
        if (i >= 0) this.enemies.splice(i, 1);
        e.destroy();
      });
    }
  }

  /** Dano ao jogador: esquiva, defesa, bloqueio de escudo e efeitos de status. */
  private hurtPlayer(raw: number, fromX: number, fromY: number, move?: Pick<CreatureMove, 'kind' | 'status' | 'statusChance' | 'knockback'>): void {
    if (this.ply.dead) return;
    if (this.ply.dodging) {
      this.fx.damageText(this.ply.x, this.ply.y - 34, 'Esquivou!', '#9ec9ff');
      return;
    }
    if (this.ply.invuln > 0) return;
    const inc = this.combat.incoming(raw);
    this.ply.hurt(inc.damage, fromX, fromY, move?.knockback ?? 170);
    this.sinceHurt = 0;
    this.fx.damageText(this.ply.x, this.ply.y - 34, inc.blocked ? `Bloqueou! -${inc.damage}` : `-${inc.damage}`, inc.blocked ? '#9ec9ff' : '#ff6a6a');
    this.fx.flash(this.ply.sprite, inc.blocked ? 0x9ec9ff : 0xff5a5a, 90);
    this.fx.hitSpark(this.ply.x, this.ply.y - 12, inc.blocked ? 0x9ec9ff : 0xff6a6a, 5);
    this.cameras.main.shake(110, inc.blocked ? 0.002 : 0.005);
    sfx.hurt();
    if (move?.status && !inc.blocked && Math.random() < (move.statusChance ?? 1)) {
      const dur = { bleed: 6, poison: 8, stun: 0.9, slow: 3 }[move.status];
      this.st.applyStatus(move.status, dur);
      const label = { bleed: 'Sangrando!', poison: 'Envenenado!', stun: 'Atordoado!', slow: 'Lento!' }[move.status];
      this.fx.damageText(this.ply.x, this.ply.y - 48, label, move.status === 'poison' ? '#9fe05a' : move.status === 'stun' ? '#ffe08a' : '#ff8a8a');
    }
  }

  /** Golpe corpo a corpo / em área de uma criatura. A geometria é resolvida aqui. */
  private onEnemyAttack(e: Enemy, move: CreatureMove): void {
    const p = this.ply;
    if (p.dead) return;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    let hit = true;
    if (move.kind === 'bite') {
      const reach = (move.range ?? e.def.attackRange * 1.2) + 10;
      hit = d <= reach && ((dx * e.aimX + dy * e.aimY) / d >= 0.55 || d <= 14);
    } else if (move.kind === 'sweep' || move.kind === 'stomp') {
      hit = d <= (move.radius ?? 80) + 8;
      this.fx.ring(e.x, e.y, 0xff6a3a);
      this.cameras.main.shake(190, 0.005);
      sfx.hit();
    }
    if (hit) this.hurtPlayer(Math.round(e.damage * (move.damage ?? 1)), e.x, e.y, move);
  }

  private onEnemyShoot(e: Enemy, tx: number, ty: number, move: CreatureMove): void {
    const r = e.def.ranged;
    if (!r) return;
    sfx.shoot();
    this.proj.spawn({
      x: e.x, y: e.y - 16, tx, ty, speed: r.speed, damage: Math.round(r.damage * (e.damage / e.def.damage) * (move.damage ?? 1)),
      friendly: false, kind: 'venom', range: r.range + 70, status: move.status, statusChance: move.statusChance
    });
  }

  private onEnemyProjectile(p: ProjectileSpec): void {
    this.hurtPlayer(p.damage, p.x - 10, p.y, p.status ? { kind: 'spit', status: p.status, statusChance: p.statusChance } : undefined);
  }

  /** Investida bateu na parede: a criatura fica atordoada, é a sua chance. */
  private onCrash(e: Enemy): void {
    this.fx.damageText(e.x, e.y - 40, 'Atordoado!', '#ffe08a', true);
    this.fx.hitSpark(e.x, e.y - 12, 0xffe08a, 8);
    this.cameras.main.shake(200, 0.006);
    sfx.kill();
  }

  /** Invasores atacam a Brasa Mãe. */
  private onSiege(e: Enemy): void {
    if (!this.st.raid.active) return;
    const dmg = Math.round(e.damage * 0.6);
    this.st.raid.brasaHp -= dmg;
    this.fx.hitSpark(this.brasaPx.x, this.brasaPx.y - 12, 0xff8a2a, 7);
    this.fx.damageText(this.brasaPx.x, this.brasaPx.y - 30, `-${dmg}`, '#ff9a6a');
    sfx.hit();
  }

  /** Invasores bloqueados pela paliçada atacam as estacas. */
  private onWall(e: Enemy): void {
    const piece = this.village.nearestPiece(e.x, e.y, 52);
    if (!piece) return;
    const px = (piece.tx + 0.5) * TILE;
    const py = (piece.ty + 0.5) * TILE;
    const broke = this.village.hitPiece(piece, e.damage * 1.2);
    this.fx.hitSpark(px, py - 10, 0xc98a52, broke ? 10 : 4);
    if (broke) {
      this.fx.deathPuff(px, py + 8, 0x8a6a3a);
      sfx.kill();
    }
  }

  private onGuardHit(g: Guard, e: Enemy, dmg: number): void {
    this.damageEnemy(e, dmg, false, g.x, g.y, 90);
  }

  /** Chefe entra em fúria: ruge e invoca aliados. */
  private onEnrage(e: Enemy): void {
    sfx.roar();
    this.cameras.main.shake(500, 0.009);
    this.hud.toast(`${e.def.name} entrou em fúria!`, 'bad');
    this.fx.ring(e.x, e.y - 6, 0xff4a2a);
    const s = e.def.summon;
    const def = s ? CREATURES[s.creature] : undefined;
    if (!s || !def) return;
    for (let i = 0; i < s.count; i++) {
      const a = (i / s.count) * Math.PI * 2;
      const px = e.x + Math.cos(a) * 48;
      const py = e.y + Math.sin(a) * 36;
      const m = new Enemy(this, def, this.wsys.isBlocked(px, py) ? e.x : px, this.wsys.isBlocked(px, py) ? e.y : py, { power: e.power });
      m.provokeNow();
      this.temp.add(m);
      this.enemies.push(m);
    }
  }

  private die(): void {
    this.dying = true;
    this.ply.setDead(true);
    this.hud.toast('Você desmaiou...', 'bad');
    const cam = this.cameras.main;
    cam.fadeOut(900, 0, 0, 0);
    cam.once('camerafadeoutcomplete', () => {
      const loss = Math.floor(this.st.gold * balance().death);
      this.st.gold -= loss;
      this.ply.teleport(this.spawnPx.x, this.spawnPx.y);
      this.st.hp = Math.ceil(this.st.maxHp * 0.5);
      this.st.energy = this.st.maxEnergy;
      this.ply.setDead(false);
      this.ply.invuln = 1.5;
      this.sinceHurt = 99;
      this.wsys.forceLoad(this.ply.x, this.ply.y);
      this.dying = false;
      cam.fadeIn(700, 0, 0, 0);
      this.hud.toast(loss > 0 ? `Você acordou na Aldeia da Brasa. Perdeu ${loss} conchas.` : 'Você acordou na Aldeia da Brasa.', 'info');
    });
  }

  // ------------------------------------------------------------------ loop
  update(_time: number, delta: number): void {
    const dt = Math.min(delta / 1000, 0.05);
    this.handleMenuKeys();

    let prompt: string | null = null;
    if (!this.paused()) prompt = this.step(dt);

    const night = nightFactor(this.st.time);
    this.wsys.setNight(night);
    this.wsys.animate(this.time.now, this.cameras.main.worldView);
    if (!this.paused()) this.amb.update(dt, this.ply.x, this.ply.y, this.cameras.main.worldView, night);

    this.hud.update(prompt);
    input.endFrame();
  }

  private handleMenuKeys(): void {
    if (this.dying || this.dialogue.active) return;
    if (input.wasPressed('Escape')) {
      if (this.menu.isOpen) this.menu.close();
      else this.menu.open('pause');
      return;
    }
    const tabs: [Parameters<typeof input.actionPressed>[0], TabId][] = [['inventory', 'inventory'], ['character', 'character'], ['quests', 'quests'], ['village', 'village'], ['craft', 'craft'], ['depot', 'depot']];
    for (const [action, tab] of tabs) {
      if (input.actionPressed(action)) {
        this.menu.toggle(tab);
        return;
      }
    }
  }

  /** Atualização de gameplay. Retorna o texto de interação (ou null). */
  private step(dt: number): string | null {
    const st = this.st;
    st.playtime += dt;
    st.advanceTime(dt, DAY_SECONDS);
    if (st.day !== this.lastDay) {
      this.lastDay = st.day;
      this.onNewDay();
    }
    const vc = MAP.village;
    st.inVillage = Math.hypot(this.ply.x / TILE - vc.cx, this.ply.y / TILE - vc.cy) <= vc.radius;
    this.sinceHurt += dt;
    if (st.inVillage && !this.wasInVillage && settings.data.autoDeposit && st.storage.capacity > 0) st.storage.depositResources();
    this.wasInVillage = st.inVillage;

    // entrada
    const ax = input.axis();
    if (input.actionPressed('dodge') && this.ply.tryDodge(ax.x, ax.y)) sfx.swing();
    if (input.actionPressed('attack')) this.startAttack();
    if (input.actionPressed('quickHeal') && st.inv.useFirst('heal', st)) sfx.heal();
    if (input.actionPressed('quickEnergy') && st.inv.useFirst('energy', st)) sfx.heal();

    this.ply.update(dt, ax.x, ax.y, input.action('sprint'), this.wsys, () => this.onPlayerHit());

    // regeneração lenta fora de combate
    const sd = st.tickStatus(dt);
    if (sd > 0 && !this.ply.dead) {
      st.hp = Math.max(0, st.hp - sd);
      this.sinceHurt = 0;
    }
    if (this.sinceHurt > 10 && st.hp < st.maxHp && !this.ply.dead && !st.hasStatus()) st.hp = Math.min(st.maxHp, st.hp + 1.1 * dt);

    // inimigos
    this.barGfx.clear();
    const near2 = NEAR_ENEMY_PX * NEAR_ENEMY_PX;
    const nightAggro = (nightFactor(st.time) > 0.6 ? 1.3 : 1) * (this.ashOn ? 1.25 : 1);
    const cbs = {
      attack: (en: Enemy, mv: CreatureMove) => this.onEnemyAttack(en, mv),
      shoot: (en: Enemy, tx: number, ty: number, mv: CreatureMove) => this.onEnemyShoot(en, tx, ty, mv),
      siege: (en: Enemy) => this.onSiege(en),
      wall: (en: Enemy) => this.onWall(en),
      enrage: (en: Enemy) => this.onEnrage(en),
      crash: (en: Enemy) => this.onCrash(en)
    };
    for (const e of this.enemies) {
      const dx = e.x - this.ply.x;
      const dy = e.y - this.ply.y;
      e.aggroMul = nightAggro;
      e.update(dt, this.ply, this.wsys, !!e.raidTarget || dx * dx + dy * dy < near2, cbs);
      e.drawBar(this.barGfx);
    }

    // manadas que terminaram a marcha somem; bandos se alertam; avisos de ataque no chão
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const m = this.enemies[i];
      if (m.arrived) {
        this.enemies.splice(i, 1);
        this.temp.delete(m);
        m.destroy();
      }
    }
    this.packAlert(dt);
    this.drawTelegraphs();
    if (this.ashOn) this.updateAsh(dt);

    // defesas da aldeia e projéteis
    this.village.update(dt, this.enemies, (g, e, dmg) => this.onGuardHit(g, e, dmg));
    this.proj.update(dt, this.wsys, {
      enemies: this.enemies,
      player: this.ply,
      onEnemyHit: (e, p) => this.damageEnemy(e, p.damage, !!p.crit, p.x, p.y, p.knockback ?? 120),
      onPlayerHit: (p) => this.onEnemyProjectile(p)
    });
    this.tickRaid(dt);
    this.tickBoss(dt);
    this.hud.setClock(st.day, st.time, st.raid.warned && !st.raid.active);
    this.hud.setStatus(st);

    // itens no chão
    this.updatePickups(dt);

    // NPCs e interação
    let nearest: NPC | null = null;
    let best = INTERACT_RANGE;
    for (const n of this.npcs) {
      n.update(dt, this.ply.x, this.ply.y);
      const d = n.distanceTo(this.ply.x, this.ply.y);
      if (d < best) {
        best = d;
        nearest = n;
      }
    }
    if (nearest && input.actionPressed('interact') && !this.ply.dead) {
      this.dialogue.start(nearest.def);
      sfx.click();
      return null;
    }

    // fogueiras: cozinhar carne crua e descansar junto ao fogo
    let nearFire = false;
    for (const f of [...this.fires, ...this.village.decorFires()]) {
      if (Math.hypot(f.x - this.ply.x, f.y - this.ply.y) < FIRE_RANGE) {
        nearFire = true;
        break;
      }
    }
    const rawMeat = nearFire ? st.inv.count('raw_meat') : 0;
    if (nearFire) {
      if (rawMeat > 0 && input.actionPressed('interact') && !this.ply.dead) this.cook();
      if (this.sinceHurt > 1.5 && st.hp < st.maxHp && !this.ply.dead) st.hp = Math.min(st.maxHp, st.hp + 3 * dt);
    }

    // efeitos de passo: marola na água rasa e poeira ao correr
    this.stepFxT -= dt;
    if (this.ply.state === 'walk' && !this.ply.dead && this.stepFxT <= 0) {
      const ter = this.wsys.terrainAt(this.ply.x, this.ply.y);
      if (ter === T.SHALLOW) {
        this.fx.ripple(this.ply.x, this.ply.y);
        this.stepFxT = 0.34;
      } else if (this.ply.sprinting) {
        const dustTint = ter === T.SAND ? 0xdcc68c : ter === T.GRASS || ter === T.FOREST ? 0x8fbf6a : ter === T.SNOW ? 0x8a8494 : ter === T.MUD ? 0x5a6a3a : ter === T.DRY ? 0xc98a52 : 0xb89a6d;
        this.fx.dust(this.ply.x, this.ply.y, dustTint);
        this.stepFxT = 0.14;
      }
    }

    // mundo
    this.wsys.update(this.ply.x, this.ply.y);
    this.slowTick(dt);
    if (st.hp <= 0 && !this.dying) this.die();

    // oficinas da aldeia (forja, curtume, altar): E abre o ofício
    let station: { kind: string; name: string } | null = null;
    for (const plot of MAP.buildPlots) {
      const bd = BUILDINGS[plot.building];
      if (!bd || (bd.kind !== 'forge' && bd.kind !== 'tannery' && bd.kind !== 'altar' && bd.kind !== 'depot') || st.village.level(bd.id) <= 0) continue;
      if (Math.hypot((plot.x + 1) * TILE - this.ply.x, (plot.y + 2) * TILE - this.ply.y) < 78) {
        station = { kind: bd.kind, name: bd.name };
        break;
      }
    }
    let nearSite: EventSite | null = null;
    for (const sIt of this.sites) {
      if (Math.hypot(sIt.x - this.ply.x, sIt.y - this.ply.y) < 50) {
        nearSite = sIt;
        break;
      }
    }
    if (!nearest && nearSite && input.actionPressed('interact') && !this.ply.dead) {
      this.useSite(nearSite);
      return null;
    }
    if (!nearest && station && input.actionPressed('interact') && !this.ply.dead) {
      bus.emit(station.kind === 'depot' ? 'openDepot' : 'openCrafting', station.kind);
      return null;
    }

    if (nearest) return `${keyLabel(settings.data.keys.interact)}|Conversar com ${nearest.def.name}`;
    if (nearSite) return `${keyLabel(settings.data.keys.interact)}|${nearSite.kind === 'nest' ? 'Pegar os ovos do ninho' : 'Ajudar o caçador ferido'}`;
    if (station) return `${keyLabel(settings.data.keys.interact)}|${station.kind === 'depot' ? 'Abrir o depósito' : `Usar ${station.name}`}`;
    if (rawMeat > 0) return `${keyLabel(settings.data.keys.interact)}|Cozinhar carne crua (${rawMeat})`;
    return null;
  }

  // ------------------------------------------------------------------ moradores, dias e eventos
  private setNpcBlocked(def: NpcDef, v: boolean): void {
    const d = this.wsys.data;
    d.blocked[def.y * d.width + def.x] = v ? 1 : 0;
  }

  /** Mantém na cena apenas os NPCs que existem agora (moradores que já se mudaram; mercador durante o evento). */
  private syncNpcs(): void {
    const present = (def: NpcDef): boolean => {
      if (!def.villager) return true;
      if (def.villager.eventOnly) return this.st.events.active === def.villager.eventOnly;
      return !!this.st.flags[`villager_${def.id}`];
    };
    for (let i = this.npcs.length - 1; i >= 0; i--) {
      const n = this.npcs[i];
      if (present(n.def)) continue;
      this.setNpcBlocked(n.def, false);
      n.destroy();
      this.npcs.splice(i, 1);
    }
    for (const def of NPC_LIST) {
      if (!present(def) || this.npcs.some((n) => n.def.id === def.id)) continue;
      const n = new NPC(this, def);
      this.npcs.push(n);
      this.setNpcBlocked(def, true);
      n.setMarker(this.markerFor(def.id));
    }
  }

  /** Amanhecer: reparos, produção dos moradores e sorteio de evento. */
  private onNewDay(): void {
    const st = this.st;
    const fixed = this.village.restorePieces();
    if (fixed > 0) this.hud.toast(`Ao amanhecer, a tribo reparou ${fixed} estaca${fixed > 1 ? 's' : ''} da paliçada.`, 'info');
    if (st.storage.capacity > 0) {
      const prod = st.village.produce().filter((p) => p.qty > 0 || p.lost > 0);
      const got = prod.filter((p) => p.qty > 0).map((p) => `+${p.qty} ${ITEMS[p.item].name}`).join(', ');
      if (got) this.hud.toast(`Os moradores guardaram no depósito: ${got}.`, 'quest');
      if (prod.some((p) => p.lost > 0)) this.hud.toast('O depósito está cheio: parte da produção se perdeu. Melhore o Depósito!', 'bad');
    }
    st.events.rollDay();
    this.save(false);
  }

  private onEventStart(id: string): void {
    const def = this.st.events.def(id);
    if (!def) return;
    this.hud.showBanner(def.name, 'Evento');
    this.hud.toast(def.description, 'quest');
    sfx.horn();
    switch (def.kind) {
      case 'migration': this.spawnMigration(); break;
      case 'merchant': this.syncNpcs(); break;
      case 'ashfall': this.startAsh(); break;
      case 'nest': this.spawnSite('nest'); break;
      case 'hunter': this.spawnSite('hunter'); break;
    }
  }

  private onEventEnd(id: string): void {
    const def = this.st.events.def(id);
    if (!def) return;
    switch (def.kind) {
      case 'migration':
        for (let i = this.enemies.length - 1; i >= 0; i--) {
          const e = this.enemies[i];
          if (!e.marchTarget) continue;
          this.enemies.splice(i, 1);
          this.temp.delete(e);
          e.destroy();
        }
        this.hud.toast('A manada seguiu viagem.', 'info');
        break;
      case 'merchant':
        this.syncNpcs();
        this.hud.toast('Karu partiu com suas mercadorias.', 'info');
        break;
      case 'ashfall':
        this.clearAsh();
        this.hud.toast('As cinzas pararam de cair.', 'info');
        break;
      default:
        for (const sIt of [...this.sites]) this.removeSite(sIt);
        break;
    }
  }

  /** Uma manada de parassaurolofos cruza o vale: caça fácil de carne, mas só se você for atrás. */
  private spawnMigration(): void {
    const v = MAP.village;
    const def = CREATURES.para;
    const start = findWalkableRing(this.wsys.data, v.cx, v.cy, 30, 44, Math.random);
    if (!def || !start) return;
    const a0 = Math.atan2(start.y / TILE - v.cy, start.x / TILE - v.cx);
    let end = start;
    for (let i = 0; i < 30; i++) {
      const c = findWalkableRing(this.wsys.data, v.cx, v.cy, 30, 44, Math.random);
      if (!c) continue;
      const a1 = Math.atan2(c.y / TILE - v.cy, c.x / TILE - v.cx);
      const diff = Math.abs(Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0)));
      if (diff > 2.2) {
        end = c;
        break;
      }
    }
    for (let i = 0; i < 6; i++) {
      const px = start.x + (Math.random() - 0.5) * 70;
      const py = start.y + (Math.random() - 0.5) * 70;
      const e = new Enemy(this, def, this.wsys.isBlocked(px, py) ? start.x : px, this.wsys.isBlocked(px, py) ? start.y : py, { marchTarget: end });
      this.enemies.push(e);
      this.temp.add(e);
    }
  }

  private spawnSite(kind: 'nest' | 'hunter'): void {
    const v = MAP.village;
    const pos = findWalkableRing(this.wsys.data, v.cx, v.cy, 26, 48, Math.random);
    if (!pos) return;
    const objs: Phaser.GameObjects.GameObject[] = [];
    objs.push(this.add.image(pos.x, pos.y - 8, 'fx_glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd23a).setScale(0.8).setAlpha(0.35).setDepth(pos.y + 1));
    if (kind === 'nest') {
      objs.push(this.add.image(pos.x, pos.y, 'fx_ring').setTint(0x8a6a3a).setScale(0.6).setDepth(pos.y - 1));
      for (let i = 0; i < 3; i++) objs.push(this.add.image(pos.x + (i - 1) * 8, pos.y - 4 + (i % 2) * 3, 'icon_raptor_egg').setDepth(pos.y + 2));
    } else {
      objs.push(this.add.image(pos.x, pos.y, 'shadow').setDepth(pos.y - 1));
      objs.push(this.add.sprite(pos.x, pos.y, 'guard', 'idle_down_0').setOrigin(0.5, 0.95).setAngle(90).setTint(0xd8a8a8).setDepth(pos.y));
    }
    objs.push(this.add.text(pos.x, pos.y - 34, '!', { fontFamily: 'Georgia, serif', fontSize: '16px', fontStyle: 'bold', color: '#ffd23a', stroke: '#120c18', strokeThickness: 4, resolution: 3 }).setOrigin(0.5, 1).setDepth(DEPTH.LABEL));
    this.sites.push({ kind, x: pos.x, y: pos.y, objs });
    this.hud.toast(kind === 'nest' ? 'Um ninho de raptor foi avistado (ponto dourado no minimapa).' : 'Um caçador ferido pede ajuda (ponto dourado no minimapa).', 'quest');
  }

  private removeSite(site: EventSite): void {
    for (const o of site.objs) o.destroy();
    const i = this.sites.indexOf(site);
    if (i >= 0) this.sites.splice(i, 1);
  }

  private useSite(site: EventSite): void {
    const st = this.st;
    if (site.kind === 'nest') {
      const left = st.inv.add('raptor_egg', 3);
      if (left > 0) this.dropNearPlayer('raptor_egg', left);
      this.hud.toast('Você pegou 3 Ovos de Raptor... e a mãe voltou furiosa!', 'bad');
      sfx.roar();
      this.cameras.main.shake(300, 0.006);
      const def = CREATURES.raptor;
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + Math.random();
        const px = site.x + Math.cos(a) * 70;
        const py = site.y + Math.sin(a) * 50;
        const e = new Enemy(this, def, this.wsys.isBlocked(px, py) ? site.x : px, this.wsys.isBlocked(px, py) ? site.y : py, { power: 1.2 });
        e.provokeNow();
        this.temp.add(e);
        this.enemies.push(e);
      }
    } else {
      const cure = ['healing_salve', 'greater_salve', 'antidote'].find((id) => st.inv.has(id));
      if (!cure) {
        this.hud.toast('Ele precisa de uma Pasta Curativa. Volte com uma.', 'bad');
        return;
      }
      st.inv.remove(cure, 1);
      const roll = Math.floor(Math.random() * 4);
      if (roll === 0) st.inv.add('amber', 2);
      else if (roll === 1) st.inv.add('dino_scale', 3);
      else if (roll === 2) st.addGold(60);
      else st.addXp(150);
      this.hud.toast('O caçador agradece e lhe dá uma recompensa. Que o fogo o guie!', 'quest');
      sfx.quest();
    }
    this.removeSite(site);
    st.events.end();
  }

  // ------------------------------------------------------------------ avisos de ataque e bandos
  /** Desenha no chão as áreas de perigo dos golpes que estão sendo preparados. */
  private drawTelegraphs(): void {
    const g = this.telGfx;
    g.clear();
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const t = e.telegraph();
      if (!t) continue;
      g.fillStyle(0xff3a2a, 0.12 + 0.36 * t.p);
      g.lineStyle(2, 0xff9a7a, 0.25 + 0.5 * t.p);
      if (t.kind === 'circle') {
        g.fillCircle(t.x, t.y, t.range);
        g.strokeCircle(t.x, t.y, t.range);
        g.strokeCircle(t.x, t.y, Math.max(4, t.range * t.p));
      } else if (t.kind === 'cone') {
        const ang = Math.atan2(t.dy, t.dx);
        const pts: Phaser.Types.Math.Vector2Like[] = [{ x: t.x, y: t.y }];
        for (let i = 0; i <= 10; i++) {
          const a = ang - 0.85 + (i / 10) * 1.7;
          pts.push({ x: t.x + Math.cos(a) * t.range, y: t.y + Math.sin(a) * t.range });
        }
        g.fillPoints(pts, true);
      } else {
        const nx = -t.dy;
        const ny = t.dx;
        const w = t.width / 2;
        const x2 = t.x + t.dx * t.range;
        const y2 = t.y + t.dy * t.range;
        g.fillPoints([
          { x: t.x + nx * w, y: t.y + ny * w }, { x: x2 + nx * w, y: y2 + ny * w },
          { x: x2 - nx * w, y: y2 - ny * w }, { x: t.x - nx * w, y: t.y - ny * w }
        ], true);
      }
    }
  }

  /** Quando um do bando entra em combate, os da mesma espécie por perto também entram. */
  private packAlert(dt: number): void {
    this.packT -= dt;
    if (this.packT > 0) return;
    this.packT = 0.4;
    for (const e of this.enemies) {
      if (!e.alive || !e.def.pack) continue;
      if (e.state !== 'chase' && e.state !== 'windup' && e.state !== 'dash') continue;
      for (const o of this.enemies) {
        if (o === e || !o.alive || o.def.id !== e.def.id) continue;
        if (o.state !== 'patrol' && o.state !== 'return') continue;
        if (Math.hypot(o.x - e.x, o.y - e.y) <= e.def.pack) o.provokeNow();
      }
    }
  }

  // ------------------------------------------------------------------ chuva de cinzas
  private startAsh(): void {
    this.ashOn = true;
    this.clearAshSprites();
    const v = this.cameras.main.worldView;
    for (let i = 0; i < 70; i++) {
      const img = this.add.image(v.x + Math.random() * v.width, v.y + Math.random() * v.height, 'fx_puff').setTint(0x8a848c).setAlpha(0.3 + Math.random() * 0.3).setScale(0.2 + Math.random() * 0.25).setDepth(DEPTH.FX + 10);
      this.ash.push({ img, vx: -10 - Math.random() * 14, vy: 30 + Math.random() * 40 });
    }
    this.lightT = 0;
  }

  private updateAsh(dt: number): void {
    const v = this.cameras.main.worldView;
    for (const f of this.ash) {
      f.img.x += f.vx * dt;
      f.img.y += f.vy * dt;
      if (f.img.y > v.bottom + 10 || f.img.x < v.x - 20) {
        f.img.x = v.x + Math.random() * (v.width + 40);
        f.img.y = v.y - 10;
      }
    }
  }

  private clearAshSprites(): void {
    for (const f of this.ash) f.img.destroy();
    this.ash = [];
  }

  private clearAsh(): void {
    this.ashOn = false;
    this.clearAshSprites();
    this.lightT = 0;
  }

  // ------------------------------------------------------------------ hordas e chefes
  /** Surge a horda em volta da aldeia; ela marcha direto para a Brasa Mãe. */
  private spawnRaid(): void {
    const v = MAP.village;
    this.raiders = [];
    let total = 0;
    for (const w of this.st.raids.composition()) {
      const def = CREATURES[w.creature];
      if (!def) continue;
      for (let i = 0; i < w.count; i++) {
        const pos = findWalkableRing(this.wsys.data, v.cx, v.cy, v.raidRing.min, v.raidRing.max, Math.random);
        if (!pos) continue;
        const e = new Enemy(this, def, pos.x, pos.y, { power: w.power ?? 1, raidTarget: this.brasaPx });
        this.enemies.push(e);
        this.raiders.push(e);
        total++;
      }
    }
    this.raidTotal = total;
    sfx.roar();
    this.cameras.main.shake(400, 0.006);
    this.hud.showBanner(this.st.raids.def().name, 'A horda chegou!');
    this.hud.toast(`${total} invasores marcham para a Brasa Mãe!`, 'bad');
  }

  private despawnRaiders(): void {
    for (const e of this.raiders) {
      const i = this.enemies.indexOf(e);
      if (i >= 0) this.enemies.splice(i, 1);
      e.destroy();
    }
    this.raiders = [];
  }

  private tickRaid(dt: number): void {
    const st = this.st;
    st.raids.tick(dt);
    if (!st.raid.active) {
      this.hud.setRaid(null);
      return;
    }
    const alive = this.raiders.filter((e) => e.alive).length;
    this.hud.setRaid({
      brasa: st.raid.brasaHp, brasaMax: st.village.brasaMax(), left: alive, total: this.raidTotal, seconds: RAID_MAX_SECONDS - st.raid.timer
    });
    if (alive === 0) {
      st.raids.finish(true);
      this.raiders = [];
    } else if (st.raid.brasaHp <= 0) {
      const loss = Math.floor(st.gold * 0.25);
      st.gold -= loss;
      this.despawnRaiders();
      st.raids.finish(false);
      if (loss > 0) this.hud.toast(`A tribo perdeu ${loss} conchas no saque.`, 'bad');
    } else if (st.raid.timer >= RAID_MAX_SECONDS) {
      this.despawnRaiders();
      st.raids.finish(true);
    }
  }

  /** Mostra a barra do chefe mais próximo que já está em combate. */
  private tickBoss(dt: number): void {
    this.bossT -= dt;
    if (this.bossT > 0) return;
    this.bossT = 0.2;
    let best: Enemy | null = null;
    let bd = 560;
    for (const e of this.enemies) {
      if (!e.isBoss || !e.alive || e.state === 'patrol') continue;
      const d = Math.hypot(e.x - this.ply.x, e.y - this.ply.y);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    this.hud.setBoss(best ? { name: best.def.name, hp: best.hp, maxHp: best.maxHp } : null);
  }

  /** Transforma toda a carne crua em carne assada (perto de uma fogueira). */
  private cook(): void {
    const inv = this.st.inv;
    const raw = inv.count('raw_meat');
    if (raw <= 0) return;
    inv.remove('raw_meat', raw);
    const left = inv.add('roasted_meat', raw);
    if (left > 0) inv.add('raw_meat', left); // o que não coube volta como carne crua
    const cooked = raw - left;
    if (cooked > 0) {
      this.hud.toast(`Cozinhou ${cooked} carne${cooked > 1 ? 's' : ''}.`, 'info');
      this.st.quests.onCook(cooked);
      sfx.heal();
      this.fx.hitSpark(this.ply.x, this.ply.y - 20, 0xff9a2a, 8);
    } else {
      this.hud.toast('Sua bolsa está cheia.', 'bad');
    }
  }

  private updatePickups(dt: number): void {
    const p = this.ply;
    this.fullMsgT = Math.max(0, this.fullMsgT - dt);
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const it = this.pickups[i];
      if (!it.update(dt)) {
        it.destroy();
        this.pickups.splice(i, 1);
        continue;
      }
      if (it.locked) {
        if (Math.hypot(it.x - p.x, it.y - p.y) > 56) it.locked = false;
        continue;
      }
      if (p.dead || Math.abs(it.x - p.x) > PICKUP_RANGE || Math.abs(it.y - p.y) > PICKUP_RANGE) continue;
      const def = ITEMS[it.itemId];
      const left = this.st.inv.add(it.itemId, it.qty);
      if (left === it.qty) {
        if (this.fullMsgT <= 0) {
          this.hud.toast('Inventário cheio!', 'bad');
          this.fullMsgT = 2.5;
        }
        continue;
      }
      const got = it.qty - left;
      this.hud.toast(`+${got} ${def.name}`, 'info');
      sfx.pickup();
      this.fx.hitSpark(it.x, it.y - 8, 0xfff2b0, 4);
      if (left > 0) {
        it.qty = left;
        continue;
      }
      const zone = it.zoneId ? this.zones.get(it.zoneId) : undefined;
      it.destroy();
      this.pickups.splice(i, 1);
      if (zone) this.time.delayedCall(zone.respawn * 1000, () => this.spawnZonePickup(zone));
    }
  }

  /** Tarefas periódicas: região, locais descobertos, minimapa, luz do dia e autosave. */
  private slowTick(dt: number): void {
    const st = this.st;
    this.villT -= dt;
    if (this.villT <= 0) {
      this.villT = 2;
      st.village.checkVillagers();
    }
    st.events.tick();
    const night = nightFactor(st.time) > 0.65 && !st.raid.active;
    for (const n of this.npcs) n.setSleeping(night && !AWAKE_AT_NIGHT.has(n.def.id));
    const tx = this.ply.x / TILE;
    const ty = this.ply.y / TILE;

    this.regionT -= dt;
    if (this.regionT <= 0) {
      this.regionT = 0.3;
      const name = this.wsys.regionAt(tx, ty);
      if (name !== this.region) {
        if (this.region !== '') this.hud.showBanner(name);
        this.region = name;
        this.hud.minimapName.textContent = name;
      }
      for (const poi of MAP.pois) {
        if (st.visited[poi.id]) continue;
        if (Math.hypot(tx - poi.x, ty - poi.y) <= poi.radius) {
          st.quests.onVisit(poi.id);
          this.hud.toast(`Local descoberto: ${poi.name}`, 'quest');
          sfx.quest();
        }
      }
    }

    this.markerT -= dt;
    if (this.markerT <= 0) {
      this.markerT = 1;
      this.refreshMarkers();
    }

    this.mapT -= dt;
    if (this.mapT <= 0 && settings.data.minimap) {
      this.mapT = 0.12;
      const dots: MapDot[] = this.npcs.map((n) => {
        const m = this.markerFor(n.def.id);
        return { x: n.def.x, y: n.def.y, color: m === 'turnin' ? '#86d96e' : m === 'offer' ? '#ffd23a' : '#d9d9e8' };
      });
      for (const e of this.raiders) if (e.alive) dots.push({ x: e.x / TILE, y: e.y / TILE, color: '#ff5a4a' });
      for (const sIt of this.sites) dots.push({ x: sIt.x / TILE, y: sIt.y / TILE, color: '#ffd23a' });
      this.minimap.draw(tx, ty, dots);
    }

    this.lightT -= dt;
    if (this.lightT <= 0) {
      this.lightT = 0.5;
      setLight(lightColor(st.time, this.ashOn));
    }

    this.autosaveT += dt;
    if (this.autosaveT >= AUTOSAVE_EVERY) {
      this.autosaveT = 0;
      if (settings.data.autosave) this.save(false);
    }
  }
}
