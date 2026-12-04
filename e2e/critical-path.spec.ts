import { expect, type Page, test } from '@playwright/test';

/**
 * Критический путь (T-804) в настоящем браузере с настоящим сервером:
 * новая игра → вылазка (энергию списывает сервер) → перезагрузка посреди вылазки = смерть
 * (вещи у входа) → бесплатный забег за вещами → домой. Плюс: в консоли нет ошибок.
 *
 * Игру ведём через отладочные хуки `?debug` (window.game, window.session): клавиатуру и
 * физику движения здесь не проверяем — это путь данных между клиентом и сервером.
 */

/** Срез состояния игры, который читает тест. */
interface Snapshot {
  scenes: string[];
  energy: number;
  inventoryUsed: number;
  corpse: { locationId: string; atEntrance: boolean; stacks: number } | null;
  sortie: { id: string; corpseRun: boolean } | null;
  toast: string;
}

async function snapshot(page: Page): Promise<Snapshot> {
  return page.evaluate(() => {
    // biome-ignore lint/suspicious/noExplicitAny: отладочные хуки игры без типов
    const w = window as any;
    const { game, session, clock } = w;
    const scenes = game.scene.getScenes(true).map((s: { scene: { key: string } }) => s.scene.key);
    const location = game.scene.isActive('Location') ? game.scene.getScene('Location') : null;
    const sortie = location?.currentSortie() ?? null;
    const home = game.scene.isActive('Home') ? game.scene.getScene('Home') : null;
    const corpse = session.corpse;
    return {
      scenes,
      energy: session.energy.current(clock.now()),
      inventoryUsed: session.inventory.usedSlots,
      corpse: corpse
        ? {
            locationId: corpse.locationId,
            atEntrance: corpse.atEntrance === true,
            stacks: corpse.stacks.length,
          }
        : null,
      sortie: sortie ? { id: sortie.id, corpseRun: sortie.corpseRun } : null,
      toast: home?.hud?.toastText?.text ?? '',
    };
  });
}

const sceneActive = (page: Page, key: string) =>
  page.waitForFunction(
    // biome-ignore lint/suspicious/noExplicitAny: отладочные хуки игры без типов
    (k) => (window as any).game?.scene?.isActive(k) === true,
    key,
    { timeout: 20_000 },
  );

/** Вход в локацию тем же путём, что и экран выбора (без клавиатуры). */
const enterLocation = (page: Page, id: string, corpseRun: boolean) =>
  page.evaluate(
    ([locationId, run]) =>
      // biome-ignore lint/suspicious/noExplicitAny: отладочные хуки игры без типов
      (window as any).game.scene.getScene('Home').enterLocation(locationId, run, false),
    [id, corpseRun] as const,
  );

test('новая игра → вылазка → перезагрузка = смерть → забег за вещами → домой', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });

  // Новая игра: запуск (время, гость, сейв, конфиг) → меню → дом.
  await page.goto('/?debug');
  await sceneActive(page, 'MainMenu');
  await page.keyboard.press('Enter');
  await sceneActive(page, 'Home');
  const start = await snapshot(page);
  expect(start.energy).toBe(100);
  expect(start.inventoryUsed).toBeGreaterThan(0); // стартовый набор

  // Вылазка: вход решает сервер, он же списывает энергию и выдаёт параметры.
  await enterLocation(page, 'village', false);
  await sceneActive(page, 'Location');
  const inSortie = await snapshot(page);
  expect(inSortie.sortie?.corpseRun).toBe(false);
  expect(inSortie.energy).toBe(85);

  // Перезагрузка посреди вылазки = смерть: вещи у входа, инвентарь пуст.
  await page.reload();
  await sceneActive(page, 'MainMenu');
  const afterReload = await snapshot(page);
  expect(afterReload.inventoryUsed).toBe(0);
  expect(afterReload.corpse).toEqual({
    locationId: 'village',
    atEntrance: true,
    stacks: start.inventoryUsed,
  });
  expect(afterReload.energy).toBe(85);
  await page.keyboard.press('Enter');
  await sceneActive(page, 'Home');
  expect((await snapshot(page)).toast).toContain('Вылазка прервалась');

  // Забег за вещами — бесплатно.
  await enterLocation(page, 'village', true);
  await sceneActive(page, 'Location');
  const run = await snapshot(page);
  expect(run.sortie?.corpseRun).toBe(true);
  expect(run.energy).toBe(85);

  // Домой через выход: вылазка закрыта на сервере, повторная перезагрузка — не смерть.
  await page.evaluate(() => {
    // biome-ignore lint/suspicious/noExplicitAny: отладочные хуки игры без типов
    const scene = (window as any).game.scene.getScene('Location');
    const exit = scene.world.exits.find((e: { target: string }) => e.target === 'home');
    scene.leaveThrough(exit);
  });
  await sceneActive(page, 'Home');
  await page.waitForFunction(() => window.localStorage.getItem('ex-souls.pendingEnd') === null);
  await page.reload();
  await sceneActive(page, 'MainMenu');
  const final = await snapshot(page);
  expect(final.corpse?.locationId).toBe('village'); // останки не тронуты — их не подбирали
  expect(final.corpse?.atEntrance).toBe(true);

  expect(errors).toEqual([]);
});
