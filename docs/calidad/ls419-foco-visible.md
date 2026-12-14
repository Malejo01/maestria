# LS419 · Foco visible

## Qué hace hoy el estilo global
`app/globals.css` (`@layer base`): `:focus-visible { outline: 2px solid var(--foco); outline-offset: 2px }`. `--foco` es `#2d5bff` en claro y `#8ca6ff` en oscuro. Contraste contra las superficies (los dos temas):

| Superficie | Claro | Oscuro |
|---|---|---|
| página | 4,83 | 8,05 |
| tarjeta | 5,18 | 7,41 |
| superficie suave | 4,63 | 6,03 |
| acción tenue | 4,80 | 6,91 |
| fondo de éxito | 4,58 | 5,86 |
| fondo de alerta | 4,64 | 6,37 |

Todos por encima de 3:1 (WCAG 1.4.11). El global cubre cualquier control mientras no se lo apague: una utilidad `outline-none` (capa de utilidades) le gana a la capa base. Por eso la guardia mira los `outline-none`.

## Resultado del barrido
`outline-none` / `outline-hidden` / `outline-0` en `app/` y `components/` (sin `ui/`): 24. Ninguno deja un control sin indicador:

| Caso | Cantidad | Qué pasa |
|---|---|---|
| Títulos, secciones, `<main>` y avisos con `tabIndex={-1}` (foco programático al navegar o al fallar un envío) | 17 | Apagan el contorno a propósito: no son controles. |
| Controles con un reemplazo propio: `focus-visible:ring-2 focus-visible:ring-ring` (campo de cantidad, selector de formato) o `focus-visible:outline-2` (celdas del calendario) | 3 | Bien. |
| Enlaces del título de la tarjeta de grupo (`.enlace-del-grupo`) | 2 | El contorno lo dibuja la tarjeta entera con `has-[.enlace-del-grupo:focus-visible]:outline-accion`. Bien (acción: 5,18 claro / 5,00 oscuro sobre tarjeta). |
| Contenedor del recorrido guiado (`tabIndex={-1}`) | 1 | Foco programático. |
| Inputs invisibles (`sr-only`, interruptor con `opacity-0`) | 3 | El foco se dibuja en la etiqueta (`focus-within:outline-accion`) o en la pista del interruptor (`peer-focus-visible`). Bien. |

No hubo nada que corregir en los componentes. No hay `ring-0` ni `outline-transparent`.

## Guardia
Ya existía `tests/foco-visible.test.ts` (LS137): pide un reemplazo, `tabIndex={-1}` o una excepción en cada elemento con `outline-none`, y no acepta anillos con opacidad. La de LS419 es complementaria y vive aparte, en `tests/foco-visible-controles.test.ts`: suma lo que la otra no mira.
`tests/foco-visible-controles.test.ts` (analizador `tests/lib/foco-visible.ts`, con autotests), sobre `app/` y `components/` sin `ui/`:
- `foco-sin-indicador`: un control (`button`, `a`, `Link`, `input`, `select`, `textarea`, `summary`, `Button`, `Boton`, `Input`, `Textarea`, `role="button"`, `tabIndex={0}`) con `outline-none` y sin `focus-visible:ring-*`/`outline-*`; resuelve clases que vienen de una constante del archivo; acepta el foco dibujado por un ancestro con `has-[.X:focus-visible]`; excluye `tabIndex={-1}`.
- `foco-sin-contraste`: el color de un `focus-visible:ring-<token>` o `…outline-<token>` con menos de 3:1 contra la tarjeta o la página, en alguno de los dos temas (`ring-ring` es `--foco`).
- `foco-oculto`: un `<input>` con `opacity-0` o `sr-only` en un archivo sin `peer-focus-visible:`, `focus-within:ring/outline-*` ni `has-[:focus-visible]`.
- Además lee `globals.css`: sigue existiendo el contorno global con `var(--foco)` y el token contrasta 3:1 con cuatro superficies en los dos temas.

Estaba en verde desde el principio (no había violaciones); los autotests muestran que cada regla falla con el caso malo.

## Para mirar en el navegador
Con el teclado (Tab) en cualquier pantalla: cada control muestra un contorno azul de 2 px. En oscuro, azul claro.

## Para Mauro
Sin migraciones ni variables.
