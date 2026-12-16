/**
 * Novedades que ve quien usa la app, de la más nueva a la más vieja.
 * Cada `push` a main se despliega: si cambia algo visible, va aquí, en la fecha de ese día.
 * Se escribe para quien cocina, no para quien programa. Sin nombres ni datos reales.
 */
export const AREAS = ['Comidas', 'Personas y peso', 'Alimentos', 'Historial', 'Cuentas', 'La app'] as const;
export type Area = (typeof AREAS)[number];
export type ChangeType = 'new' | 'better' | 'fixed';
export const CHANGE_LABEL: Record<ChangeType, string> = { new: 'Nuevo', better: 'Mejora', fixed: 'Arreglo' };

export interface Release {
  date: string;
  changes: { area: Area; type: ChangeType; text: string }[];
}

export const CHANGELOG: Release[] = [
  {
    date: '2026-12-15',
    changes: [
      { area: 'Comidas', type: 'better', text: 'Elige arriba a una persona y toda la pantalla es solo suya: su peso, su plato y su resumen. La app recuerda a quién elegiste.' },
      { area: 'Comidas', type: 'better', text: 'Para comer cosas distintas ya no hay que cambiar de modo: lo que cambias en el plato de una persona no toca el de los demás.' },
      { area: 'Comidas', type: 'new', text: 'Al elegir un alimento puedes decir para quién es, sin salir de la lista.' },
      { area: 'Comidas', type: 'new', text: 'Botón para comer lo mismo que otra persona.' },
      { area: 'Comidas', type: 'fixed', text: 'Si dos personas eligen su comida a la vez desde teléfonos distintos, se guardan las dos.' },
      { area: 'La app', type: 'new', text: 'La app se actualiza sola cuando hay una versión nueva, sin interrumpir lo que estés haciendo.' },
      { area: 'La app', type: 'new', text: 'Botón «Opinar» para contar qué falta o qué no funciona.' },
      { area: 'La app', type: 'new', text: 'Esta lista de novedades.' },
      { area: 'Comidas', type: 'new', text: 'Primera versión: cuánto le toca a cada quien, en crudo y cocido, y cuánto cocinar en total.' },
      { area: 'Personas y peso', type: 'new', text: 'Registra a cualquier persona, con plan calculado por la app o cargado desde el del nutricionista.' },
      { area: 'Alimentos', type: 'new', text: '125 alimentos con sinónimos, alimentos propios y conversión de gramos a raciones.' },
      { area: 'Historial', type: 'new', text: 'Comidas día por día y curva de peso.' },
      { area: 'Cuentas', type: 'new', text: 'Cuentas por invitación, con los datos de cada hogar separados.' },
    ],
  },
];

/** Cambia cuando hay algo nuevo, aunque sea el mismo día. */
export const LATEST_ID = `${CHANGELOG[0].date}#${CHANGELOG[0].changes.length}`;
