# EQC1.0-C · Todos los tipos de pregunta, respondidos por el alumno

Staging local :3400, 26/12. Spec: `e2e/eqc1-tipos-del-alumno.spec.ts`. En curso: se completa a medida que avanza.

## Hallazgos

### P1 · Respuesta sin calificar cuenta como error: queda en «Errores que se repiten» (confirmado)
- Tipo: ensayo (y corta sin calificar). Visto a 390, alumna con las 12 calificables bien.
- Qué pasa: en Mi progreso dice «Errores que se repiten (1)», por el tema del ensayo, que está «En corrección».
- Esperado: nada; lo sin calificar no es un error.
- Causa: `components/quiz-overlay.tsx:56` usa `!a.isCorrect` (lo sin calificar trae `isCorrect: false`); `:89` suma el punto débil, que `app/(app)/history/historial-cliente.tsx:182` pasa a la base (`student_misconceptions`, que también lee la ficha del docente).

## Sobre el recorrido de la alumna (390, dedo, todo bien)
13 preguntas respondidas. Nota y aciertos coinciden entre pantalla (10/10 por ahora, 12 de 12), Mi progreso y `quiz_attempts`/`quiz_answers` (12 correct, 0 incorrect, 1 ungraded).
