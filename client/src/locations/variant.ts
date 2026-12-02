/**
 * Варианты содержимого локации (PRD §9.1): структура карты фиксирована, детали случайны.
 * Каждый объект шаблона (моб, сундук) может нести теги из свойств Tiled:
 * - `pool` — группа взаимозаменяемых точек: из группы появляется столько, сколько задано
 *   в `pools` локации (остальные — нет);
 * - `chance` — независимый шанс появления 0…1;
 * - `night` — только ночью (ночные элиты, PRD §5.3).
 * Бросок — от сида вылазки: забег за вещами повторяет тот же вариант (сид хранится в снимке).
 */
export interface VariantTags {
  pool?: string;
  chance?: number;
  night?: boolean;
}

/** Детерминированный генератор 0…1 от сида (mulberry32). */
export function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function newSeed(): number {
  return Math.floor(Math.random() * 0x1_0000_0000);
}

/**
 * Какие объекты шаблона есть в этой вылазке (индексы совпадают с `spawns`).
 * Группа без числа в `pools` — все её точки. Число больше размера группы — все точки.
 */
export function rollVariant(
  spawns: readonly VariantTags[],
  pools: Readonly<Record<string, number>>,
  rng: () => number,
  night: boolean,
): boolean[] {
  const included = spawns.map((s) => {
    if (s.night && !night) return false;
    if (s.chance !== undefined && rng() >= s.chance) return false;
    return true;
  });
  // Группы: оставляем случайные `pools[name]` из прошедших остальные проверки.
  const groups = new Map<string, number[]>();
  spawns.forEach((s, i) => {
    if (!s.pool || !included[i]) return;
    const list = groups.get(s.pool) ?? [];
    list.push(i);
    groups.set(s.pool, list);
  });
  for (const [name, members] of groups) {
    const keep = pools[name];
    if (keep === undefined || keep >= members.length) continue;
    // Тасование Фишера — Йетса, первые `keep` остаются.
    for (let i = members.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [members[i], members[j]] = [members[j] as number, members[i] as number];
    }
    for (const idx of members.slice(Math.max(0, keep))) included[idx] = false;
  }
  return included;
}
