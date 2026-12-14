# LS321 · Migraciones que Mauro corre en producción

Fecha: 11/12/2026. Hecho leyendo `scripts/`, los informes y el código, sobre `origin/loop4/integracion`. **No consulté ninguna base**: lo que dice cada fila sobre staging sale de `docs/informes/tanda-br-2026-12-11.md`, y lo que dice sobre producción sale de `docs/roadmap.md`.

## Qué falta, en una línea

**Siete migraciones, de la 067 a la 073, todas en `loop4/integracion`.** Ninguna rama abierta (`ls/*`, `bo/*`, `br/*`, `docs/*`) agrega un `.sql` ni un runner más: no hay una 074. (La 074 que nombra `ls279-misconceptions.md` es una propuesta, sin archivo.)

Estado en producción según el roadmap: `main` (a452158) tiene las migraciones **hasta la 066**; la 067 vino con el loop del 8/12 y la 068 a la 073 con el de ahora; ninguno de los dos está mergeado a `main` (PR #480 contra `main`, sin mergear). Por eso la cuenta correcta es **067 a 073**, siete, y están corridas en staging. Lo que no puedo confirmar desde acá es si Mauro ya corrió alguna a mano en producción: el comando de verificación de abajo lo dice.

## Cómo correrlas

Una por una, en orden, desde la raíz del repo y con `.env.local` (producción). Cada runner pide escribir el id del proyecto de Neon antes de escribir nada (`scripts/lib/db-target.ts`); en CI se usa `CONFIRM_PRODUCTION=<id del proyecto>`. Sin `--env`, apunta a producción.

```powershell
npx tsx scripts/run-migration-067.ts
npx tsx scripts/run-migration-068.ts
npx tsx scripts/run-migration-069.ts
npx tsx scripts/run-migration-070.ts
npx tsx scripts/run-migration-071.ts
npx tsx scripts/run-migration-072.ts
npx tsx scripts/run-migration-073.ts
```

Todas son aditivas e idempotentes (`IF NOT EXISTS`): correr una dos veces no rompe nada. Cada runner anota la corrida en `schema_migrations`. Las siete tienen runner, usan `resolveDbTarget` y tienen válvula en el código (tabla de abajo).

Para comprobar qué hay, solo lectura: `SELECT version, applied_at FROM schema_migrations WHERE version >= '067' ORDER BY version;`. Si la 057 no figura en esa tabla (o `respuestas_reveladas` no existe), correla antes (ver «Dependencias»).

## La lista, en el orden en que se corren

| N.º | Qué hace | Aditiva | Runner | Código que depende y qué pasa si falta (válvula) | Staging |
|---|---|---|---|---|---|
| **067** `067-utm-content.sql` | Columna `hitos_docente.utm_content` (el anuncio dentro de una campaña) y un índice parcial. | Sí. | `run-migration-067.ts` | `lib/hitos-server.ts` (`tieneLa067`), `lib/embudo-hitos-server.ts`. Sin ella el hito se guarda igual sin `utm_content` y el embudo no ofrece el filtro por anuncio. | Corrida |
| **068** `068-intento-de-materia-personal.sql` | Columna `quiz_attempts.materia_personal_id` (la materia de «Me preparo solo») con su índice, y **rellena una vez** los intentos viejos con el criterio de antes (mismo alumno, materia personal con el mismo nombre, sin tarea ni grupo). | Sí; el relleno es un `UPDATE` solo de filas en `NULL`, idempotente. Es la única que toca datos. | `run-migration-068.ts` | `lib/materia-personal-server.ts` (`tieneLa068`), `app/api/quiz/save-result`, `app/api/quiz/history`. Sin ella el historial marca los intentos por el nombre de la materia, como antes. | Corrida |
| **069** `069-indices-consultas.sql` | Índice `quiz_attempts (user_id, completed_at DESC)` para el historial y la ficha. | Sí: solo un índice (bloquea escrituras de `quiz_attempts` unos milisegundos). | `run-migration-069.ts` | Ninguno depende: sin ella todo anda igual, solo más lento (`app/api/quiz/history`). | Corrida |
| **070** `070-feedback-de-la-correccion.sql` | Columna `respuestas_reveladas.feedback` (lo que la IA le dijo al alumno al corregir una corta). | Sí. | `run-migration-070.ts` | `lib/respuestas-reveladas-server.ts` (`tieneLa070`), pantalla «Corregir respuestas cortas» (BO3). Sin ella el motivo no se guarda y la pantalla dice «El motivo no quedó guardado». **Necesita la tabla de la 057.** | Corrida |
| **071** `071-programas-compartidos.sql` | Tabla `programas_compartidos`, y en `teacher_programs` las columnas `programa_compartido_id`, `compartir_con_profe`, `compartido_en`, `retirado_en`, con dos índices. | Sí. | `run-migration-071.ts` | `lib/programas-compartidos-server.ts`, `lib/materia-del-programa-server.ts`, `lib/progreso-compartido-server.ts` (atrapan 42P01 y 42703). Sin ella `/admin/programas` avisa que falta, `/preparar?programa=…` dice «Este link ya no está activo» y «Me preparo solo» funciona como antes. | Corrida |
| **072** `072-opiniones.sql` | Tabla `opiniones_materia` (la encuesta de «Me preparo solo») con su índice. | Sí. | `run-migration-072.ts` | `lib/opiniones-server.ts` (42P01). Sin ella la tarjeta no aparece, guardar responde 409 y `/admin/opiniones` avisa. Nada da 500. | Corrida |
| **073** `073-programa-alumno-unico.sql` | Índice único parcial `uq_teacher_programs_programa_alumno`: un alumno no puede tener dos materias activas del mismo programa compartido. | Sí, pero **puede fallar** si ya hay duplicados. | `run-migration-073.ts` | `lib/materia-del-programa-server.ts`. Sin ella todo anda como antes (el `INSERT` lleva `ON CONFLICT DO NOTHING` y un `WHERE NOT EXISTS`); solo falta la protección contra dos pestañas a la vez. **Necesita la columna de la 071.** | Corrida |

## Dependencias y orden

- **071 antes de 073** (el índice usa `programa_compartido_id`). El orden numérico ya lo cumple.
- **057 antes de 070**: la 070 hace `ALTER TABLE respuestas_reveladas`. El roadmap dice que la 054 a la 057 se corrieron con la cadena AH a AL y que `main` ya tiene todo hasta la 066, así que debería estar; la verificación de arriba lo confirma en un segundo.
- **067 necesita `hitos_docente` (064), 068 y 071 necesitan `teacher_programs`, 072 necesita `users` y `teacher_programs`**: todo eso existe desde antes de la 066.
- **Antes de la 073**: solo si ya está desplegado el código nuevo y hay alumnos que entraron por un programa compartido, revisá duplicados (solo lectura): `SELECT user_id, programa_compartido_id, COUNT(*) FROM teacher_programs WHERE personal = TRUE AND status = 'active' AND programa_compartido_id IS NOT NULL GROUP BY 1, 2 HAVING COUNT(*) > 1;`. Si da filas, archivá la repetida y recién ahí corré la 073. Si corrés las migraciones **antes** de mergear la PR, esa columna está vacía y la 073 no puede fallar.
- **Antes o después del deploy**: es indistinto para la seguridad de la app, porque las siete son aditivas y el código tiene válvula en cada una. Lo más ordenado es correrlas antes de mergear la PR #480, para que lo nuevo ande desde el primer minuto.

## Lo que señalo

- **Todas tienen runner y válvula**; ninguna falta. La 069 no tiene código que dependa de ella (la válvula es que no hace falta).
- **La 068 es la única que modifica datos** (el relleno). Es idempotente y acotada (solo filas con la columna en `NULL`), pero si querés un solo cuidado extra en producción, corréla fuera de la hora de más uso.
- **La 073 es la única que puede fallar**, y solo por duplicados: arriba está la consulta.
- **Tests de guardia**: `tests/migrations.test.ts` exige que no haya números repetidos ni nuevos huecos; hoy pasa sin una 074.
- **No confirmé el estado real de producción** (no tengo acceso). La línea del roadmap («hasta la 066», 8/12) puede estar vieja si alguna se corrió a mano después.
