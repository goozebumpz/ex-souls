import type { MobConfig } from '@ex-souls/shared/mobs/types.ts';

/**
 * Редкие встречи (PRD §9.1: «каждый заход непредсказуем»). Стартовые значения; позже — админка.
 */
export const ENCOUNTERS = {
  /** Шанс за вылазку, что один обычный моб — «избранный». */
  chosenChance: 0.2,
  /** Ночью избранные чаще (PRD §5.3: ночью выше шанс элит). */
  chosenNightMultiplier: 1.5,
  /** Шанс встретить бродячего менялу. */
  wandererChance: 0.25,
  /** Избранный: множители HP и урона. */
  chosenHp: 2,
  chosenDamage: 1.3,
};

export interface EncounterPlan {
  /** Индекс моба шаблона, который стал избранным; null — нет. */
  chosen: number | null;
  /** Индекс точки `wanderer` на карте, где стоит меняла; null — не встретился. */
  wanderer: number | null;
}

/**
 * Встречи вылазки. Бросок — от сида варианта (забег за вещами повторяет тот же расклад).
 * Избранным становится только обычный моб, который есть в этом варианте.
 */
export function planEncounters(
  mobs: readonly { included: boolean; elite: boolean }[],
  wandererPoints: number,
  rng: () => number,
  night: boolean,
): EncounterPlan {
  const chosenChance = ENCOUNTERS.chosenChance * (night ? ENCOUNTERS.chosenNightMultiplier : 1);
  const candidates = mobs.flatMap((m, i) => (m.included && !m.elite ? [i] : []));
  const rollChosen = rng();
  const pickChosen = rng();
  const chosen =
    rollChosen < chosenChance && candidates.length > 0
      ? (candidates[Math.floor(pickChosen * candidates.length)] ?? null)
      : null;
  const rollWanderer = rng();
  const pickWanderer = rng();
  const wanderer =
    wandererPoints > 0 && rollWanderer < ENCOUNTERS.wandererChance
      ? Math.floor(pickWanderer * wandererPoints)
      : null;
  return { chosen, wanderer };
}

/** Избранный: тот же моб, но сильнее, с обводкой элиты и своим лутом. */
export function chosenMob(cfg: MobConfig): MobConfig {
  return {
    ...cfg,
    name: `Избранный: ${cfg.name}`,
    hp: Math.round(cfg.hp * ENCOUNTERS.chosenHp),
    damage: Math.round(cfg.damage * ENCOUNTERS.chosenDamage),
    elite: true,
    loot: 'chosen',
  };
}
