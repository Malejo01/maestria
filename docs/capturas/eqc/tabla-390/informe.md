# Tablas de alumnos a 390 (26/12)

Staging, :3400, datos `eqc-t-` (5, 30 y 30 alumnos), borrados por id al final. Sin IA ni mails.

## Tabla de alumnos del grupo: se cierra

Quien abre el grupo busca quién no está haciendo y a quién le va mal. A la vista quedan el nombre, «Tareas hechas» y el promedio, y arriba los filtros «No respondieron nada», «Debajo de 6» y «Con temas flojos» con su cantidad. Lo encuentra sin deslizar de costado. El encabezado y el nombre quedan fijos, con 5 y con 30 (`t-grupo30.png`; con 5 se ve igual).

## Planilla de «Mis alumnos»: un cambio

A la vista quedan el nombre, «Qué prepara» y «Última actividad» (`t-mis30.png`). La nota y el tema flojo, que es para lo que se abre una planilla, están dos pantallas a la derecha. «Qué prepara» repite en cada fila la materia y «Cargar qué prepara y para cuándo» en cuatro renglones: entran 5 alumnos por pantalla.

**Propuesta** (`t-mis30-propuesta-simulada.png`, simulada en el navegador, sin tocar el código):
- Orden de columnas: Alumno, Nota de tareas, Tema más flojo, Última actividad, Qué prepara, Prácticas, Tareas entregadas, Aciertos en práctica.
- En celular, ocultar «Cargar qué prepara y para cuándo» (`max-sm:hidden`). Sigue en la vista Lista y en la ficha.

Medido con 30 alumnos: las tres primeras columnas suman 344 px de 356 visibles; la tabla baja de 3786 a 2664 px y entran unos 7 alumnos por pantalla.

- **Siempre a la vista:** nombre (fijo), nota de tareas y tema más flojo.
- **Al tocar:** igual que hoy, el nombre abre la ficha.
- **Ordenar:** esta planilla no ordena por columna y no cambia.
- **Lector de pantalla:** cada celda conserva su encabezado; cambia solo el orden de lectura. En celular el enlace oculto tampoco se anuncia.
- **Archivos:** `components/docente/mis-alumnos.tsx`, función `Planilla` (arreglo de títulos y celdas, desde la línea 682). Sin textos nuevos.
- **Esfuerzo:** chico. El orden cambia también en la compu.

## No probado
Lector de pantalla real, teléfono real (el deslizamiento con el dedo dentro de la tabla del grupo), modo oscuro y un tema flojo de nombre más largo que «Fracciones equivalentes».
