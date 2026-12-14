# BD14 · Contexto variado en las preguntas (2026-12-08)

Medición real contra staging, con modelos de Anthropic.

Regla probada: la orientación de la carrera entra en como máximo un tercio de las preguntas (con 10, hasta 3); el resto usa contextos cotidianos distintos entre sí y de la edad. Generación por el mismo camino que la app (`generateQuiz` en vivo + verificador de claves).

Modelos: generación claude-haiku-5-5 (esfuerzo bajo, sin respaldo) · verificador claude-sonnet-5-5 · juez de contexto claude-haiku-5-5.

### Matemática · electronica-mat

| Cuestionario | Llegaron | Usan la orientación (juez) | Usan (palabras clave) | Discrepan | Contextos distintos | Sin contexto | Claves verificadas | Rehechas | Descartadas |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 10 de 10 | 3 (tope 3) sí cumple | 4 | 1 | 6 | 3 | 10 de 10 | 0 | 0 |
| 2 | 10 de 10 | 1 (tope 3) sí cumple | 1 | 0 | 6 | 4 | 10 de 10 | 3 | 2 |

Resumen: **4 de 20** preguntas usan la orientación según el juez (5 por palabras clave); 2 de 2 cuestionarios cumplen el tope de un tercio. Contextos distintos en las 20: 11. Claves verificadas: 20 de 20.

### Física · mecatronica-fis

| Cuestionario | Llegaron | Usan la orientación (juez) | Usan (palabras clave) | Discrepan | Contextos distintos | Sin contexto | Claves verificadas | Rehechas | Descartadas |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 10 de 10 | 3 (tope 3) sí cumple | 3 | 0 | 8 | 2 | 10 de 10 | 1 | 0 |
| 2 | 10 de 10 | 2 (tope 3) sí cumple | 2 | 2 | 7 | 3 | 10 de 10 | 1 | 1 |

Resumen: **5 de 20** preguntas usan la orientación según el juez (5 por palabras clave); 2 de 2 cuestionarios cumplen el tope de un tercio. Contextos distintos en las 20: 13. Claves verificadas: 20 de 20.

## Total

- Preguntas medidas: 40. Usan la orientación (juez): 9. Palabras clave: 10.
- Costo estimado por tokens (generación, verificador y juez): US$0.2618. No se leyó de `ai_usage_log`: el script no escribe ahí.

## Preguntas que usan la orientación

- Matemática #1 (usan la orientación): «Un cable de cobre de 3 metros tiene una resistencia de 0,45 ohmios. Suponiendo que la resistencia es directame» · «Un instrumento de medición de temperatura de una cámara frigorífica responde según la función lineal $T(x) = 0» · «Observá la recta $y = f(x)$ de un sensor de presión calibrado, cuya expresión es $f(x) = 2x - 6$. Indicá cuál »
- Matemática #2 (usan la orientación): «Un técnico calibra un sensor de temperatura y obtiene la recta de ajuste $V(T) = 0{,}025\,T + 0{,}4$, donde $V»
- Física #3 (usan la orientación): «Un montacargas de un depósito eleva una carga de 500 kg una altura de 4 m en 20 s, con velocidad constante. Co» · «Una cinta transportadora de una línea automatizada eleva cajas de 12 kg a velocidad constante, desde el piso h» · «Un camión de transporte de una planta de distribución circula por una ruta recta con velocidad de 20 m/s. Al v»
- Física #1 (usan la orientación): «Una cinta transportadora de una línea automatizada mueve una caja de 40 kg a lo largo de un tramo horizontal d» · «Una grúa pequeña de un taller de reparación de bicicletas, no, mejor: una polea de un depósito de herramientas»

## Cómo leerlo

- «Usan la orientación (juez)» es la cifra que manda; las palabras clave son un contrapeso y «Discrepan» marca dónde difieren (revisar a mano).
- «Contextos distintos» es una cota por etiquetas del juez: dos escenarios casi iguales pueden contar como distintos.
- «Sin contexto» son preguntas abstractas (una cuenta sin escenario): no cuentan como contexto ni como orientación.
