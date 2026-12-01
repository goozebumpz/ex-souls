/** Пороги заражения и их эффекты (PRD §5.1). */
export const INFECTION = {
  max: 100,
  thresholds: [
    {
      at: 25,
      staminaRegen: 0.9,
      maxHp: 1,
      damagePerSec: 0,
      text: 'Тлен: восстановление выносливости −10%',
    },
    {
      at: 50,
      staminaRegen: 0.9,
      maxHp: 0.75,
      damagePerSec: 0,
      text: 'Тлен: максимум здоровья −25%',
    },
    {
      at: 75,
      staminaRegen: 0.5,
      maxHp: 0.75,
      damagePerSec: 0,
      text: 'Тлен: выносливость −50%, мир плывёт',
    },
    { at: 100, staminaRegen: 0.5, maxHp: 0.75, damagePerSec: 1, text: 'Тлен сжигает тебя изнутри' },
  ],
} as const;

/** Скорость роста, %/с, чтобы заполнить шкалу за `minutes` минут. */
export function ratePerSecForMinutes(minutes: number): number {
  return INFECTION.max / (minutes * 60);
}

/**
 * Заражение в вылазке 0…100: растёт со временем и от ударов заражённых мобов,
 * на порогах ухудшает выносливость и здоровье, на 100% — урон 1 HP/с.
 */
export class Infection {
  readonly max = INFECTION.max;
  current = 0;

  get ratio(): number {
    return this.current / this.max;
  }

  /** Достигнутый порог: 0 — нет эффектов, 1…4 — пороги 25/50/75/100. */
  get stage(): number {
    let stage = 0;
    INFECTION.thresholds.forEach((t, i) => {
      if (this.current >= t.at) stage = i + 1;
    });
    return stage;
  }

  get staminaRegenMultiplier(): number {
    return this.threshold()?.staminaRegen ?? 1;
  }

  get maxHpMultiplier(): number {
    return this.threshold()?.maxHp ?? 1;
  }

  get damagePerSec(): number {
    return this.threshold()?.damagePerSec ?? 0;
  }

  /** Сила визуальных искажений 0…1: с порога 75% до 100%. */
  get distortion(): number {
    const from = INFECTION.thresholds[2].at;
    return Math.max(0, Math.min(1, (this.current - from) / (this.max - from)));
  }

  /**
   * Рост со временем. `multiplier` — ночь (T-210) и стадия чумы мира (T-208).
   * Возвращает текст нового порога, если его только что пересекли.
   */
  tick(dtMs: number, ratePerSec: number, multiplier = 1): string | null {
    return this.add((ratePerSec * multiplier * dtMs) / 1000);
  }

  /** Прибавка (удар заражённого моба). Возвращает текст нового порога, если пересекли. */
  add(amount: number): string | null {
    const before = this.stage;
    this.current = Math.min(this.max, Math.max(0, this.current + amount));
    const after = this.stage;
    return after > before ? (INFECTION.thresholds[after - 1]?.text ?? null) : null;
  }

  /** Снижение: противоядие, костёр, руна очищения (T-204). */
  reduce(amount: number): void {
    this.current = Math.max(0, this.current - amount);
  }

  reset(): void {
    this.current = 0;
  }

  private threshold() {
    const stage = this.stage;
    return stage > 0 ? INFECTION.thresholds[stage - 1] : null;
  }
}
