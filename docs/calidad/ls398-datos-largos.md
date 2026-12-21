# LS398 · Datos largos que no dependen del `title`

LS384 dejó los nombres, correos, materias y temas con `truncate` + `title`. En el celular el `title` no se ve: el dato queda cortado sin forma de leerlo. Donde la tarjeta o la fila puede crecer en alto, ahora el dato se lee completo (o casi).

## Pasaron a partir renglón o a dos líneas

| Archivo | Dato | Ahora |
|---|---|---|
| `components/alumno/progreso/intento-del-historial.tsx` (2) | materia del intento | `break-words` |
| `components/caparazon/menu-usuario.tsx` (2 + 2) | nombre y correo | `break-words` / `break-all` (el correo no tiene espacios) |
| `components/docente/buscador-de-alumnos.tsx` | nombre de la opción | `break-words` |
| `components/docente/mis-alumnos.tsx` (2 filas) | nombre y contexto | `break-words` |
| `components/docente/quitar-alumnos.tsx` | nombre | `break-words` |
| `components/teacher-quiz-review.tsx` | nombre del grupo en el conflicto | `break-words` |
| `components/sistema/aviso-item.tsx` | detalle del aviso | `line-clamp-2 break-words` |
| `components/temario/temario-ui.tsx` | detalle del bloque | `line-clamp-2 break-words` |
| `components/temario/paso-materia.tsx`, `seccion-plan-oficial.tsx` | nombre de la materia en la tarjeta | `line-clamp-2 break-words` (la tarjeta ya tiene `min-h-11` y crece) |

Se dejó el `title` en todos: ayuda con el mouse.

## Quedaron con `truncate` + `title`

- `components/sistema/chip-tema.tsx`: es un chip de una línea. El texto completo está en el DOM, así que un lector de pantalla lo lee entero.
- Los chips de filtro de `mis-alumnos.tsx` (`opcion.texto`): botones de una línea con ancho máximo. Mismo criterio. Si querés que se lean a 390 px, es pasarlos a dos líneas.

El `truncate` solo corta lo visual: ningún dato quedó sin su texto completo para el lector de pantalla.

## Tests

- `tests/datos-largos.test.ts`: por cada dato de la tabla exige que la etiqueta no tenga `truncate` y sí `break-words`, `break-all` o `line-clamp-2`; y que los dos chips que siguen truncados lleven `title`.
- `tests/zoom-y-reflujo.test.ts` (la guardia de LS384) sigue verde.
- 123 archivos, 958 verdes (`components/{sistema,docente,temario,caparazon,alumno,teacher-quiz-review}`, `sistema-de-diseno`, los dos nuevos), `--maxWorkers=2`. `tsc` y eslint sin hallazgos.

## Capturas a 390 px (LS398b) — el ANTES

Sacadas desde la carpeta principal contra :3000 con el código de `loop4/integracion`, que todavía no tiene LS398: muestran **el antes**, como referencia. El después se ve cuando entre al lote. Datos ficticios (docente y alumno «Maximiliano Bartolomé de los Santos Fernández Echeverría», alumna «Anastasia Guadalupe Villanueva de la Concepción Ortiz», una materia larga; el paso del temario con materias larguísimas simuladas por `page.route`, sin tocar la base). Los usuarios de staging se borran al terminar. Están en `docs/capturas/ls398/`; las saca `e2e/ls398-captura.spec.ts` (temporal, sin commitear en la carpeta principal), que sirve para repetirlas.

| Archivo | Qué se ve (antes) |
|---|---|
| `01-menu-de-usuario-390.png` | el nombre del docente queda cortado con «…»; el correo se ve entero porque es corto |
| `02-mis-alumnos-390.png` | el nombre del alumno y la materia (contexto) cortados con «…» |
| `03a-confirmar-quitar-390.png` | el diálogo ya muestra el nombre completo en el título; detrás, la fila cortada |
| `03-quitar-alumnos-390.png` | la fila con el nombre cortado |
| `04-paso-de-materia-390.png` | las materias largas cortadas con «…» en una sola línea |

No se capturó la lista de «Quitar alumnos» (`ListaQuitados`): solo aparece con alumnos que ya entraron y fueron quitados, y no se sembró uno. Lo mismo vale para el historial del alumno y los avisos.

## Hecho en CS6

- Las capturas de «después» las saca `e2e/cs6-datos-largos.spec.ts` (a `test-results/`, a 390 y 1280, claro y oscuro) para lo nuevo de `loop6`: portada del portal, cursos del instituto, seguimiento del curso, «Ver cómo respondieron» y el menú de usuario. Los datos largos de cada una están en `tests/datos-largos.test.ts`.
- «Ver cómo respondieron» ya no recorta la opción: se lee entera en dos renglones (`line-clamp-2 break-words`).

## Hecho en CT2

`e2e/cs6-datos-largos.spec.ts` suma los casos 6 («Mis alumnos»), 7 (paso de la materia, con las materias simuladas por `page.route`) y 8 (Banco con una pregunta reportada), cada uno a 390 y 1280 px, en claro y en oscuro, con axe. Datos ficticios `stg-ct2-` y @staging.invalid, limpiados al final. Arreglo: en `components/docente/banco-de-preguntas.tsx` la consigna, la línea de materia y la del cuestionario llevan `break-words wrap-anywhere`; `tests/datos-largos.test.ts` lo guarda.

| Pantalla | Capturas (en `test-results/`, sin versionar) |
| --- | --- |
| «Mis alumnos» | `ct2-mis-alumnos-{390,1280}-{claro,oscuro}.png` |
| Paso de la materia | `ct2-paso-materia-{390,1280}-{claro,oscuro}.png` |
| Banco con reportada | `ct2-banco-{390,1280}-{claro,oscuro}.png` |

Paso de la materia: el `line-clamp-2` no se cambia (C154). El spec deja una anotación `paso-materia` por corrida diciendo si el nombre queda cortado; lo que salga se completa acá tras correr el e2e, y ux-ui lo mira en el Cierre como P2.
