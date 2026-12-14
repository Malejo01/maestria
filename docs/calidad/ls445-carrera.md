# LS445 · ¿El campo vacío en la pregunta 2 del diagnóstico es del spec o de la app? (12/12/2026)

Contexto: BR5, corrida 4 con IA real. En el diagnóstico de Agus (390, «Me preparo solo», `devolucion: 'al_final'`) la pregunta 2 de 19 quedó con el campo vacío y «Siguiente» deshabilitado 150 s. Es el mismo síntoma que LS317 (`docs/calidad/ls317-respuesta-corta.md`).

**Veredicto: no hay evidencia de un bug en la app. La carrera más probable es del spec. Un riesgo menor para una persona real queda abierto, sin reproducirse.** Sin IA, sin tocar código de la app.

## Qué dice el código

- Cada pregunta es un montaje nuevo: `<QuizQuestionRunner key={`${currentIndex}:${question.id}`} …>` (`components/quiz-engine.tsx`, al final de `QuizEngine`). No hay ningún `useEffect` que limpie la respuesta al cambiar de pregunta, así que no hay un efecto «que corra después» y pise lo escrito. El estado de la respuesta nace vacío en cada montaje.
- `ShortAnswerInput` es un `<textarea>` controlado. Con la pregunta ya enviada o en corrección (`disabled`), el campo queda deshabilitado, no editable.
- Las verificaciones de pregunta (`verificar_pregunta`) corren en el servidor al generar (`app/api/generate-quiz`, `lib/quiz-generation.ts`). El cliente no reemplaza preguntas después de mostrarlas (`updateQuestions` solo se usa en la edición del docente).

## Qué se probó (tests de componente, todos verdes sin tocar la app)

En `components/quiz-engine-respuesta-corta-diagnostico.test.tsx` (los 3 de LS317 más 3 nuevos de LS445):

1. Clic en «Siguiente» y escritura encadenados en el mismo tick: lo de después del montaje queda (`13`) y habilita «Terminar».
2. Un render pendiente y 50 ms de espera después de montar la 2: lo escrito (`7`) no se borra.
3. `fireEvent.input` (lo que hace el `fill` de Playwright): el valor entra y habilita «Terminar».

No hubo test rojo: no hay nada que arreglar en la app.

## Lo que muestra el trace de la corrida 4 (`pw-br5-real/…/trace.zip`)

- La pregunta 1 también era una respuesta corta (se llenó con `fill('1')`). Al apretar «Siguiente» la pantalla pasó por **«Corrigiendo tu respuesta…»** (1 llamada a `grading`, haiku) y recién después apareció la 2.
- El `waitFor` de `contestar` de la pregunta 2 se resolvió a los 5 ms de ese estado y el `fill` a los 16 ms: o sobre la pregunta 1, todavía montada mientras se corregía, o sobre la 2 recién montada. Los snapshots del trace no guardan el valor del campo en ese instante, así que no se puede distinguir cuál.
- En la pregunta 2 el textarea final es único en la página (`value=""`): no había otro campo que se llevara el `1`.
- Todo el tramo pregunta 2 (waitFor, fill, clic en «Siguiente») ocurrió en unos 40 ms. Ninguna persona escribe así.

Mi lectura: el helper contesta antes de que la pregunta 2 esté estable y el reintento no existe (si el campo queda vacío, solo espera 150 s a que «Siguiente» se habilite). Es una carrera del spec contra `next dev` (montaje, Fast Refresh, la corrección de la 1). Es una hipótesis: no pude confirmarla sin un navegador y sin IA.

## Riesgo para una persona real (abierto, no reproducido)

Quien aprieta «Siguiente» en una respuesta corta ve «Corrigiendo tu respuesta…» (la pregunta 1 queda deshabilitada hasta que llega la corrección). Si escribe en la 1 durante ese momento, no se guarda (el campo está deshabilitado) y no hay dónde escribir en la 2 hasta que aparece. No pierde lo ya escrito en la 2, porque todavía no la ve.

## Qué se cambia en el spec (rama `bp/bp2-br5`)

`e2e/bp-ayudas.ts`: `responderSinDevolucion` envuelve «contestar y esperar que «Siguiente» o «Terminar» se habilite» en `toPass`, para reintentar la respuesta si el campo quedó vacío. Cuando el campo sigue vacío después del reintento, guarda un diagnóstico (cantidad de campos en la página, cuál tiene el foco, si hay un diálogo abierto), como pedía LS317, para decidirlo con una corrida más.

## Para decidir después

- Una corrida con IA real contra `next build && next start` (no `next dev`) descarta Fast Refresh.
- Si el diagnóstico guardado dice que el campo sí tiene foco y el valor desaparece, el sospechoso es una escritura a la store entre dos teclas; hoy ninguna lo hace.
