# LS468 · Dónde queda el foco después de una acción que saca el control tocado (WCAG 2.4.3)

## El problema

Quitar un alumno, borrar una tarea, una materia o una pregunta del banco, archivar un tema, cerrar un aviso, aprobar una corrección, «Listo» de los primeros pasos: el botón que se tocó sale del documento y el foco cae en `<body>`. Con teclado o lector de pantalla se vuelve a empezar de arriba de la página. Con un diálogo de confirmación en el medio es peor: Radix intenta devolver el foco al botón que abrió el diálogo, que ya no existe.

Ya existían `useDevolverElFoco` (capas propias, LS400), `foco-al-navegar` (cambio de ruta, LS403) y `onCloseAutoFocus` en `mis-materias` (diálogos cuyo disparador sigue). Ninguno cubre «el disparador desapareció».

## Qué se hizo: un solo mecanismo, no un parche por pantalla

Barrer cada botón de quitar daba un arreglo distinto por pantalla (había ~25 sitios) y se olvidaba el siguiente que se escribiera. Se resolvió una vez, para toda la app.

- `lib/foco-tras-quitar.ts` (+ test, 11): `destinoTrasQuitar`, `primerEnfocable`, `contenedorDeLaLista`, `enfocar`, y `conectarFocoTrasQuitar(document)`.
- `components/sistema/foco-tras-quitar.tsx` (+ test, 6): sin interfaz, conecta lo anterior. Montado una vez en `components/app-guards.tsx` (envuelve los dos grupos de rutas, incluido el cuestionario).

Cómo decide:
1. Recuerda el último control tocado (`focusin` y `click`, porque Safari y Firefox en Mac no enfocan un botón al tocarlo), **fuera** de diálogos, menús y popovers.
2. Si un `MutationObserver` ve salir del DOM el elemento que lo contiene y el foco queda perdido, lo lleva a: el siguiente hermano del mismo tipo con algo enfocable (el siguiente de la lista); si no, el anterior (era el último); si no hay ninguno (la lista quedó vacía), el encabezado de la sección (`aria-labelledby`) o, sin eso, el contenedor, con `tabindex="-1"`. Nunca a `body`; si el padre también se fue, a `#contenido`.
3. Reintenta hasta 1,5 s (0, 60, 200, 500, 1000 ms) y en cada cambio del DOM: así espera a que Radix termine de cerrar el diálogo de confirmación y suelte el foco.
4. No pisa nada: si el foco está en otro control (la persona siguió con el teclado) o cambió la ruta, no hace nada. Si el control sigue en el documento (lo movió una reordenación), se lo devuelve a él.

## Casos de la lista del ítem

| Acción | Resultado |
| --- | --- |
| Quitar un alumno (con confirmación); quitar a uno que nunca respondió | Siguiente alumno de la lista; el último, el anterior; el único, el encabezado |
| Borrar tarea, materia o grupo, o una pregunta del banco, después de confirmar | Igual: pasa por el diálogo y el foco no queda en `body` |
| Archivar o sacar un tema | Igual (el tema sale de la lista) |
| Cerrar un aviso (aviso de reporte «Entendido») | Contenedor donde estaba (no hay lista) |
| Aprobar una corrección (sale de la lista) | La siguiente corrección |
| «Cerrar» de los primeros pasos | Contenedor (queda la región viva «cerrada») |
| Marcar un punto débil | El botón no sale (cambia de estado en el lugar): sin cambio |

Probados con un componente que reproduce la lista y el diálogo (incluida la confirmación) y con tres pantallas reales (aviso de reporte, primeros pasos y correcciones). Sin el mecanismo, los 4 tests sintéticos y los 3 de pantallas salen rojos (`activeElement` es `body`); con él, verdes.

## Tests

- `lib/foco-tras-quitar.test.ts`: medio, último, primero, único (encabezado), sin título (contenedor), padre ausente (`#contenido`), hermano sin nada enfocable, oculto e inerte, capas, nunca `body`.
- `components/sistema/foco-tras-quitar.test.tsx`: lista con y sin diálogo de confirmación (Radix real), y no pisa un foco que ya se movió.
- `tests/foco-tras-quitar-pantallas.test.tsx`: aviso de reporte, primeros pasos, correcciones.
- `tests/foco-tras-quitar.guardia.test.ts`: guardia. Se decidió mirar sólo que `AppGuards` monte `FocoTrasQuitar` y que el componente conecte el mecanismo: una guardia que recorriera cada botón de quitar daría falsos positivos (botones que se quedan, capas que ya manejan el foco).

## Límites y para revisar a mano

- Sólo mira lo que sale del DOM. Si una pantalla deja el botón y le cambia el texto, el foco queda ahí (correcto).
- Un control tocado dentro de una capa (menú, diálogo) no cuenta como el último: queda el disparador del menú. Un ítem de menú que quita la fila hace que el foco vaya al vecino, no al menú.
- A mano: en `/teacher` quitar un alumno con Tab+Enter y confirmar; borrar una tarea; en Corregir respuestas confirmar la primera. El foco tiene que verse en el siguiente elemento, no volver al principio de la página. Con lector de pantalla, que anuncie el siguiente alumno / el encabezado.
- Para Mauro: nada de migraciones ni variables.
