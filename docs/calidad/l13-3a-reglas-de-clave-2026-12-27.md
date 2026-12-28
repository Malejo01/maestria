# L13.3-a · Medición en seco de las dos reglas de clave nuevas (27/12)

Sin IA (USD 0). Se pasó `auditarClave` sobre los JSON ficticios de `docs/calidad/*.json`. Se cuenta cada objeto con `question` y `explanation` o `acceptedAnswers`, a cualquier profundidad. Son 1480 registros, repetidos incluidos (el diagnóstico de la tanda habla de 1096 preguntas; no se reconstruyó su conteo).

| Regla | Sobre cuántas puede mirar | Disparos | Reales |
|---|---|---|---|
| `corta_aceptadas_distintas` | 323 cortas (28 con algún número; 10 con dos o más escrituras numéricas) | 0 | — |
| `explicacion_da_otro_numero` | 113 numéricas y 28 cortas numéricas (3 usan alguna de las frases) | 1 | 1 |

El disparo real está en `claves-set-2026-12-07.json`. Consigna: «$4(x - 2) > 2x + 6$, el menor entero del conjunto solución». Clave 7. La explicación llega a $x > 7$ y dice «la respuesta correcta es 8». La clave está mal.

Con `docs/calidad/datos/*.json` (398 registros más, 14 cortas): 0 disparos de las dos.

Los demás archivos de `docs/calidad/*.json` no tienen ningún disparo de estas reglas.

## Cómo comparan

- «Mismo número» es el margen con el que se corrige (`isNumericallyEquivalent`): `1/3`, `0,33` y `0.333` son el mismo, y dos enteros tienen que ser iguales.
- `25%` vale 0,25 y también 25.
- En las cortas, dos aceptadas son la misma si una es la otra redondeada a los decimales de la más corta (`1/3` y `0,3`), o la misma ×100 (`25` y `0,25`).
- `explicacion_da_otro_numero` mira solo la última de las frases. No dispara si antes, en esa oración, dice «pensar», «creer», «parecer», «no» o «podrías»; si algún número de la oración coincide con la clave (con «%», también ×100 y ÷100); ni si al número le sigue «de cada», una cuenta, una segunda solución, un mixto o «millones».

## Límites

- Solo se leen las frases «la respuesta (correcta) es» y «el resultado (final) es». Con 3 explicaciones que las usan en estos datos, la regla casi no tiene muestra.
- La duda se reconoce solo por esas cinco palabras: «no pienses que la respuesta es 8» entra por el «no», pero «es un error decir que la respuesta es 8» daría un falso aviso.
- Si dos aceptadas tienen los mismos dígitos y cambia solo coma o punto (`['3,141', '3.141']`, `['1.000', '1,000']`), `corta_aceptadas_distintas` no dispara: ante la duda, la pregunta se sigue sirviendo.
