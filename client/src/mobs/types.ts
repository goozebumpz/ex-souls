/** Параметры типа моба. Времена в мс, дистанции в px, скорости в px/с. */
export interface MobConfig {
  name: string;
  hp: number;
  damage: number;
  /** Цвет плейсхолдера. */
  color: number;
  size: number;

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

  /** С какой дистанции начинает замах. */
  attackRange: number;
  /** Досягаемость удара и его полуугол (рад): уйти вбок или за спину — увернуться. */
  strikeReach: number;
  strikeHalfAngle: number;
  /** Анонс удара (PRD §6: 300–500 мс). */
  windupMs: number;
  recoverMs: number;
  cooldownMs: number;
  /** Оглушение после парирования. */
  stunMs: number;
  /** Оглушение от тяжёлого удара игрока (лёгкие замах не сбивают). */
  heavyStaggerMs: number;
}

export const MOB_TYPES = {
  /** Оболочка — заражённый, чья душа уже ушла. Базовый моб сложности 1 (PRD §6). */
  husk: {
    name: 'Оболочка',
    hp: 40,
    damage: 12,
    color: 0x7d8c6a,
    size: 12,
    patrolSpeed: 28,
    chaseSpeed: 70,
    patrolRadius: 48,
    patrolPauseMs: 1200,
    aggroRadius: 80,
    alertMs: 350,
    loseTargetMs: 3000,
    leashRadius: 220,
    attackRange: 20,
    strikeReach: 26,
    strikeHalfAngle: 1.2,
    windupMs: 400,
    recoverMs: 500,
    cooldownMs: 600,
    stunMs: 1500,
    heavyStaggerMs: 350,
  },
} satisfies Record<string, MobConfig>;

export type MobType = keyof typeof MOB_TYPES;

export function isMobType(value: string): value is MobType {
  return value in MOB_TYPES;
}
