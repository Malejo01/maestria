# LS380 · Modo oscuro fuera de los componentes del sistema

La app tiene modo oscuro (`[data-theme="oscuro"]`, botón de la barra, se recuerda en el navegador). Se revisó lo que no es un componente del sistema.

| Qué | Estado | Qué se hizo |
|---|---|---|
| SVG en .tsx (`grafico-funcion`, `logo`, `distintivo-plan`, `campanita`) | Bien | Ya usan `currentColor`, `var(--token)` o clases `fill-*`/`stroke-*` de tokens. Ningún hexadecimal. Ahora lo exige `tests/colores-en-graficos.test.ts`. |
| `lib/grafico.ts` (`svgDelGrafico`) | Bien, a propósito | Es el SVG que va al Moodle XML: fondo `white` y `currentColor` (negro). No se ve dentro de la app. |
| KaTeX y markdown de explicaciones | Bien | KaTeX hereda `color` del contenedor (`text-texto`); el markdown usa solo tokens (`bg-superficie-base`, `border-borde`, `text-texto-suave`). `errorColor` no se usa. |
| Sombras | Bien | El sistema no tiene sombras: `--shadow-*` son `0 0 transparent`; ningún `shadow-*` ni `boxShadow` en la app. |
| Pantallas para imprimir | **Fallaba** | No había nada que fuerce claro: en oscuro el texto (`#f2f4f7`) sale casi blanco sobre la hoja. `SCRIPT_TEMA` (lib/tema.ts) ahora pasa a claro en `beforeprint` y vuelve al modo elegido en `afterprint`. Vale para todas las pantallas (`/imprimir`, informe, tarea, examen, diagnóstico). |
| Capturas de pantalla (landing, /profes, ayuda) | Mejorado | Son capturas en claro: encandilan en oscuro. `dark:brightness-90` en las 4 `<Image>` de contenido. Sin literal. |
| `app/global-error.tsx` | Excepción | Hexadecimales a propósito (no carga la hoja de estilos). Solo claro; es la pantalla de último recurso. |
| `lib/gasto-ia.ts`, `lib/email/plantillas.ts` | Fuera de alcance | HTML de email con estilos en línea: los clientes de correo no leen variables CSS. |
| `app/icono-pwa/[variante]/route.tsx` | Fuera de alcance | Ícono del manifiesto, fijo por naturaleza. |

## Pruebas

- `lib/tema.print.test.ts` (nuevo, rojo → verde): oscuro elegido pasa a claro al imprimir y vuelve; claro no cambia; un `localStorage` que falla no rompe el script.
- `tests/colores-en-graficos.test.ts` (nuevo): ningún `.tsx` con `fill=`/`stroke=`/`stopColor=` ni `style` con hexadecimal, `rgb()`, `hsl()`, `white` o `black`; una excepción (`global-error`) que falla si deja de usarse.
- `tests/xss.test.ts` sigue verde: `SCRIPT_TEMA` sigue siendo una constante sin interpolaciones de más.

## Para mirar en el navegador

En oscuro: landing `/`, `/profes` y una ayuda con capturas (menos brillo). Con oscuro activado, Ctrl+P en una tarea impresa: la vista previa sale en claro y al cerrar vuelve a oscuro.

## Para Mauro

- Los emails no tienen versión oscura (dependen del cliente de correo).
- `print:bg-white` suelto en algunas pantallas queda inofensivo, pero ya no hace falta.

## Nota del lead

El paso a claro al imprimir quedó resuelto en LS376 (`ImpresionEnClaro` montado en `app/layout.tsx`, con su guardia), que se hizo en paralelo. Para no tener dos escuchas de `beforeprint` que guardan y restauran el tema a la vez, este ítem no toca `lib/tema.ts`: la parte de impresión de arriba queda como registro del hallazgo.
