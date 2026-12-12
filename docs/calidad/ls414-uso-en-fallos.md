# LS414 · El uso de una llamada que falla también se anota

## Hallazgo importante (cambia lo que LS409 prometía)

En LS409, `generateQuizBatchWithFallback` empezó a llamar a `onUsage` con el uso del error. Pero las rutas guardaban ese uso en
un arreglo local y, cuando la generación terminaba mal, cerraban la fila con `guard.fail()`, que **no recibía tokens**: el gasto
se perdía igual. LS414 cierra ese hueco: `guard.fail(usage?)` ahora anota tokens y costo (fila en `error`, pero con su gasto).

## Qué se hizo

### Base (`lib/ai-usage.ts`, `lib/ai-guard.ts`)
- `conUsoAunqueFalle(llamada, alUso)`: si la llamada lanza con `usage` en el error, lo entrega a `alUso` y relanza. En el éxito
  NO llama a `alUso` (lo anota quien llama con el `usage` de la respuesta): así cada llamada queda anotada una sola vez.
- `failAiUsage(id, { model, usage })`: con tokens, deja `status = 'error'` más entrada, salida y costo; sin tokens (o en cero),
  igual que siempre.
- `guard.fail(usage?)` y `cerrarComoFallida(guard, usage?)`: descuentan lo que ya cerraron las filas del respaldo (igual que
  `finish`) y suman el costo al gasto del día. Sigue siendo idempotente y no pisa una fila ya cerrada en `ok`.

### Sitios de librería (anotan el uso del fallo)
| Sitio | Cómo |
|---|---|
| `lib/ensayo-ia.ts` (`sugerirCorreccion`, `proponerRubrica`) | `conUsoAunqueFalle` -> `onUsage` |
| `lib/trabajo-practico-ia.ts` (`generarConsignas`, `corregirRespuestas`) | ídem |
| `lib/como-hago-ia.ts` (`responderComoHago`) | ídem, sobre la función inyectable |
| `lib/corregir-tipos-server.ts` | en el `catch` por pregunta: `usoDelError` -> `onUsage` |
| `lib/extraer-preguntas-server.ts` | `llamadaDeExtraccion(modelo, alUso)`: un solo aviso por llamada, salga bien o mal |
| `lib/leer-programa-ia.ts` | el resultado `{ ok: false }` ahora trae `usage` |
| `lib/dividir-parrafo-server.ts` | el uso del fallo entra a `usos` |
| `lib/verificar-pregunta.ts` | `alUso({ ok: false, usage })` en el `catch` |
| `lib/quiz-generation.ts` | ya estaba (LS409) |

### Rutas (pasan el uso a `fail`)
`teacher/diagnosticos/[id]/cuestionarios`, `teacher/grupos/[id]/reparto/[repartoId]/generar`, `generate-quiz` (los dos caminos
no-stream), `quiz/revancha` (también envuelve `generateObject` y `generateText`), `teacher/quizzes/[id]/regenerate-question`,
`teacher/quizzes/[id]/corregir-tipos`, `ayuda/como-hago`, `teacher/ensayos/rubrica`, `teacher/correcciones/[answerId]/sugerir`,
`autodidacta/[id]/trabajo-practico`, `quiz/grade-short-answer` (primer intento más el que acaba de fallar),
`explain-error` (generateText y `onError` del stream), `curriculum/parse-program` y `programas-compartidos-lectura-server`
(`leido.usage`), `teacher/banco/examen-viejo/leer`, `teacher/programs/extract` y `teacher/programs/guide`.

En `revancha`, `regenerate-question`, `corregir-tipos`, `diagnosticos` y `reparto/generar` el arreglo de usos se subió fuera del
`try` para que el `catch` lo vea.

## Lo que NO se tocó, y por qué
- `lib/pista-ia.ts` y `quiz/pista`: la pista y su chequeo corren con tope de tiempo y señal de corte; si vencen, la llamada se
  abandona a propósito y el uso es desconocido (ya estaba dicho en `verificar-pregunta`). El fallo cae a la pista general sin
  lanzar. Anotar ahí sería inventar tokens.
- `explain-error` `onAbort`: ya cierra con lo que alcanzó a usar el modelo.
- Modelos, `maxOutputTokens` y reintentos: sin cambios.
- El camino en vivo de `generate-quiz` (stream): ya cerraba con `finish(sumUsage)` si hubo gasto.

## Tests
- `lib/uso-en-fallos.test.ts` (15): por sitio, fallo con uso anota una vez, fallo sin uso no anota, éxito anota una vez
  (ensayo x2, trabajo práctico x2, como-hago, corregir-tipos, extraer-preguntas, leer-programa, dividir-párrafo,
  verificar-pregunta, más el helper). Rojo comprobado anulando `usoDelError`: fallan 11 de 15.
- `lib/ai-guard.test.ts` (+3): `fail(usage)` deja el costo en una fila en `error`; con uso en cero no; no pisa una fila `ok`.
- Los tests se escribieron junto con la implementación, no antes (el rojo se comprobó después).
- Rutas: `tsc` verifica las firmas; los tests de rutas existentes (166 archivos, 1623 tests de `app/api` y las libs tocadas)
  siguen verdes. No se agregaron tests por ruta: el comportamiento nuevo vive en `guard.fail` y los helpers.

## Para Mauro
Sin migraciones ni variables. Una fila `error` ahora puede traer tokens y costo (antes siempre `NULL`): el gasto del día y
`/admin/salud` van a subir un poco, que es el gasto real que antes no se veía.

## LS414b · Dos menores del revisor

- `failAiUsage` actualiza solo filas `status = 'pending'` (los dos `UPDATE`): segunda barrera para no pisar una fila ya cerrada.
- `registrarLlamadaDeVerificador` calcula `estimated_cost_usd` también cuando la llamada falló pero trae tokens (antes solo si `ok`,
  y esas filas contaban como «unpriced»). Sin tokens o en cero, sigue sin costo.
- Tests: `lib/ai-usage-fallos.test.ts` (7).
