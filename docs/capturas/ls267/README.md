# LS267 · el 404 dentro del marco (11/12/2026)

Staging, sin IA, usuarios ficticios `stg-ls267-` (borrados: quedan 0). Docente y alumna, a 1280 y 390 px, con axe (`wcag2a`, `wcag2aa`, `best-practice`), conteo de `main` y `[role="main"]`, estado HTTP y `meta robots`. Punta de `loop4` con LS228. Datos crudos en `resultado.json`; el spec queda fuera del repo.

## Resultado

| Ruta (rol) | Estado HTTP | `main` + `[role=main]` | Marco (barra) | axe | Qué muestra |
|---|---|---|---|---|---|
| `/teacher/grupos/99999999` (docente) | **200** | 1 | sí | 0 | La 404 dentro del marco; `robots: noindex` |
| `/reportes/99999999` (docente) | **200** | 1 | sí | 0 | La 404 dentro del marco; `noindex` |
| `/reportes/99999999` y `/reportes/abc` (alumna) | **200** | 1 | sí | 0 | La 404 dentro del marco; `noindex` |
| `/teacher/ruta-que-no-existe-ls267` (docente) | 404 | 1 (`role="main"`) | no | 0 | La 404 sola |
| `/ruta-que-no-existe-ls267` (alumna) | 404 | 1 (`role="main"`) | no | 0 | La 404 sola |
| `/teacher/tareas/99999999/revisar` (docente) | **200** | 1 | sí | **1 moderado** | **No es una 404**: «No pudimos cargar la tarea» (ver abajo) |

A 1280 y a 390 no hay desborde horizontal en ninguna.

## Conclusiones

1. **Un solo `main` también dentro del marco** (LS228 funciona): con marco, la 404 suelta su `role="main"` y queda el `<main>` del caparazón; sin marco, queda el suyo.
2. **El estado HTTP dentro del marco es 200, no 404.** Es el comportamiento de Next cuando `notFound()` se lanza después de empezar a enviar la respuesta (la pantalla se transmite con su `loading`): el estado ya salió. El HTML sí trae `<meta name="robots" content="noindex">`, de modo que un buscador no la indexa. No es un bug de la app; si importara el 404 real (por ejemplo para un monitor), hay que resolverlo antes de empezar a transmitir.
3. **Hallazgo (bug menor, sin arreglar): `/teacher/tareas/<id inexistente>/revisar` no da 404.** `app/(app)/teacher/tareas/[id]/revisar/page.tsx:34` solo llama a `notFound()` si el id no es un entero positivo. Con un id válido que no existe, `components/docente/revisar-tarea.tsx:27-33` pide `/api/teacher/quizzes/<id>`, recibe 404 («Cuestionario no encontrado») y lo muestra como `CargaFallida` («No pudimos cargar la tarea. No es que no haya nada cargado: falló la consulta. Probá de nuevo…» con «Reintentar», líneas 37-42). El mensaje es engañoso (la tarea no existe o no es suya; reintentar no sirve) y la pantalla no tiene `h1`: axe marca `page-has-heading-one` (moderado) a los dos anchos. Propuesta: distinguir el 404 del resto de los errores en `leer` y mostrar la misma pantalla de «No encontramos esta página» (o un mensaje propio con título).
4. Con `/teacher/grupos/<id inexistente>` y `/reportes/<id inexistente>` la 404 es correcta.

## Archivos

`doc-grupo`, `doc-revisar`, `doc-reporte`, `doc-sin-marco`, `alu-reporte`, `alu-reporte-invalido`, `alu-sin-marco`, cada uno a `-1280.png` y `-390.png`.
