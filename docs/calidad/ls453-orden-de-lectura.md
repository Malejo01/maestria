# LS453 · Orden de lectura y orden visual (WCAG 1.3.2 y 2.4.3)

## Criterio

El orden del DOM es el de Tab y el del lector de pantalla; tiene que ser el que se ve. Se arregla **reordenando el JSX**, nunca con `tabIndex`. Donde el orden cambia por breakpoint (celular arriba, escritorio a la derecha), manda el **orden lógico del DOM** y la vista lo sigue en los dos tamaños, aunque cambie cómo se apila en celular.

## Qué se buscó

Con el compilador de TS (`tests/lib/orden-visual.ts`), en los textos de clases de `app/` y `components/`: `flex-row-reverse`, `flex-col-reverse`, `order-*` (con o sin prefijo de breakpoint), `col-start-*` y `row-start-*`. No hay `flex-row-reverse` ni `grid-flow-*` que reordenen.

## El hallazgo: los pies de diálogo (sin cambiar; propuesta para Mauro)

`flex flex-col-reverse gap-2 sm:flex-row sm:justify-end` en 18 pies de diálogo, en 16 archivos (los dos de `components/ui`, `dialog.tsx` y `alert-dialog.tsx`, y 14 más: crear y cerrar grupo, quitar alumnos, armar diagnóstico, cómo das clases, retomar cuestionario, salir del cuestionario…). El DOM es «Cancelar» y después «Confirmar»: en escritorio se ve igual (secundario a la izquierda, principal a la derecha), pero en celular la columna invertida muestra **arriba «Confirmar»** y abajo «Cancelar», mientras Tab llega primero a «Cancelar» (en varios, con `autoFocus`).

Se probó pasar los 18 a `flex-col` y se revirtió: cambia lo que se ve en el celular en todos los diálogos (el principal pasa de arriba a abajo) y toca `components/ui`, que es vendorizado. Es una decisión visible que no está tomada: **los 18 pies quedan como están** y entran a la guardia como excepción, con el motivo «pie de diálogo shadcn: Cancelar primero en el DOM, el principal arriba en celular; pendiente de decisión de Mauro (LS453)».

Dos opciones para Mauro:
1. **Principal abajo, orden del DOM** (`flex-col`): en celular los botones se apilan como se leen y como llega Tab («Cancelar» arriba, «Confirmar» abajo, cerca del pulgar). Es un cambio de 18 clases, sin tocar el JSX.
2. **Principal arriba también en el DOM**: «Confirmar» primero en el DOM (y el foco inicial, si no hay `autoFocus`, cae en el principal) y `sm:flex-row-reverse` para que en escritorio quede a la derecha. Mantiene lo que se ve en celular, pero entonces en escritorio el DOM va al revés de lo que se ve (mismo problema en el otro tamaño), y el foco inicial de los diálogos destructivos pasaría al botón principal: peor para «Cerrar grupo» o «Quitar».

La opción 1 es la que cumple WCAG 1.3.2 y 2.4.3 en los dos tamaños.

## Lo que se queda (lista con motivo en `tests/orden-de-lectura.test.ts`)

| Dónde | Clase | Por qué |
|---|---|---|
| `components/ui/toast.tsx` | `flex-col-reverse` | La pila de avisos de Radix en celular: el aviso nuevo se ve arriba. Es una región viva (se anuncia por llegada) y no hay un orden de Tab entre avisos que contradiga lo que se ve. |
| `components/ui/card.tsx` (`CardAction`) | `col-start-2`, `row-start-1` | La acción va después del título y la descripción en el DOM y se dibuja arriba a la derecha: se lee título, descripción, acción. La grilla solo la acomoda al costado. |
| `components/docente/esqueletos.tsx` | `order-3`, `order-none` | Esqueleto de carga: sin foco ni texto; copia la forma de la fila de alumnos. |
| `components/docente/mis-alumnos.tsx` | `order-3`, `order-last`, `order-none` | Fila de alumno: en celular los temas (chips, que no se enfocan) bajan a un renglón propio y el aviso del programa y «Cargar preparación» al final. Tab sigue el orden visual (enlace del alumno, quitar, avisos). Solo los chips se leen antes del botón de quitar: los datos del alumno antes de su acción, que es lo más significativo. En escritorio no hay `order`. |

Los 16 archivos de pies de diálogo van con `flex-col-reverse` y el motivo de arriba; `mis-alumnos.tsx` suma ese pie a sus `order-*`. Cada excepción falla si deja de hacer falta.

## Tests

- `tests/orden-de-lectura.test.ts` (7): 3 autotests del analizador; solo hay reordenes en la lista (los 18 pies entran con el motivo de arriba y un caso nuevo fuera de la lista falla); cada excepción sigue haciendo falta; y todo `flex-col-reverse` de los pies lleva `sm:flex-row` (el reverso es solo de celular: otra forma de reverso falla).
- `components/docente/grupo/confirmar-cerrar-grupo.test.tsx` (+1): el foco empieza en «No» y Tab pasa a «Sí» (con el pie como está).
- Verde: `components/docente`, `components/ui`, quiz-engine, quiz-borrador y las guardias de diseño, zoom y toque (95 archivos, 778 tests); `tsc` y eslint limpios. Sin cambios de código de la app en este ítem: solo la guardia y el test de Tab.

## Límites

- `absolute` que reubica (la X de un diálogo, que va última en el DOM y se dibuja arriba a la derecha; botones con `after:` estirado) no se analiza: no se puede saber por el texto si contradice el orden. La X de Radix al final del DOM es el patrón normal y se deja.
- Se mira el texto de las clases, no el layout calculado: ni `justify-between` con hijos en otro orden, ni `grid` con áreas.
- Sin migraciones ni variables.
