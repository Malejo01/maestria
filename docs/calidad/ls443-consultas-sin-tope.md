# LS443 · Consultas que crecen sin tope

Método: se extrajeron los 471 `sql\`SELECT …\`` de `app/` y `lib/` (sin tests) con un script del scratchpad y se clasificaron: con `LIMIT` (151), agregados que devuelven una fila (83), acotados por una ventana de tiempo (`NOW() - …`, `make_interval`), por una clave (`id = ?`, `quiz_attempt_id = ?`, `assignment_id = ?`, `= ANY(?)`), de tablas que no crecen con el uso (usuarios, programas, curriculum, invitaciones). Quedaron unas 105 para mirar una por una; las que leen tablas que sí crecen con el uso y no tienen ningún tope son **21 consultas en 17 archivos**, más abajo.

## Resultado

**No cambié ninguna consulta.** Las listas que más crecen ya tenían su tope de tareas anteriores, y las 21 que quedan sin tope o necesitan todas las filas para calcular, o la pantalla muestra todo. Donde la pantalla muestra todo, la regla era no cambiar el comportamiento, y anotar el tamaño.

Ya acotado antes (no se toca):

| Dónde | Tope |
|---|---|
| `app/api/quiz/history/route.ts:133` lista de intentos | `LIMIT 21` (paginado de a 20, con cursor) |
| `app/api/quiz/history/route.ts:276, 283` | `LIMIT 50` |
| `lib/alumnos-docente-server.ts` planilla de la ficha (intentos) y respuestas de práctica | `LIMIT 50`, `LIMIT 2000` |
| `lib/a-reforzar-server.ts`, `lib/repaso-server.ts`, `lib/banco-server.ts` | `LIMIT 3000` |
| `lib/reportes-server.ts` (reportes del admin y de la docente) | `LIMIT 300`, `20`, `50` |
| `lib/cortas-revisadas-server.ts` | `LIMIT 200` |
| `lib/opiniones-server.ts` | `LIMIT 5000` |
| `lib/banco-guardadas-server.ts` | `LIMIT MAX_GUARDADAS` |
| `lib/ai-usage.ts`, `lib/salud-server.ts`, `lib/gasto-ia-server.ts`, avisos de alumno y docente, `lib/avisos-guardados-server.ts`, `lib/esta-semana-server.ts` (exámenes) | ventana de tiempo (14 a 30 días) o agregado por día/endpoint |

## Las 21 que quedan sin tope

| Ruta o función | Consulta | Tamaño que puede alcanzar | Tope | Cambió |
|---|---|---|---|---|
| `GET /api/quiz/history` | intentos de la persona para el dominio por tema; totales por materia y modo; temas sin resolver | Un alumno activo: de cientos a pocos miles de intentos en el año | Ninguno: son los números de las tarjetas (promedios, dominio) y necesitan todas las filas. Ya lo dice el comentario del código | No |
| `GET /api/teacher/quizzes` (y la página `/teacher?seccion=tareas`, vía `lib/tareas-del-docente-server.ts`) | tareas de la docente (con `?resumen=1`, sin las preguntas) | Decenas a pocos cientos de tareas por docente; con las preguntas cada fila pesa varios KB | Ninguno: el panel, el buscador y los selectores muestran todas | No |
| `leerTareasParaMandar` | tareas de la docente, solo título y cantidad | Igual que arriba, sin las preguntas | Ninguno: el selector de «mandar una tarea» las lista todas | No |
| `POST /api/teacher/quizzes/[id]/duplicar` | títulos de las tareas de una materia (para numerar la copia) | Decenas | Ninguno: necesita ver todos los títulos | No |
| `leerEstaSemana` → `leerNotasBajas` (L14-d, 27/12) | todos los intentos, de cualquier fecha, de quienes entregaron una tarea del docente en los últimos 7 días, en grupos abiertos | Los alumnos activos de la semana por sus intentos en esas tareas: de decenas a pocos miles | Ninguno: el mejor intento puede ser viejo, y un `LIMIT` ordenado por fecha lo perdería | Nueva |
| `GET /api/user/tips` | tips de una persona | Uno por cada «aclarame este error»: cientos con los años | Ninguno: la pestaña Tips los muestra todos (`TipsChest` acepta `limit`, pero `TipsDelAlumno` no lo pasa) | No |
| `leerTemas` (alumnos-docente) | todos los intentos de los grupos abiertos de la docente, con las respuestas agrupadas por tema | Alumnos × intentos del año: hasta decenas de miles en una docente con varios grupos. Cada fila lleva un `json_agg` chico (LS320) | Ninguno: calcula los temas de cada alumno | No |
| Resumen de la ficha de un alumno | todos los intentos de un alumno en los grupos de la docente | Cientos | Ninguno: el resumen sale «de TODOS los intentos, no de los 50 que lista la planilla» (comentario del código) | No |
| `leerTareaPendiente` | tareas abiertas que el alumno no empezó | Las abiertas de sus grupos: pocas | Ninguno: filtra a quién va cada tarea en JavaScript; un `LIMIT 1` podría dejar afuera la que corresponde | No |
| `leerEvidenciaDelMuro` | todos los intentos de todos los grupos de la docente, para el tema más flojo | Como `leerTemas`: hasta decenas de miles | Ninguno: junta todos los alumnos | No |
| `autodidacta-server` (resultados de una materia personal) | resultados de una materia personal | Decenas | Ninguno: progreso y simulacro sobre todos | No |
| `diagnostico-alumno-server` | tareas de un diagnóstico para una persona | Pocas (una por unidad del diagnóstico) | Ninguno | No |
| `diagnostico-grupo-server` y `diagnostico-resultados-server` | diagnósticos y prácticas del grupo | Decenas por grupo | Ninguno: la pantalla los muestra todos | No |
| `destinatarios-server.tareasConLista` | ids de las tareas del grupo que van a varios alumnos | Decenas a cientos de enteros | Ninguno: hacen falta todos para marcar la lista | No |
| `embudo-mails-server` (admin) | todos los mails registrados de todos los docentes | Docentes × mails (3 a 5 por docente): miles | Ninguno: el embudo se mide desde el primer mail. Solo lo ve admin | No |
| `mails-bienvenida-server` | quiénes ya recibieron un mail con una clave dada | Los docentes de una semana | Se acota por la clave | No |
| `pagos-server` (canjes de un código) | pagos de una persona para un código | Uno por materia | Se acota por usuario y código | No |
| `pistas-en-tareas-server` (aviso) | pistas pedidas en las tareas de la docente | Alumnos × tareas | Se acota por las tareas de la docente | No |
| `practica-extra-server` | notas de las prácticas extra de un grupo | Decenas a cientos | Ninguno: se promedian todas | No |

(Algunas filas agrupan consultas hermanas: `history` tiene 3, `alumnos-docente-server` 3.)

### Lo que miraría Mauro si algún día pesan

- **`leerTemas` y `leerEvidenciaDelMuro`** son las más pesadas: traen todos los intentos de la docente cada vez que se abre Alumnos u Hoy. Hoy están en decenas de miles de filas como máximo. La salida limpia no es un `LIMIT` (cambiaría los temas) sino agregar en la base por alumno y tema, o cachear el resultado. No lo hice: cambia el cálculo, no el tope.
- **`GET /api/teacher/quizzes` sin `?resumen=1`** trae las preguntas de todas las tareas; hoy solo lo usa el panel (`use-panel-docente`). Si una docente llega a cientos de tareas, conviene paginar ahí.
- **Tips**: si la lista se hace muy larga, `TipsChest` ya sabe cortar con `limit`; faltaría pasarlo y un «ver todos».

## Guardia

`tests/consultas-sin-tope.test.ts` (5 tests). Es un trinquete: recorre `app/` y `lib/`, saca el texto de cada `sql\`…\``, y cuenta por archivo las consultas que leen una tabla de las que crecen con el uso (intentos, respuestas, `ai_usage_log`, reportes, mails, tareas, diagnósticos, pagos, etc.) y no tienen `LIMIT`, ni agregado, ni `GROUP BY` (se ignoran los de las subconsultas), ni ventana de tiempo, ni clave que las acote.

- Falla si un archivo tiene más de las anotadas en `SIN_TOPE_CONOCIDAS` (una consulta nueva sin tope obliga a ponerle tope o a anotarla con su motivo).
- Falla si una anotada ya no existe (si se le pone un `LIMIT`, hay que bajar la cuenta: la lista no junta polvo).
- Exige el motivo escrito de cada entrada.
- Prueba el clasificador con casos con y sin tope, y el extractor de consultas.
- Probado en rojo: agregué `lib/zz-sin-tope-temporal.ts` con un `SELECT` sin tope y falló nombrándolo.

Limitaciones: es texto, no el compilador; no ve las consultas que se arman con `sql.query(…)` (casi todas ya tienen `LIMIT`, miradas a mano) ni las que reciben el texto por una variable. No distingue una columna de tiempo sin ventana (`created_at >= ?` con un valor que manda el cliente) de una ventana corta.

## Tests de ruta

No agregué: no cambió ninguna consulta, así que no hay rutas con `LIMIT` nuevo que probar.

## Verificación

`npx vitest run tests/consultas-sin-tope.test.ts --maxWorkers=2`: 5 verdes; `tsc --noEmit` sin errores; `eslint` limpio sobre el test.
