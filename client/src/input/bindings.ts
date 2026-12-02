import { ACTIONS, type Action } from './actions.ts';

export type Device = 'keyboardMouse' | 'gamepad';

/**
 * Привязки по устройствам.
 * keyboardMouse — KeyboardEvent.code (не зависит от раскладки) или `Mouse<N>` для кнопок мыши.
 * gamepad — индексы кнопок стандартной раскладки Gamepad API.
 */
export interface Bindings {
  keyboardMouse: Record<Action, string[]>;
  gamepad: Record<Action, number[]>;
}

export const DEFAULT_BINDINGS: Bindings = {
  keyboardMouse: {
    moveUp: ['KeyW', 'ArrowUp'],
    moveDown: ['KeyS', 'ArrowDown'],
    moveLeft: ['KeyA', 'ArrowLeft'],
    moveRight: ['KeyD', 'ArrowRight'],
    attack: ['Mouse0'],
    block: ['Mouse2'],
    roll: ['Space'],
    run: ['ShiftLeft'],
    interact: ['KeyE'],
    pause: ['Escape'],
    inventory: ['Tab', 'KeyI'],
    quick1: ['Digit1'],
    quick2: ['Digit2'],
    quick3: ['Digit3'],
    quick4: ['Digit4'],
    useQuick: ['KeyR'],
    cycleQuick: ['KeyF'],
    rune1: ['KeyQ'],
    rune2: ['KeyC'],
    // Действия окон: клавиши совпадают с игровыми, но окна и персонаж не активны одновременно.
    takeAll: ['KeyE'],
    itemMove: ['KeyM'],
    itemDrop: ['KeyX'],
    upgrade: ['KeyU'],
    journal: ['KeyJ'],
    confirm: ['Enter'],
    back: ['Escape'],
  },
  gamepad: {
    moveUp: [12],
    moveDown: [13],
    moveLeft: [14],
    moveRight: [15],
    attack: [5],
    block: [4],
    roll: [1],
    run: [6],
    interact: [0],
    pause: [9],
    inventory: [8],
    // Прямые слоты — только клавиатура; на геймпаде выбор Y и использование X.
    quick1: [],
    quick2: [],
    quick3: [],
    quick4: [],
    useQuick: [2],
    cycleQuick: [3],
    // RT и нажатие правого стика — свободны от боя и движения.
    rune1: [7],
    rune2: [11],
    takeAll: [3],
    itemMove: [5],
    itemDrop: [4],
    upgrade: [2],
    // Нажатие левого стика — свободно.
    journal: [10],
    confirm: [0],
    back: [1],
  },
};

export function cloneBindings(b: Bindings): Bindings {
  return structuredClone(b);
}

/**
 * Накладывает сохранённые привязки на дефолтные. Мусор, неизвестные действия и неверные типы игнорируются,
 * поэтому старый или битый сейв не ломает управление.
 */
export function mergeBindings(saved: unknown): Bindings {
  const result = cloneBindings(DEFAULT_BINDINGS);
  if (typeof saved !== 'object' || saved === null) return result;
  const { keyboardMouse, gamepad } = saved as Partial<Record<Device, Record<string, unknown>>>;
  for (const action of ACTIONS) {
    const keys = keyboardMouse?.[action];
    if (Array.isArray(keys) && keys.length > 0 && keys.every((k) => typeof k === 'string')) {
      result.keyboardMouse[action] = keys;
    }
    const buttons = gamepad?.[action];
    if (
      Array.isArray(buttons) &&
      buttons.length > 0 &&
      buttons.every((b) => Number.isInteger(b) && b >= 0)
    ) {
      result.gamepad[action] = buttons;
    }
  }
  return result;
}

const STORAGE_KEY = 'ex-souls.bindings.v1';

/** Хранилище может быть недоступно (приватный режим, запрет site data) — тогда работаем на дефолтах. */
export function loadBindings(storage: Pick<Storage, 'getItem'> | null): Bindings {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    return mergeBindings(raw ? JSON.parse(raw) : null);
  } catch {
    return cloneBindings(DEFAULT_BINDINGS);
  }
}

export function saveBindings(storage: Pick<Storage, 'setItem'> | null, bindings: Bindings): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(bindings));
  } catch {
    // Не сохранилось — переназначение продолжит работать до перезагрузки.
  }
}

const KEY_LABELS: Record<string, string> = {
  Mouse0: 'ЛКМ',
  Mouse1: 'СКМ',
  Mouse2: 'ПКМ',
  Space: 'Space',
  Escape: 'Esc',
  Enter: 'Enter',
  ShiftLeft: 'Shift',
  ShiftRight: 'R-Shift',
  ControlLeft: 'Ctrl',
  ControlRight: 'R-Ctrl',
  AltLeft: 'Alt',
  AltRight: 'R-Alt',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Tab: 'Tab',
  Backspace: 'Backspace',
};

/** Человекочитаемое имя клавиши: 'KeyW' → 'W', 'Digit1' → '1', 'Mouse0' → 'ЛКМ'. */
export function keyLabel(code: string): string {
  if (KEY_LABELS[code]) return KEY_LABELS[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Mouse')) return `Мышь${code.slice(5)}`;
  return code;
}
