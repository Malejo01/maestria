# Permisos de alumno, invitado y «Me preparo solo» (BL1b) · 10/12/2026

Complementa `permisos-2026-12-10.md` (BL1). Sin hallazgos nuevos, sin P0 y sin cambios de código: solo correcciones a la columna «quién puede» y tests nuevos.

## Correcciones a la tabla de BL1 (revisadas a mano en el código)

| Ruta | La tabla dice | En el código |
|---|---|---|
| `quiz/pista` | Cuenta; id «materia» | El id es `contexto.assignmentId`. En una tarea acepta también al invitado (tiene que ser miembro del grupo, `quiz/pista/route.ts:40-43`); fuera de una tarea, solo cuenta (l.55). Una tarea ajena da 403. |
| `student/guest/practica` | Cuenta | Solo invitado: a cualquier otro le responde `{ invitado: false }` (`route.ts:18`). |
| `student/viewer` | Cuenta | Sesión: devuelve `isGuest` para el invitado. |
| `generate-quiz` | Cuenta | Sesión: el invitado también genera, acotado a los programas de sus grupos (`route.ts:82-96`, `gruposDelInvitado`). |
| `feedback` | Cuenta | Sesión: guarda `isGuest` (`route.ts:87`). |
| `classrooms/join` | Cuenta | Sin sesión también: crea un invitado. El código del grupo es la credencial. |
| `ayuda/como-hago` | Docente | Correcto (`getTeacherViewer`, l.25). |
| `user/tips` GET | Cuenta | Al invitado le devuelve `{ tips: [] }` sin consultar. |
| `autodidacta/[id]` PATCH archivar | — | No existe en esta rama (llega con BK3); cuando llegue, su UPDATE tiene que llevar `user_id` y `personal = TRUE`. |

Otros detalles de la columna «quién puede»: `quiz/pista`, `autodidacta/[id]/trabajo-practico` y `generate-quiz` responden 403 con un recurso ajeno, el resto 404. Es bajo (ids enteros), se puede unificar a 404.

## Casos nuevos (`tests/permisos/alumno-invitado.test.ts`, 44 tests)

- Intento, historial y resultado de diagnóstico de otro alumno; invitado 401 donde no entra.
- Tarea de un grupo ajeno, para alumno e invitado, en: `student/assignments/[id]`, `.../corregir`, `quiz/pista`, `student/en-vivo`, `student/practica-extra` (GET y POST), `student/diagnosticos/[id]/resultado` y `quiz/save-result` (no se guarda nada).
- `save-result`: `classroomId`, `practicaExtraId` y `materiaPersonalId` ajenos no se enlazan al intento (práctica y simulacro incluidos).
- Invitado en todas las rutas que lo aceptan (`student/classrooms`, `progreso`, `racha`, `avisos`, `diagnostic-report`, `guest/practica`): ninguna consulta lleva el id de otra persona. En las de solo cuenta (`repaso`, `a-reforzar`, `autodidacta`, `materias`, `user/profile`, `user/tips`) no ve ni escribe nada. En `generate-quiz`, un programa de un grupo ajeno da 403.
- «Me preparo solo» con la materia de otro alumno: GET, PATCH de fecha y de nombre, y el resultado de diagnóstico, práctica y simulacro (404 los tres); trabajo práctico, generar y corregir (403); `accesoParaGenerar` marca `ajena`.
- Cada bloque tiene un control con la dueña. Sacar el dueño de la consulta del intento hizo fallar el test.
