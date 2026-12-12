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

## LS385 · «Mandar tarea al grupo» exporta pidiendo la tarea al tocar «Exportar»

`components/docente/grupo/mandar-tarea-al-grupo.tsx`:
- La lista pasa a `?programId=…&resumen=1` (sin las preguntas).
- Al tocar «Exportar a Moodle» en el diálogo de mandar, pide `GET /api/teacher/quizzes/[id]`, arma la tarea con `tareaDesdeFila` y la exporta con `exportarParaMoodleAlPedirlo`. Mientras tanto el botón queda deshabilitado y dice «Exportando…» (`isExporting` del diálogo, que ya lo mostraba).
- Si no se pudo leer la tarea o falla la exportación, aparece un aviso (el mismo `toast` que usa Mis tareas, que es una región accesible) con «No se pudo exportar» y el motivo; no se descarga nada y se puede reintentar. Si sale bien, avisa «Exportación lista · Se descargó …».
- Textos nuevos en `PAGINA_DEL_GRUPO.elegirTarea` (`lib/textos.ts`).

Otros consumidores que exportan: `tareas-del-grupo` exporta la copia que devuelve `duplicar` (viene completa) y `subject-content` exporta una tarea pendiente que no sale de esta lista; no necesitaron cambio. Mis tareas no se tocó.

No se agregó el chequeo de plan (`puedeExportarAMoodle`) que sí hace Mis tareas: este diálogo no lo hacía antes y agregarlo cambia el comportamiento. Queda anotado por si se quiere igualar.

Tests (`mandar-tarea-al-grupo.test.tsx`, 5 nuevos): la lista pide `resumen=1`; al exportar pide la tarea completa y `convertQuizToMoodleXml` de lo que se exporta contiene las preguntas; mientras pide, el botón queda deshabilitado; si el pedido falla, aviso y sin descarga; si la exportación falla, aviso con el motivo y reintentable.

## LS394 · Mis tareas con `?resumen=1`: NO se hizo (se frenó antes de tocar código)

Pedido: que Mis tareas pida la lista sin preguntas y que probar, ver como alumno, exportar y la revisión en vivo pidan la tarea completa al tocarlos. Al revisar todo lo que lee `questions` de lo que guarda `tareaDesdeFila` en el store (`teacherQuizzes`) apareció más de lo previsto; con una lista sin preguntas varios de estos usos quedarían trabajando con `[]` en silencio. Por eso no cambié nada: prefiero no dejar el cambio a medias.

### Lo que lee `quiz.questions` de la lista (Mis tareas y el panel)

| Uso | Dónde | Qué pasaría con la lista vacía |
|---|---|---|
| **Aviso «N preguntas con el tipo mal» en cada tarjeta** (`contarMarcadas(quiz.questions)` y el botón «Corregir tipos») | `mis-tareas.tsx:311-313` | Se calcula al dibujar, sin tocar nada. Desaparecería para todas las tareas. Su criterio (`problemaDeTipo`) es lógica de JavaScript sobre cada pregunta: no se puede pasar a SQL con `jsonb_array_length`. Hace falta decidir cómo se muestra |
| Abrir **Corregir tipos** | `mis-tareas.tsx:422` (`corrigiendo.questions`) | Diálogo vacío |
| **Revisar / «Seguir revisando» / Mandar a una tarea sin aprobar** | `revisandoQuiz` y `retomando` → `TeacherQuizReview`, que arma su estado inicial con `quiz.questions` (`teacher-quiz-review.tsx:133-134`) | Un editor sin preguntas; guardar podría **pisar las preguntas de la tarea con `[]`** |
| Probar y Ver como alumno | `use-panel-docente.ts:468,472` | Cuestionario sin preguntas |
| Exportar a Moodle | `handleExportQuiz` (`use-panel-docente.ts`), `onExportMoodle` de `mis-tareas.tsx:461` | Archivo vacío (la exportación falla con «no tiene preguntas», pero el error llega tarde) |
| Revisión en vivo con un borrador | `enVivoDesdeBorrador(fuente.quiz)` (`revision-en-vivo.tsx:75`) | Revisión sin preguntas |
| `alProbar` desde `subject-content.tsx` | `quiz.questions` | Recibe la tarea recién generada (completa): no depende de la lista |

Más: el store mezcla filas completas (las que devuelven duplicar, crear, guardar) con las de la lista; `setTeacherQuizzes([copia, ...teacherQuizzes])` y `updateTeacherQuiz` las ponen juntas. Un componente no puede saber si `questions` está vacía porque la tarea no tiene preguntas o porque vino de la lista resumida.

### Qué haría falta (varios ítems, no uno)

1. **Decidir el aviso de tipos** (el más importante): o la lista trae un contador calculado en el servidor con la misma regla (`problemaDeTipo` está en TypeScript: habría que llamarla en la ruta sobre las preguntas, con lo cual la ruta sigue leyendo el JSON aunque no lo mande), o el aviso se pasa a mostrarse solo al abrir la tarea. Ambas cambian lo que se ve o el costo de la consulta.
2. Una única función `tareaCompleta(id)` (pide `GET /[id]`, con estado de carga, aviso accesible y reintento) y que **cada** acción de la tabla anterior la use: probar, ver, exportar, corregir tipos, revisar, seguir revisando, mandar a una tarea sin aprobar y revisión en vivo.
3. Marcar las filas de la lista como «resumen» (por ejemplo `questions: null` en vez de `[]` en `tareaDesdeFila` cuando llega `resumen`), para que ninguna pantalla pueda confundirlas con una tarea sin preguntas, y un test de guardia que falle si algo lee `questions` de una fila resumida.
4. Recién ahí `?resumen=1` en `use-panel-docente.ts`.

Recomendación: partir en LS394a (el aviso de tipos, con decisión de Mauro), LS394b (la función `tareaCompleta` y las ocho acciones, con tests por acción) y LS394c (el pedido con resumen y la guardia). Hoy el beneficio es la carga de la lista de un docente con muchas tareas; el riesgo del cambio a medias es perder preguntas al guardar.
