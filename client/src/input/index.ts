import { InputController } from './InputController.ts';

/** Единственный экземпляр ввода на всю игру. Подключается в main.ts. */
export const input = new InputController();

export type { Action } from './actions.ts';
export type { Device } from './bindings.ts';
