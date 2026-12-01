import type { Vector } from '../entities/movement.ts';
import { ACTIONS, type Action } from './actions.ts';
import type { Bindings } from './bindings.ts';
import { STICK_DIGITAL_THRESHOLD } from './gamepad.ts';

export interface RawInput {
  /** Зажатые клавиши и кнопки мыши (KeyboardEvent.code / `Mouse<N>`). */
  keys: ReadonlySet<string>;
  /** Нажатые кнопки геймпада по индексу. */
  buttons: readonly boolean[];
  /** Левый стик после мёртвой зоны. */
  leftStick: Vector;
}

/** Какие действия активны при данном сыром вводе. Левый стик дополнительно «нажимает» move-действия. */
export function resolveActions(bindings: Bindings, raw: RawInput): Set<Action> {
  const active = new Set<Action>();
  for (const action of ACTIONS) {
    const byKey = bindings.keyboardMouse[action].some((code) => raw.keys.has(code));
    const byButton = bindings.gamepad[action].some((i) => raw.buttons[i] === true);
    if (byKey || byButton) active.add(action);
  }
  const t = STICK_DIGITAL_THRESHOLD;
  if (raw.leftStick.y < -t) active.add('moveUp');
  if (raw.leftStick.y > t) active.add('moveDown');
  if (raw.leftStick.x < -t) active.add('moveLeft');
  if (raw.leftStick.x > t) active.add('moveRight');
  return active;
}
