import type { MobConfig } from '../mobs/types.ts';

const DAY = 24 * 60 * 60_000;

/**
 * Стадия чумы мира (PRD §5.2): общая для всех, растёт со временем мира. Пока считается от
 * часов клиента; серверное время — T-602, настройка в админке — T-704, откат за босса — T-504.
 */
export const PLAGUE = {
  /** Начало отсчёта мира (UTC). */
  epochMs: Date.UTC(2026, 11, 1),
  /** Стадия растёт на 1 раз в столько мс (PRD: ~3 реальных дня). */
  stageEveryMs: 3 * DAY,
  /** MVP: стадии 0–2 (PRD §12); полная шкала 0–5 — после MVP. */
  maxStage: 2,
};

export interface StageEffects {
  /** Название для интерфейса. */
  name: string;
  /** Множитель скорости роста заражения в вылазке. */
  infection: number;
  /** Множители HP и урона мобов. */
  mobHp: number;
  mobDamage: number;
}

/** Эффекты стадий 0…maxStage. Стартовые значения, баланс — плейтесты (T-802) и админка. */
export const STAGE_EFFECTS: readonly StageEffects[] = [
  { name: 'Тлеет', infection: 1, mobHp: 1, mobDamage: 1 },
  { name: 'Ползёт', infection: 1.2, mobHp: 1.15, mobDamage: 1.1 },
  { name: 'Разгорается', infection: 1.4, mobHp: 1.3, mobDamage: 1.2 },
];

/** Победы над боссами, которые ещё откатывают стадию: каждая — на 1 стадию на один период роста. */
export function activeRollbacks(victories: readonly number[], nowMs: number): number[] {
  return victories.filter((t) => t <= nowMs && nowMs - t < PLAGUE.stageEveryMs);
}

/**
 * Стадия на момент `nowMs`. `victories` — моменты побед над боссами (PRD §5.2: победа откатывает
 * стадию на 1 и даёт паузу — здесь на один период, потом рост продолжается).
 */
export function plagueStage(nowMs: number, victories: readonly number[] = []): number {
  const grown = Math.min(
    PLAGUE.maxStage,
    Math.floor((nowMs - PLAGUE.epochMs) / PLAGUE.stageEveryMs),
  );
  return Math.max(0, grown - activeRollbacks(victories, nowMs).length);
}

/** Через сколько мс стадия вырастет (рост мира или конец отката); null — не вырастет. */
export function msToNextStage(nowMs: number, victories: readonly number[] = []): number | null {
  const options: number[] = [];
  const since = nowMs - PLAGUE.epochMs;
  const grown = Math.floor(since / PLAGUE.stageEveryMs);
  if (since < 0) options.push(-since);
  else if (grown < PLAGUE.maxStage)
    options.push(PLAGUE.stageEveryMs - (since % PLAGUE.stageEveryMs));
  for (const t of activeRollbacks(victories, nowMs)) options.push(t + PLAGUE.stageEveryMs - nowMs);
  if (plagueStage(nowMs, victories) >= PLAGUE.maxStage || options.length === 0) return null;
  return Math.min(...options);
}

export function stageEffects(stage: number): StageEffects {
  const last = STAGE_EFFECTS[STAGE_EFFECTS.length - 1] as StageEffects;
  return STAGE_EFFECTS[Math.max(0, stage)] ?? last;
}

/** «Чума мира: 1 · Ползёт — рост через 2 д 5 ч» — для дома и экрана выбора. */
export function describeStage(
  nowMs: number,
  formatLong: (ms: number) => string,
  victories: readonly number[] = [],
): string {
  const stage = plagueStage(nowMs, victories);
  const next = msToNextStage(nowMs, victories);
  const head = `Чума мира: ${stage} · ${stageEffects(stage).name}`;
  return next === null ? head : `${head} — рост через ${formatLong(next)}`;
}

/** Что стадия делает в вылазке: «заражение ×1.2, мобы: HP ×1.15, урон ×1.1». */
export function stageEffectsText(stage: number): string {
  const e = stageEffects(stage);
  if (e.infection === 1 && e.mobHp === 1 && e.mobDamage === 1) return 'без усиления';
  return `заражение ×${e.infection}, мобы: HP ×${e.mobHp}, урон ×${e.mobDamage}`;
}

/** Моб с поправкой на стадию: больше HP и урона. */
export function scaleMob(cfg: MobConfig, stage: number): MobConfig {
  const e = stageEffects(stage);
  if (e.mobHp === 1 && e.mobDamage === 1) return cfg;
  return { ...cfg, hp: Math.round(cfg.hp * e.mobHp), damage: Math.round(cfg.damage * e.mobDamage) };
}
