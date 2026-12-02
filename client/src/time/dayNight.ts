/**
 * Цикл дня и ночи (PRD §5.3): общий для мира, 30 мин день + 20 мин ночь. Пока — от часов клиента;
 * синхронизация с сервером — T-602, настройка в админке — T-704.
 */
export const DAY_NIGHT = {
  /** Начало отсчёта: в этот момент начинается день (UTC). */
  epochMs: Date.UTC(2026, 11, 1),
  dayMs: 30 * 60_000,
  nightMs: 20 * 60_000,
  /** Сумерки и рассвет: эффекты ночи нарастают и спадают плавно (PRD: «включаются плавно»). */
  transitionMs: 2 * 60_000,
};

/** Эффекты полной ночи; в сумерках — пропорционально `nightFactor`. */
export const NIGHT = {
  /** Множитель роста заражения (умножается на стадию чумы мира). */
  infection: 1.5,
  /** Мобы замечают игрока дальше. */
  detection: 1.4,
  /** Вес «пустых» бросков лута: меньше — чаще что-то выпадает. */
  emptyLoot: 0.6,
  /** Насколько темнеет экран вне круга света вокруг игрока. */
  darkness: 0.8,
};

export interface DayPhase {
  night: boolean;
  /** Сколько мс до смены фазы. */
  msToChange: number;
}

const cycleMs = () => DAY_NIGHT.dayMs + DAY_NIGHT.nightMs;

/** Позиция внутри цикла 0…cycle. */
function cyclePos(nowMs: number): number {
  const c = cycleMs();
  return (((nowMs - DAY_NIGHT.epochMs) % c) + c) % c;
}

export function dayPhase(nowMs: number): DayPhase {
  const pos = cyclePos(nowMs);
  return pos < DAY_NIGHT.dayMs
    ? { night: false, msToChange: DAY_NIGHT.dayMs - pos }
    : { night: true, msToChange: cycleMs() - pos };
}

/**
 * Насколько сейчас ночь, 0…1: 0 — день, 1 — полная ночь. Переход занимает `transitionMs` по обе
 * стороны границы фаз: смена не обрывает вылазку резким скачком.
 */
export function nightFactor(nowMs: number): number {
  const pos = cyclePos(nowMs);
  const half = DAY_NIGHT.transitionMs / 2;
  const dusk = DAY_NIGHT.dayMs;
  const dawn = cycleMs();
  // Расстояние до ближайшей границы фаз со знаком: >0 — внутри ночи, <0 — внутри дня.
  const signed = pos >= dusk ? Math.min(pos - dusk, dawn - pos) : -Math.min(dusk - pos, pos);
  return Math.min(1, Math.max(0, (signed + half) / (2 * half)));
}

/** Множитель эффекта: 1 днём, `full` ночью, линейно в сумерках. */
export function nightScale(full: number, factor: number): number {
  return 1 + (full - 1) * factor;
}

/** Вес пустых бросков лута сейчас: ночью лут щедрее (PRD §5.3). */
export function emptyLootWeight(nowMs: number): number {
  return nightScale(NIGHT.emptyLoot, nightFactor(nowMs));
}

/** «День · ночь через 12:30» / «Ночь · рассвет через 5:00». */
export function describePhase(nowMs: number, format: (ms: number) => string): string {
  const { night, msToChange } = dayPhase(nowMs);
  return night
    ? `Ночь · рассвет через ${format(msToChange)}`
    : `День · ночь через ${format(msToChange)}`;
}
