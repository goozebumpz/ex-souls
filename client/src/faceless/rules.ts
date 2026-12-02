import type { Vector } from '../entities/movement.ts';
import type { NavGrid } from '../world/NavGrid.ts';

/** Параметры Безликого (PRD §5.4). Стартовые значения; позже — админка (T-704). */
export const FACELESS = {
  /** Шанс появления за вылазку по сложности 0…4 (умножается на стадию чумы, см. facelessChance). */
  chanceByDifficulty: [0, 0.05, 0.1, 0.2, 0.3] as readonly number[],
  /** Не раньше 2-й минуты после входа; позже — случайно до `latestMs`. */
  earliestMs: 2 * 60_000,
  latestMs: 8 * 60_000,
  /** Сигнал за столько мс до появления. */
  warningMs: 10_000,
  /** Скорость — доля скорости бега игрока. */
  speedRatio: 0.9,
  /** Не ближе этого расстояния от игрока при появлении, px. */
  minSpawnDistance: 160,
  /** Теряет игрока, если не видит его столько мс. */
  loseSightMs: 30_000,
  /** Первое касание: доля максимума HP и заражение. Второе — смерть. */
  firstTouchHpRatio: 0.7,
  firstTouchInfection: 30,
  /** Касание — сближение центров на такое расстояние, px. */
  touchDistance: 14,
  /** После касания Безликий замирает: шанс оторваться. */
  touchPauseMs: 1500,
};

/**
 * Шанс за вылазку: база по сложности × (1 + стадия чумы). PRD: «умножается на стадию мира» —
 * на стадии 0 множитель 1, иначе Безликий не появлялся бы вовсе.
 */
export function facelessChance(difficulty: number, stage: number, multiplier = 1): number {
  const base = FACELESS.chanceByDifficulty[difficulty] ?? 0;
  return Math.min(1, base * (1 + Math.max(0, stage)) * multiplier);
}

/** Через сколько мс после входа он появится; null — не в эту вылазку. */
export function planFaceless(
  difficulty: number,
  stage: number,
  rng: () => number = Math.random,
  multiplier = 1,
): number | null {
  if (rng() >= facelessChance(difficulty, stage, multiplier)) return null;
  return FACELESS.earliestMs + rng() * (FACELESS.latestMs - FACELESS.earliestMs);
}

export type TouchOutcome = { kind: 'maim'; damage: number; infection: number } | { kind: 'kill' };

/** Что делает касание: первое калечит, второе (и дальше) убивает. */
export function touchOutcome(touchesBefore: number, maxHp: number): TouchOutcome {
  if (touchesBefore > 0) return { kind: 'kill' };
  return {
    kind: 'maim',
    damage: maxHp * FACELESS.firstTouchHpRatio,
    infection: FACELESS.firstTouchInfection,
  };
}

/**
 * Где появиться: свободный тайл, достижимый от игрока (не в закрытой комнате), не ближе
 * `minDistance`. Среди подходящих — случайный из дальней половины, чтобы было время уйти.
 */
export function pickSpawnPoint(
  nav: NavGrid,
  player: Vector,
  minDistance: number,
  rng: () => number = Math.random,
): Vector | null {
  const start = nav.toTile(player);
  if (nav.isBlocked(start.tx, start.ty)) return null;
  const seen = new Uint8Array(nav.width * nav.height);
  const queue: [number, number][] = [[start.tx, start.ty]];
  seen[start.ty * nav.width + start.tx] = 1;
  const candidates: { p: Vector; d: number }[] = [];
  for (let i = 0; i < queue.length; i++) {
    const [tx, ty] = queue[i] as [number, number];
    const p = nav.tileCenter(tx, ty);
    const d = Math.hypot(p.x - player.x, p.y - player.y);
    if (d >= minDistance) candidates.push({ p, d });
    for (const [dx, dy] of STEPS) {
      const nx = tx + dx;
      const ny = ty + dy;
      if (nav.isBlocked(nx, ny) || seen[ny * nav.width + nx]) continue;
      seen[ny * nav.width + nx] = 1;
      queue.push([nx, ny]);
    }
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.d - b.d);
  const far = candidates.slice(Math.floor(candidates.length / 2));
  return (far[Math.floor(rng() * far.length)] ?? far[0])?.p ?? null;
}

const STEPS: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
