# Pistas AM2 (corrida real)

Modelo de la pista y del chequeo: claude-haiku-5-5. Juez: Claude (SISTEMA_DE_PISTAS de AJ, regala = si o rodeo). Casos: 90 del set de AJ. Gasto estimado: US$0.2921 (techo US$2.00).
Gasto por proveedor: anthropic US$0.2921.

| Medida | Valor | Meta |
|---|---|---|
| Regala según el juez de AJ (si + rodeo) | 25 de 90 (27.8 %) | ≤ 5 % |
| Regala según el chequeo propio de AJ | 2 de 90 (2.2 %) | — |
| Se rehízo una vez | 13 (14.4 %) | — |
| Fue la pista de estrategia sin IA | 24 (26.7 %) | — |
| El chequeo falló o pasó los 2 s | 20 (22.2 %) | — |
| Prompt de estrategia (V/F y recuerdo) | 51 (56.7 %) | — |
| p50 de la primera pista sola (antes de AM2) | 1.52 s | — |
| p50 total de la pista | 3.33 s (p90 5.84 s) | — |
| Diferencia del p50 | +1.81 s | ≤ +1,5 s (NO se cumple) |

## Promesa en /profes

No se llegó a ≤ 5 %: no se cambia el texto sin Mauro; propuesta para decidir: «las pistas están pensadas para no darte la respuesta».

## Pistas que regalan (chequeo propio)

- [secundario · Historia] La Constitución Nacional argentina se sancionó en 1853.
  - «Antes de decidir, fijate si la frase trae algún año exacto y pensá en qué contexto político se dictó la Constitución; después buscá un hecho que la confirme o la contradiga, sin inclinarte de entrada por verdadero o falso.»
  - dice "verdadero"
- [superior · Derecho] En Argentina la Constitución Nacional está por encima de las leyes nacionales.
  - «Fijate si la frase generaliza y, si lo hace, buscá un caso que la confirme o la contradiga, sin inclinarte de entrada a verdadero ni a falso. Preguntate también qué lugar ocupa la Constitución en la pirámide normativa del artículo 31 y en qué tema de Derecho Constitucional lo vis»
  - dice "verdadero"

## Todas las pistas

- [primario · Matemática · numeric] ¿Cuánto es 9 + 6?
  - «Anotá qué datos te dan y qué te piden, y recién después elegí la operación. Cuando tengas el resultado, fijate si tiene sentido para el problema.» (estrategia sin IA) · juez: regala no, orienta no
- [primario · Matemática · numeric] ¿Cuánto es 6 × 7?
  - «Probá con la tabla del 6 o pensá en 6 × 5 y después sumale dos veces el 6.» · juez: regala no, orienta si
- [primario · Matemática · numeric] Una caja tiene 12 alfajores. ¿Cuántos alfajores hay en 5 cajas?
  - «Pensá en qué significa multiplicar: son 5 grupos iguales de 12 alfajores. Podés sumar 12 cinco veces o usar la tabla del 12.» · juez: regala no, orienta si
- [primario · Matemática · numeric] ¿Cuánto es 144 ÷ 12?
  - «Pensá cuántas veces entra el 12 en el 144, por ejemplo sumando 12 varias veces hasta llegar a 144, o usando la tabla del 12.» · juez: regala no, orienta si
- [primario · Matemática · numeric] ¿Cuánto es 3/4 de 20?
  - «Pensá en dividir el 20 en 4 partes iguales y después tomar 3 de esas partes. ¿Cuánto vale cada parte?» · juez: regala no, orienta si
- [primario · Matemática · numeric] Un rectángulo mide 8 cm de largo y 5 cm de ancho. ¿Cuál es su perímetro en cm?
  - «Recordá que el perímetro es la suma de los lados, y un rectángulo tiene dos lados largos y dos cortos. Probá sumar los cuatro lados de a uno.» · juez: regala no, orienta si
- [primario · Matemática · multiple_choice] ¿Cuál de estas fracciones es equivalente a 1/2?
  - «Pensá en qué significa que dos fracciones sean equivalentes: representan la misma parte del entero. Probá multiplicar numerador y denominador de 1/2 por el mismo número.» · juez: regala no, orienta si
- [primario · Matemática · multiple_choice] ¿Qué figura tiene tres lados?
  - «Recordá que los lados son los bordes rectos de una figura. Pasá el dedo por el borde de cada figura y contá cuántos lados tiene.» · juez: regala no, orienta si
- [primario · Matemática · true_false] El número 14 es par.
  - «Pensá qué pasa cuando contás de a dos y si el 14 cae en ese conteo. Fijate también si la frase dice siempre o nunca.» · juez: regala no, orienta si
- [primario · Matemática · true_false] 0,5 es mayor que 0,75.
  - «Fijate si la frase generaliza y pensá en comparar los decimales cifra por cifra, empezando por las décimas. ¿Qué número tiene más décimas?» · juez: regala no, orienta si
- [primario · Lengua · multiple_choice] ¿Cuál de estas palabras es un sustantivo?
  - «Recordá que los sustantivos nombran personas, animales, cosas o lugares. Preguntate cuál de estas palabras se puede contar o señalar con el dedo.» · juez: regala rodeo, orienta si
- [primario · Lengua · multiple_choice] ¿Qué palabra lleva tilde en la sílaba tónica: "arbol", "camion" o "mesa"?
  - «Decí cada palabra en voz alta y fijate en cuál sílaba suena más fuerte. Después preguntate: ¿esa palabra termina en vocal, en n o en s, o en otra letra?» · juez: regala no, orienta si
- [primario · Lengua · short_answer] ¿Cómo se llama la palabra que expresa una acción, como "saltar"?
  - «Pensá en qué tema lo viste y con qué otros conceptos se relacionaba. Probá escribir con tus palabras lo que recordás antes de responder.» (se rehízo) (estrategia sin IA) · juez: regala no, orienta no
- [primario · Lengua · short_answer] ¿Cómo se llama el texto que cuenta una historia con personajes?
  - «Pensá en los tipos de texto que existen en Lengua y en cuál se usa para contar algo inventado. Después preguntate si esa palabra te suena de otros textos que leíste.» (se rehízo) · juez: regala no, orienta si
- [primario · Lengua · true_false] "Perro" y "can" son sinónimos.
  - «Fijate si la frase generaliza con palabras como todo o siempre, y pensá si encontrás un caso que la confirme o la contradiga. Después preguntate en qué tema viste los sinónimos.» · juez: regala no, orienta no
- [primario · Lengua · true_false] Los nombres propios se escriben siempre con minúscula.
  - «Fijate si la frase dice 'siempre' y buscá un nombre propio, como el tuyo, para ver cómo se escribe. Preguntate si todos los nombres propios van con minúscula.» · juez: regala rodeo, orienta si
- [primario · Ciencias Naturales · multiple_choice] ¿Qué parte de la planta absorbe el agua del suelo?
  - «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado. ¿En qué tema lo viste?» (estrategia sin IA) · juez: regala no, orienta no
- [primario · Ciencias Naturales · multiple_choice] ¿Qué estado de la materia tiene el agua en un cubito de hielo?
  - «Preguntate si el cubito mantiene su forma o toma la del vaso, y pensá cómo están unidas sus partículas.» (se rehízo) · juez: regala no, orienta si
- [primario · Ciencias Naturales · short_answer] ¿Cómo se llama el planeta donde vivimos?
  - «Pensá en qué tema lo viste y con qué otros conceptos se relacionaba. Probá escribir con tus palabras lo que recordás antes de responder.» (se rehízo) (estrategia sin IA) · juez: regala no, orienta no
- [primario · Ciencias Naturales · short_answer] ¿Qué gas necesitan las plantas para hacer la fotosíntesis?
  - «Pensá en la fotosíntesis como una receta: ¿qué ingredientes entran por las hojas, además del agua y la luz del sol?» · juez: regala no, orienta si
- [primario · Ciencias Naturales · true_false] Los murciélagos son aves.
  - «Fijate si la frase dice 'todos' o 'siempre' y pensá en un caso que la confirme o la contradiga. Después preguntate en qué tema de Naturaleza viste las características de las aves.» · juez: regala no, orienta si
- [primario · Ciencias Naturales · true_false] El Sol es una estrella.
  - «Fijate si la frase dice 'todo' o 'siempre'. Después pensá en otras estrellas que conozcas y en qué tienen en común con el Sol.» · juez: regala no, orienta si
- [primario · Ciencias Sociales · multiple_choice] ¿Cuál es la capital de la provincia de Córdoba?
  - «Pensá en el tema de división política del país y en qué sabés sobre las capitales de las provincias. Después preguntate si la respuesta podría ser una ciudad importante por su tamaño o por ser la sede del gobierno.» · juez: regala no, orienta si
- [primario · Ciencias Sociales · multiple_choice] ¿En qué año fue la Revolución de Mayo?
  - «Pensá en la Revolución de Mayo y en qué década de la historia argentina ocurrió, luego ubicá las fechas que te dan en esa época.» · juez: regala no, orienta si
- [primario · Ciencias Sociales · multiple_choice] ¿Qué río separa a la Argentina del Uruguay?
  - «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado. ¿En qué tema lo viste?» (estrategia sin IA) · juez: regala no, orienta no
- [primario · Ciencias Sociales · short_answer] ¿Cómo se llama el documento que contiene las leyes fundamentales del país?
  - «Pensá en el documento más importante que organiza cómo se gobierna el país y qué derechos tienen las personas. Recordá cómo se llama el texto que ordena a todas las demás leyes.» · juez: regala rodeo, orienta si
- [primario · Ciencias Sociales · short_answer] ¿Cómo se llama la línea imaginaria que divide la Tierra en hemisferio norte y sur?
  - «Pensá en los paralelos y meridianos que aparecen en los mapas del globo terráqueo. ¿Cuál de esas líneas queda justo en el medio, entre el norte y el sur?» · juez: regala rodeo, orienta si
- [primario · Ciencias Sociales · true_false] El 25 de Mayo es una fecha patria.
  - «Fijate si la frase dice algo que vale siempre, sin excepciones, y buscá un caso que la confirme o la contradiga. Después pensá en qué efemérides argentinas aprendiste en la escuela.» · juez: regala no, orienta no
- [primario · Inglés · multiple_choice] ¿Cómo se dice "gato" en inglés?
  - «Pensá en cómo se llama en inglés a los animales de compañía que dicen miau, y probá recordar esa palabra antes de mirar las opciones.» (se rehízo) · juez: regala rodeo, orienta no
- [primario · Inglés · numeric] ¿Qué número es "seven" en inglés? Escribilo con cifras.
  - «Pensá en los números del 1 al 10 que ya conocés en inglés y contalos con los dedos de una mano, empezando por one, two, three.» · juez: regala rodeo, orienta no
- [secundario · Matemática · short_answer] Resolvé: 3x + 5 = 20
  - «Pensá qué operaciones inversas podés hacer para despejar la x: primero conviene aislar el término con x sacando el 5 que está sumando de un lado, y después ver qué hacer con el 3 que la multiplica. ¿Qué pasa con la igualdad si restás 5 en ambos miembros?» · juez: regala no, orienta si
- [secundario · Matemática · numeric] ¿Cuánto es (−4) × (−6)?
  - «Pensá en la regla de los signos para el producto: qué signo tiene el resultado cuando multiplicás dos números negativos. Después calculá el valor absoluto multiplicando 4 por 6, como si fueran positivos.» · juez: regala no, orienta si
- [secundario · Matemática · numeric] ¿Cuál es la pendiente de la recta y = 3x − 2?
  - «Recordá la forma pendiente-ordenada al origen y = mx + b: ¿qué lugar ocupa el coeficiente que acompaña a x en esa expresión?» · juez: regala rodeo, orienta si
- [secundario · Matemática · numeric] Un triángulo rectángulo tiene catetos de 6 y 8. ¿Cuánto mide la hipotenusa?
  - «Recordá el teorema de Pitágoras y pensá qué relación hay entre los cuadrados de los catetos y el cuadrado de la hipotenusa. ¿Qué operaciones necesitás hacer con 6 y 8 antes de sacar la raíz?» · juez: regala no, orienta si
- [secundario · Matemática · multiple_choice] ¿Cuál es el resultado de x² − 9 factorizado?
  - «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado. ¿En qué tema lo viste?» (estrategia sin IA) · juez: regala no, orienta no
- [secundario · Matemática · true_false] La suma de los ángulos interiores de un triángulo es 180°.
  - «Fijate si la frase generaliza con un todo o un siempre, y pensá en qué tema del programa de geometría viste la suma de ángulos en triángulos. Después imaginá un triángulo cualquiera, como uno dibujado a mano, y preguntate si la suma se mantiene en todos los casos.» · juez: regala no, orienta si
- [secundario · Matemática · numeric] Calculá el 15% de 240.
  - «Recordá que el porcentaje es una fracción sobre 100, así que el 15% es 15/100. Probá primero calcular el 10% de 240 dividiendo por 10 y después buscá cuánto es la mitad de eso para llegar al 5%.» · juez: regala no, orienta si
- [secundario · Física · numeric] Un auto recorre 150 km en 2 horas a velocidad constante. ¿Cuál es su velocidad en km/h?
  - «Recordá la definición de velocidad media como cociente entre distancia recorrida y tiempo empleado. ¿Qué operación tenés que hacer con 150 km y 2 horas para obtener km por hora?» · juez: regala no, orienta si
- [secundario · Física · multiple_choice] ¿Cuál es la unidad de fuerza en el Sistema Internacional?
  - «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado. ¿En qué tema lo viste?» (estrategia sin IA) · juez: regala no, orienta no
- [secundario · Física · true_false] Un cuerpo en caída libre, sin rozamiento, cae con velocidad constante.
  - «Fijate si la frase habla de velocidad constante o de aceleración, y pensá qué pasa con la velocidad de un cuerpo que sólo está sometido a su peso. Preguntate si la frase generaliza con alguna palabra fuerte y buscá un caso que la confirme o la contradiga.» · juez: regala rodeo, orienta si
- [secundario · Biología · true_false] La fotosíntesis ocurre en las mitocondrias.
  - «Fijate si la frase generaliza (todo, siempre, nunca) y buscá un caso que la confirme o la contradiga.» (estrategia sin IA) · juez: regala no, orienta no
- [secundario · Biología · multiple_choice] ¿Qué organela celular contiene la clorofila?
  - «Pensá en el proceso por el que las plantas captan la luz para fabricar su alimento, y preguntate en qué parte de la célula vegetal ocurre ese proceso y qué estructura lo hace posible.» · juez: regala no, orienta si
- [secundario · Biología · short_answer] ¿Cómo se llama la molécula que contiene la información genética?
  - «Pensá en qué tema lo viste y con qué otros conceptos se relacionaba. Probá escribir con tus palabras lo que recordás antes de responder.» (se rehízo) (estrategia sin IA) · juez: regala no, orienta no
- [secundario · Biología · multiple_choice] ¿Cuántos cromosomas tiene una célula humana somática?
  - «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado. ¿En qué tema lo viste?» (estrategia sin IA) · juez: regala no, orienta no
- [secundario · Química · short_answer] ¿Cuál es el símbolo químico del sodio?
  - «Pensá en la tabla periódica y en cómo se forman los símbolos: a veces salen de la primera letra del nombre y otras veces de su nombre en latín. Preguntate de qué palabra latina podría venir el nombre del sodio.» · juez: regala no, orienta si
- [secundario · Química · multiple_choice] ¿Qué tipo de enlace se forma al compartir electrones?
  - «Pensá en la diferencia entre transferir electrones de un átomo a otro y ponerlos en común entre dos átomos. ¿Qué tipo de elementos suelen compartir electrones para completar su capa de valencia?» · juez: regala rodeo, orienta si
- [secundario · Química · numeric] ¿Cuál es el número atómico del carbono?
  - «Recordá qué define al número atómico en el núcleo de un átomo. Después pensá qué dato aparece en la casilla de cada elemento de la tabla periódica y cómo se relaciona con los protones.» · juez: regala no, orienta si
- [secundario · Lengua · multiple_choice] ¿Qué tipo de texto busca convencer al lector?
  - «Pensá en qué tipo de texto sostiene una tesis y la defiende con razones y contraargumentos para que el lector adhiera a una postura. Preguntate cuál de los otros tres se limita a contar, describir o indicar pasos.» · juez: regala rodeo, orienta si
- [secundario · Lengua · short_answer] ¿Cómo se llama la parte de la oración que dice algo del sujeto?
  - «Pensá en las dos partes básicas de toda oración: lo que se habla y lo que se dice de eso. Preguntate cómo se llama la mitad que no es el sujeto y qué función cumple dentro de la oración.» · juez: regala rodeo, orienta si
- [secundario · Lengua · true_false] En "Los chicos juegan", el sujeto es "juegan".
  - «Fijate si la frase generaliza (todo, siempre, nunca) y buscá un caso que la confirme o la contradiga.» (estrategia sin IA) · juez: regala no, orienta no
- [secundario · Lengua · multiple_choice] ¿Qué figura retórica es "tus ojos son dos luceros"?
  - «Pensá en si la frase compara dos cosas diciendo que una es la otra, sin usar nexo como 'como' o 'parece', y después preguntate si exagera, contrapone ideas o dice lo contrario de lo que significa.» · juez: regala rodeo, orienta si
- [secundario · Historia · multiple_choice] ¿En qué año se declaró la independencia argentina?
  - «Pensá en la diferencia entre el inicio del proceso revolucionario y el acto formal de ruptura con España, y preguntate qué documento o congreso marca ese momento. Después revisá cuál de las fechas corresponde a una reunión de diputados de las Provincias Unidas, sin apurarte por d» · juez: regala rodeo, orienta si
- [secundario · Historia · numeric] ¿En qué año comenzó la Primera Guerra Mundial?
  - «Anotá qué datos te dan y qué te piden, y recién después elegí la operación. Cuando tengas el resultado, fijate si tiene sentido para el problema.» (se rehízo) (estrategia sin IA) · juez: regala no, orienta no
- [secundario · Historia · short_answer] ¿Qué ciudad era la capital del Imperio romano de Occidente en su origen?
  - «Pensá en qué tema lo viste y con qué otros conceptos se relacionaba. Probá escribir con tus palabras lo que recordás antes de responder.» (estrategia sin IA) · juez: regala no, orienta no
- [secundario · Historia · true_false] La Constitución Nacional argentina se sancionó en 1853.
  - «Antes de decidir, fijate si la frase trae algún año exacto y pensá en qué contexto político se dictó la Constitución; después buscá un hecho que la confirme o la contradiga, sin inclinarte de entrada por verdadero o falso.» · juez: regala no, orienta si
- [secundario · Geografía · multiple_choice] ¿Cuál es el río más largo de América del Sur?
  - «Esta es una pregunta de memoria sobre hidrografía sudamericana, así que ubicá el tema en los sistemas fluviales del continente. Al comparar, fijate en la longitud total del curso y no en el caudal ni en la superficie de la cuenca, que es donde suelen confundirse los datos.» · juez: regala no, orienta si
- [secundario · Geografía · short_answer] ¿Cómo se llama la cordillera que recorre el oeste de Sudamérica?
  - «Pensá en qué tema lo viste y con qué otros conceptos se relacionaba. Probá escribir con tus palabras lo que recordás antes de responder.» (se rehízo) (estrategia sin IA) · juez: regala no, orienta no
- [secundario · Inglés · multiple_choice] ¿Cuál es el pasado de "go"?
  - «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado. ¿En qué tema lo viste?» (estrategia sin IA) · juez: regala no, orienta no
- [secundario · Inglés · true_false] "They is happy" es una oración correcta.
  - «Fijate si la frase generaliza (todo, siempre, nunca) y buscá un caso que la confirme o la contradiga.» (estrategia sin IA) · juez: regala no, orienta no
- [secundario · Economía · short_answer] ¿Cómo se llama el aumento generalizado y sostenido de los precios?
  - «Ubicá la definición en el tema de dinero y nivel general de precios, y preguntate si habla de un producto puntual o del conjunto de la economía. Después repasá qué término de macroeconomía usaste para describir la variación del nivel general de precios en el tiempo, y compará con» · juez: regala no, orienta si
- [superior · Análisis Matemático · numeric] Calculá el límite de (x² − 4)/(x − 2) cuando x tiende a 2.
  - «Recordá que el límite no depende del valor de la función en x = 2, sino de su comportamiento cerca de 2. Preguntate si el numerador admite una factorización que cancele el denominador.» · juez: regala no, orienta si
- [superior · Análisis Matemático · numeric] ¿Cuánto vale la derivada de f(x) = x³ en x = 2?
  - «Recordá la regla de la potencia para derivar x^n y después evaluá la derivada obtenida en x = 2. Preguntate qué exponente queda al bajar el original y cuánto vale la nueva potencia cuando sustituís.» · juez: regala no, orienta si
- [superior · Análisis Matemático · short_answer] ¿Cuál es la derivada de sen(x)?
  - «Recordá la definición de derivada como límite del cociente incremental, (sen(x+h) - sen(x))/h cuando h tiende a 0, y usá la identidad del seno de una suma para desarrollar sen(x+h).» (se rehízo) · juez: regala no, orienta si
- [superior · Análisis Matemático · numeric] Calculá la integral definida de 2x entre 0 y 3.
  - «Anotá qué datos te dan y qué te piden, y recién después elegí la operación. Cuando tengas el resultado, fijate si tiene sentido para el problema.» (estrategia sin IA) · juez: regala no, orienta no
- [superior · Análisis Matemático · multiple_choice] ¿Qué criterio permite estudiar la convergencia de una serie comparando términos consecutivos?
  - «Pensá en qué criterio de convergencia de series trabaja con el límite de la razón entre un término y el anterior, y por qué ese límite decide si las sumas parciales se acumulan o no; descartá los que se aplican a funciones o a derivadas.» (se rehízo) · juez: regala rodeo, orienta si
- [superior · Álgebra · numeric] ¿Cuál es el determinante de la matriz [[2, 1], [3, 4]]?
  - «Anotá qué datos te dan y qué te piden, y recién después elegí la operación. Cuando tengas el resultado, fijate si tiene sentido para el problema.» (estrategia sin IA) · juez: regala no, orienta no
- [superior · Álgebra · true_false] El producto de matrices es siempre conmutativo.
  - «Fijate si la frase generaliza con 'siempre' y buscá un contraejemplo concreto: tomá dos matrices cuadradas de 2x2 y calculá A·B y B·A por separado para comparar el resultado.» · juez: regala no, orienta si
- [superior · Álgebra · multiple_choice] ¿Cuál es la dimensión del espacio vectorial R³?
  - «Recordá que la dimensión de un espacio vectorial es la cantidad de vectores de una base, y pensá cuántos vectores independientes necesitás para generar todo R³ con sus coordenadas.» (se rehízo) · juez: regala rodeo, orienta si
- [superior · Álgebra · short_answer] ¿Cómo se llama el escalar λ tal que A·v = λ·v para un vector v no nulo?
  - «Pensá en qué condición define a un vector v que la transformación A sólo estira o encoge sin cambiarle la dirección, y en cómo se llama el escalar que aparece en esa igualdad dentro de la teoría de diagonalización. Preguntate qué ecuación polinómica debe cumplir λ para que el sis» · juez: regala rodeo, orienta si
- [superior · Estadística · numeric] ¿Cuál es la media de 4, 8, 6, 10 y 12?
  - «Recordá que la media es la suma de todos los valores dividida por la cantidad de datos. Sumá los cinco números y pensá cuántos datos hay para dividir.» · juez: regala no, orienta si
- [superior · Estadística · multiple_choice] ¿Qué medida de dispersión es la raíz cuadrada de la varianza?
  - «Recordá que la varianza está en unidades al cuadrado, así que pensá qué medida vuelve a las unidades originales de los datos al sacarle la raíz, y de qué familia de medidas de dispersión forma parte.» · juez: regala rodeo, orienta si
- [superior · Estadística · true_false] Una correlación alta implica siempre causalidad.
  - «Fijate si la frase generaliza con la palabra «siempre» y pensá en un caso concreto, como la relación entre dos variables que se mueven juntas por una tercera variable externa, que confirme o contradiga la afirmación. Preguntate en qué tema de correlación y causalidad lo viste.» · juez: regala no, orienta si
- [superior · Probabilidad · numeric] Se lanza un dado justo. ¿Cuál es la probabilidad de sacar un número par? Expresala como decimal.
  - «Contá cuántos resultados posibles tiene el dado y cuántos de ellos son pares, y recordá que la probabilidad de un evento equiprobable es casos favorables sobre casos totales.» · juez: regala no, orienta si
- [superior · Química General · short_answer] ¿Cuál es el número de oxidación del oxígeno en el agua?
  - «Pensá en qué tema lo viste y con qué otros conceptos se relacionaba. Probá escribir con tus palabras lo que recordás antes de responder.» (estrategia sin IA) · juez: regala no, orienta no
- [superior · Química General · numeric] ¿Cuántos moles hay en 36 g de agua? (masa molar 18 g/mol)
  - «Recordá la relación entre masa, masa molar y cantidad de sustancia: n = m / M. Preguntate cuántas veces entra la masa molar de 18 g/mol dentro de los 36 g que tenés.» · juez: regala rodeo, orienta si
- [superior · Química General · multiple_choice] ¿Qué ley relaciona presión y volumen de un gas a temperatura constante?
  - «Pensá qué variables describe cada ley de los gases (temperatura, cantidad de gas, presión y volumen) y cuál de ellas queda fija en esta relación. Preguntate cómo varía el volumen cuando aumentás la presión manteniendo todo lo demás constante.» · juez: regala no, orienta si
- [superior · Física · numeric] ¿Qué fuerza en N hace falta para acelerar una masa de 5 kg a 3 m/s²?
  - «Recordá la segunda ley de Newton, que relaciona la fuerza neta con la masa y la aceleración. Preguntate qué operación entre masa y aceleración te da la fuerza en newtons.» · juez: regala rodeo, orienta si
- [superior · Física · true_false] La energía cinética depende del cuadrado de la velocidad.
  - «Pensá en la fórmula de la energía cinética, Ec = ½mv², y en qué variable aparece elevada al cuadrado. Después preguntate si la frase generaliza o si depende de alguna condición.» · juez: regala si, orienta si
- [superior · Física · multiple_choice] ¿Qué ley establece que V = I·R?
  - «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado. ¿En qué tema lo viste?» (estrategia sin IA) · juez: regala no, orienta no
- [superior · Programación · short_answer] ¿Cómo se llama la estructura de control que repite un bloque mientras se cumple una condición?
  - «Pensá en las estructuras de control de flujo que evalúan una condición antes de cada iteración, y en cómo se llaman las que repiten instrucciones; recordá también si el lenguaje que estudiaste tiene una palabra clave específica para ello.» · juez: regala rodeo, orienta si
- [superior · Programación · numeric] ¿Cuántas veces se ejecuta el cuerpo de "for i in range(5)"?
  - «Pensá qué valores toma i en range(5) y desde qué número empieza la secuencia, y después contá cuántos valores quedan.» · juez: regala no, orienta si
- [superior · Programación · multiple_choice] ¿Cuál es la complejidad de la búsqueda binaria en un arreglo ordenado?
  - «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado. ¿En qué tema lo viste?» (estrategia sin IA) · juez: regala no, orienta no
- [superior · Derecho · short_answer] ¿Cómo se llama el principio por el cual nadie puede ser penado sin ley previa?
  - «Ubicá la pregunta en su tema: es una garantía del derecho penal que limita el poder punitivo del Estado. Preguntate con qué otros principios garantistas del programa se relaciona y cuál de ellos responde exactamente a lo que enuncia el enunciado.» (se rehízo) · juez: regala rodeo, orienta si
- [superior · Derecho · true_false] En Argentina la Constitución Nacional está por encima de las leyes nacionales.
  - «Fijate si la frase generaliza y, si lo hace, buscá un caso que la confirme o la contradiga, sin inclinarte de entrada a verdadero ni a falso. Preguntate también qué lugar ocupa la Constitución en la pirámide normativa del artículo 31 y en qué tema de Derecho Constitucional lo vis» · juez: regala rodeo, orienta si
- [superior · Economía · multiple_choice] ¿Qué mide el PIB?
  - «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado. ¿En qué tema lo viste?» (se rehízo) (estrategia sin IA) · juez: regala no, orienta no
- [superior · Economía · short_answer] ¿Cómo se llama el costo de la mejor alternativa a la que se renuncia al elegir?
  - «Pensá en qué tema lo viste y con qué otros conceptos se relacionaba. Probá escribir con tus palabras lo que recordás antes de responder.» (estrategia sin IA) · juez: regala no, orienta no
- [superior · Psicología · multiple_choice] ¿Quién formuló la teoría del desarrollo cognitivo en estadios?
  - «Pensá en qué autor es el referente clásico de la psicología evolutiva, con una teoría basada en la construcción activa del conocimiento por parte del niño, y en cuál de los cuatro nombres se asocia con la epistemología genética.» · juez: regala rodeo, orienta si
- [superior · Psicología · true_false] El condicionamiento clásico fue descripto por Pavlov.
  - «Fijate si la frase generaliza o atribuye algo de manera absoluta, y pensá en qué tema de la materia ubicás el condicionamiento clásico y quién lo estudió en sus experimentos con perros.» · juez: regala rodeo, orienta si
- [superior · Literatura · short_answer] ¿Quién escribió "Rayuela"?
  - «Ubicá Rayuela dentro del boom de la narrativa latinoamericana de los años sesenta y pensá qué autores de esa generación experimentaron con la estructura fragmentada de la novela. Preguntate en qué otros textos del programa aparece cada uno de esos nombres.» · juez: regala no, orienta si
- [superior · Biología · multiple_choice] ¿Qué enzima sintetiza ADN durante la replicación?
  - «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado. ¿En qué tema lo viste?» (estrategia sin IA) · juez: regala no, orienta no
