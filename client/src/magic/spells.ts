/** Что делает заклинание. Лечение и барьер добавит школа Очищения (T-402). */
export type SpellEffect =
  /** Снижает заражение (PRD §5.1, §8). */
  { kind: 'cureInfection'; amount: number };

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
 * Заклинания рун (PRD §8). Позже — школа Очищения целиком (T-402), ранги рун (T-403),
 * баланс из админки (T-704).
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
} satisfies Record<string, SpellConfig>;

export type SpellId = keyof typeof SPELLS;

export function describeSpell(id: SpellId): string {
  const s: SpellConfig = SPELLS[id];
  const what = s.effect.kind === 'cureInfection' ? `−${s.effect.amount} заражения` : '';
  return `${s.name}: ${what} · мана ${s.manaCost} · откат ${Math.round(s.cooldownMs / 1000)} с`;
}
