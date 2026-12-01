import { movementVector, type Vector } from '../entities/movement.ts';
import type { Action } from './actions.ts';
import {
  type Bindings,
  cloneBindings,
  DEFAULT_BINDINGS,
  type Device,
  keyLabel,
  loadBindings,
  saveBindings,
} from './bindings.ts';
import {
  EMPTY_PAD,
  gamepadButtonLabel,
  type PadSnapshot,
  readGamepad,
  STICK_DIGITAL_THRESHOLD,
} from './gamepad.ts';
import { resolveActions } from './resolve.ts';

export type CaptureResult =
  | { device: 'keyboardMouse'; code: string }
  | { device: 'gamepad'; button: number };

/** Сколько пикселей должна пройти мышь, чтобы активным устройством снова стали клавиатура и мышь. */
const MOUSE_SWITCH_DISTANCE = 8;

function safeStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Единый слой ввода для всей игры: клавиатура и мышь (DOM-события) + геймпад (опрос Gamepad API).
 * Не зависит от сцен Phaser. update() вызывается раз в кадр до логики сцен.
 */
export class InputController {
  private bindings: Bindings = loadBindings(safeStorage());
  private readonly keysDown = new Set<string>();
  /** Нажаты и отпущены между кадрами: без этого быстрый тап мог бы потеряться. */
  private readonly tapped = new Set<string>();
  /** Клавиши, захваченные при переназначении: не дают действий, пока их не отпустят. */
  private readonly suppressedKeys = new Set<string>();
  private readonly suppressedButtons = new Set<number>();
  private current = new Set<Action>();
  private previous = new Set<Action>();
  /** Нажатия, уже обработанные в этом кадре (см. consume). */
  private readonly consumed = new Set<Action>();
  private pad: PadSnapshot = EMPTY_PAD;
  private device: Device = 'keyboardMouse';
  private readonly deviceListeners = new Set<(device: Device) => void>();
  private capture: ((result: CaptureResult) => void) | null = null;
  private lastMouse: Vector | null = null;

  /** Подключает DOM-слушатели. `surface` — элемент с игрой: на нём глушится контекстное меню (ПКМ — блок). */
  attach(surface: HTMLElement): void {
    window.addEventListener('keydown', (e) => {
      // Привязанные клавиши не должны делать браузерное (Tab — фокус, Space/стрелки — прокрутка).
      // Сочетания с Ctrl/Cmd/Alt не трогаем, чтобы не ломать горячие клавиши браузера.
      if (!e.ctrlKey && !e.metaKey && !e.altKey && this.isBound(e.code)) e.preventDefault();
      this.press(e.code, e.repeat);
    });
    window.addEventListener('keyup', (e) => this.release(e.code));
    window.addEventListener('mousedown', (e) => this.press(`Mouse${e.button}`, false));
    window.addEventListener('mouseup', (e) => this.release(`Mouse${e.button}`));
    window.addEventListener('mousemove', (e) => this.onMouseMove(e.clientX, e.clientY));
    window.addEventListener('blur', () => this.keysDown.clear());
    surface.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  update(): void {
    this.pad = readGamepad();
    if (this.gamepadHasActivity()) this.setDevice('gamepad');

    for (const button of this.suppressedButtons) {
      if (!this.pad.buttons[button]) this.suppressedButtons.delete(button);
    }
    if (this.capture) {
      const button = this.pad.buttons.findIndex(
        (pressed, i) => pressed && !this.suppressedButtons.has(i),
      );
      if (button !== -1) {
        this.suppressedButtons.add(button);
        this.finishCapture({ device: 'gamepad', button });
      }
    }

    const keys = new Set([...this.keysDown, ...this.tapped]);
    this.tapped.clear();
    for (const code of this.suppressedKeys) keys.delete(code);
    const buttons = this.pad.buttons.map((pressed, i) => pressed && !this.suppressedButtons.has(i));

    this.previous = this.current;
    this.current = resolveActions(this.bindings, { keys, buttons, leftStick: this.pad.left });
    this.consumed.clear();
  }

  isDown(action: Action): boolean {
    return this.current.has(action);
  }

  justPressed(action: Action): boolean {
    return this.current.has(action) && !this.previous.has(action) && !this.consumed.has(action);
  }

  /**
   * Помечает нажатие обработанным: до конца кадра justPressed для этих действий вернёт false.
   * Нужно, когда несколько сцен слушают одну клавишу (Phaser обновляет сцены сверху вниз):
   * например, окно закрылось по Esc — сцена под ним не должна в том же кадре уйти в меню.
   */
  consume(...actions: Action[]): void {
    for (const action of actions) this.consumed.add(action);
  }

  justReleased(action: Action): boolean {
    return !this.current.has(action) && this.previous.has(action);
  }

  /** Направление движения, длина 0…1. Стик аналоговый, клавиши и крестовина — всегда полная скорость. */
  move(): Vector {
    const stick = this.pad.left;
    if (stick.x !== 0 || stick.y !== 0) return stick;
    return movementVector({
      up: this.isDown('moveUp'),
      down: this.isDown('moveDown'),
      left: this.isDown('moveLeft'),
      right: this.isDown('moveRight'),
    });
  }

  /** Направление прицела с правого стика или null (тогда бьём по направлению движения/курсора — T-104). */
  aimStick(): Vector | null {
    const { x, y } = this.pad.right;
    return x === 0 && y === 0 ? null : { x, y };
  }

  get activeDevice(): Device {
    return this.device;
  }

  /** Подписка на смену активного устройства. Возвращает функцию отписки. */
  onDeviceChange(listener: (device: Device) => void): () => void {
    this.deviceListeners.add(listener);
    return () => this.deviceListeners.delete(listener);
  }

  /** Подпись первой привязки действия для активного устройства — для подсказок. */
  label(action: Action, device: Device = this.device): string {
    return this.labels(action, device)[0] ?? '—';
  }

  labels(action: Action, device: Device): string[] {
    return device === 'gamepad'
      ? this.bindings.gamepad[action].map(gamepadButtonLabel)
      : this.bindings.keyboardMouse[action].map(keyLabel);
  }

  /** Ждёт следующую клавишу, кнопку мыши или геймпада. Escape не захватывается — он отменяет. */
  captureNext(onCaptured: (result: CaptureResult) => void): void {
    this.capture = onCaptured;
  }

  cancelCapture(): void {
    this.capture = null;
  }

  get isCapturing(): boolean {
    return this.capture !== null;
  }

  rebind(action: Action, result: CaptureResult): void {
    if (result.device === 'gamepad') {
      this.bindings.gamepad[action] = [result.button];
    } else {
      this.bindings.keyboardMouse[action] = [result.code];
    }
    saveBindings(safeStorage(), this.bindings);
  }

  resetBindings(): void {
    this.bindings = cloneBindings(DEFAULT_BINDINGS);
    saveBindings(safeStorage(), this.bindings);
  }

  private press(code: string, repeat: boolean): void {
    this.setDevice('keyboardMouse');
    if (repeat) return;
    if (this.capture && code !== 'Escape') {
      this.suppressedKeys.add(code);
      this.finishCapture({ device: 'keyboardMouse', code });
      return;
    }
    this.keysDown.add(code);
    this.tapped.add(code);
  }

  private isBound(code: string): boolean {
    return Object.values(this.bindings.keyboardMouse).some((codes) => codes.includes(code));
  }

  private release(code: string): void {
    this.keysDown.delete(code);
    this.suppressedKeys.delete(code);
  }

  private onMouseMove(x: number, y: number): void {
    const last = this.lastMouse;
    this.lastMouse = { x, y };
    if (last && Math.hypot(x - last.x, y - last.y) >= MOUSE_SWITCH_DISTANCE) {
      this.setDevice('keyboardMouse');
    }
  }

  private finishCapture(result: CaptureResult): void {
    const done = this.capture;
    this.capture = null;
    done?.(result);
  }

  private gamepadHasActivity(): boolean {
    const t = STICK_DIGITAL_THRESHOLD;
    const { left, right, buttons } = this.pad;
    return (
      buttons.some(Boolean) || Math.hypot(left.x, left.y) > t || Math.hypot(right.x, right.y) > t
    );
  }

  private setDevice(device: Device): void {
    if (device === this.device) return;
    this.device = device;
    for (const listener of this.deviceListeners) listener(device);
  }
}
