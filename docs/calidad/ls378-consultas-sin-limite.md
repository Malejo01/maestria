# LS378 · Consultas que pueden crecer sin límite

Método: se tomaron todos los `SELECT` y `WITH` de `lib/**/*.ts` y `app/api/**/*.ts` sin `LIMIT` ni `FETCH FIRST` (254), se descartaron los que devuelven una fila (agregados sin `GROUP BY`, `to_regclass`, `information_schema`, `FOR UPDATE` por id) y se leyeron los que quedan, mirando para cada uno qué los acota (un id, un grupo, un docente, una ventana de días) y qué hace la pantalla con las filas.

**Resultado: no agregué ningún `LIMIT`.** En ninguna de las consultas que crecen pude demostrar que el `LIMIT` deje la pantalla igual: o la pantalla muestra todo, o el resultado alimenta un promedio, un dominio por tema o un cupo (un `LIMIT` cambiaría números). Lo que sí hay está abajo, ordenado por riesgo, con una propuesta para cada una. No hay cambios de código en este ítem.

## Ya están acotadas (no hace falta nada)

- **Por una ventana de días**: avisos del alumno (`reportesResueltos`, `temasSuperados`, `VENTANA_DIAS`), avisos guardados (`DIAS_A_LA_VISTA`), referidos premiados (`dias`), pagos aprobados de 14 días, uso de IA de 24 h.
- **Por un id de fila o único por clave** (`WHERE id = …`, `token_hash = …`, `slug = …`, `user_id` de una tabla con una fila por usuario como `rachas_alumno`).
- **Agregadas**: devuelven una fila por materia, tema, día, endpoint o modelo (`GROUP BY`), no por evento: `temasAReforzar`, `totals` y `practicasPersonales` del historial, `gasto-ia-server`, `ai-usage`, `salud-server`, `valoraciones` (resumen).
- **Por un grupo**: los miembros, invitaciones y tareas de UN grupo (`classrooms-server`, `invitacion-al-entrar-server`, `destinatarios`, `en-vivo`, `reparto-practica`, `pistas-en-tareas`, `practica-temas`). El tope natural es el tamaño del grupo (el plan Aula admite cursos de hasta 35; en el particular, el cupo del plan).
- **Catálogo**: `curriculum` (`careers`, `grades`, `subjects`, `topics`, `grado-server`), acotado por nivel, grado y materia; crece solo cuando alguien carga un programa nuevo.
- **Ya paginada**: `app/api/quiz/history` (la lista de intentos usa `TAMANO_DE_PAGINA` con cursor).

## Crecen con el uso: propuesta (sin hacerlo)

| # | Consulta | Qué trae | Por qué no puse `LIMIT` | Propuesta |
|---|---|---|---|---|
| 1 | `lib/alumnos-docente-server.ts` `leerTemas` (y `evidencia-del-muro-server`, `arranque-docente-server`, `esta-semana-server`, `hitos-server:270`, `embudo-mails-server`) | Todos los intentos de todos los alumnos de todos los grupos abiertos del docente, con el resumen de respuestas por intento | Alimenta el dominio por tema y la lista «a reforzar»: recortar cambia los números. Es la que más crece (intentos × alumnos, de por vida) | Pasar el cálculo por tema a SQL (una fila por alumno y tema), o limitar a una ventana de meses con un cartel «hasta tal fecha». Decisión de producto |
| 2 | `app/api/quiz/history/route.ts` `intentosDeTemas` y `mejoresDeTareas` | Todos los intentos del alumno (con subconsulta de respuestas) | Es el dominio por tema: mismo problema | Misma idea: agregar en SQL por tema |
| 3 | `app/api/teacher/quizzes/route.ts` | TODOS los cuestionarios del docente, con el JSON de `questions` de cada uno, y después filtra por modo, materia y fecha en JavaScript | Todas las pantallas del panel la usan sin paginar | Paso 1 (sin cambiar lo que se ve): mandar `mode`, materia y `createdAfter` al `WHERE`. Paso 2: no traer `questions` en la lista (solo en el detalle). Paso 3: paginar |
| 4 | `lib/mandar-a-alumno-server.ts` `leerTareasParaMandar` | Todas las tareas del docente (sin las preguntas) | El selector «a un alumno» las muestra todas | Un selector con búsqueda y los últimos N |
| 5 | `app/api/user/tips/route.ts` GET | Todos los consejos del alumno, uno por error, para siempre | `TipsChest` tiene un parámetro `limit`, pero `TipsDelAlumno` no lo usa: se muestran todos | Pasarle un `limit` a la pantalla y un `LIMIT` igual en la consulta (hoy cambiaría lo que se ve) |
| 6 | `lib/autodidacta-server.ts` (resultados de una materia) y `progreso-compartido-server.ts:82` | Todos los resultados de práctica de una materia personal (y los de varias si es la del docente) | Alimenta el estado por tema | Agregar por tema en SQL |
| 7 | `lib/diagnostico-grupo-server.ts`, `diagnostico-resultados-server.ts`, `diagnostico-alumno-server.ts` | Todos los intentos de las tareas de diagnóstico del grupo y de sus respuestas, para quedarse con el último de cada uno en JavaScript | Se acota por grupo y diagnóstico | `DISTINCT ON (user_id, assignment_id)` en SQL: igual resultado, menos filas. No lo hice por ser un cambio de consulta, no de tope |
| 8 | `lib/embudo-*.ts`, `aviso-semanal-server.ts`, `planes-server.ts:390/399`, `origen-server.ts`, `criterio-de-verificacion-server.ts`, `admin/docentes-server.ts` | Todos los docentes (admin y tareas programadas) | Son recorridos completos a propósito (el mail semanal, el embudo) | Hoy son cientos; cuando sean miles, procesar por tandas (`WHERE id > $último ORDER BY id LIMIT 500`) en los jobs |
| 9 | `lib/admin/docentes-server.ts` `listarDocentes` | La lista de docentes del admin | La pantalla de admin la muestra entera | Paginar o buscar cuando pase de unos cientos |
| 10 | `lib/codigos-descuento-server.ts` | Todos los códigos con sus usos en un JSON | Pantalla de admin | Hoy pocos; paginar si crece |

## Para Mauro

- Las propuestas 1, 2 y 3 son las que importan para el costo de la base y el tiempo de respuesta a medida que haya más alumnos con historial. Ninguna se resuelve con un `LIMIT`; las tres son un cambio de diseño (agregar en SQL o paginar). Si se quieren hacer, conviene un ítem por consulta, empezando por la 3, que es la más barata de arreglar sin cambiar lo que se ve.
- No toqué índices (migración). Cuando se haga la 1, vale mirar un índice sobre `quiz_attempts (classroom_id, user_id, completed_at)`.
