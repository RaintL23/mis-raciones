import { expect, test, type Page } from '@playwright/test';

async function addPerson(page: Page, p: { name: string; sex: 'F' | 'M'; cm: string; kg: string; goal: string }) {
  await page.goto('/personas?nueva=1');
  await page.getByLabel('Nombre').fill(p.name);
  await page.getByLabel('Sexo (para el cálculo)').selectOption(p.sex);
  await page.getByLabel('Fecha de nacimiento').fill('1995-03-10');
  await page.getByLabel('Talla (cm)').fill(p.cm);
  await page.getByLabel('Peso al empezar (kg)').fill(p.kg);
  await page.getByLabel('Meta (kg)').fill(p.goal);
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('heading', { name: p.name })).toBeVisible();
}
const pick = async (page: Page, group: string, foods: string[]) => {
  await page.getByRole('button', { name: new RegExp(`(Elegir|Cambiar) ${group}`) }).click();
  for (const f of foods) await page.getByRole('dialog').getByRole('button', { name: f, exact: true }).click();
  await page.getByRole('button', { name: 'Listo' }).click();
};

test.beforeEach(async ({ page }) => {
  await addPerson(page, { name: 'Ana', sex: 'F', cm: '165', kg: '70', goal: '62' });
  await addPerson(page, { name: 'Luis', sex: 'M', cm: '180', kg: '90', goal: '80' });
  await page.goto('/');
  await page.getByRole('tab', { name: /Almuerzo/ }).click();
});

test('elegir el almuerzo, recargar y verlo en el historial', async ({ page }) => {
  await pick(page, 'Almidón', ['Arroz blanco', 'Garbanzos']);
  await pick(page, 'Carne', ['Pechuga de pollo o pavo']);
  await expect(page.getByRole('region', { name: 'Almidón' })).toContainText('Total a cocinar');
  await expect(page.getByText('la carne bajó un poco')).toBeVisible();
  await page.screenshot({ path: 'test-results/almuerzo.png', fullPage: true });
  await page.reload();
  await page.getByRole('tab', { name: /Almuerzo/ }).click();
  await expect(page.getByRole('region', { name: 'Almidón' })).toContainText('Garbanzos');
  await page.getByRole('link', { name: 'Historial' }).click();
  await page.locator('summary', { hasText: 'almuerzo' }).click();
  await expect(page.getByText('Pechuga de pollo o pavo').first()).toBeVisible();
});

const ver = (page: Page, who: string) => page.getByRole('group', { name: 'Ver a' }).getByRole('button', { name: who }).click();

test('cada quien con su plato, desde su propia pantalla', async ({ page }) => {
  const starch = page.getByRole('region', { name: 'Almidón' });
  await pick(page, 'Almidón', ['Arroz blanco']);
  await ver(page, 'Luis');
  await expect(page.getByRole('region', { name: 'Ana', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Quitar Arroz blanco' }).click();
  await pick(page, 'Almidón', ['Pan de panadería']);
  await expect(starch).not.toContainText('Arroz blanco');
  await page.screenshot({ path: 'test-results/persona-sola.png', fullPage: true });
  await ver(page, 'Ana');
  await expect(starch).toContainText('Arroz blanco');
  await expect(starch).not.toContainText('Pan de panadería');
  // al recargar sigue en la misma persona y comida
  await page.reload();
  await expect(starch).toContainText('Arroz blanco');
  await expect(page.getByRole('heading', { name: 'Resumen del día de Ana' })).toBeVisible();
  await ver(page, 'Todos');
  await expect(starch).toContainText('Arroz blanco');
  await expect(starch).toContainText('Pan de panadería');
  await page.screenshot({ path: 'test-results/separado.png', fullPage: true });
  await ver(page, 'Luis');
  await page.getByRole('button', { name: 'Lo mismo que Ana' }).click();
  await expect(starch).toContainText('Arroz blanco');
  await expect(page.getByRole('button', { name: 'Lo mismo que Ana' })).toHaveCount(0);
});

test('elegir para cada quien sin salir de la lista', async ({ page }) => {
  await page.getByRole('button', { name: 'Elegir Almidón' }).click();
  const dialog = page.getByRole('dialog');
  const para = dialog.getByRole('group', { name: 'Para' });
  await para.getByRole('button', { name: 'Ana' }).click();
  await dialog.getByRole('button', { name: 'Papa', exact: true }).click();
  await page.getByRole('button', { name: 'Listo' }).click();
  const starch = page.getByRole('region', { name: 'Almidón' });
  await expect(page.getByRole('tab', { name: /Almuerzo/ })).toContainText('falta Luis');
  await starch.getByRole('button', { name: 'Elegir almidón para Luis' }).click();
  await dialog.getByRole('button', { name: 'Yuca', exact: true }).click();
  await para.getByRole('button', { name: 'Todos' }).click();
  await expect(dialog.getByRole('button', { name: 'Ana: Papa' })).toHaveAttribute('aria-pressed', 'false');
  await page.screenshot({ path: 'test-results/elegir.png' });
  await page.getByRole('button', { name: 'Listo' }).click();
  await expect(page.getByRole('tab', { name: /Almuerzo/ })).toContainText('elegida');
  await expect(starch).toContainText('Papa');
  await expect(starch).toContainText('Yuca');
});

test('alguien que no come en casa', async ({ page }) => {
  await pick(page, 'Almidón', ['Arroz blanco']);
  await ver(page, 'Luis');
  await page.getByRole('button', { name: 'No come en casa' }).click();
  await expect(page.getByRole('region', { name: 'Almidón' })).toHaveCount(0);
  await ver(page, 'Todos');
  await expect(page.getByText('No come en casa: Luis.')).toBeVisible();
  const summary = page.getByRole('heading', { name: 'Resumen del día' }).locator('..');
  await expect(summary).toContainText('Ana');
  await expect(summary).not.toContainText('Luis');
});

test('novedades por fecha y categoría', async ({ page }) => {
  await page.getByRole('link', { name: 'Novedades (hay cambios nuevos)' }).click();
  await expect(page.getByRole('heading', { name: '15 de diciembre de 2026' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Comidas' })).toBeVisible();
  await page.screenshot({ path: 'test-results/novedades.png', fullPage: true });
  await page.reload();
  await expect(page.getByRole('link', { name: 'Novedades', exact: true })).toBeVisible();
});

test('el entreno es de cada persona', async ({ page }) => {
  await page.getByRole('tab', { name: /Merienda/ }).click();
  await page.getByRole('region', { name: 'Ana', exact: true }).getByRole('button', { name: 'Entrena' }).click();
  const starch = page.getByRole('region', { name: 'Almidón' });
  await expect(starch).toContainText('Ana 1');
  await expect(starch).toContainText('Luis 0');
});

test('agregar un alimento propio desde la búsqueda', async ({ page }) => {
  await page.getByRole('button', { name: 'Elegir Almidón' }).click();
  await page.getByLabel('Buscar alimento').fill('Fainá');
  await page.getByRole('button', { name: '+ Alimento nuevo' }).click();
  await page.getByRole('button', { name: 'Tal cual' }).click();
  await page.getByLabel('Cantidad').fill('35');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await page.getByRole('button', { name: 'Listo' }).click();
  await expect(page.getByRole('region', { name: 'Almidón' })).toContainText('Fainá');
});

test('buscar por sinónimo y convertir gramos en raciones', async ({ page }) => {
  await page.goto('/alimentos');
  await page.getByLabel('Buscar alimento').fill('palta');
  await expect(page.getByRole('button', { name: /Aguacate/ })).toBeVisible();
  await page.getByLabel('Buscar alimento').fill('harina pan');
  await page.getByRole('button', { name: /Arepa/ }).first().click();
  await page.getByLabel('Tengo (g)').fill('100');
  await expect(page.getByText('2,5 raciones')).toBeVisible();
  await page.screenshot({ path: 'test-results/detalle.png' });
});

test('registrar pesos dibuja la curva', async ({ page }) => {
  const day = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  await page.goto(`/?fecha=${day(30)}`);
  await page.getByRole('button', { name: 'El peso de Ana sigue igual' }).click();
  for (const [n, kg] of [[20, '69,2'], [10, '68,9'], [0, '68,1']] as const) {
    await page.goto(`/?fecha=${day(n)}`);
    await page.getByLabel('Peso de Ana en kilos').fill(kg);
    await page.getByLabel('Peso de Ana en kilos').blur();
  }
  await page.goto('/historial');
  await expect(page.getByRole('img', { name: /Peso de Ana: de 70 a 68,1 kg/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: 'test-results/historial.png', fullPage: true });
});

test('no arma un plan con una meta de bajo peso', async ({ page }) => {
  await page.goto('/personas?nueva=1');
  await page.getByLabel('Nombre').fill('Eva');
  await page.getByLabel('Fecha de nacimiento').fill('1995-03-10');
  await page.getByLabel('Talla (cm)').fill('165');
  await page.getByLabel('Peso al empezar (kg)').fill('55');
  await page.getByLabel('Meta (kg)').fill('45');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('alert')).toContainText('por debajo de un peso saludable');
  await page.getByRole('button', { name: 'Plan del nutricionista' }).click();
  await page.screenshot({ path: 'test-results/persona.png' });
});

test('ninguna pantalla se desborda a lo ancho', async ({ page }) => {
  for (const path of ['/', '/historial', '/alimentos', '/alimentos?ver=libres', '/personas', '/ajustes', '/novedades']) {
    await page.goto(path);
    await expect(page.getByRole('main')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
  }
});
