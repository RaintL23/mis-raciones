import { expect, test, type Page } from '@playwright/test';

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const user = { id: '00000000-0000-0000-0000-00000000000a', aud: 'authenticated', role: 'authenticated', email: 'ana@ejemplo.test', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const exp = Math.floor(Date.now() / 1000) + 3600;
const session = { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, exp })}.${b64({ x: 1 })}`, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r', user };
const person = { id: '10000000-0000-0000-0000-000000000001', name: 'Ana', color: '#257de0', sex: 'F', birth_date: '1995-03-10', height_cm: 165, start_kg: 70, goal_kg: 62, activity: 'light', goal: 'lose', plan_mode: 'auto', manual_plan: null, training_extra: true, archived: false };

async function fakeSupabase(page: Page) {
  const api = { down: false, admin: false, people: [person], meals: [] as unknown[], feedback: [] as Record<string, unknown>[], saved: [] as { path: string; body: unknown }[], signup: null as unknown };
  await page.route('http://supabase.test/**', async (route) => {
    const req = route.request();
    const { pathname, searchParams } = new URL(req.url());
    const json = (body: unknown, status = 200) => route.fulfill({ status, headers: cors, json: body });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (pathname === '/auth/v1/token') return req.postDataJSON().password === 'correcta1' ? json(session) : json({ code: 'invalid_credentials', msg: 'no' }, 400);
    if (pathname === '/auth/v1/signup') { api.signup = req.postDataJSON(); return json(session); }
    if (pathname === '/rest/v1/rpc/check_invitation') return json(req.postDataJSON().invite_code === 'buena' ? 'household' : null);
    if (req.method() === 'POST') {
      if (api.down) return route.abort();
      if (pathname === '/rest/v1/feedback') api.feedback.push(req.postDataJSON());
      api.saved.push({ path: pathname + '?' + searchParams, body: req.postDataJSON() });
      return route.fulfill({ status: 201, headers: cors });
    }
    if (req.method() === 'PATCH') { Object.assign(api.feedback[0], req.postDataJSON()); return route.fulfill({ status: 204, headers: cors }); }
    if (pathname === '/rest/v1/people') return json(api.people);
    if (pathname === '/rest/v1/meal_logs') return json(api.meals);
    if (pathname === '/rest/v1/app_admins') return json(api.admin ? [{ user_id: user.id }] : []);
    if (pathname === '/rest/v1/feedback') return json(api.feedback.map((f, i) => ({ id: String(i), email: user.email, done: false, created_at: '2026-12-15T12:00:00Z', ...f })));
    if (pathname === '/rest/v1/household_members') return json({ role: 'owner' });
    return json([]);
  });
  return api;
}
async function login(page: Page) {
  await page.goto('/');
  await page.getByLabel('Correo').fill(user.email);
  await page.getByLabel('Contraseña').fill('correcta1');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: 'Ana' })).toBeVisible();
}

test('sin cuenta solo se ve la entrada', async ({ page }) => {
  await fakeSupabase(page);
  await page.goto('/historial');
  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();
  await page.getByLabel('Correo').fill(user.email);
  await page.getByLabel('Contraseña').fill('otra');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('alert')).toContainText('incorrectos');
});

test('una invitación usada no deja registrarse y una válida sí', async ({ page }) => {
  const api = await fakeSupabase(page);
  await page.goto('/invitacion/vieja');
  await expect(page.getByText('no es válida')).toBeVisible();
  await expect(page.getByLabel('Correo')).toHaveCount(0);
  await page.goto('/invitacion/buena');
  await page.getByLabel('Correo').fill(user.email);
  await page.getByLabel('Contraseña').fill('correcta1');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.getByRole('heading', { name: 'Ana' })).toBeVisible();
  expect(api.signup).toMatchObject({ data: { invite_code: 'buena' } });
});

test('si se cae la conexión avisa y al reintentar guarda', async ({ page }) => {
  const api = await fakeSupabase(page);
  await login(page);
  api.down = true;
  await page.getByLabel('Peso de Ana en kilos').fill('69,4');
  await page.getByLabel('Peso de Ana en kilos').blur();
  await expect(page.getByRole('alert')).toContainText('sin guardar');
  api.down = false;
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(api.saved).toHaveLength(1);
  expect(api.saved[0].path).toContain('/rest/v1/weight_logs?on_conflict=person_id%2Cdate');
  expect(api.saved[0].body).toMatchObject({ person_id: person.id, kg: 69.4 });
});

test('al salir se borra la copia guardada en el dispositivo', async ({ page }) => {
  await fakeSupabase(page);
  await login(page);
  await page.getByRole('link', { name: 'Ajustes' }).click();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('mis-raciones')))).toEqual([]);
});

test('dos personas eligen a la vez desde teléfonos distintos', async ({ page }) => {
  const api = await fakeSupabase(page);
  const luis = { ...person, id: '10000000-0000-0000-0000-000000000002', name: 'Luis', sex: 'M', height_cm: 180, start_kg: 90, goal_kg: 80 };
  api.people = [person, luis];
  await login(page);
  await page.getByRole('tab', { name: /Almuerzo/ }).click();
  await page.getByRole('group', { name: 'Ver a' }).getByRole('button', { name: 'Ana' }).click();
  // mientras tanto, Luis guardó lo suyo desde otro teléfono
  const date = await page.evaluate(() => new Date().toLocaleDateString('sv'));
  api.meals = [{
    date, meal: 'alm',
    data: { mode: 'separate', shared: {}, byPerson: { [person.id]: {}, [luis.id]: { A: [{ id: 'papa', parts: 1 }] } }, absent: [] },
    snapshot: { people: [{ id: luis.id, name: 'Luis', color: '#257de0', lines: [{ group: 'A', food: 'Papa', main: '300 g crudo', sub: '' }] }] },
  }];
  await page.getByRole('button', { name: 'Elegir Almidón' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Yuca', exact: true }).click();
  await page.getByRole('button', { name: 'Listo' }).click();
  await page.getByRole('group', { name: 'Ver a' }).getByRole('button', { name: 'Todos' }).click();
  const starch = page.getByRole('region', { name: 'Almidón' });
  await expect(starch).toContainText('Yuca');
  await expect(starch).toContainText('Papa');
  expect(api.saved.at(-1)!.body).toMatchObject({ data: { byPerson: { [person.id]: { A: [{ id: 'yuca' }] }, [luis.id]: { A: [{ id: 'papa' }] } } } });
});

test('mandar una opinión, y si falla no se pierde el texto', async ({ page }) => {
  const api = await fakeSupabase(page);
  await login(page);
  await page.getByRole('button', { name: 'Opinar' }).click();
  await page.getByLabel('Cuéntanos').fill('Quiero una lista de compras');
  api.down = true;
  await page.getByRole('button', { name: 'Enviar' }).click();
  await expect(page.getByRole('alert')).toContainText('No se pudo enviar');
  await expect(page.getByLabel('Cuéntanos')).toHaveValue('Quiero una lista de compras');
  await page.screenshot({ path: 'test-results/opinar.png' });
  api.down = false;
  await page.getByRole('button', { name: 'Enviar' }).click();
  await expect(page.getByText('¡Gracias!')).toBeVisible();
  expect(api.feedback).toEqual([{ kind: 'idea', message: 'Quiero una lista de compras', page: '/', app_version: expect.any(String) }]);
});

test('solo quien administra lee las opiniones', async ({ page }) => {
  const api = await fakeSupabase(page);
  api.feedback = [{ kind: 'problem', message: 'No carga el historial', page: '/historial' }];
  await login(page);
  await page.getByRole('link', { name: 'Ajustes' }).click();
  await expect(page.getByRole('button', { name: 'Invitar a mi hogar' })).toBeVisible();
  await expect(page.getByText('No carga el historial')).toHaveCount(0);
  api.admin = true;
  await page.reload();
  await expect(page.getByText('No carga el historial')).toBeVisible();
  await page.getByRole('button', { name: 'Marcar como resuelta' }).click();
  await expect(page.getByRole('button', { name: 'Volver a abrir' })).toBeVisible();
});
