type Handler = (...args: any[]) => void;

/** Barramento de eventos minimalista (sem dependência do Phaser). */
export class Emitter {
  private handlers = new Map<string, Set<Handler>>();

  on(event: string, fn: Handler): () => void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(fn);
    return () => this.off(event, fn);
  }

  off(event: string, fn: Handler): void {
    this.handlers.get(event)?.delete(fn);
  }

  emit(event: string, ...args: any[]): void {
    const set = this.handlers.get(event);
    if (!set) return;
    for (const fn of Array.from(set)) fn(...args);
  }
}

/**
 * Eventos usados:
 *  toast(text, kind)      - mensagem rápida na tela
 *  inventory              - inventário/equipamento mudou
 *  quests                 - estado de missões mudou
 *  xp / levelup(level)    - progressão
 *  stats                  - atributos mudaram
 *  dropItem(id, qty)      - pede ao mundo para largar um item perto do jogador
 *  healFx                 - efeito visual de cura
 *  dialogue(view)         - nó de diálogo para exibir
 *  dialogue:end           - diálogo encerrado
 */
export const bus = new Emitter();
