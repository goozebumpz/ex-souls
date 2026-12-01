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
  'inventory',
  'quick1',
  'quick2',
  'quick3',
  'quick4',
  'useQuick',
  'cycleQuick',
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
  'inventory',
  'quick1',
  'quick2',
  'quick3',
  'quick4',
  'useQuick',
  'cycleQuick',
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
  inventory: 'Инвентарь',
  quick1: 'Быстрый слот 1',
  quick2: 'Быстрый слот 2',
  quick3: 'Быстрый слот 3',
  quick4: 'Быстрый слот 4',
  useQuick: 'Использовать выбранный',
  cycleQuick: 'Следующий быстрый слот',
  confirm: 'Подтвердить',
  back: 'Назад',
};
