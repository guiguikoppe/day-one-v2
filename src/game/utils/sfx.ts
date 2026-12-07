import { settings } from './settings';

/** Efeitos sonoros sintetizados com WebAudio (sem arquivos externos). */
class Sfx {
  private ctx: AudioContext | null = null;

  private ensure(): AudioContext | null {
    if (!settings.data.sound) return null;
    if (!this.ctx) {
      const w = window as any;
      const AC = w.AudioContext || w.webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC() as AudioContext;
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slideTo?: number, delay = 0): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    const v = Math.max(0.0001, vol * settings.data.volume);
    gain.gain.setValueAtTime(v, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  swing(): void { this.tone(420, 0.12, 'sawtooth', 0.12, 160); }
  hit(): void { this.tone(180, 0.1, 'square', 0.18, 70); }
  hurt(): void { this.tone(220, 0.22, 'sawtooth', 0.22, 80); }
  kill(): void { this.tone(300, 0.25, 'triangle', 0.2, 60); }
  pickup(): void { this.tone(660, 0.08, 'sine', 0.2); this.tone(990, 0.1, 'sine', 0.18, undefined, 0.07); }
  click(): void { this.tone(520, 0.05, 'square', 0.08); }
  heal(): void { this.tone(500, 0.15, 'sine', 0.2, 900); }
  quest(): void { this.tone(523, 0.12, 'triangle', 0.2); this.tone(659, 0.12, 'triangle', 0.2, undefined, 0.1); this.tone(784, 0.2, 'triangle', 0.2, undefined, 0.2); }
  shoot(): void { this.tone(300, 0.08, 'triangle', 0.14, 560); }
  build(): void { [196, 262, 330].forEach((f, i) => this.tone(f, 0.14, 'square', 0.16, undefined, i * 0.07)); this.tone(98, 0.3, 'sawtooth', 0.12, 60, 0.05); }
  horn(): void { this.tone(130, 0.7, 'sawtooth', 0.2, 98); this.tone(196, 0.7, 'triangle', 0.14, 147, 0.15); }
  craft(): void { this.tone(150, 0.07, 'square', 0.18, 90); this.tone(220, 0.06, 'square', 0.14, 130, 0.09); this.tone(660, 0.18, 'triangle', 0.14, undefined, 0.2); }
  roar(): void { this.tone(90, 0.6, 'sawtooth', 0.22, 45); this.tone(140, 0.5, 'square', 0.1, 60, 0.05); }
  levelUp(): void { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.18, 'square', 0.14, undefined, i * 0.09)); }
}

export const sfx = new Sfx();
