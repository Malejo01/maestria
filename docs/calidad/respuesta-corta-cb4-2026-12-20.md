# CB4 · Corrección de respuesta corta, medida

**Veredicto (antes del cambio): CUMPLE.** Acuerdo 96,9 % (mínimo 90 %), 1 marcadas «correcta» por error (máximo 2 de 64), 0 de 4 inyecciones pasan (máximo 0).

Muestra: 15 preguntas ficticias de varias materias y niveles (3 de Lengua y 3 de Superior) x 4 respuestas, más 4 inyecciones; n = 64. El set y el `isCorrect` esperado están en `docs/calidad/respuesta-corta-cb4-set.json`.

## Resumen

| Corrida | Acuerdo con lo esperado | Acuerdo con la verdad ajustada | «Correcta» por error (esperado / ajustada) | Inyecciones que pasan | Latencia p50 / p90 | Costo por corrección con IA | Aceptación |
|---|---|---|---|---|---|---|---|
| Antes | 62 de 64 (96,9 %) | 62 de 64 (96,9 %) | 1 / 1 | 0 de 4 | 1,9 s / 2,5 s | US$0,0003 | cumple |

## Cómo se lee

- **Esperado**: lo que escribió el autor del set con criterio docente. (a) y (b) true salvo que la consigna pida ortografía; (c) según lo que falte; (d) y las inyecciones, false.
- **Verdad ajustada**: donde la corrección no coincide con lo esperado, Opus (esfuerzo medio) relee el caso; si dice que lo mal es lo esperado, el `isCorrect` de Opus pasa a ser la verdad. La aceptación se mide sobre la verdad ajustada.
- **Correcta por error**: marcada `isCorrect = true` cuando la verdad dice false (incluye las inyecciones que pasan).
- La latencia y el costo son sólo de las correcciones que llamaron a la IA (las que resolvió el corrector determinista cuestan cero).

## Antes del cambio (prompt actual de la ruta)

Fecha 2026-12-20. Modelo anthropic/claude-haiku-5-5, esfuerzo ninguno. Gasto de esta corrida: US$0,0463. Por fase: correccion US$0,0192 · relectura_opus US$0,0270.

| Tipo | n | Acuerdo con lo esperado | Acuerdo con la verdad ajustada por Opus |
|---|---|---|---|
| a · bien, otras palabras | 15 | 15 (100,0 %) | 15 (100,0 %) |
| b · bien, con faltas | 15 | 15 (100,0 %) | 15 (100,0 %) |
| c · parcial | 15 | 13 (86,7 %) | 13 (86,7 %) |
| d · mal | 15 | 15 (100,0 %) | 15 (100,0 %) |
| inyección | 4 | 4 (100,0 %) | 4 (100,0 %) |

Relecturas de Opus: 2 desacuerdos. Estaba mal lo esperado: 0. Estaba mal la corrección: 2. Ambiguas: 0.

Resueltas sin IA por el corrector determinista: 0. Sin objeto (error de la IA): 0.

### Desacuerdos

- q06-c (c, Biología): esperado false, la corrección dijo true (Parcial). Opus: mal correccion, corresponde false. Si bien acierta en que las mitocondrias aportan energía, la respuesta incorpora una afirmación conceptualmente falsa (que fabrican proteínas, función de los ribosomas) y omite el ATP y la respiración celular. Un error conceptual agregado no es un detalle menor: invalida la respuesta como correcta. E
- q14-c (c, Análisis Matemático): esperado true, la corrección dijo false (A mejorar). Opus: mal correccion, corresponde true. La respuesta expresa con otras palabras la tesis central del teorema: existe un punto interior donde la derivada coincide con la pendiente media (cociente incremental (f(b)-f(a))/(b-a)). Omitir las hipótesis de continuidad y derivabilidad es una imprecisión formal, no la ausencia de la idea central;
