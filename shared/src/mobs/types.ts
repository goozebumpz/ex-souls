import type { LootTableId } from '../loot/tables.ts';

/** Как моб атакует. Дистанции в px, скорости в px/с. */
export type MobAttack =
  /** Удар по сектору перед собой. */
  | { kind: 'melee'; range: number; reach: number; halfAngle: number }
  /** Рывок по прямой: попадает, если коснётся цели на пути. */
  | { kind: 'lunge'; range: number; distance: number; speed: number; hitRadius: number }
  /** Снаряд; держится не ближе keepAway. */
  | {
      kind: 'ranged';
      range: number;
      keepAway: number;
      projectileSpeed: number;
      projectileRadius: number;
      maxDistance: number;
    };

/** Параметры типа моба. Времена в мс, дистанции в px, скорости в px/с. */
export interface MobConfig {
  name: string;
  hp: number;
  damage: number;
  /** Цвет плейсхолдера. */
  color: number;
  size: number;
  /** Элита: обводка, полоска HP, лучший лут. */
  elite?: boolean;
  /** Таблица дропа при смерти. */
  loot: LootTableId;
  /** Заражение за пропущенный удар [мин, макс] (PRD §5.1: +5…+15). */
  infection: [number, number];

  patrolSpeed: number;
  chaseSpeed: number;
  /** Как далеко бродит вокруг своей точки. */
  patrolRadius: number;
  patrolPauseMs: number;

  /** Радиус обнаружения (нужна прямая видимость). */
  aggroRadius: number;
  /** Пауза «заметил» перед погоней — игрок видит «!». */
  alertMs: number;
  /** Без прямой видимости дольше этого — цель потеряна. */
  loseTargetMs: number;
  /** Дальше этого от своей точки не преследует. */
  leashRadius: number;
  /** Заметив цель, поднимает мобов в этом радиусе. */
  alertAlliesRadius?: number;

  attack: MobAttack;
  /** Анонс атаки (PRD §6: 300–500 мс; у тяжёлых мобов дольше). */
  windupMs: number;
  recoverMs: number;
  cooldownMs: number;
  /** Оглушение после парирования. */
  stunMs: number;
  /** Оглушение от тяжёлого удара игрока; 0 — моб устойчив и замах не сбивается. */
  heavyStaggerMs: number;
}

const BASE = {
  patrolPauseMs: 1200,
  alertMs: 350,
  loseTargetMs: 3000,
  leashRadius: 220,
  patrolRadius: 48,
};

/**
 * Мобы MVP (локации сложности 1). Позже — конфиг с сервера (T-604) и редактор в админке (T-704).
 */
export const MOB_TYPES = {
  /** Оболочка — заражённый, чья душа уже ушла. Эталон сложности 1 (PRD §6). */
  husk: {
    ...BASE,
    loot: 'husk',
    infection: [5, 8],
    name: 'Оболочка',
    hp: 40,
    // PRD §6: игрок (HP 100) умирает от 7–8 пропущенных ударов — 14 даёт 8, и со стартовой курткой тоже.
    damage: 14,
    color: 0x7d8c6a,
    size: 12,
    patrolSpeed: 28,
    chaseSpeed: 70,
    aggroRadius: 80,
    attack: { kind: 'melee', range: 20, reach: 26, halfAngle: 1.2 },
    windupMs: 400,
    recoverMs: 500,
    cooldownMs: 600,
    stunMs: 1500,
    heavyStaggerMs: 350,
  },

  /** Распухший — громила: медленный, живучий, бьёт широко и больно, тяжёлым ударом не сбить. */
  brute: {
    ...BASE,
    loot: 'brute',
    infection: [10, 15],
    name: 'Распухший',
    hp: 110,
    damage: 26,
    color: 0x8a6a5a,
    size: 16,
    patrolSpeed: 18,
    chaseSpeed: 48,
    patrolRadius: 32,
    aggroRadius: 70,
    attack: { kind: 'melee', range: 24, reach: 34, halfAngle: 1.5 },
    // PRD §6: анонс удара 300–500 мс — громила на верхней границе (медленный, но читаемый).
    windupMs: 500,
    recoverMs: 800,
    cooldownMs: 900,
    stunMs: 2000,
    heavyStaggerMs: 0,
  },

  /** Гончая — заражённый пёс: хрупкий, быстрее шага игрока, атакует рывком. */
  hound: {
    ...BASE,
    loot: 'hound',
    infection: [5, 7],
    name: 'Гончая',
    hp: 22,
    damage: 8,
    color: 0x9a8060,
    size: 10,
    patrolSpeed: 40,
    chaseSpeed: 95,
    patrolRadius: 64,
    aggroRadius: 100,
    attack: { kind: 'lunge', range: 48, distance: 56, speed: 260, hitRadius: 9 },
    windupMs: 350,
    recoverMs: 700,
    cooldownMs: 500,
    stunMs: 1200,
    heavyStaggerMs: 400,
  },

  /** Плевальщик — держит дистанцию и плюётся заразой; снаряд можно заблокировать или пройти перекатом. */
  spitter: {
    ...BASE,
    loot: 'spitter',
    infection: [8, 12],
    name: 'Плевальщик',
    hp: 30,
    damage: 10,
    color: 0x6a8a7a,
    size: 12,
    patrolSpeed: 24,
    chaseSpeed: 55,
    aggroRadius: 120,
    attack: {
      kind: 'ranged',
      range: 120,
      keepAway: 60,
      projectileSpeed: 140,
      projectileRadius: 3,
      maxDistance: 180,
    },
    windupMs: 500,
    recoverMs: 400,
    cooldownMs: 1500,
    stunMs: 1500,
    heavyStaggerMs: 350,
  },

  /** Звонарь — элита деревни (лор: колокол, который звонит сам). Заметив игрока, созывает мобов вокруг. */
  bellringer: {
    ...BASE,
    loot: 'bellringer',
    infection: [8, 12],
    name: 'Звонарь',
    elite: true,
    hp: 160,
    damage: 18,
    color: 0xb08a3a,
    size: 16,
    patrolSpeed: 22,
    chaseSpeed: 65,
    patrolRadius: 32,
    aggroRadius: 100,
    leashRadius: 260,
    alertAlliesRadius: 170,
    attack: { kind: 'melee', range: 22, reach: 32, halfAngle: 1.3 },
    windupMs: 450,
    recoverMs: 450,
    cooldownMs: 500,
    stunMs: 1200,
    heavyStaggerMs: 0,
  },
} satisfies Record<string, MobConfig>;

export type MobType = keyof typeof MOB_TYPES;

export function isMobType(value: string): value is MobType {
  return value in MOB_TYPES;
}
