# LS488 · Textos de interfaz fuera de `lib/textos.ts`

## Guardia

No había una que cubriera esto (`avisos-en-textos`, `textos-gramatica` y `textos-plurales` revisan los textos que ya están en `lib/textos.ts`). Nueva: `tests/textos-en-un-solo-lugar.test.ts`, con el compilador de TypeScript sobre `app/**` y `components/**` (sin `components/ui` ni tests). Cuenta por archivo: texto de un elemento JSX, `title`/`placeholder`/`alt`/`aria-label` literales y el primer argumento de `toast(...)`. Fuera de la regla: la marca (MaestrIA), `&nbsp;`, símbolos, variables de entorno y nombres de archivo. Lo que hay queda en `SUELTOS` con su cantidad exacta y motivo; solo puede achicarse.

## Estado

Al empezar había 416 textos sueltos en 28 archivos. Movidos sin cambiar la redacción (nuevo bloque `TEXTOS_SUELTOS` en `lib/textos.ts`, y los filtros de «Mis materias» que ya existían en `ETIQUETAS_ACCESIBLES.filtrosDeMaterias`):

- `answer-recap.tsx` («Tu respuesta», «Respuesta correcta»)
- `loading-screen.tsx` («Preparando tu cuestionario»)
- `multiple-choice-input.tsx` (title «Marcar como respuesta correcta»)
- `quiz-answer-inputs/index.tsx` («No se pudo mostrar el campo de respuesta…»)
- `results-screen.tsx` y `subject-content.tsx` (los `title`)
- `mis-materias.tsx` (los 3 placeholders «Filtrar por…»)

Quedan 23 archivos en la lista:
- Con motivo propio (no se mueven): 2 páginas legales (`privacidad`, `terminos`, 124 textos de prosa legal), el panel de admin (5 archivos), el ingreso de desarrollo (staging) y `global-error.tsx` (última página, sin dependencias a propósito).
- Deuda (15 archivos, unos 180 textos): `curriculum-selector`, `quiz-engine`, `teacher-quiz-review`, `explanation-modal`, `results-screen`, `diagnostic-*`, `docente/mis-materias`, `classroom-student-dialog`, `numeric-input`, `feedback-button`, `subject-content`, `vista.tsx` del diagnóstico. No los moví por volumen: cada pantalla necesita revisar sus pruebas. Se achica de a una pantalla.

No toqué «No pudimos conectarnos para corregir.» ni «No pudimos sumarte» (LS487, prog-a).

## Fuera de alcance de la guardia (propuesta)

- Los mensajes de error de `app/api/**` (`'No pudimos…'`, `'No se pudo…'`, unos 35 en el barrido) son textos que el cliente muestra al usuario, escritos en las rutas. Moverlos a `lib/textos.ts` es una tanda aparte; una guardia análoga sobre `NextResponse.json({ error: '…' })` se puede sumar después.
- Los `description`/`title` que se pasan como prop a componentes (por ejemplo `QuizModeDialog`) y los textos en strings de JS (`const x = 'Texto'`) no los ve esta guardia.

## Para Mauro

Textos nuevos en `lib/textos.ts` (`TEXTOS_SUELTOS`, misma redacción que antes): los 7 de arriba. Nada visible cambia. Sin textos reescritos; sin cosas raras que anotar, salvo que `quiz-engine` usa «Si» sin tilde en un botón («Sí»), a revisar.
