import { expect, test, type Page } from '@playwright/test';

const version = (page: Page) => page.evaluate(async () => {
  const src = document.querySelector<HTMLScriptElement>('script[type=module][src]')!.src;
  return /"v1"|`v1`|'v1'/.test(await (await fetch(src)).text()) ? 'v1' : 'v2';
});
const comeBack = (page: Page) => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

// Una sola prueba: el servidor pasa de v1 a v2 y no vuelve atrás.
test('con un despliegue nuevo avisa si hay algo a medias y, si no, se actualiza sola', async ({ page, request }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // ya abre desde la copia instalada
  expect(await page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  expect(await version(page)).toBe('v1');

  await page.goto('/personas?nueva=1');
  await page.getByLabel('Nombre').fill('Ana');
  await request.get('/__desplegar');
  await comeBack(page);
  await expect(page.getByText('Hay una versión nueva')).toBeAttached();
  await expect(page.getByLabel('Nombre')).toHaveValue('Ana'); // no se perdió lo escrito

  await page.getByRole('button', { name: 'Cerrar' }).click();
  const reloaded = page.waitForEvent('load');
  await comeBack(page);
  await reloaded;
  expect(await version(page)).toBe('v2');
  await expect(page.getByText('Hay una versión nueva')).toHaveCount(0);
});
