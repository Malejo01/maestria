# LS379 · La lista de cuestionarios del docente

`GET /api/teacher/quizzes` traía todos los cuestionarios del docente con el JSON de `questions` y filtraba modo, materia y fecha en JavaScript. Este ítem mueve a la base lo que se puede mover sin cambiar lo que se ve.

## Qué cambió

| Filtro | Antes | Ahora |
|---|---|---|
| `programId` | en el `WHERE` (dos consultas distintas) | en el `WHERE`, una sola consulta |
| `mode` | en JavaScript, sobre todas las filas | en el `WHERE` (`mode = $`; vacío no filtra) |
| `createdAfter` | en JavaScript | en el `WHERE` (`COALESCE(created_at, 'epoch') >= $::timestamptz`; una fecha inválida no filtra; una fila sin fecha cuenta como la época, igual que el `?? 0` de antes) |
| `subject` | en JavaScript | **sigue en JavaScript** |

Por qué la materia se queda: el filtro compara `toLowerCase()` de JavaScript con el texto pedido. El `lower()` de Postgres depende de la colación de la base y no da lo mismo con todas las letras (tildes, `İ`, `ß`); pasarlo a SQL podría hacer desaparecer una tarea de la lista. No vale el riesgo para este ítem.

Tests: `app/api/teacher/quizzes/route.lista.test.ts` (8): sin filtros devuelve todo, con sus preguntas y en el mismo orden; el modo, la fecha (como instante ISO) y la materia del programa llegan como parámetros del `WHERE`; sin filtro no viajan; `programId` inválido da 400 sin consultar; la materia por texto filtra igual que antes; la ruta ya no vuelve a filtrar modo ni fecha en JavaScript; 401 y lista vacía para quien no es docente.

## Por qué NO se sacó `questions` de la lista

Los consumidores de la lista son cuatro: `use-panel-docente` (Mis tareas), `buscador-de-la-barra`, `mandar-a-un-alumno` y `mandar-tarea-al-grupo`. El primero guarda cada fila en el store (`teacherQuizzes`, con `tareaDesdeFila`, que lee `questions`) y de ahí salen **Probar**, **Verla como alumno**, **Exportar a Moodle**, la revisión y la revisión en vivo, que usan `quiz.questions` de la lista sin pedir nada más (`handleRunQuiz`, `handlePreviewQuiz`, `handleExportQuiz`). Sacar las preguntas de la lista las dejaría vacías ahí.

## Propuesta (no hecha)

1. Una lista liviana para el buscador, `mandar-a-un-alumno` y `mandar-tarea-al-grupo`, que no usan las preguntas (ya existe `leerTareasParaMandar`, sin ellas): `?resumen=1`, que no trae `questions`. Es un cambio de la ruta y de esos tres llamadores; no cambia lo que se ve.
2. Para Mis tareas: traer solo `question_count` en la lista y pedir `GET /api/teacher/quizzes/[id]` al probar, ver, exportar o revisar (Mis tareas ya lo hace al revisar y al duplicar). Toca el store y cuatro acciones; es el cambio grande.
3. Después, paginar la lista (cursor por `created_at, id`).
4. Un índice `teacher_quizzes (user_id, created_at DESC)` si la consulta se vuelve lenta: es una migración, no la hice.

## LS383 · `?resumen=1` (paso 1 de la propuesta)

`GET /api/teacher/quizzes?resumen=1` devuelve la misma lista (mismos filtros, mismo orden, mismas columnas) sin la clave `questions`; la consulta no lee ese JSON (`CASE WHEN $resumen THEN NULL ELSE questions END`). Sin el parámetro, o con cualquier otro valor, todo igual que antes. No hizo falta `cantidadDePreguntas`: los consumidores ya muestran `question_count`, que viene en la fila.

Consumidores revisados leyendo el código:

| Consumidor | Usa las preguntas | Cambio |
|---|---|---|
| `components/caparazon/buscador-de-la-barra.tsx` | No: solo `id`, `title` y `subject_name` | Pide `?resumen=1` |
| `components/docente/mandar-a-un-alumno.tsx` | No: `TareaGuardada` es `id`, `title`, `teacher_program_id`, `question_count`, `status`, `tipo`, `borrador` | Pide `?resumen=1` |
| `components/docente/grupo/mandar-tarea-al-grupo.tsx` | **Sí, de rebote**: la tarea elegida pasa a `ShareQuizDialog` y a `exportarParaMoodleAlPedirlo(elegida, …)`, que exporta `quiz.questions` | **No se toca** |
| `components/docente/use-panel-docente.ts` (Mis tareas) | Sí (probar, ver como alumno, exportar, revisión) | No se toca, como se pidió |

Tests: la ruta con y sin resumen y combinado con los filtros (`app/api/teacher/quizzes/route.lista.test.ts`, ahora 11); el buscador fija que pide `/api/teacher/quizzes?resumen=1` y no la URL sin resumen, y sigue encontrando la tarea (`buscador-de-la-barra.test.tsx`); `mandar-a-un-alumno.test.tsx` fija el mismo pedido y que sigue apareciendo «Mandarle una tarea». Para `mandar-tarea-al-grupo` no hay test nuevo porque no cambia.

Para pasar `mandar-tarea-al-grupo` a resumen: pedir la tarea completa (`GET /api/teacher/quizzes/[id]`) solo al tocar «Exportar a Moodle». Es el paso 2 de la propuesta.
