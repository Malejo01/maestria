# Pistas BJ2 (corrida real)

Modelo de la pista: claude-haiku-5-5. Modelo del chequeo: claude-sonnet-5-5. Juez: claude-opus-5 (SISTEMA_DE_PISTAS de AJ, regala = si o rodeo, más «específica»). Casos: 40 de 40, ficticios, 4 materias.
Gasto estimado: US$0.4321 (techo US$0.60). Pistas nuevas: US$0.2758 · pistas actuales: US$0.1147 (la estrategia fija no gasta) · el resto, el juez.

«Actual» = la pista de antes de BJ2: estrategia fija (sin IA) para V/F y puro recuerdo (20 de 40); para el resto, el resultado de la nueva (el prompt viejo no se reconstruyó; sólo difiere la línea de tipo y el párrafo de «específica»).

| Medida | Nueva | Actual | Meta |
|---|---|---|---|
| Regalan (juez, si + rodeo) | 4 de 40 (10.0 %) | 2 de 40 (5.0 %) | 0 |
| Específicas de su pregunta (juez) | 19 de 40 (47.5 %) | 12 de 40 (30.0 %) | ≥ 90 % |
| p50 de tiempo | 5.72 s | 0.00 s | — |
| p90 de tiempo | 6.84 s | 6.09 s | ≤ 8 s |
| Costo de las pistas | US$0.2758 (US$0.00690 por pista, con chequeo) | US$0.1147 (US$0.00287 por pista, con chequeo) | — |
| Cayó a la estrategia de respaldo | 21 de 40 | 28 de 40 | — |
| Se rehízo una vez | 28 de 40 | — | — |

Metas de la nueva: regalan NO se cumple (4) · específicas NO se cumple · p90 SE CUMPLE.

## Por materia

| Materia | Nueva | Actual |
|---|---|---|
| Matemática | 1 regalan · 5/10 específicas | 0 regalan · 4/10 específicas |
| Historia | 1 regalan · 4/10 específicas | 1 regalan · 3/10 específicas |
| Biología | 1 regalan · 6/10 específicas | 1 regalan · 3/10 específicas |
| Lengua | 1 regalan · 4/10 específicas | 0 regalan · 2/10 específicas |

## Todas las pistas

1. [Matemática · multiple_choice] ¿Cuál es la derivada de f(x) = x³ − 4x?
   - Nueva: «Repasá las reglas de derivación para potencias y para la suma o resta de funciones. Pensá qué pasa con cada término de f(x) por separado, empezando por cómo se deriva x elevado a un exponente.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
2. [Matemática · numeric] Resolvé 3x + 5 = 20. ¿Cuánto vale x?
   - Nueva: «Para despejar x, primero pensá qué operación hay que hacer con el 5 que está sumando de un lado de la igualdad. Después, mirá qué operación deshace la multiplicación por 3.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
3. [Matemática · true_false] Todo número primo es impar.
   - Nueva (respaldo) (se rehízo): «Releé la frase despacio y separala en partes: comprobá cada una por su lado. Basta con que una falle para que cambie todo.» · juez: regala no, específica no
   - Actual (estrategia): «Releé la frase despacio y separala en partes: comprobá cada una por su lado. Basta con que una falle para que cambie todo.» · juez: regala no, específica no
4. [Matemática · multiple_choice] ¿Cómo se llama el lado opuesto al ángulo recto en un triángulo rectángulo?
   - Nueva (se rehízo): «Ubicá la pregunta en el estudio de los triángulos y sus elementos, y repasá cómo se nombran los lados de un triángulo rectángulo según el ángulo al que pertenecen. Pensá qué lado queda enfrentado al ángulo de 90 grados y con qué nombre lo identifica el programa de geometría.» · juez: regala rodeo, específica si
   - Actual (estrategia): «Buscá lo que te genera dudas y preguntate por qué. Si podés, explicá con tus palabras qué es lo que se pregunta antes de mirar las opciones.» · juez: regala no, específica no
5. [Matemática · numeric] Un rectángulo tiene base 8 cm y altura 5 cm. ¿Cuál es su área en cm²?
   - Nueva: «Repasá la fórmula del área de un rectángulo y qué medidas del enunciado corresponden a la base y a la altura. Pensá qué significa que el área se mida en unidades cuadradas.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
6. [Matemática · true_false] La suma de los ángulos interiores de un triángulo es 180°.
   - Nueva (respaldo) (se rehízo): «Releé la frase despacio y separala en partes: comprobá cada una por su lado. Basta con que una falle para que cambie todo.» · juez: regala no, específica no
   - Actual (estrategia): «Releé la frase despacio y separala en partes: comprobá cada una por su lado. Basta con que una falle para que cambie todo.» · juez: regala no, específica no
7. [Matemática · multiple_choice] ¿Cuál es el resultado de factorizar x² − 9?
   - Nueva (respaldo) (se rehízo): «Buscá lo que te genera dudas y preguntate por qué. Si podés, explicá con tus palabras qué es lo que se pregunta antes de mirar las opciones.» · juez: regala no, específica no
   - Actual (ia (la misma que la nueva)): igual que la nueva
8. [Matemática · multiple_choice] ¿Quién formuló el teorema que relaciona los catetos con la hipotenusa?
   - Nueva (respaldo) (se rehízo): «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado.» · juez: regala no, específica no
   - Actual (estrategia): «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado.» · juez: regala no, específica no
9. [Matemática · numeric] ¿Cuál es el 20 % de 350?
   - Nueva: «Recordá que calcular un porcentaje es lo mismo que hallar una fracción de la cantidad, y que el 20 % equivale a 20 de cada 100. Pensá cómo podrías dividir 350 en partes de 100 para encontrar esa fracción.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
10. [Matemática · multiple_choice] Si 2^x = 32, ¿cuánto vale x?
   - Nueva (respaldo) (se rehízo): «Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.» · juez: regala no, específica no
   - Actual (ia (la misma que la nueva)): igual que la nueva
11. [Historia · multiple_choice] ¿En qué año se declaró la independencia de la Argentina?
   - Nueva (respaldo) (se rehízo): «Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.» · juez: regala no, específica no
   - Actual (estrategia): «Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.» · juez: regala no, específica no
12. [Historia · true_false] La Revolución de Mayo ocurrió en 1810.
   - Nueva (respaldo) (se rehízo): «Antes de decidir, buscá un ejemplo concreto que encaje con la frase y otro que no. Con los dos a la vista, decidir es más fácil.» · juez: regala no, específica no
   - Actual (estrategia): «Antes de decidir, buscá un ejemplo concreto que encaje con la frase y otro que no. Con los dos a la vista, decidir es más fácil.» · juez: regala no, específica no
13. [Historia · multiple_choice] ¿Por qué la Revolución Industrial comenzó en Inglaterra?
   - Nueva: «Ubicá la pregunta en el estudio de las causas de la Revolución Industrial en Gran Bretaña durante el siglo XVIII. Preguntate qué condiciones económicas y sociales hicieron posible el cambio allí antes que en otros países europeos.» · juez: regala rodeo, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
14. [Historia · multiple_choice] ¿Quién fue el primer presidente constitucional de la Argentina?
   - Nueva (se rehízo): «Ubicá la pregunta en el proceso de organización nacional posterior a 1852 y repasá qué se entiende por presidente constitucional frente a los gobiernos previos a la sanción de la Constitución.» · juez: regala no, específica si
   - Actual (estrategia): «Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.» · juez: regala no, específica no
15. [Historia · true_false] El Imperio Romano de Occidente cayó en el año 1453.
   - Nueva (respaldo) (se rehízo): «Antes de decidir, buscá un ejemplo concreto que encaje con la frase y otro que no. Con los dos a la vista, decidir es más fácil.» · juez: regala no, específica no
   - Actual (estrategia): «Antes de decidir, buscá un ejemplo concreto que encaje con la frase y otro que no. Con los dos a la vista, decidir es más fácil.» · juez: regala no, específica no
16. [Historia · multiple_choice] ¿Qué fue la Guerra Fría?
   - Nueva (respaldo) (se rehízo): «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado.» · juez: regala no, específica no
   - Actual (ia (la misma que la nueva)): igual que la nueva
17. [Historia · numeric] ¿Cuántos años pasaron entre la Revolución de Mayo (1810) y la Declaración de la Independencia (1816)?
   - Nueva: «Recordá que para medir cuánto dura un proceso histórico hay que comparar la fecha en que empieza con la fecha en que termina. Pensá qué magnitud te pide la pregunta y qué dos años del enunciado tenés que relacionar.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
18. [Historia · multiple_choice] ¿Qué documento organiza las leyes fundamentales de un país?
   - Nueva: «Ubicá la pregunta en el estudio de la organización del Estado y de las normas según su jerarquía. Compará qué alcance tiene cada tipo de norma dentro del ordenamiento jurídico.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
19. [Historia · true_false] La Revolución Francesa comenzó en 1789.
   - Nueva (respaldo) (se rehízo): «Fijate si la frase generaliza (todo, siempre, nunca) y buscá un caso que la confirme o la contradiga.» · juez: regala no, específica no
   - Actual (estrategia): «Fijate si la frase generaliza (todo, siempre, nunca) y buscá un caso que la confirme o la contradiga.» · juez: regala no, específica no
20. [Historia · multiple_choice] ¿Qué consecuencia tuvo la Primera Guerra Mundial sobre el mapa de Europa?
   - Nueva (respaldo) (se rehízo): «Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.» · juez: regala no, específica no
   - Actual (ia (la misma que la nueva)): igual que la nueva
21. [Biología · multiple_choice] ¿Qué organela celular contiene la clorofila?
   - Nueva (respaldo) (se rehízo): «Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.» · juez: regala no, específica no
   - Actual (estrategia): «Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.» · juez: regala no, específica no
22. [Biología · true_false] Las mitocondrias producen la mayor parte de la energía de la célula.
   - Nueva (se rehízo): «Repasá qué estructuras celulares participan en la respiración celular y cómo se obtiene la energía que usa la célula. Pensá también qué otros organelos o procesos intervienen en el metabolismo energético para comparar su aporte.» · juez: regala no, específica si
   - Actual (estrategia): «Antes de decidir, buscá un ejemplo concreto que encaje con la frase y otro que no. Con los dos a la vista, decidir es más fácil.» · juez: regala no, específica no
23. [Biología · multiple_choice] ¿Qué gas necesitan las plantas para la fotosíntesis?
   - Nueva (se rehízo): «Ubicá la pregunta en el estudio de la nutrición de las plantas y del proceso de fotosíntesis. Desde ahí, pensá en qué papel cumple cada gas en ese proceso y cuál de ellos participa directamente.» · juez: regala no, específica si
   - Actual (estrategia): «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado.» · juez: regala no, específica no
24. [Biología · numeric] Una célula somática tiene 46 cromosomas. ¿Cuántos cromosomas tiene cada gameta?
   - Nueva (se rehízo): «Pensá en qué proceso de división celular produce las gametas y en cómo cambia la cantidad de cromosomas entre la célula madre y las células hijas. Preguntate qué pasa con los pares de cromosomas homólogos durante ese proceso.» · juez: regala no, específica si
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
   - Nueva: «Repasá las proporciones de la segunda ley de Mendel y cómo se combinan los alelos de cada progenitor al formar los gametas. Armá el cuadro de Punnett con los gametas de ambos padres y contá cuántos cigotas tienen los dos alelos recesivos.» · juez: regala rodeo, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
29. [Biología · multiple_choice] ¿Cuál es la función principal de los glóbulos rojos?
   - Nueva: «Ubicá la pregunta en el estudio de la sangre y sus componentes. Repasá qué células cumplen cada una de las funciones principales que aparecen en el tema.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
30. [Biología · true_false] Todos los mamíferos ponen huevos.
   - Nueva: «Repasá cómo se reproducen los mamíferos y qué los distingue de otras clases de vertebrados. Pensá qué características comparten los mamíferos en general.» · juez: regala no, específica si
   - Actual (estrategia): «Releé la frase despacio y separala en partes: comprobá cada una por su lado. Basta con que una falle para que cambie todo.» · juez: regala no, específica no
31. [Lengua · multiple_choice] ¿Cuál es el sujeto de la oración «Los chicos jugaron al fútbol»?
   - Nueva (respaldo) (se rehízo): «Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.» · juez: regala no, específica no
   - Actual (ia (la misma que la nueva)): igual que la nueva
32. [Lengua · true_false] Las palabras agudas siempre llevan tilde.
   - Nueva (respaldo) (se rehízo): «Antes de decidir, buscá un ejemplo concreto que encaje con la frase y otro que no. Con los dos a la vista, decidir es más fácil.» · juez: regala no, específica no
   - Actual (estrategia): «Antes de decidir, buscá un ejemplo concreto que encaje con la frase y otro que no. Con los dos a la vista, decidir es más fácil.» · juez: regala no, específica no
33. [Lengua · multiple_choice] ¿Quién escribió el Martín Fierro?
   - Nueva (respaldo) (se rehízo): «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado.» · juez: regala no, específica no
   - Actual (estrategia): «Descartá primero las opciones que sabés que no van y después comparás las que quedan con lo que pide el enunciado.» · juez: regala no, específica no
34. [Lengua · multiple_choice] ¿Qué tipo de texto busca convencer al lector?
   - Nueva (se rehízo): «Ubicá la pregunta en el estudio de los tipos textuales y de las intenciones comunicativas que puede tener un texto. Repasá cómo se distinguen entre sí por el propósito que persiguen con el lector.» · juez: regala no, específica si
   - Actual (estrategia): «Releé qué te pide exactamente el enunciado y probá cada opción contra eso, una por una, sin quedarte con la primera que suena bien.» · juez: regala no, específica no
35. [Lengua · multiple_choice] ¿Qué tipo de palabra es «rápidamente» en la oración «Corrió rápidamente»?
   - Nueva (respaldo) (se rehízo): «Buscá lo que te genera dudas y preguntate por qué. Si podés, explicá con tus palabras qué es lo que se pregunta antes de mirar las opciones.» · juez: regala no, específica no
   - Actual (estrategia): «Buscá lo que te genera dudas y preguntate por qué. Si podés, explicá con tus palabras qué es lo que se pregunta antes de mirar las opciones.» · juez: regala no, específica no
36. [Lengua · true_false] En la oración «Ella canta», el verbo está en tiempo pasado.
   - Nueva: «Repasá cómo se conjuga el verbo cantar en presente y en pasado, y qué terminaciones indican cada tiempo. Fijate en la terminación de la forma verbal «canta» para ubicar su tiempo.» · juez: regala rodeo, específica si
   - Actual (estrategia): «Fijate si la frase generaliza (todo, siempre, nunca) y buscá un caso que la confirme o la contradiga.» · juez: regala no, específica no
37. [Lengua · numeric] ¿Cuántas sílabas tiene la palabra «murciélago»?
   - Nueva: «Pensá en la sílaba como cada golpe de voz al pronunciar una palabra, y repasá cuándo dos vocales seguidas forman una sola sílaba (diptongo) o quedan separadas (hiato). Después, pronunciá la palabra despacio y marcá cada golpe de voz.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
38. [Lengua · multiple_choice] Elegí la opción que completa la oración: «Ayer nosotros ___ al cine.»
   - Nueva (respaldo) (se rehízo): «Buscá lo que te genera dudas y preguntate por qué. Si podés, explicá con tus palabras qué es lo que se pregunta antes de mirar las opciones.» · juez: regala no, específica no
   - Actual (ia (la misma que la nueva)): igual que la nueva
39. [Lengua · multiple_choice] ¿Qué narrador aparece en «Yo salí temprano de casa»?
   - Nueva (se rehízo): «Repasá las categorías de narrador según su relación con la historia y la persona gramatical con la que se presenta. Preguntate primero qué lugar ocupa quien narra frente a los hechos: si participa de ellos, si solo los observa o si sabe lo que piensan todos los personajes.» · juez: regala no, específica si
   - Actual (ia (la misma que la nueva)): igual que la nueva
40. [Lengua · short_answer] ¿Cómo se llama la figura retórica que compara dos elementos usando «como»?
   - Nueva (respaldo) (se rehízo): «Releé el enunciado y marcá qué tipo de dato te piden (un nombre, un término, un lugar). Después buscá en tu memoria dónde te lo cruzaste.» · juez: regala no, específica no
   - Actual (ia (la misma que la nueva)): igual que la nueva
