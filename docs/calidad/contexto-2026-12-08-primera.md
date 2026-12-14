# BD14 · Contexto variado — primera corrida (tope calculado por lote, antes de BD14b)

Medición real contra staging, con modelos de Anthropic.

Regla probada: la orientación de la carrera entra en como máximo un tercio de las preguntas (con 10, hasta 3); el resto usa contextos cotidianos distintos entre sí y de la edad. Generación por el mismo camino que la app (`generateQuiz` en vivo + verificador de claves).

Modelos: generación claude-haiku-5-5 (esfuerzo bajo, sin respaldo) · verificador claude-sonnet-5-5 · juez de contexto claude-haiku-5-5.

### Matemática · electronica-mat

| Cuestionario | Llegaron | Usan la orientación (juez) | Usan (palabras clave) | Discrepan | Contextos distintos | Sin contexto | Claves verificadas | Rehechas | Descartadas |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 10 de 10 | 1 (tope 3) sí cumple | 1 | 0 | 7 | 3 | 10 de 10 | 3 | 1 |
| 2 | 10 de 10 | 1 (tope 3) sí cumple | 2 | 1 | 5 | 5 | 10 de 10 | 2 | 1 |
| 3 | 10 de 10 | 3 (tope 3) sí cumple | 4 | 1 | 7 | 3 | 10 de 10 | 2 | 0 |

Resumen: **5 de 30** preguntas usan la orientación según el juez (7 por palabras clave); 3 de 3 cuestionarios cumplen el tope de un tercio. Contextos distintos en las 30: 17. Claves verificadas: 30 de 30.

### Física · mecatronica-fis

| Cuestionario | Llegaron | Usan la orientación (juez) | Usan (palabras clave) | Discrepan | Contextos distintos | Sin contexto | Claves verificadas | Rehechas | Descartadas |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 10 de 10 | 5 (tope 3) NO cumple | 6 | 1 | 6 | 3 | 10 de 10 | 2 | 0 |
| 2 | 10 de 10 | 5 (tope 3) NO cumple | 5 | 0 | 7 | 3 | 10 de 10 | 0 | 0 |
| 3 | 10 de 10 | 4 (tope 3) NO cumple | 3 | 1 | 8 | 2 | 10 de 10 | 0 | 0 |

Resumen: **14 de 30** preguntas usan la orientación según el juez (14 por palabras clave); 0 de 3 cuestionarios cumplen el tope de un tercio. Contextos distintos en las 30: 20. Claves verificadas: 30 de 30.

## Total

- Preguntas medidas: 60. Usan la orientación (juez): 19. Palabras clave: 21.
- Costo estimado por tokens (generación, verificador y juez): US$0.3866. No se leyó de `ai_usage_log`: el script no escribe ahí.

## Preguntas que usan la orientación

- Matemática #1 (usan la orientación): «Un equipo de medición de temperatura de un horno industrial se calibra con la recta $T(v)=a\,v+b$, donde $v$ e»
- Matemática #2 (usan la orientación): «En la calibración de un sensor de temperatura, la tensión de salida en volts está dada por $V(T) = 0{}0125\,T »
- Matemática #3 (usan la orientación): «Un sensor de temperatura se calibra mediante la recta $T(V) = 0{,}025\,V - 0{,}40$, donde $V$ es la tensión de» · «Una resistencia de película de carbón tiene una tolerancia de $\pm 5\%$ sobre su valor nominal. Si el valor me» · «En el taller de una cooperativa de servicios, un técnico arma un circuito de dos resistencias en serie y calcu»
- Física #1 (usan la orientación): «Una cinta transportadora de una línea automatizada eleva cajas de 12 kg desde el suelo hasta una altura de 2,5» · «Una cinta transportadora de una línea automatizada mueve una caja de 12 kg sobre una superficie horizontal sin» · «Un tren de traslado interno de una planta industrial parte del reposo y acelera de manera uniforme a 0,75 m/s²» · «En una línea automatizada, un brazo robótico desplaza una pieza de 4 kg a lo largo de una guía horizontal, de » · «Un carro de una línea de embalaje automatizada se desplaza sobre una vía recta a 3,2 m/s y, al llegar a una zo»
- Física #2 (usan la orientación): «Una cinta transportadora de una línea automatizada eleva cajas de 12 kg desde una altura inicial hasta una alt» · «Un motor eleva un bloque de 40 kg una altura de 6 m en 8 s, con velocidad constante. Tomando $g = 9{,}8\ \text» · «Un carrito de una línea de transporte de piezas en una planta automatizada, de masa $m = 340\ \text{kg}$, es e» · «Un motor de un carro de un alimentador de una línea automatizada se mueve a $1{,}8\ \text{m/s}$ y recibe una a» · «Un cajón de herramientas se desliza sobre una cinta transportadora de una línea automatizada y parte del repos»
- Física #3 (usan la orientación): «Un montacargas de un depósito eleva horizontalmente, sobre una superficie lisa, una caja de 240 kg tirando de » · «Un tren de traslado interno de una planta industrial parte del reposo y se mueve con aceleración constante de » · «Un carrito de una línea de transporte interno que se mueve a $3{,}6 \, m/s$ desacelera de manera uniforme hast» · «En una línea automatizada, el motor de una cinta transportadora ejerce sobre una caja una fuerza constante de »

## Cómo leerlo

- «Usan la orientación (juez)» es la cifra que manda; las palabras clave son un contrapeso y «Discrepan» marca dónde difieren (revisar a mano).
- «Contextos distintos» es una cota por etiquetas del juez: dos escenarios casi iguales pueden contar como distintos.
- «Sin contexto» son preguntas abstractas (una cuenta sin escenario): no cuentan como contexto ni como orientación.
