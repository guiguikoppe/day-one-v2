# Assets

Toda a arte do jogo (tiles, objetos, personagens, criaturas, ícones e efeitos) é **gerada por código** em
`src/game/art/` na inicialização. Por isso o jogo roda sem nenhum arquivo de imagem.

Estas pastas existem para você **substituir a arte aos poucos**, sem mexer no código:

| Pasta        | Uso sugerido                                  |
|--------------|-----------------------------------------------|
| `sprites/`   | objetos, árvores, construções, ícones de itens |
| `tilesets/`  | reservado para tilesets futuros                |
| `backgrounds/` | fundos de menu / cenas                       |
| `effects/`   | efeitos de combate                             |
| `ui/`        | elementos de interface                         |
| `audio/`     | música e efeitos sonoros (hoje sintetizados)   |

## Como substituir uma textura estática

1. Coloque o PNG (ex.: `sprites/arvore.png`) nesta pasta.
2. Registre-o em `manifest.json`:

```json
{ "images": [ { "key": "obj_tree_oak", "url": "sprites/arvore.png" } ] }
```

Se a chave já existir no manifesto, a versão procedural **não** é gerada.

Chaves substituíveis: `obj_tree_oak`, `obj_tree_palm`, `obj_tree_pine`, `obj_fern`, `obj_rock`, `obj_bones`, `obj_big_hut`, `obj_small_hut`,
`obj_stone_basin`, `obj_campfire`, `obj_totem`, `obj_hide_tent`, `obj_monolith`, `obj_bone_arch`, `obj_cave`, `shadow`, `fx_slash`, `fx_spark`, `fx_puff`,
`fx_glow`, `fx_ring`, `icon_<id do item>` (ex.: `icon_iron_sword`).

Observações: o sprite é ancorado no centro-base da área que ocupa (ver `OBJECT_DEFS` em `src/game/utils/constants.ts`).
Folhas de sprites animadas (jogador, NPCs, criaturas) ainda são geradas por código; para trocá-las, edite
`src/game/art/characters.ts` e `creatures.ts` ou estenda o `BootScene` para carregar `spritesheet`.
