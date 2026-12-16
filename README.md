# Mis Raciones

Calculadora de porciones para todas las personas de la casa. Cada quien tiene su plan por raciones; se eligen los ingredientes de la comida y la app dice cuánto le toca a cada quien, en crudo y en cocido, y cuánto cocinar en total. Guarda el historial de comidas y de peso.

Es una herramienta casera y no reemplaza a un nutricionista.

## Qué hace la V1

- **Personas:** las que hagan falta, sin que todas tengan cuenta. Plan calculado por la app o cargado a mano desde el del nutricionista. Bajar de peso o mantener.
- **Hoy:** peso, entreno por persona y las cuatro comidas. Se ve a todos juntos o a una sola persona, cada quien con su plato, y se puede repetir la comida de otro día.
- **Alimentos:** 125 con búsqueda por sinónimos (palta, aguacate), conversión de gramos a raciones, lista de alimentos libres y alimentos propios.
- **Historial:** comidas tal como se calcularon ese día y curva de peso.
- **Cuentas por invitación**, con los datos de cada hogar aislados.
- **Opinar y Novedades:** cualquier cuenta manda opiniones, que quien administra lee en Ajustes, y ve los cambios por fecha y sección.
- **Se actualiza sola** cuando hay un despliegue nuevo, sin interrumpir lo que se esté haciendo.
- **Se instala en el teléfono** y permite descargar y cargar un respaldo.

El detalle y lo que sigue está en [docs/ESPECIFICACION.md](docs/ESPECIFICACION.md).

## Probarla

```bash
npm install
npm run dev
```

Sin configurar nada funciona en **modo local**: no pide cuenta y los datos quedan en ese navegador.

## Ponerla en línea

### 1. Supabase (cuentas y datos)

1. Crea un proyecto en [supabase.com](https://supabase.com).
2. En **SQL Editor**, ejecuta en orden los archivos de `supabase/migrations/`. Al actualizar la app, ejecuta solo los nuevos, **antes** de desplegar.
3. En **Authentication → Sign In / Providers → Email**, deja activo el registro y desactiva **Confirm email**. El registro abierto no es un problema: la base de datos rechaza toda cuenta sin invitación válida.
4. En **SQL Editor**, crea la invitación de la primera cuenta, que administra la app:
   ```sql
   select private.first_invitation();
   ```

### 2. Vercel

1. Importa este repositorio en [vercel.com/new](https://vercel.com/new). Detecta Vite solo.
2. Agrega las variables `SUPABASE_URL` y `SUPABASE_ANON_KEY`, con los datos de **Project Settings → API**. Usa la clave pública (*anon* o *publishable*), nunca la *service_role*.
3. Despliega y abre `https://tu-app.vercel.app/invitacion/CODIGO` con el código del paso anterior.

Desde **Ajustes** se invita a más cuentas, al mismo hogar o a uno nuevo. Cada enlace vale 7 días y un solo uso.

Las contraseñas olvidadas se cambian por ahora desde el panel de Supabase. El plan gratis no incluye copias de seguridad: conviene descargar un respaldo de vez en cuando.

## Desarrollo

| Comando | Qué hace |
|---|---|
| `npm test` | Motor de cálculo, respaldo y cola de guardado |
| `npm run test:e2e` | La app en un teléfono simulado, en modo local y con cuentas |
| `./scripts/test-db.sh` | Migración y permisos en un Postgres desechable (podman o docker) |
| `npm run build` | Compilación de producción |

- `src/lib`: cálculo puro, sin interfaz. `plan.ts` arma las raciones y `portions.ts` las convierte en cantidades.
- `src/data`: guardado local o en Supabase, detrás de la misma interfaz `Repo`.
- `src/pages` y `src/components`: interfaz.

### Antes de cada `push`

Cada `push` a `main` se despliega. Si cambia algo que se ve, agrégalo a `src/content/changelog.ts` en la entrada de ese día (o crea una arriba), con su sección y su tipo.

**Nunca subas datos reales** (respaldos, planes de nutricionistas, pesos): el repositorio es público.
