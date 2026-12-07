import { settings } from './settings';
import type { ActionId } from './settings';

const BLOCK_DEFAULT = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab']);

/**
 * Gerenciador de teclado global (independente do Phaser) para permitir
 * teclas configuráveis e capturar entradas de forma simples.
 */
class InputManager {
  private down = new Set<string>();
  private pressed = new Set<string>();
  /** Se definido, a próxima tecla pressionada é enviada para cá (usado para remapear teclas). */
  capture: ((code: string) => void) | null = null;
  private touchAxisValue = { x: 0, y: 0 };
  private touchDown = new Set<ActionId>();
  private touchPressed = new Set<ActionId>();

  constructor() {
    window.addEventListener('keydown', (e) => {
      if (this.capture) {
        e.preventDefault();
        const cb = this.capture;
        this.capture = null;
        cb(e.code);
        return;
      }
      if (BLOCK_DEFAULT.has(e.code)) e.preventDefault();
      if (!this.down.has(e.code)) this.pressed.add(e.code);
      this.down.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.down.clear());
    if (typeof document !== 'undefined') this.setupTouchControls();
  }

  private setupTouchControls(): void {
    const root = document.getElementById('ui');
    if (!root) return;

    const controls = document.createElement('div');
    controls.id = 'touch-controls';

    const joystick = document.createElement('div');
    joystick.className = 'touch-stick';
    const knob = document.createElement('div');
    knob.className = 'touch-stick-knob';
    joystick.appendChild(knob);

    let joystickPointer: number | null = null;
    const updateStick = (p: PointerEvent) => {
      const rect = joystick.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = p.clientX - cx;
      const dy = p.clientY - cy;
      const max = rect.width * 0.34;
      const len = Math.hypot(dx, dy);
      const scale = len > max ? max / len : 1;
      const sx = dx * scale;
      const sy = dy * scale;
      knob.style.transform = `translate(${sx}px, ${sy}px)`;
      this.touchAxisValue = { x: sx / max, y: sy / max };
    };
    const resetStick = () => {
      joystickPointer = null;
      knob.style.transform = 'translate(0, 0)';
      this.touchAxisValue = { x: 0, y: 0 };
    };
    joystick.addEventListener('pointerdown', (e) => {
      joystickPointer = e.pointerId;
      joystick.setPointerCapture(e.pointerId);
      updateStick(e);
    });
    joystick.addEventListener('pointermove', (e) => { if (e.pointerId === joystickPointer) updateStick(e); });
    joystick.addEventListener('pointerup', (e) => { if (e.pointerId === joystickPointer) resetStick(); });
    joystick.addEventListener('pointercancel', resetStick);

    const buttons = document.createElement('div');
    buttons.className = 'touch-buttons';
    const addButton = (label: string, action: ActionId, className = '') => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `touch-button ${className}`;
      button.textContent = label;
      button.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        button.setPointerCapture(e.pointerId);
        if (!this.touchDown.has(action)) this.touchPressed.add(action);
        this.touchDown.add(action);
      });
      button.addEventListener('pointerup', () => this.touchDown.delete(action));
      button.addEventListener('pointercancel', () => this.touchDown.delete(action));
      buttons.appendChild(button);
    };
    addButton('ATK', 'attack', 'touch-attack');
    addButton('E', 'interact', 'touch-interact');
    addButton('CORRER', 'sprint', 'touch-sprint');

    controls.appendChild(joystick);
    controls.appendChild(buttons);
    root.appendChild(controls);
  }

  isDown(code: string): boolean {
    if (code === 'ShiftLeft' || code === 'ShiftRight') return this.down.has('ShiftLeft') || this.down.has('ShiftRight');
    return this.down.has(code);
  }

  wasPressed(code: string): boolean {
    if (code === 'ShiftLeft' || code === 'ShiftRight') return this.pressed.has('ShiftLeft') || this.pressed.has('ShiftRight');
    return this.pressed.has(code);
  }

  action(id: ActionId): boolean {
    return this.isDown(settings.data.keys[id]) || this.touchDown.has(id);
  }

  actionPressed(id: ActionId): boolean {
    return this.wasPressed(settings.data.keys[id]) || this.touchPressed.has(id);
  }

  /** Eixo de movimento (WASD ou setas). */
  axis(): { x: number; y: number } {
    let x = 0;
    let y = 0;
    if (this.isDown('KeyA') || this.isDown('ArrowLeft')) x -= 1;
    if (this.isDown('KeyD') || this.isDown('ArrowRight')) x += 1;
    if (this.isDown('KeyW') || this.isDown('ArrowUp')) y -= 1;
    if (this.isDown('KeyS') || this.isDown('ArrowDown')) y += 1;
    if (Math.abs(this.touchAxisValue.x) > 0.1 || Math.abs(this.touchAxisValue.y) > 0.1) {
      x = this.touchAxisValue.x;
      y = this.touchAxisValue.y;
    }
    return { x, y };
  }

  /** Limpa as teclas "pressionadas neste quadro". Chamar no fim de cada update. */
  endFrame(): void {
    this.pressed.clear();
    this.touchPressed.clear();
  }
}

export const input = new InputManager();
