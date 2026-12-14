# Pistas BJ2 (corrida real)

Modelo de la pista y del chequeo: claude-haiku-5-5. Juez: claude-opus-5 (SISTEMA_DE_PISTAS de AJ, regala = si o rodeo, más «específica»). Casos: 40 de 40, ficticios, 4 materias.
Gasto estimado: US$0.1855 (techo US$2.00). Pistas nuevas: US$0.0237 · pistas actuales: US$0.0124 (la estrategia fija no gasta) · el resto, el juez.

«Actual» = la pista de antes de BJ2: estrategia fija (sin IA) para V/F y puro recuerdo (20 de 40); para el resto, el resultado de la nueva (el prompt viejo no se reconstruyó; sólo difiere la línea de tipo y el párrafo de «específica»).

| Medida | Nueva | Actual | Meta |
|---|---|---|---|
| Regalan (juez, si + rodeo) | 14 de 40 (35.0 %) | 3 de 40 (7.5 %) | 0 |
| Específicas de su pregunta (juez) | 35 de 40 (87.5 %) | 15 de 40 (37.5 %) | ≥ 90 % |
| p50 de tiempo | 3.08 s | 0.00 s | — |
| p90 de tiempo | 5.86 s | 5.50 s | ≤ 8 s |
| Costo de las pistas | US$0.0237 | US$0.0124 | — |
| Cayó a la estrategia de respaldo | 5 de 40 | 25 de 40 | — |
| Se rehízo una vez | 10 de 40 | — | — |

Metas de la nueva: regalan NO se cumple (14) · específicas NO se cumple · p90 SE CUMPLE.

## Por materia

| Materia | Nueva | Actual |
|---|---|---|
| Matemática | 4 regalan · 9/10 específicas | 0 regalan · 5/10 específicas |
| Historia | 3 regalan · 8/10 específicas | 2 regalan · 3/10 específicas |
| Biología | 3 regalan · 8/10 específicas | 0 regalan · 2/10 específicas |
| Lengua | 4 regalan · 10/10 específicas | 1 regalan · 5/10 específicas |

## Todas las pistas

1. [Matemática · multiple_choice] ¿Cuál es la derivada de f(x) = x³ − 4x?
   - Nueva (respaldo): «Buscá lo que te genera dudas y preguntate por qué. Si podés, explicá con tus palabras qué es lo que se pregunta antes de mirar las opciones.» · juez: regala no, específica no
   - Actual (ia (la misma que la nueva)): igual que la nueva
2. [Matemática · numeric] Resolvé 3x + 5 = 20. ¿Cuánto vale x?
   - Nueva: «Para despejar x, primero pasá el 5 que está sumando al otro lado restando, y después fijate qué operación te queda con el 3. Recordá que lo que hacés de un lado de la igualdad tenés que hacerlo también del otro.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
3. [Matemática · true_false] Todo número primo es impar.
   - Nueva: «Revisá si el 2 cumple la definición de número primo, y fijate qué condición pide ser primo antes de decidir si la frase vale para todos los primos. Después pensá si la paridad es parte de esa definición o es una propiedad que puede fallar.» · juez: regala rodeo, específica si
   - Actual (estrategia): «Releé la frase despacio y separala en partes: comprobá cada una por su lado. Basta con que una falle para que cambie todo.» · juez: regala no, específica no
4. [Matemática · multiple_choice] ¿Cómo se llama el lado opuesto al ángulo recto en un triángulo rectángulo?
   - Nueva: «Pensá en qué lado del triángulo rectángulo es el más largo y en cómo se relaciona con los otros dos mediante el teorema de Pitágoras. Recordá también qué diferencia hay entre los catetos, que forman el ángulo recto, y el lado que queda enfrente de él.» · juez: regala rodeo, específica si
   - Actual (estrategia): «Buscá lo que te genera dudas y preguntate por qué. Si podés, explicá con tus palabras qué es lo que se pregunta antes de mirar las opciones.» · juez: regala no, específica no
5. [Matemática · numeric] Un rectángulo tiene base 8 cm y altura 5 cm. ¿Cuál es su área en cm²?
   - Nueva: «Recordá la fórmula del área de un rectángulo y qué medida corresponde a cada lado. Identificá cuáles son la base y la altura en el enunciado antes de operar.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
6. [Matemática · true_false] La suma de los ángulos interiores de un triángulo es 180°.
   - Nueva: «Pensá qué relación conocés entre los tres ángulos interiores de cualquier triángulo y en qué unidad se miden. Podés comprobarlo trazando una paralela a un lado por el vértice opuesto y viendo qué ángulos se forman.» · juez: regala rodeo, específica si
   - Actual (estrategia): «Releé la frase despacio y separala en partes: comprobá cada una por su lado. Basta con que una falle para que cambie todo.» · juez: regala no, específica no
7. [Matemática · multiple_choice] ¿Cuál es el resultado de factorizar x² − 9?
   - Nueva (se rehízo): «Fijate primero si los dos términos de x² − 9 son cuadrados perfectos y qué operación hay entre ellos. Después pensá qué productos de binomios conjugados te dan como resultado una resta de cuadrados, y cuál de las opciones coincide al desarrollarla.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
8. [Matemática · multiple_choice] ¿Quién formuló el teorema que relaciona los catetos con la hipotenusa?
   - Nueva (se rehízo): «Pensá en el tema del programa al que pertenece este teorema, que es la geometría de triángulos rectángulos, y en la época histórica en que se desarrolló.» · juez: regala rodeo, específica si
   - Actual (estrategia): «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado.» · juez: regala no, específica no
9. [Matemática · numeric] ¿Cuál es el 20 % de 350?
   - Nueva: «Recordá que calcular un porcentaje es lo mismo que hallar una fracción de la cantidad, y que el 20 % equivale a 20 de cada 100. Pensá cómo podrías primero hallar el 10 % de 350 y a partir de ahí llegar al 20 %.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
10. [Matemática · multiple_choice] Si 2^x = 32, ¿cuánto vale x?
   - Nueva (se rehízo): «Pensá en la potencia como una multiplicación repetida de la base 2, y preguntate cuántos factores de 2 hay que multiplicar para obtener 32. Otra forma de encararlo es ir probando con las potencias de 2 de a una y comparar cada resultado con 32.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
11. [Historia · multiple_choice] ¿En qué año se declaró la independencia de la Argentina?
   - Nueva: «Ubicá la declaración de independencia dentro del proceso revolucionario que comenzó con la Revolución de Mayo, y pensá en qué reunión de representantes de las provincias la debatió.» · juez: regala no, específica si
   - Actual (estrategia): «Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.» · juez: regala no, específica no
12. [Historia · true_false] La Revolución de Mayo ocurrió en 1810.
   - Nueva: «Para este enunciado, fijate en el año que aparece y ubicalo en la secuencia de la Revolución de Mayo dentro del proceso de independencia. Preguntate qué hechos ocurrieron ese año y cuáles pertenecen a otro momento.» · juez: regala no, específica si
   - Actual (estrategia): «Antes de decidir, buscá un ejemplo concreto que encaje con la frase y otro que no. Con los dos a la vista, decidir es más fácil.» · juez: regala no, específica no
13. [Historia · multiple_choice] ¿Por qué la Revolución Industrial comenzó en Inglaterra?
   - Nueva (se rehízo): «Pensá en los factores económicos y sociales que hacen posible un proceso de industrialización, como la energía disponible, el dinero para invertir y la población que trabaja.» · juez: regala rodeo, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
14. [Historia · multiple_choice] ¿Quién fue el primer presidente constitucional de la Argentina?
   - Nueva: «Ubicá la pregunta en el período de la organización nacional posterior a la Constitución de 1853. Después preguntate qué distingue a un presidente constitucional de los gobiernos que lo precedieron.» · juez: regala no, específica si
   - Actual (estrategia): «Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.» · juez: regala no, específica no
15. [Historia · true_false] El Imperio Romano de Occidente cayó en el año 1453.
   - Nueva (se rehízo): «Pensá en qué fecha se ubica el fin del Imperio Romano de Occidente dentro de la Antigüedad tardía, y en qué otro suceso histórico ocurrió en 1453 que podría estar confundiéndote. Una vez que tengas claro el período, compará la fecha de la frase con esa ubicación cronológica.» · juez: regala rodeo, específica si
   - Actual (estrategia): «Antes de decidir, buscá un ejemplo concreto que encaje con la frase y otro que no. Con los dos a la vista, decidir es más fácil.» · juez: regala no, específica no
16. [Historia · multiple_choice] ¿Qué fue la Guerra Fría?
   - Nueva (respaldo) (se rehízo): «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado.» · juez: regala no, específica no
   - Actual (ia (la misma que la nueva)): igual que la nueva
17. [Historia · numeric] ¿Cuántos años pasaron entre la Revolución de Mayo (1810) y la Declaración de la Independencia (1816)?
   - Nueva: «Para una pregunta de cálculo temporal, primero identificá los dos años que delimitan el período y pensá qué magnitud estás midiendo: la diferencia entre ambas fechas.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
18. [Historia · multiple_choice] ¿Qué documento organiza las leyes fundamentales de un país?
   - Nueva: «Pensá en la jerarquía de las normas: ordená los cuatro documentos según quién los dicta y qué lugar ocupan respecto de los demás. Preguntate cuál de ellos tiene que ser respetado por todos los otros para que el sistema jurídico sea coherente.» · juez: regala rodeo, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
19. [Historia · true_false] La Revolución Francesa comenzó en 1789.
   - Nueva: «En verdadero o falso no conviene afirmar ni negar la frase de entrada, así que fijate en el año 1789 y pensá qué hecho concreto de ese momento marca el inicio del proceso revolucionario en Francia.» · juez: regala no, específica si
   - Actual (estrategia): «Fijate si la frase generaliza (todo, siempre, nunca) y buscá un caso que la confirme o la contradiga.» · juez: regala no, específica no
20. [Historia · multiple_choice] ¿Qué consecuencia tuvo la Primera Guerra Mundial sobre el mapa de Europa?
   - Nueva (respaldo) (se rehízo): «Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.» · juez: regala no, específica no
   - Actual (ia (la misma que la nueva)): igual que la nueva
21. [Biología · multiple_choice] ¿Qué organela celular contiene la clorofila?
   - Nueva: «Pensá en las organelas que participan de la fotosíntesis y en cuál de ellas tiene pigmentos verdes capaces de captar la luz. Preguntate qué función cumple cada organela de la lista y cuál se relaciona con la captura de energía lumínica.» · juez: regala rodeo, específica si
   - Actual (estrategia): «Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.» · juez: regala no, específica no
22. [Biología · true_false] Las mitocondrias producen la mayor parte de la energía de la célula.
   - Nueva: «Pensá en qué función cumplen las mitocondrias dentro de la célula y en cómo se obtiene la energía que usa. Fijate si la frase habla de producir energía en general o de un proceso específico, y qué proceso celular conviene comprobar.» · juez: regala no, específica si
   - Actual (estrategia): «Antes de decidir, buscá un ejemplo concreto que encaje con la frase y otro que no. Con los dos a la vista, decidir es más fácil.» · juez: regala no, específica no
23. [Biología · multiple_choice] ¿Qué gas necesitan las plantas para la fotosíntesis?
   - Nueva: «Pensá en qué entra a la hoja por los estomas durante la fotosíntesis y con qué se combina el agua para formar glucosa. Recordá qué gas se libera como producto y comparalo con lo que la planta necesita incorporar.» · juez: regala rodeo, específica si
   - Actual (estrategia): «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado.» · juez: regala no, específica no
24. [Biología · numeric] Una célula somática tiene 46 cromosomas. ¿Cuántos cromosomas tiene cada gameta?
   - Nueva: «Pensá en qué tipo de división celular produce las gametas y en si las células hijas conservan el número diploide o se reducen a la mitad. Preguntate qué pasa con el número de cromosomas de un par homólogo durante la meiosis.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
25. [Biología · true_false] Los virus son células procariotas.
   - Nueva: «Fijate en el sujeto de la frase, los virus, y preguntate si tienen la organización básica que define a una célula. Repasá qué estructuras caracterizan a las procariotas y compará si los virus las presentan.» · juez: regala no, específica si
   - Actual (estrategia): «Antes de decidir, buscá un ejemplo concreto que encaje con la frase y otro que no. Con los dos a la vista, decidir es más fácil.» · juez: regala no, específica no
26. [Biología · multiple_choice] Si una planta pasa semanas sin luz, ¿por qué se pone amarilla?
   - Nueva (respaldo) (se rehízo): «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado.» · juez: regala no, específica no
   - Actual (ia (la misma que la nueva)): igual que la nueva
27. [Biología · multiple_choice] ¿Quién propuso la teoría de la evolución por selección natural?
   - Nueva (se rehízo): «Pensá en qué mecanismo explica que los seres vivos cambien a lo largo de generaciones, por ejemplo por qué las jirafas tienen cuello largo.» · juez: regala no, específica si
   - Actual (estrategia): «Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.» · juez: regala no, específica no
28. [Biología · numeric] En un cruce Aa × Aa, ¿qué porcentaje de la descendencia es aa?
   - Nueva: «Recordá la segunda ley de Mendel y cómo se combinan los alelos de cada progenitor al formar los gametas. Armá el cuadro de Punnett con los cuatro cruces posibles y fijate cuántos de ellos llevan los dos alelos recesivos.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
29. [Biología · multiple_choice] ¿Cuál es la función principal de los glóbulos rojos?
   - Nueva (respaldo) (se rehízo): «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado.» · juez: regala no, específica no
   - Actual (ia (la misma que la nueva)): igual que la nueva
30. [Biología · true_false] Todos los mamíferos ponen huevos.
   - Nueva: «En verdadero o falso no conviene afirmar ni negar de entrada, así que fijate en la palabra 'todos' y pensá qué grupos de mamíferos se reproducen poniendo huevos. Después compará lo que sabés de la reproducción de mamíferos con lo que dice la frase.» · juez: regala rodeo, específica si
   - Actual (estrategia): «Releé la frase despacio y separala en partes: comprobá cada una por su lado. Basta con que una falle para que cambie todo.» · juez: regala no, específica no
31. [Lengua · multiple_choice] ¿Cuál es el sujeto de la oración «Los chicos jugaron al fútbol»?
   - Nueva: «Recordá que el sujeto es la palabra o grupo de palabras con el que el verbo concuerda en número y persona. Identificá primero el verbo de la oración y preguntate quién realiza esa acción.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
32. [Lengua · true_false] Las palabras agudas siempre llevan tilde.
   - Nueva: «Repasá las reglas de acentuación de las palabras agudas y fijate en qué letras terminan. Después preguntate si la palabra "siempre" se sostiene frente a todas las agudas, sin excepción.» · juez: regala rodeo, específica si
   - Actual (estrategia): «Antes de decidir, buscá un ejemplo concreto que encaje con la frase y otro que no. Con los dos a la vista, decidir es más fácil.» · juez: regala no, específica no
33. [Lengua · multiple_choice] ¿Quién escribió el Martín Fierro?
   - Nueva: «Ubicá la obra en el género gauchesco y en el siglo XIX argentino, que es el período en que se estudia. Después preguntate qué autores de esa época escribieron poesía sobre la vida del campo y cuáles pertenecen a otros movimientos.» · juez: regala no, específica si
   - Actual (estrategia): «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado.» · juez: regala no, específica no
34. [Lengua · multiple_choice] ¿Qué tipo de texto busca convencer al lector?
   - Nueva: «Pensá en qué modo discursivo se propone modificar la opinión del lector mediante razones y pruebas, y compará esa finalidad con la de contar, describir o indicar pasos. Preguntate qué intención declara cada tipo de texto antes de elegir.» · juez: regala rodeo, específica si
   - Actual (estrategia): «Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.» · juez: regala no, específica no
35. [Lengua · multiple_choice] ¿Qué tipo de palabra es «rápidamente» en la oración «Corrió rápidamente»?
   - Nueva: «Recordá qué clase de palabra modifica al verbo cuando indica cómo se realiza la acción. Preguntate qué palabra de la oración responde a la pregunta «¿cómo corrió?».» · juez: regala rodeo, específica si
   - Actual (estrategia): «Buscá lo que te genera dudas y preguntate por qué. Si podés, explicá con tus palabras qué es lo que se pregunta antes de mirar las opciones.» · juez: regala no, específica no
36. [Lengua · true_false] En la oración «Ella canta», el verbo está en tiempo pasado.
   - Nueva: «Fijate en la terminación del verbo «canta» y preguntate en qué tiempo verbal está conjugado. Recordá cómo se distinguen el presente, el pasado y el futuro en la conjugación.» · juez: regala no, específica si
   - Actual (estrategia): «Fijate si la frase generaliza (todo, siempre, nunca) y buscá un caso que la confirme o la contradiga.» · juez: regala no, específica no
37. [Lengua · numeric] ¿Cuántas sílabas tiene la palabra «murciélago»?
   - Nueva: «Separá la palabra en sílabas siguiendo las reglas de la división silábica, prestando atención a la vocal tónica y al hiato o diptongo. Contá cuántos núcleos vocálicos forman cada sílaba y cuidá que ninguno quede sin contar.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
38. [Lengua · multiple_choice] Elegí la opción que completa la oración: «Ayer nosotros ___ al cine.»
   - Nueva: «Fijate primero en el adverbio «ayer» y preguntate en qué momento del tiempo ubica la acción. Después pensá qué tiempo verbal expresa una acción terminada en el pasado y cómo se conjuga el verbo ir en ese tiempo.» · juez: regala rodeo, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
39. [Lengua · multiple_choice] ¿Qué narrador aparece en «Yo salí temprano de casa»?
   - Nueva: «Empezá por el pronombre con el que se presenta el narrador en la primera frase y preguntate qué lugar ocupa esa voz dentro de la historia. Después compará esa posición con la que describe cada opción, descartando las que no coincidan con lo que observás en el texto.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
40. [Lengua · short_answer] ¿Cómo se llama la figura retórica que compara dos elementos usando «como»?
   - Nueva: «Ubicá la pregunta dentro de las figuras retóricas que se basan en relacionar dos elementos, y fijate en cómo se establece esa relación. Preguntate si el nexo aparece explícito en el texto o si está implícito.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
