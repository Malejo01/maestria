# Calidad de las preguntas — 2026-11-30

- **Modo:** evaluador externo (agente-externo) — hallazgos importados; calibrá el evaluador externo con `calibrate.ts --importar-hallazgos`
- **Generador:** el de cada archivo (no se regeneró) · **Evaluador:** externo:agente-externo
- **Gasto:** Gemini USD 0.0000 · Claude USD 0.0000 · total USD 0.0000 (techo USD 2.0000)
- **Atención:** Sin casos de calibración propios (el fixture sólo cubre la persona de Superior): primario-docente-multimateria, primario-inicial-matematica, secundario-historia, secundario-lengua. Sus hallazgos del evaluador son una opinión sin calibrar, no una medición.
- **Atención:** Este informe no pasó por la calibración de esta corrida: no lo cites como medición de calidad de Claude.

## Por persona

| Persona | Cuestionarios | Preguntas | critical | major | minor | Sin hallazgos | Sin major ni critical |
|---|---|---|---|---|---|---|---|
| Docente de primaria — Primario, multi-materia | 6/6 | 30 | 0 | 8 | 4 | 60% | 73% |
| Alumno de 1º/2º grado — Primario, Matemática | 6/6 | 30 | 3 | 5 | 1 | 77% | 77% |
| Profesor de Historia — Secundario | 6/6 | 30 | 0 | 12 | 0 | 60% | 60% |
| Profesora de Lengua — Secundario | 6/6 | 30 | 0 | 29 | 1 | 23% | 27% |
| Profesor de Matemática — Superior, Tecnicatura en Análisis de Sistemas | 4/4 | 20 | 1 | 13 | 2 | 25% | 35% |

### Hallazgos por dimensión

| Persona | adecuacion_nivel | correccion_disciplinar | calidad_distractores | adecuacion_programa | situacion_profesional | higiene_formato |
|---|---|---|---|---|---|---|
| Docente de primaria — Primario, multi-materia | 0 | 8 | 3 | 1 | — | 0 |
| Alumno de 1º/2º grado — Primario, Matemática | 5 | 2 | 1 | 1 | — | 0 |
| Profesor de Historia — Secundario | 0 | 4 | 8 | 0 | — | 0 |
| Profesora de Lengua — Secundario | 0 | 5 | 8 | 17 | — | 0 |
| Profesor de Matemática — Superior, Tecnicatura en Análisis de Sistemas | 0 | 3 | 1 | 1 | 11 | 0 |

_«—» = dimensión que no se evaluó (no aplica al nivel o no hubo evaluador); 0 = se evaluó y no hubo hallazgos. `higiene_formato` la resuelve el lint._

## Docente de primaria — Primario, multi-materia

Primario, 4to Año · materias: Educación Artística, Matemática · tipos: multiple_choice, true_false, short_answer · intermedio/mixto

30 preguntas en 6 cuestionario(s). Gasto: Gemini USD 0.0000, Claude USD 0.0000.

Resumen del evaluador:
> Hay equilibrio entre Educación Artística (15) y Matemática (15), y las cuentas son correctas (12.500, 11.000, 26.000, 840, 2·3·5). Los defectos son de dato y de redacción: el acompañamiento del baile del suri parece inventado, "dinámica" no está en el programa y dos explicaciones de valor posicional se equivocan de lugar (idx 16 y 19, mismo error). Hay repetición: las preguntas 3 y 4 (patrimonio), 15, 16 y 19 (valor posicional) y 17 y 18 (qué operación) preguntan lo mismo. Los distractores de arte siguen siendo absurdos en 2 y 23.

### Ejemplos (los más graves, con la pregunta completa)

**Pregunta 3** (cuestionario 1, Educación Artística)

> **multiple_choice** — Si queremos organizar una muestra con los dibujos de todos los alumnos del grado para que las familias los vean, ¿en qué lugar de la escuela sería mejor exhibirlos para que tengan mayor visibilidad?
> - Dentro de un armario cerrado
> - **(correcta)** En el pasillo de entrada
> - Debajo de los bancos
> - En la sala de profesores
> Explicación: Pensar en el lugar de exhibición es parte de entender cómo circula el arte. Un pasillo principal o el salón de actos permite que más personas disfruten de las producciones.

- **major** · calidad_distractores · evaluador: "Dentro de un armario cerrado", "debajo de los bancos" y "sala de profesores" son absurdos y la correcta es obvia.

**Pregunta 11** (cuestionario 3, Educación Artística)

> **multiple_choice** — En el ritual del baile del suri, los bailarines imitan los movimientos de un ave. ¿Qué elemento es fundamental para acompañar este ritmo?
> - El uso de instrumentos de viento como la flauta traversa.
> - **(correcta)** El sonido constante de tambores y cascabeles en los pies.
> - La utilización de guitarras eléctricas para marcar el paso.
> - El acompañamiento de un piano que sigue la melodía principal.
> Explicación: ¡Muy bien pensado! Los cascabeles y tambores son claves en las danzas rituales para marcar el pulso. Recuerda que estos instrumentos ayudan a conectar el movimiento del cuerpo con la música de la comunidad.

- **major** · correccion_disciplinar · evaluador: "Cascabeles en los pies" y "flauta traversa" como dato del baile del suri son datos con apariencia de dato que no se pueden sostener (el acompañamiento es de cajas, erke y quena).

**Pregunta 12** (cuestionario 3, Educación Artística)

> **multiple_choice** — Un alumno escribe: 'En la Marcha a la Bandera, la música suena igual de fuerte y rápida todo el tiempo para que sea fácil de marchar'. ¿Qué concepto musical deberíamos trabajar con él para que comprenda mejor esta pieza?
> - **(correcta)** La dinámica y el carácter musical
> - La duración de los silencios
> - La afinación de los instrumentos
> - La altura de las notas musicales
> Explicación: Es normal que los alumnos asocien marchas solo con ritmo constante. Podemos ayudarlos a descubrir que, aunque el pulso sea firme, existen variaciones en la intensidad y el carácter que le dan sentido patriótico y emotivo a la obra.

- **major** · adecuacion_programa · evaluador: "Dinámica y carácter musical" no figura entre los contenidos de Música de 4to (escala tonal, motivos melódicos, tónica y dominante, ritmo, estructura, texturas).

## Alumno de 1º/2º grado — Primario, Matemática

Primario, 1er Año · materias: Matemática · tipos: multiple_choice, true_false · basico/mixto

30 preguntas en 6 cuestionario(s). Gasto: Gemini USD 0.0000, Claude USD 0.0000.

Resumen del evaluador:
> La mayoría de las 30 preguntas está bien escrita, en programa y con respuesta correcta; los cálculos de sumar 10, descomponer en dieces y unos y comparar números están limpios. Los defectos que quedan son de vocabulario: "cardinalidad" y "colecciones equivalentes" siguen apareciendo, y la respuesta depende de leerlas. También hay una pregunta con respuesta no determinada (idx 1) y una en que el enunciado ya contiene la respuesta (idx 4).

### Ejemplos (los más graves, con la pregunta completa)

**Pregunta 2** (cuestionario 1, Matemática)

> **multiple_choice** — Si un cono de helado 🍦 está arriba de la mesa y tu vaso de agua 💧 está abajo, ¿qué objeto está en la posición más baja?
> - La silla del aula 🪑
> - **(correcta)** El vaso de agua 💧
> - La mesa de madera 🪵
> - El cono de helado 🍦
> Explicación: ¡Muy bien! Observar dónde están las cosas nos ayuda a entender mejor el espacio. El vaso está debajo de la mesa, por eso es el que está más abajo.

- **critical** · correccion_disciplinar · evaluador: Con un cono arriba de la mesa y un vaso "abajo", no queda determinado qué objeto está más bajo: la silla y la mesa también son opciones defendibles.
- **major** · adecuacion_nivel · evaluador: Una oración de 25 palabras con dos posiciones y una pregunta por la "más baja" supera a un lector de 6 años.

**Pregunta 16** (cuestionario 4, Matemática)

> **multiple_choice** — Si tienes 5 manzanas 🍎 y tu amigo tiene 5 peras 🍐, ¿qué podemos decir de estas colecciones?
> - El amigo tiene más frutas 🍐
> - No se pueden comparar 🚫
> - Tú tienes más frutas 🍎
> - **(correcta)** Las colecciones son equivalentes ⚖️
> Explicación: ¡Muy bien! Cuando dos grupos tienen la misma cantidad de elementos, decimos que son colecciones equivalentes, aunque las frutas sean distintas.

- **critical** · adecuacion_nivel · evaluador: La respuesta correcta depende de leer "colecciones equivalentes", palabras que un chico de 6 años no usa hablando.

**Pregunta 18** (cuestionario 4, Matemática)

> **true_false** — Al contar los pajaritos 🐦 en un árbol, el número que nos dice cuántos hay en total se llama cardinalidad.
> Respuesta: Verdadero
> Explicación: ¡Exacto! La cardinalidad es simplemente el número que nos indica cuántos objetos hay en un grupo. ¡Sigue así, campeón!

- **critical** · adecuacion_nivel · evaluador: Decidir si es verdadero depende de leer "cardinalidad", término que un chico de 6 años no puede decodificar.

## Profesor de Historia — Secundario

Secundario, 4to Año · materias: Historia · tipos: multiple_choice, short_answer · intermedio/teorico

30 preguntas en 6 cuestionario(s). Gasto: Gemini USD 0.0000, Claude USD 0.0000.

Resumen del evaluador:
> Cuestionario de Historia 4to Año (30 preguntas): todos los temas están en el programa, los datos duros son correctos y 18 de 30 preguntas no tienen hallazgos. El defecto que queda es el de los distractores de relleno en las opciones múltiples (opciones opuestas al tema o caricaturas), 8 de los 12 hallazgos. Los otros 4 son short_answer cuya respuesta no es única o ya está en el enunciado (2, 5, 24, 26). Además, las preguntas 11 y 12 se pisan, porque el enunciado de la 12 («Además del azúcar») revela la respuesta de la 11, y 10 y 14 repiten el mismo contenido.

### Ejemplos (los más graves, con la pregunta completa)

**Pregunta 3** (cuestionario 1, Historia)

> **short_answer** — Tras recolectar y analizar diversas fuentes primarias sobre un conflicto social, el historiador organiza la información para presentar sus hallazgos finales. ¿Qué etapa del proceso de investigación se describe?
> Respuestas aceptadas: sistematización
> Explicación: La sistematización es el paso donde el historiador ordena lógicamente los datos obtenidos para construir una argumentación coherente. Es el momento donde la investigación cobra forma y se transforma en un conocimiento comunicable.

- **major** · correccion_disciplinar · evaluador: La descripción («organiza la información para presentar sus hallazgos finales») corresponde a las conclusiones y no a la sistematización, que el programa nombra por separado.

**Pregunta 6** (cuestionario 2, Historia)

> **short_answer** — Durante el periodo del peronismo, ¿cómo se denominó a la política que buscaba mejorar las condiciones de vida de los trabajadores mediante la intervención estatal en la economía?
> Respuestas aceptadas: Justicialismo / Justicia social
> Explicación: Identificar los pilares del peronismo permite entender la transformación social de la época. Recuerda que la justicia social fue un eje central de su plataforma política.

- **major** · correccion_disciplinar · evaluador: Pide el nombre de una «política» y acepta «Justicialismo» (la doctrina) y «Justicia social» (una de sus banderas), cuando «Estado de bienestar» o «Estado benefactor» también serían defendibles.

**Pregunta 8** (cuestionario 2, Historia)

> **multiple_choice** — Un texto analiza la inestabilidad en América Latina señalando que, a mediados del siglo XX, las Fuerzas Armadas asumieron roles de tutela sobre el poder civil. ¿Cuál es el concepto que define a este tipo de intervención?
> - Estado de bienestar
> - Gobierno parlamentario
> - **(correcta)** Autoritarismo militar
> - Democracia participativa
> Explicación: El fenómeno de los golpes de Estado en América Latina no fue aislado, sino parte de una dinámica regional de control político. Reflexionar sobre esto nos permite entender la debilidad de las instituciones democráticas de aquel entonces.

- **major** · calidad_distractores · evaluador: Los tres distractores («Estado de bienestar», «gobierno parlamentario», «democracia participativa») no tienen relación con la tutela militar y se descartan sin saber el tema.

## Profesora de Lengua — Secundario

Secundario, 4to Año · materias: Lengua y Literatura · tipos: multiple_choice, short_answer · intermedio/teorico

30 preguntas en 6 cuestionario(s). Gasto: Gemini USD 0.0000, Claude USD 0.0000.

Resumen del evaluador:
> Cuestionario de Lengua 4to Año (30 preguntas): todos los temas están en el programa y 7 de 30 preguntas no tienen hallazgos, entre ellas las que operan sobre un texto o frase dado (4, 15, 16, 18, 20, 21, 29). Hay 17 preguntas de recitado de definiciones sin caso que analizar, así que no todo el cuestionario es de memoria y no corresponde el critical de «cuestionario entero». El patrón que se repite es el de los distractores absurdos y el enunciado que contiene la respuesta (2, 8, 17, 25), y en los short_answer, las listas aceptadas que mezclan conceptos (3, 10, 22) o excluyen sinónimos (6).

### Ejemplos (los más graves, con la pregunta completa)

**Pregunta 2** (cuestionario 1, Lengua y Literatura)

> **short_answer** — En el contexto de una exposición oral, ¿cómo se denomina al recurso que consiste en realizar una pausa estratégica para enfatizar un punto clave o permitir que la audiencia reflexione sobre lo expuesto?
> Respuestas aceptadas: pausa dramática / silencio retórico
> Explicación: El manejo de los silencios es un recurso poderoso en la oratoria. Una pausa bien colocada no es un error, sino una herramienta para captar la atención y dar peso a las ideas.

- **major** · adecuacion_programa · evaluador: Se contesta recitando el manual (nombre del recurso de la pausa) sin operar sobre ningún texto ni caso, y no mide comprensión.

**Pregunta 3** (cuestionario 1, Lengua y Literatura)

> **multiple_choice** — Al participar en un debate, un estudiante debe evitar la interrupción constante y respetar los turnos de habla. ¿Qué concepto regula esta norma de intercambio comunicativo?
> - Cohesión textual.
> - Principio de cooperación.
> - Registro formal.
> - **(correcta)** Turnos de palabra.
> Explicación: El respeto por los turnos de habla es la base de la cortesía lingüística y la eficacia en el debate. Sin esta organización, la comunicación se vuelve caótica y pierde su propósito argumentativo.

- **major** · calidad_distractores · evaluador: La respuesta («turnos de palabra») ya está en el enunciado («respetar los turnos de habla»).
- **major** · adecuacion_programa · evaluador: Se contesta recitando el manual (nombre de los turnos de palabra) sin operar sobre ningún texto ni caso, y no mide comprensión.

**Pregunta 4** (cuestionario 1, Lengua y Literatura)

> **short_answer** — En una escucha crítica, cuando un oyente identifica que el emisor utiliza datos estadísticos para respaldar una afirmación, ¿qué tipo de argumento está reconociendo?
> Respuestas aceptadas: argumento de autoridad / argumento basado en datos / argumento objetivo
> Explicación: Reconocer el tipo de argumento es vital para la comprensión crítica. Los argumentos basados en datos o hechos buscan objetividad y son pilares en cualquier discusión académica seria.

- **major** · correccion_disciplinar · evaluador: Un dato estadístico no es un argumento de autoridad, pero la lista lo acepta junto con «argumento basado en datos» y «argumento objetivo».

## Profesor de Matemática — Superior, Tecnicatura en Análisis de Sistemas

Superior, 1er Año · materias: Matemática · Tecnicatura Superior en Análisis de Sistemas · tipos: multiple_choice, numeric, short_answer · avanzado/mixto

20 preguntas en 4 cuestionario(s). Gasto: Gemini USD 0.0000, Claude USD 0.0000.

Resumen del evaluador:
> Los temas están dentro de las unidades 1 a 4 y casi todos los cálculos son correctos, salvo un error serio: idx 11 marca 0 para una expresión que da x^2. Sólo 8 de 20 preguntas (idx 1, 2, 3, 5, 7, 8, 9, 16, un 40 %) están situadas de verdad, contra el mínimo de la mitad, y 12 son vocabulario de sistemas pegado a un ejercicio genérico (polinomios, matrices, conjuntos). Dos preguntas de lógica y conjuntos (idx 3 y 5) tienen redacción ambigua o mezclada.

### Ejemplos (los más graves, con la pregunta completa)

**Pregunta 12** (cuestionario 3, Matemática)

> **numeric** — Para optimizar el almacenamiento de registros en una tabla, se modela el espacio ocupado por un proceso mediante la expresión $E(x) = (x + 5)(x - 5) + 25$. Al simplificar esta expresión algebraica utilizando la diferencia de cuadrados, ¿qué valor numérico se obtiene para $E(x)$?
> Respuesta: 0 (sin tolerancia)
> Explicación: La expresión $(x + 5)(x - 5)$ es un producto notable que resulta en $x^2 - 25$. Al sumar el término constante $25$, los valores se cancelan, dejando únicamente el término cuadrático.

- **critical** · correccion_disciplinar · evaluador: La expresión (x+5)(x-5)+25 se simplifica a x^2, pero la respuesta marcada es 0, y la propia explicación dice que queda el término cuadrático.
- **major** · situacion_profesional · evaluador: "El espacio ocupado por un proceso" es contexto pegado: el ejercicio es simplificar una expresión algebraica.

**Pregunta 1** (cuestionario 1, Matemática)

> **multiple_choice** — En el contexto de la validación de algoritmos, ¿cuál es la característica fundamental que debe poseer una oración para ser considerada una proposición lógica en un sistema de información?
> - Debe ser una oración interrogativa que permita múltiples interpretaciones.
> - Debe contener al menos una variable numérica para ser evaluable.
> - **(correcta)** Debe poseer un valor de verdad único, ya sea verdadero o falso.
> - Debe ser una instrucción ejecutable por el procesador del sistema.
> Explicación: La lógica formal requiere que toda proposición posea un valor de verdad definido. En sistemas de información, esto es crucial para la evaluación de condiciones en estructuras de control.

- **major** · situacion_profesional · evaluador: "En el contexto de la validación de algoritmos" decora la definición de proposición, que no usa el contexto.

**Pregunta 4** (cuestionario 1, Matemática)

> **short_answer** — Un algoritmo de validación de registros en una base de datos procesa la siguiente sentencia: 'Si el campo ID es numérico y el campo ID es mayor a cero'. Identificá el conjunto solución de valores de verdad $(p, q)$ para los cuales la proposición compuesta resulta falsa, siendo $p$ la condición de ser numérico y $q$ la condición de ser mayor a cero.
> Respuestas aceptadas: (V, F), (F, V), (F, F) / (V,F), (F,V), (F,F) / V,F; F,V; F,F
> Explicación: La conjunción $p ∧ q$ es falsa si al menos una de las proposiciones es falsa. Por lo tanto, los casos donde el resultado es falso son cuando $(p, q)$ es $(V, F)$, $(F, V)$ o $(F, F)$.

- **major** · correccion_disciplinar · evaluador: "Si el campo ID es numérico y el campo ID es mayor a cero" empieza con "Si" y parece un condicional, y llama "conjunto solución" a una lista de pares de valores de verdad.


