# LS447 · Lo que se toca con el mouse y no con el teclado

## Qué se buscó

Con el compilador de TS (`tests/lib/clics-con-teclado.ts`), en `app/` y `components/`:
1. `onClick` en un elemento que no es un control (`div`, `span`, `li`, `tr`, `td`, `img`, `svg`…, y `Card`, `motion.div`…) sin `role` + `tabIndex` + `onKeyDown`. Un `onClick` que solo hace `stopPropagation()` y un `role="presentation"` no cuentan.
2. `tabIndex` positivo.
3. `<a>` sin `href`.
4. Un botón o enlace dentro de otro (`<Boton asChild>` / `<Button asChild>` no es un control propio).

## Resultado

| Regla | Hallazgos |
|---|---|
| `tabIndex` positivo | 0 |
| `<a>` sin `href` | 0 |
| Control dentro de control | 0 |
| `onClick` en no interactivo | 5 en 5 archivos: 3 se arreglaron, 2 son excepciones con motivo |

(El calendario de exámenes, `td` con `onClick`, ya tiene `role="gridcell"`, `tabIndex` y `onKeyDown`: patrón de grilla correcto.)

## Corregido

| Dónde | Qué pasaba | Ahora |
|---|---|---|
| `components/weak-points-section.tsx` («errores que se repiten», en el historial) | La tarjeta de cada materia abría el detalle con un `onClick` del `Card`. El botón «Ver» de adentro **no hacía nada**: con Tab se llegaba a un botón inerte y Enter no abría nada. | `Card` sin `onClick`; el botón «Ver» es el control real (`onClick`, `aria-labelledby` = «Ver» + la materia, nombre accesible «Ver Matemática») con área extendida (`after:absolute after:inset-0`, tarjeta `relative`). Enter y Espacio abren. |
| `components/docente/tarjeta-de-grupo.tsx` (Mis grupos) | `li` con `onClick` que navegaba con `router.push` (el nombre ya era un enlace real, pero el contenedor tenía su propio clic, con una excepción para copiar o seleccionar texto). | Sin `onClick` en el `li`. El enlace del nombre se extiende a la tarjeta (`after:absolute after:inset-0`, `li` `relative`); «Copiar link» y «Cerrar grupo» quedan encima (`relative z-10`). Se fue el parche de `esUnControl` y de la selección de texto. |
| `components/temario/panel-temario.tsx` (asistente de temario) | La tarjeta de cada unidad se activaba (para que ahí caigan los temas del plan oficial) con un clic en el contenedor: con el teclado no había forma de elegir la unidad. | Se activa al entrar con el foco a cualquiera de sus campos (`onFocusCapture`, con Tab), y el toque en un lugar libre de la tarjeta sigue sirviendo (`onPointerDown`). Los botones de mover y borrar no la activan, igual que antes (`stopPropagation`). |

## Excepciones (en la guardia, con motivo)

- `components/caparazon/buscador-de-la-barra.tsx` y `components/docente/buscador-de-alumnos.tsx`: las filas de resultados son `role="option"` de un combobox WAI-ARIA. El foco se queda en el campo; flechas y Enter los maneja el campo (`aria-activedescendant`). Poner `tabIndex` en cada fila rompería el patrón. La guardia comprueba que sigan siendo `option` y que el campo maneje Enter, y que cada excepción siga haciendo falta.

## Guardia

`tests/clics-con-teclado.test.ts` (9 tests): 6 autotests del analizador, sin hallazgos fuera de la lista, la lista no queda vieja, y las dos opciones son `option` con Enter en el campo. Sobre los archivos de `HEAD` el analizador marca los tres arreglados.

## Tests puntuales

- `components/weak-points-section.test.tsx` (+3, los 2 de antes ahora abren por el botón): Tab llega a «Ver Matemática» y Enter abre, Espacio abre, y la tarjeta ya no tiene `onClick` propio.
- `components/docente/tarjeta-de-grupo.test.tsx` (el test de «clic en la tarjeta» cambió por 2): el enlace tiene el área extendida, la tarjeta es `relative`, los botones quedan en `z-10`, un clic en el texto ya no navega solo, y el clic del enlace navega por el router (con Ctrl lo deja al navegador). El de teclado (Tab y Enter) ya existía.
- `components/temario/panel-temario.test.tsx` (+3): llegar con Tab a una unidad la activa; mover y borrar no la activan; el toque en lugar libre sigue eligiéndola.
- Un enlace solo se activa con Enter (el Espacio no es parte del comportamiento nativo de `<a>`); la prueba de Espacio es del botón «Ver».

## Para revisar en el navegador

El área extendida no se puede probar en jsdom (no hay layout): conviene mirar `/history` (errores que se repiten) y `/teacher` → Mis grupos: que un clic en cualquier parte de la tarjeta abra, que «Copiar link» y «Cerrar grupo» sigan haciendo lo suyo, y que no se pueda seleccionar el texto de la tarjeta (sí el link copiable, que va encima).

Verificación: `components/docente`, `components/temario`, `components/teacher-subject-wizard`, historial, weak-points y las guardias de ids, toque, nombres visibles, foco y contraste: verdes (15 archivos, 250 tests en la corrida final); `tsc` y eslint limpios. Sin migraciones ni variables.
