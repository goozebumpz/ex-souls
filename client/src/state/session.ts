import { Equipment } from '../items/Equipment.ts';
import { Inventory } from '../items/Inventory.ts';
import { QuickSlots } from '../items/QuickSlots.ts';
import { Meter } from './Meter.ts';

/**
 * Состояние игрока, которое живёт дольше одной сцены: инвентарь вылазки, экипировка, быстрые слоты,
 * мана, заражение, энергия.
 * Сохранение на сервер — T-603; потеря инвентаря при смерти — T-205.
 */
export class GameSession {
  readonly inventory = new Inventory(20);
  readonly equipment = new Equipment();
  readonly quick = new QuickSlots(4);
  /** Мана для рун (PRD §6: 50). Трата и восстановление — T-401. */
  readonly mana = new Meter(50);
  /** Заражение в вылазке 0…100 (PRD §5.1). Рост и пороги — T-203. */
  readonly infection = new Meter(100, 0);
  /** Энергия на вход в локации (PRD §3: максимум 100). Трата и регенерация — T-201. */
  readonly energy = new Meter(100);
  /** Открыто окно (инвентарь и т. п.) — игрок не управляет персонажем. */
  modalOpen = false;

  constructor() {
    this.giveStartingKit();
  }

  /** Стартовый набор. Пока нет лута (T-110) — заодно тестовые предметы. */
  private giveStartingKit(): void {
    this.equipment.weapon = 'rusty_cleaver';
    this.equipment.armor = 'forester_jacket';
    this.inventory.add('plantain_draught', 3);
    this.inventory.add('antidote', 1);
    this.inventory.add('forester_axe', 1);
    this.inventory.add('wood', 5);
    this.quick.assign(0, 'plantain_draught');
    this.quick.assign(1, 'antidote');
  }
}

export const session = new GameSession();
