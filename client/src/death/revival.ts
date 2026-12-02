/**
 * Талисман воскрешения (PRD §4): срабатывает сам в момент смерти в вылазке — игрок встаёт на
 * месте, труп не создаётся, инвентарь цел, заражение остаётся. Лимит — за вылазку, по сложности.
 */

/** Воскрешений за вылазку по сложности локации 0…4 (дом — 0): 3/2/1/1. */
export const REVIVALS_BY_DIFFICULTY = [0, 3, 2, 1, 1] as const;

/** Доля максимума HP после воскрешения. */
export const REVIVE_HP_RATIO = 0.5;

/** Неуязвимость сразу после подъёма: моб не добивает в том же замахе. */
export const REVIVE_GRACE_MS = 2000;

export function revivalLimit(difficulty: number): number {
  return REVIVALS_BY_DIFFICULTY[difficulty] ?? 0;
}

/** Сработает ли талисман: есть в инвентаре вылазки и лимит за вылазку не исчерпан. */
export function canRevive(difficulty: number, usedThisSortie: number, talismans: number): boolean {
  return talismans > 0 && usedThisSortie < revivalLimit(difficulty);
}

/**
 * Воскрешение за монеты (PRD §4): только в очень сложных локациях и только когда талисман уже
 * использован (лимит исчерпан). Цена удваивается с каждым платным воскрешением за вылазку.
 * Значения — из админки (T-704).
 */
export const COIN_REVIVE = {
  minDifficulty: 4,
  basePrice: 300,
  multiplier: 2,
};

/** Цена следующего платного воскрешения; null — здесь за монеты не воскрешают. */
export function coinRevivePrice(
  difficulty: number,
  talismanRevivalsUsed: number,
  paidThisSortie: number,
): number | null {
  if (difficulty < COIN_REVIVE.minDifficulty) return null;
  if (talismanRevivalsUsed < revivalLimit(difficulty)) return null;
  return COIN_REVIVE.basePrice * COIN_REVIVE.multiplier ** paidThisSortie;
}
