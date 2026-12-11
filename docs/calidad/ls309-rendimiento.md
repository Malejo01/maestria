# LS309 · Rendimiento de las pantallas más usadas

Solo medir y proponer: no hay cambios de código ni migraciones. 11/12/2026, sobre `loop4/integracion`; el repaso con la consulta de LS294b está leído de `origin/ls/ls294b-repaso-otro-grupo`.

## Cómo se midió y qué vale

- **Consultas por pedido**: contadas leyendo el código (cada `sql` y cada helper que hace una). Son idas y vueltas **secuenciales** a la base; lo que ya va en `Promise.all` se cuenta como una. Las que dependen de una migración opcional (`tieneLa052`, `tieneLa057`, `tieneLa060`, `tieneLa063`) se cachean en memoria: no se cuentan, salvo el primer pedido de cada instancia (+1 cada una). **No medí la latencia real de cada ida y vuelta** (depende de la región, y de ahí sale lo que más pesa).
- **EXPLAIN (ANALYZE, BUFFERS)**: contra staging (la marca de la base dice `staging`; script temporal fuera del repo, que usa `resolveDbTarget` y solo corre SELECT). Id de prueba: el alumno con más intentos en una tarea (234 intentos, 1.376 respuestas, grupo de 29 miembros).
- **Staging es chico**: con estas tablas el planificador elige seq scan porque es lo más barato, así que los tiempos (todos menores a 3 ms salvo uno) **no predicen producción**. Sirven para ver la forma del plan y qué índices existen, no para decidir un índice por el tiempo.
- Hoy / Esta semana / Ficha ya tienen EXPLAIN de ayer en `docs/rendimiento/consultas-2026-12-10.md` (BL5): todas entre 0,1 y 2,2 ms en staging. No las repetí; acá va lo que agrega leer el código.
- **No hay N+1 clásico** (una consulta por fila dentro de un `for`/`map`) en ninguna de las rutas pedidas. Lo que hay son cadenas de consultas independientes que van en serie (se pueden juntar) y consultas repetidas.

## Tabla

| Ruta | Consultas por pedido (en serie) | La más cara | Propuesta |
|---|---|---|---|
| `GET /api/student/assignments/[id]` (rendir la tarea) | 4: tarea, destinatarios, intentos usados, tipo | La de la tarea (trae `questions`, un JSON grande): 0,18 ms | Traer `tipo` en la primera con `to_jsonb(q) ->> 'tipo'` (como ya hacen `abrirTareaParaCorregir` y `leerEnVivo`) y el conteo de intentos como subselect: 4 a 2 |
| `POST /api/student/assignments/[id]/corregir` (por pregunta) | ~6: abrir la tarea (3), leer revelada, [IA], fijar revelada, guardar feedback | Abrir la tarea: relee `questions` completo en **cada** pregunta | Una tarea de 10 preguntas son ~60 consultas y 10 lecturas del JSON. La IA es lo que más tarda, pero la comprobación repetida se puede aliviar con lo mismo que P1 |
| `POST /api/student/en-vivo` (latido) | 4: abrir la tarea (3) + el upsert | Abrir la tarea (otra vez el JSON completo) | **P1**, la de más volumen |
| `GET .../assignments/[assignmentId]/en-vivo` (panel en vivo) | 7: dueño del grupo, tarea, destinatarios, miembros, reveladas, progreso, pistas | Miembros: seq de `quiz_attempts` (84 filas, 460 descartadas), 0,20 ms | **P2** |
| `POST /api/quiz/save-result` (tarea) | ~13: intento previo, contexto de la tarea (3 o 4), preguntas, reveladas, feedbacks, usuario, reserva de id, transacción (N+3 sentencias en una), repaso por aciertos (2) | `a-reforzar-respuestas-posteriores`: **16,4 ms**, seq de `quiz_answers` entero (4.554 filas) | **P3** |
| `GET /api/student/repaso` | 3 o 4: [materia], filas del alumno, tareas rindibles (LS294b), destinatarios | `repaso-filas-del-alumno`: 2,3 ms, hasta 3.000 filas con opciones y payload | **P5** |
| Campanita del alumno (`GET /api/avisos`) | las del repaso (3) + tareas, reportes, temas, lectura | igual que el repaso: arrastra las 3.000 filas | **P5** |
| «Hoy» / «Esta semana» (`GET /api/teacher/esta-semana`) | ~13 en dos tandas: 8 en paralelo (una es `leerMisAlumnos`, que son 10 más en paralelo) y luego, en serie, nombres, `contarParaCorregir`, `contarCortasParaRevisar` y `leerCursos` (4) | `leerMisAlumnos` (BL5: `alumnos-actividad` 1,4 ms) | **P6** |
| Ficha del alumno (`leerFichaInicial`) | `leerMiembros` + 8 en paralelo, y luego 4 en paralelo | `ficha-intentos` (BL5): 2,2 ms | **P7** |

### EXPLAIN de lo nuevo (staging, ANALYZE)

| Consulta | Ejecución | Índices que usa | Seq scans (filas devueltas / descartadas) |
|---|---|---|---|
| tarea + aula + membresía (contexto, `corregir`, `en-vivo`) | 0,18 ms | `teacher_quizzes_pkey`, `idx_classroom_members_classroom` | `classrooms`, `classroom_assignments` (1 / 49) |
| destinatarios (`conDestinatarios`) | 0,06 ms | — | `classroom_assignment_alumnos` (vacía), `classroom_assignments` |
| intentos usados (alumno, tarea) | 0,11 ms | `idx_quiz_attempts_assignment_user` | — |
| `save-result`: preguntas de la tarea | 0,03 ms | `teacher_quizzes_pkey` | — |
| `save-result`: reveladas del intento | 0,06 ms | `idx_respuestas_reveladas_tarea` | — |
| `save-result`: comprobación del tope de intentos | 0,04 ms | `idx_quiz_attempts_assignment_user` | `classroom_assignments` (1 / 49) |
| panel en vivo: tarea del grupo | 0,08 ms | `teacher_quizzes_pkey` | — |
| panel en vivo: miembros con conteo de intentos | 0,20 ms | — | `quiz_attempts` (84 / 460), `classroom_members` (7 / 131) |
| panel en vivo: reveladas | 0,07 ms | `idx_respuestas_reveladas_tarea` | — |
| panel en vivo: progreso | 0,05 ms | `idx_progreso_en_vivo_tarea` | — |
| repaso: filas del alumno (90 días, hasta 3.000) | 2,33 ms | — | `quiz_answers` (2.702 / 1.852), `quiz_attempts` (234 / 310) |
| repaso: tareas rindibles (LS294b) | 0,16 ms | `classrooms_pkey`, `idx_quiz_attempts_assignment_user` | `classroom_assignments` (9 / 41), `classroom_members` |
| temas a reforzar pendientes | 0,05 ms | — | `student_misconceptions` (3 / 40) |
| temas a reforzar: respuestas posteriores (la de `resolverPorAciertos`) | **16,38 ms** | — | `quiz_answers` (4.554), `quiz_attempts` (234 / 310) |

Notas del EXPLAIN: la ventana de la última es 90 días como aproximación (el código usa «desde el error pendiente más viejo», que puede ser más largo); el aviso que se repite acá es el mismo que en BL5: con tablas de cientos de filas el planificador no usa índices que existen. La de 16 ms es la única que se nota, y es un hash join sobre toda `quiz_answers` para un solo alumno.

## Propuestas, ordenadas (cada una puede ser un ítem)

**P1 · Latido en vivo liviano (más volumen del sistema).** Cada pregunta manda dos latidos (`abre` y `responde`), cada uno con 4 consultas, y cada uno relee el JSON `questions` completo y el conteo de intentos solo para validar que la pregunta existe y la tarea está abierta. Un grupo de 29 alumnos con una tarea de 10 preguntas son ~2.300 consultas en una sola clase. Propuesta: una sola sentencia que valide y escriba (`INSERT ... SELECT ... WHERE` que exige membresía activa y que el `questionId` esté en el JSON de la tarea, con el conteo de intentos como subselect), y 204 si no inserta nada. Sin migración. El mismo patrón sirve para la comprobación de `corregir`, que hoy repite 3 consultas por pregunta.

**P2 · Panel en vivo: juntar lecturas.** `miembros`, `reveladas`, `progreso` y `pistas` solo dependen de `assignmentId` y `classroomId`, no unas de otras: en `Promise.all` el pedido baja de 7 a 4 idas y vueltas. El panel pregunta cada 10 s por docente con la tarea abierta (cada 30 s la tira «Rindiendo ahora»); el `If-None-Match` ahorra el envío, **no** las consultas (el ETag se calcula después de leerlo todo).

**P3 · `save-result`.** (a) `preguntasDeLaTarea`, `reveladasDelIntento` y `feedbacksDelIntento` son independientes: `Promise.all` (3 idas y vueltas a 1). Además `preguntasDeLaTarea` repite la fila de `classroom_assignments` que ya leyó `resolveAssignmentContext`. (b) `resolverPorAciertos` se espera antes de responder y es la consulta cara de arriba: pasarla a `after()` como ya se hace con `avisarQuePractico`. (c) El `SELECT id FROM users` («red de seguridad») es una ida y vuelta por cada guardado. (d) `laBaseAceptaElTipo` consulta `pg_constraint` sin caché por cada tipo Moodle distinto (solo para esos tipos; las tareas comunes no la pagan): cachear como las demás válvulas.

**P4 · `GET` de la tarea.** Las dos consultas sacadas arriba (`tipo` y conteo de intentos) y listo; la válvula de la 027 que justificó la consulta aparte ya no hace falta, porque el resto de las rutas usa `to_jsonb(q) ->> 'tipo'`.

**P5 · Repaso y campanita.** `filasDelAlumno` trae hasta 3.000 filas completas (opciones, respuesta correcta, payload) y la campanita lo hace en **cada** `GET /api/avisos` (al montar y cada vez que la pestaña vuelve a estar a la vista), solo para contar cuántas tocan y si practicó en la semana. Propuesta: guardar en memoria unos minutos el conteo por alumno (la campanita) o contar con una consulta sin las columnas pesadas. Con LS294b suma una consulta más (`quizzesRindibles` + `conDestinatarios`) a ese camino; ambas están en una sola vuelta cada una (no hay N+1).

**P6 · «Hoy».** `leerEstaSemana` lee los miembros dos veces (`leerMiembros` y dentro de `leerMisAlumnos`), y su cola (`contarParaCorregir`, `contarCortasParaRevisar`, nombres, `leerCursos`) corre en serie aunque son independientes: `Promise.all` baja ~6 idas y vueltas a ~3. Además el aviso semanal (`lib/aviso-semanal-server.ts`) recorre **todos los docentes en serie** llamando a esta función (`maxDuration = 300`): con más docentes el corte por tiempo es un riesgo real; hoy no lo medí.

**P7 · Ficha.** `leerMiembros(teacherId)` trae todos los miembros del docente para quedarse con las membresías de un alumno: filtrar por `userId` en la consulta. BL5 ya señaló que `leerTemas` trae todos los intentos abiertos con un `json_agg` sin límite; sigue igual.

**P8 · Índice candidato: `classroom_assignments (teacher_quiz_id)`.** Lo usa `quizzesRindibles` de LS294b (`WHERE a.teacher_quiz_id = ANY(...)`) y los joins a `teacher_quizzes`; hoy el único índice con esa columna es el único `(classroom_id, teacher_quiz_id)`, que no sirve si no se filtra por aula. En staging (50 tareas) el seq scan es lo correcto: es una decisión con volumen de producción, no de este EXPLAIN. Sería una migración nueva (la 074 o la que toque; con válvula): la corre el lead en staging. No la creé.

## Qué no se hizo

- No se midió latencia real por ida y vuelta ni se probó con volumen de producción. La mejora de cada propuesta (idas y vueltas ahorradas) sale de contar, no de cronometrar.
- Nada de lo anterior se aplicó; son ítems siguientes. Los más baratos y seguros: P4, P2, P3(a, b), P6 (solo `Promise.all`).
