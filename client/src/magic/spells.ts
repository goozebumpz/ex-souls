/** Что делает заклинание. Школа Очищения (PRD §8): заражение, лечение, защитный барьер. */
export type SpellEffect =
  /** Снижает заражение (PRD §5.1). */
  | { kind: 'cureInfection'; amount: number }
  | { kind: 'heal'; amount: number }
  /** Оберег: поглощает урон (после брони); удар, поглощённый целиком, не заражает. */
  | { kind: 'ward'; amount: number; durationMs: number };

export interface SpellConfig {
  name: string;
  /** Короткое описание действия — для подсказок. */
  effect: SpellEffect;
  manaCost: number;
  /** Каст: персонаж занят, как при питье отвара. */
  castMs: number;
  /** Откат после каста. */
  cooldownMs: number;
  /** Цвет руны и вспышки. */
  color: number;
}

/**
 * Заклинания рун: школа Очищения (PRD §8, T-402). Позже — ранги рун (T-403), школы Огня и Тьмы
 * (T-404), баланс из админки (T-704).
 */
export const SPELLS = {
  purify: {
    name: 'Очищение',
    effect: { kind: 'cureInfection', amount: 25 },
    manaCost: 20,
    castMs: 500,
    cooldownMs: 12_000,
    color: 0xd9e0f0,
  },
  mend: {
    name: 'Исцеление',
    effect: { kind: 'heal', amount: 35 },
    manaCost: 20,
    castMs: 700,
    cooldownMs: 15_000,
    color: 0x9fd98a,
  },
  ward: {
    name: 'Оберег',
    effect: { kind: 'ward', amount: 30, durationMs: 8000 },
    manaCost: 25,
    castMs: 400,
    cooldownMs: 20_000,
    color: 0x8fb3d9,
  },
} satisfies Record<string, SpellConfig>;

export type SpellId = keyof typeof SPELLS;

export function describeSpell(id: SpellId): string {
  const s: SpellConfig = SPELLS[id];
  const e = s.effect;
  const what =
    e.kind === 'cureInfection'
      ? `−${e.amount} заражения`
      : e.kind === 'heal'
        ? `+${e.amount} HP`
        : `поглощает ${e.amount} урона, ${Math.round(e.durationMs / 1000)} с`;
  return `${s.name}: ${what} · мана ${s.manaCost} · откат ${Math.round(s.cooldownMs / 1000)} с`;
}
