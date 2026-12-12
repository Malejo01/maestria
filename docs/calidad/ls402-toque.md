# LS402 · Objetivos de toque (WCAG 2.5.8) y espaciado

Mínimo AA: 24×24 px por objetivo (o 24 px de círculo sin tocar a un vecino). El sistema usa 44 px (`min-h-11`, `size-11`). Se barrieron con el compilador de TypeScript los botones, enlaces y casillas de `app/` y `components/`.

## Qué se encontró

| Qué | Hallado | Qué se hizo |
|---|---|---|
| Botón solo-ícono de 24 px o menos | 0. Todos los botones-ícono ya son `size-11` (variante `icono` de `Boton`) o `min-h-11 min-w-11` | La guardia lo fija: un `button`/`Button`/`Boton` con `size-N` (o `h-N` y `w-N`) con N ≤ 6, sin `after:-inset-*`/`before:-inset-*` ni `min-h/min-w` grande, falla. |
| Botones de 36 px (`min-h-9`) | 5: filtros del buzón de reportes y de la planilla del grupo, «Elegir a todos» / «Ninguno» de `traer-alumnos` (2), «Marcar todo leído» de la campanita | `min-h-11`. |
| Casillas de 13 px (tamaño del navegador) o 16 px, sin etiqueta alta | 6: 3 radios de «marcá la correcta» en `teacher-quiz-review` (2 con el tamaño por defecto, 1 ya en `size-5`), 2 `Checkbox` del sistema vendido (`corregir-tipos-dialog`, `traer-alumnos`, 16 px) y el radio de modo en `armar-diagnostico` (16 px) | `size-5` (20 px; la separación entre filas cumple la excepción de espaciado de 2.5.8). Los `Checkbox` reciben `className="size-5"` desde el uso; no se tocó `components/ui/checkbox.tsx`. |
| Casillas dentro de una `<label>` de `min-h-11` | ~30 | Sin cambios: la etiqueta entera es el objetivo. |
| Interruptor (`sistema/interruptor.tsx`) | 44×24 px, el input lo cubre entero | Sin cambios: cumple. |
| «X» del aviso (`ui/toast.tsx`, `ToastClose`) | 24×24 (`p-1` + ícono de 16 px): justo en el mínimo | Área extendida: `before:absolute before:-inset-2.5` (44 px sin cambiar lo que se ve). Clase puntual en `components/ui/` (vendido), anotada. |
| Botones de la planilla (ordenar, quitar alumno) | `min-h-11` / `size-11` | Sin cambios. |
| Enlaces dentro de texto | Excepción «en línea» de 2.5.8 | Sin cambios. |

## Guardia
`tests/objetivos-de-toque.test.ts` (analizador `tests/lib/objetivos-de-toque.ts`, con autotests): `boton-solo-icono-chico`, `boton-bajo` (`min-h-5` a `min-h-10` en un botón sin área extendida) y `casilla-chica` (sin `size-5` propio y fuera de una `<label>` con `min-h-10` o más). Estaba en rojo con 6 hallazgos de casillas (los `min-h-9` y el toast se arreglaron junto con la guardia de `boton-bajo`, sumada después) y quedó en verde. No mira `components/ui/` (vendido).

## Para mirar en el navegador
- Alta de pregunta en revisión de cuestionario (docente): los radios de «correcta» se ven un poco más grandes (20 px).
- Planilla del grupo y buzón de reportes: los filtros miden 44 px de alto.
- Un aviso (toast): la «X» aparece igual; el área de toque creció alrededor.

## Para Mauro
- La «X» del toast tiene `opacity-0` hasta pasar el mouse o enfocar: en celular no se ve. No se tocó (es de comportamiento, no de tamaño); conviene verlo con una persona.
- Sin migraciones ni variables.
