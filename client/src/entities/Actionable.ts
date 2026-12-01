/** Подсказка действия: actionable — можно нажать «Взаимодействие»; иначе — просто пояснение. */
export interface ActionPrompt {
  text: string;
  actionable: boolean;
}

/** Цель для клавиши «Взаимодействие», которая выполняет действие (добыча и т. п.), а не открывает лут. */
export interface Actionable {
  readonly x: number;
  readonly y: number;
  actionPrompt(): ActionPrompt | null;
  act(): void;
}
