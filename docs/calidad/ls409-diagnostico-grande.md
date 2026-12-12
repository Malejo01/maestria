# LS409 · El diagnóstico grande no entraba en una llamada

## Qué pasaba

`POST /api/teacher/diagnosticos/[id]/cuestionarios` armaba un diagnóstico integral de 27 preguntas con UNA llamada al modelo
(`maxOutputTokens: 8000`). El log del servidor: `finishReason=length tokensDeSalida=8000` dos veces por corrida, después
"No object generated" y un 502 a los ~140 s. Además la generación gastaba y no dejaba ninguna fila en `ai_usage_log`:
`onUsage` solo se llamaba cuando la llamada salía bien.

## Qué se hizo

### a) El gasto de una llamada que falla también se anota

- `usoDelError(error)` en `lib/ai-usage.ts`: toma el `usage` que el SDK (ai 6.0.343) adjunta a `NoObjectGeneratedError`.
  Sin uso (red, 429, error común) devuelve `undefined` y no se inventa nada.
- `generateQuizBatchWithFallback` (`lib/quiz-generation.ts`) llama a `onUsage` con ese uso en las dos ramas que pueden
  fallar: el `generateObject` y cada intento de `generateText`.
- Otros sitios con el mismo patrón (`ensayo-ia`, `trabajo-practico-ia`, `como-hago-ia`, `corregir-tipos-server`, `pista-ia`)
  NO se tocaron: son una sola llamada corta (600 a 4000 tokens) sin try/catch propio, y arreglarlos pide envolver cada una.
  Un corte en ellos gasta poco. Queda anotado como posible LS aparte.

### b) Los pedidos grandes se reparten en llamadas

- `TOPE_POR_LLAMADA = 12` y `repartirEnLlamadas(total)`: parejas, ninguna pasa del tope (27 -> 9+9+9; 13 -> 7+6; 40 -> 4x10).
  El 12 es una elección conservadora: las tandas comunes son de 10 y las de la generación en vivo de 3 a 4, que entran
  de sobra; el caso que falló es 27. No se midió con la IA real (el tope de gasto de BP-Martín ya estaba agotado).
- Vive en `generateQuizBatch`, la capa más baja, así que sirve a todo camino que pida más de 12 de una vez (el diagnóstico,
  el modo mixto, los reintentos de `juntarConTope`). Por debajo de 12 nada cambia: una sola llamada, igual que antes.
  La generación en vivo (AM1) ya pedía lotes de 3 a 4 y no pasa por el reparto.
- Las llamadas van en paralelo (la ruta tiene `maxDuration = 120`; en serie, 3 llamadas de ~25-40 s se acercan al tope).
  Cada una sabe que es "la parte k de n" y que tiene que elegir casos y números poco obvios. La dedup de siempre
  (firma léxica y numérica) corre al juntar, como antes, y la reposición de `juntarConTope` cubre lo que cae por repetido.
- Reintento por llamada: si una cortó por `length` se repite SOLA partida en dos mitades (más corta entra); si falló por
  lectura o red, se repite una vez igual. No se reintenta si la IA no está disponible o si el cliente se fue. Las otras
  llamadas no se repiten.
- Tipos garantizados y mezcla: cada llamada recibe los mismos tipos y la misma mezcla (son pesos, escalan solos); la
  garantía de tipos corre sobre el total, como antes (`garantizarTipos`). La cuota de orientación (un tercio) se reparte
  entre las llamadas en código para que la suma no se pase.
- No se tocó `maxOutputTokens` ni el modelo.

### c) El spec de BP-Martín

`e2e/bp-martin.spec.ts` buscaba `GENERACION_FALLO.noSePudoArmar` (texto de otra pantalla) y el diálogo dice "Un cuestionario
no se pudo generar." (o "N cuestionarios no se pudieron generar."): esperaba los 480 s. Ahora acepta esos textos.

## Tests

`lib/quiz-generation.grande.test.ts` (13, con el modelo simulado). Rojo comprobado subiendo el tope a 120: fallan el reparto
de 27, las tres llamadas de 9, la nota "parte k de n" y el reintento por mitades. Verde con 12.

- 27 preguntas = 3 llamadas de 9 y salen las 27 distintas; 10 sigue siendo una llamada.
- Una llamada que corta por length se reintenta sola en 5 + 4 (quedan 9, 9, 9 intactas para las otras) y su gasto queda anotado.
- Tipos pedidos a mano se garantizan con el pedido partido.
- Una generación que falla por length anota el uso antes de lanzar; un error de red no anota nada.

## Para Mauro

- Sin migraciones ni variables.
- Falta correr BP-Martín con IA real para confirmar que 27 en 3 llamadas de 9 entra en 8000 tokens y cuánto tarda
  (se espera ~30-50 s por llamada, en paralelo). Si una de 9 siguiera cortando, el reintento por mitades la salva, pero
  conviene mirar el log (`finishReason`).

## LS409b · Lo que marcó el revisor

1. **Las partes hermanas se cancelan.** `generateQuizBatch` crea un `AbortController` por reparto, encadenado con el corte del
   cliente (`abortSignal`) y con el plazo. Cuando una parte (o una de sus mitades) falla de forma definitiva, aborta a las demás,
   y recién cuando TERMINARON TODAS (`Promise.allSettled`) relanza el error de la parte que falló (no el `AbortError` de las
   abortadas). Así todo `onUsage` llega antes de que la ruta cierre la fila, y ninguna llamada sigue gastando.
2. **Plazo global.** `generateQuiz(..., { plazoMs })` (opcional): al vencer corta lo que siga en vuelo, y un reintento solo se
   abre si queda más que `max(20 s, lo que tardó el intento que falló)` (una mitad cuenta la mitad). La ruta de diagnósticos lo
   pasa con 110 s (`maxDuration = 120`) y tampoco hace su reintento de lectura sin ese margen. Sin `plazoMs` nada cambia:
   ninguna llamada lleva un corte propio.
3. **Corte por `length` con texto parcial irreparable.** `cortePorLargo(error)` reconoce `ErrorTopeDeSalida` o un error del SDK con
   `finishReason: 'length'`. En una parte de un pedido partido, ese corte lanza `ErrorTopeDeSalida` sin gastar los dos intentos
   de `generateText` (que cortarían igual) y la parte se reintenta en dos mitades. Los pedidos de hasta 12 siguen con su camino
   de siempre.

Tests (en `lib/quiz-generation.grande.test.ts`, +6): hermanas abortadas y nada en vuelo al relanzar; el error que sube es el
real; sin margen no se reintenta; con plazo de sobra sí; al vencer el plazo se corta; sin `plazoMs` no hay corte propio; corte por
`length` parcial parte en 5 + 4 sin llamar a `generateText`. Rojo comprobado anulando el abort, el atajo de `length` y el margen:
fallan 4.

## LS409c · La mezcla por tipo en un pedido repartido

**Fallo (lote 79, 4 rojos en `tests/generate-quiz-question-mix.test.ts`):** con 20 preguntas el reparto manda 2 partes de 10 y cada
parte recalculaba la mezcla sobre SU tamaño (la del área da 4/3/2/1 por parte): el total quedaba 8/6/4/2 en vez de 10/5/4/1, y una
elección explícita (por ejemplo «numeric: 9») tampoco se respetaba en el total.

**Arreglo:** `lib/mezcla-repartida.ts`. La distribución se calcula UNA vez sobre el total (`distributeQuestionCounts`, la misma que usa
una sola llamada) y se reparte entre las partes por resto mayor (`repartirMezclaEnPartes`): cada parte suma exactamente su tamaño, la
suma por tipo da la del total y ninguna parte recibe un tipo en cero. Cada parte se pide con sus tipos (sólo los de conteo > 0) y sus
conteos exactos como mezcla. Cuando una parte corta por `length` y se parte en mitades, los conteos de la parte se reparten entre las
mitades con la misma regla (`repartirConteos`). La cuota de orientación ya se repartía (LS409). Los tipos garantizados
(`tiposAGarantizar`) los sigue asegurando `garantizarTipos` sobre el total, como antes del reparto.

**Tests:** `lib/mezcla-repartida.test.ts` (5: para 5 mezclas y todo total de 13 a 50, suma por parte, suma por tipo exacta contra
`distributeQuestionCounts` y ningún cero; 27 con mezcla impar; mitades). `tests/generate-quiz-question-mix.test.ts` ahora SUMA la
distribución de todas las partes de la primera ronda y la compara con la esperada del total (10/5/4/1, 10+10, 10+10, numeric 9), más un
caso de partes sin tipo en cero y uno de 27 con mezcla impar. Con el reparto desactivado esos tests vuelven a fallar.

## LS429 · `generate-quiz` (camino JSON) con un pedido grande

`app/api/generate-quiz/route.grande.test.ts` (5 tests, modelo simulado, por el handler `POST`). Todo anda como dice LS409: no hubo
nada que corregir.

- 50 preguntas (el tope de la ruta) se piden en 5 llamadas de 10 y salen las 50, todas distintas.
- El uso de las 5 llamadas queda en UNA sola fila: un solo `guard.finish` con la suma (500 de entrada y 250 de salida).
- Una parte que corta por `length` (error del SDK con `finishReason: 'length'` y `usage`) se parte en mitades 5 + 5 sin llamar a
  `generateText`, el pedido sale con las 50 y el `finish` incluye también lo que gastó la que cortó (700 / 8300).
- Una parte que falla del todo: la ruta responde 5xx y cierra la fila UNA vez con `guard.fail(usage)`, con al menos los 8000 tokens
  de salida de la parte caída (LS414).
- Práctica extra (mismo camino, sin stream): una tarea de 30 se pide en 3 llamadas de 10, salen las 30 y hay un solo `finish`.

Pendiente, ya anotado en `ls424-plazos.md`: este camino no declara `maxDuration` ni pasa `plazoMs`.
