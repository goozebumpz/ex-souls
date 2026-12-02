/**
 * Чумной хранитель — первый босс (PRD §6: HP ~600, 3 фазы; лор: Хранитель Колодца Леса).
 * Стартовые значения; баланс — плейтесты (цель: 3–6 смертей до победы, PRD §13), позже — админка.
 */

export type BossAttackId = 'sweep' | 'slam' | 'charge' | 'spores';

interface AttackBase {
  /** Замах: телеграф, атаку видно заранее. */
  windupMs: number;
  /** Восстановление после атаки: окно для ударов игрока. */
  recoverMs: number;
  damage: number;
  infection: number;
  /** Атака выбирается, только если цель на дистанции [minRange, range]. */
  range: number;
  minRange?: number;
}

export interface BossAttacks {
  /** Удар по широкому сектору перед собой; парируется. */
  sweep: AttackBase & { reach: number; halfAngle: number };
  /** Удар о землю: круг вокруг себя; уйти — перекатом или из круга. */
  slam: AttackBase & { radius: number };
  /** Рывок по прямой. */
  charge: AttackBase & { distance: number; speed: number; hitRadius: number };
  /** Веер спор-снарядов. */
  spores: AttackBase & { count: number; spread: number; speed: number; projectileRadius: number };
}

export interface BossPhase {
  /** Фаза начинается, когда доля HP опускается до этого значения. */
  fromHpRatio: number;
  attacks: BossAttackId[];
  /** Скорость сближения, px/с. */
  speed: number;
  /** Множитель урона атак. */
  damage: number;
  /** Что видно при переходе (PRD: фазы показывают, как Тлен берёт верх). */
  line: string;
}

export interface BossConfig {
  id: string;
  name: string;
  hp: number;
  size: number;
  color: number;
  /** На каком расстоянии замечает игрока и закрывает барьер. */
  aggroRadius: number;
  /** Пауза при смене фазы: босс ревёт и не атакует. */
  roarMs: number;
  /** Оглушение после парирования удара по сектору. */
  parryStunMs: number;
  phases: BossPhase[];
  attacks: BossAttacks;
}

export const KEEPER: BossConfig = {
  id: 'keeper',
  name: 'Чумной хранитель',
  hp: 600,
  size: 26,
  color: 0x5a6a4a,
  aggroRadius: 130,
  roarMs: 1500,
  parryStunMs: 1200,
  phases: [
    {
      fromHpRatio: 1,
      attacks: ['sweep', 'slam'],
      speed: 45,
      damage: 1,
      line: 'Хранитель поднимается от колодца. В нём ещё есть человек.',
    },
    {
      fromHpRatio: 0.66,
      attacks: ['sweep', 'slam', 'charge'],
      speed: 55,
      damage: 1.1,
      line: 'Хранитель хрипит. Тлен идёт трещинами по коже.',
    },
    {
      fromHpRatio: 0.33,
      attacks: ['sweep', 'charge', 'spores', 'slam'],
      speed: 70,
      damage: 1.25,
      line: 'Человека не осталось. Тлен смотрит его глазами.',
    },
  ],
  attacks: {
    sweep: {
      windupMs: 700,
      recoverMs: 650,
      damage: 22,
      infection: 8,
      range: 38,
      reach: 36,
      halfAngle: 1.2,
    },
    slam: { windupMs: 950, recoverMs: 850, damage: 30, infection: 12, range: 46, radius: 50 },
    charge: {
      windupMs: 650,
      recoverMs: 950,
      damage: 26,
      infection: 10,
      range: 160,
      minRange: 55,
      distance: 150,
      speed: 260,
      hitRadius: 16,
    },
    spores: {
      windupMs: 750,
      recoverMs: 750,
      damage: 14,
      infection: 10,
      range: 220,
      minRange: 60,
      count: 5,
      spread: 0.9,
      speed: 150,
      projectileRadius: 4,
    },
  },
};

/** Боссы по типу из свойства `type` объекта `boss` на карте. */
export const BOSSES: Record<string, BossConfig> = { keeper: KEEPER };
