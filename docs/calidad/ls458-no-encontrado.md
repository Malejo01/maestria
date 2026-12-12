# LS458 · Cuando algo no existe o no es tuyo

Se barrieron las rutas dinámicas con tres casos: id que no existe, id de otra docente e id mal formado (texto, decimal, negativo, 0, `1e3`, más grande que un int4). Lo esperado: `notFound()` o una pantalla propia con título, frase y link al inicio; lo ajeno se ve igual que lo inexistente.

## Estado por ruta

| Ruta | Inexistente / ajena / mal formada | Antes | Ahora |
| --- | --- | --- | --- |
| `/teacher/grupos/[id]` | `notFound()` los tres (id validado antes de consultar; la consulta ya filtra por dueña) | bien | test nuevo |
| `/teacher/tareas/[id]/revisar` | mal formado: `notFound()`; inexistente/ajena: 404 de la API → `PaginaNoEncontrada` (LS267b) | bien | test del mal formado |
| `/teacher/alumnos/invitacion/[id]` | mal formado: `notFound()`; inexistente o ajena: «ya entró» (la API da 404 para las dos) | bien | test del mal formado |
| `/teacher/diagnosticos/cargar/[quizId]`, `/diagnosticos/imprimir`, `/tareas/[id]/imprimir`, `imprimir-una`, `/grupos/[id]/imprimir` | `notFound()` (consulta con `user_id`) / `PaginaNoEncontrada` | bien | sin cambio |
| `/probar/[nivel]`, `/ayuda/[slug]`, `/novedades/[slug]`, `/reportes/[id]`, `/admin/*/[id]` | `notFound()` | bien | test de `/probar` |
| `/informe/[token]`, `/aula/[codigo]`, `/teacher/institucion/unirse/[token]` | pantalla propia (título + frase), igual para token vencido, revocado, inexistente o mal formado | bien | sin cambio |
| **`/teacher/alumnos/[userId]`** | alumno ajeno o inexistente: la ficha mostraba «Ese alumno no está en tus grupos.» (confirma que existe) con «Reintentar» | **mal** | `notFound()` desde el servidor; si llega al cliente, `PaginaNoEncontrada` sin «Reintentar» |
| **`/autodidacta/[id]`** | materia ajena, inexistente o id mal formado: una línea de texto del servidor, sin título ni salida | **mal** | `notFound()` en el layout (la misma 404 para ajena e inexistente); un fallo de lectura se dice aparte, con «Reintentar» (`CargaFallida`) |

## Qué se cambió

- `components/docente/ficha-alumno.tsx`: un 404 muestra la 404 de siempre; el texto `noEsTuAlumno` se borró (nadie más lo usaba).
- `app/(app)/teacher/alumnos/[userId]/page.tsx`: si la lectura da null (no existe o no es suya) llama a `notFound()`; si la lectura falla, no (LS95).
- `app/(app)/autodidacta/[id]/layout.tsx` y `page.tsx`: ídem; el id se valida con `idPositivoDeRuta`.
- **404 por sección**: `app/(app)/not-found.tsx` y `app/admin/not-found.tsx` (con `components/layout/no-encontrada-por-rol.tsx`, que usa también la raíz). Antes solo existía la de la raíz, que Next dibuja fuera de los marcos: la 404 de una pantalla de docente o alumno perdía la barra. Quien no es admin sigue viendo la de la raíz (la 404 sale del layout de `/admin`, antes del marco).
- Tests: `tests/no-encontrado.test.ts` (grupo, ficha, invitación, revisar, `/probar`, y las tres 404 de sección), `components/docente/ficha-alumno.ls458.test.tsx`, `app/(app)/autodidacta/[id]/page.test.tsx` y `layout.ls364.test.ts`. Rojo comprobado quitando cada arreglo.

## Textos nuevos (para Mauro)

- `AUTODIDACTA.queCargamos` = «la materia» (forma «No pudimos cargar la materia.»).
- Se borró `FICHA_ALUMNO.noEsTuAlumno` («Ese alumno no está en tus grupos.»).

## Para mirar en el navegador

- `/teacher/alumnos/nadie` y `/autodidacta/99999`: la 404 con la barra puesta y «Ir al inicio».
- `/autodidacta/abc` igual.

## Lo que no se tocó (y por qué)

- `/teacher/alumnos/invitacion/[id]` inexistente muestra «ya entró»: la API responde 404 igual para «usada» que para «nunca existió», así que no se puede distinguir sin cambiar la API.
- `/informe/[token]` no lleva link al inicio: es para la familia sin cuenta; la salida útil es «Pedile al docente uno nuevo».
- No hay navegador en la comprobación: lo de la barra en la 404 depende de cómo Next monta `not-found.tsx` por segmento; está pendiente de verlo en `:3000`.
