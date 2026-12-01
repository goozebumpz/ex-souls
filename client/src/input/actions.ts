/** Игровые действия. Сцены и сущности работают с ними, а не с конкретными клавишами. */
export const ACTIONS = [
  'moveUp',
  'moveDown',
  'moveLeft',
  'moveRight',
  'attack',
  'block',
  'roll',
  'run',
  'interact',
  'pause',
  'confirm',
  'back',
] as const;

export type Action = (typeof ACTIONS)[number];

export const MOVE_ACTIONS = ['moveUp', 'moveDown', 'moveLeft', 'moveRight'] as const;

/** Действия, которые игрок может переназначить. confirm/back фиксированы, чтобы меню нельзя было «сломать». */
export const REMAPPABLE_ACTIONS: readonly Action[] = [
  'moveUp',
  'moveDown',
  'moveLeft',
  'moveRight',
  'attack',
  'block',
  'roll',
  'run',
  'interact',
  'pause',
];

export const ACTION_NAMES: Record<Action, string> = {
  moveUp: 'Вверх',
  moveDown: 'Вниз',
  moveLeft: 'Влево',
  moveRight: 'Вправо',
  attack: 'Атака (удерж. — тяжёлая)',
  block: 'Блок / парирование',
  roll: 'Перекат',
  run: 'Бег',
  interact: 'Взаимодействие',
  pause: 'Пауза / меню',
  confirm: 'Подтвердить',
  back: 'Назад',
};
