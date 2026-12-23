# CB2 · El mismo verificador, más barato

Sonnet real contra staging, con los plazos de producción. Fecha 2026-12-20. Gasto medido: US$0,0852 (tope US$0,1000). Misma muestra y misma verdad que CB1 (etiqueta más relectura de Opus, sin volver a pagarla). Corrida completa.

Cambio: fuera de las numéricas y de Matemática, la justificación va en 15 palabras o menos y el techo de salida baja de 600 a 250 tokens. Además, el prompt de coherencia aclara que una explicación simplificada no es un error.

## CB1 contra CB2

| | CB1 (Sonnet) | CB2 (Sonnet) | Criterio |
|---|---|---|---|
| Preguntas medidas | 120 | 17 | |
| Recall de claves mal | 8 de 8 | 8 de 8 | sigue igual: sí |
| Recall de cualquier error | 11 de 15 | 8 de 8 | informativo |
| Falsos «mal» | 9 de 105 (8,6 %) | 5 de 9 (55,6 %) | 9 o menos: sí |
|   por la llamada a ciegas | 2 | 1 | |
|   por la coherencia | 7 | 4 | |
| Vencidas | 0 | 0 | |
| Latencia p50 | 1,6 s | 2,0 s | |
| Latencia p90 | 2,5 s | 2,6 s | no sube más de 0,2 s: sí |
| Costo por pregunta | US$0,0047 | US$0,0050 | baja 30 % o más (-5,6 %): no |
| Tokens de salida por pregunta | 153 | 151 | |

**Veredicto: NO SE INTEGRA.**

## Por tipo (CB2)

| Tipo | Sonnet (producción): n · costo · salida · vencidas · p50/p90 |
|---|---|
| Numérica | 4 · US$0,0046 · 163 · 0,0 % · 2,0 s/2,1 s |
| No numérica | 13 · US$0,0051 · 148 · 0,0 % · 1,7 s/2,6 s |

## Por materia (CB2)

| Materia | Sonnet (producción): n · costo · salida · vencidas · p50/p90 |
|---|---|
| Matemática | 9 · US$0,0051 · 189 · 0,0 % · 2,0 s/3,0 s |
| Historia | 3 · US$0,0057 · 138 · 0,0 % · 2,3 s/2,6 s |
| Lengua | 2 · US$0,0051 · 112 · 0,0 % · 1,7 s/2,0 s |
| Inglés | 1 · US$0,0038 · 73 · 0,0 % · 1,3 s/1,3 s |
| Biología | 1 · US$0,0045 · 84 · 0,0 % · 1,7 s/1,7 s |
| Ciencias Naturales | 1 · US$0,0037 · 73 · 0,0 % · 1,6 s/1,6 s |

## Claves mal o errores que no atrapó, y falsos «mal» (CB2)

- c:mat-2-1: veredicto mal (ciego); verdad: sin defecto.
- c:mat-2-6: veredicto mal (coherencia); verdad: sin defecto.
- c:mat-1-7: veredicto mal (coherencia); verdad: sin defecto.
- c:mat-6-5: veredicto mal (coherencia); verdad: sin defecto.
- c:his-1-2: veredicto mal (coherencia); verdad: sin defecto.
