# FK a `users(id)`: siempre un id (2026-12-21)

Origen: hotfix #584. `crearInstitucionDelPortal(datos, admin.email ?? admin.displayName)` escribía un email en `instituciones.creada_por`, FK a `users(id)` desde la 066: «Crear instituto» daba 500 en producción. El arreglo pasa `admin.id`.

Guardia: [tests/fk-usuarios-con-id.test.ts](../../tests/fk-usuarios-con-id.test.ts). Lee las fuentes, sin base, y recalcula las columnas desde `scripts/*.sql`: una migración nueva con FK queda cubierta sin tocar el test.

## Veredicto

Un solo caso real: el del hotfix (ya arreglado en `c5075199`). No apareció otro en `lib/`, `app/` ni `scripts/`. `crearInvitacionDelAdmin` (CW) recibe `adminId` y su único llamador pasa `admin.id`.

## Columnas FK a `users(id)` (49, en 46 migraciones-línea)

| Tabla | Columna(s) | Migración |
|---|---|---|
| topic_mastery, quiz_attempts | user_id | 001 |
| teacher_programs, teacher_program_uploads | user_id | 002 |
| teacher_quizzes | user_id | 003 |
| accounts | user_id | 006 (NextAuth, lo escribe el adaptador) |
| student_misconceptions | user_id | 009 |
| users | claimed_by_user_id | 015 |
| classrooms | teacher_id | 015 |
| classroom_members, ai_generation_log | user_id | 015 |
| ai_usage_log | user_id | 016 |
| feedback_reports | user_id | 019 |
| fichas_alumno | teacher_id, user_id | 027 |
| diagnosticos | teacher_id (027), user_id (028) | 027, 028 |
| diagnostico_resultados_impresos | user_id | 027 |
| classroom_assignments | solo_user_id | 028 |
| rachas_alumno | user_id | 032 |
| pregunta_valoraciones | docente_id | 033 |
| avisos_lectura | user_id | 035 |
| practicas_extra | user_id | 036 |
| codigos_descuento_usos | user_id | 038 |
| pagos | user_id | 039 |
| autodidacta_resultados | user_id | 040 |
| autodidacta_usos | user_id | 041 |
| referidos | referente_id, referido_id | 046 |
| informes_compartidos | teacher_id, alumno_id | 047 |
| correcciones_ensayo | teacher_id | 048 |
| avisos_guardados | user_id | 050 |
| classroom_assignment_alumnos | user_id | 052 |
| repartos_de_practica | teacher_id | 053 |
| mails_preferencias, mails_enviados | user_id | 054 |
| respuestas_reveladas | user_id | 057 |
| progreso_en_vivo | user_id | 060 |
| banco_guardadas | teacher_id | 061 |
| pistas_en_tareas | user_id | 063 |
| hitos_docente | user_id | 064 |
| instituciones | creada_por | 066 |
| miembros_institucion | user_id | 066 |
| invitaciones_institucion | creada_por, usada_por | 066 |
| opiniones_materia | user_id | 072 |
| cursos_institucion | docente_id | 076 |
| trabajos_entregados | user_id | 078 |

No hay FK declaradas con `FOREIGN KEY (...)` ni con `REFERENCES` en otra línea: las 49 salen de `REFERENCES users(id)` en la misma línea (la guardia igual lee las otras formas).

## Quién las escribe y de dónde sale el valor

Se analizaron 158 escrituras (INSERT, UPDATE y ON CONFLICT DO UPDATE) en `lib/`, `app/` y `scripts/`. Ninguna usa `sql.query(...)` en `lib/` ni `app/`; en `scripts/` las que usan `$1`/`$2` se revisaron a mano.

| Origen del valor | Columnas | Veredicto |
|---|---|---|
| `viewer.id` / `teacher.id` / `admin.id` / `userId` / `teacherId` / `docenteId` / `alumnoId` (parámetros que los llamadores arman con `viewer.id`, `teacher.id`, etc.) | casi todas las `user_id`, `teacher_id`, `docente_id`, `alumno_id`, `solo_user_id` | ids |
| `viejo` (reasignación al reclamar una cuenta de invitado, `lib/links-personales-server.ts`, `app/api/student/guest/claim`) | `user_id` en las tablas del alumno | ids de usuario (invitado), no texto |
| `creadaPor` | instituciones.creada_por (`lib/instituciones-server.ts:82`, `lib/portal-institucion-server.ts:265`) | ids: los llamadores pasan `admin.id` (`app/api/admin/instituciones/route.ts:28`, `app/api/admin/instituciones/portal/route.ts:35`) |
| `adminId` | invitaciones_institucion.creada_por (`lib/instituciones-admin-server.ts:31`) | id: `admin.id` en `portal/[id]/invitaciones/route.ts:26` |
| `userId` / `coordinacionUserId` | invitaciones_institucion.creada_por / usada_por, miembros_institucion.user_id | ids: el segundo sale de `SELECT id FROM users` |
| `referente` | referidos.referente_id | id: `duenoDelCodigo` devuelve `users.id` |
| `guestId` | classroom_members.user_id (`lib/classroom-guest-cap.ts:86`) | id generado por `newGuestId()` |
| `a.id` | classroom_members / respuestas_reveladas (`lib/materia-de-ejemplo-server.ts`) | id `ejemplo_<hex>` generado |
| `a.userId`, `l.userId`, `p.userId`, `r.userId`, `alumno.userId` | avisos_guardados, progreso_en_vivo, pistas_en_tareas, feedback_reports, diagnostico_resultados_impresos | propiedad `userId` de objetos que los llamadores arman con `viewer.id` |
| `m.user_id`, `d.user_id` (SQL, sin interpolar) | cursos_institucion.docente_id, classroom_assignment_alumnos.user_id | columnas de otra tabla |
| Scripts (`scripts/**`) | `docenteId`, `alumno.id`, `coordinadora`, `d.id`, `$1`/`$2` | ids de `users` leídos o creados por el propio script |
| Adaptador de NextAuth | accounts.user_id | lo escribe `@auth/*`, no el código propio |

`classroom_members.display_name` (nombre visible) y `users.email` / `users.name` no son FK: no entran.

## La guardia

- Saca de `scripts/*.sql` el conjunto `tabla.columna` con FK a `users` (`REFERENCES users`, `ADD COLUMN`, `FOREIGN KEY`).
- Lee en `lib/` y `app/` cada plantilla `sql\`...\`` y toma las sentencias INSERT (VALUES o SELECT), UPDATE y `ON CONFLICT DO UPDATE SET` que escriben esas columnas.
- Exige que la expresión interpolada no contenga `email`, `displayName`, `nombre`, `name` ni `correo`.
- Si la expresión es un parámetro de una función (incluso desestructurado, o una propiedad `params.userId`), sigue a todos los llamadores de `lib/`, `app/` y `scripts/` hasta 3 saltos y exige lo mismo del argumento.
- Excepciones: ninguna (`EXCEPCIONES` en el test, vacío; cada una lleva su porqué).
- Límites: no sigue valores que salen de variables locales o de propiedades de objetos que no son parámetros (`a.userId`); esos se revisaron a mano arriba. No cubre `sql.query(texto, [params])` (no existe en `lib/` ni `app/` para estas tablas).

## Pruebas de la guardia

- Autotest con el texto del bug original: marca `crearInstitucionDelPortal(datos, admin.email ?? admin.displayName)`; no marca `admin.id`; marca interpolación directa en INSERT, UPDATE y ON CONFLICT; sigue un intermediario y un parámetro desestructurado; una migración nueva con `ADD COLUMN ... REFERENCES users` y con `FOREIGN KEY` queda cubierta.
- Mutaciones reales, en el repo (restauradas después):
  1. `portal/route.ts` con `admin.email ?? admin.displayName`: rojo (`crearInstitucionDelPortal(…) pasa «admin.email ?? admin.displayName» … instituciones.creada_por`).
  2. `portal/[id]/invitaciones/route.ts` con `admin.email`: rojo.
  3. `lib/instituciones-admin-server.ts` con `${adminId.displayName}` en el INSERT: rojo.
