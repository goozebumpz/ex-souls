import type { Vector } from '../entities/movement.ts';

/** Мёртвая зона стиков. */
export const STICK_DEADZONE = 0.2;
/** Порог, после которого стик считается «нажатым» направлением (навигация по меню, смена устройства). */
export const STICK_DIGITAL_THRESHOLD = 0.5;

/** Подписи кнопок для стандартной раскладки Gamepad API (Xbox-стиль). */
const BUTTON_LABELS = [
  'A',
  'B',
  'X',
  'Y',
  'LB',
  'RB',
  'LT',
  'RT',
  'Back',
  'Start',
  'LS',
  'RS',
  'D↑',
  'D↓',
  'D←',
  'D→',
  'Home',
];

export function gamepadButtonLabel(index: number): string {
  return BUTTON_LABELS[index] ?? `Btn${index}`;
}

export interface PadSnapshot {
  buttons: boolean[];
  left: Vector;
  right: Vector;
}

export const EMPTY_PAD: PadSnapshot = { buttons: [], left: { x: 0, y: 0 }, right: { x: 0, y: 0 } };

/**
 * Радиальная мёртвая зона: внутри — ноль, снаружи — плавно от 0 до 1 без скачка на границе.
 */
export function applyDeadzone(v: Vector, deadzone = STICK_DEADZONE): Vector {
  const magnitude = Math.hypot(v.x, v.y);
  if (magnitude <= deadzone) return { x: 0, y: 0 };
  const scaled = (Math.min(magnitude, 1) - deadzone) / (1 - deadzone);
  return { x: (v.x / magnitude) * scaled, y: (v.y / magnitude) * scaled };
}

/** Снимок первого подключённого геймпада (или пустой, если его нет). */
export function readGamepad(): PadSnapshot {
  const pads =
    typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
  const pad = Array.from(pads).find((p): p is Gamepad => p?.connected === true);
  if (!pad) return EMPTY_PAD;
  const axis = (i: number) => pad.axes[i] ?? 0;
  return {
    buttons: pad.buttons.map((b) => b.pressed),
    left: applyDeadzone({ x: axis(0), y: axis(1) }),
    right: applyDeadzone({ x: axis(2), y: axis(3) }),
  };
}
