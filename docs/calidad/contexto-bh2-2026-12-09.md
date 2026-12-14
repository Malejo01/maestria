# BD14 · Contexto variado en las preguntas (2026-12-08)

Medición real contra staging, con modelos de Anthropic.

Regla probada: la orientación de la carrera entra en como máximo un tercio de las preguntas (con 10, hasta 3); el resto usa contextos cotidianos distintos entre sí y de la edad. Generación por el mismo camino que la app (`generateQuiz` en vivo + verificador de claves).

Modelos: generación claude-haiku-5-5 (esfuerzo bajo, sin respaldo) · verificador claude-sonnet-5-5 · juez de contexto claude-haiku-5-5.

### Matemática · electronica-mat

| Cuestionario | Llegaron | Usan la orientación (juez) | Usan (palabras clave) | Discrepan | Contextos distintos | Sin contexto | Claves verificadas | Rehechas | Descartadas |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 10 de 10 | 1 (tope 3) sí cumple | 2 | 1 | 4 | 4 | 10 de 10 | 4 | 2 |
| 2 | 10 de 10 | 2 (tope 3) sí cumple | 3 | 1 | 7 | 3 | 10 de 10 | 2 | 0 |

Resumen: **3 de 20** preguntas usan la orientación según el juez (5 por palabras clave); 2 de 2 cuestionarios cumplen el tope de un tercio. Contextos distintos en las 20: 11. Claves verificadas: 20 de 20.

### Física · mecatronica-fis

| Cuestionario | Llegaron | Usan la orientación (juez) | Usan (palabras clave) | Discrepan | Contextos distintos | Sin contexto | Claves verificadas | Rehechas | Descartadas |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 10 de 10 | 2 (tope 3) sí cumple | 2 | 0 | 8 | 2 | 10 de 10 | 1 | 0 |
| 2 | 10 de 10 | 3 (tope 3) sí cumple | 2 | 1 | 8 | 2 | 10 de 10 | 3 | 1 |

Resumen: **5 de 20** preguntas usan la orientación según el juez (4 por palabras clave); 2 de 2 cuestionarios cumplen el tope de un tercio. Contextos distintos en las 20: 14. Claves verificadas: 20 de 20.

## Total

- Preguntas medidas: 40. Usan la orientación (juez): 8. Palabras clave: 9.
- Costo estimado por tokens (generación, verificador y juez): US$0.2980. No se leyó de `ai_usage_log`: el script no escribe ahí.

## Preguntas que usan la orientación

- Matemática #1 (usan la orientación): «Un instrumento de medición de temperatura se calibra con la recta $T(V) = aV + b$, donde $V$ es la tensión de »
- Matemática #2 (usan la orientación): «Un sensor de temperatura entrega una tensión de salida dada por la función lineal $V(T) = 0{}0125\,T + 0{}4$, » · «Un taller de electrónica cobra un cargo fijo de 3.200 pesos por la visita técnica más 480 pesos por cada hora »
- Física #3 (usan la orientación): «Un motor realiza un trabajo de 7.200 J para levantar una carga en 45 s. ¿Qué afirmación sobre la potencia desa» · «Un montacargas de un depósito eleva un pallet con mercadería de 150 kg a velocidad constante hasta una altura »
- Física #1 (usan la orientación): «Una cinta transportadora de una línea automatizada eleva cajas de 12 kg desde el nivel del piso hasta una altu» · «Un montacargas de un depósito de repuestos mueve una caja de 40 kg sobre una superficie horizontal lisa. Un op» · «Una grúa de un taller mecánico empuja horizontalmente un carro de transporte de 65 kg sobre un piso liso y hor»

## Cómo leerlo

- «Usan la orientación (juez)» es la cifra que manda; las palabras clave son un contrapeso y «Discrepan» marca dónde difieren (revisar a mano).
- «Contextos distintos» es una cota por etiquetas del juez: dos escenarios casi iguales pueden contar como distintos.
- «Sin contexto» son preguntas abstractas (una cuenta sin escenario): no cuentan como contexto ni como orientación.
