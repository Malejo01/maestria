# LS351 · Ninguna respuesta de la API lleva el detalle de un error

LS276 sacó la propiedad `details` de las respuestas 5xx. LS351 revisa todo `app/api/**/route.ts` y los helpers de `lib/` que arman respuestas (`ai-guard`, `borrador-docente-server`, `cuerpo-json`, `ia-no-disponible`, `tope-de-escrituras`, `vista-del-grupo-server`) con un recorrido del código (TypeScript AST), mirando todo lo que entra en un `Response.json`, `NextResponse.json`, `new Response` o `new NextResponse`, en 4xx y 5xx.

## Resultado: ningún caso real
- **Variables de `catch`:** ninguna respuesta usa la variable del `catch` ni `.catch((e) => ...)`. Todas llaman a `captureRouteFailure` (o `console.error` con `errorParaLog`) y contestan un texto fijo.
- **`.message`, `.stack`, `.cause`, `.code`, `.detail`, `.hint`, `.table`, `.column`, `.constraint`:** no aparecen en ninguna respuesta. Solo `result.message` / `resultado.message` en tres rutas (`generate-quiz`, `diagnosticos/[id]/cuestionarios`, `reparto/.../generar`): es el texto fijo de `insufficient_variety` de `lib/quiz-generation.ts`, no viene de una excepción.
- **Cuerpos de proveedores:** ninguna respuesta incluye `await res.text()` o `await res.json()` de IA, Mercado Pago o Resend. Los errores de `lib/pagos-server` que vuelven por `resultado.error` son textos de `lib/textos.ts`; el `error` que devuelve `guardAiCall` son constantes.
- **`details`:** las únicas que quedan son los `.flatten()` de zod en 400 (mensajes por campo del pedido), ya cubiertas por `tests/rutas-sin-details.test.ts` (LS276b).
- **Streams** (`generate-quiz` en NDJSON, `programs/extract`, `explain-error`): los eventos de error llevan texto fijo; el detalle va a `captureRouteFailure`.
- **Admin:** no hizo falta una excepción para las rutas de admin: tampoco filtran.
- Los clientes ya muestran el error amable del servidor y no el crudo (LS276a, `tests/clientes-sin-details.test.ts`). Un `fetch` desde el cliente que arma su propio mensaje con `err.message` (`lib/pedir-json.ts`, `lib/guardar-preguntas.ts`) es del navegador de la persona, no del servidor.

Como no había casos reales, no se tocó ninguna ruta ni hubo tests de corrección.

## Guardia de fuente
`tests/respuestas-sin-detalle-de-error.test.ts`: dentro de cada respuesta marca (1) cualquier uso de la variable de un `catch` o de un `.catch`, salvo `e.flatten()` de zod y cuando solo decide un texto fijo (`error instanceof X ? 'a' : 'b'`); (2) `.message`, `.stack`, `.cause`, `.detail`, `.hint`, `.table`, `.column`, `.constraint`, `.code`, `.severity`, `.routine`, `.where`; (3) `await x.text()` y `await x.json()`. Las tres excepciones están en `EXCEPCIONES` con su motivo y la lista solo se achica (una que ya no hace falta rompe el test). Tiene autotest con casos que deben marcarse y casos que deben pasar.

## Lo que la guardia no ve
- Un texto de error que una función de `lib/` arma con datos de una excepción y devuelve en un objeto (`{ ok: false, error }`) que la ruta reenvía. Hoy no hay ninguno (se miraron los de pagos, lectura de programas, unirse a un grupo y diagnóstico); una ruta nueva que lo haga se revisa a mano.
