/**
 * Стартовые параметры боя игрока (PRD §6). Времена в мс, дистанции в px.
 * Позже переедут в конфиг баланса с сервера (T-604, T-801).
 */
export const COMBAT = {
  /** Нажатие короче этого — лёгкая атака, дольше — начинается заряд тяжёлой. */
  holdThresholdMs: 200,
  /** Сколько действие, нажатое заранее, ждёт возможности выполниться. */
  inputBufferMs: 200,

  light: {
    /** Базовый урон оружия: моб сложности 1 (HP 40) умирает за 3–4 лёгких удара. */
    damage: 11,
    /** Множители урона по шагам комбо. */
    comboMultipliers: [1, 1, 1.4],
    windupMs: 90,
    activeMs: 90,
    /** Восстановление после каждого шага комбо; в нём можно продолжить комбо или уйти в перекат. */
    recoveryMs: [220, 220, 350],
    reach: 14,
    radius: 11,
  },

  heavy: {
    /** Полное время удержания до удара (заряд = замах). */
    chargeMs: 600,
    damageMultiplier: 2.2,
    activeMs: 120,
    recoveryMs: 450,
    reach: 16,
    radius: 15,
  },

  roll: {
    durationMs: 300,
    iframesMs: 250,
    recoveryMs: 300,
    speed: 210,
  },

  /** Множители скорости ходьбы по состояниям. */
  moveMultiplier: {
    charging: 0.35,
    attackCommitted: 0.15,
    attackRecovery: 0.4,
    rollRecovery: 0.5,
  },
} as const;
