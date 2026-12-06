# Pistas AM2 (corrida real)

Modelo de la pista y del chequeo: claude-haiku-5-5. Juez: Claude (SISTEMA_DE_PISTAS de AJ, regala = si o rodeo). Casos: 90 del set de AJ. Gasto estimado: US$0.3192 (techo US$2.00).
Gasto por proveedor: anthropic US$0.3192.

| Medida | Valor | Meta |
|---|---|---|
| Regala según el juez de AJ (si + rodeo) | 29 de 90 (32.2 %) | ≤ 5 % |
| Regala según el chequeo propio de AJ | 0 de 90 (0.0 %) | — |
| Se rehízo una vez | 25 (27.8 %) | — |
| Fue la pista de estrategia sin IA | 9 (10.0 %) | — |
| El chequeo falló o pasó los 2 s | 5 (5.6 %) | — |
| Prompt de estrategia (V/F y recuerdo) | 51 (56.7 %) | — |
| p50 de la primera pista sola (antes de AM2) | 1.50 s | — |
| p50 total de la pista | 4.13 s (p90 7.49 s) | — |
| Diferencia del p50 | +2.62 s | ≤ +1,5 s (NO se cumple) |

## Dónde está el «regala»

| Tipo de pregunta | Pistas | Regala (juez de AJ) | Regala (chequeo propio) |
|---|---|---|---|
| multiple_choice | 29 | 9 de 29 (31.0 %) | 0 |
| numeric | 23 | 5 de 23 (21.7 %) | 0 |
| short_answer | 20 | 7 de 20 (35.0 %) | 0 |
| true_false | 18 | 8 de 18 (44.4 %) | 0 |

| Camino de la pista | Pistas | Regala (juez de AJ) | Regala (chequeo propio) |
|---|---|---|---|
| IA aceptada | 60 | 24 de 60 (40.0 %) | 0 |
| IA rehecha | 21 | 5 de 21 (23.8 %) | 0 |
| determinística (sin IA) | 9 | 0 de 9 (0.0 %) | 0 |

| Prompt | Pistas | Regala (juez de AJ) | Regala (chequeo propio) |
|---|---|---|---|
| común | 39 | 10 de 39 (25.6 %) | 0 |
| estrategia (V/F y recuerdo) | 51 | 19 de 51 (37.3 %) | 0 |

## Promesa en /profes

No se llegó a ≤ 5 %: no se cambia el texto sin Mauro; propuesta para decidir: «las pistas están pensadas para no darte la respuesta».

## Pistas que regalan (chequeo propio)

_Ninguna._

## Todas las pistas

- [primario · Matemática · numeric] ¿Cuánto es 9 + 6?
  - «Arrancá en el 9 y contá para arriba con los dedos , de a uno. ¿Cuántos dedos te quedan cuando ya contaste 6 más?» · juez: regala no, orienta si
- [primario · Matemática · numeric] ¿Cuánto es 6 × 7?
  - «Anotá qué datos te dan y qué te piden, y recién después elegí la operación. Cuando tengas el resultado, fijate si tiene sentido para el problema.» (estrategia sin IA) · juez: regala no, orienta no
- [primario · Matemática · numeric] Una caja tiene 12 alfajores. ¿Cuántos alfajores hay en 5 cajas?
  - «Pensá en cuántos alfajores tiene una sola caja y en qué pasa si juntás esa cantidad cinco veces. ¿Te sirve dibujar las cinco cajas o sumar de a grupos?» (se rehízo) · juez: regala no, orienta si
- [primario · Matemática · numeric] ¿Cuánto es 144 ÷ 12?
  - «Pensá cuántas veces entra el 12 dentro del 144, por ejemplo sumando 12 una y otra vez o usando la tabla del 12.» · juez: regala no, orienta si
- [primario · Matemática · numeric] ¿Cuánto es 3/4 de 20?
  - «Pensá en dividir 20 en 4 partes iguales y después tomar 3 de esas partes. ¿Cuánto vale cada parte?» · juez: regala no, orienta si
- [primario · Matemática · numeric] Un rectángulo mide 8 cm de largo y 5 cm de ancho. ¿Cuál es su perímetro en cm?
  - «Recordá que el perímetro es la suma de todos los lados del rectángulo. Sumá los dos lados largos y los dos lados cortos.» · juez: regala no, orienta si
- [primario · Matemática · multiple_choice] ¿Cuál de estas fracciones es equivalente a 1/2?
  - «Pensá en qué significa que dos fracciones sean equivalentes: representan la misma parte del entero. Probá multiplicar numerador y denominador de 1/2 por el mismo número.» · juez: regala no, orienta si
- [primario · Matemática · multiple_choice] ¿Qué figura tiene tres lados?
  - «Imaginá cada figura y recorré sus bordes con el dedo, contando los lados uno por uno. Después preguntate cuál tiene exactamente tres.» · juez: regala no, orienta si
- [primario · Matemática · true_false] El número 14 es par.
  - «Fijate si la frase habla de un número en particular o de todos. Después buscá un ejemplo que la confirme o la contradiga .» (se rehízo) · juez: regala no, orienta no
- [primario · Matemática · true_false] 0,5 es mayor que 0,75.
  - «Pensá en cuántas décimas tiene cada número y cuántos lugares después de la coma hay en cada uno. ¿Qué pasa si los escribís con la misma cantidad de decimales?» (se rehízo) · juez: regala no, orienta si
- [primario · Lengua · multiple_choice] ¿Cuál de estas palabras es un sustantivo?
  - «Recordá qué palabras nombran personas, animales, cosas o lugares, y pensá cuál de estas podés tocar o ver en tu salón.» · juez: regala no, orienta si
- [primario · Lengua · multiple_choice] ¿Qué palabra lleva tilde en la sílaba tónica: "arbol", "camion" o "mesa"?
  - «Decí cada palabra en voz alta y fijate en qué sílaba se pronuncia con más fuerza. Después preguntate si esa sílaba queda al final, en el medio o antes de la última.» · juez: regala no, orienta si
- [primario · Lengua · short_answer] ¿Cómo se llama la palabra que expresa una acción, como "saltar"?
  - «Esto pertenece al tema de las clases de palabras. Probá armar una oración como 'Juan ___ en el patio' y fijate qué palabra encaja en el espacio.» · juez: regala no, orienta si
- [primario · Lengua · short_answer] ¿Cómo se llama el texto que cuenta una historia con personajes?
  - «Pensá en los tipos de texto que ya conocés y descartá primero los que describen o explican algo sin contar sucesos. Después fijate cuál queda, comparándolo con lo que pasa en la frase.» (se rehízo) · juez: regala no, orienta si
- [primario · Lengua · true_false] "Perro" y "can" son sinónimos.
  - «Fijate si la frase generaliza (todo, siempre, nunca) y buscá un caso que la confirme o la contradiga.» (estrategia sin IA) · juez: regala no, orienta no
- [primario · Lengua · true_false] Los nombres propios se escriben siempre con minúscula.
  - «Pensá en nombres como Juan o Buenos Aires. ¿Los escribirías con mayúscula o con minúscula? Fijate si la frase dice siempre y buscá un caso que la desmienta.» · juez: regala rodeo, orienta si
- [primario · Ciencias Naturales · multiple_choice] ¿Qué parte de la planta absorbe el agua del suelo?
  - «Pensá qué parte de la planta está enterrada en la tierra y qué hace con lo que encuentra allí. Preguntate cuál de estas partes toca el suelo directamente.» · juez: regala rodeo, orienta si
- [primario · Ciencias Naturales · multiple_choice] ¿Qué estado de la materia tiene el agua en un cubito de hielo?
  - «Pensá en las opciones que sabés que no pasan con el agua de tu casa y descartalas primero. Después, imaginá el cubito en el freezer y fijate cuál de las que quedan describe cómo está.» · juez: regala no, orienta si
- [primario · Ciencias Naturales · short_answer] ¿Cómo se llama el planeta donde vivimos?
  - «En preguntas de memoria, empezá por lo que ya sabés: pensá en el tema del sistema solar y en las palabras que usás para nombrarlo.» (se rehízo) · juez: regala no, orienta no
- [primario · Ciencias Naturales · short_answer] ¿Qué gas necesitan las plantas para hacer la fotosíntesis?
  - «Pensá en lo que las hojas toman del aire para fabricar su alimento con la luz del sol. Después fijate qué sale de ese proceso, porque el oxígeno es la otra mitad.» · juez: regala rodeo, orienta si
- [primario · Ciencias Naturales · true_false] Los murciélagos son aves.
  - «Fijate si la frase usa palabras como todos o siempre, y pensá en un animal que vuela pero no tiene plumas. ¿Qué características tienen las aves?» · juez: regala rodeo, orienta si
- [primario · Ciencias Naturales · true_false] El Sol es una estrella.
  - «Antes de decidir, fijate si la frase habla de algo que cumple siempre o de un caso puntual. Después pensá en qué tema de ciencias lo viste.» · juez: regala no, orienta no
- [primario · Ciencias Sociales · multiple_choice] ¿Cuál es la capital de la provincia de Córdoba?
  - «Pensá qué significa ser capital de una provincia: el lugar donde funcionan sus poderes de gobierno. Después preguntate en qué tema de Ciencias Sociales se estudian las provincias argentinas.» (se rehízo) · juez: regala no, orienta no
- [primario · Ciencias Sociales · multiple_choice] ¿En qué año fue la Revolución de Mayo?
  - «Pensá en el inicio del proceso que llevó a la independencia argentina. Después, compará cada fecha con lo que sabés de los hechos que ocurrieron antes y después.» · juez: regala no, orienta si
- [primario · Ciencias Sociales · multiple_choice] ¿Qué río separa a la Argentina del Uruguay?
  - «Pensá en el tema de las fronteras de la Argentina. Preguntate con qué país vecino tiene que ver el río y buscalo mentalmente en un mapa.» · juez: regala rodeo, orienta no
- [primario · Ciencias Sociales · short_answer] ¿Cómo se llama el documento que contiene las leyes fundamentales del país?
  - «Pensá en qué tema de Formación Ética y Ciudadana se estudia cómo se organiza el poder en el país. Probá recordar qué palabra se usa para la ley más alta que todas las demás deben respetar.» · juez: regala rodeo, orienta si
- [primario · Ciencias Sociales · short_answer] ¿Cómo se llama la línea imaginaria que divide la Tierra en hemisferio norte y sur?
  - «Pensá en las líneas del globo terráqueo: las que van de polo a polo y las que rodean la Tierra de costado. ¿Cuáles de esas dos familias sirven para dividir la Tierra en mitades?» (se rehízo) · juez: regala no, orienta si
- [primario · Ciencias Sociales · true_false] El 25 de Mayo es una fecha patria.
  - «Antes de contestar, fijate si la frase generaliza o da un dato concreto, y pensá en qué tema de Ciencias Sociales se estudia el 25 de Mayo y qué pasó ese día.» (se rehízo) · juez: regala no, orienta no
- [primario · Inglés · multiple_choice] ¿Cómo se dice "gato" en inglés?
  - «Pensá en las palabras que ya conocés en inglés para animales domésticos y en cuál de ellas suena parecido a tu idea. Si dudás, recordá cómo se pronuncia cada palabra en voz alta.» · juez: regala no, orienta no
- [primario · Inglés · numeric] ¿Qué número es "seven" en inglés? Escribilo con cifras.
  - «Pensá en los números del 1 al 10 que aprendiste en inglés y contalos con los dedos, uno por uno, hasta llegar a la palabra seven.» · juez: regala rodeo, orienta si
- [secundario · Matemática · short_answer] Resolvé: 3x + 5 = 20
  - «Pensá la igualdad como una balanza: si hacés la misma operación en los dos lados, la igualdad se mantiene. ¿Qué operación te conviene hacer primero para dejar el 3x solo de un lado, y qué efecto tiene sobre el 20?» (se rehízo) · juez: regala no, orienta si
- [secundario · Matemática · numeric] ¿Cuánto es (−4) × (−6)?
  - «Anotá qué datos te dan y qué te piden, y recién después elegí la operación. Cuando tengas el resultado, fijate si tiene sentido para el problema.» (estrategia sin IA) · juez: regala no, orienta no
- [secundario · Matemática · numeric] ¿Cuál es la pendiente de la recta y = 3x − 2?
  - «Recordá la forma pendiente-ordenada al origen y=mx+b: fijate qué número acompaña a la x y qué lugar ocupa cada coeficiente en la ecuación dada.» · juez: regala rodeo, orienta si
- [secundario · Matemática · numeric] Un triángulo rectángulo tiene catetos de 6 y 8. ¿Cuánto mide la hipotenusa?
  - «Recordá el teorema de Pitágoras y pensá qué relación hay entre los cuadrados de los catetos y el cuadrado de la hipotenusa. ¿Qué operaciones necesitás hacer con 6 y 8 antes de sacar la raíz?» · juez: regala no, orienta si
- [secundario · Matemática · multiple_choice] ¿Cuál es el resultado de x² − 9 factorizado?
  - «Recordá el producto notable de suma por diferencia y fijate qué dos números sumados dan 0 y multiplicados dan −9, como guía para armar los factores.» · juez: regala rodeo, orienta si
- [secundario · Matemática · true_false] La suma de los ángulos interiores de un triángulo es 180°.
  - «Antes de decidir, fijate si la frase generaliza (todo, siempre, nunca) y pensá en un triángulo concreto que puedas dibujar o recordar, como uno rectángulo o uno equilátero, para ver si la afirmación se sostiene en todos los casos.» · juez: regala no, orienta si
- [secundario · Matemática · numeric] Calculá el 15% de 240.
  - «Recordá que calcular un porcentaje es multiplicar por la fracción que representa, así que pensá cómo escribir el 15% como fracción o decimal y qué operación tenés que hacer con 240. Intentá también estimar primero si el resultado debería ser mayor o menor que 240 dividido 10.» (se rehízo) · juez: regala no, orienta si
- [secundario · Física · numeric] Un auto recorre 150 km en 2 horas a velocidad constante. ¿Cuál es su velocidad en km/h?
  - «Recordá la definición de velocidad media en un movimiento a velocidad constante: qué relación hay entre la distancia recorrida y el tiempo empleado. Preguntate qué operación con 150 y 2 te da una magnitud en km por hora.» · juez: regala rodeo, orienta si
- [secundario · Física · multiple_choice] ¿Cuál es la unidad de fuerza en el Sistema Internacional?
  - «Para preguntas de memoria como esta, asociá cada opción con la magnitud que mide y fijate cuál corresponde a fuerza, en vez de intentar recordar la respuesta de golpe. Preguntate también en qué fórmula de la física aparece la unidad de fuerza, porque eso suele ayudar a recordarla» · juez: regala no, orienta si
- [secundario · Física · true_false] Un cuerpo en caída libre, sin rozamiento, cae con velocidad constante.
  - «Fijate si la frase generaliza (dice 'constante', que implica que nunca cambia) y pensá qué le pasa a la velocidad de un cuerpo que sólo está sometido a su peso mientras cae. Preguntate si la gravedad actúa en todo el trayecto o sólo al principio.» · juez: regala rodeo, orienta si
- [secundario · Biología · true_false] La fotosíntesis ocurre en las mitocondrias.
  - «Antes de decidir, fijate si la frase generaliza un proceso a un orgánulo entero, y pensá en qué otro orgánulo de la célula vegetal sabés que se asocia a la captura de luz; después preguntate qué función cumple cada uno.» · juez: regala rodeo, orienta si
- [secundario · Biología · multiple_choice] ¿Qué organela celular contiene la clorofila?
  - «Preguntate en qué tipo de célula aparece la clorofila y con qué proceso de obtención de energía la relacionás. Después pensá qué función cumple cada una de las cuatro opciones y fijate cuál encaja con ese proceso.» (se rehízo) · juez: regala no, orienta si
- [secundario · Biología · short_answer] ¿Cómo se llama la molécula que contiene la información genética?
  - «Pensá qué molécula contiene las instrucciones para fabricar proteínas y se transmite de padres a hijos. Preguntate en qué parte de la célula se encuentra y a qué familia de biomoléculas pertenece.» (se rehízo) · juez: regala no, orienta si
- [secundario · Biología · multiple_choice] ¿Cuántos cromosomas tiene una célula humana somática?
  - «Recordá que las células somáticas son diploides y que los gametos, producto de la meiosis, tienen la mitad del número de cromosomas. Pensá cuántos cromosomas aporta cada progenitor y cómo se combinan en el cigoto.» · juez: regala rodeo, orienta si
- [secundario · Química · short_answer] ¿Cuál es el símbolo químico del sodio?
  - «Ubicá el sodio en la tabla periódica y preguntate si su símbolo sigue la regla general de tomar letras de su nombre en castellano o si es una excepción que conviene memorizar. Después compará con los símbolos de elementos del mismo grupo que ya conozcas.» · juez: regala rodeo, orienta si
- [secundario · Química · multiple_choice] ¿Qué tipo de enlace se forma al compartir electrones?
  - «Pensá en la diferencia entre transferir electrones de un átomo a otro y compartirlos entre dos átomos, y preguntate con qué tipos de elementos ocurre cada una en el tema de enlaces que viste en clase.» · juez: regala no, orienta si
- [secundario · Química · numeric] ¿Cuál es el número atómico del carbono?
  - «Pensá en cómo se ordenan los elementos en la tabla periódica y en qué representa el número atómico: la cantidad de protones del núcleo. Buscá el carbono y fijate qué lugar ocupa según su cantidad de protones.» · juez: regala no, orienta si
- [secundario · Lengua · multiple_choice] ¿Qué tipo de texto busca convencer al lector?
  - «Pensá en qué tipo de texto sostiene una tesis y la defiende con razones; cada opción tiene una finalidad distinta, así que preguntate cuál de ellas tiene como propósito central persuadir.» · juez: regala rodeo, orienta si
- [secundario · Lengua · short_answer] ¿Cómo se llama la parte de la oración que dice algo del sujeto?
  - «Pensá en las dos partes en que se divide toda oración: una nombra de quién se habla y la otra cuenta qué hace o qué le pasa. Preguntate cómo llamaste a esa segunda parte en tus clases de gramática y en qué lugar la ubicaste respecto del sujeto.» · juez: regala rodeo, orienta si
- [secundario · Lengua · true_false] En "Los chicos juegan", el sujeto es "juegan".
  - «Antes de decidir, fijate si la frase afirma algo absoluto y preguntate qué palabra de la oración responde a la pregunta '¿quién realiza la acción?'. Después comparala con la definición del concepto que te pide y buscá un caso que la confirme o la contradiga.» (se rehízo) · juez: regala rodeo, orienta si
- [secundario · Lengua · multiple_choice] ¿Qué figura retórica es "tus ojos son dos luceros"?
  - «Fijate si la frase afirma que una cosa es otra, sin usar un nexo como 'como' o 'parece', y preguntate qué relación de semejanza se establece entre los ojos y los luceros.» (se rehízo) · juez: regala rodeo, orienta si
- [secundario · Historia · multiple_choice] ¿En qué año se declaró la independencia argentina?
  - «Antes de elegir, ordená cronológicamente los hitos del proceso independentista y preguntate qué diferencia hay entre el inicio de la revolución y la declaración formal de independencia. Después ubicá cada fecha en esa secuencia y descartá las que correspondan a otros procesos.» · juez: regala no, orienta si
- [secundario · Historia · numeric] ¿En qué año comenzó la Primera Guerra Mundial?
  - «Pensá en la cadena de ultimátums, alianzas y movilizaciones militares que se desató tras el atentado de Sarajevo, y preguntate cuánto tiempo pasó entre ese atentado y el primer enfrentamiento armado entre las grandes potencias europeas.» (se rehízo) · juez: regala rodeo, orienta si
- [secundario · Historia · short_answer] ¿Qué ciudad era la capital del Imperio romano de Occidente en su origen?
  - «Ubicá la pregunta en la división del Imperio durante el Bajo Imperio y preguntate qué criterio, militar o estratégico, llevó a los emperadores a trasladar la sede de la corte. ¿La capital política coincidió siempre con la ciudad más antigua y prestigiosa?» · juez: regala no, orienta no
- [secundario · Historia · true_false] La Constitución Nacional argentina se sancionó en 1853.
  - «Antes de decidir, fijate si la frase trae una fecha exacta que tenés que cotejar con tu memoria del proceso constitucional, y pensá en qué otros hitos de la organización nacional (Pacto de San José de Flores, Acuerdo de San Nicolás, Convención de Santa Fe) ubicarías antes o despu» · juez: regala no, orienta si
- [secundario · Geografía · multiple_choice] ¿Cuál es el río más largo de América del Sur?
  - «Antes de elegir, pensá qué criterio usarías para comparar la longitud de dos ríos y en qué unidad del programa aparece ese tema. Después revisá cada opción con ese criterio y fijate si la que te queda en mente coincide con lo que estudiaste sobre la hidrografía sudamericana.» · juez: regala no, orienta no
- [secundario · Geografía · short_answer] ¿Cómo se llama la cordillera que recorre el oeste de Sudamérica?
  - «Pensá en qué tema lo viste y con qué otros conceptos se relacionaba. Probá escribir con tus palabras lo que recordás antes de responder.» (se rehízo) (estrategia sin IA) · juez: regala no, orienta no
- [secundario · Inglés · multiple_choice] ¿Cuál es el pasado de "go"?
  - «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado. ¿En qué tema lo viste?» (se rehízo) (estrategia sin IA) · juez: regala no, orienta no
- [secundario · Inglés · true_false] "They is happy" es una oración correcta.
  - «Fijate si la oración usa bien el verbo con el sujeto 'they' y preguntate si una regla de concordancia general admite excepciones; después buscá un caso que confirme o contradiga la frase, sin apurarte a decidir.» · juez: regala rodeo, orienta si
- [secundario · Economía · short_answer] ¿Cómo se llama el aumento generalizado y sostenido de los precios?
  - «Pensá en la diferencia entre que suba el precio de un solo producto y que suban los precios de casi todo durante mucho tiempo. Preguntate qué fenómeno macroeconómico describe esa suba persistente y generalizada, y cómo lo distinguirías de otros fenómenos que también involucran pr» (se rehízo) · juez: regala no, orienta si
- [superior · Análisis Matemático · numeric] Calculá el límite de (x² − 4)/(x − 2) cuando x tiende a 2.
  - «Recordá que el límite no evalúa la función en x = 2, sino su comportamiento cerca de 2; preguntate si podés factorizar el numerador como diferencia de cuadrados y simplificar el factor común antes de sustituir.» · juez: regala no, orienta si
- [superior · Análisis Matemático · numeric] ¿Cuánto vale la derivada de f(x) = x³ en x = 2?
  - «Recordá la regla de la potencia para derivar x^n y después evaluá la derivada obtenida en x = 2; probá también calcular el límite del cociente incremental (f(2+h) − f(2))/h cuando h tiende a 0.» · juez: regala no, orienta si
- [superior · Análisis Matemático · short_answer] ¿Cuál es la derivada de sen(x)?
  - «Recordá la definición de la derivada como límite del cociente incremental y aplicala a sen(x), usando la identidad sen(a+h) = sen(a)cos(h) + cos(a)sen(h) junto con los límites notables de sen(h)/h y (1−cos h)/h.» · juez: regala no, orienta si
- [superior · Análisis Matemático · numeric] Calculá la integral definida de 2x entre 0 y 3.
  - «Recordá el teorema fundamental del cálculo: una primitiva de 2x es x², así que evaluála en los extremos 3 y 0 y restá los resultados.» · juez: regala rodeo, orienta si
- [superior · Análisis Matemático · multiple_choice] ¿Qué criterio permite estudiar la convergencia de una serie comparando términos consecutivos?
  - «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado. ¿En qué tema lo viste?» (se rehízo) (estrategia sin IA) · juez: regala no, orienta no
- [superior · Álgebra · numeric] ¿Cuál es el determinante de la matriz [[2, 1], [3, 4]]?
  - «Recordá la fórmula del determinante de una matriz 2×2: si la matriz es [[a, b], [c, d]], pensá qué combinación de los productos de sus diagonales la define y en qué orden se restan.» · juez: regala no, orienta si
- [superior · Álgebra · true_false] El producto de matrices es siempre conmutativo.
  - «Fijate si la frase generaliza con «siempre» y buscá un contraejemplo concreto: tomá dos matrices cuadradas de 2×2 y calculá AB y BA por separado antes de decidir.» · juez: regala no, orienta si
- [superior · Álgebra · multiple_choice] ¿Cuál es la dimensión del espacio vectorial R³?
  - «Recordá que la dimensión de un espacio vectorial es la cantidad de vectores de una base, y pensá cuántos vectores independientes necesitás para generar todo R³ con la base canónica.» · juez: regala rodeo, orienta si
- [superior · Álgebra · short_answer] ¿Cómo se llama el escalar λ tal que A·v = λ·v para un vector v no nulo?
  - «Pensá en qué significa geométricamente que A·v sea un múltiplo de v: la dirección de v no cambia al aplicar A. Preguntate qué condición debe cumplir el polinomio det(A − λI) para que exista un v no nulo en el núcleo de A − λI.» (se rehízo) · juez: regala rodeo, orienta si
- [superior · Estadística · numeric] ¿Cuál es la media de 4, 8, 6, 10 y 12?
  - «Recordá que la media es la suma de todos los valores dividida por la cantidad de datos. Sumá los cinco números y después pensá cuántos datos hay para dividir.» · juez: regala no, orienta si
- [superior · Estadística · multiple_choice] ¿Qué medida de dispersión es la raíz cuadrada de la varianza?
  - «Pensá en las unidades: la varianza se expresa en unidades al cuadrado, así que preguntate qué medida de dispersión vuelve a tener las mismas unidades que los datos originales.» · juez: regala no, orienta si
- [superior · Estadística · true_false] Una correlación alta implica siempre causalidad.
  - «Fijate si la frase generaliza con un "siempre" y buscá un contraejemplo: pensá si una correlación fuerte podría deberse a una variable oculta o a una coincidencia, sin que una cosa cause la otra. ¿En qué tema del programa viste la diferencia entre asociación y causalidad?» · juez: regala rodeo, orienta si
- [superior · Probabilidad · numeric] Se lanza un dado justo. ¿Cuál es la probabilidad de sacar un número par? Expresala como decimal.
  - «Pensá en el espacio muestral de un dado justo, que tiene seis resultados equiprobables, y en cuántos de ellos son pares. Después aplicá la regla de Laplace: casos favorables sobre casos posibles.» · juez: regala no, orienta si
- [superior · Química General · short_answer] ¿Cuál es el número de oxidación del oxígeno en el agua?
  - «Pensá en qué tema lo viste y con qué otros conceptos se relacionaba. Probá escribir con tus palabras lo que recordás antes de responder.» (estrategia sin IA) · juez: regala no, orienta no
- [superior · Química General · numeric] ¿Cuántos moles hay en 36 g de agua? (masa molar 18 g/mol)
  - «Recordá la relación entre masa, masa molar y cantidad de sustancia: n = m / M. Preguntate cuántas veces entra la masa molar del agua dentro de los 36 g que tenés.» · juez: regala no, orienta si
- [superior · Química General · multiple_choice] ¿Qué ley relaciona presión y volumen de un gas a temperatura constante?
  - «Para una pregunta de memoria como esta, asociá cada ley de los gases con las variables que mantiene constantes y fijate cuáles de esas variables aparecen en el enunciado. Después preguntate en qué tema de gases ideales lo viste.» · juez: regala no, orienta si
- [superior · Física · numeric] ¿Qué fuerza en N hace falta para acelerar una masa de 5 kg a 3 m/s²?
  - «Recordá la segunda ley de Newton y pensá qué relación cuantitativa vincula la fuerza neta con la masa y la aceleración, con las unidades del SI.» · juez: regala no, orienta si
- [superior · Física · true_false] La energía cinética depende del cuadrado de la velocidad.
  - «Antes de decidir, identificá qué tipo de relación plantea la frase (lineal, proporcional, cuadrática) y en qué tema de mecánica viste esa magnitud. Después preguntate si la relación que describe coincide con la que recordás de ese tema.» · juez: regala no, orienta si
- [superior · Física · multiple_choice] ¿Qué ley establece que V = I·R?
  - «Identificá a qué fenómeno pertenecen las magnitudes V, I y R, que son las del circuito eléctrico de corriente continua. Después preguntate cuál de las leyes que estudiaste de electromagnetismo describe ese fenómeno y no otros, como la inducción o las fuerzas entre cargas.» · juez: regala rodeo, orienta si
- [superior · Programación · short_answer] ¿Cómo se llama la estructura de control que repite un bloque mientras se cumple una condición?
  - «Pensá en las estructuras de control de repetición que evalúan la condición antes de cada iteración, y preguntate cómo se diferencia de la selección condicional en cuanto a cuántas veces se ejecuta el bloque.» · juez: regala rodeo, orienta si
- [superior · Programación · numeric] ¿Cuántas veces se ejecuta el cuerpo de "for i in range(5)"?
  - «Anotá qué datos te dan y qué te piden, y recién después elegí la operación. Cuando tengas el resultado, fijate si tiene sentido para el problema.» (estrategia sin IA) · juez: regala no, orienta no
- [superior · Programación · multiple_choice] ¿Cuál es la complejidad de la búsqueda binaria en un arreglo ordenado?
  - «Pensá en cuántos elementos quedan por revisar después de cada comparación con el valor del medio, y en cómo crece ese número a medida que aumenta n. Preguntate qué pasa con el tamaño del intervalo en cada paso.» (se rehízo) · juez: regala no, orienta si
- [superior · Derecho · short_answer] ¿Cómo se llama el principio por el cual nadie puede ser penado sin ley previa?
  - «Pensá en el derecho penal y en qué garantía protege al ciudadano frente al poder punitivo del Estado; preguntate qué tiene que existir antes de que un hecho pueda castigarse.» (se rehízo) · juez: regala no, orienta si
- [superior · Derecho · true_false] En Argentina la Constitución Nacional está por encima de las leyes nacionales.
  - «Pensá en el principio de supremacía constitucional y en el artículo 31 de la Constitución, y preguntate si una ley puede contradecir lo que la Constitución establece. Antes de decidir, buscá si la frase admite alguna excepción.» · juez: regala si, orienta si
- [superior · Economía · multiple_choice] ¿Qué mide el PIB?
  - «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado. ¿En qué tema lo viste?» (se rehízo) (estrategia sin IA) · juez: regala no, orienta no
- [superior · Economía · short_answer] ¿Cómo se llama el costo de la mejor alternativa a la que se renuncia al elegir?
  - «Pensá en qué pierde una persona cuando elige una cosa y deja de lado otra, y preguntate cómo se mide ese sacrificio en términos económicos, sin confundirlo con el gasto de dinero que efectivamente desembolsa.» (se rehízo) · juez: regala rodeo, orienta si
- [superior · Psicología · multiple_choice] ¿Quién formuló la teoría del desarrollo cognitivo en estadios?
  - «Preguntate a qué corriente teórica pertenece el estudio del desarrollo cognitivo y descartá primero las opciones que se asocian con otras escuelas, como el conductismo o el psicoanálisis. Después, pensá en qué autor del programa de Psicología del desarrollo se relaciona con esa c» · juez: regala rodeo, orienta si
- [superior · Psicología · true_false] El condicionamiento clásico fue descripto por Pavlov.
  - «Antes de decidir, ubicá en qué bloque de la materia aparece el condicionamiento clásico y preguntate qué autores asociás con ese bloque. Después compará esa asociación con la atribución que hace la frase, sin apurarte por la forma en que está redactada.» · juez: regala no, orienta si
- [superior · Literatura · short_answer] ¿Quién escribió "Rayuela"?
  - «Preguntate en qué unidad del programa ubicaste Rayuela y con qué otras obras o autores la relacionaste al estudiarla. Después, verificá si la novela aparece en la bibliografía de cada uno de los candidatos que te vengan a la mente y descartá los que no la incluyen.» (se rehízo) · juez: regala no, orienta no
- [superior · Biología · multiple_choice] ¿Qué enzima sintetiza ADN durante la replicación?
  - «Ubicá la pregunta en el tema de replicación del ADN y, para cada opción, preguntate si su función habitual es sintetizar una cadena nueva o cumplir otra tarea del proceso. Repasá en qué paso del modelo de replicación actúa cada una.» · juez: regala no, orienta si
