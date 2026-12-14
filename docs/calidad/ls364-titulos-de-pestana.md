# LS364 · El título de cada pestaña

Hecho sobre `loop4/integracion` (523a5e90). El layout raíz ya tenía `title.template = '%s · MaestrIA'` y un título por defecto; las páginas ponen solo su parte («Mis materias»), sin la marca.

## Qué había

61 `page.tsx` bajo `app/`. 42 tenían su título (`metadata` o `generateMetadata`). De las otras 19, 3 lo heredaban de un layout propio (`/history`, `/autodidacta`, la portada de `/admin`), 1 es la portada pública y 15 no tenían uno que las distinguiera:

| Página | Antes | Ahora |
|---|---|---|
| `/admin/ai-usage`, `/admin/codigos`, `/admin/docentes`, `/admin/embudo`, `/admin/opiniones`, `/admin/planes`, `/admin/programas`, `/admin/reportes`, `/admin/salud` | todas «Administración · MaestrIA» (el título del layout del panel) | «Uso de IA · Administración», «Códigos · Administración»… (la sección, igual que la barra) |
| `/admin/programas/[clave]` | «Administración» | «Programa · Administración» |
| `/admin/programas/[clave]/alumnos` | «Administración» | «Alumnos del programa · Administración» |
| `/admin/docentes/[id]` | «Administración» | «Docente · Administración» |
| `/precios/pagar` | el título de la portada | «Pagar» |
| `/precios/gracias` | el título de la portada | «Gracias por tu pago» |
| `/autodidacta/[id]` | «Me preparo solo para un examen» (igual que el índice) | el nombre de la materia de quien mira; «Mi materia» si no es suya, si es invitado, si falla la lectura o si el id no sirve |

`/` (la portada) sigue con el título por defecto, a propósito (con sesión redirige). `/admin` (la portada del panel) sigue con «Administración».

## Privacidad

- Ningún título nuevo lleva el nombre de otra persona. Los de `/admin` son genéricos aunque la página sea de un docente o de un programa.
- El único título nuevo con datos es el de la materia propia en `/autodidacta/[id]`: sale de `leerMateriaPersonal(viewer.id, id)`, que ya verifica de quién es, y no se calcula para invitados.
- Las páginas públicas no cambian (siguen con la guardia de BD11).

## Cómo

- Textos en `lib/textos.ts`, en `TITULOS`: `pagar`, `pagoRecibido`, `materiaPropia`, `adminPrograma`, `adminAlumnosDelPrograma`, `adminDocente`. Los nombres de las secciones de `/admin` salen de `ADMIN.secciones`, los mismos de la barra.
- `lib/titulos.ts`: `tituloDeAdmin(pagina)` («Embudo · Administración») y `SECCION_ADMIN`.
- `app/(app)/autodidacta/[id]/layout.tsx`: `generateMetadata` y una sola lectura por pedido (`cache` de React) que comparten el título y la pantalla.

## Guardia

`tests/titulos-de-pestana.test.ts`: toda `page.tsx` tiene título propio, o hereda el de un layout que es solo suyo (si dos páginas cuelgan del mismo layout, no se distinguen), o redirige, o está en una lista con motivo (hoy solo la portada). Además, cada página de `/admin` (menos la portada del panel) tiene el suyo. No corrí la guardia contra el estado anterior; en su primera versión marcó las dos páginas que compartían layout (`/autodidacta` y la portada de `/admin`), y eso llevó a la regla del layout «solo suyo».
`tests/bd11-titulos.test.ts` suma el layout de la materia propia a la lista de las que calculan un título con datos.

## Textos para Mauro

«Pagar», «Gracias por tu pago», «Mi materia», «Programa», «Alumnos del programa», «Docente». Las secciones del admin usan los textos que ya existían.

## Para decidir

- Si la materia propia debería mostrarse con el nombre o solo «Mi materia». Hoy lleva el nombre, solo para su dueño.
- Las secciones de la ficha de un alumno dentro del admin no llevan nombre: se puede sumar si el admin lo quiere.

## Verificación

`npx vitest run tests/titulos-de-pestana.test.ts lib/titulos.ls364.test.ts tests/bd11-titulos.test.ts "app/(app)/autodidacta" tests/admin-seguridad.test.ts tests/exports-de-rutas.test.ts tests/sistema-de-diseno.test.ts --maxWorkers=2`, `tsc` y eslint de lo tocado, sin hallazgos. No se miró en el navegador.
