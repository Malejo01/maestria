# LS382 · Teclado del celular

Se revisaron los ~155 `<input>`, `<textarea>` y `<Campo>` de `app/` y `components/` (sin contar casillas, radios ni archivos) contra: `type` e `inputMode` correctos, `autoComplete` (activo en nombre y mail, `off` en respuestas del quiz y códigos), `autoCapitalize` y `spellCheck` apagados en códigos, y `enterKeyHint`.

## Ya estaba bien

- **Respuesta numérica del quiz** (`components/quiz-answer-inputs/numeric-input.tsx`): `type="text"` con `inputMode="decimal"` (con la barra matemática, `text`) y `autoComplete="off"`. Acepta coma decimal; no se tocó. Hay una guardia que prohíbe que un campo con teclado decimal sea `type="number"` (varios navegadores rechazan la coma).
- Código de grupo en la portada y en la bienvenida (`campo-codigo`, `bienvenida`): `autoComplete="off"`, `autoCapitalize="characters"`, `spellCheck={false}`.
- Ingreso por mail: `type="email"`, `inputMode="email"`, `autoComplete="email"`; el código del mail: `inputMode="numeric"`, `autoComplete="one-time-code"`.
- Nombre del invitado al entrar a un grupo: `autoComplete="name"`.
- Fechas: `type="date"` (y `datetime-local` en «mandar tarea»). Cantidades enteras (edad, cantidad de preguntas, cupos): `type="number"` con `inputMode="numeric"`: no necesitan coma.
- Notas y montos (`correcciones`, `editar-guardada`, `traer-de-examen-viejo`, `gasto-anuncios`): `inputMode="decimal"` en `text`.

## Corregido

| Campo | Qué faltaba |
|---|---|
| Código para sumarse a un grupo (`components/alumno/mis-aulas.tsx`) | `autoCapitalize="characters"`, `spellCheck={false}`, `enterKeyHint="go"` (ya manda con Enter). |
| Código de descuento (`components/pagos/resumen-de-pago.tsx`) | `autoComplete="off"`, `autoCapitalize="characters"`, `spellCheck={false}`, `enterKeyHint="done"`. |
| Códigos de admin (`components/admin/codigos.tsx`, `compartir-programa.tsx`) | `autoCapitalize="characters"`, `spellCheck={false}` (y `autoComplete="off"` en `codigos`). |
| Códigos de entrada (`campo-codigo`, `bienvenida`) | `enterKeyHint="go"`. |
| Ingreso por mail (`ingreso-con-email`) | mail: `autoCapitalize="none"`, `spellCheck={false}`, `enterKeyHint="go"`; código: `enterKeyHint="go"`. |
| Nombre en el link del grupo (`link-de-grupo`) | `enterKeyHint="go"`. |
| Cambiar el nombre de la materia personal (`autodidacta/cambiar-nombre`) | `autoComplete="name"`, `enterKeyHint="done"`. |
| Buscadores (barra, alumnos, banco, elegir alumnos, planilla, mis grupos, plan oficial, «cómo hago») | `enterKeyHint="search"` (y `autoComplete="off"` donde faltaba). |
| Respuesta corta y ensayo del quiz (`short-answer-input`, `essay-input`) | `autoComplete="off"`. |

## Guardia

`tests/teclado-movil.test.ts` (16 tests, lee la fuente con un lector de etiquetas JSX que no se confunde con `{…}` ni con comillas): respuesta numérica (`text` + `decimal` + `off`); ningún campo `decimal` es `type="number"`; las tres respuestas escritas del quiz no autocompletan; los 6 códigos llevan `off` + `characters` + `spellCheck` apagado; las teclas «go»/«done» de códigos, mail y nombre; el ingreso por mail; el nombre como `name`; todo buscador (`type="search"` o `combobox`) lleva `enterKeyHint="search"` y `autoComplete="off"`; las fechas son `type="date"`.

## Dudosos (no se tocaron)

| Dónde | Duda |
|---|---|
| Formularios de docente con muchos campos (`agregar-alumno`, `teacher-quiz-review`, wizard del temario) | Sin `enterKeyHint`: son campos de varios renglones o de un formulario largo, donde «siguiente» (el valor por defecto) es lo correcto. |
| Nombre de un alumno cargado por el docente (`agregar-alumno`) | No lleva `autoComplete="name"` a propósito: es el nombre de otra persona, no el de quien escribe. |
| Filtros de «Mis materias» | Son filtros en vivo sin enviar; no llevan `enterKeyHint`. |
| `components/quiz-mode-dialog.tsx`, `share-quiz-dialog.tsx` (cantidad, cupos) | `type="number"` con `inputMode="numeric"`: enteros; cambiar a `text` no aporta. |
