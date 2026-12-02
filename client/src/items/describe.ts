import { BUFFS } from '@ex-souls/shared/food/FoodBuff.ts';
import type { ItemDef } from '@ex-souls/shared/items/catalog.ts';
import { describeSpell } from '@ex-souls/shared/magic/spells.ts';

/** Строка свойств предмета для интерфейса. */
export function itemStats(def: ItemDef): string {
  switch (def.kind) {
    case 'weapon':
      return `Оружие · урон ${def.damage}`;
    case 'armor':
      return `Броня · −${Math.round(def.reduction * 100)}% урона`;
    case 'consumable':
      switch (def.effect.kind) {
        case 'heal':
          return `Расходник · +${def.effect.amount} HP`;
        case 'cureInfection':
          return `Расходник · −${def.effect.amount} заражения`;
        case 'restoreMana':
          return `Расходник · +${def.effect.amount} маны`;
        case 'food': {
          const { energy, buff } = def.effect;
          const extra = buff
            ? ` · ${BUFFS[buff.kind].name} ${Math.round(buff.durationMs / 60_000)} мин: ${BUFFS[buff.kind].effect}`
            : '';
          return `Еда · +${energy} энергии${extra}`;
        }
      }
      break;
    case 'resource':
      return 'Ресурс · для крафта дома';
    case 'rune':
      return `Руна · ранг ${def.rank} · ${describeSpell(def.spell, def.rank)}`;
    case 'talisman':
      return 'Талисман · при смерти в вылазке поднимает с 50% HP; носить в инвентаре';
    case 'currency':
      return 'Монеты · сразу в кошелёк';
    case 'note':
      return 'Записка · в журнале (J)';
    case 'key':
      return 'Ключ · открывает локацию';
    case 'lore':
      return 'Памятная вещь';
  }
  return '';
}
