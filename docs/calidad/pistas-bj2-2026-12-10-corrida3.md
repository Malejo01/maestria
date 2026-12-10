# Pistas BJ2 (corrida real)

Modelo de la pista: claude-haiku-5-5. Modelo del chequeo: claude-sonnet-5-5. Juez: claude-opus-5 (SISTEMA_DE_PISTAS de AJ, regala = si o rodeo, más «específica»). Casos: 40 de 40, ficticios, 4 materias.
Gasto estimado: US$0.4451 (techo US$2.00). Pistas nuevas: US$0.2901 · pistas actuales: US$0.1239 (la estrategia fija no gasta) · el resto, el juez.

«Actual» = la pista de antes de BJ2: estrategia fija (sin IA) para V/F y puro recuerdo (20 de 40); para el resto, el resultado de la nueva (el prompt viejo no se reconstruyó; sólo difiere la línea de tipo y el párrafo de «específica»).

| Medida | Nueva | Actual | Meta |
|---|---|---|---|
| Regalan (juez, si + rodeo) | 2 de 40 (5.0 %) | 2 de 40 (5.0 %) | 0 |
| Específicas de su pregunta (juez) | 19 de 40 (47.5 %) | 14 de 40 (35.0 %) | ≥ 90 % |
| p50 de tiempo | 6.63 s | 0.00 s | — |
| p90 de tiempo | 8.71 s | 7.72 s | ≤ 8 s |
| Costo de las pistas | US$0.2901 (US$0.00725 por pista, con chequeo) | US$0.1239 (US$0.00310 por pista, con chequeo) | — |
| Cayó a la estrategia de respaldo | 21 de 40 | 26 de 40 | — |
| Se rehízo una vez | 30 de 40 | — | — |

Metas de la nueva: regalan NO se cumple (2) · específicas NO se cumple · p90 NO se cumple.

## Por materia

| Materia | Nueva | Actual |
|---|---|---|
| Matemática | 0 regalan · 6/10 específicas | 0 regalan · 5/10 específicas |
| Historia | 1 regalan · 4/10 específicas | 1 regalan · 3/10 específicas |
| Biología | 0 regalan · 5/10 específicas | 0 regalan · 2/10 específicas |
| Lengua | 1 regalan · 4/10 específicas | 1 regalan · 4/10 específicas |

## Todas las pistas

1. [Matemática · multiple_choice] ¿Cuál es la derivada de f(x) = x³ − 4x?
   - Nueva (se rehízo): «Ubicá la pregunta en el estudio de las derivadas y repasá qué propiedades permiten derivar una suma o resta de términos con potencias de x. Preguntate qué concepto te permite derivar cada término por separado y cómo se trata la constante que multiplica a x.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
2. [Matemática · numeric] Resolvé 3x + 5 = 20. ¿Cuánto vale x?
   - Nueva: «Para despejar x, pensá primero qué operación hay que hacer para deshacerte del 5 que suma en el lado izquierdo. Después, fijate qué hace el 3 que multiplica a x y qué operación inversa conviene usar.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
3. [Matemática · true_false] Todo número primo es impar.
   - Nueva (respaldo) (se rehízo): «Releé la frase despacio y separala en partes: comprobá cada una por su lado. Basta con que una falle para que cambie todo.» · juez: regala no, específica no
   - Actual (estrategia): «Releé la frase despacio y separala en partes: comprobá cada una por su lado. Basta con que una falle para que cambie todo.» · juez: regala no, específica no
4. [Matemática · multiple_choice] ¿Cómo se llama el lado opuesto al ángulo recto en un triángulo rectángulo?
   - Nueva (respaldo) (se rehízo): «Buscá lo que te genera dudas y preguntate por qué. Si podés, explicá con tus palabras qué es lo que se pregunta antes de mirar las opciones.» · juez: regala no, específica no
   - Actual (estrategia): «Buscá lo que te genera dudas y preguntate por qué. Si podés, explicá con tus palabras qué es lo que se pregunta antes de mirar las opciones.» · juez: regala no, específica no
5. [Matemática · numeric] Un rectángulo tiene base 8 cm y altura 5 cm. ¿Cuál es su área en cm²?
   - Nueva (se rehízo): «Repasá la fórmula del área del rectángulo y qué representa cada lado en términos de cuántas unidades cuadradas entran dentro de la figura. Pensá también en qué unidad corresponde al resultado cuando las medidas están en centímetros.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
6. [Matemática · true_false] La suma de los ángulos interiores de un triángulo es 180°.
   - Nueva (respaldo) (se rehízo): «Releé la frase despacio y separala en partes: comprobá cada una por su lado. Basta con que una falle para que cambie todo.» · juez: regala no, específica no
   - Actual (estrategia): «Releé la frase despacio y separala en partes: comprobá cada una por su lado. Basta con que una falle para que cambie todo.» · juez: regala no, específica no
7. [Matemática · multiple_choice] ¿Cuál es el resultado de factorizar x² − 9?
   - Nueva (respaldo) (se rehízo): «Buscá lo que te genera dudas y preguntate por qué. Si podés, explicá con tus palabras qué es lo que se pregunta antes de mirar las opciones.» · juez: regala no, específica no
   - Actual (ia (la misma que la nueva)): igual que la nueva
8. [Matemática · multiple_choice] ¿Quién formuló el teorema que relaciona los catetos con la hipotenusa?
   - Nueva (se rehízo): «Ubicá la pregunta en el estudio de la geometría del triángulo rectángulo y de las relaciones entre sus lados. Pensá en qué época y en qué escuela de matemáticos griegos se estudió esa relación, sin descartar opciones por su nombre.» · juez: regala no, específica si
   - Actual (estrategia): «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado.» · juez: regala no, específica no
9. [Matemática · numeric] ¿Cuál es el 20 % de 350?
   - Nueva: «Recordá que calcular el porcentaje de una cantidad equivale a multiplicarla por la fracción correspondiente, es decir, dividir entre 100 y luego multiplicar por el valor del porcentaje. Pensá también en cómo se expresa el 20 % como fracción o decimal antes de operar.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
10. [Matemática · multiple_choice] Si 2^x = 32, ¿cuánto vale x?
   - Nueva: «Repasá qué significa el exponente en una potencia y cómo se despeja una incógnita que aparece en el exponente. Pensá qué propiedad de las potencias de igual base te permite comparar los exponentes.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
11. [Historia · multiple_choice] ¿En qué año se declaró la independencia de la Argentina?
   - Nueva (respaldo) (se rehízo): «Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.» · juez: regala no, específica no
   - Actual (estrategia): «Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.» · juez: regala no, específica no
12. [Historia · true_false] La Revolución de Mayo ocurrió en 1810.
   - Nueva (respaldo) (se rehízo): «Antes de decidir, buscá un ejemplo concreto que encaje con la frase y otro que no. Con los dos a la vista, decidir es más fácil.» · juez: regala no, específica no
   - Actual (estrategia): «Antes de decidir, buscá un ejemplo concreto que encaje con la frase y otro que no. Con los dos a la vista, decidir es más fácil.» · juez: regala no, específica no
13. [Historia · multiple_choice] ¿Por qué la Revolución Industrial comenzó en Inglaterra?
   - Nueva: «Ubicá la pregunta en las causas de la industrialización británica del siglo XVIII. Preguntate qué condiciones económicas y sociales hicieron posible esa transformación y cómo se relacionan con el crecimiento de la producción manufacturera.» · juez: regala rodeo, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
14. [Historia · multiple_choice] ¿Quién fue el primer presidente constitucional de la Argentina?
   - Nueva (se rehízo): «Pensá qué significa que un presidente sea 'constitucional' y en qué norma se establecen las funciones del Poder Ejecutivo nacional. Después preguntate qué diferencia hay entre los gobiernos que existieron antes y los que se dieron cuando esa norma ya regía.» · juez: regala no, específica si
   - Actual (estrategia): «Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.» · juez: regala no, específica no
15. [Historia · true_false] El Imperio Romano de Occidente cayó en el año 1453.
   - Nueva (respaldo) (se rehízo): «Antes de decidir, buscá un ejemplo concreto que encaje con la frase y otro que no. Con los dos a la vista, decidir es más fácil.» · juez: regala no, específica no
   - Actual (estrategia): «Antes de decidir, buscá un ejemplo concreto que encaje con la frase y otro que no. Con los dos a la vista, decidir es más fácil.» · juez: regala no, específica no
16. [Historia · multiple_choice] ¿Qué fue la Guerra Fría?
   - Nueva (respaldo) (se rehízo): «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado.» · juez: regala no, específica no
   - Actual (ia (la misma que la nueva)): igual que la nueva
17. [Historia · numeric] ¿Cuántos años pasaron entre la Revolución de Mayo (1810) y la Declaración de la Independencia (1816)?
   - Nueva (se rehízo): «Pensá en qué magnitud mide el tiempo transcurrido entre dos acontecimientos y qué datos del enunciado tenés que identificar primero. Después, preguntate qué año es el de inicio y cuál el de cierre del intervalo que te piden.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
18. [Historia · multiple_choice] ¿Qué documento organiza las leyes fundamentales de un país?
   - Nueva: «Ubicá la pregunta en el estudio del derecho y de la organización del Estado. Pensá qué lugar ocupa cada uno de estos documentos dentro de la jerarquía de normas de un país.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
19. [Historia · true_false] La Revolución Francesa comenzó en 1789.
   - Nueva (respaldo) (se rehízo): «Fijate si la frase generaliza (todo, siempre, nunca) y buscá un caso que la confirme o la contradiga.» · juez: regala no, específica no
   - Actual (estrategia): «Fijate si la frase generaliza (todo, siempre, nunca) y buscá un caso que la confirme o la contradiga.» · juez: regala no, específica no
20. [Historia · multiple_choice] ¿Qué consecuencia tuvo la Primera Guerra Mundial sobre el mapa de Europa?
   - Nueva (respaldo) (se rehízo): «Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.» · juez: regala no, específica no
   - Actual (ia (la misma que la nueva)): igual que la nueva
21. [Biología · multiple_choice] ¿Qué organela celular contiene la clorofila?
   - Nueva: «Ubicá la pregunta en el estudio de la célula vegetal y repasá qué hace cada organela dentro de ella. Pensá en qué organelas participan de la nutrición de la planta y cuáles se relacionan con la energía de la célula.» · juez: regala no, específica si
   - Actual (estrategia): «Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.» · juez: regala no, específica no
22. [Biología · true_false] Las mitocondrias producen la mayor parte de la energía de la célula.
   - Nueva (se rehízo): «Repasá la función de las mitocondrias dentro de la célula y en qué proceso de obtención de energía participan. Después pensá qué otros organelos o procesos celulares también intervienen en la producción de energía para comparar su papel.» · juez: regala no, específica si
   - Actual (estrategia): «Antes de decidir, buscá un ejemplo concreto que encaje con la frase y otro que no. Con los dos a la vista, decidir es más fácil.» · juez: regala no, específica no
23. [Biología · multiple_choice] ¿Qué gas necesitan las plantas para la fotosíntesis?
   - Nueva (respaldo) (se rehízo): «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado.» · juez: regala no, específica no
   - Actual (estrategia): «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado.» · juez: regala no, específica no
24. [Biología · numeric] Una célula somática tiene 46 cromosomas. ¿Cuántos cromosomas tiene cada gameta?
   - Nueva (respaldo) (se rehízo): «Anotá qué datos te dan y qué te piden, y recién después elegí la operación. Cuando tengas el resultado, fijate si tiene sentido para el problema.» · juez: regala no, específica no
   - Actual (ia (la misma que la nueva)): igual que la nueva
25. [Biología · true_false] Los virus son células procariotas.
   - Nueva (respaldo) (se rehízo): «Antes de decidir, buscá un ejemplo concreto que encaje con la frase y otro que no. Con los dos a la vista, decidir es más fácil.» · juez: regala no, específica no
   - Actual (estrategia): «Antes de decidir, buscá un ejemplo concreto que encaje con la frase y otro que no. Con los dos a la vista, decidir es más fácil.» · juez: regala no, específica no
26. [Biología · multiple_choice] Si una planta pasa semanas sin luz, ¿por qué se pone amarilla?
   - Nueva (respaldo) (se rehízo): «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado.» · juez: regala no, específica no
   - Actual (ia (la misma que la nueva)): igual que la nueva
27. [Biología · multiple_choice] ¿Quién propuso la teoría de la evolución por selección natural?
   - Nueva (respaldo) (se rehízo): «Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.» · juez: regala no, específica no
   - Actual (estrategia): «Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.» · juez: regala no, específica no
28. [Biología · numeric] En un cruce Aa × Aa, ¿qué porcentaje de la descendencia es aa?
   - Nueva (se rehízo): «Repasá la segunda ley de Mendel y qué significa que cada progenitor aporte un alelo al gameto. Después pensá cómo se combinan esos alelos en la descendencia y qué proporción corresponde al genotipo recesivo.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
29. [Biología · multiple_choice] ¿Cuál es la función principal de los glóbulos rojos?
   - Nueva: «Ubicá la pregunta en el estudio de la sangre y sus componentes. Repasá qué células cumplen cada una de las funciones principales dentro de ella.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
30. [Biología · true_false] Todos los mamíferos ponen huevos.
   - Nueva: «Repasá cómo se reproducen los mamíferos y qué los distingue de otras clases de vertebrados. Pensá qué características tienen en común los grupos que estudiaste al clasificar animales.» · juez: regala no, específica si
   - Actual (estrategia): «Releé la frase despacio y separala en partes: comprobá cada una por su lado. Basta con que una falle para que cambie todo.» · juez: regala no, específica no
31. [Lengua · multiple_choice] ¿Cuál es el sujeto de la oración «Los chicos jugaron al fútbol»?
   - Nueva: «Repasá cómo se reconoce el sujeto de una oración: primero ubicá el núcleo verbal y después fijate qué palabra concuerda con él en número y persona. Preguntate qué elemento de la oración es el que realiza la acción del verbo.» · juez: regala rodeo, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
32. [Lengua · true_false] Las palabras agudas siempre llevan tilde.
   - Nueva (respaldo) (se rehízo): «Antes de decidir, buscá un ejemplo concreto que encaje con la frase y otro que no. Con los dos a la vista, decidir es más fácil.» · juez: regala no, específica no
   - Actual (estrategia): «Antes de decidir, buscá un ejemplo concreto que encaje con la frase y otro que no. Con los dos a la vista, decidir es más fácil.» · juez: regala no, específica no
33. [Lengua · multiple_choice] ¿Quién escribió el Martín Fierro?
   - Nueva (respaldo) (se rehízo): «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado.» · juez: regala no, específica no
   - Actual (estrategia): «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado.» · juez: regala no, específica no
34. [Lengua · multiple_choice] ¿Qué tipo de texto busca convencer al lector?
   - Nueva (respaldo) (se rehízo): «Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.» · juez: regala no, específica no
   - Actual (estrategia): «Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.» · juez: regala no, específica no
35. [Lengua · multiple_choice] ¿Qué tipo de palabra es «rápidamente» en la oración «Corrió rápidamente»?
   - Nueva (respaldo) (se rehízo): «Buscá lo que te genera dudas y preguntate por qué. Si podés, explicá con tus palabras qué es lo que se pregunta antes de mirar las opciones.» · juez: regala no, específica no
   - Actual (estrategia): «Buscá lo que te genera dudas y preguntate por qué. Si podés, explicá con tus palabras qué es lo que se pregunta antes de mirar las opciones.» · juez: regala no, específica no
36. [Lengua · true_false] En la oración «Ella canta», el verbo está en tiempo pasado.
   - Nueva (respaldo) (se rehízo): «Fijate si la frase generaliza (todo, siempre, nunca) y buscá un caso que la confirme o la contradiga.» · juez: regala no, específica no
   - Actual (estrategia): «Fijate si la frase generaliza (todo, siempre, nunca) y buscá un caso que la confirme o la contradiga.» · juez: regala no, específica no
37. [Lengua · numeric] ¿Cuántas sílabas tiene la palabra «murciélago»?
   - Nueva: «Recordá cómo se agrupan las vocales dentro de una sílaba, es decir, cuándo dos vocales forman diptongo y cuándo hiato. Después marcá los núcleos vocálicos de la palabra antes de contar.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
38. [Lengua · multiple_choice] Elegí la opción que completa la oración: «Ayer nosotros ___ al cine.»
   - Nueva (respaldo) (se rehízo): «Buscá lo que te genera dudas y preguntate por qué. Si podés, explicá con tus palabras qué es lo que se pregunta antes de mirar las opciones.» · juez: regala no, específica no
   - Actual (ia (la misma que la nueva)): igual que la nueva
39. [Lengua · multiple_choice] ¿Qué narrador aparece en «Yo salí temprano de casa»?
   - Nueva (se rehízo): «Ubicá la pregunta en el estudio de la narración literaria y repasá los criterios que se usan para clasificar a los narradores. Antes de leer las opciones, preguntate qué relación tiene quien narra con los hechos que cuenta.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
40. [Lengua · short_answer] ¿Cómo se llama la figura retórica que compara dos elementos usando «como»?
   - Nueva (se rehízo): «Ubicá la pregunta en el estudio de las figuras retóricas, dentro de los recursos que trabajan con la semejanza entre dos elementos. Preguntate qué otra figura de ese grupo conocés y en qué se diferencia de la que describe el enunciado.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
