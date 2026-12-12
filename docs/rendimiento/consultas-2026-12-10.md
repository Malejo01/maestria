# Consultas lentas (BL5) · 2026-12-10

- Modo: `EXPLAIN (ANALYZE, BUFFERS)` (ejecuta los SELECT) · base: staging.
- Ids de prueba: un docente y un alumno que existen en esa base, elegidos por la cantidad de intentos. No se escriben acá (ni nombres ni emails).
- Volumen medido: 99 intentos en los grupos del docente de prueba; 114 del alumno.
- Script: `scripts/qa/explain-consultas.ts` (copia de las consultas, con la fuente de cada una).
- Un seq scan sólo «preocupa» si la tabla tiene 5000+ filas estimadas y el nodo descarta más de lo que devuelve. **Staging es chico: un seq scan barato hoy puede ser caro con el volumen de producción**; por eso también se listan los que no preocupan todavía.

## Tamaño de las tablas (filas estimadas)

| Tabla | Filas |
|---|---|
| quiz_answers | 3332 |
| quiz_attempts | 373 |
| users | 268 |
| classroom_members | 93 |
| hitos_docente | 81 |
| student_misconceptions | 40 |
| teacher_quizzes | 35 |
| progreso_en_vivo | 33 |
| classroom_assignments | 24 |
| teacher_programs | 19 |
| classrooms | 14 |

## Resumen

| Consulta | Pantalla | Ejecución | Seq scans (tabla) | Preocupantes |
|---|---|---|---|---|
| semana | Hoy / Esta semana | 0.4 ms | classrooms, classroom_assignments, teacher_quizzes | — |
| tareas-de-la-semana | Hoy / Esta semana | 0.7 ms | classrooms, classroom_assignments, teacher_quizzes | — |
| asignadas-y-entregadas | Hoy / Esta semana | 0.6 ms | quiz_attempts, classroom_assignments, classrooms | — |
| rindiendo-ahora | Hoy / Esta semana | 0.1 ms | progreso_en_vivo, classroom_assignments | — |
| alumnos-actividad | Mis alumnos | 1.4 ms | quiz_attempts, classrooms, classroom_assignments, teacher_quizzes | — |
| alumnos-temas | Mis alumnos | 0.9 ms | quiz_attempts, classrooms | — |
| ficha-intentos | Ficha del alumno | 2.2 ms | quiz_attempts, classrooms, classroom_assignments, teacher_quizzes | — |
| ficha-respuestas-de-practica | Ficha del alumno | 0.1 ms | quiz_attempts, classrooms | — |
| ficha-errores | Ficha del alumno | 0.1 ms | student_misconceptions | — |
| embudo-docentes | Embudo (admin) | 1.4 ms | users, quiz_attempts, classroom_assignments, classrooms, classrooms, classroom_assignments, classrooms | — |
| embudo-hitos | Embudo (admin) | 0.7 ms | hitos_docente, users, hitos_docente | — |
| embudo-filtro | Embudo (admin) | 0.0 ms | hitos_docente | — |
| history-intentos | /history | 0.7 ms | teacher_quizzes, classroom_assignments | — |
| history-dominio | /history | 3.4 ms | teacher_quizzes | — |
| history-totales | /history | 2.5 ms | teacher_quizzes | — |
| history-mejores | /history | 0.8 ms | quiz_attempts, classroom_assignments, teacher_quizzes | — |
| history-a-reforzar | /history | 0.1 ms | student_misconceptions | — |

## Detalle

### semana · Hoy / Esta semana

Fuente: lib/esta-semana-server.ts · leerEstaSemana (intentos de los últimos días por alumno)

- Ejecución 0.427 ms · planificación 0.585 ms · bloques en caché 87 · leídos de disco 0.
- Índices usados: idx_quiz_attempts_classroom.
- Seq scans: classrooms (3 filas, 11 descartadas; tabla ≈ 14); classroom_assignments (26 filas; tabla ≈ 24); teacher_quizzes (36 filas; tabla ≈ 35).

```
GroupAggregate
  ->  Sort
        ->  Hash Left Join
              ->  Hash Left Join
                    ->  Nested Loop
                          ->  Seq Scan on classrooms c
                          ->  Bitmap Heap Scan on quiz_attempts att
                                ->  Bitmap Index Scan on idx_quiz_attempts_classroom
                    ->  Hash
                          ->  Seq Scan on classroom_assignments asg
              ->  Hash
                    ->  Seq Scan on teacher_quizzes tq
```

### tareas-de-la-semana · Hoy / Esta semana

Fuente: lib/esta-semana-server.ts · leerEstaSemana (mejor intento de cada tarea de la semana)

- Ejecución 0.726 ms · planificación 0.578 ms · bloques en caché 87 · leídos de disco 0.
- Índices usados: idx_quiz_attempts_classroom.
- Seq scans: classrooms (3 filas, 11 descartadas; tabla ≈ 14); classroom_assignments (26 filas; tabla ≈ 24); teacher_quizzes (21 filas, 15 descartadas; tabla ≈ 35).

```
GroupAggregate
  ->  Sort
        ->  Hash Join
              ->  Hash Join
                    ->  Nested Loop
                          ->  Seq Scan on classrooms c
                          ->  Bitmap Heap Scan on quiz_attempts att
                                ->  Bitmap Index Scan on idx_quiz_attempts_classroom
                    ->  Hash
                          ->  Seq Scan on classroom_assignments asg
              ->  Hash
                    ->  Seq Scan on teacher_quizzes tq
```

### asignadas-y-entregadas · Hoy / Esta semana

Fuente: lib/esta-semana-server.ts · leerEstaSemana (tareas asignadas y entregadas por alumno)

- Ejecución 0.625 ms · planificación 0.796 ms · bloques en caché 99 · leídos de disco 0.
- Índices usados: teacher_quizzes_pkey, idx_classroom_members_classroom.
- Seq scans: quiz_attempts (373 filas; tabla ≈ 373); classroom_assignments (25 filas, 1 descartadas; tabla ≈ 24); classrooms (3 filas, 11 descartadas; tabla ≈ 14).

```
GroupAggregate
  ->  Sort
        ->  Hash Right Join
              ->  Seq Scan on quiz_attempts att
              ->  Hash
                    ->  Nested Loop
                          ->  Nested Loop
                                ->  Hash Join
                                      ->  Seq Scan on classroom_assignments a
                                      ->  Hash
                                            ->  Seq Scan on classrooms c
                                ->  Memoize
                                      ->  Index Scan using teacher_quizzes_pkey on teacher_quizzes tq
                          ->  Index Scan using idx_classroom_members_classroom on classroom_members m
```

### rindiendo-ahora · Hoy / Esta semana

Fuente: lib/rindiendo-ahora-server.ts · leerRindiendoAhora (latidos de los últimos 2 minutos; necesita la 060)

- Ejecución 0.063 ms · planificación 0.614 ms · bloques en caché 1 · leídos de disco 0.
- Índices usados: idx_quiz_attempts_assignment_user, idx_classroom_members_classroom, classrooms_pkey.
- Seq scans: progreso_en_vivo (0 filas, 33 descartadas; tabla ≈ 33); classroom_assignments (24 filas; tabla ≈ 24).

```
GroupAggregate
  ->  Sort
        ->  Nested Loop
              ->  Nested Loop
                    ->  Nested Loop
                          ->  Seq Scan on progreso_en_vivo p
                                  ->  Aggregate (never executed)
                                        ->  Index Only Scan using idx_quiz_attempts_assignment_user on quiz_attempts qa (never executed)
                          ->  Seq Scan on classroom_assignments a (never executed)
                    ->  Index Scan using idx_classroom_members_classroom on classroom_members m (never executed)
              ->  Index Scan using classrooms_pkey on classrooms c (never executed)
```

### alumnos-actividad · Mis alumnos

Fuente: lib/alumnos-docente-server.ts · leerMisAlumnos (actividad por alumno; la usa también «Hoy»)

- Ejecución 1.378 ms · planificación 0.551 ms · bloques en caché 108 · leídos de disco 0.
- Índices usados: ninguno.
- Seq scans: quiz_attempts (373 filas; tabla ≈ 373); classrooms (3 filas, 11 descartadas; tabla ≈ 14); classroom_assignments (26 filas; tabla ≈ 24); teacher_quizzes (36 filas; tabla ≈ 35).

```
HashAggregate
  ->  Hash Left Join
        ->  Hash Left Join
              ->  Hash Join
                    ->  Seq Scan on quiz_attempts att
                    ->  Hash
                          ->  Seq Scan on classrooms c
              ->  Hash
                    ->  Seq Scan on classroom_assignments asg
        ->  Hash
              ->  Seq Scan on teacher_quizzes tq
```

### alumnos-temas · Mis alumnos

Fuente: lib/alumnos-docente-server.ts · leerTemas (todos los intentos del docente con sus respuestas; la usan Hoy, Esta semana y la ficha)

- Ejecución 0.931 ms · planificación 0.347 ms · bloques en caché 355 · leídos de disco 0.
- Índices usados: idx_quiz_answers_attempt.
- Seq scans: quiz_attempts (373 filas; tabla ≈ 373); classrooms (3 filas, 11 descartadas; tabla ≈ 14).

```
Hash Join
  ->  Seq Scan on quiz_attempts att
  ->  Hash
        ->  Seq Scan on classrooms c
    ->  Aggregate
          ->  Index Scan using idx_quiz_answers_attempt on quiz_answers q
```

### ficha-intentos · Ficha del alumno

Fuente: lib/alumnos-docente-server.ts · leerFichaAlumno (los 50 últimos intentos)

- Ejecución 2.228 ms · planificación 0.881 ms · bloques en caché 108 · leídos de disco 0.
- Índices usados: ninguno.
- Seq scans: quiz_attempts (114 filas, 259 descartadas; tabla ≈ 373); classrooms (3 filas, 11 descartadas; tabla ≈ 14); classroom_assignments (26 filas; tabla ≈ 24); teacher_quizzes (36 filas; tabla ≈ 35).

```
Limit
  ->  Sort
        ->  Hash Left Join
              ->  Hash Left Join
                    ->  Hash Join
                          ->  Seq Scan on quiz_attempts att
                          ->  Hash
                                ->  Seq Scan on classrooms c
                    ->  Hash
                          ->  Seq Scan on classroom_assignments a
              ->  Hash
                    ->  Seq Scan on teacher_quizzes q
```

### ficha-respuestas-de-practica · Ficha del alumno

Fuente: lib/alumnos-docente-server.ts · leerFichaAlumno (respuestas de la práctica, hasta 2000)

- Ejecución 0.135 ms · planificación 0.509 ms · bloques en caché 46 · leídos de disco 0.
- Índices usados: idx_quiz_answers_attempt.
- Seq scans: quiz_attempts (28 filas, 345 descartadas; tabla ≈ 373); classrooms (3 filas, 11 descartadas; tabla ≈ 14).

```
Limit
  ->  Sort
        ->  Nested Loop
              ->  Hash Join
                    ->  Seq Scan on quiz_attempts att
                    ->  Hash
                          ->  Seq Scan on classrooms c
              ->  Index Scan using idx_quiz_answers_attempt on quiz_answers ans
```

### ficha-errores · Ficha del alumno

Fuente: lib/alumnos-docente-server.ts · leerFichaAlumno (errores abiertos; las materias del docente van en una subconsulta)

- Ejecución 0.072 ms · planificación 0.17 ms · bloques en caché 12 · leídos de disco 0.
- Índices usados: idx_teacher_programs_user_nivel_grado.
- Seq scans: student_misconceptions (3 filas, 40 descartadas; tabla ≈ 40).

```
Limit
  ->  Sort
        ->  Nested Loop Semi Join
              ->  Seq Scan on student_misconceptions
              ->  Bitmap Heap Scan on teacher_programs
                    ->  Bitmap Index Scan on idx_teacher_programs_user_nivel_grado
```

### embudo-docentes · Embudo (admin)

Fuente: lib/embudo-server.ts (la consulta grande: docentes, primer alumno y cinco alumnos)

- Ejecución 1.361 ms · planificación 0.607 ms · bloques en caché 223 · leídos de disco 0.
- Índices usados: idx_teacher_programs_user_nivel_grado.
- Seq scans: users (21 filas, 252 descartadas; tabla ≈ 268); quiz_attempts (373 filas; tabla ≈ 373); classroom_assignments (26 filas; tabla ≈ 24); classrooms (13 filas, 1 descartadas; tabla ≈ 14); classrooms (1 filas, 13 descartadas; tabla ≈ 14); classroom_assignments (26 filas; tabla ≈ 24); classrooms (1 filas, 13 descartadas; tabla ≈ 14).

```
Seq Scan on users
    ->  WindowAgg
          ->  Sort
                ->  Subquery Scan on intentos
                      ->  HashAggregate
                            ->  Hash Join
                                  ->  Seq Scan on quiz_attempts att
                                  ->  Hash
                                        ->  Hash Join
                                              ->  Seq Scan on classroom_assignments a
                                              ->  Hash
                                                    ->  Seq Scan on classrooms c
    ->  Aggregate
          ->  Index Scan using idx_teacher_programs_user_nivel_grado on teacher_programs p
    ->  Aggregate
          ->  Seq Scan on classrooms c_1
    ->  Aggregate
          ->  Hash Join
                ->  Seq Scan on classroom_assignments a_1
                ->  Hash
                      ->  Seq Scan on classrooms c_2
    ->  CTE Scan on numerados x
    ->  CTE Scan on numerados x_1
```

### embudo-hitos · Embudo (admin)

Fuente: lib/embudo-hitos-server.ts · docentesConHitos (docentes con la fecha de cada hito; necesita la 064)

- Ejecución 0.652 ms · planificación 0.24 ms · bloques en caché 51 · leídos de disco 0.
- Índices usados: ninguno.
- Seq scans: hitos_docente (53 filas, 30 descartadas; tabla ≈ 81); users (21 filas, 252 descartadas; tabla ≈ 268); hitos_docente (2 filas, 81 descartadas; tabla ≈ 81).

```
Hash Right Join
  ->  Seq Scan on hitos_docente r
  ->  Hash
        ->  Seq Scan on users u
    ->  Aggregate
          ->  Seq Scan on hitos_docente h
```

### embudo-filtro · Embudo (admin)

Fuente: lib/embudo-hitos-server.ts · idsDelFiltro y opcionesDelFiltro (filtro por campaña; necesita la 064)

- Ejecución 0.027 ms · planificación 0.052 ms · bloques en caché 2 · leídos de disco 0.
- Índices usados: ninguno.
- Seq scans: hitos_docente (1 filas, 82 descartadas; tabla ≈ 81).

```
Seq Scan on hitos_docente
```

### history-intentos · /history

Fuente: app/api/quiz/history/route.ts (los 20 últimos intentos del alumno)

- Ejecución 0.726 ms · planificación 0.295 ms · bloques en caché 106 · leídos de disco 0.
- Índices usados: idx_quiz_attempts_date, idx_teacher_programs_user_nivel_grado.
- Seq scans: teacher_quizzes (36 filas; tabla ≈ 35); classroom_assignments (26 filas; tabla ≈ 24).

```
Limit
  ->  Nested Loop Left Join
        ->  Index Scan using idx_quiz_attempts_date on quiz_attempts att
        ->  Materialize
              ->  Hash Right Join
                    ->  Seq Scan on teacher_quizzes tq
                    ->  Hash
                          ->  Seq Scan on classroom_assignments asg
          ->  Result (never executed)
                ->  Index Scan using idx_teacher_programs_user_nivel_grado on teacher_programs pp (never executed)
```

### history-dominio · /history

Fuente: app/api/quiz/history/route.ts (intentos con sus respuestas, para el dominio por tema; sin LIMIT)

- Ejecución 3.374 ms · planificación 0.416 ms · bloques en caché 481 · leídos de disco 0.
- Índices usados: idx_quiz_attempts_user, idx_teacher_programs_user_nivel_grado, classroom_assignments_pkey, idx_quiz_answers_attempt.
- Seq scans: teacher_quizzes (36 filas; tabla ≈ 35).

```
Hash Left Join
  ->  Nested Loop Left Join
        ->  Bitmap Heap Scan on quiz_attempts att
              ->  Bitmap Index Scan on idx_quiz_attempts_user
                ->  Result (never executed)
                      ->  Index Scan using idx_teacher_programs_user_nivel_grado on teacher_programs pp (never executed)
        ->  Memoize
              ->  Index Scan using classroom_assignments_pkey on classroom_assignments asg
  ->  Hash
        ->  Seq Scan on teacher_quizzes tq
    ->  Aggregate
          ->  Index Scan using idx_quiz_answers_attempt on quiz_answers q
```

### history-totales · /history

Fuente: app/api/quiz/history/route.ts (totales de las tarjetas)

- Ejecución 2.533 ms · planificación 0.433 ms · bloques en caché 102 · leídos de disco 0.
- Índices usados: idx_quiz_attempts_user, idx_teacher_programs_user_nivel_grado, classroom_assignments_pkey.
- Seq scans: teacher_quizzes (36 filas; tabla ≈ 35).

```
GroupAggregate
  ->  Sort
        ->  Hash Left Join
              ->  Nested Loop Left Join
                    ->  Bitmap Heap Scan on quiz_attempts att
                          ->  Bitmap Index Scan on idx_quiz_attempts_user
                            ->  Result (never executed)
                                  ->  Index Scan using idx_teacher_programs_user_nivel_grado on teacher_programs pp (never executed)
                    ->  Memoize
                          ->  Index Scan using classroom_assignments_pkey on classroom_assignments asg
              ->  Hash
                    ->  Seq Scan on teacher_quizzes tq
```

### history-mejores · /history

Fuente: app/api/quiz/history/route.ts (mejor intento de cada tarea)

- Ejecución 0.771 ms · planificación 0.538 ms · bloques en caché 105 · leídos de disco 0.
- Índices usados: ninguno.
- Seq scans: quiz_attempts (114 filas, 259 descartadas; tabla ≈ 373); classroom_assignments (26 filas; tabla ≈ 24); teacher_quizzes (21 filas, 15 descartadas; tabla ≈ 35).

```
Unique
  ->  Sort
        ->  Hash Join
              ->  Hash Join
                    ->  Seq Scan on quiz_attempts att
                    ->  Hash
                          ->  Seq Scan on classroom_assignments asg
              ->  Hash
                    ->  Seq Scan on teacher_quizzes tq
```

### history-a-reforzar · /history

Fuente: app/api/quiz/history/route.ts (errores abiertos del alumno)

- Ejecución 0.05 ms · planificación 0.065 ms · bloques en caché 6 · leídos de disco 0.
- Índices usados: ninguno.
- Seq scans: student_misconceptions (3 filas, 40 descartadas; tabla ≈ 40).

```
Unique
  ->  Sort
        ->  Seq Scan on student_misconceptions
```

## Qué se concluye

- **Staging no alcanza para decidir índices por el plan**: con unos cientos de intentos el planificador elige seq scan porque es lo más barato. Ninguna consulta pasa de unas decenas de ms ahí (las primeras corridas son en frío). Lo que sí se ve es la *forma*: qué filtra, qué ordena y qué índices existen (`idx_quiz_attempts_user`, `idx_quiz_attempts_classroom`, `idx_quiz_attempts_assignment_user`, `idx_quiz_answers_attempt`, `idx_classrooms_teacher`, `idx_hitos_docente_utm_campana`).
- **Índice agregado (069):** `quiz_attempts (user_id, completed_at DESC)`. `/history` y la ficha piden los últimos N intentos de un alumno; sin él se traen y ordenan todos.
- **No es cuestión de índice:** `alumnos-temas` (`leerTemas`) trae TODOS los intentos abiertos del docente con un `json_agg` de todas sus respuestas, sin límite ni ventana, y lo usan «Hoy», «Esta semana», «Mis alumnos» y la ficha. Es la que más crece con el uso (en la primera corrida, con la caché fría y 99 intentos del docente, tardó unos 35 ms; en caliente, menos de 1 ms: lo que crece es la lectura de `quiz_answers`, no el cómputo). Si en producción pesa, el arreglo es acotar por fecha o resumir en SQL, no indexar.
- **Candidato sin agregar:** un índice que cubra `quiz_answers (quiz_attempt_id) INCLUDE (topic_name, is_correct)` evitaría ir al heap en ese subplan; cuesta escritura en una tabla que sólo crece. Conviene decidirlo con `--solo-explain` en producción antes de crearlo.
- **`progreso_en_vivo` y el embudo:** sin problema de forma (usan `idx_progreso_en_vivo_tarea` y el índice parcial de campaña); el embudo es de uso interno.

Para ver el plan con el volumen real, sin ejecutar nada: `npx tsx scripts/qa/explain-consultas.ts --solo-explain` (en producción pide la confirmación de siempre).

