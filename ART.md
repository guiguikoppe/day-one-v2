# Arte procedural (v2)

Toda a arte continua sendo gerada por código (nenhum PNG é necessário). Para ver o resultado sem abrir o navegador:

```
npm run preview:art     # gera art-preview/*.png (cenas compostas + folhas de sprites)
npm run verify          # checa arte, dados e lógica
```

## O que cada módulo faz

| Arquivo | Responsabilidade |
| --- | --- |
| `art/draw.ts` | primitivas: ruído tileável, rampas de cor (sombra fria / luz quente), dithering, contorno suave, sway |
| `art/tiles.ts` | paletas (`PAL`), camada de **detalhes** de cada terreno (4 orientações), penhascos (topo/meio/base/único), pontes, quadros A/B da água |
| `art/terrainPainter.ts` | pinta um chunk: **base contínua em coordenadas do mundo** (sem grade), bordas orgânicas que copiam o terreno vizinho, espuma de costa, sombra de penhasco, trilhos de ponte |
| `art/decals.ts` | detalhes por tile (flores, cogumelos, conchas, brasas...) que quebram a repetição |
| `art/objects.ts` | árvores/plantas/estruturas com **variações** e quadros de balanço; fogueira de 4 quadros |
| `art/atlas.ts` | empacota todos os objetos numa única textura (`world_atlas`) |
| `art/characters.ts` | personagem 32x40: idle 4 / caminhada 6 / ataque 4 quadros; **equipamento e arma desenhados no sprite** (`Outfit`) |
| `art/creatures.ts` | criaturas com ciclo de 4 quadros (`fps` opcional por criatura) |
| `systems/AmbientSystem.ts` | borboletas, vaga-lumes, brasas, cinzas, folhas e pássaros |

## Como customizar

- **Cores**: edite `PAL` em `art/tiles.ts` (cada rampa vai do escuro ao claro).
- **Mais variações de um objeto**: aumente `variants` em `utils/constants.ts › OBJECT_DEFS` e ajuste o `many(n, fn)` correspondente em `buildObjectVariants()` (o `verify` avisa se não batem).
- **Novo objeto**: adicione em `OBJECT_DEFS` + um desenhista em `buildObjectVariants()`; para espalhá-lo pelo mundo, regra em `systems/WorldGen.ts` (bloco "decoração de ambiente").
- **Balanço ao vento**: `sway` (px no topo) em `OBJECT_DEFS`. **Brilho aditivo animado**: `glow`.
- **NPC**: `look` em `npcs.json` aceita `weapon` (`club|axe|spear|staff`), `cloak`, `beard`, `bag`, `bones`, `antlers`.
- **Equipamentos do jogador**: o mapeamento id → visual está em `playerOutfit()` (`art/characters.ts`). Para um item novo, adicione o desenho em `drawWeapon`/`drawTorso`/`drawHead`.
- **Substituir por PNG**: continua valendo (`public/assets/README.md`). Objetos com PNG próprio (`obj_*`) usam a imagem fornecida, sem variações/balanço.
- **Desligar ambiente**: não crie o `AmbientSystem` em `WorldScene` (uma linha).

## Notas técnicas

- O canvas de software de `tools/fake-canvas.mjs` só suporta `fillRect/drawImage/get-putImageData`; por isso a arte não usa `save/restore/scale/globalAlpha`.
- Água: cada chunk com água cria duas camadas translúcidas (quadros A e B) que fazem crossfade; a base é estática.
- A base do chunk é escrita com **um único `putImageData`** (rápido); só as bordas usam `fillRect`.
