import Phaser from 'phaser';
import { createAnimations, generateAllTextures } from '../art/SpriteFactory';
import { GAME_H, GAME_W } from '../utils/constants';

interface Manifest {
  images?: { key: string; url: string }[];
}

/**
 * Prepara o jogo: carrega (se existirem) imagens que substituem a arte procedural,
 * descritas em public/assets/manifest.json, e gera as demais texturas por código.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    this.add.text(GAME_W / 2, GAME_H / 2, 'Carregando...', { fontFamily: 'Georgia, serif', fontSize: '22px', color: '#e9dcc0' }).setOrigin(0.5);
    this.load.json('manifest', 'assets/manifest.json');
    this.load.on('filecomplete-json-manifest', () => {
      const m = this.cache.json.get('manifest') as Manifest | undefined;
      for (const img of m?.images ?? []) this.load.image(img.key, `assets/${img.url}`);
    });
  }

  create(): void {
    try {
      generateAllTextures(this);
      createAnimations(this);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(e);
      this.add.text(GAME_W / 2, GAME_H / 2 + 40, `Erro ao gerar os gráficos:\n${msg}`, {
        fontFamily: 'monospace', fontSize: '14px', color: '#ff8080', align: 'center', wordWrap: { width: GAME_W - 80 }
      }).setOrigin(0.5, 0);
      return;
    }
    this.scene.start('Menu');
  }
}
