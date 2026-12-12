# LS422 · Tablas y listas accesibles

Rama `ls/ls422-tablas` (sobre `ls/ls418-encabezados`).

## Tablas

Hay 22 `<table>` en `app/` y `components/` (ninguna de `components/ui/table` se usa en pantalla: son todas propias). Se leyeron con el compilador de TS.

| Hallazgo | Cantidad | Cambio |
|---|---|---|
| Sin nombre (ni `<caption>` ni `aria-label`) | 12: admin (`ai-usage`, embudo ×2, opiniones, docentes sobre el tope, gasto de anuncios, gasto de IA, topes por plan), el diálogo del alumno, el informe del curso, la ficha del alumno, las tres del informe impreso del grupo, la de cursos de la institución | `<caption className="sr-only">` con el mismo texto que ya nombraba la región que las envuelve (`Desplazable etiqueta`) o el título visible; para el informe del curso se agregó `REGIONES.aciertosPorTipo`. En el informe impreso, la tabla recibe una `etiqueta` (planilla, temas, tareas). |
| `<th>` sin `scope` | 14 (`ai-usage` ×6, diálogo del alumno ×4, informe del curso ×4) | `scope="col"` |
| Primera celda que nombra la fila como `<td>` | `ai-usage` (nombre del endpoint), diálogo del alumno (cuestionario), informe del curso (tipo de pregunta), informe impreso (todas las tablas) | `<th scope="row">` con `font-normal text-left` para que se vea igual |
| Encabezado que ordena | la planilla del grupo | ya llevaba `aria-sort` (`controles-de-planilla.tsx`); no hay otro encabezado que ordene |
| Tabla para maquetar | ninguna | todas tienen `<th>`; el calendario de exámenes es una grilla con `aria-label` |

Las tablas con una primera celda que es un dato (la fecha en la ficha del alumno) o filas de resumen quedan en una lista con motivo.

## Listas

Tailwind pone `list-style: none` a toda `ul`/`ol`, y Safari con VoiceOver deja de anunciarlas como lista. Antes solo las listas de los buscadores tenían rol (y es el de `listbox`).

- Codemod mecánico con el compilador de TS: se agregó `role="list"` a **162** `<ul>`/`<ol>` en 97 archivos. No se tocaron las que muestran viñetas o números (`list-disc`, `list-decimal`).
- «Mis materias» (docente) eran dos `<div>` en grilla con las tarjetas: ahora son `<ul role="list">` con cada tarjeta en un `<li>` (`grid`, para que la tarjeta siga llenando su celda). Mis alumnos, Mis tareas, Mis grupos, Mis aulas y los avisos de la campanita ya eran `<ul>`.

## Guardia

`tests/tablas-y-listas.test.ts` (12 pruebas, con el compilador de TS): toda tabla tiene nombre y `<th>`; todo `<th>` lleva `scope`; el que ordena lleva `aria-sort`; la primera celda de cada fila es `<th scope="row">` salvo las de la lista con motivo (sin sobrantes); toda `ul`/`ol` sin viñetas lleva `role="list"`; las listas de tarjetas con nombre existen como `<ul role="list">`. Autotest del lector.

## Para decidir

- La guardia de listas mira `ul`/`ol`; un grupo de tarjetas hecho con `<div>` y `.map` no se detecta solo. Se revisaron los de las pantallas con nombre (arriba); puede haber otros chicos (chips, etiquetas) que no se leen como lista.
- Se probó que los textos y las clases se conserven, no en un lector real ni en Safari.
- El codemod de `role="list"` cambió 97 archivos: si alguna prueba de otra rama lee el código fuente de esas listas con un texto exacto (`<ul className="…">`), va a tener que actualizarse (pasó con `tests/au7-anchos.test.ts`).
