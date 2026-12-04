/**
 * Отчёт по балансу (T-801): ожидаемая ценность лута локаций в монетах (цены продажи Брена,
 * монеты — 1) и EV на единицу энергии по правилу PRD §3. До телеметрии плейтестов (T-705) —
 * оценка «сверху»: полная зачистка днём, вариант карты — в среднем.
 *
 *   pnpm --filter @ex-souls/server exec tsx ../scripts/balance-report.ts
 */
import { SELL_PRICES } from '../client/src/merchant/Merchant.ts';
import { LOCATIONS } from '../shared/src/locations/config.ts';
import { LOOT_TABLES, type LootTable, type LootTableId } from '../shared/src/loot/tables.ts';

/** Вероятность забрать вещи забегом за вещами после смерти — допущение до телеметрии. */
const P_RECOVER = 0.5;

const price = (id: string) =>
  id === 'coins' ? 1 : ((SELL_PRICES as Record<string, number>)[id] ?? 0);
const avg = (min = 1, max = min) => (min + max) / 2;

/** Ожидаемая стоимость одного броска таблицы. */
function tableValue(t: LootTable): number {
  let v = 0;
  for (const g of t.guaranteed ?? []) v += avg(g.min, g.max) * price(g.item);
  const rolls = Array.isArray(t.rolls) ? avg(t.rolls[0], t.rolls[1]) : t.rolls;
  const total = t.entries.reduce((s, e) => s + e.weight, 0);
  for (const e of t.entries) {
    if (!e.item) continue;
    v += rolls * (e.weight / total) * avg(e.min, e.max) * price(e.item);
  }
  return v;
}

/** Состав локаций днём с учётом вариантов (pool / chance), по картам client/public/maps. */
const CONTENT: Record<string, { tables: [LootTableId, number][] }> = {
  village: {
    tables: [
      ['husk', 2], // патруль: 2 из 3
      ['spitter', 2],
      ['brute', 1],
      ['hound', 2],
      ['bellringer', 1],
      ['chest_village', 3], // двор: 2 из 3 + 1 всегда
      ['chest_village_rare', 0.6],
    ],
  },
  crypt: {
    tables: [
      ['husk', 5], // 3 всегда + неф: 2 из 3
      ['spitter', 3],
      ['brute', 2],
      ['hound', 2],
      ['bellringer', 1],
      ['chest_crypt', 1.7], // боковые: 1 из 2 + 0.7
      ['chest_crypt_rare', 1],
    ],
  },
  arena: { tables: [['boss_keeper', 1]] },
};

const rows = Object.entries(CONTENT).map(([id, c]) => {
  const info = LOCATIONS[id as keyof typeof LOCATIONS];
  const loot = c.tables.reduce((s, [t, n]) => s + n * tableValue(LOOT_TABLES[t]), 0);
  const keep = 1 - info.risk + info.risk * P_RECOVER;
  const evPerEnergy = (loot * keep) / info.energyCost;
  return {
    id,
    difficulty: info.difficulty,
    cost: info.energyCost,
    risk: info.risk,
    loot,
    evPerEnergy,
  };
});

console.log('| Локация | Сложность | Вход | Риск | Лут, монет | EV/энергия | ×к предыдущей |');
console.log('|---|---|---|---|---|---|---|');
rows.forEach((r, i) => {
  const prev = rows[i - 1];
  const ratio = prev ? (r.evPerEnergy / prev.evPerEnergy).toFixed(2) : '—';
  console.log(
    `| ${r.id} | ${r.difficulty} | ${r.cost} | ${Math.round(r.risk * 100)}% | ${r.loot.toFixed(0)} | ${r.evPerEnergy.toFixed(2)} | ${ratio} |`,
  );
});
console.log('\nТаблицы дропа (ожидаемая стоимость одного броска):');
for (const [id, t] of Object.entries(LOOT_TABLES))
  console.log(`  ${id}: ${tableValue(t).toFixed(1)}`);
