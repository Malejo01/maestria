# LS354 · Páginas de algo que ya no existe

Se revisó cada `page.tsx` con un segmento dinámico: qué pasa si el recurso se borró, es de otra persona o el id es basura (letras, negativo, fuera de int4, `%` mal escapado, NUL).

## Qué se corrigió (era 500)
| Página | Problema | Ahora |
|---|---|---|
| `/reportes/[id]` | `Number(id)`: un id de 11 dígitos pasaba y la base daba «out of range for type integer» (500) | `idPositivoDeRuta`: 404 |
| `/teacher/tareas/[id]/imprimir` y `/imprimir-una` | lo mismo (y `1e3` pasaba como 1000) | `idPositivoDeRuta`: 404 |
| `/teacher/grupos/[id]` y `/teacher/grupos/[id]/imprimir` (por `grupoDelDocente`) | lo mismo: id fuera de int4 llegaba a la consulta | `grupoDelDocente` devuelve null: 404 |
| `/teacher/alumnos/[userId]` | `decodeURIComponent` lanzaba URIError con un `%` mal escapado (500); un NUL llegaba a la base | `idDeTextoDeRuta` (nuevo, `lib/id-valido.ts`): 404; el título de la pestaña usa el mismo chequeo |
| `/admin/docentes/[id]` | lo mismo que la ficha del alumno | `idDeTextoDeRuta`: 404 |

Un test por caso en `tests/paginas-ya-no-existe.test.tsx` (se vio en rojo antes del arreglo) y uno del helper en `lib/id-valido.test.ts`. Los ajenos se tratan como inexistentes: la lectura devuelve null para ambos y la página llama a `notFound()`.

## Ya estaba bien
- `/teacher/alumnos/invitacion/[id]`, `/teacher/diagnosticos/cargar/[quizId]`, `/teacher/diagnosticos/imprimir/[quizId]`, `/teacher/tareas/[id]/revisar`: `idPositivoDeRuta` y `notFound()`.
- `/informe/[token]`: un token mal formado se descarta sin consultar; uno revocado, vencido o inexistente muestra «El informe no existe» (texto amable, sin diferenciar).
- `/teacher/institucion/unirse/[token]`: token inválido muestra el estado vacío «invitación inválida».
- `/aula/[codigo]`: código con forma inválida o inexistente lo resuelve la vista previa con su estado (400/404 y texto amable en la pantalla).
- `/probar/[nivel]`, `/ayuda/[slug]`, `/novedades/[slug]`: slug validado, `notFound()`.
- `/admin/programas/[clave]` y `/alumnos`: `obtenerPrograma` valida el id y el slug, `notFound()`.
- `/autodidacta/[id]` y las fichas de alumno e invitación (páginas de cliente): leen por la API, que responde 400/404 (LS298b), y la pantalla muestra el texto de «no existe» o el error amable.
- Ningún caso de redirección en loop: ninguna de estas páginas redirige a otra que vuelva a ella.

## No se tocó
- `/teacher/diagnosticos/cargar/[quizId]` arma `invitacion=${Number(invitacion)}` desde el query string (puede quedar `NaN` si falta); lo valida la API que lee el cliente. Sin cambio.
