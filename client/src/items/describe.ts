import type { ItemDef } from './catalog.ts';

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
      }
      break;
    case 'resource':
      return 'Ресурс · для крафта дома';
    case 'lore':
      return 'Памятная вещь';
  }
  return '';
}
