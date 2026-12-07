// Testes de lógica (sem navegador, sem Phaser). Executados por tools/verify.mjs
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export async function runLogicTests(outDir) {
  const imp = (p) => import(pathToFileURL(path.join(outDir, p)).href);
  // localStorage simulado
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => void mem.set(k, String(v)),
    removeItem: (k) => void mem.delete(k)
  };

  const { GameState } = await imp('game/systems/GameState.mjs');
  const { DialogueSystem } = await imp('game/systems/DialogueSystem.mjs');
  const { SaveSystem } = await imp('game/systems/SaveSystem.mjs');
  const { CombatSystem } = await imp('game/systems/CombatSystem.mjs');
  const { generateWorld, moveWithCollision, terrainAtTile, findWalkable } = await imp('game/systems/WorldGen.mjs');
  const { ITEMS, NPCS, QUESTS, CREATURES, MAP } = await imp('game/data/index.mjs');
  const { bus } = await imp('game/utils/events.mjs');
  const { SAVE_KEY } = await imp('game/utils/constants.mjs');

  const results = [];
  const test = (name, fn) => {
    try { fn(); results.push({ name, ok: true }); }
    catch (e) { results.push({ name, ok: false, err: e.message }); }
  };
  const eq = (a, b, msg = '') => { if (a !== b) throw new Error(`${msg} esperado ${JSON.stringify(b)}, obtido ${JSON.stringify(a)}`); };
  const truthy = (v, msg = 'esperado verdadeiro') => { if (!v) throw new Error(msg); };

  const toasts = [];
  bus.on('toast', (t) => toasts.push(t));
  const fresh = () => { const g = new GameState(); g.newGame(3200, 3328); return g; };

  test('novo jogo: espada equipada, poções no inventário, vida cheia', () => {
    const g = fresh();
    eq(g.inv.equipment.weapon, 'wooden_club');
    eq(g.inv.count('healing_salve'), 3);
    eq(g.hp, g.maxHp);
    truthy(g.attack > 10, 'ataque deveria ser > 10');
  });

  test('inventário: empilha, respeita maxStack e devolve sobra', () => {
    const g = fresh();
    eq(g.inv.add('herb', 150), 0);
    eq(g.inv.count('herb'), 150); // 99 + 51
    let full = 0;
    for (let i = 0; i < 40; i++) full += g.inv.add('stone_axe', 1);
    truthy(full > 0, 'deveria sobrar espadas quando o inventário enche');
    eq(g.inv.canAdd('stone_axe', 1), false);
  });

  test('inventário: remover, equipar (troca) e desequipar', () => {
    const g = fresh();
    g.inv.add('stone_axe', 1);
    const idx = g.inv.slots.findIndex((s) => s && s.id === 'stone_axe');
    truthy(g.inv.equip(idx));
    eq(g.inv.equipment.weapon, 'stone_axe');
    truthy(g.inv.has('wooden_club'), 'espada antiga deveria voltar ao inventário');
    truthy(g.inv.unequip('weapon'));
    eq(g.inv.equipment.weapon, null);
    eq(g.inv.remove('healing_salve', 2), true);
    eq(g.inv.count('healing_salve'), 1);
    eq(g.inv.remove('healing_salve', 5), false);
  });

  test('consumíveis: poção cura e não é gasta com vida cheia', () => {
    const g = fresh();
    const i = g.inv.slots.findIndex((s) => s && s.id === 'healing_salve');
    eq(g.inv.use(i, g), false, 'vida cheia');
    eq(g.inv.count('healing_salve'), 3);
    g.hp = 10;
    eq(g.inv.useFirst('heal', g), true);
    eq(g.hp, 60);
    eq(g.inv.count('healing_salve'), 2);
  });

  test('progressão: subir de nível dá pontos e restaura vida', () => {
    const g = fresh();
    g.hp = 5;
    g.addXp(g.xpToNext() + 10);
    eq(g.level, 2);
    eq(g.attrPoints, 3);
    eq(g.hp, g.maxHp);
    truthy(g.spendAttr('strength'));
    eq(g.attrs.strength, 6);
    eq(g.attrPoints, 2);
  });

  test('missão principal completa via diálogo (aceitar, falar, matar, entregar)', () => {
    const g = fresh();
    const d = new DialogueSystem(g);
    d.start(NPCS.ugra);
    d.choose(0); // aceitar
    eq(g.quests.status('main_firstday'), 'active');
    d.choose(0); // "Entendido" encerra
    eq(d.active, false);
    d.start(NPCS.torg); // objetivo "falar"
    d.choose(0);
    d.end();
    for (let i = 0; i < 3; i++) g.recordKill('compy');
    eq(g.quests.status('main_firstday'), 'ready');
    const xp0 = g.xp + g.level * 1000;
    d.start(NPCS.ugra);
    d.choose(0); // receber recompensa
    eq(g.quests.status('main_firstday'), 'completed');
    truthy(g.inv.has('hide_vest'), 'armadura de recompensa');
    eq(g.gold, 40);
    truthy(g.xp + g.level * 1000 > xp0, 'XP concedido');
    d.end();
  });

  test('missão dependente: Dorian só oferece após a missão da Mirella', () => {
    const g = fresh();
    const d = new DialogueSystem(g);
    d.start(NPCS.brakk);
    truthy(d.view().text.includes('Não confio'), 'bloqueado');
    d.end();
    g.quests.progress.main_firstday = { state: 'completed', counts: {} };
    d.start(NPCS.brakk);
    truthy(d.view().text.includes('raptors'), 'oferta de missão');
    d.choose(0);
    eq(g.quests.status('main_raptors'), 'active');
    d.end();
  });

  test('missão de coleta: consome itens e paga recompensa', () => {
    const g = fresh();
    g.quests.start('side_herbs');
    g.inv.add('herb', 4);
    eq(g.quests.status('side_herbs'), 'active');
    g.inv.add('herb', 3);
    eq(g.quests.status('side_herbs'), 'ready');
    g.quests.complete('side_herbs');
    eq(g.inv.count('herb'), 2, 'consumiu 5 de 7');
    eq(g.inv.count('healing_salve'), 6);
  });

  test('missão de visita: vale mesmo se o local foi visitado antes', () => {
    const g = fresh();
    g.quests.onVisit('monolitos');
    g.quests.start('side_monoliths');
    eq(g.quests.status('side_monoliths'), 'ready');
  });

  test('loja: compra falha sem ouro (failNext) e funciona com ouro', () => {
    const g = fresh();
    g.gold = 5;
    const d = new DialogueSystem(g);
    const pick = (dd, t) => { const o = dd.view().options.find((x) => x.text.includes(t)); truthy(o, `opção ausente: ${t}`); dd.choose(o.index); };
    d.start(NPCS.nema);
    d.choose(1); // "Quero ver o que você vende"
    pick(d, 'Pasta Curativa (25');
    truthy(d.view().text.includes('faltam conchas'), 'falha de compra');
    eq(g.inv.count('healing_salve'), 3);
    g.gold = 100;
    d.choose(0); // "Vou ver outra coisa" -> shop
    pick(d, 'Pasta Curativa (25');
    eq(g.inv.count('healing_salve'), 4);
    eq(g.gold, 75);
    d.end();
  });

  test('save/load: round-trip preserva o progresso', () => {
    const g = fresh();
    g.addXp(300); g.addGold(77); g.x = 1234; g.y = 4321;
    g.inv.add('stone_axe', 1);
    g.quests.start('side_herbs');
    g.recordKill('raptor');
    truthy(SaveSystem.save(g), 'save');
    const h = new GameState();
    truthy(SaveSystem.load(h), 'load');
    eq(h.level, g.level); eq(h.xp, g.xp); eq(h.gold, g.gold);
    eq(h.x, 1234); eq(h.y, 4321);
    eq(h.inv.count('stone_axe'), 1);
    eq(h.inv.equipment.weapon, 'wooden_club');
    eq(h.quests.status('side_herbs'), 'active');
    eq(h.kills.raptor, 1);
    eq(h.hp, g.hp);
  });

  test('save: versão futura e dados corrompidos são rejeitados com segurança', () => {
    mem.clear();
    mem.set(SAVE_KEY, '{not json');
    eq(SaveSystem.read(), null, 'corrompido');
    mem.set(SAVE_KEY, JSON.stringify({ version: 999, savedAt: 1, data: {} }));
    eq(SaveSystem.read(), null, 'versão futura');
    SaveSystem.delete();
    eq(SaveSystem.hasSave(), false);
  });

  test('save: itens inexistentes são descartados ao carregar', () => {
    const g = fresh();
    SaveSystem.save(g);
    const raw = JSON.parse(mem.get(SAVE_KEY));
    raw.data.inventory.slots[5] = { id: 'item_que_nao_existe', qty: 3 };
    mem.set(SAVE_KEY, JSON.stringify(raw));
    const h = new GameState();
    truthy(SaveSystem.load(h));
    eq(h.inv.slots[5], null);
  });

  test('combate: cone de ataque, dano e mitigação', () => {
    truthy(CombatSystem.inCone(0, 0, 1, 0, 40, 0, 44, 110, 8), 'alvo à frente');
    eq(CombatSystem.inCone(0, 0, 1, 0, -40, 0, 44, 110, 8), false, 'alvo atrás');
    eq(CombatSystem.inCone(0, 0, 1, 0, 100, 0, 44, 110, 8), false, 'fora do alcance');
    const g = fresh();
    const c = new CombatSystem(g, () => 0.5);
    const hit = c.rollPlayerHit();
    truthy(hit.damage >= 10 && hit.damage <= 25, 'dano plausível: ' + hit.damage);
    truthy(c.mitigate(1) >= 1, 'dano mínimo 1');
    truthy(c.cooldown() > 0.3 && c.cooldown() < 0.9, 'cooldown plausível');
  });

  test('balanceamento: compy morre em até 2 golpes; T-Rex em até 12', () => {
    const g = fresh();
    const c = new CombatSystem(g, () => 0.5);
    const d = c.rollPlayerHit().damage;
    truthy(Math.ceil(CREATURES.compy.hp / d) <= 2, 'compy');
    truthy(Math.ceil(CREATURES.trex.hp / d) <= 12, 'trex');
  });

  test('dados: referências cruzadas (drops, recompensas, NPCs, zonas) existem', () => {
    for (const c of Object.values(CREATURES)) for (const dr of c.drops) truthy(ITEMS[dr.item], `drop ${dr.item} de ${c.id}`);
    for (const q of Object.values(QUESTS)) {
      truthy(NPCS[q.giver], `giver ${q.giver}`); truthy(NPCS[q.turnIn], `turnIn ${q.turnIn}`);
      for (const it of q.rewards.items ?? []) truthy(ITEMS[it.id], `reward ${it.id}`);
      for (const o of q.objectives) {
        if (o.type === 'kill') truthy(CREATURES[o.target], `kill ${o.target}`);
        if (o.type === 'collect') truthy(ITEMS[o.target], `collect ${o.target}`);
        if (o.type === 'talk') truthy(NPCS[o.target], `talk ${o.target}`);
        if (o.type === 'visit') truthy(MAP.pois.find((p) => p.id === o.target), `visit ${o.target}`);
      }
    }
    for (const z of MAP.spawnZones) truthy(CREATURES[z.creature], `zona ${z.id}`);
    for (const z of MAP.pickupZones) truthy(ITEMS[z.item], `zona ${z.id}`);
    for (const n of Object.values(NPCS)) {
      for (const e of n.dialogue.entry) truthy(n.dialogue.nodes[e.node], `${n.id} entry ${e.node}`);
      for (const [id, node] of Object.entries(n.dialogue.nodes)) {
        if (node.next) truthy(n.dialogue.nodes[node.next], `${n.id}.${id}.next`);
        for (const o of node.options ?? []) {
          if (o.next) truthy(n.dialogue.nodes[o.next], `${n.id}.${id} opção -> ${o.next}`);
          if (o.failNext) truthy(n.dialogue.nodes[o.failNext], `${n.id}.${id} failNext`);
          for (const a of o.actions ?? []) {
            if (a.quest) truthy(QUESTS[a.quest], `ação quest ${a.quest}`);
            if (a.item) truthy(ITEMS[a.item], `ação item ${a.item}`);
          }
        }
      }
    }
  });

  test('mundo: geração determinística, spawn/NPCs/POIs alcançáveis, colisão funciona', () => {
    const w1 = generateWorld(MAP);
    const w2 = generateWorld(MAP);
    eq(Buffer.compare(Buffer.from(w1.ground), Buffer.from(w2.ground)), 0, 'determinismo');
    eq(w1.objectCount, w2.objectCount);
    const at = (x, y) => y * w1.width + x;
    truthy(w1.reach[at(MAP.spawn.x, MAP.spawn.y)], 'spawn alcançável');
    for (const n of Object.values(NPCS)) truthy(w1.reach[at(n.x, n.y)], `NPC ${n.id} alcançável`);
    for (const p of MAP.pois) truthy(w1.reach[at(p.x, p.y)], `POI ${p.id} alcançável`);
    // colisão: caminhar para oeste a partir de terra até bater em algo bloqueado
    let x = MAP.spawn.x * 32 + 16, y = MAP.spawn.y * 32 + 16, steps = 0;
    for (; steps < 6000; steps++) { const m = moveWithCollision(w1, x, y, -2, 0, 7); if (m.x === x) break; x = m.x; y = m.y; }
    truthy(steps < 6000 && steps > 0, 'deveria bater em obstáculo/oceano');
    truthy(x >= 7, 'não pode sair do mapa');
    // voar ignora obstáculos mas respeita os limites
    let fx = 100 * 32, fy = 100 * 32;
    for (let i = 0; i < 500; i++) { const m = moveWithCollision(w1, fx, fy, -50, 0, 7, true); fx = m.x; }
    eq(fx, 7, 'limite do mapa');
    const rng = () => 0.37;
    truthy(findWalkable(w1, MAP.spawn.x, MAP.spawn.y, 5, rng), 'findWalkable');
    truthy(terrainAtTile(w1, -5, -5) === 0, 'fora do mapa = água');
  });

  test('mundo: toda zona de criaturas e itens tem terreno andável alcançável', () => {
    const w = generateWorld(MAP);
    const count = (z) => {
      let c = 0;
      for (let y = Math.floor(z.y - z.radius); y <= z.y + z.radius; y++)
        for (let x = Math.floor(z.x - z.radius); x <= z.x + z.radius; x++) {
          if (Math.hypot(x - z.x, y - z.y) > z.radius) continue;
          const i = y * w.width + x;
          if (w.reach[i] && w.ground[i] !== 1 && w.ground[i] !== 9) c++;
        }
      return c;
    };
    for (const z of [...MAP.spawnZones, ...MAP.pickupZones]) truthy(count(z) >= Math.max(20, z.count * 3), `zona ${z.id} com pouco terreno: ${count(z)}`);
    const types = new Set();
    for (const list of w.chunkObjects.values()) for (const o of list) types.add(o.type);
    for (const t of ['tree_oak', 'tree_palm', 'fern', 'bones', 'big_hut', 'cave', 'monolith']) truthy(types.has(t), `objeto ausente no mundo: ${t}`);
  });

  test('fogueiras existem no mapa e estão em terreno livre/alcançável por perto', () => {
    const fires = MAP.structures.filter((s) => s.type === 'campfire');
    truthy(fires.length >= 3, 'deveria haver ao menos 3 fogueiras');
    const w = generateWorld(MAP);
    for (const f of fires) {
      let near = false;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (w.reach[(f.y + dy) * w.width + f.x + dx]) near = true;
      truthy(near, `fogueira (${f.x},${f.y}) sem acesso`);
    }
  });

  test('cozinhar: carne crua vira assada sem perder itens quando falta espaço', () => {
    const g = fresh();
    g.inv.add('raw_meat', 5);
    const raw = g.inv.count('raw_meat');
    g.inv.remove('raw_meat', raw);
    const left = g.inv.add('roasted_meat', raw);
    if (left > 0) g.inv.add('raw_meat', left);
    eq(g.inv.count('roasted_meat'), 7);
    eq(g.inv.count('raw_meat'), 0);
  });


  // =================== Capítulo 2: aldeia, defesa, ofício, hordas ===================
  const { BUILDINGS, BUILDING_LIST, RECIPES, RAIDS, NPC_LIST, EVENTS } = await imp('game/data/index.mjs');
  const { craft, checkRecipe } = await imp('game/systems/CraftingSystem.mjs');
  const { settings } = await imp('game/utils/settings.mjs');
  const { palisadeTiles, findWalkableRing } = await imp('game/systems/WorldGen.mjs');
  const { OBJECT_DEFS } = await imp('game/utils/constants.mjs');
  const { RAID_START_AT, RAID_WARN_AT } = await imp('game/systems/RaidSystem.mjs');
  const give = (g, id, n) => { eq(g.inv.add(id, n), 0, `inventário cheio ao dar ${id}`); };
  const done = (g, ...ids) => { for (const q of ids) g.quests.progress[q] = { state: 'completed', counts: {} }; };

  test('aldeia: construir exige missão, materiais e estar dentro da aldeia', () => {
    const g = fresh();
    g.inVillage = true;
    eq(g.village.check('palisade').ok, false, 'sem liberação do Torg');
    truthy(/Torg/.test(g.village.check('palisade').reason));
    g.flags.raids_enabled = true;
    truthy(/Faltam materiais/.test(g.village.check('palisade').reason), 'sem materiais');
    give(g, 'wood', 30); give(g, 'flint', 8);
    g.inVillage = false;
    truthy(/aldeia/.test(g.village.check('palisade').reason), 'fora da aldeia');
    g.inVillage = true;
    truthy(g.village.build('palisade'), 'construiu');
    eq(g.village.level('palisade'), 1);
    eq(g.inv.count('wood'), 0, 'gastou a lenha');
    eq(g.village.wallHp(), BUILDINGS.palisade.levels[0].stats.wallHp);
  });

  test('aldeia: torres exigem a paliçada; defesa e guardas somam por nível', () => {
    const g = fresh();
    g.inVillage = true;
    give(g, 'wood', 99); give(g, 'wood', 99); give(g, 'flint', 60); give(g, 'hide', 30); give(g, 'big_bone', 20);
    g.flags.raids_enabled = true;
    done(g, 'main_raid1');
    truthy(/Paliçada/.test(g.village.check('tower_n').reason), 'torre precisa da paliçada');
    truthy(g.village.build('palisade'));
    truthy(g.village.build('tower_n'));
    truthy(g.village.build('tower_n'), 'nível 2 da torre');
    truthy(g.village.build('tower_e'));
    eq(g.village.count('tower'), 2);
    eq(g.village.towers().length, 2);
    truthy(g.village.build('barracks'));
    eq(g.village.guards(), 1);
    truthy(g.village.defenseRating() > 0);
    const before = g.village.brasaMax();
    truthy(g.village.build('palisade'), 'paliçada nv2');
    truthy(g.village.brasaMax() > before, 'paliçada reforça a Brasa');
  });

  test('aldeia: missões de construção e de horda avançam e o save preserva tudo', () => {
    const g = fresh();
    g.inVillage = true;
    done(g, 'main_trex');
    g.flags.raids_enabled = true;
    g.quests.start('main_palisade');
    give(g, 'wood', 30); give(g, 'flint', 8);
    g.village.build('palisade');
    eq(g.quests.status('main_palisade'), 'ready');
    g.flags.raids_enabled = true;
    g.raidsWon = 1; g.day = 5; g.raid.nextDay = 7; g.raid.number = 2;
    SaveSystem.save(g);
    const h = new GameState();
    truthy(SaveSystem.load(h));
    eq(h.village.level('palisade'), 1); eq(h.day, 5); eq(h.raidsWon, 1); eq(h.raid.nextDay, 7); eq(h.raid.number, 2);
    truthy(h.flags.raids_enabled);
  });

  test('save: migração v1 -> v2 mantém o progresso e cria os campos novos', () => {
    const g = fresh();
    g.addXp(500); g.addGold(50);
    const snap = g.serialize();
    for (const k of ['day', 'village', 'raid', 'raidsWon']) delete snap[k];
    mem.set(SAVE_KEY, JSON.stringify({ version: 1, savedAt: 1, data: snap }));
    const file = SaveSystem.read();
    truthy(file, 'save v1 legível');
    eq(file.version, 3);
    truthy(file.data.storage && file.data.events, 'campos v3 criados');
    const h = new GameState();
    truthy(SaveSystem.load(h));
    eq(h.level, g.level); eq(h.gold, g.gold); eq(h.day, 1); eq(h.raidsWon, 0); eq(h.village.level('palisade'), 0);
  });

  test('ofício: fabricar exige oficina, materiais e consome ingredientes', () => {
    const g = fresh();
    g.inVillage = true;
    const r = RECIPES.find((x) => x.id === 'r_flint_knife');
    truthy(/Requer/.test(checkRecipe(g, r).reason), 'sem forja');
    g.village.built.forge = 1;
    truthy(/Faltam/.test(checkRecipe(g, r).reason), 'sem materiais');
    give(g, 'flint', 3); give(g, 'wood', 1);
    truthy(craft(g, 'r_flint_knife'));
    truthy(g.inv.has('flint_knife'));
    eq(g.inv.count('flint'), 0);
    const r3 = RECIPES.find((x) => x.id === 'r_rex_cleaver');
    give(g, 'trex_tooth', 3); give(g, 'obsidian', 6); give(g, 'big_bone', 4);
    eq(craft(g, r3.id), false, 'forja nível 1 não basta');
    g.village.built.forge = 3;
    truthy(craft(g, r3.id));
  });

  test('equipamento: botas e escudo equipam; bloqueio e defesa funcionam', () => {
    const g = fresh();
    give(g, 'hide_boots', 1); give(g, 'wood_shield', 1); give(g, 'trike_shield', 1); give(g, 'rex_mantle', 1);
    const slot = (id) => g.inv.slots.findIndex((s) => s && s.id === id);
    truthy(g.inv.equip(slot('hide_boots'))); truthy(g.inv.equip(slot('wood_shield'))); truthy(g.inv.equip(slot('rex_mantle')));
    eq(g.inv.equipment.boots, 'hide_boots'); eq(g.inv.equipment.shield, 'wood_shield');
    truthy(g.defense >= 3 + 1 + 2 + 14, 'defesa soma o equipamento');
    const c = new CombatSystem(g, () => 0.0);
    const hit = c.incoming(40);
    eq(hit.blocked, true, 'rng 0 sempre bloqueia');
    truthy(hit.damage < c.mitigate(40), 'bloqueio reduz o dano');
    const c2 = new CombatSystem(g, () => 0.99);
    eq(c2.incoming(40).blocked, false);
    // retornos decrescentes: dobrar a defesa não zera o dano
    truthy(c2.mitigate(60) > 20, 'armadura não anula o dano');
  });

  test('armas: funda é de arremesso; marreta gasta mais energia e empurra mais', () => {
    const g = fresh();
    const c = new CombatSystem(g);
    give(g, 'hunter_sling', 1); give(g, 'stone_maul', 1); give(g, 'flint_knife', 1);
    const eqp = (id) => g.inv.equip(g.inv.slots.findIndex((s) => s && s.id === id));
    eqp('hunter_sling'); truthy(c.weapon().ranged, 'funda é ranged');
    eqp('stone_maul'); eq(c.energyCost(), 16); truthy(c.knockback() > 300);
    const cdMaul = c.cooldown();
    eqp('flint_knife'); eq(c.energyCost(), 5);
    truthy(c.cooldown() < cdMaul, 'faca é mais rápida');
  });

  test('dificuldade: Normal é mais duro que Tranquilo; Brutal mais ainda; hordas crescem', () => {
    const { DIFFICULTIES } = { DIFFICULTIES: null };
    const g = fresh();
    g.flags.raids_enabled = true;
    const comp = (d) => { settings.data.difficulty = d; g.raid.number = 3; return g.raids.composition().reduce((a, w) => a + w.count, 0); };
    const easy = comp('easy'), normal = comp('normal'), hard = comp('hard');
    truthy(easy < normal && normal < hard, `hordas ${easy}<${normal}<${hard}`);
    g.raid.number = 0; settings.data.difficulty = 'normal';
    const n0 = g.raids.composition().reduce((a, w) => a + w.count, 0);
    g.raid.number = RAIDS.length + 3;
    truthy(g.raids.composition().reduce((a, w) => a + w.count, 0) > n0, 'hordas tardias maiores');
    settings.data.difficulty = 'normal';
    void DIFFICULTIES;
  });

  test('hordas: agendamento (aviso, chegada), recompensa e missão de horda', () => {
    const g = fresh();
    settings.data.difficulty = 'normal';
    eq(g.raids.tick(1), null, 'desativadas até o flag');
    g.flags.raids_enabled = true; g.day = 3; g.time = 0.2;
    eq(g.raids.tick(1), null); eq(g.raid.nextDay, 4, 'agenda para o dia seguinte');
    g.day = 4; g.time = RAID_WARN_AT - 0.01;
    eq(g.raids.tick(1), null, 'ainda cedo');
    g.time = RAID_WARN_AT + 0.01;
    eq(g.raids.tick(1), 'warn');
    g.time = RAID_START_AT + 0.01;
    eq(g.raids.tick(1), 'start');
    truthy(g.raid.active); truthy(g.raid.brasaHp > 0);
    g.quests.progress.main_raid1 = { state: 'active', counts: {} };
    const xp0 = g.xp + g.level * 10000, gold0 = g.gold;
    g.raids.finish(true);
    eq(g.raid.active, false); eq(g.raidsWon, 1); eq(g.raid.number, 1); eq(g.raid.nextDay, 6);
    truthy(g.gold > gold0, 'conchas de recompensa'); truthy(g.xp + g.level * 10000 > xp0, 'XP de recompensa');
    g.village.built.tower_n = 1;
    g.quests.refresh();
    eq(g.quests.status('main_raid1'), 'ready', 'torre construída + horda vencida');
    g.day = 6; g.time = 0.9; g.raids.tick(1); g.raids.tick(1);
    g.raids.finish(false);
    eq(g.raidsWon, 1, 'derrota não conta'); eq(g.raid.nextDay, 7);
  });

  test('história: toda missão pode ser iniciada e entregue por diálogo, com materiais obtíveis', () => {
    const obtainable = new Set();
    for (const c of Object.values(CREATURES)) for (const d of c.drops) obtainable.add(d.item);
    for (const z of MAP.pickupZones) obtainable.add(z.item);
    for (const q of Object.values(QUESTS)) for (const it of q.rewards.items ?? []) obtainable.add(it.id);
    for (const r of RAIDS) for (const it of r.reward.items ?? []) obtainable.add(it.id);
    if (EVENTS.some((e) => e.kind === 'nest')) obtainable.add('raptor_egg'); // vem do evento do ninho
    for (const r of RECIPES) obtainable.add(r.result);
    for (const id of Object.keys(ITEMS)) if (ITEMS[id].type === 'consumable' && ITEMS[id].value > 0) obtainable.add('__noop__');
    const actionsOf = (npc) => Object.values(npc.dialogue.nodes).flatMap((n) => (n.options ?? []).flatMap((o) => o.actions ?? []));
    for (const q of Object.values(QUESTS)) {
      truthy(actionsOf(NPCS[q.giver]).some((a) => a.type === 'startQuest' && a.quest === q.id), `${q.id}: ${q.giver} não inicia`);
      truthy(actionsOf(NPCS[q.turnIn]).some((a) => a.type === 'completeQuest' && a.quest === q.id), `${q.id}: ${q.turnIn} não entrega`);
      if (q.requires) truthy(QUESTS[q.requires], `${q.id} requer ${q.requires}`);
      for (const o of q.objectives) {
        if (o.type === 'collect') truthy(obtainable.has(o.target), `${q.id}: ${o.target} não é obtível`);
        if (o.type === 'build') truthy(BUILDINGS[o.target] || o.target === 'tower' || o.target === 'guards', `${q.id}: construção ${o.target}`);
        if (o.type === 'kill') truthy(MAP.spawnZones.some((z) => z.creature === o.target) || RAIDS.some((r) => r.waves.some((w) => w.creature === o.target)), `${q.id}: ${o.target} não aparece no mapa`);
      }
    }
    for (const b of BUILDING_LIST) for (const lv of b.levels) {
      for (const c of lv.cost) truthy(obtainable.has(c.item), `${b.id}: custo ${c.item} não obtível`);
      if (lv.requiresQuest) truthy(QUESTS[lv.requiresQuest], `${b.id}: missão ${lv.requiresQuest}`);
      if (lv.requiresBuilding) truthy(BUILDINGS[lv.requiresBuilding.id], `${b.id}: requisito ${lv.requiresBuilding.id}`);
    }
    for (const r of RECIPES) {
      truthy(ITEMS[r.result], `receita ${r.id}`);
      for (const i of r.ingredients) truthy(obtainable.has(i.item), `${r.id}: ingrediente ${i.item} não obtível`);
    }
    for (const c of Object.values(CREATURES)) {
      if (c.summon) truthy(CREATURES[c.summon.creature], `${c.id}: invocação`);
      if (c.boss) truthy(MAP.spawnZones.some((z) => z.creature === c.id), `chefe ${c.id} sem zona`);
    }
    for (const r of RAIDS) for (const w of r.waves) truthy(CREATURES[w.creature], `horda ${r.id}`);
  });

  test('itens: aparência (visual) válida para armas e armaduras novas', () => {
    const weaponKinds = ['club', 'axe', 'spear', 'staff', 'dagger', 'maul', 'sling'];
    for (const it of Object.values(ITEMS)) {
      if (it.type === 'weapon') truthy(weaponKinds.includes(it.visual), `${it.id}: visual de arma ${it.visual}`);
      if (it.type === 'armor' && it.slot !== 'accessory') truthy(/^[1-4]$/.test(it.visual ?? ''), `${it.id}: tier visual ${it.visual}`);
      if (it.slot === 'shield') truthy(it.stats?.block > 0, `${it.id}: escudo sem bloqueio`);
    }
  });

  test('mundo 2: biomas novos existem, lotes e NPCs livres, paliçada com portões e hordas surgem alcançáveis', () => {
    const w = generateWorld(MAP);
    const count = (t) => { let n = 0; for (const v of w.ground) if (v === t) n++; return n; };
    truthy(count(10) > 600, `lama ${count(10)}`); truthy(count(11) > 150, `lava ${count(11)}`); truthy(count(12) > 600, `terra seca ${count(12)}`);
    eq(w.width, 320);
    for (const plot of MAP.buildPlots) {
      const kind = BUILDINGS[plot.building].kind;
      const def = OBJECT_DEFS[kind];
      for (let y = plot.y; y < plot.y + def.h; y++) for (let x = plot.x; x < plot.x + def.w; x++) {
        truthy(!w.blocked[y * w.width + x], `lote ${plot.id} bloqueado em (${x},${y})`);
        for (const n of NPC_LIST) truthy(!(n.x === x && n.y === y), `NPC ${n.id} sobre o lote ${plot.id}`);
      }
    }
    const pal = palisadeTiles(w, MAP);
    truthy(pal.length > 40, `paliçada com ${pal.length} peças`);
    const inRing = new Set(pal.map((t) => t.ty * w.width + t.tx));
    let gates = 0;
    // cada trilha que sai da aldeia deve atravessar o anel por um portão (tile do anel livre de estacas)
    const v = MAP.village;
    for (let a = 0; a < 360; a += 2) {
      const x = Math.round(v.cx + Math.cos((a * Math.PI) / 180) * v.palisadeRadius);
      const y = Math.round(v.cy + Math.sin((a * Math.PI) / 180) * v.palisadeRadius);
      if ((w.ground[y * w.width + x] === 5 || w.ground[y * w.width + x] === 9) && !inRing.has(y * w.width + x)) gates++;
    }
    truthy(gates > 6, `portões ${gates}`);
    let ok = 0;
    for (let i = 0; i < 30; i++) { const p = findWalkableRing(w, v.cx, v.cy, v.raidRing.min, v.raidRing.max, Math.random); if (p) ok++; }
    truthy(ok >= 25, `surgimento de hordas: ${ok}/30`);
    // a paliçada completa não pode isolar o jogador: os portões ligam o interior ao exterior
    const seen = new Uint8Array(w.width * w.height); const stack = [v.cy * w.width + v.cx]; seen[stack[0]] = 1;
    const blockedWithWall = (i) => w.blocked[i] || inRing.has(i);
    while (stack.length) { const i = stack.pop(); const x = i % w.width, y = (i - x) / w.width; for (const j of [i - 1, i + 1, i - w.width, i + w.width]) { if (j < 0 || j >= seen.length || seen[j] || blockedWithWall(j)) continue; seen[j] = 1; stack.push(j); } }
    for (const poi of MAP.pois) truthy(seen[poi.y * w.width + poi.x], `${poi.id} inalcançável com a paliçada completa`);
    for (const n of NPC_LIST) truthy(seen[n.y * w.width + n.x], `NPC ${n.id} preso pela paliçada`);
  });


  // =================== Capítulo 3: depósito, status, vila viva, eventos, combate ===================
  const { bus: bus3 } = await imp('game/utils/events.mjs');
  const { STORAGE_CAPACITY } = await imp('game/systems/StorageSystem.mjs');

  test('depósito: exige construção e aldeia; guardar, retirar e contar para construir/fabricar', () => {
    const g = fresh();
    give(g, 'wood', 40);
    eq(g.storage.capacity, 0);
    eq(g.storage.deposit(g.inv.slots.findIndex((s) => s && s.id === 'wood')), 0, 'sem depósito');
    g.village.built.depot = 1; g.storage.sync();
    eq(g.storage.capacity, STORAGE_CAPACITY[1]);
    const wi = () => g.inv.slots.findIndex((s) => s && s.id === 'wood');
    g.inVillage = false;
    eq(g.storage.deposit(wi()), 0, 'fora da aldeia');
    g.inVillage = true;
    eq(g.storage.deposit(wi()), 40);
    eq(g.inv.count('wood'), 0); eq(g.storage.count('wood'), 40); eq(g.stock('wood'), 40);
    // o material guardado conta para construir
    g.flags.raids_enabled = true; give(g, 'flint', 8);
    truthy(g.village.build('palisade'), 'construiu usando o depósito');
    eq(g.storage.count('wood'), 10, 'gastou 30 do depósito');
    eq(g.storage.withdraw(g.storage.slots.findIndex((s) => s && s.id === 'wood')), 10);
    eq(g.inv.count('wood'), 10);
  });

  test('depósito: consumir usa a bolsa primeiro; guardar recursos preserva itens de missões', () => {
    const g = fresh();
    g.village.built.depot = 2; g.storage.sync(); g.inVillage = true;
    give(g, 'herb', 5); give(g, 'flint', 7); give(g, 'wood', 3);
    g.quests.start('side_herbs'); // pede ervas
    const moved = g.storage.depositResources(true);
    eq(moved, 10, 'guardou flint e wood (10), não as ervas da missão');
    eq(g.inv.count('herb'), 5); eq(g.storage.count('herb'), 0);
    g.storage.add('wood', 4);
    truthy(g.consume('wood', 5));
    eq(g.storage.count('wood'), 2, 'consumiu tudo da bolsa (0) e 5 do depósito: 7-5=2');
    eq(g.consume('wood', 99), false);
  });

  test('missão de depositar conta itens guardados', () => {
    const g = fresh();
    g.village.built.depot = 1; g.storage.sync(); g.inVillage = true;
    done(g, 'main_firstday', 'side_depot');
    g.quests.start('side_deposit');
    give(g, 'wood', 60);
    g.storage.deposit(g.inv.slots.findIndex((s) => s && s.id === 'wood'));
    eq(g.quests.status('side_deposit'), 'ready');
  });

  test('vender e descartar: só na aldeia, com preço justo e proteção de itens de missão', () => {
    const g = fresh();
    give(g, 'raw_meat', 4); give(g, 'totem_fragment_swamp', 1);
    const idx = (id) => g.inv.slots.findIndex((s) => s && s.id === id);
    g.inVillage = false;
    eq(g.sell(idx('raw_meat'), 4), false, 'fora da aldeia');
    g.inVillage = true;
    const gold0 = g.gold;
    truthy(g.sell(idx('raw_meat'), 4));
    eq(g.gold, gold0 + g.sellPrice('raw_meat') * 4);
    eq(g.inv.count('raw_meat'), 0);
    eq(g.sell(idx('totem_fragment_swamp'), 1), false, 'sem valor de venda');
    give(g, 'herb', 3); g.quests.start('side_herbs');
    eq(g.sell(idx('herb'), 3), false, 'item de missão ativa');
    eq(g.discard(idx('herb'), 3), false, 'item de missão ativa não é descartado');
    give(g, 'wood', 2);
    truthy(g.discard(idx('wood'), 2));
    eq(g.inv.count('wood'), 0);
  });

  test('inventário: organizar junta pilhas e ordena por tipo e raridade', () => {
    const g = fresh();
    g.inv.slots = new Array(24).fill(null);
    g.inv.slots[3] = { id: 'herb', qty: 10 }; g.inv.slots[9] = { id: 'herb', qty: 20 };
    g.inv.slots[5] = { id: 'bone_spear', qty: 1 }; g.inv.slots[7] = { id: 'healing_salve', qty: 2 };
    g.inv.sort();
    eq(g.inv.slots[0].id, 'bone_spear', 'armas primeiro');
    eq(g.inv.slots[1].id, 'healing_salve');
    eq(g.inv.slots[2].id, 'herb'); eq(g.inv.slots[2].qty, 30, 'pilhas unidas');
    eq(g.inv.slots[3], null);
  });

  test('status: sangramento e veneno causam dano; atordoamento passa; salva cura e tem espera', () => {
    const g = fresh();
    g.applyStatus('bleed', 2);
    const d1 = g.tickStatus(1);
    truthy(d1 > 2.5 && d1 < 3.5, `sangramento ${d1}`);
    g.applyStatus('poison', 3);
    const e0 = g.energy; g.energy = 50;
    truthy(g.tickStatus(1) > 4, 'bleed+poison'); truthy(g.energy < 50, 'veneno drena energia');
    g.applyStatus('stun', 0.5); g.tickStatus(0.6); eq(g.status.stun, 0);
    // cura: remove sangramento, espera de uso
    g.hp = 40; g.applyStatus('bleed', 5);
    truthy(g.inv.useFirst('heal', g)); eq(g.status.bleed, 0, 'salva estanca sangramento');
    truthy(g.healCd > 0);
    const hp1 = g.hp;
    eq(g.inv.useFirst('heal', g), false, 'cura em espera');
    eq(g.hp, hp1);
    g.tickStatus(g.healCd + 0.1);
    truthy(g.inv.useFirst('heal', g), 'depois da espera pode usar de novo');
    void e0;
  });

  test('aldeia: níveis (tier), moradores que se mudam e produção diária', () => {
    const g = fresh();
    eq(g.village.tier(), 1);
    let tiers = [];
    const off = bus3.on('tierUp', (t) => tiers.push(t));
    g.village.built.depot = 1; g.village.built.barracks = 1; g.village.built.forge = 1;
    const joined = g.village.checkVillagers();
    truthy(joined.includes('ayo') && joined.includes('rok') && joined.includes('dun'), `moradores: ${joined}`);
    truthy(!joined.includes('karu'), 'mercador só vem em evento');
    eq(g.village.tier(), 2, '3 construções + 3 moradores');
    g.village.built.palisade = 3; for (const t of ['tower_n', 'tower_e', 'tower_s', 'tower_w']) g.village.built[t] = 2;
    eq(g.village.tier(), 3, 'vila fortificada: 11 pontos de construção + 3 moradores');
    g.village.built.forge = 3; g.village.built.tannery = 2; g.village.built.altar = 2;
    eq(g.village.tier(), 4, 'cidadela');
    g.village.checkVillagers();
    truthy(g.flags.villager_pip, 'Pip chega no tier 2');
    g.village.onChange();
    off();
    truthy(tiers.length >= 1, 'evento tierUp');
    g.storage.sync(); g.village.built.depot = 2; g.storage.sync();
    const prod = g.village.produce(() => 0.5);
    truthy(prod.length >= 3, 'wood, herb, raw_meat...');
    truthy(g.storage.count('wood') > 0 && g.storage.count('raw_meat') > 0 && g.storage.count('flint') > 0, 'produziu no depósito');
    const before = g.storage.count('wood');
    g.village.produce(() => 0.5);
    truthy(g.storage.count('wood') > before, 'produz todo dia');
  });

  test('eventos: sorteio ao amanhecer respeita dia, recuperação, dia de horda e depósito', () => {
    const g = fresh();
    g.events.rng = () => 0.1;
    g.day = 1; eq(g.events.rollDay(), null, 'dia 1: nada elegível');
    g.day = 3;
    const ev = g.events.rollDay();
    truthy(ev, 'sorteou um evento'); eq(g.events.active, ev.id);
    eq(g.events.rollDay(), null, 'um de cada vez');
    g.playtime += ev.duration + 1; g.events.tick(); eq(g.events.active, null, 'terminou');
    truthy(!g.events.eligible().some((e) => e.id === ev.id), 'em recuperação');
    truthy(!g.events.eligible().some((e) => e.kind === 'merchant'), 'mercador exige depósito');
    g.village.built.depot = 1; g.day = 9;
    truthy(g.events.eligible().some((e) => e.kind === 'merchant'), 'com depósito o mercador pode vir');
    g.flags.raids_enabled = true; g.raid.nextDay = 9; g.events.state.active = null;
    eq(g.events.rollDay(), null, 'sem eventos em dia de horda');
    g.events.start('merchant');
    const d = new DialogueSystem(g);
    d.start(NPCS.karu); truthy(d.view().options.length > 3, 'Karu vende no evento');
  });

  test('missões novas: cozinhar, fabricar, explorar, evoluir a aldeia', () => {
    const g = fresh();
    done(g, 'main_firstday', 'main_forge');
    g.quests.start('side_cook'); for (let i = 0; i < 6; i++) g.quests.onCook(1);
    eq(g.quests.status('side_cook'), 'ready');
    g.inVillage = true; g.village.built.forge = 1;
    g.quests.start('side_craft');
    give(g, 'flint', 9); give(g, 'wood', 3);
    for (let i = 0; i < 3; i++) truthy(craft(g, 'r_flint_knife'));
    eq(g.quests.status('side_craft'), 'ready');
    done(g, 'side_monoliths'); g.quests.start('side_explore');
    for (let i = 0; i < 8; i++) g.visited['poi' + i] = true;
    g.quests.refresh();
    eq(g.quests.status('side_explore'), 'ready');
    g.quests.start('side_tier3');
    eq(g.quests.status('side_tier3'), 'active');
    g.village.built.palisade = 3; for (const t of ['tower_n', 'tower_e', 'tower_s', 'tower_w']) g.village.built[t] = 2;
    g.village.built.forge = 3; g.village.built.tannery = 2; g.village.built.depot = 1; g.village.built.altar = 1;
    g.quests.refresh();
    eq(g.quests.status('side_tier3'), 'ready');
  });

  test('combate: repertório das criaturas é válido e nenhum golpe normal mata de uma vez', () => {
    const kinds = ['bite', 'lunge', 'charge', 'sweep', 'stomp', 'swoop', 'spit'];
    const normal = (settings.data.difficulty = 'normal', 1.7);
    for (const c of Object.values(CREATURES)) {
      const all = [...(c.moves ?? []), ...(c.enragedMoves ?? [])];
      for (const m of all) {
        truthy(kinds.includes(m.kind), `${c.id}: golpe ${m.kind}`);
        if (['lunge', 'charge', 'swoop'].includes(m.kind)) truthy(m.dash > 0, `${c.id}: ${m.kind} sem dash`);
        if (['sweep', 'stomp'].includes(m.kind)) truthy(m.radius > 0, `${c.id}: ${m.kind} sem raio`);
        if (m.kind === 'spit') truthy(c.ranged, `${c.id}: spit sem ranged`);
        if (m.windup !== undefined) truthy(m.windup >= 250, `${c.id}: aviso curto demais (${m.windup}ms)`);
        const worst = c.damage * normal * (m.damage ?? 1) * (c.boss ? 1 : 1.5);
        if (!c.boss) truthy(worst < 95, `${c.id}: ${m.kind} causaria ${Math.round(worst)} de uma vez`);
      }
      if (c.behavior === 'aggressive' && !c.ranged && all.length === 0) truthy(c.attackWindup >= 250, `${c.id}: aviso curto`);
      if (c.summon) truthy(c.enrage, `${c.id}: invoca sem fúria`);
    }
    for (const id of ['galli', 'para', 'dimetro', 'carno', 'scorpion']) truthy(CREATURES[id], `criatura nova ${id}`);
    truthy(CREATURES.galli.behavior === 'skittish' && CREATURES.para.behavior === 'peaceful', 'presas fogem');
  });

  test('aldeia viva: enfeites, moradores e lotes livres, dentro da muralha e sem sobreposição', () => {
    const w = generateWorld(MAP);
    const v = MAP.village;
    const used = new Map();
    const claim = (label, def, x, y) => {
      for (let yy = y; yy < y + def.h; yy++) for (let xx = x; xx < x + def.w; xx++) {
        truthy(!w.blocked[yy * w.width + xx], `${label} sobre tile bloqueado (${xx},${yy})`);
        const k = yy * w.width + xx;
        truthy(!used.has(k), `${label} sobrepõe ${used.get(k)} em (${xx},${yy})`);
        used.set(k, label);
        truthy(Math.hypot(xx - v.cx, yy - v.cy) < v.palisadeRadius - 1.3, `${label} encosta na faixa da paliçada (${xx},${yy})`);
      }
    }
    for (const p of MAP.buildPlots) claim('lote ' + p.id, OBJECT_DEFS[BUILDINGS[p.building].kind], p.x, p.y);
    for (const d of v.decor) claim('enfeite ' + d.type + '@' + d.tier, OBJECT_DEFS[d.type], d.x, d.y);
    for (const n of NPC_LIST) {
      if (Math.hypot(n.x - v.cx, n.y - v.cy) > v.palisadeRadius + 8 || n.x < 80 || n.x > 120) continue; // só os da aldeia
      claim('NPC ' + n.id, { w: 1, h: 1 }, n.x, n.y);
    }
  });

  return results;
}
