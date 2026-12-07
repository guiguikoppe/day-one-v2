# DAY-ONE

RPG de mundo aberto para navegador, ambientado na **Era da Pedra**: uma tribo, cavernas, fogueiras, monólitos
misteriosos e dinossauros. Feito em **TypeScript + Vite + Phaser 3** (sem React, sem servidor).
Toda a pixel art é gerada por código; combate em tempo real, missões, inventário e salvamento local.

> **Estado atual (Capítulo 3: A Vila Viva)**
> Verificado com `npm run verify` (JSON, referências cruzadas, sintaxe/imports, arte procedural e ~30 testes de lógica) e com o
> compilador `tsc` (`npm run typecheck`, sem erros). **Não testado em navegador nesta atualização**: o combate, as hordas, as
> defesas, a interface nova e o equilíbrio de dificuldade foram escritos e verificados por testes e tipos, mas ainda precisam
> de uma rodada de jogo (`npm run dev`). Se algo estranho aparecer (travamentos, números fora de equilíbrio), me envie o
> erro/print. `npm run build:vite` e `npm run dev` seguem disponíveis para desenvolvimento rápido.
> Saves antigos continuam funcionando (migração automática v1 → v2).

## Instalação e execução
1. **Node.js**: instale a versão LTS em <https://nodejs.org> (22+ recomendada; mínimo 18). Confirme com `node -v`.
2. **VS Code**: extraia o ZIP e abra a pasta (**File > Open Folder…**). Terminal: **Ctrl+`**.
3. **Dependências**: `npm install`
4. **Desenvolvimento**: `npm run dev`
5. **Google Chrome**: abra **http://localhost:5173**
6. **Produção**: `npm run build` (gera `dist/`) e `npm run preview` para testar.
7. **Vercel**: suba para o GitHub → <https://vercel.com> → *Add New > Project* → importe → *Deploy*
   (o `vercel.json` já define build, saída `dist` e fallback de rotas; ou use a CLI com `vercel`). Os caminhos são relativos.

## Controles
| Ação | Tecla (configurável nas Opções) |
|---|---|
| Mover (8 direções) | WASD ou setas |
| Atacar | Espaço ou clique esquerdo (mira no cursor) |
| Correr | Shift (gasta energia) |
| Interagir: conversar / cozinhar | E |
| Inventário / Personagem / Missões | I / C / L |
| Aldeia (construir) / Ofício (fabricar) / Depósito | V / K / B |
| Esquivar (rolagem com invulnerabilidade) | F |
| Pasta curativa / infusão de raízes | Q / R |
| Menu e pausa | Esc |

Diálogos: teclas **1–9**, clique, ou Espaço/Enter para continuar. Em celular/tablet, o jogo exibe joystick e botões táteis.

## O jogo
Você é um sobrevivente do **Primeiro Dia** da tribo da **Aldeia da Brasa**, no **Vale Primevo**.
- **Mundo** 200×200 tiles: planícies, **Selva Antiga** de samambaias e cicadáceas, **Lago Primordial**, rios com pontes, e as
  **Montanhas de Cinzas** (rocha vulcânica, basalto, cinzas com brasas). Pontos de interesse: Aldeia da Brasa, Acampamento de
  Brakk, Monólitos Ancestrais, Caverna do Pintor. Ossadas espalhadas, ciclo dia/noite de 10 min, chunks carregados sob demanda.
- **Fauna**: Compsognathus (pequeno, em bando), Velociraptor (rápido), Pteranodonte (voa), Tigre-dentes-de-sabre (forte),
  Tricerátops (defensivo: só ataca se provocado) e o **Tiranossauro Rex** (chefe das montanhas).
  IA: patrulha → perseguição → ataque com aviso vermelho → retorno ao território; drops e respawn.
- **Tribo**: Ugra (anciã), Torg (vigia), Nema (curandeira e comerciante, paga-se em **conchas**), Brakk (caçador), Oru (pintor de cavernas).
- **5 missões**: *O Primeiro Dia*, *Ervas para Nema*, *Garras na Selva*, *Sussurros dos Monólitos* e a final, *O Rei da Montanha*.
- **Sobrevivência**: leve **carne crua** a uma **fogueira** e pressione E para cozinhar (vira carne assada, que cura).
  Ficar perto do fogo regenera vida mais rápido.
- **Equipamento**: clava, machado de pedra, lança de osso, colete de couro cru, elmo de crânio, amuleto de dente.
- **Interface**: HUD, minimapa, rastreador de missões, banner de região, menus em abas, tela inicial com vulcão e pteranodontes.
- **Salvamento** em `localStorage` (versionado, com backup), autosave a cada 45 s, ao subir de nível e ao concluir missões.

## Capítulo 2: a Aldeia Cresce
**História.** Depois de derrubar o Rei Tirano, a tribo descobre que a *Noite Sem Fim* (a erupção que destruiu a terra natal)
ainda a persegue: o vulcão desperta e as feras descem em hordas. Cinco atos principais, 14 missões novas, 3 novos NPCs
(**Kaia**, capitã da guarda; **Tuk**, artesão; **Zul**, xamã do pântano) e um final: o **Rex Alfa**, na Caldeira do Vulcão.

| Ato | Missões principais | O que desbloqueia |
|---|---|---|
| I | O Primeiro Dia → Garras na Selva → O Rei da Montanha | Mundo inicial |
| II | Muros de Madeira → A Noite do Rugido → O Fogo do Artesão | Paliçada, torres, forja, ofício |
| III | Febre do Pântano → O Gigante do Pântano | Pântano Podre, Espinossauro (chefe) |
| IV | O Ossuário dos Gigantes → O Ritual da Brasa | Planície Ossária, Anquilossauro Ancião (chefe), Altar |
| V | O Coração da Montanha | Caldeira do Vulcão, Rex Alfa (chefe final) |

**Aldeia e defesa** (tecla **V**, dentro da aldeia): construa e melhore com lenha, sílex, couro, ossos, escamas, obsidiana…
- **Paliçada** (3 níveis): anel de estacas com portões nas trilhas; os invasores precisam quebrá-las (reparadas ao amanhecer).
- **4 Torres de vigia** (3 níveis): atiram lanças sozinhas em inimigos hostis.
- **Cabana dos Guardas** (3 níveis): cada nível recruta um guarda aliado.
- **Forja, Curtume e Altar da Brasa**: oficinas (tecla **K**, ou aperte E ao lado delas) que fabricam armas, armaduras e amuletos.
- **Hordas**: depois que o Torg libera a paliçada, a cada 2 dias ao anoitecer uma horda marcha para a **Brasa Mãe**. Se a Brasa
  se apagar, a tribo perde parte das conchas. Vencer dá XP, conchas e materiais. Hordas crescem a cada ataque.

**Equipamento.** Seis slots: arma, escudo, cabeça, corpo, pés e acessório; 4 tiers de armadura (couro → ossos → escamas → manto
de Rex), escudos com chance de bloqueio e armas com estilos próprios: faca (rápida), clava, machado, lança, **marreta** (lenta,
empurra muito), **funda** (à distância). Tudo aparece no personagem.

**Mundo maior e mais difícil.** 320×320 tiles (2,5× maior), 3 biomas novos (**Pântano** de lama, **Planície Ossária** de terra
seca, **Caldeira** com rios de lava), 3 criaturas novas (Dilofossauro que **cospe veneno**, Anquilossauro, Espinossauro),
**chefes** com barra de vida, fúria abaixo de 50% e invocação de aliados, e criaturas **Alfa** (elites). Regiões distantes
têm "poder" crescente; à noite os inimigos percebem você de mais longe. A defesa tem retornos decrescentes.
**Dificuldade** em *Opções*: Tranquilo, **Normal** (mais duro que antes) e Brutal; vale ao iniciar ou continuar o jogo.

## Capítulo 3: a Vila Viva
**Inventário e Depósito.** Corrigido um bug: itens largados eram recolhidos de volta na hora (agora ficam travados até você se afastar).
Novo **Depósito da Tribo** (Torg o oferece depois de "O Primeiro Dia"; 3 níveis: 40/80/140 espaços). O que está no depósito
**conta sozinho** para construir e fabricar. Ao entrar na aldeia os recursos são guardados automaticamente (liga/desliga em
Opções; itens de missões ativas ficam na bolsa). Na bolsa: **Organizar**, **Vender** para a tribo (dentro da aldeia),
**Descartar** (com confirmação para itens valiosos), **Guardar** e **Shift+clique** para guardar rápido.

**Combate mais difícil e com habilidade.** Cada criatura tem um repertório de golpes com **aviso vermelho no chão**: bote
(raptor, dente-de-sabre), investida em linha reta (tricerátops, carnotauro; se bater na parede ficam atordoados), varrida de cauda
(anquilossauro), pisão em área (T-Rex), mergulho (pteranodonte) e cuspe venenoso (dilofossauro). Bandos se alertam e **cercam pelos
lados**. Novos **status**: sangramento, veneno e atordoamento (pastas curativas e antídotos curam). Você ganhou a **esquiva** (F).
Curas têm **tempo de espera** e a regeneração natural é lenta. Vida e dano dos inimigos subiram (Normal ≈ 1,6× / 1,7×).

**Vila que evolui.** A aldeia tem nível (Acampamento → Aldeia → Vila Fortificada → Cidadela) conforme você constrói e traz
moradores; a cada nível surgem casas e fogueiras. **Moradores** se mudam quando você constrói (Ayo, Rok, Dun, Pip) e **produzem
recursos todo amanhecer** direto no depósito. À noite os moradores dormem (a guarda fica de vigia). Os NPCs comentam o estado da vila.

**Eventos aleatórios** (sorteados ao amanhecer, nunca em dia de horda): **Migração de Gigantes** (manada de parassaurolofos),
**Mercador Karu** (loja de itens raros), **Chuva de Cinzas** (inimigos mais atentos), **Ninho de Ovos** (ovos valiosos, mas a mãe
volta furiosa) e **Caçador Ferido** (leve uma pasta curativa). Os locais aparecem como pontos dourados no minimapa.

**Novos animais**: Gallimimus e Parassaurolofo (presas que fogem), Dimetrodonte, Carnotauro e Escorpião Gigante (veneno).
**Missões de tipos novos**: cozinhar, fabricar, guardar no depósito, explorar o vale e evoluir a aldeia, mais caçadas de eventos.

## Estrutura
```
src/
  main.ts  style.css
  game/
    config.ts                 configuração do Phaser
    scenes/   Boot · Menu · World
    entities/ Player · Enemy · NPC · Pickup
    systems/  StorageSystem · EventSystem · Conditions · GameState · InventorySystem · QuestSystem · DialogueSystem · CombatSystem · Balance
              VillageSystem · CraftingSystem · RaidSystem (aldeia, ofício e hordas, sem Phaser)
              SaveSystem · WorldGen (terreno) · WorldSystem (chunks) · FxSystem
    ui/       HUD · Minimap · DialogueUI · GameMenu · InventoryUI · CharacterUI · QuestUI · SettingsUI · MainMenuUI
    data/     items · creatures · npcs · quests · maps · buildings · recipes · raids · events (.json) + types.ts + index.ts
    art/      geradores procedurais de pixel art (tiles, objetos, personagens, dinossauros, ícones)
    utils/    constants · helpers · events · input · settings · sfx
public/assets/  manifest.json + pastas para substituir a arte (veja public/assets/README.md)
tools/          verify.mjs, preview.mjs (npm run preview:art), testes de lógica e canvas de software
ART.md          guia da arte procedural (terreno, objetos, personagens, criaturas, ambiente)
```
`systems/` (exceto `WorldSystem` e `FxSystem`) é **independente do Phaser**: testável em Node e reutilizável num servidor futuro.

## Como expandir (sem mexer no código)
- **Item**: `data/items.json` (o campo `icon` escolhe o desenho; ícone desconhecido vira um cubo colorido).
- **Criatura**: `data/creatures.json` + uma zona em `maps.json › spawnZones`. Sem arte própria usa o desenho do Compsognathus;
  para arte nova, registre um desenhista em `art/creatures.ts › CREATURE_ART` (4 quadros; `fps` opcional).
- **Construção / receita / horda**: `data/buildings.json` (níveis, custos, requisitos), `data/recipes.json`, `data/raids.json`.
- **NPC / diálogo**: `data/npcs.json` (aparência, posição em tiles, árvore de diálogo com `entry`, `nodes`, `when`, `actions`).
- **Missão**: `data/quests.json` (`kill`, `collect`, `talk`, `visit`; `requires` encadeia missões).
- **Áreas**: `data/maps.json` (influências de relevo/umidade, regiões, POIs, estruturas, rios, estradas, zonas). Mude `seed` para outro vale.
- **Arma**: item com `slot: "weapon"` e `weapon: { range, arc, cooldown }`.

## Preparado para o futuro
`GameState.serialize()/deserialize()` produz um snapshot JSON puro: trocar `SaveSystem` por uma API habilita contas e banco de
dados. Os eventos passam por `utils/events.ts`, ponto natural para multiplayer. O mundo é determinístico a partir de `maps.json`.

## Limitações conhecidas
- Sem interiores nem música (só efeitos sintetizados); sem gamepad/toque.
- Inimigos perseguem em linha reta com deslizamento (sem pathfinding) e podem prender atrás de obstáculos até o "leash" trazê-los de volta.
- A água ainda não é animada e não há interiores; gamepad permanece sem suporte.
- Saves do protótipo anterior ("WORLD RPG") não são reaproveitados: o Day-One usa outra chave de armazenamento.
