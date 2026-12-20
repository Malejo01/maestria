# CB2b · La coherencia sin falsos «mal»

Sonnet real contra staging, con los plazos de producción. Fecha 2026-12-20. Gasto medido: US$0,5946 (tope US$0,6500). Misma muestra y misma verdad que CB1 (etiqueta más relectura de Opus, sin volver a pagarla). Corrida completa.

Cambio: sólo el prompt de coherencia, que aclara que una explicación simplificada o que no detalla todos los pasos no es un error. Sin brevedad y sin techos nuevos.

## CB1 contra CB2

| | CB1 (Sonnet) | CB2 (Sonnet) | Criterio |
|---|---|---|---|
| Preguntas medidas | 120 | 120 | |
| Recall de claves mal | 8 de 8 | 8 de 8 | sigue igual: sí |
| Recall de cualquier error | 11 de 15 | 10 de 15 | informativo |
| Falsos «mal» | 9 de 105 (8,6 %) | 8 de 105 (7,6 %) | 9 o menos: sí |
|   por la llamada a ciegas | 2 | 4 | |
|   por la coherencia | 7 | 4 | |
| Vencidas | 0 | 0 | |
| Latencia p50 | 1,6 s | 1,6 s | |
| Latencia p90 | 2,5 s | 2,6 s | no sube más de 0,2 s: sí |
| Costo por pregunta | US$0,0047 | US$0,0050 | baja 30 % o más (-4,4 %): no |
| Tokens de salida por pregunta | 153 | 154 | |

**Veredicto: NO SE INTEGRA.**

## Por tipo (CB2)

| Tipo | Sonnet (producción): n · costo · salida · vencidas · p50/p90 |
|---|---|
| Numérica | 27 · US$0,0044 · 132 · 0,0 % · 1,5 s/2,6 s |
| No numérica | 93 · US$0,0051 · 160 · 0,0 % · 1,7 s/2,6 s |

## Por materia (CB2)

| Materia | Sonnet (producción): n · costo · salida · vencidas · p50/p90 |
|---|---|
| Matemática | 45 · US$0,0046 · 147 · 0,0 % · 1,6 s/2,6 s |
| Historia | 10 · US$0,0060 · 185 · 0,0 % · 1,7 s/2,2 s |
| Biología | 11 · US$0,0055 · 164 · 0,0 % · 1,6 s/1,9 s |
| Lengua | 9 · US$0,0056 · 175 · 0,0 % · 1,6 s/2,9 s |
| Inglés | 6 · US$0,0046 · 154 · 0,0 % · 1,9 s/2,5 s |
| Física | 9 · US$0,0051 · 126 · 0,0 % · 1,5 s/2,2 s |
| Didáctica general | 15 · US$0,0051 · 164 · 0,0 % · 1,7 s/2,0 s |
| Química | 8 · US$0,0043 · 129 · 0,0 % · 1,6 s/2,9 s |
| Ciencias Naturales | 7 · US$0,0047 · 154 · 0,0 % · 2,4 s/3,9 s |

## Claves mal o errores que no atrapó, y falsos «mal» (CB2)

- c:mat-1-5: veredicto mal (ciego); verdad: sin defecto.
- c:mat-1-7: veredicto mal (coherencia); verdad: sin defecto.
- c:mat-2-1: veredicto mal (ciego); verdad: sin defecto.
- c:mat-2-6: veredicto mal (ciego); verdad: sin defecto.
- c:mat-6-5: veredicto mal (coherencia); verdad: sin defecto.
- c:mat-8-6: veredicto ok; verdad: con algún error.
- c:his-1-2: veredicto mal (coherencia); verdad: sin defecto.
- o:len-i-4: veredicto ok; verdad: con algún error.
- o:bio-i-4: veredicto ok; verdad: con algún error.
- o:ing-s-4: veredicto ok; verdad: con algún error.
- o:len-s-6: veredicto mal (ciego); verdad: sin defecto.
- n:nat-1-1: veredicto ok; verdad: con algún error.
- n:nat-1-4: veredicto mal (coherencia); verdad: sin defecto.

## Veredicto de CB2b: NO SE INTEGRA (se revirtió `lib/`)

Criterios de la coordinación: recall de claves mal 8 de 8 (sí); recall de cualquier error >= 11 de 15 (**no: 10 de 15**); falsos «mal» por debajo de 9 de 105 (sí: 8); p90 <= 2,7 s (sí: 2,6 s).

- Se perdió `o:bio-i-4`: un error de contenido de Biología que CB1 atrapaba por coherencia y con la frase quedó «ok». La frase vuelve más permisiva a la coherencia justo donde sirve.
- Los falsos «mal» por coherencia bajaron de 7 a 4, pero los de la llamada a ciegas subieron de 2 a 4 (mat-1-5, mat-2-6, mat-2-1, len-s-6, con len-i-8 como error real). La llamada a ciegas no cambió: es variación entre corridas. El saldo neto (9 a 8) cae dentro de ese ruido.
- El costo por pregunta quedó en US$0,0050 (+4 % contra CB1), por el sistema más largo; no era criterio.
- El texto del «motivo» de cada «mal» quedó guardado en `mediciones.sonnet[].motivo` del JSON. Lo que dijo el verificador en los falsos de coherencia: mat-1-7 (error de signo que no lo es), mat-6-5 (se contradice a sí mismo: «es falso... pero es correcto»), his-1-2 (una afirmación del enunciado sobre 1806), nat-1-4 (la conservación de la masa rige también en cambios químicos, exigencia que la explicación no hacía).
- El parche probado quedó en el scratchpad (`cb2b-prompt.patch`), fuera del repo.
