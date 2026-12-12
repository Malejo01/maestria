# LS415 · Restos de animación, texto alternativo e íconos

## a) Restos de animación
Se borraron los `fade-in-50`, `zoom-in-95`, `slide-in-from-bottom-4`, `slide-in-from-top-4` y los `duration-300`/`duration-500` que los acompañaban (10 elementos en `explanation-modal`, `loading-screen`, `quiz-engine`, `results-screen`, `subject-content`). Son utilidades de `tw-animate-css` que solo mueven algo junto con `animate-in`, que ninguno llevaba: no animaban. Sin cambio visible.
La guardia `tests/movimiento.test.ts` suma la regla `animacion-sin-animate-in`: `fade-in-*`, `zoom-in-*` o `slide-in-from-*` en una cadena sin `animate-in` falla (con `animate-in` hay que acompañarlo de `motion-reduce:`, regla de LS410). Con autotest.

## b) Imágenes e íconos
La guardia de LS348 (`tests/alt-e-iconos.test.ts`, analizador `tests/lib/alt-e-iconos.ts`) ya cubría `<img>`/`<Image>` con `alt` (sin «imagen de…», sin repetir el texto de al lado), los `<svg>` propios (decorativo o con nombre) y los íconos sueltos. Se le sumaron dos reglas:

| Regla | Qué pide | Resultado en la app |
|---|---|---|
| `control-solo-icono-sin-nombre` | un `<button>`, `<a>`, `<Link>`, `<Button>` o `<Boton>` cuyo único contenido son íconos (lucide o `<svg>`) lleva `aria-label` o `aria-labelledby`. `title` solo no alcanza (no siempre se anuncia, y en el celular no existe). Un `<span className="sr-only">` cuenta como nombre. | **1 hallazgo real**: la «x» de «sacar punto débil» en `weak-points-section.tsx` tenía solo `title`. Ahora lleva `aria-label={E.sacar}` (más el `title`, que sigue para el mouse). |
| `icono-con-nombre-junto-a-texto` | un ícono de lucide con `aria-label` o `title` dentro de un control con texto visible repite el nombre: va `aria-hidden` | 0 hallazgos. |

**lucide y `aria-hidden`.** Verificado en `node_modules/lucide-react` (0.564.0, `dist/esm/Icon.js`): pone `aria-hidden="true"` solo cuando el ícono no tiene hijos ni ninguna prop de accesibilidad (`aria-*`, `role`, `title`). Por eso un ícono dentro de un botón con texto ya es decorativo sin tocarlo, y no hizo falta agregar `aria-hidden` a mano; la regla nueva cuida el caso contrario (ícono con nombre propio junto a texto).

Los demás puntos ya estaban resueltos: ningún `<img>`/`Image` sin `alt`, los dos `<svg>` propios con excepción justificada (`distintivo-plan`, `logo`, sin cambios).

## Para mirar en el navegador
Alumno, «Puntos débiles»: la «x» de cada punto débil se anuncia como «Sacar …» con un lector de pantalla; a la vista no cambia nada.

## Para Mauro
Sin migraciones ni variables.
