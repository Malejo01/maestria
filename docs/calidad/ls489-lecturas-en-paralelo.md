# LS489 · Lecturas en serie que pasan a paralelo

Criterio: solo lecturas, independientes entre sí, y **el chequeo de permiso o existencia primero, en serie**; después, el resto junto con `Promise.all`. El manejo de errores de cada lectura (`.catch`, `try`) quedó donde estaba.

## Lo que pasó a paralelo

| Archivo | Lecturas que van juntas | Qué quedó en serie y por qué |
|---|---|---|
| `app/api/teacher/classrooms/[id]/report/route.ts` (informe del grupo) | alumnos, temas, temas por alumno, tareas (las 4 que ya iban juntas) **+ prácticas extra + invitados que faltan** (6 en total, antes 4 y 2 más en serie) | `getOwnedClassroom` (permiso) y `tareasConLista` (su resultado entra en las consultas) antes; `conDestinatarios` después, porque usa las filas de tareas. El `.catch` de invitados se conserva (si falla, el conteo es el de los que entraron) |
| `app/api/teacher/classrooms/[id]/assignments/[assignmentId]/route.ts` GET (planilla de la tarea) | la tarea y la lista de alumnos con sus intentos | `loadContext` (grupo del docente) antes; el 404 si la tarea no existe sale igual (la lectura de alumnos se descarta). `conDestinatarios` e `invitadosSinEntrarDelGrupo` quedan después: dependen del destinatario de la tarea |
| `app/api/teacher/grupos/[id]/reparto/route.ts` GET | `bloqueoIndividual` y `resumenDelPlan` | `proponerDelDiagnostico` (que dice si el diagnóstico es suyo, 404) antes |
| `app/api/teacher/alumnos/route.ts` POST | `tieneLa051` y `leerMateriasDelDocente` | validación del cuerpo antes; las escrituras vienen después |
| `app/(publica)/precios/page.tsx` | plan del docente y pixel del visitante | nada: no hay datos protegidos; `getViewer` se resuelve una vez por pedido |
| `app/admin/planes/page.tsx` | pagos recientes y candidatos a la garantía | `getAdminViewer` (404) antes; `listarDocentesConPlan` queda aparte, con su `try` propio que arma el mensaje de error |
| `app/(app)/teacher/institucion/page.tsx` | invitaciones pendientes y docentes de la institución | `vistaDeCoordinacion` (permiso: 404 si no coordina) antes |
| `app/(app)/cuenta/avisos/page.tsx` | preferencias y «mail verificado» | `getTeacherViewer` y la válvula `tieneLa054` antes. Un matiz: si una de las dos falla, antes `preferencias` ya estaba leída y ahora queda la de por defecto; en ese caso `conMigracion` es `false` y la pantalla avisa que no está disponible igual |
| `app/(app)/teacher/alumnos/[userId]/page.tsx` | ficha inicial del alumno y modalidad del docente | el permiso de la ficha se chequea dentro de `leerFichaInicial` (con el docente) y la ficha mantiene su `try` propio |

## Lo que se miró y queda en serie

| Dónde | Por qué |
|---|---|
| `app/api/student/classrooms/route.ts` | una sola lectura (`aulasDelAlumno`) |
| `app/api/teacher/classrooms/[id]/assignments/[assignmentId]/en-vivo/route.ts` | `getOwnedClassroom` y después `leerEnVivo`: es permiso y datos protegidos |
| `app/(app)/teacher/grupos/[id]/page.tsx`, `.../imprimir/page.tsx` | `cargarGrupo` / `grupoDelDocente` (permiso y existencia) y la etiqueta de la materia usa su resultado; el permiso de imprimir va antes del resto |
| `app/api/teacher/diagnosticos/route.ts` | `grupoDe` usa el resultado de `temasDificilesDe` |
| `app/api/teacher/quizzes/[id]/corregir-tipos/route.ts` | `proponerCorrecciones` (llamada de IA) usa el área de la materia |
| `app/api/autodidacta/materias/route.ts` | son escrituras |
| `app/(app)/aulas/page.tsx`, `app/admin/programas/[clave]/page.tsx`, `app/(app)/autodidacta/[id]/layout.tsx` | cada lectura depende del viewer o de la anterior, o es un ramo alternativo |
| `app/admin/embudo/page.tsx` | ya estaba en `Promise.all` |
| `/api/teacher/hoy` | no existe en esta rama |

## Verificación

- `--maxWorkers=2`: `app/api/teacher/classrooms`, `app/api/teacher/grupos`, `app/api/teacher/alumnos`, `app/(app)`, `precios` y `app/admin`: 51 archivos y 487 tests verdes, antes del test nuevo.
- Test nuevo `app/api/teacher/classrooms/[id]/report/route.permiso-antes.test.ts`: un grupo ajeno da 404 y **no se lee nada** (ni tareas, ni alumnos, ni prácticas, ni invitados); y en un grupo propio las lecturas arrancan juntas antes de que termine ninguna (las de prácticas e invitados quedan abiertas a la vez).
- tsc y eslint limpios en lo tocado.
- Qué se gana: una o dos idas a la base menos por pedido en el informe, la planilla, la ficha y las pantallas de cuenta. La medición real (Neon, latencia por consulta) no se hizo en local; el efecto es restar tantas esperas como lecturas pasaron a paralelo.
- No hay migraciones ni variables.
