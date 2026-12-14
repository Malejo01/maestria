# LS362 · Números con formato argentino

Se buscó dónde la app muestra notas, promedios, porcentajes y montos (pantallas, mails, WhatsApp, informes imprimibles, CSV de planillas) y si alguno sale con punto decimal, con el idioma del servidor (en-US en Vercel) o distinto en servidor y navegador. No se tocó ningún precio ni nada que va a Moodle o a un JSON de API.

## Helpers que ya existían (y que hay que usar)

| Helper | Para qué |
|---|---|
| `formatearNumero(n, { decimales? })` (`lib/numeros.ts`) | Cualquier número que se lee: coma decimal, punto de miles, hasta 4 decimales sin ceros sobrantes; con `decimales` fijos para notas («7,0»). |
| `notaSola`, `notaConEscala`, `formatearNotaDeTareas` | Notas («7,5», «7,5 de 10»). |
| `formatearPesos` (`lib/embudo-hitos.ts`) | «$ 1.234,50». |
| `formatearUsd` (`lib/gasto-ia.ts`) | «US$ 1.234,50». |
| `comaDecimal` | Números con punto dentro de un texto de la IA. |

## Resultado

La app ya estaba casi toda bien. Revisados sin hallazgo: las notas del alumno y del docente (`NotaConEscala`, `formatearNotaDeTareas`, `notaParaMensaje`), los textos de `lib/textos.ts` que reciben la nota o el monto ya formateados (`nota: string`, `monto: string`), los porcentajes (todos enteros: `Math.round`), el informe para la familia (`formatearNumero`), el WhatsApp de «cómo le fue», el aviso semanal y los precios de `/precios` y `/autodidacta`. Todas las llamadas a `toLocale*String` de la app llevan `'es-AR'`; no hay `toLocaleString()` ni `Intl.NumberFormat` sin idioma.

## Corregido / unificado

| Dónde | Antes | Ahora |
|---|---|---|
| `components/docente/grupo/planilla-de-tarea.tsx`, `planilla-del-grupo.tsx` (CSV de notas) | `nota.toFixed(1).replace('.', ',')` (punto cambiado a mano) | `formatearNumero(nota, { decimales: 1 })`: mismo resultado, una sola regla. |
| `app/admin/page.tsx`, `app/admin/ai-usage/page.tsx`, `app/admin/salud/page.tsx` | Cada una con su propio `toLocaleString('es-AR', { style: 'currency', currency: 'USD', … })` | `formatearUsd` (con un segundo argumento de decimales máximos: salud pide hasta 4). |
| `lib/gasto-ia.ts` `formatearUsd` | Armaba «US$ » a mano: un importe negativo salía «US$ -3,20». | Usa `Intl` con moneda y un espacio común (no el duro de Intl, porque va a mails y WhatsApp): «-US$ 3,20». Para importes positivos da exactamente lo de antes. |

Tests: `lib/gasto-ia.test.ts` (dos decimales, miles, hasta 4 decimales, negativo; en rojo y luego verde) y la guardia `tests/numeros-ar.test.ts`: ni `toFixed`, ni `toLocaleString()` sin idioma, ni `Intl.NumberFormat` sin `'es-AR'` en `app/`, `components/`, `lib/` y `hooks/`. Quedan permitidos, revisados a mano, los `toFixed` que arman números que se guardan o van a Moodle (`moodle-export`, `moodle-xml`, `answer-grading`, `store`, `quiz-overlay`), el `toFixed(0)` entero de `ai-usage` y `lib/qa/`. Verificado: 29 archivos, 201 tests verdes; `tsc` y `eslint` sin errores.

## Dudosos (no se tocaron)

| Dónde | Duda |
|---|---|
| `app/admin/salud/page.tsx` `pesos` | `style: 'currency', currency: 'ARS'` da «$ 1.234» con espacio duro; `formatearPesos` da «$ 1.234,5» con espacio común. Son dos formatos de pesos; solo se ven en admin. |
| `lib/pagos-server.ts:285,322` | `${fila.monto} ARS` y `Mercado Pago cobró ${pago.monto}` van a Sentry y a la revisión del pago, no a la gente: punto decimal a propósito. |
| `lib/grafico.ts:236` | `String(Math.round(n * 100) / 100).replace('.', ',')`: coma a mano, pero sin punto de miles. Es el texto de un gráfico en la pantalla; para valores < 1000 es igual. |
| `lib/embudo-hitos.ts` `formatearPesos` | Vive en el módulo del embudo pero lo usa la pantalla de precios: conviene moverlo a `lib/numeros.ts` en otro ítem. |

## Resuelto en LS366

- `formatearPesos` (precios, sin centavos, antes en `lib/planes.ts`) pasó a `lib/numeros.ts`; la del embudo (hasta dos decimales y «—», antes también `formatearPesos` en `lib/embudo-hitos.ts`) quedó con otro nombre, `formatearPesosConCentavos`, en el mismo módulo. Se actualizaron todos los importadores; no queda reexport.
- `pesos` de `app/admin/salud/page.tsx` era el mismo formato que `formatearPesos`: ahora usa `formatearPesos`. La guardia `tests/numeros-ar.test.ts` suma que `currency: 'ARS'` solo vive en `lib/numeros.ts`.
- `formatear` de `lib/grafico.ts` usa `formatearNumero(n, { maximoDecimales: 2, sinMiles: true })` (opciones nuevas). Da exactamente lo mismo que antes, sin punto de miles: el texto sale también a Moodle/GIFT, donde «12.345» se leería como decimal.
