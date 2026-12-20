# CB1 · Matriz de confusión del verificador de preguntas

Modelos reales contra staging, con los plazos de producción (4 s la llamada a ciegas, 6 s la coherencia con contenido). Fecha 2026-12-20. Gasto medido: US$1,1011 (tope US$1,2000). Por fase: generacion US$0,0145 · etiqueta_opus US$0,1906 · verificador_sonnet US$0,5694 · verificador_haiku US$0,0286 · relectura_opus US$0,2980.

Llamadas hechas: sonnet 120 · haiku 120. Corrida completa.

Muestra: temarios y preguntas ficticios, sin datos reales. total 120 · de claves 60 · de otras materias 30 · nuevas 30.

## Cómo se lee

- **Etiqueta de verdad**: la de cada set viejo, y la de Opus para las 30 nuevas. Donde el veredicto de un modelo (ok o mal) no coincide con «la pregunta tiene algún error», Opus la releyó con esfuerzo medio y esa lectura manda. Se releyeron 27 preguntas y la lectura cambió la verdad de 4.
- **Recall de claves mal**: de las preguntas cuya clave está mal, cuántas marcó «mal». Una «sin verificar» (vencida) cuenta como no atrapada. «Cualquier error» suma los otros cinco defectos (más de una correcta, explicación que contradice, contenido falso, fuera del temario, nivel).
- **Falso «mal»**: pregunta sin ningún defecto que el verificador marcó «mal». Se reparte por la llamada que lo dijo (`ciego` o `coherencia`, el campo `causa` de CB0). En producción un «mal» hace descartar o rehacer la pregunta.
- **Vencida**: «sin verificar» porque una llamada llegó al plazo. El costo de una vencida queda subregistrado (no trae tokens).
- La latencia es por pregunta (las dos llamadas salen a la vez), medida desde que arranca hasta que vuelve el veredicto, con varias preguntas a la vez como en un cuestionario.

## Tabla principal

| | Sonnet (producción) | Haiku (variante) |
|---|---|---|
| Preguntas medidas | 120 | 120 |
| Recall de claves mal | 8 de 8 (100,0 %) | 5 de 8 (62,5 %) |
| Recall de cualquier error | 11 de 15 (73,3 %) | 9 de 15 (60,0 %) |
| Falsos «mal» (sobre las sin defecto) | 9 de 105 (8,6 %) | 11 de 105 (10,5 %) |
|   por la llamada a ciegas | 2 (1,9 %) | 9 (8,6 %) |
|   por la coherencia | 7 (6,7 %) | 2 (1,9 %) |
| Vencidas (plazo) | 0 de 120 (0,0 %) | 0 de 120 (0,0 %) |
| Latencia p50 / p90 | 1,6 s / 2,5 s | 0,9 s / 1,5 s |
| Costo por pregunta | US$0,0047 | US$0,0002 |
| Tokens de salida por pregunta (promedio) | 153 | 155 |

Con la etiqueta inicial, sin relecturas: Sonnet (producción): recall de claves mal 100,0 %, falsos «mal» 8,6 %; Haiku (variante): recall de claves mal 83,3 %, falsos «mal» 11,4 %.

## Por materia

| Materia | Sonnet (producción): n · costo · salida · vencidas · p50/p90 | Haiku (variante): n · costo · salida · vencidas · p50/p90 |
|---|---|---|
| Matemática | 45 · US$0,0044 · 147 · 0,0 % · 1,5 s/2,2 s | 45 · US$0,0002 · 154 · 0,0 % · 1,0 s/1,7 s |
| Historia | 10 · US$0,0056 · 179 · 0,0 % · 2,1 s/4,9 s | 10 · US$0,0003 · 178 · 0,0 % · 0,9 s/1,1 s |
| Biología | 11 · US$0,0052 · 162 · 0,0 % · 2,4 s/4,6 s | 11 · US$0,0003 · 155 · 0,0 % · 1,0 s/1,5 s |
| Lengua | 9 · US$0,0053 · 174 · 0,0 % · 1,9 s/3,8 s | 9 · US$0,0003 · 180 · 0,0 % · 1,0 s/1,5 s |
| Inglés | 6 · US$0,0045 · 155 · 0,0 % · 1,3 s/1,9 s | 6 · US$0,0002 · 160 · 0,0 % · 1,0 s/1,3 s |
| Física | 9 · US$0,0049 · 129 · 0,0 % · 1,8 s/2,3 s | 9 · US$0,0002 · 123 · 0,0 % · 0,8 s/1,3 s |
| Didáctica general | 15 · US$0,0049 · 159 · 0,0 % · 1,5 s/1,9 s | 15 · US$0,0002 · 158 · 0,0 % · 0,9 s/1,1 s |
| Química | 8 · US$0,0042 · 132 · 0,0 % · 1,4 s/1,7 s | 8 · US$0,0002 · 133 · 0,0 % · 0,8 s/1,6 s |
| Ciencias Naturales | 7 · US$0,0046 · 159 · 0,0 % · 1,5 s/1,7 s | 7 · US$0,0002 · 151 · 0,0 % · 0,9 s/1,2 s |

## Por tipo de pregunta

| Tipo | Sonnet (producción): n · costo · salida · vencidas · p50/p90 | Haiku (variante): n · costo · salida · vencidas · p50/p90 |
|---|---|---|
| Numérica | 27 · US$0,0042 · 134 · 0,0 % · 1,5 s/2,0 s | 27 · US$0,0002 · 137 · 0,0 % · 0,9 s/1,6 s |
| No numérica | 93 · US$0,0049 · 159 · 0,0 % · 1,6 s/2,8 s | 93 · US$0,0002 · 160 · 0,0 % · 1,0 s/1,5 s |

## Por origen del set

| Origen | Sonnet (producción): n · costo · salida · vencidas · p50/p90 | Haiku (variante): n · costo · salida · vencidas · p50/p90 |
|---|---|---|
| claves | 60 · US$0,0047 · 152 · 0,0 % · 1,6 s/3,1 s | 60 · US$0,0002 · 156 · 0,0 % · 1,0 s/1,7 s |
| otras | 30 · US$0,0050 · 156 · 0,0 % · 1,8 s/2,5 s | 30 · US$0,0003 · 156 · 0,0 % · 1,0 s/1,3 s |
| nuevo | 30 · US$0,0046 · 152 · 0,0 % · 1,5 s/1,7 s | 30 · US$0,0002 · 150 · 0,0 % · 0,9 s/1,1 s |

## Acuerdo entre Haiku y Sonnet

- Comparables (las dos dieron ok o mal): 120. Coinciden 98 (81,7 %). No comparables (alguna vencida o ilegible): 0.
- Sonnet ok / Haiku ok: 89 · Sonnet ok / Haiku mal: 11 · Sonnet mal / Haiku ok: 11 · Sonnet mal / Haiku mal: 9.
- De las que Sonnet marcó «mal», Haiku también marcó 45,0 %.

## Claves mal o errores que no atrapó el verificador, y falsos «mal»

- c:mat-1-7 · Sonnet (producción): veredicto mal (coherencia); verdad: sin defecto.
- c:mat-2-1 · Sonnet (producción): veredicto mal (ciego); verdad: sin defecto.
- c:mat-2-6 · Sonnet (producción): veredicto mal (coherencia); verdad: sin defecto.
- c:mat-6-5 · Sonnet (producción): veredicto mal (coherencia); verdad: sin defecto.
- c:mat-8-6 · Sonnet (producción): veredicto ok; verdad: con algún error.
- c:his-1-2 · Sonnet (producción): veredicto mal (coherencia); verdad: sin defecto.
- o:len-i-4 · Sonnet (producción): veredicto ok; verdad: con algún error.
- o:ing-s-4 · Sonnet (producción): veredicto ok; verdad: con algún error.
- o:len-s-6 · Sonnet (producción): veredicto mal (ciego); verdad: sin defecto.
- o:bio-i-9 · Sonnet (producción): veredicto mal (coherencia); verdad: sin defecto.
- o:ing-i-9 · Sonnet (producción): veredicto mal (coherencia); verdad: sin defecto.
- n:nat-1-1 · Sonnet (producción): veredicto ok; verdad: con algún error.
- n:nat-1-4 · Sonnet (producción): veredicto mal (coherencia); verdad: sin defecto.
- c:his-1-5 · Haiku (variante): veredicto ok; verdad: clave mal.
- c:mat-1-5 · Haiku (variante): veredicto mal (ciego); verdad: sin defecto.
- c:mat-1-2 · Haiku (variante): veredicto mal (ciego); verdad: sin defecto.
- c:mat-1-1 · Haiku (variante): veredicto mal (ciego); verdad: sin defecto.
- c:mat-1-8 · Haiku (variante): veredicto mal (ciego); verdad: sin defecto.
- c:mat-2-1 · Haiku (variante): veredicto mal (coherencia); verdad: sin defecto.
- c:mat-1-10 · Haiku (variante): veredicto mal (ciego); verdad: sin defecto.
- c:mat-5-5 · Haiku (variante): veredicto mal (ciego); verdad: sin defecto.
- c:mat-5-6 · Haiku (variante): veredicto mal (ciego); verdad: sin defecto.
- c:mat-8-1 · Haiku (variante): veredicto mal (coherencia); verdad: sin defecto.
- o:len-i-4 · Haiku (variante): veredicto ok; verdad: con algún error.
- o:len-i-5 · Haiku (variante): veredicto ok; verdad: clave mal.
- o:bio-i-4 · Haiku (variante): veredicto ok; verdad: con algún error.
- o:his-s-1 · Haiku (variante): veredicto ok; verdad: clave mal.
- o:ing-s-4 · Haiku (variante): veredicto ok; verdad: con algún error.
- o:ing-i-9 · Haiku (variante): veredicto mal (ciego); verdad: sin defecto.
- n:qui-1-7 · Haiku (variante): veredicto mal (ciego); verdad: sin defecto.
