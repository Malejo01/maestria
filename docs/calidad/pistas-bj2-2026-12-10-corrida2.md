# Pistas BJ2 (corrida real)

Modelo de la pista y del chequeo: claude-haiku-5-5. Juez: claude-opus-5 (SISTEMA_DE_PISTAS de AJ, regala = si o rodeo, más «específica»). Casos: 40 de 40, ficticios, 4 materias.
Gasto estimado: US$0.1922 (techo US$2.00). Pistas nuevas: US$0.0328 · pistas actuales: US$0.0175 (la estrategia fija no gasta) · el resto, el juez.

«Actual» = la pista de antes de BJ2: estrategia fija (sin IA) para V/F y puro recuerdo (20 de 40); para el resto, el resultado de la nueva (el prompt viejo no se reconstruyó; sólo difiere la línea de tipo y el párrafo de «específica»).

| Medida | Nueva | Actual | Meta |
|---|---|---|---|
| Regalan (juez, si + rodeo) | 10 de 40 (25.0 %) | 3 de 40 (7.5 %) | 0 |
| Específicas de su pregunta (juez) | 32 de 40 (80.0 %) | 15 de 40 (37.5 %) | ≥ 90 % |
| p50 de tiempo | 3.56 s | 0.00 s | — |
| p90 de tiempo | 5.72 s | 5.39 s | ≤ 8 s |
| Costo de las pistas | US$0.0328 | US$0.0175 | — |
| Cayó a la estrategia de respaldo | 8 de 40 | 25 de 40 | — |
| Se rehízo una vez | 14 de 40 | — | — |

Metas de la nueva: regalan NO se cumple (10) · específicas NO se cumple · p90 SE CUMPLE.

## Por materia

| Materia | Nueva | Actual |
|---|---|---|
| Matemática | 1 regalan · 8/10 específicas | 1 regalan · 5/10 específicas |
| Historia | 2 regalan · 7/10 específicas | 0 regalan · 3/10 específicas |
| Biología | 4 regalan · 8/10 específicas | 1 regalan · 3/10 específicas |
| Lengua | 3 regalan · 9/10 específicas | 1 regalan · 4/10 específicas |

## Todas las pistas

1. [Matemática · multiple_choice] ¿Cuál es la derivada de f(x) = x³ − 4x?
   - Nueva: «Recordá las reglas de derivación para potencias y para una suma o resta de términos, y aplicalas término por término a x³ y a −4x. Fijate primero qué exponente baja al multiplicar y cuánto queda en la nueva potencia.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
2. [Matemática · numeric] Resolvé 3x + 5 = 20. ¿Cuánto vale x?
   - Nueva: «Para despejar x, primero pensá qué operación conviene hacer para sacar el 5 que está sumando de ambos lados. Después, fijate qué hace el 3 que multiplica a la x y cómo lo eliminás.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
3. [Matemática · true_false] Todo número primo es impar.
   - Nueva: «Repasá la definición de número primo y cuántos divisores tiene cada uno. Después fijate si esa definición alcanza para decidir qué se puede afirmar sobre su paridad.» · juez: regala no, específica si
   - Actual (estrategia): «Releé la frase despacio y separala en partes: comprobá cada una por su lado. Basta con que una falle para que cambie todo.» · juez: regala no, específica no
4. [Matemática · multiple_choice] ¿Cómo se llama el lado opuesto al ángulo recto en un triángulo rectángulo?
   - Nueva: «Repasá los nombres de los lados de un triángulo rectángulo y a cuál de ellos corresponde el ángulo recto. Después pensá cuál de los lados es el que queda enfrentado a ese ángulo.» · juez: regala no, específica si
   - Actual (estrategia): «Buscá lo que te genera dudas y preguntate por qué. Si podés, explicá con tus palabras qué es lo que se pregunta antes de mirar las opciones.» · juez: regala no, específica no
5. [Matemática · numeric] Un rectángulo tiene base 8 cm y altura 5 cm. ¿Cuál es su área en cm²?
   - Nueva: «Recordá la fórmula del área de un rectángulo y qué magnitudes del enunciado tenés que multiplicar. Fijate que las medidas dadas están en centímetros, así que el área va a salir en centímetros cuadrados.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
6. [Matemática · true_false] La suma de los ángulos interiores de un triángulo es 180°.
   - Nueva (respaldo) (se rehízo): «Releé la frase despacio y separala en partes: comprobá cada una por su lado. Basta con que una falle para que cambie todo.» · juez: regala no, específica no
   - Actual (estrategia): «Releé la frase despacio y separala en partes: comprobá cada una por su lado. Basta con que una falle para que cambie todo.» · juez: regala no, específica no
7. [Matemática · multiple_choice] ¿Cuál es el resultado de factorizar x² − 9?
   - Nueva (se rehízo): «Repasá los productos notables y fijate qué relación hay entre los dos términos de x² − 9 y sus raíces cuadradas. Después probá multiplicar cada opción con la propiedad distributiva y comprobá cuál te devuelve el polinomio original.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
8. [Matemática · multiple_choice] ¿Quién formuló el teorema que relaciona los catetos con la hipotenusa?
   - Nueva (se rehízo): «Ubicá el tema en la geometría de los triángulos rectángulos y en la historia de la matemática griega.» · juez: regala no, específica si
   - Actual (estrategia): «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado.» · juez: regala no, específica no
9. [Matemática · numeric] ¿Cuál es el 20 % de 350?
   - Nueva (respaldo) (se rehízo): «Anotá qué datos te dan y qué te piden, y recién después elegí la operación. Cuando tengas el resultado, fijate si tiene sentido para el problema.» · juez: regala no, específica no
   - Actual (ia (la misma que la nueva)): igual que la nueva
10. [Matemática · multiple_choice] Si 2^x = 32, ¿cuánto vale x?
   - Nueva: «Recordá qué significa una potencia con exponente desconocido y probá multiplicar el 2 por sí mismo hasta llegar a 32. Contá cuántas veces aparece el 2 en esa multiplicación para averiguar el exponente.» · juez: regala rodeo, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
11. [Historia · multiple_choice] ¿En qué año se declaró la independencia de la Argentina?
   - Nueva: «Ubicá la pregunta en el proceso que va desde la Revolución de Mayo hasta la organización del Estado nacional. Pensá qué diferencia hay entre el inicio de un proceso revolucionario y una declaración formal de independencia.» · juez: regala no, específica si
   - Actual (estrategia): «Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.» · juez: regala no, específica no
12. [Historia · true_false] La Revolución de Mayo ocurrió en 1810.
   - Nueva: «Repasá qué sucesos ocurrieron en Buenos Aires entre mayo de 1810 y el cabildo abierto, y ubicalos en el marco de la crisis de la monarquía española. Pensá cómo se relaciona la fecha con el proceso de independencia que estudiaste.» · juez: regala rodeo, específica si
   - Actual (estrategia): «Antes de decidir, buscá un ejemplo concreto que encaje con la frase y otro que no. Con los dos a la vista, decidir es más fácil.» · juez: regala no, específica no
13. [Historia · multiple_choice] ¿Por qué la Revolución Industrial comenzó en Inglaterra?
   - Nueva: «Ubicá el proceso en la Inglaterra del siglo XVIII y repasá el concepto de precondiciones, es decir, qué condiciones económicas y sociales tuvo que reunir ese país antes de industrializarse.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
14. [Historia · multiple_choice] ¿Quién fue el primer presidente constitucional de la Argentina?
   - Nueva: «Ubicá la pregunta en el proceso de organización nacional que siguió a la sanción de la Constitución de 1853. Preguntate qué diferencia hay entre un poder ejecutivo elegido según las normas constitucionales y los intentos de gobierno previos a esa norma.» · juez: regala no, específica si
   - Actual (estrategia): «Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.» · juez: regala no, específica no
15. [Historia · true_false] El Imperio Romano de Occidente cayó en el año 1453.
   - Nueva (respaldo) (se rehízo): «Antes de decidir, buscá un ejemplo concreto que encaje con la frase y otro que no. Con los dos a la vista, decidir es más fácil.» · juez: regala no, específica no
   - Actual (estrategia): «Antes de decidir, buscá un ejemplo concreto que encaje con la frase y otro que no. Con los dos a la vista, decidir es más fácil.» · juez: regala no, específica no
16. [Historia · multiple_choice] ¿Qué fue la Guerra Fría?
   - Nueva (respaldo) (se rehízo): «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado.» · juez: regala no, específica no
   - Actual (ia (la misma que la nueva)): igual que la nueva
17. [Historia · numeric] ¿Cuántos años pasaron entre la Revolución de Mayo (1810) y la Declaración de la Independencia (1816)?
   - Nueva: «Para una pregunta de cálculo temporal, identificá primero las dos fechas del enunciado y de qué proceso histórico forma parte cada una. Después pensá qué magnitud estás midiendo y cómo se calcula la distancia entre dos años.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
18. [Historia · multiple_choice] ¿Qué documento organiza las leyes fundamentales de un país?
   - Nueva (se rehízo): «Repasá la diferencia entre normas de distinto rango que integran el ordenamiento jurídico argentino y qué lugar ocupa cada una en la jerarquía.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
19. [Historia · true_false] La Revolución Francesa comenzó en 1789.
   - Nueva: «Repasá qué acontecimientos marcaron el inicio de la Revolución Francesa y en qué año ocurrieron. Pensá también en la crisis del Antiguo Régimen que la antecedió.» · juez: regala rodeo, específica si
   - Actual (estrategia): «Fijate si la frase generaliza (todo, siempre, nunca) y buscá un caso que la confirme o la contradiga.» · juez: regala no, específica no
20. [Historia · multiple_choice] ¿Qué consecuencia tuvo la Primera Guerra Mundial sobre el mapa de Europa?
   - Nueva (respaldo) (se rehízo): «Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.» · juez: regala no, específica no
   - Actual (ia (la misma que la nueva)): igual que la nueva
21. [Biología · multiple_choice] ¿Qué organela celular contiene la clorofila?
   - Nueva: «Ubicá la pregunta en el estudio de la célula vegetal y repasá la función que cumple cada organela en la fotosíntesis. Pensá qué estructura de la célula se encarga de captar la luz para producir alimento.» · juez: regala rodeo, específica si
   - Actual (estrategia): «Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.» · juez: regala no, específica no
22. [Biología · true_false] Las mitocondrias producen la mayor parte de la energía de la célula.
   - Nueva (respaldo) (se rehízo): «Antes de decidir, buscá un ejemplo concreto que encaje con la frase y otro que no. Con los dos a la vista, decidir es más fácil.» · juez: regala no, específica no
   - Actual (estrategia): «Antes de decidir, buscá un ejemplo concreto que encaje con la frase y otro que no. Con los dos a la vista, decidir es más fácil.» · juez: regala no, específica no
23. [Biología · multiple_choice] ¿Qué gas necesitan las plantas para la fotosíntesis?
   - Nueva: «Recordá qué entra por las estomas de las hojas durante la fotosíntesis y qué gas sale como resultado. Pensá en la ecuación general de la fotosíntesis y en qué reactivos la componen.» · juez: regala rodeo, específica si
   - Actual (estrategia): «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado.» · juez: regala no, específica no
24. [Biología · numeric] Una célula somática tiene 46 cromosomas. ¿Cuántos cromosomas tiene cada gameta?
   - Nueva (se rehízo): «Repasá qué tipo de división celular da origen a las gametas y qué pasa con el número de cromosomas en ese proceso. Preguntate si la gameta conserva la misma cantidad de cromosomas que la célula somática o si se reduce, y por qué eso es necesario para la fecundación.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
25. [Biología · true_false] Los virus son células procariotas.
   - Nueva: «Repasá qué características tienen las células procariotas, como la presencia o ausencia de núcleo y de organelas, y cómo se comparan con la estructura de los virus. Pensá también si los virus están formados por células o por otra organización.» · juez: regala rodeo, específica si
   - Actual (estrategia): «Antes de decidir, buscá un ejemplo concreto que encaje con la frase y otro que no. Con los dos a la vista, decidir es más fácil.» · juez: regala no, específica no
26. [Biología · multiple_choice] Si una planta pasa semanas sin luz, ¿por qué se pone amarilla?
   - Nueva (respaldo) (se rehízo): «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado.» · juez: regala no, específica no
   - Actual (ia (la misma que la nueva)): igual que la nueva
27. [Biología · multiple_choice] ¿Quién propuso la teoría de la evolución por selección natural?
   - Nueva: «Ubicá la pregunta en el tema de la historia de las ideas sobre la evolución de los seres vivos y pensá qué científicos del siglo XIX trabajaron sobre el origen de las especies.» · juez: regala no, específica si
   - Actual (estrategia): «Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.» · juez: regala no, específica no
28. [Biología · numeric] En un cruce Aa × Aa, ¿qué porcentaje de la descendencia es aa?
   - Nueva: «Repasá la primera ley de Mendel y cómo se combinan los alelos de cada progenitor en los gametas durante la meiosis. Después armá un cuadro de Punnett con todas las combinaciones posibles y contá cuántas corresponden al genotipo aa.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
29. [Biología · multiple_choice] ¿Cuál es la función principal de los glóbulos rojos?
   - Nueva (se rehízo): «Ubicá la pregunta en el estudio de la sangre y repasá qué función cumple cada uno de sus componentes celulares. Preguntate qué necesitan las células del cuerpo para obtener energía y cómo llega esa sustancia hasta ellas.» · juez: regala rodeo, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
30. [Biología · true_false] Todos los mamíferos ponen huevos.
   - Nueva: «Repasá cómo se reproducen los mamíferos y qué los distingue de otras clases de vertebrados. Pensá qué características reproductivas comparten la mayoría de los grupos de vertebrados que estudiaste.» · juez: regala no, específica si
   - Actual (estrategia): «Releé la frase despacio y separala en partes: comprobá cada una por su lado. Basta con que una falle para que cambie todo.» · juez: regala no, específica no
31. [Lengua · multiple_choice] ¿Cuál es el sujeto de la oración «Los chicos jugaron al fútbol»?
   - Nueva (respaldo) (se rehízo): «Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.» · juez: regala no, específica no
   - Actual (ia (la misma que la nueva)): igual que la nueva
32. [Lengua · true_false] Las palabras agudas siempre llevan tilde.
   - Nueva: «Repasá la regla de acentuación de las palabras agudas y qué condición tiene que cumplir una palabra para llevar tilde. Preguntate qué papel cumple la terminación en esa clasificación.» · juez: regala no, específica si
   - Actual (estrategia): «Antes de decidir, buscá un ejemplo concreto que encaje con la frase y otro que no. Con los dos a la vista, decidir es más fácil.» · juez: regala no, específica no
33. [Lengua · multiple_choice] ¿Quién escribió el Martín Fierro?
   - Nueva: «Ubicá la pregunta en la literatura gauchesca argentina del siglo XIX y repasá qué autores de ese período escribieron poesía sobre la vida del campo. Después comprobá cuál de las opciones corresponde a ese movimiento y a su época.» · juez: regala no, específica si
   - Actual (estrategia): «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado.» · juez: regala no, específica no
34. [Lengua · multiple_choice] ¿Qué tipo de texto busca convencer al lector?
   - Nueva: «Ubicá la pregunta en el estudio de los tipos textuales según su intención comunicativa. Repasá qué propósito tiene cada uno y compará cuál de ellos se organiza para defender una tesis.» · juez: regala rodeo, específica si
   - Actual (estrategia): «Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.» · juez: regala no, específica no
35. [Lengua · multiple_choice] ¿Qué tipo de palabra es «rápidamente» en la oración «Corrió rápidamente»?
   - Nueva: «Repasá las clases de palabras y qué función cumple cada una dentro de la oración, especialmente cuál modifica al verbo. Preguntate qué elemento de «Corrió rápidamente» expresa cómo se realizó la acción.» · juez: regala rodeo, específica si
   - Actual (estrategia): «Buscá lo que te genera dudas y preguntate por qué. Si podés, explicá con tus palabras qué es lo que se pregunta antes de mirar las opciones.» · juez: regala no, específica no
36. [Lengua · true_false] En la oración «Ella canta», el verbo está en tiempo pasado.
   - Nueva (se rehízo): «Repasá los tiempos verbales del modo indicativo y cómo se distingue el presente del pretérito. Preguntate qué marca la terminación de la forma verbal «canta» para ubicarla en el momento en que ocurre la acción.» · juez: regala no, específica si
   - Actual (estrategia): «Fijate si la frase generaliza (todo, siempre, nunca) y buscá un caso que la confirme o la contradiga.» · juez: regala no, específica no
37. [Lengua · numeric] ¿Cuántas sílabas tiene la palabra «murciélago»?
   - Nueva: «Antes de contar, repasá cómo se forman los grupos de vocales y cuándo dos vocales juntas se pronuncian en una misma sílaba (diptongo) o en sílabas distintas (hiato). Recordá que cada sílaba tiene un único núcleo vocálico, así que buscá cuántos núcleos tiene la palabra.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
38. [Lengua · multiple_choice] Elegí la opción que completa la oración: «Ayer nosotros ___ al cine.»
   - Nueva: «Fijate qué momento del tiempo señala el adverbio «ayer» y preguntate si la acción ya terminó o si estaba en curso.» · juez: regala rodeo, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
39. [Lengua · multiple_choice] ¿Qué narrador aparece en «Yo salí temprano de casa»?
   - Nueva: «Empezá por identificar la persona gramatical con la que está escrito el texto y qué relación tiene quien narra con lo que cuenta. Después repasá las distintas categorías de narrador según su participación en la historia.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
40. [Lengua · short_answer] ¿Cómo se llama la figura retórica que compara dos elementos usando «como»?
   - Nueva: «Ubicá la pregunta en el estudio de las figuras retóricas del lenguaje literario y pensá cuáles establecen una relación de semejanza entre dos términos. Después comparalas con la metáfora y preguntate cómo se conectan los elementos en cada una.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
