# Especificación

## Idea

La V1 es la calculadora HTML original, mejorada: mismas raciones y cantidades, para cualquier persona, desde cualquier dispositivo y con historial. Lo que antes se preguntaba en un chat se resuelve con botones.

## Reglas de cálculo

1. **Gasto:** Mifflin-St Jeor por el factor de actividad (1,2 / 1,375 / 1,55 / 1,725).
2. **Objetivo:** para bajar, 400 kcal menos en mujeres y 500 en hombres, con mínimos de 1200 y 1500. Para mantener, el gasto completo. Al llegar a la meta se pasa solo a mantener.
3. **Raciones:** se parte de un reparto por comidas para un cuerpo de referencia y se ajusta. Al subir se alternan almidón y grasa. Al bajar se quita primero grasa y luego almidón.
4. **Proteína:** 0,112 raciones por kg, entre 5 y 13. Usa el mayor entre el peso inicial y el actual, para que no baje al adelgazar, con tope en el peso de IMC 27.
5. **Cambios permitidos:** en el desayuno, un lácteo ocupa el lugar de 1 proteína. En la merienda sin entreno, un almidón ocupa el de 1 fruta. Con entreno, se suma 1 almidón.
6. **Alimentos de varios grupos:** granos, lácteos enteros, medialunas o salchichas descuentan solos la proteína o la grasa que aportan. Si aportan más de lo que hay en la comida, la app avisa.
7. **Plan manual:** se respeta tal cual y no cambia con el peso.

La app **no calcula** planes para menores de 18 años, ni para bajar de peso con IMC, actual o de meta, menor de 18,5. En esos casos pide el plan de un profesional.

`tests/fixtures/legacy.json` guarda resultados de la calculadora original: la V1 debe dar lo mismo en los dos cuerpos de referencia. Cambian a propósito dos cosas: la proteína se adapta al cuerpo, y los huevos y similares salen siempre enteros.

### Pendiente de validar con un nutricionista

- Las reglas 2 a 4 para cuerpos distintos a los de referencia.
- **Pescado blanco:** la calculadora original usa 32 g cocidos por ración; la lista de intercambios dice 70 g. Se conservó el valor original.
- **Ricotta:** 60 g en la original, 30 g en la lista. **Quinoa:** 65 g cocidos en la original, 40 g en la lista.
- La grasa que se descuenta por la salchicha, los embutidos y el queso amarillo (1 por ración) es una estimación.

## Datos

Una **cuenta** pertenece a un **hogar**. Las **personas** son del hogar y no necesitan cuenta. Cada comida guarda lo elegido y las cantidades calculadas en ese momento, así el historial no cambia si después cambia el perfil.

Cada persona tiene su plato. Al guardar se une con lo que ya está en la base: solo se reemplaza el plato de quien se cambió en ese dispositivo, así dos cuentas pueden elegir a la vez. Si ambas cambian el plato de la misma persona, queda el último cambio.

## V2

- Platos y recetas propias: guardar una lasaña o una sopa y saber cuánto servir a cada quien.
- Armar una comida desde lo que hay: "tengo 2 medialunas y 3 huevos".
- Compensar en el resto del día cuando una comida se pasó en un grupo.
- Favoritos, lista de compras y reporte para el nutricionista.
- Recuperar la contraseña por correo.

## Algún día, quizás

Fuera del plan y sin nada implementado: describir una comida con texto libre y que una IA la convierta en raciones. Todo lo anterior tiene que poder hacerse con botones, sin depender de esto.
