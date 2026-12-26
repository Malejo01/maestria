# EQC1.0-C · Todos los tipos de pregunta, respondidos por el alumno

Staging local :3400, 26/12. Spec: `e2e/eqc1-tipos-del-alumno.spec.ts`. Primera pasada completa hecha; corre una segunda (explicación desde resultados).

## Hallazgos confirmados

### P1 · Lo sin calificar cuenta como error y queda en «Errores que se repiten»
- Ensayo (y corta sin calificar). 390, alumna con todo lo calificable bien.
- Pasa: Mi progreso dice «Errores que se repiten (1)», por el tema del ensayo, que está «En corrección».
- Esperado: lo sin calificar no es un error.
- Causa (confirmado en pantalla y código): `components/quiz-overlay.tsx:56` usa `!a.isCorrect`; `:89` suma el punto débil y `app/(app)/history/historial-cliente.tsx:182` lo pasa a `student_misconceptions` (la ficha del docente lo lee).
- Sospecha, sin ejecutar: en un diagnóstico (todo sin calificar en el navegador) entrarían todos los temas y se cortaría la racha local (`quiz-overlay.tsx:61-63`).

### P2 · «Correcta: …» con contraste insuficiente (axe serious)
- Emparejamiento y ordenamiento, respondidos mal, 390 y 1280.
- `components/quiz-answer-inputs/matching-input.tsx:78` y `ordering-input.tsx:122`: `text-logrado` sobre `bg-flojo/10`.

### P2 · La pareja elegida se lee cortada en la lista
- Emparejamiento, 390: «Absorbe el agua y las sales minerales del suelo» necesita 312 px y entran 276.
- `components/quiz-answer-inputs/matching-input.tsx:60` (`<select>` nativo de una línea).

### P2 · Calculada: la correcta de 280,5 pesos se escribe «561/2 (280,5)»
- Calculada, mal, 390 y 1280. Junto al campo dice «561/2 (280,5)» y en «Respuesta correcta», «280,5».
- `components/quiz-answer-inputs/numeric-input.tsx:204` (`respuestaNumerica` convierte el decimal en fracción, `lib/numeros.ts:133`).

### P3 · Botón «Ocultar» de la pista de atajos de 43x18
- Opción múltiple y verdadero/falso, 1280. `components/quiz-atajos.tsx` (~125-137).

### P3 · Mi progreso: el número queda solo en un renglón antes del enunciado largo
- `components/alumno/progreso/detalle-del-intento.tsx:93`.

### P3 · Sin calificar en una tarea: no muestra la respuesta esperada ni explicación
- El comentario `components/quiz-engine.tsx:1217` dice que sí; en tareas la pregunta llega sin clave (`lib/pregunta-alumno.ts`). No filtrar la clave está bien; el comentario es el que no vale ahí.
