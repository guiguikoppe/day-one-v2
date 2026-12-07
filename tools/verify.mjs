// npm run verify  —  verificações estáticas e testes de lógica (não substitui `npm run build`).
// Requer Node >= 22.13 (usa module.stripTypeScriptTypes). Não precisa de npm install.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { transpileAll, walk } from './transpile.mjs';
import { runLogicTests } from './logic-tests.mjs';
import { installFakeDom, FakeCanvas, toPNG } from './fake-canvas.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let failures = 0;
const ok = (m) => console.log('  \x1b[32m✔\x1b[0m ' + m);
const bad = (m) => { failures++; console.log('  \x1b[31m✘\x1b[0m ' + m); };
const section = (t) => console.log('\n' + t);

// 1) JSON
section('1. Arquivos JSON');
const jsonFiles = walk(path.join(root, 'src'), '.json').concat(walk(path.join(root, 'public'), '.json'), [path.join(root, 'package.json'), path.join(root, 'tsconfig.json'), path.join(root, 'vercel.json')]);
for (const f of jsonFiles) {
  try { JSON.parse(fs.readFileSync(f, 'utf8')); ok(path.relative(root, f)); } catch (e) { bad(`${path.relative(root, f)}: ${e.message}`); }
}

// 2) Assets referenciados no manifesto
section('2. Assets');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'public/assets/manifest.json'), 'utf8'));
for (const img of manifest.images ?? []) {
  const p = path.join(root, 'public/assets', img.url);
  fs.existsSync(p) ? ok(`${img.key} -> ${img.url}`) : bad(`arquivo ausente: ${img.url}`);
}
if (!(manifest.images ?? []).length) ok('manifest.json sem substituições (arte procedural)');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
for (const id of ['game', 'light', 'ui']) html.includes(`id="${id}"`) ? ok(`index.html tem #${id}`) : bad(`index.html sem #${id}`);
fs.existsSync(path.join(root, 'src/main.ts')) ? ok('src/main.ts existe') : bad('src/main.ts ausente');

// 3) Sintaxe e imports
section('3. Sintaxe TypeScript e imports relativos');
const { errors, outDir, unsupported } = transpileAll(root);
if (unsupported) { console.log('  ! ' + errors[0] + ' Pulando as etapas 3-5.'); process.exit(failures ? 1 : 0); }
errors.length ? errors.forEach(bad) : ok(`${walk(path.join(root, 'src'), '.ts').length} arquivos .ts sem erros de sintaxe e com imports resolvidos`);

// 4) Arte procedural (teste de fumaça com canvas de software)
section('4. Arte procedural');
try {
  installFakeDom();
  const imp = (p) => import(pathToFileURL(path.join(outDir, p)).href);
  const { buildTiles } = await imp('game/art/tiles.mjs');
  const { buildObjects, buildFire, buildObjectVariants } = await imp('game/art/objects.mjs');
  const { buildWaterFrames } = await imp('game/art/tiles.mjs');
  const { OBJECT_DEFS } = await imp('game/utils/constants.mjs');
  const { buildCharacterSheet, PLAYER_LOOK } = await imp('game/art/characters.mjs');
  const { CREATURE_ART, buildCreatureSheet } = await imp('game/art/creatures.mjs');
  const { buildIcon } = await imp('game/art/icons.mjs');
  const { ITEMS, CREATURES } = await imp('game/data/index.mjs');
  const tiles = buildTiles(); ok(`${tiles.flat().length} tiles gerados`);
  const objs = buildObjects(); buildFire(); ok(`${Object.keys(objs).length} objetos gerados`);
  const variants = buildObjectVariants();
  for (const [type, d] of Object.entries(OBJECT_DEFS)) {
    const n = variants[d.tex]?.length ?? 0;
    if (n !== (d.variants ?? 1)) bad(`objeto ${type}: ${n} variações desenhadas, constants.ts declara ${d.variants ?? 1}`);
  }
  ok('variações de arte conferem com OBJECT_DEFS');
  const wf = buildWaterFrames();
  if (wf[0].length !== tiles[0].length || wf[1].length !== tiles[1].length) bad('quadros de água não batem com os tiles de água');
  else ok('quadros alternativos de água batem com os tiles');
  for (const [k, d] of Object.entries(OBJECT_DEFS)) if (!objs[d.tex]) bad(`OBJECT_DEFS.${k} usa textura inexistente ${d.tex}`);
  buildCharacterSheet(PLAYER_LOOK); ok('folha do jogador gerada');
  for (const c of Object.values(CREATURES)) if (!CREATURE_ART[c.sprite]) bad(`criatura ${c.id} sem arte "${c.sprite}" (usará o slime)`);
  for (const k of Object.keys(CREATURE_ART)) buildCreatureSheet(CREATURE_ART[k]);
  ok(`${Object.keys(CREATURE_ART).length} criaturas desenhadas`);
  for (const it of Object.values(ITEMS)) buildIcon(it.icon, it.color);
  ok(`${Object.keys(ITEMS).length} ícones de itens`);
  // pré-visualização
  const sheet = new FakeCanvas(); sheet.width = 640; sheet.height = 220;
  const ctx = sheet.getContext('2d'); ctx.fillStyle = '#2a3140'; ctx.fillRect(0, 0, 640, 220);
  let x = 6; for (const key of ['obj_tree_palm', 'obj_big_hut', 'obj_small_hut', 'obj_cave']) { const c = objs[key]; ctx.drawImage(c, 0, 0, c.width, c.height, x, 6, c.width * 2, c.height * 2); x += c.width * 2 + 8; }
  x = 6; for (const k of Object.keys(CREATURE_ART)) { const c = buildCreatureSheet(CREATURE_ART[k]); ctx.drawImage(c, 0, 0, c.width, c.height, x, 150, c.width * 2, c.height * 2); x += c.width * 2 + 8; }
  fs.writeFileSync(path.join(root, '.tmp-verify/art-preview.png'), toPNG(sheet));
  ok('pré-visualização: .tmp-verify/art-preview.png');
} catch (e) { bad('falha ao gerar arte: ' + e.message); }

// 5) Lógica
section('5. Testes de lógica');
try {
  const res = await runLogicTests(outDir);
  for (const r of res) r.ok ? ok(r.name) : bad(`${r.name}\n      ${r.err}`);
} catch (e) { bad('erro ao executar testes: ' + e.stack); }

console.log(failures ? `\n\x1b[31m${failures} falha(s).\x1b[0m` : '\n\x1b[32mTudo certo.\x1b[0m Agora rode `npm run build` para a checagem de tipos completa.');
process.exit(failures ? 1 : 0);
