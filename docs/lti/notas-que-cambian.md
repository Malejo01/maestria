# L68-3 · Dónde cambia una nota

Para L64-9: la nota se vuelve a mandar a Moodle cada vez que cambia. Esta es la lista de todo lo que escribe en `quiz_attempts` o
`quiz_answers`, o que borra algo de lo que cuelgan. La cuida `tests/quien-cambia-una-nota.test.ts`: si aparece un escritor nuevo,
se pone roja hasta que se lo anote acá, con su efecto y su motivo.

## Lo que tiene que avisarle a Moodle

- **Cambia la nota:** la entrega (`app/api/quiz/save-result/route.ts`) y el recálculo (`lib/recalcular-intento-server.ts`). Todo cambio
  posterior a la entrega (ensayo, respuesta corta, clave corregida) pasa por `consultaDeRecalculo`: ahí va el reenvío.
  Ojo: el cambio de clave no usa `recalcularIntentoEnTransaccion`, arma su lote con `consultaDeRecalculo`.
- **Cambia de dueño:** unir dos invitadas (`lib/links-personales-server.ts`) y el invitado que crea su cuenta
  (`lib/reclamar-invitado-server.ts`). El usuario de Moodle tiene que seguir apuntando a quien quedó con los intentos.

## Para decidir en L64-9

- Borrar una tarea, un grupo o una materia no cambia la nota guardada y se asume que Moodle se queda con la que recibió.
- La baja de cuenta borra los intentos; se asume que no se borra nada del libro de calificaciones.

## Inventario

No entran las semillas ni el QA que solo corren contra staging (`scripts/qa/`, `scripts/*staging*`). `?` es un nombre de tabla que se
arma al ejecutar.

| Archivo | Escritura | Veces | Efecto | Motivo |
|---|---|---|---|---|
| `app/api/quiz/save-result/route.ts` | `INSERT INTO quiz_attempts` | 2 | cambia la nota | La entrega: nace la nota (dos variantes del mismo INSERT, con y sin client_attempt_id). Es el primer envío. |
| `app/api/quiz/save-result/route.ts` | `INSERT INTO quiz_answers` | 1 | cambia la nota | Las respuestas de esa misma entrega, en la misma transacción. |
| `app/api/quiz/save-result/route.ts` | `UPDATE quiz_attempts` | 4 | no le importa a Moodle | Completa el intento recién creado: número de intento, práctica extra, marca de diagnóstico y materia personal. No toca la nota. |
| `lib/recalcular-intento-server.ts` | `UPDATE quiz_attempts` | 1 | cambia la nota | La cuenta única del intento (`consultaDeRecalculo`): la usan las correcciones de ensayo, las cortas revisadas y el cambio de clave. |
| `lib/correcciones-server.ts` | `UPDATE quiz_answers` | 1 | cambia la nota | La docente confirma un ensayo; enseguida se recalcula el intento. |
| `lib/cortas-revisadas-server.ts` | `UPDATE quiz_answers` | 1 | cambia la nota | La docente revisa una respuesta corta; enseguida se recalcula el intento. |
| `lib/recorregir-clave-server.ts` | `UPDATE quiz_answers` | 1 | cambia la nota | La docente corrige la clave: cambian respuestas y se recalculan todos los intentos afectados. |
| `lib/links-personales-server.ts` | `UPDATE quiz_attempts` | 1 | cambia de dueño | Unir dos invitadas: los intentos pasan de una persona a la otra. |
| `lib/reclamar-invitado-server.ts` | `UPDATE quiz_attempts` | 2 | cambia de dueño | El invitado crea su cuenta y sus intentos pasan a ella (la transacción y su camino paso a paso sin migración). |
| `lib/materia-de-ejemplo-server.ts` | `INSERT INTO quiz_attempts` | 1 | no le importa a Moodle | Intentos inventados de la materia de ejemplo: no son de nadie y no van a ningún aula virtual. |
| `lib/materia-de-ejemplo-server.ts` | `INSERT INTO quiz_answers` | 1 | no le importa a Moodle | Respuestas inventadas de esos intentos de ejemplo. |
| `lib/materia-de-ejemplo-server.ts` | `UPDATE quiz_attempts` | 1 | no le importa a Moodle | Marca de diagnóstico en un intento de ejemplo. |
| `lib/materia-de-ejemplo-server.ts` | `DELETE FROM quiz_answers` | 1 | no le importa a Moodle | Borra lo de ejemplo cuando la docente lo quita. |
| `lib/materia-de-ejemplo-server.ts` | `DELETE FROM quiz_attempts` | 1 | no le importa a Moodle | Borra lo de ejemplo cuando la docente lo quita. |
| `lib/materia-de-ejemplo-server.ts` | `DELETE FROM classroom_assignments` | 1 | no le importa a Moodle | Las tareas del grupo de ejemplo. |
| `lib/materia-de-ejemplo-server.ts` | `DELETE FROM classrooms` | 1 | no le importa a Moodle | El grupo de ejemplo, al quitarlo. |
| `lib/materia-de-ejemplo-server.ts` | `DELETE FROM teacher_quizzes` | 1 | no le importa a Moodle | Los cuestionarios de ejemplo. |
| `lib/materia-de-ejemplo-server.ts` | `DELETE FROM teacher_programs` | 1 | no le importa a Moodle | La materia de ejemplo. |
| `lib/materia-de-ejemplo-server.ts` | `DELETE FROM users` | 1 | no le importa a Moodle | Los alumnos ficticios del ejemplo. |
| `lib/baja-de-cuenta-server.ts` | `DELETE FROM users` | 3 | no le importa a Moodle | Baja de cuenta: se borran sus intentos (CASCADE). Lo que ya está en el libro de calificaciones es del instituto; no se reenvía ni se borra. |
| `app/api/teacher/classrooms/[id]/assignments/[assignmentId]/route.ts` | `DELETE FROM classroom_assignments` | 1 | no le importa a Moodle | Borra o desvincula el vínculo (grupo, tarea o materia) del intento; la nota guardada no cambia. No se borra nada en Moodle. |
| `app/api/teacher/classrooms/[id]/route.ts` | `DELETE FROM classrooms` | 1 | no le importa a Moodle | Borra o desvincula el vínculo (grupo, tarea o materia) del intento; la nota guardada no cambia. No se borra nada en Moodle. |
| `app/api/teacher/programs/[id]/route.ts` | `DELETE FROM teacher_programs` | 1 | no le importa a Moodle | Borra o desvincula el vínculo (grupo, tarea o materia) del intento; la nota guardada no cambia. No se borra nada en Moodle. |
| `app/api/teacher/quizzes/[id]/route.ts` | `DELETE FROM teacher_quizzes` | 1 | no le importa a Moodle | Borra o desvincula el vínculo (grupo, tarea o materia) del intento; la nota guardada no cambia. No se borra nada en Moodle. |
| `app/api/teacher/quizzes/route.ts` | `DELETE FROM teacher_quizzes` | 1 | no le importa a Moodle | Deshace un cuestionario que se acaba de crear y no pudo quedar como borrador: no tiene intentos. |
| `app/api/teacher/quizzes/borradores/route.ts` | `DELETE FROM teacher_quizzes` | 1 | no le importa a Moodle | Borra borradores, que nunca se mandaron: no tienen intentos. |
| `lib/reparto-practica-server.ts` | `DELETE FROM classroom_assignments` | 1 | no le importa a Moodle | Retira una práctica repartida; lo entregado queda con su nota. |
| `lib/reparto-practica-server.ts` | `DELETE FROM teacher_quizzes` | 2 | no le importa a Moodle | Borra cuestionarios de práctica que no llegaron a mandarse. |
| `lib/cursos-institucion-server.ts` | `DELETE FROM teacher_programs` | 1 | no le importa a Moodle | Deshace una materia recién creada para un alta que no quedó: no tiene resultados. |
| `scripts/068-intento-de-materia-personal.sql` | `UPDATE quiz_attempts` | 1 | no le importa a Moodle | Migración: completa la materia personal; no toca la nota. |
| `scripts/084-intento-de-diagnostico.sql` | `UPDATE quiz_attempts` | 1 | no le importa a Moodle | Migración: marca los diagnósticos; no toca la nota. |
| `scripts/borrar-aula-residual.ts` | `UPDATE quiz_attempts` | 1 | no le importa a Moodle | Reparación manual: vuelve a vincular intentos con su grupo y tarea; no toca la nota. |
| `scripts/borrar-aula-residual.ts` | `DELETE FROM classrooms` | 1 | no le importa a Moodle | Borra o desvincula el vínculo (grupo, tarea o materia) del intento; la nota guardada no cambia. No se borra nada en Moodle. |
| `scripts/inscribir-diagnostico-2026-08-10.ts` | `DELETE FROM classrooms` | 1 | no le importa a Moodle | Deshace un alta manual de una sola vez. |
| `scripts/inscribir-diagnostico-2026-08-10.ts` | `DELETE FROM teacher_programs` | 1 | no le importa a Moodle | Deshace un alta manual de una sola vez. |
| `scripts/lib/aula-programa.ts` | `DELETE FROM classrooms` | 1 | no le importa a Moodle | Deshace un alta manual de grupo y materia. |
| `scripts/lib/aula-programa.ts` | `DELETE FROM teacher_programs` | 1 | no le importa a Moodle | Deshace un alta manual de grupo y materia. |
| `scripts/restaurar-respaldo.ts` | `INSERT INTO ?` | 2 | no le importa a Moodle | Restaura un respaldo en staging o en una base nueva; se niega sobre producción. |
| `scripts/restaurar-respaldo.ts` | `TRUNCATE ?` | 1 | no le importa a Moodle | Vacía las tablas antes de restaurar; se niega sobre producción. |
