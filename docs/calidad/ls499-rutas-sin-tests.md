# LS499 · Rutas de `app/api` sin un `route.test.ts` al lado

Hallazgo grave: ninguno. En las 31 rutas no apareció una que deje leer o escribir algo ajeno. Donde la ruta toca datos de otra persona, la consulta lleva el id de la sesión (`WHERE ... user_id = / teacher_id =`), o la ruta saca el id de un token firmado.

Quedan fuera, como pidió el ítem: `auth/[...nextauth]` (solo reexporta los handlers) y los GET públicos de `curriculum/*`.

## Tabla: dónde se prueba hoy cada ruta

Leyenda de cobertura: **aj** = recurso ajeno (404/403 sin leer ni escribir), **401** = sin sesión o invitado, **ok** = camino feliz, **dev** = devuelve lo del viewer, **gen** = recorrido genérico de cuerpos (LS480 / LS298b, solo prueba que un cuerpo roto no da 500).

| Ruta | Métodos | Cubierta antes por | Qué cubría | Qué se hizo |
|---|---|---|---|---|
| admin/instituciones | POST | `tests/instituciones-rutas.test.ts` | apagada 404, no admin 404, 409, ok | ya cubierta |
| admin/reportes | GET | `lib/reportes-server.test.ts` (solo la lib) | nada de la ruta | **test nuevo** |
| admin/reportes/[id] | PATCH | ídem | nada de la ruta | **test nuevo** |
| autodidacta/[id]/resultados | POST | `tests/permisos/alumno-invitado.test.ts` | aj (materia ajena 404, sin INSERT), 401 | ya cubierta |
| autodidacta/materias | POST | `alumno-invitado` | 401 | **test nuevo** (400, 409, ok con id de la sesión) |
| avisos-mail/baja | POST | `lib/email/baja*.test.ts` (solo el token) | firma, vencimiento | **test nuevo** (la ruta: id del token, no del cuerpo) |
| curriculum/* | GET | fuera de alcance | | |
| feedback/avisos/visto | POST | nada | nada | **test nuevo** |
| pagos/resumen | POST | nada | nada | **test nuevo** |
| quiz/attempt/[id] | GET | `alumno-invitado`, `rutas-ajenas`, `al0-*` | aj, 401, sin clave | ya cubierta |
| student/a-reforzar | POST | `alumno-invitado`, `seguridad-alumno-ia` | invitado, límites | ya cubierta |
| student/assignments/[id]/corregir | POST | `alumno-invitado`, `al0-respuestas-*` | aj (404 sin clave), invitado, ok | ya cubierta |
| student/diagnostic-report | GET | `alumno-invitado`, `student-routes-report-failures` | dev (solo lo propio), 401 | ya cubierta |
| student/practica-extra | GET, POST | `alumno-invitado` | aj (tarea de otro grupo), invitado | ya cubierta |
| student/progreso | GET | `alumno-invitado` | dev (solo lo propio), invitado | ya cubierta |
| student/racha | GET, POST | `alumno-invitado` (solo GET de invitado) | dev | **test nuevo** (401, POST con id de la sesión) |
| student/repaso | GET | `alumno-invitado` | dev, invitado | ya cubierta |
| subjects/meta | GET | solo guardia de `getViewer` | nada | **test nuevo** |
| teacher/banco/guardadas/[id] | PATCH, DELETE | `rutas-ajenas` (DELETE ajeno), `topes-de-campo` | aj (DELETE), límites | **test nuevo** (PATCH, 401, 400, 503, ok) |
| teacher/classrooms/[id] | PATCH, DELETE | `rutas-ajenas` | aj (404, escrituras con el id de la docente) | **test nuevo** (403, 400, ok, código) |
| teacher/classrooms/[id]/students/[userId] | GET, PATCH | `rutas-ajenas`, `a-reforzar-staging` | aj (grupo ajeno) | **test nuevo** (alumno fuera del grupo, consultas acotadas, ok) |
| teacher/grupos/[id]/reportes | GET | `rutas-ajenas` | aj | **test nuevo** (403, 400, ok) |
| teacher/institucion/docentes/[id] | DELETE | `lib/instituciones-rutas.test.ts` | apagada, 401, 404 ajena, 409, ok | ya cubierta |
| teacher/institucion/invitaciones | POST | `tests/instituciones-rutas.test.ts` | 404, 401, ok, 409 | ya cubierta |
| teacher/institucion/invitaciones/[id] | DELETE | `lib/instituciones-rutas.test.ts` | idem | ya cubierta |
| teacher/institucion/unirse | POST | `tests/instituciones-rutas.test.ts` | 404, 401, 410, 409 | ya cubierta |
| user/tips | GET, POST | `alumno-invitado` (GET invitado) | invitado sin datos | **test nuevo** (POST con id de la sesión, eco para invitado, 400) |

## Tests nuevos (13 archivos, junto a cada `route.ts`)

`admin/reportes`, `admin/reportes/[id]`, `autodidacta/materias`, `avisos-mail/baja`, `feedback/avisos/visto`, `pagos/resumen`, `student/racha`, `subjects/meta`, `teacher/banco/guardadas/[id]`, `teacher/classrooms/[id]`, `teacher/classrooms/[id]/students/[userId]`, `teacher/grupos/[id]/reportes`, `user/tips`.

Cada uno fija el comportamiento actual: sin sesión (401, o 403 / 404 según la ruta), rol equivocado, recurso ajeno sin leer ni escribir, entradas inválidas (400) y un camino feliz. Donde la ruta escribe, la base simulada anota las consultas y se exige que el id de la sesión viaje en la escritura (`feedback/avisos/visto`, `teacher/classrooms/[id]`, `user/tips`, `students/[userId]`).

## Cosas que se ven al leer las rutas (sin cambiar)

- `teacher/classrooms/[id]` PATCH: valida el dueño con `getOwnedClassroom` y además el UPDATE filtra por `teacher_id`: dos barreras.
- `user/tips` GET: ante un error de base devuelve `{ tips: [] }` con 200 (oculta la falla al alumno). Lo fija el test; es una decisión vieja, no se tocó.
- `admin/reportes*` devuelven 404 (no 403) al que no es admin: no confirman que la ruta existe.
- `student/racha` está marcada como deuda (nadie la llama): el test cubre su permiso hasta que se retire.
