# CB2 · El mismo verificador, más barato — NO SE INTEGRA

Fecha 2026-12-20. Sonnet real contra staging. Gasto medido: **US$0,0852** de US$0,5 (una corrida real, la piloto, de 17 preguntas). No se hizo la corrida de las 120: la cuenta de abajo muestra que el criterio de costo no se puede cumplir con este cambio, y una corrida completa (~US$0,57 a los precios de CB1) no entraba en el tope que quedaba (US$0,41).

## El cambio que se probó
Solo en `lib/verificar-pregunta.ts`: fuera de las numéricas y de Matemática, la justificación de las dos llamadas va en 15 palabras o menos (en el sistema y en la descripción del esquema), y el techo de salida baja de 600 a 250 tokens. Además, el prompt de coherencia dice que una explicación simplificada o no exhaustiva no es un error (para atacar los falsos «mal»). Matemática y numéricas, como antes.

## Por qué el costo no baja 30 %
La cuenta de CB1 (120 preguntas, Sonnet a US$2 / US$10 por millón):

| | tokens por pregunta | USD por pregunta | parte del costo |
|---|---|---|---|
| Entrada | 1.607 | 0,0032 | 68 % |
| Salida | 153 | 0,0015 | 32 % |

Bajar 30 % es pasar de US$0,0047 a ≤ US$0,0033, es decir, ahorrar US$0,0014. Las no matemáticas son 67 de las 120 (56 %) y gastan ~162 tokens de salida. Aunque la salida de esas preguntas fuera cero, el ahorro sería 162 × US$10/M × 0,56 = US$0,0009: **19 %, tope teórico**. Con la entrada sin tocar, el 30 % no se alcanza con el prompt y el techo de salida. La entrada (el sistema, el enunciado y lo que agrega el esquema de salida estructurada, dos veces por pregunta) es lo que pesa.

## Piloto medido (17 preguntas de CB1, mismos ids, misma verdad)
Los 9 falsos «mal» de CB1 más las 8 claves mal.

| | CB1 (esas 17) | CB2 (esas 17) |
|---|---|---|
| Claves mal atrapadas | 8 de 8 | **8 de 8** |
| Falsos «mal» (de 9) | 9 | **5** (ing-i-9, bio-i-9, nat-1-4 y len-s-6 pasaron a ok; his-1-2, mat-1-7, mat-2-1, mat-2-6, mat-6-5 siguen) |
| Costo total de las 17 | US$0,0847 | US$0,0852 (+0,6 %) |
| Salida total | 2.952 | 2.574 (−13 %) |
| Entrada total | 27.577 | 29.717 (+7,8 %) |

Por grupo (promedio por pregunta):

| Grupo | n | Costo CB1 → CB2 | Salida CB1 → CB2 | Entrada CB1 → CB2 |
|---|---|---|---|---|
| No matemática (breve) | 8 | 0,00526 → 0,00490 (−7 %) | 182 → 109 (−40 %) | 1723 → 1905 |
| Matemática y numéricas | 9 | 0,00473 → 0,00511 (+8 %) | 166 → 189 | 1533 → 1609 |

La salida de las no matemáticas baja 40 %, pero el sistema más largo (el aviso de brevedad y la aclaración de coherencia) suma ~100 a 180 tokens de entrada por pregunta y se come casi todo. En la matemática el costo sube (ruido de la salida más lo que agregó el prompt). Extrapolado a las 120: **costo por pregunta ≈ US$0,0047, sin cambio**.

El p90 de la piloto fue 2,6 s, sobre un subconjunto con las preguntas más difíciles: no es comparable con el 2,5 s de CB1.

## Criterios (contra CB1)

| Criterio | CB1 | CB2 | Cumple |
|---|---|---|---|
| Recall de claves mal 8 de 8 | 8 de 8 | 8 de 8 (en las 17) | sí, en la piloto |
| Falsos «mal» ≤ 9 | 9 | 5 de 9 en la piloto (la muestra completa no se corrió) | sin confirmar |
| Costo por pregunta ≤ US$0,0033 | US$0,0047 | ≈ US$0,0047 (proyectado) | **no** |
| p90 ≤ 2,5 s + 0,2 s | 2,5 s | sin medir en las 120 | sin confirmar |

## Veredicto
**No se integra.** `lib/verificar-pregunta.ts` queda como estaba. El criterio de costo no se cumple ni en el tope teórico, y no se gastó en confirmar los demás.

## Lo que sí sirve
- La aclaración de coherencia («una explicación simplificada o que no detalla todos los pasos no es un error; marcá no sólo si estás seguro») bajó 4 de los 9 falsos «mal» en la piloto. Es una mejora de calidad, no de costo, y hay que validarla en las 120 y con las claves mal (en la piloto no se perdió ninguna). Va como idea para CB3 o para una pasada de calidad aparte, no para esta tanda de costo. El parche probado quedó en el scratchpad de la sesión (cb2-prompt.patch), fuera del repo.
- Para bajar de verdad el costo hay que atacar la **entrada** (1.607 tokens por pregunta): sistemas más cortos, o unir las dos llamadas en una (con riesgo de perder la independencia de la llamada a ciegas), o cache de prompt. Eso no entra en el alcance de CB2 (prompt y techo de salida) y toca el diseño del verificador.
- Los 7 casos de coherencia de CB1 son 3 de Matemática, 1 de Historia, 1 de Biología, 1 de Inglés y 1 de Naturales; el JSON de CB1 no guarda el motivo de cada «mal», así que no se pudo leer por qué los marcó (solo por causa e id).

## Herramienta
`scripts/qa/medir-verificador.ts` suma `--solo-sonnet`, `--salida=<nombre>` y `--ids=<a,b,…>` (piloto chica). Con `--solo-sonnet` la verdad sale del JSON de CB1 (no se vuelve a pagar a Opus) y el informe sale comparado con CB1.

Archivos: `docs/calidad/verificador-cb2-piloto.md` y `.json` (la corrida real de 17).
