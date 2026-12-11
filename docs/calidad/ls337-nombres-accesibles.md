# LS337 · Nombres accesibles de los controles

Barrido de `app/` y `components/` (362 archivos `.tsx` sin tests) buscando controles sin nombre accesible: `<input>`, `<select>`, `<textarea>` y botones de solo ícono, más los componentes que los envuelven (`Input`, `Textarea`, `Checkbox`, `Interruptor`, `CampoDeUnaLinea`, `Boton`, `Button`).

## Cómo se buscó

Con el compilador de TypeScript (no con regex), en `tests/lib/nombres-accesibles.ts`. Un control tiene nombre si tiene `aria-label`, `aria-labelledby` o `title`; si un `<label htmlFor>` apunta a su `id`; o si lo envuelve un `<label>` (o un componente local que dibuja un `<label>` alrededor de `children`, como el `Campo` de la revisión del cuestionario). En un botón cuenta el texto, una expresión de texto (`{titulo}`, `{T.x}`) o un hijo con nombre. El `placeholder` solo no es nombre: desaparece al escribir.

La primera pasada marcó 35 casos y se revisaron uno por uno. 18 eran falsos positivos de la herramienta (por ejemplo, el `Selector` del banco de preguntas es un componente local con su `<label>`, y los `Campo` locales de la revisión envuelven al input); se afinó el analizador y quedaron 16.

## Reales (6), corregidos

| Dónde | Qué faltaba | Arreglo |
|---|---|---|
| `components/docente/mis-materias.tsx` (filtros): nombre, nivel, carrera | solo `placeholder` | `aria-label` desde `ETIQUETAS_ACCESIBLES.filtrosDeMaterias` (empieza igual que la pista visible, WCAG 2.5.3) |
| ídem, el `<select>` del tipo de preguntas | ningún nombre (la primera opción es «Tipo de preguntas (todos)») | `aria-label` «Tipo de preguntas» |
| ídem, el campo de fecha | ningún nombre ni pista | `aria-label` «Materias creadas desde» |
| `components/teacher-quiz-review.tsx` (aviso de «pedir otra pregunta») | `Textarea` con solo `placeholder` | `aria-label` «Qué no te convenció (opcional)» |

Botones de solo ícono sin nombre: no hay. Los íconos del repo ya van con `aria-hidden` o dentro de botones con texto o `aria-label`.

## Excepciones justificadas (10), en la guardia

Son envoltorios que reciben el nombre de quien los usa (y a quien los usa sí se le exige), un input `hidden` con `display: none` (fuera del árbol de accesibilidad), el botón de `elegir-rol.tsx` cuyo texto lo dibuja un componente hijo, y `CampoNumerico` de la revisión, que siempre va dentro de un `<Campo label>`. Cada una está en `tests/nombres-accesibles.test.ts` con su razón; si una deja de coincidir, el test falla (no quedan excepciones viejas).

## Guardia

`tests/nombres-accesibles.test.ts`: exige nombre en todo control (menos las excepciones), exige que cada excepción siga coincidiendo y traiga razón, e incluye un autotest del analizador (11 casos: input con y sin nombre, label que apunta a otro id, placeholder solo, spread, ocultos, label local, botón de ícono con y sin `aria-label`/`title`/`sr-only`, variable de texto vs variable con pinta de ícono).

## Para Mauro

- Textos nuevos en `lib/textos.ts` (`ETIQUETAS_ACCESIBLES.filtrosDeMaterias` y `motivoDeRegeneracion`): revisar la redacción.
- Detalle que no se tocó: en la revisión de un cuestionario con respuesta calculada, el rango de cada variable (mínimo y máximo) son dos `Input` dentro de un solo `<Campo>`: los dos se anuncian con el mismo nombre. Si querés distinguirlos, hace falta un nombre por lado («mínimo», «máximo»).
- Lo que la guardia no puede ver: un `aria-label` o un texto que existe pero no dice nada útil. Esto es nombre presente, no nombre bueno.
