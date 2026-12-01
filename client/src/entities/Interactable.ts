import type { LootContainer } from '../loot/LootContainer.ts';

/** То, с чем можно взаимодействовать клавишей «Взаимодействие»: сундук, кучка лута. */
export interface Interactable {
  readonly x: number;
  readonly y: number;
  /** Подсказка («открыть», «подобрать») или null, если взаимодействовать нельзя. */
  prompt(): string | null;
  /** Заголовок окна лута. */
  title(): string;
  open(): LootContainer;
  /** Окно лута закрыто: обновить вид, убрать опустевшую кучку. */
  onClosed(): void;
}
