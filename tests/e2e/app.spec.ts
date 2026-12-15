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

test('cada quien con su plato y alguien que no come', async ({ page }) => {
  await page.getByRole('button', { name: 'Cada quien lo suyo' }).click();
  await pick(page, 'Almidón', ['Arroz blanco']);
  await page.getByRole('button', { name: 'Plato de Luis' }).click();
  await pick(page, 'Almidón', ['Pan de panadería']);
  const starch = page.getByRole('region', { name: 'Almidón' });
  await expect(starch).toContainText('Pan de panadería');
  await expect(starch).not.toContainText('Arroz blanco');
  await page.screenshot({ path: 'test-results/separado.png', fullPage: true });
  await page.getByRole('group', { name: 'Plato de' }).getByRole('button', { name: 'Plato de Ana' }).click();
  await expect(starch).toContainText('Arroz blanco');
  await page.getByRole('button', { name: 'Luis', exact: true }).click();
  await expect(page.getByText('Resumen del día').locator('..')).not.toContainText('Pan de panadería');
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
  for (const path of ['/', '/historial', '/alimentos', '/alimentos?ver=libres', '/personas', '/ajustes']) {
    await page.goto(path);
    await expect(page.getByRole('main')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
  }
});
