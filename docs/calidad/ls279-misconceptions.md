# LS279 · `student_misconceptions` no sabe de qué grupo viene cada error

Investigación, sin código ni migración. Fecha: 2026-12-11.

## El hueco

`student_misconceptions` guarda `user_id`, `subject` (texto), `topic_id`, `topic_name`, `misconception_type`, `tip`, `resolved` (+ `resolved_at`, `resolved_by` de la 031). No guarda grupo, docente, materia (id) ni intento. Todo lo que filtra «por docente» lo hace con `subject = <nombre de la materia>`.

Si un alumno cursa «Matemática» con la docente A y «Matemática» con la docente B, cada una ve los errores abiertos que surgieron en el grupo de la otra, con su pista (`tip`).

## Quién escribe

Todas guardan solo `user_id, subject, topic_id, topic_name, misconception_type, tip`. Ninguna sabe en qué grupo estaba el alumno.

| Escritor | Cuándo | Qué manda |
|---|---|---|
| `POST /api/user/tips` (`app/api/user/tips/route.ts:72`) | Lo llaman `components/quiz-engine.tsx:767` (pide la explicación durante el intento) y `components/results-screen.tsx:281` (la pide en los resultados). Nunca en preview ni en diagnóstico | `subject` = `config.subjectName`, `topicName` = el de la pregunta. El cuerpo no lleva grupo ni intento |
| `migrarDebilesDelNavegador` (`lib/a-reforzar-alumno-server.ts:70`) | Pasa a la base lo que había en el navegador del alumno (P7). Filas sin `tip` | Materia y tema del navegador |
| `scripts/seed-staging-alumnos.ts:144` | Solo staging | Datos de ejemplo |

Solo actualizan filas: `lib/a-reforzar-server.ts` (resolución automática con 3 aciertos seguidos y marca manual del docente) y `app/api/student/guest/claim/route.ts:63` (pasa las filas del invitado a la cuenta).

## Quién lee y cómo acota hoy

| Lectura | Filtro | ¿Cruza docentes? |
|---|---|---|
| `lib/alumnos-docente-server.ts:773` (ficha del alumno, LS279) | `user_id` y `subject = ANY(nombres de las materias de la docente)` | Sí: mismo nombre en otra docente |
| `app/api/teacher/classrooms/[id]/students/[userId]/route.ts:108` | `user_id` y `subject = classroom.subject_name` | Sí, igual: filtra por el nombre de la materia del grupo, no por la docente |
| `lib/diagnostico-resultados-server.ts:127` | `user_id`, `subject = grupo.materia` y `resolved = FALSE` | Sí, igual |
| `lib/a-reforzar-server.ts` `marcarTemaDelAlumno` | `id`, `user_id` y materia (comparada sin mayúsculas) | Solo escribe, pero «Ya lo superó» de la docente A cierra el error que mostró la B, porque no se distingue |
| `quiz/history`, `user/tips`, `avisos-alumno`, `a-reforzar-alumno` | Solo `user_id`: son del propio alumno | No aplica (es su propia vista) |

Se mezclan tres cosas: lo que ve la docente (privacidad entre docentes), el `tip` (texto pensado para el alumno) y el «Ya lo superó» (una docente cierra el error de la otra).

## ¿Se puede acotar sin migración?

Sí, en lectura, con una prueba de que ese error vino del trabajo del alumno en un grupo de esa docente: que exista una respuesta de ese alumno, en ese tema, en un intento hecho en un grupo suyo. `quiz_answers.topic_name` sale de la misma `currentQuestion.topicName` que se manda a `/api/user/tips`, así que coinciden textualmente.

```sql
SELECT m.id, m.topic_name, m.misconception_type, m.tip, m.created_at
FROM student_misconceptions m
WHERE m.user_id = ${userId}
  AND lower(btrim(m.subject)) = ANY(${nombresEnMinuscula})
  AND m.resolved = FALSE
  AND EXISTS (
    SELECT 1
    FROM quiz_attempts att
    JOIN classrooms c ON c.id = att.classroom_id
    JOIN quiz_answers ans ON ans.quiz_attempt_id = att.id
    WHERE att.user_id = m.user_id
      AND c.teacher_id = ${teacherId}
      AND ans.topic_name = m.topic_name
  )
ORDER BY m.created_at DESC
LIMIT 8
```

El cruce NO filtra por grupo abierto (`classrooms.status`): un grupo cerrado de la misma docente sigue contando, porque ocultar sus errores no protege nada (es de ella). Así quedó implementado en LS279b (`lib/errores-del-alumno-server.ts`).

Cobertura: `quiz_attempts(user_id, completed_at)` ya tiene índice (069) y `idx_quiz_attempts_classroom`. `quiz_answers` tiene índice por intento. El costo es chico: la subconsulta corre solo para las pocas filas abiertas de un alumno.

Falsos negativos (errores que dejarían de verse):
1. Un error registrado en una explicación pedida durante un intento que el alumno nunca terminó: no hay `quiz_attempts` ni `quiz_answers`. Se ve cuando termine uno con ese tema.
2. Filas que vienen del navegador (P7): no traen `tip`, ya están excluidas de la ficha de la docente en la otra ruta, y no tendrían respuesta que las respalde.
3. Un error de la práctica libre sin grupo (`quiz_attempts.classroom_id` NULL) no cuenta para ninguna docente: ya no aparece en la ficha (antes, con el mismo nombre de materia, sí aparecía).
4. Si el tema de la respuesta cambió de nombre entre el error y hoy (la docente renombró el tema del programa): no coincide.

Falsos positivos que quedan (no se pueden resolver sin migración): si el alumno resolvió el mismo tema en los dos grupos y el error nació en el de la otra docente, la ficha lo sigue mostrando (hay una respuesta suya en ese tema con esta docente). Es el límite de inferir por contenido.

Se puede acotar también por fecha (que el error sea posterior a la primera respuesta en un grupo de la docente), pero no resuelve más casos y complica la consulta. No lo recomiendo.

Esta opción sirve de mitigación inmediata y es de bajo riesgo; no cierra el hueco por completo.

## Si hace falta cerrarlo del todo: migración 074, aditiva y con válvula

Hace falta el origen en la propia fila. Número 074 (la última es la 073).

```sql
-- 074-misconceptions-de-donde-vienen.sql
ALTER TABLE student_misconceptions
  ADD COLUMN IF NOT EXISTS classroom_id INTEGER NULL REFERENCES classrooms(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_student_misconceptions_classroom
  ON student_misconceptions (classroom_id) WHERE classroom_id IS NOT NULL;
```

Con `scripts/run-migration-074.ts` y `resolveDbTarget` (la corre el lead, solo `--env=staging`; la de producción la corre Mauro).

Código a cambiar después de la migración (otro ítem):
- `POST /api/user/tips`: aceptar `classroomId` opcional, validar que el alumno sea miembro de ese grupo antes de guardarlo (nunca confiar en el cliente) y guardarlo. `quiz-engine` y `results-screen` ya tienen el grupo en `config`.
- Las tres lecturas de arriba: filtrar por `classroom_id IN (grupos de la docente)`; filas con `classroom_id IS NULL` (históricas o de práctica libre) caen a la regla actual por nombre más el cruce con los intentos de arriba.
- `marcarTemaDelAlumno`: que el docente solo cierre filas de sus grupos.
- Válvula: sin la 074 (`42703`), todo funciona como hoy (por nombre).

Backfill, para las filas existentes, con el mismo criterio de «prueba»: asignarle el grupo donde el alumno tiene respuesta en ese tema.

```sql
UPDATE student_misconceptions m
SET classroom_id = (
  SELECT att.classroom_id
  FROM quiz_attempts att
  JOIN quiz_answers ans ON ans.quiz_attempt_id = att.id
  WHERE att.user_id = m.user_id AND att.classroom_id IS NOT NULL
    AND ans.topic_name = m.topic_name
    AND lower(btrim(att.subject)) = lower(btrim(m.subject))
    AND att.completed_at >= m.created_at - INTERVAL '1 day'
  ORDER BY att.completed_at ASC
  LIMIT 1
)
WHERE m.classroom_id IS NULL;
```

Es inferencia: las filas ambiguas (el mismo tema en dos grupos) quedan con el primer grupo posterior a la fecha del error, que es el más probable pero no seguro. Conviene correrlo primero en staging, contar cuántas filas quedan en NULL y cuántas tenían más de un grupo candidato, y recién después en producción. Los NULL se leen por la regla actual (por nombre).

## Recomendación para Mauro

1. Ahora, sin migración: aplicar el cruce de la consulta de arriba a las tres lecturas. Quita casi todo el cruce entre docentes. Es un ítem chico y con tests.
2. Después, si el cruce entre docentes se vuelve un caso real (alumnos con dos docentes de la misma materia, poco común hoy): la 074 y los cambios de arriba. Nadie la necesita antes de que haya alumnos en dos grupos de docentes distintas con el mismo nombre de materia.
3. Decisión de producto: «Ya lo superó» hoy cierra el error para todas las docentes. Con la 074 pasaría a cerrar solo el del grupo propio.

Nada de esto se tocó: no hay código, rama ni migración.
