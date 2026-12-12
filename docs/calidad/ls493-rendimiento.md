# LS493 · Lo seguro de LS309

Criterio: solo lo que no necesita migración, índice ni variable, no cambia nada visible (mismos datos, orden y permisos) y se prueba con un test.

Al leer el código actual, la mayoría de las 8 propuestas ya estaban hechas por ítems anteriores (LS313, LS314, LS318c, LS420): el informe de LS309 se escribió sobre un estado que la rama ya superó. Se verificó propuesta por propuesta.

| # | Propuesta | Estado | Dónde / por qué |
|---|---|---|---|
| P1 | Latido en vivo: una sola sentencia que valide y escriba | **No hecha** | Hoy el latido abre la tarea con 2 consultas (LS313b ya trajo `tipo` y el conteo de intentos en la primera) más el upsert. Fundir validación y escritura en un `INSERT ... SELECT` cambia los códigos de respuesta (hoy 403/404/400 distintos según el motivo) y reparte las reglas de permiso entre SQL y TypeScript: no cumple «mismo comportamiento». Queda como propuesta |
| P2 | Panel en vivo: juntar lecturas | **Ya estaba** | `leerEnVivo` (`lib/en-vivo-server.ts`) lee miembros, reveladas, progreso y pistas con `Promise.all` (LS313 P2) |
| P3a | `save-result`: preguntas, reveladas y feedbacks en paralelo | **Ya estaba** | `Promise.all` en `app/api/quiz/save-result/route.ts` (LS314); test `route.rendimiento.test.ts` |
| P3b | `resolverPorAciertos` en `after()` | **No hecha** | Se espera a propósito: con `after()` había una carrera con el historial y «Ya lo dominás» (lo dice el comentario de la ruta y lo fija un test de LS314). Cambiaría lo que ve la persona |
| P3c | La comprobación del usuario es una ida y vuelta por guardado | **Hecha ahora** | La comprobación del usuario y la reserva del id del intento (`nextval`) no dependen una de otra: salen juntas con `Promise.all`. Una ida y vuelta menos por guardado, mismo resultado y misma red de seguridad (si el usuario falta, se crea antes de guardar). Test en rojo contra `HEAD` |
| P3d | `laBaseAceptaElTipo` consulta `pg_constraint` sin caché | **Ya estaba** | LS420: una lectura de las definiciones, el «sí» se recuerda y el «no» 10 s (`lib/tipos-moodle-server.ts`) |
| P4 | `GET` de la tarea: `tipo` y conteo de intentos en la primera consulta | **Ya estaba** | `app/api/student/assignments/[id]/route.ts` los trae con `to_jsonb(q) ->> 'tipo'` y un subselect (LS313 P4); lo mismo `abrirTareaParaCorregir` (LS313b) |
| P5 | Campanita y repaso: no traer 3.000 filas completas en cada `GET /api/avisos` | **No hecha** | Un caché en memoria de unos minutos retrasaría el conteo que ve la persona; una consulta nueva sin columnas pesadas cambia el SQL que sirve a dos pantallas y necesita comparar resultados con datos reales. Queda como propuesta |
| P6 | «Hoy»: juntar la cola y no leer los miembros dos veces | **Ya estaba** | `lib/esta-semana-server.ts`: miembros leídos una vez y cola con `Promise.all` (LS314 P6, LS318c). Falta (no hecho): el aviso semanal recorre a los docentes en serie; paralelizarlo cambia la carga sobre la base y los cortes por tiempo: decisión del lead |
| P7 | Ficha: `leerMiembros` filtrado por alumno | **Ya estaba** | `leerMiembros(teacherId, grupoId, userId)` (`lib/alumnos-docente-server.ts`). `leerTemas` con `json_agg` sin límite sigue igual (cambia el SQL de una pantalla) |
| P8 | Índice `classroom_assignments (teacher_quiz_id)` | **No hecha** | Es una migración: la decide y la corre el lead en staging, y con el volumen de producción, no con el de staging |

## Extra revisado

Los polling del panel en vivo, «Rindiendo ahora» y la campanita ya no piden con la pestaña oculta (`document.visibilityState`) y piden de nuevo al volver: no hay nada que agregar ahí.

## Cambios

- `app/api/quiz/save-result/route.ts`: `Promise.all` de la comprobación del usuario y la reserva del id.
- `app/api/quiz/save-result/route.rendimiento.test.ts`: 2 casos nuevos (las dos consultas arrancan juntas con la del usuario todavía pendiente; el usuario faltante se crea igual). El primero es rojo contra la versión anterior.
- No se tocó nada de LS489 / LS484 (informe del grupo, planilla de la tarea, `deshacerReparto`).

## Para el lead

Si querés seguir: P1 (latido) es la de más volumen del sistema y la más rentable, pero merece un ítem propio con tests de los códigos de error; P5 y P8 piden medir con datos de producción.
