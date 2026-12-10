# Permisos de alumno, invitado y «Me preparo solo» (BL1b) · 10/12/2026

Resultado: 0 hallazgos. Ninguna de las rutas revisadas deja leer o escribir lo de otra persona. Se agregó un test por caso (`tests/permisos-alumno.test.ts`, 30 tests). Una mutación de prueba (sacar el dueño de la consulta del intento) hizo fallar el test, como corresponde.

Cómo se probó: una base simulada que devuelve la fila solo si el id del viewer viaja como parámetro de la consulta y es el de un dueño; si la ruta no filtra por el viewer, devuelve la fila igual y el test ve un 200. Cada grupo lleva un control con la dueña para que no sea vacío.

| Ruta | Método | Id / entrada | Quién puede | Cómo se verifica | Estado |
|---|---|---|---|---|---|
| /api/quiz/attempt/[id] | GET | id de intento | Dueño no invitado | `att.user_id = viewer` (route.ts:40); invitado 401 (l.16) | OK, test |
| /api/quiz/history | GET | filtros de texto | Dueño no invitado | todas las consultas `att.user_id = viewer` (route.ts:103, 135); un `userId` en la query se ignora | OK, test |
| /api/quiz/save-result | POST | assignmentId | Miembro activo y destinatario | JOIN con el viewer (route.ts:62) + `visibleParaAlumno` (l.72) | OK, test |
| /api/quiz/save-result | POST | classroomId | Miembro activo | consulta de membresía (l.190); si no, se guarda sin grupo | OK, test |
| /api/quiz/save-result | POST | practicaExtraId | Dueño de la práctica y miembro | `pe.user_id = viewer` + membresía (practica-extra-server.ts:229-238); si no, práctica suelta | OK, test |
| /api/quiz/save-result | POST | materiaPersonalId | Dueño de la materia | `user_id = viewer AND personal = TRUE` (materia-personal-server.ts:42); si no, no se liga | OK, test |
| /api/quiz/save-result | POST | clientAttemptId | Mismo usuario | `user_id = viewer` (intento-idempotente-server.ts:61) | OK |
| /api/quiz/pista | POST | contexto.assignmentId | Miembro del grupo | `abrirTareaParaCorregir(viewer)` (tarea-alumno-server.ts:55); 403 | OK, test |
| /api/student/assignments/[id] | GET | id de tarea | Miembro activo y destinatario | JOIN con el viewer (route.ts:58) + `visibleParaAlumno` (l.72); invitados incluidos | OK, test |
| /api/student/assignments/[id]/corregir | POST | id de tarea | ídem | `abrirTareaParaCorregir` (tarea-alumno-server.ts:55) | OK, test |
| /api/student/en-vivo | POST | assignmentId | ídem | `abrirTareaParaCorregir`; sin tarea no se escribe | OK, test |
| /api/student/diagnosticos/[id]/resultado | GET | id de tarea | Miembro activo y destinatario | diagnostico-alumno-server.ts:30 + `visibleParaAlumno` (l.37); intentos por `user_id` (l.55) | OK, test |
| /api/student/practica-extra | GET, POST | asignacion | Miembro activo | `tareaDelAlumno` con el viewer (practica-extra-server.ts:57); sin tarea no se reserva | OK, test |
| /api/autodidacta/[id] | GET | id de materia | Dueño no invitado | `user_id = viewer AND personal = TRUE` (autodidacta-server.ts:150) | OK, test |
| /api/autodidacta/[id] | PATCH fecha | id | Dueño | UPDATE con `user_id` (autodidacta-server.ts:288-297) | OK, test |
| /api/autodidacta/[id] | PATCH nombre | id | Dueño | autodidacta-server.ts:322 | OK, test |
| /api/autodidacta/[id] | PATCH archivar | id | Dueño | autodidacta-server.ts:: el UPDATE ya no pide el estado de origen y sigue atado a `user_id` y `personal` | OK, test |
| /api/autodidacta/[id] | DELETE | — | El método no existe | — | OK |
| /api/autodidacta/[id]/resultados | POST | id | Dueño | `guardarResultado` inserta solo si la materia es del viewer (autodidacta-server.ts:339) | OK, test |
| /api/autodidacta/[id]/trabajo-practico | POST | id | Dueño | `leerMateriaPersonal` (ruta l.38) → 403 sin llegar a la IA; la firma incluye usuario y materia | OK, test |
| /api/generate-quiz (práctica y simulacro) | POST | teacherProgramId | Dueño | `accesoParaGenerar` marca `ajena` (autodidacta-server.ts:209-217); la ruta responde 403 (route.ts:139) | OK, test de la función |
| /api/autodidacta, /materias | GET, POST | — | Viewer | todo por `viewer.id` | OK |
| /api/student/{classrooms,progreso,racha,repaso,a-reforzar,contexto,diagnostic-report,viewer} | GET, POST | ninguno ajeno | Viewer | siempre `viewer.id`; ninguna toma un `userId` del pedido | OK (lectura) |
| /api/student/guest/claim | POST | cookie firmada | Quien tiene sesión real y la cookie del invitado | exige las dos identidades (route.ts:35-45); el id sale de la cookie firmada | OK |
| /api/student/guest/practica | GET | — | Invitado | por `viewer.id` | OK |
| /api/classrooms/join | GET, POST | código, invitacionId | Quien tenga el código | `invitacionId` se busca solo entre las pendientes del grupo del código (route.ts:93-104) | OK (el código es la credencial) |
| /api/user/{profile,tips,consentimiento-meta} | GET, POST, PATCH | — | Viewer no invitado | `WHERE id/user_id = viewer` | OK (lectura) |
| /api/ayuda/como-hago | POST | texto | Con sesión | no toca datos de otros | OK |

## Notas

- Sin P0 ni fuga: no hubo arreglo de código, solo el test.
- Una materia personal ajena da 404 en lectura y escritura, pero 403 en `trabajo-practico` y `generate-quiz`; y `/api/quiz/pista` da 403 en una tarea ajena. Eso distingue «existe pero no es tuya» de «no existe» a quien adivine ids enteros. Es bajo; se puede unificar a 404.
- `/api/generate-quiz` consulta `preguntasAEvitar(teacherProgramId)` antes de revisar el dueño. Solo se usa en el servidor y no sale en la respuesta; queda para la revisión del lado docente.
- No se escribió test de guest/claim con la cookie de otra persona: depende de la firma (`verifyGuestToken`), que tiene sus propios tests.
