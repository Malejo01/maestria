# Calidad de las preguntas — 2026-11-30 · AJ3 «después» evaluado por Claude (Opus 5)

> Las mismas 140 preguntas de [qa-2026-11-30-externo-despues](qa-2026-11-30-externo-despues.md) (generadas después de los arreglos de AJ3), evaluadas por Claude Opus 5 con `scripts/qa/evaluar-con-claude.ts --tipo=cuestionarios` e importadas con `run-agents.ts --importar-hallazgos --evaluador-externo=claude-opus-5`. Gasto real: **Claude USD 1,9599** (28 llamadas, 30/11 16:34–16:50); la línea «Gasto» de abajo es la del import. El «antes» con el mismo evaluador: [qa-2026-11-30-claude](qa-2026-11-30-claude.md).

- **Modo:** evaluador externo (claude-opus-5) — hallazgos importados; calibrá el evaluador externo con `calibrate.ts --importar-hallazgos`
- **Generador:** el de cada archivo (no se regeneró) · **Evaluador:** externo:claude-opus-5
- **Gasto:** Gemini USD 0.0000 · Claude USD 0.0000 · total USD 0.0000 (techo USD 2.0000)
- **Atención:** Sin casos de calibración propios (el fixture sólo cubre la persona de Superior): primario-docente-multimateria, primario-inicial-matematica, secundario-historia, secundario-lengua. Sus hallazgos del evaluador son una opinión sin calibrar, no una medición.
- **Atención:** Este informe no pasó por la calibración de esta corrida: no lo cites como medición de calidad de Claude.

## Por persona

| Persona | Cuestionarios | Preguntas | critical | major | minor | Sin hallazgos | Sin major ni critical |
|---|---|---|---|---|---|---|---|
| Docente de primaria — Primario, multi-materia | 6/6 | 30 | 2 | 16 | 4 | 43% | 50% |
| Alumno de 1º/2º grado — Primario, Matemática | 6/6 | 30 | 9 | 20 | 11 | 20% | 40% |
| Profesor de Historia — Secundario | 6/6 | 30 | 2 | 15 | 6 | 27% | 47% |
| Profesora de Lengua — Secundario | 6/6 | 30 | 8 | 30 | 5 | 3% | 13% |
| Profesor de Matemática — Superior, Tecnicatura en Análisis de Sistemas | 4/4 | 20 | 2 | 18 | 8 | 15% | 35% |

### Hallazgos por dimensión

| Persona | adecuacion_nivel | correccion_disciplinar | calidad_distractores | adecuacion_programa | situacion_profesional | higiene_formato |
|---|---|---|---|---|---|---|
| Docente de primaria — Primario, multi-materia | 3 | 10 | 7 | 2 | — | 0 |
| Alumno de 1º/2º grado — Primario, Matemática | 21 | 5 | 14 | 0 | — | 0 |
| Profesor de Historia — Secundario | 1 | 11 | 11 | 0 | — | 0 |
| Profesora de Lengua — Secundario | 5 | 11 | 10 | 17 | — | 0 |
| Profesor de Matemática — Superior, Tecnicatura en Análisis de Sistemas | 4 | 6 | 4 | 2 | 12 | 0 |

_«—» = dimensión que no se evaluó (no aplica al nivel o no hubo evaluador); 0 = se evaluó y no hubo hallazgos. `higiene_formato` la resuelve el lint._

## Docente de primaria — Primario, multi-materia

Primario, 4to Año · materias: Educación Artística, Matemática · tipos: multiple_choice, true_false, short_answer · intermedio/mixto

30 preguntas en 6 cuestionario(s). Gasto: Gemini USD 0.0000, Claude USD 0.0000.

Resumen del evaluador:
> Las cinco preguntas se concentran en dos núcleos muy acotados de la unidad 'Construcción de identidad y cultura' (circulación de las obras y patrimonio) y dejan sin cubrir música, teatro, folklore y toda la unidad de elementos de los lenguajes artísticos; además, las preguntas 3 y 4 evalúan exactamente el mismo concepto con la misma respuesta ('patrimonio cultural'), lo que vuelve redundante el 40% de la corrida. El patrón de defectos más claro es el de distractores de relleno: en ambos multiple_choice hay opciones absurdas o redundantes que reducen el ítem a una elección obvia. La pregunta 1 además mezcla un registro abstracto con una lista de respuestas aceptadas demasiado estrecha para un formato de respuesta libre. Si la corrida contemplaba también Matemática, no hay ningún ítem de esa área. Las cinco preguntas están dentro del programa de Número y Operaciones de 4to (sucesión natural hasta 100.000, relaciones de orden, patrones numéricos) y en todos los casos la respuesta marcada es la matemáticamente correcta; los distractores de las dos de opción múltiple son diagnósticos (posiciones vecinas de la serie, confusión mayor/menor). El defecto más serio está en la pregunta 1, donde la explicación al alumno introduce un error de valor posicional que enseña mal justo el contenido que se quiere evaluar: conviene corregirla antes de usarla. Como patrón, tres de las cinco preguntas (1, 2 y 3) evalúan prácticamente la misma destreza —avanzar en una serie sumando una constante o sumar 1—, por lo que el conjunto cubre poco del programa: no hay nada de fracciones, decimales, divisibilidad ni geometría. El bloque está bien anclado en las unidades de Música, Teatro y Folklore de 4to, pero falla en dos puntos recurrentes: la precisión del dato cultural (el acompañamiento del baile del suri está mal atribuido, con una opción alternativa igualmente defendible) y la apertura no controlada de las respuestas (el short_answer de roles teatrales deja fuera alternativas correctas). Se suma una pregunta que desplaza al alumno al rol de docente y que además se apoya en conceptos —dinámica, carácter, afinación— ausentes del listado de elementos musicales del grado. Las preguntas 2 y 4 son correctas y están bien encuadradas en el programa. El conjunto está muy concentrado: tres preguntas repiten casi idénticamente el valor posicional en números de cinco cifras y dos preguntan, con el mismo esquema, qué operación usar para un reparto equitativo, dejando sin cubrir geometría, medida, fracciones y decimales que el programa de 4to también incluye. El patrón más serio es que las explicaciones de las dos preguntas de valor posicional cuentan mal las posiciones (dicen 'cuarto lugar desde la derecha' para una cifra que está en el quinto), enseñando un procedimiento erróneo aun cuando la respuesta aceptada es correcta. Además, en las dos multiple_choice la mayoría de los distractores son relleno descartable y las consignas sólo piden nombrar la operación, nivel por debajo de lo que el programa pide para el grado (algoritmos con divisor de dos dígitos). La redacción es clara y adecuada a la edad en las cinco preguntas. Las cinco preguntas se mantienen dentro del programa de 4to (folklore material y social, juegos folclóricos, circuitos de circulación en Artes Visuales) y el registro lingüístico es adecuado a la edad. El patrón problemático es la evaluación por palabra exacta en los dos short_answer: en ambos casos la lista de respuestas aceptadas es más estrecha que lo que el enunciado habilita, y el alumno puede fallar por el término usado y no por el contenido. Además, el conjunto se concentra en Folklore y Artes Visuales: no hay ninguna pregunta de Música, Danza ni Teatro, que son tres de los cinco lenguajes del programa de este año. El bloque es sólido en cálculo: la multiplicación 24×35=840, la definición de primo y la descomposición 2·3·5 de 30 están correctas y dentro del eje 'Número y Operaciones' de 4to. El problema central es el corrimiento de grado en la última pregunta: introduce notación de potencias, que el programa de 4to no contempla en ninguna unidad, apoyándose en un prerrequisito posterior. Secundariamente, en la pregunta de opción múltiple sobre el algoritmo aparece un distractor de relleno (paridad del resultado) que no diagnostica ningún error típico; el resto de los distractores (productos de 30 con factores no primos) sí son diagnósticos y bien elegidos.

### Ejemplos (los más graves, con la pregunta completa)

**Pregunta 11** (cuestionario 3, Educación Artística)

> **multiple_choice** — En el ritual del baile del suri, los bailarines imitan los movimientos de un ave. ¿Qué elemento es fundamental para acompañar este ritmo?
> - El uso de instrumentos de viento como la flauta traversa.
> - **(correcta)** El sonido constante de tambores y cascabeles en los pies.
> - La utilización de guitarras eléctricas para marcar el paso.
> - El acompañamiento de un piano que sigue la melodía principal.
> Explicación: ¡Muy bien pensado! Los cascabeles y tambores son claves en las danzas rituales para marcar el pulso. Recuerda que estos instrumentos ayudan a conectar el movimiento del cuerpo con la música de la comunidad.

- **critical** · correccion_disciplinar · evaluador: El baile del suri (suri sikuri) se acompaña tradicionalmente con sikus/zampoñas y bombo, por lo que la opción 0 (instrumentos de viento) es defendible y la marcada como correcta ('cascabeles en los pies' como elemento fundamental) no responde al dato cultural real.
- **major** · calidad_distractores · evaluador: Las opciones 2 (guitarra eléctrica) y 3 (piano) son relleno descartable de inmediato en un ritual de pueblos originarios: no representan ningún error típico del alumno sobre instrumentos autóctonos.

**Pregunta 30** (cuestionario 6, Matemática)

> **short_answer** — Si descomponemos el número 12 en sus factores primos, obtenemos el producto $2 \times 2 \times 3$. ¿Cómo se escribe este mismo resultado utilizando potencias?
> Respuestas aceptadas: 2^2 * 3 / 2^2 · 3 / 3 * 2^2
> Explicación: ¡Excelente trabajo! Usar potencias es una forma más corta y elegante de escribir multiplicaciones donde el mismo número se repite varias veces. Es una herramienta muy útil en matemática.

- **critical** · adecuacion_programa · evaluador: La notación de potencias no figura en ninguna unidad del programa de 4to (sólo se menciona 'descomposición en factores primos'), por lo que la pregunta exige un contenido que se introduce en grados posteriores.
- **minor** · correccion_disciplinar · evaluador: Las respuestas aceptadas sólo contemplan tres escrituras exactas ('2^2 * 3', '2^2 · 3', '3 * 2^2') y rechazarían formas equivalentes como '2^2x3' o '2²·3', penalizando formato y no concepto.

**Pregunta 2** (cuestionario 1, Educación Artística)

> **short_answer** — Un alumno dice que para vender sus pinturas debe llevarlas a la biblioteca del barrio porque allí siempre hay gente mirando libros. ¿Qué concepto del circuito artístico le falta considerar para que su obra llegue a un público interesado en comprar arte?
> Respuestas aceptadas: galería de arte / espacio de exposición / feria de arte
> Explicación: Es genial que el alumno quiera compartir su arte. A veces, los artistas necesitan buscar lugares específicos donde el público espera encontrar obras para comprar, como una galería o una feria especializada.

- **major** · adecuacion_nivel · evaluador: El enunciado encadena dos subordinadas y usa expresiones abstractas ajenas al uso cotidiano de 9-10 años ('concepto del circuito artístico', 'público interesado en comprar arte'), por lo que el alumno puede fallar por decodificación y no por desconocer la circulación de las obras.
- **major** · correccion_disciplinar · evaluador: La consigna pide un 'concepto' pero la lista de respuestas aceptadas sólo admite nombres de lugares ('galería de arte', 'espacio de exposición', 'feria de arte') y deja fuera respuestas igualmente correctas como 'museo', 'muestra' o 'circuito de circulación'.

## Alumno de 1º/2º grado — Primario, Matemática

Primario, 1er Año · materias: Matemática · tipos: multiple_choice, true_false · basico/mixto

30 preguntas en 6 cuestionario(s). Gasto: Gemini USD 0.0000, Claude USD 0.0000.

Resumen del evaluador:
> El patrón que se repite es de redacción: casi todos los enunciados están escritos con estructura de adulto (relativas encadenadas, condicionales iniciales, 'respecto al', 'posición más baja') cuando el contenido geométrico evaluado es elemental y está bien alineado al programa de Geometría y Medida de 1er año. El segundo patrón es de distractores: varias opciones son de otra categoría o ajenas a la situación (la silla del aula, arriba/abajo en una pregunta de lateralidad) y se descartan sin razonar. El caso más grave es la pregunta 4, que revela la respuesta en el propio enunciado y además no formula ninguna pregunta. Con enunciados partidos en oraciones cortas y vocabulario de todos los días, estas preguntas medirían lo que dicen medir. Las preguntas 0 a 3 están bien armadas: cuentas simples, enunciados cortos y, en los multiple choice, distractores que corresponden a errores reales (contar de 1 en 1, de 5 en 5, sumar 20 en vez de 10). El problema serio está concentrado en la pregunta 4, que pide verbalizar una regularidad en lugar de resolverla: usa vocabulario fuera del habla de un chico de 6 años, tiene dos opciones defendibles y dos distractores de relleno. Como patrón menor, las preguntas 2 y 3 son prácticamente la misma consigna con otro número y ambas con respuesta 'verdadero', lo que permite acertar sin leer; y varias explicaciones mezclan el voseo del enunciado con el tuteo o contradicen la respuesta correcta. Las cinco preguntas apuntan a reconocimiento de figuras y plegados, que sí está en el programa de 1er año, y todas las respuestas marcadas son correctas. El problema transversal es de redacción: los dos enunciados de opción múltiple sobre plegado/corte (0 y 1) son oraciones condicionales de 19 y 22 palabras con subordinadas y la palabra "opuestas", de modo que leer la consigna es más difícil que la tarea geométrica; los verdadero/falso agregan negaciones dobles y cuantificadores ("siempre", "exactamente") innecesarios. El segundo patrón es el distractor "círculo" repetido como relleno en tres preguntas, que no corresponde a ningún error real y reduce de hecho las opciones a tres. Tres de las cinco preguntas (0, 2 y 4) no evalúan contar o comparar sino reconocer la palabra técnica que nombra lo que el chico ya sabe hacer: 'colecciones equivalentes', 'cardinalidad', 'estimación'. Ese es el patrón más dañino del conjunto, porque un nene que compara bien 5 y 5 queda registrado como que no sabe comparar. Las preguntas 1 y 3 están bien escritas y a la altura del lector, con oraciones cortas y una sola consigna; la 1 sólo necesita cambiar el distractor de relleno. La recomendación general es reescribir los enunciados con las palabras de todos los días ('¿tienen la misma cantidad?', '¿cuántos hay más o menos?') y dejar los términos del programa para la explicación posterior, no para la consigna. El problema más serio es la pregunta 3: afirma como verdadero un hecho que no lo es (un lápiz nuevo no mide exactamente 15 cm), por lo que el docente debe descartarla. El patrón repetido en el resto es de registro: enunciados de 18 a 20 palabras con subordinadas y verbos de adulto ('recibe el nombre', 'has trazado'), donde descifrar qué se pide cuesta más que el contenido geométrico en sí. Secundariamente, varias opciones son relleno descartable ('punto central', 'desde el número 10') o de largo desparejo, como en la pregunta 1 donde la correcta es la opción más larga. Las cinco preguntas trabajan contenidos del programa (descomposición, decenas, orden, posterior) y todas tienen la respuesta marcada correctamente. El patrón que se repite es de vocabulario: palabras adultas insertadas en consignas que la cuenta no necesita ("descomposición", "inmediatamente después", "está ubicado entre"), que hacen que leer sea más difícil que resolver. La pregunta 1 es el modelo a seguir: contexto concreto, palabras cotidianas y cuatro distractores que corresponden a errores reales (inversión, suma de dígitos, concatenación); en cambio la 0 tiene dos opciones absurdas que ningún chico elegiría.

### Ejemplos (los más graves, con la pregunta completa)

**Pregunta 3** (cuestionario 1, Matemática)

> **multiple_choice** — Si tu juguete favorito está a la derecha de tu mochila 🎒, ¿dónde se encuentra la mochila respecto al juguete?
> - A la derecha ➡️
> - Abajo ⬇️
> - Arriba ⬆️
> - **(correcta)** A la izquierda ⬅️
> Explicación: ¡Excelente observación! Si el juguete está a la derecha, la mochila debe estar al otro lado, es decir, a la izquierda. ¡Eres un genio del espacio!

- **critical** · adecuacion_nivel · evaluador: '¿dónde se encuentra la mochila respecto al juguete?' usa 'respecto a' y 'se encuentra', expresiones fuera del habla de un chico de 6 años, y el alumno que sabe derecha/izquierda falla por no decodificar esa frase.
- **major** · calidad_distractores · evaluador: 'Arriba ⬆️' y 'Abajo ⬇️' son de otra categoría (eje vertical) y se descartan sin pensar; el único distractor diagnóstico es 'A la derecha' (no invertir la relación).

**Pregunta 5** (cuestionario 1, Matemática)

> **multiple_choice** — Un bloque de madera que tiene todas sus caras iguales y forma de caja cuadrada es un cubo 🧊.
> - **(correcta)** Un cubo 🧊
> - Un cilindro 🥤
> - Una esfera 🏀
> - Una pirámide 🔺
> Explicación: ¡Exacto! El cubo es como un dado y tiene todas sus caras iguales. ¡Qué buena memoria tienes!

- **critical** · calidad_distractores · evaluador: El enunciado termina con 'es un cubo 🧊' y la opción correcta es 'Un cubo 🧊': la respuesta está escrita en la consigna y los tres distractores se descartan sin saber nada de cuerpos.
- **major** · adecuacion_nivel · evaluador: El enunciado es una afirmación sin pregunta, así que el chico no sabe qué tiene que hacer con las opciones; además 'caja cuadrada' no es una forma que se nombre así en el programa.

**Pregunta 10** (cuestionario 2, Matemática)

> **multiple_choice** — En la serie de los números, ¿qué sucede al pasar de 19 a 20? 🔢
> - Solo agregamos un uno más ☝️
> - Sumamos dos números iguales ➕
> - El número se hace más pequeño 📉
> - **(correcta)** Cambiamos de familia numérica 🏠
> Explicación: ¡Casi! Al llegar al 19, terminamos la familia de los diez y empezamos una nueva familia, la de los veinte.

- **critical** · correccion_disciplinar · evaluador: Hay dos opciones defendibles: al pasar de 19 a 20 efectivamente 'solo agregamos un uno más' (19+1=20) y también se cambia de 'familia', por lo que la marcada como única correcta no lo es.
- **critical** · adecuacion_nivel · evaluador: 'En la serie de los números, ¿qué sucede al pasar de 19 a 20?' pide una reflexión abstracta con palabras que un chico de 6 años no usa ('serie', 'familia numérica'): entender qué se pide es mucho más difícil que contar.
- **major** · calidad_distractores · evaluador: 'Sumamos dos números iguales' y 'El número se hace más pequeño' no representan ningún error real de conteo a esta edad: son relleno descartable.
- **minor** · correccion_disciplinar · evaluador: La explicación empieza con '¡Casi!', como si la respuesta marcada como correcta fuera parcialmente incorrecta.

## Profesor de Historia — Secundario

Secundario, 4to Año · materias: Historia · tipos: multiple_choice, short_answer · intermedio/teorico

30 preguntas en 6 cuestionario(s). Gasto: Gemini USD 0.0000, Claude USD 0.0000.

Resumen del evaluador:
> Las cinco preguntas se ubican correctamente dentro de la unidad 'Construcción del conocimiento histórico' y el registro lingüístico es adecuado para 4to año. El problema recurrente es que cuatro de las cinco son short_answer que exigen una única etiqueta terminológica exacta sobre un campo donde conviven nombres sinónimos o etapas contiguas: eso genera ambigüedad real en las preguntas 1 y 2, donde 'historia de las mentalidades' y 'conclusiones' son respuestas defendibles no aceptadas. La única multiple_choice es correcta y sus distractores pertenecen a la misma categoría, aunque uno de ellos no modela ningún error plausible. Recomiendo ampliar las listas de respuestas aceptadas o reformular los enunciados para que apunten de manera inequívoca al término buscado. Las preguntas están dentro del programa (peronismo, Revolución Libertadora, Revolución Argentina, dictaduras latinoamericanas) y el registro lingüístico es adecuado para 4to año. El problema central es la construcción de opciones: en ambas multiple_choice los distractores son conceptos democráticos puestos frente a una única opción autoritaria, lo que permite acertar sin conocer el contenido, y además las preguntas 2 y 4 son prácticamente la misma consigna duplicada. A esto se suma una respuesta abierta (pregunta 0) cuyo enunciado admite varias respuestas históricamente correctas que el listado de aceptadas no contempla. Las cinco preguntas están bien ubicadas en el programa (unidad de Escala Local/Regional: crisis del '30, pacto de dominación, azúcar, petróleo y políticas fiscales en Salta) y las respuestas marcadas son históricamente defendibles. El problema sistemático está en los dos multiple_choice: comparten prácticamente el mismo contenido (la relación entre oligarquías regionales y gobierno central) y en ambos los distractores son absurdos por anacronismo o contrasentido, de modo que se aciertan por descarte y no miden comprensión del tema. En los short_answer el defecto es menor: una lista de respuestas aceptadas demasiado estrecha en la pregunta 3 y una referencia temporal anafórica sin antecedente en la 2. Las cinco preguntas están dentro del programa (Keynesianismo, totalitarismos, Revolución Rusa, crisis de 1930, Taylorismo/Fordismo) y las respuestas marcadas son factualmente correctas, sin anacronismos ni causas únicas forzadas. El patrón débil está en los dos multiple_choice: los distractores no reproducen errores reales de alumnos sino afirmaciones absurdas o de otra categoría, y en la pregunta 3 el propio enunciado filtra la respuesta al nombrar 'colapso bursátil'. En los short_answer, el riesgo menor es la rigidez de la clave única (pregunta 0) y una pista cruzada taylorismo/fordismo (pregunta 4); ambas se corrigen ampliando o afinando la redacción. Las cinco preguntas se concentran en una sola unidad del programa (Construcción del conocimiento histórico: memoria, pasado reciente, corrientes historiográficas) y ninguna exige contenido histórico concreto, lo que limita el poder diagnóstico del conjunto. El patrón de fallo dominante es el distractor de relleno construido con absolutos ("siempre", "totalmente", "incuestionable") o con categorías ajenas, que permite acertar por descarte formal sin dominar el tema (preguntas 1 y 2). En las dos preguntas de respuesta corta el problema es la clave demasiado estrecha: la 4 rechaza el mismo término que aparece en el enunciado y la 0 excluye sinónimos legítimos. La pregunta 3 es la única que se puede usar sin retoques. El bloque está bien ubicado en el programa (dictadura, terrorismo de Estado, desindustrialización) y la respuesta marcada es sustancialmente correcta en los dos multiple choice, pero se repite un patrón en los distractores: se construyen por negación obvia del régimen (libertad de prensa, sindicatos fuertes, autarquía agrícola) en lugar de por confusión real entre modelos económicos o entre etapas, con lo que ambas preguntas se aciertan sin estudiar. En las short_answer el problema es inverso: enunciados abiertos con listas de respuestas aceptadas arbitrariamente recortadas, que castigan respuestas históricamente válidas como "subversivo" o "pobreza". Recomiendo reescribir los distractores de 3 y 4 con errores de alumno típicos (confundir ISI con apertura, confundir control social con control sindical) y cerrar el enunciado de 0 y 1 para que admitan una sola respuesta.

### Ejemplos (los más graves, con la pregunta completa)

**Pregunta 3** (cuestionario 1, Historia)

> **short_answer** — Tras recolectar y analizar diversas fuentes primarias sobre un conflicto social, el historiador organiza la información para presentar sus hallazgos finales. ¿Qué etapa del proceso de investigación se describe?
> Respuestas aceptadas: sistematización
> Explicación: La sistematización es el paso donde el historiador ordena lógicamente los datos obtenidos para construir una argumentación coherente. Es el momento donde la investigación cobra forma y se transforma en un conocimiento comunicable.

- **critical** · correccion_disciplinar · evaluador: El enunciado describe el momento en que el historiador "organiza la información para presentar sus hallazgos finales", lo que es tan defendible como 'conclusiones' (etapa listada en el programa junto a sistematización) y sin embargo sólo se acepta "sistematización".

**Pregunta 6** (cuestionario 2, Historia)

> **short_answer** — Durante el periodo del peronismo, ¿cómo se denominó a la política que buscaba mejorar las condiciones de vida de los trabajadores mediante la intervención estatal en la economía?
> Respuestas aceptadas: Justicialismo / Justicia social
> Explicación: Identificar los pilares del peronismo permite entender la transformación social de la época. Recuerda que la justicia social fue un eje central de su plataforma política.

- **critical** · correccion_disciplinar · evaluador: El enunciado pregunta por "la política" de intervención estatal a favor de los trabajadores, pero sólo acepta "Justicialismo" y "Justicia social" (una doctrina y un principio), cuando respuestas como "Estado de bienestar", "dirigismo estatal" o "sustitución de importaciones" son igualmente defendibles y serían marcadas como error.

**Pregunta 2** (cuestionario 1, Historia)

> **short_answer** — Si un investigador decide analizar la mentalidad de una sociedad a través de sus festividades, creencias y expresiones artísticas en lugar de enfocarse solo en la política o la economía, ¿qué corriente historiográfica está aplicando?
> Respuestas aceptadas: historia cultural
> Explicación: La historia cultural se centra en los significados, las representaciones y las prácticas simbólicas de los grupos humanos. Es una herramienta poderosa para entender cómo las personas le dieron sentido a su mundo en diferentes épocas.

- **major** · correccion_disciplinar · evaluador: El enunciado dispara explícitamente la palabra "mentalidad", por lo que 'historia de las mentalidades' es una respuesta historiográficamente defendible que el sistema marcaría como error al aceptar únicamente "historia cultural".

## Profesora de Lengua — Secundario

Secundario, 4to Año · materias: Lengua y Literatura · tipos: multiple_choice, short_answer · intermedio/teorico

30 preguntas en 6 cuestionario(s). Gasto: Gemini USD 0.0000, Claude USD 0.0000.

Resumen del evaluador:
> El cuestionario entero gira sobre oralidad y debate, pero tres de las cinco preguntas (1, 2 y 3) se contestan recitando una etiqueta terminológica sin operar sobre ningún discurso concreto; la 2 incluso repite la respuesta en el enunciado. Las dos que sí presentan un caso (0 y 4) son el modelo a seguir, aunque la 0 admite dos funciones defendibles y queda inutilizable. El defecto más grave es disciplinar: la 3 valida como correcto 'argumento de autoridad' para un caso de datos estadísticos, enseñando directamente una confusión. Además, las short_answer usan listas cerradas de sinónimos que castigan formulaciones igualmente válidas, y ninguna pregunta toca los ejes de literatura, narrativa, monografía o subordinación que el programa de 4to año exige. El patrón dominante es que las cinco preguntas evalúan memoria de etiquetas terminológicas (introducción, implicatura, pregunta abierta, estrategia de lectura, texto no ficcional) y no comprensión: ninguna incluye un texto sobre el cual operar, y todas se contestan sin haber leído nada. A eso se suma un problema disciplinar serio en la pregunta 1, donde 'inferencia' es una respuesta tan válida como 'implicatura' pero queda fuera de la lista cerrada aceptada. En las dos de opción múltiple, los distractores son mayormente de relleno, de categorías distintas a la respuesta correcta, por lo que no diagnostican ningún error típico. Para usar este cuestionario habría que anclar cada ítem a un fragmento concreto y reescribir las opciones a partir de confusiones reales. El cuestionario completo responde al mismo molde: una situación narrativa inventada en abstracto y, al final, '¿cómo se denomina este recurso?'. En las cinco preguntas el alumno puede contestar sin haber leído ningún texto —de hecho no hay ningún texto— y varias incluyen la definición dentro del propio enunciado, por lo que se mide memoria de glosario y no comprensión ni interpretación, que es lo que el programa de 4to año exige. A eso se suman distractores de relleno en las dos preguntas de opción múltiple y, en la pregunta 0, una lista de respuestas aceptadas que da por buenos tres términos que no son equivalentes entre sí. Para que el conjunto sea usable habría que anclar cada consigna en un fragmento concreto y preguntar por el efecto que produce el recurso en ese texto, no por su nombre. El cuestionario es disciplinarmente correcto: las respuestas marcadas en las dos multiple_choice y en las tres short_answer son las adecuadas y todos los temas (subordinadas sustantivas, adjetivas y adverbiales causales, estrategias discursivas del texto expositivo) están explícitamente en el programa de 4to año. El patrón más notorio es que varias consignas se resuelven sin comprender realmente el fragmento: la 2 regala la respuesta dentro del enunciado y la 4 pide directamente el nombre de una definición, sin texto. Secundariamente, las short_answer tienen listas de respuestas aceptadas demasiado cerradas, que dejan afuera denominaciones legítimas. La pregunta 3 es la mejor construida del conjunto: fragmento concreto y cuatro estrategias del programa como opciones. Las cinco preguntas comparten el mismo defecto de fondo: piden el nombre de un concepto (toma de turnos, coherencia interna, planificación, fiabilidad de la fuente, escucha activa) y se responden recitando el manual, sin texto, fragmento ni caso que haya que leer e interpretar; por eso el primer hallazgo se marca como crítico. En los dos multiple_choice los distractores son de relleno, de categoría distinta a la correcta, lo que vuelve la respuesta identificable por descarte. En los short_answer, las listas cerradas de respuestas aceptadas excluyen formulaciones igualmente válidas, y en la pregunta 2 directamente hay más de una respuesta defendible no contemplada. Para medir comprensión habría que anclar cada ítem en un fragmento de debate, monografía o texto argumentativo incluido en la consigna. El cuestionario es homogéneo en su defecto central: las cinco preguntas se contestan recitando definiciones de teoría narrativa (narrador, superestructura, complicación, antagonista, historia/discurso) sin que haya un solo texto, fragmento o caso sobre el cual operar; un alumno que memorizó el glosario del manual obtiene el puntaje completo sin haber leído nada. Los temas sí pertenecen al programa de 4to año, pero el programa los formula como análisis e interpretación de textos seleccionados, y esa dimensión está ausente. Se suman dos problemas puntuales: en la pregunta 0 el enunciado regala el término 'omnisciente' y anula a los distractores, y en la 1 la lista cerrada de respuestas aceptadas excluye variantes correctas como 'superestructura narrativa'. Recomiendo reescribir cada ítem anclándolo a un fragmento breve incluido en la propia pregunta.

### Ejemplos (los más graves, con la pregunta completa)

**Pregunta 1** (cuestionario 1, Lengua y Literatura)

> **multiple_choice** — Durante una discusión grupal, un estudiante afirma: 'Los datos presentados son insuficientes para sostener esa conclusión'. ¿Qué función comunicativa predomina en esta intervención?
> - Función apelativa para convencer al grupo.
> - Función expresiva para mostrar desacuerdo.
> - Función metalingüística para definir conceptos.
> - **(correcta)** Función referencial para validar la información.
> Explicación: La intervención busca evaluar la validez de la información. Al cuestionar la relación entre datos y conclusiones, el estudiante ejerce una escucha crítica y una participación activa en el debate.

- **critical** · correccion_disciplinar · evaluador: La intervención 'Los datos presentados son insuficientes para sostener esa conclusión' es una valoración orientada a persuadir al grupo, por lo que la opción 0 (apelativa) es tan defendible como la marcada (referencial), y la referencial justamente no 'valida información' sino que informa sobre el referente.

**Pregunta 4** (cuestionario 1, Lengua y Literatura)

> **short_answer** — En una escucha crítica, cuando un oyente identifica que el emisor utiliza datos estadísticos para respaldar una afirmación, ¿qué tipo de argumento está reconociendo?
> Respuestas aceptadas: argumento de autoridad / argumento basado en datos / argumento objetivo
> Explicación: Reconocer el tipo de argumento es vital para la comprensión crítica. Los argumentos basados en datos o hechos buscan objetividad y son pilares en cualquier discusión académica seria.

- **critical** · correccion_disciplinar · evaluador: Se acepta como correcta 'argumento de autoridad', que es erróneo: respaldar una afirmación con datos estadísticos es un argumento de hecho o por datos, mientras que la autoridad apela al prestigio de un experto citado.

**Pregunta 6** (cuestionario 2, Lengua y Literatura)

> **short_answer** — En una monografía, el autor debe organizar la información de manera jerárquica. ¿Cuál es el nombre del apartado donde se presentan los objetivos, la metodología y la justificación del tema elegido?
> Respuestas aceptadas: introduccion / introducción
> Explicación: La estructura de la monografía es fundamental para la claridad académica. Identificar el apartado introductorio permite comprender el propósito y el alcance del trabajo de investigación.

- **critical** · adecuacion_programa · evaluador: Todo el cuestionario, empezando por esta pregunta, se resuelve recitando el nombre de un apartado de manual ('introducción') sin leer ni operar sobre ninguna monografía, cuando el programa exige 'lectura de una selección de monografías' y 'reconocimiento de una organización argumentativa interna' sobre textos concretos.

## Profesor de Matemática — Superior, Tecnicatura en Análisis de Sistemas

Superior, 1er Año · materias: Matemática · Tecnicatura Superior en Análisis de Sistemas · tipos: multiple_choice, numeric, short_answer · avanzado/mixto

20 preguntas en 4 cuestionario(s). Gasto: Gemini USD 0.0000, Claude USD 0.0000.

Resumen del evaluador:
> Las cinco preguntas caen dentro de la Unidad 1 (lógica proposicional), por lo que no hay desvío de programa salvo el término 'funcionalidad veritativa' del ítem 4, que ninguna unidad introduce. El patrón dominante es la situación decorada: sólo 2 de 5 ítems (los 2 y 3, validación de datos y de registros en base de datos) rozan la aplicación profesional declarada, y los otros tres pegan vocabulario informático sobre definiciones genéricas, quedando por debajo de la mitad que exige la cátedra. Dos defectos aislados agravan el conjunto: un distractor de relleno en el único multiple_choice y un short_answer (ítem 3) cuya corrección depende de un formato de cadena rígido que castiga respuestas conceptualmente correctas. Las cinco preguntas caen dentro de la Unidad 2 (conjuntos: vacío, finito/infinito, inclusión, disjuntos), así que no hay problemas de adecuación al programa. El patrón dominante es que todas son definicionales —piden nombrar un término, no operar con conjuntos— y el contexto informático está pegado encima: sólo 3 de 5 (índices 2, 3 y 4) tienen un contexto que al menos aporta los datos del problema, y las de índices 0 y 1 son puro decorado, quedando el conjunto por debajo del mínimo de la mitad situada que exige la cátedra; la 1 además tiene la respuesta escrita en el enunciado. El defecto más serio de corrección es la pregunta 0, que exige dos datos y sólo acepta uno como respuesta válida. Las cinco preguntas caen dentro de la Unidad 3 (polinomios y productos notables), así que no hay problemas de adecuación al programa. El defecto sistémico es la situación profesional: cero de cinco preguntas están genuinamente situadas — inventario, base de datos, rendimiento de algoritmo y carga de trabajo son etiquetas pegadas sobre ejercicios que no cambian si se las quita, con lo que se incumple la exigencia de que al menos la mitad lo esté. El error más grave es la pregunta 1, inutilizable: pide un "valor numérico" de una expresión que simplifica a $x^2$ y da 0 como respuesta correcta, contradiciendo su propia explicación. El resto es matemáticamente correcto; sólo el ítem de opción múltiple arrastra un distractor de relleno. Las cinco preguntas caen dentro de la Unidad 4 (tipos de matrices, suma, producto escalar y producto matricial) y no detecto errores de contenido: el 850 de la pregunta 1 (2·425) y el 3×5 de la pregunta 3 son correctos, igual que la no conmutatividad marcada en la 2. El problema del conjunto es de situación: sólo 1 de las 5 (la de inventario con stock duplicado) está realmente situada en un problema del dominio; las otras cuatro son definiciones genéricas con vocabulario informático pegado encima ("bases de datos multidimensionales", "rendimiento de algoritmos", "red de servidores", "grafos de red") que no modifica el problema, con lo que se incumple la exigencia del programa de que al menos la mitad estén situadas. El otro defecto repetible es el distractor de relleno en la única multiple choice.

### Ejemplos (los más graves, con la pregunta completa)

**Pregunta 5** (cuestionario 1, Matemática)

> **short_answer** — En el diseño de algoritmos, ¿cómo se denomina a la propiedad que permite determinar el valor de verdad de una proposición compuesta a partir exclusivamente de los valores de verdad de sus proposiciones simples componentes?
> Respuestas aceptadas: funcionalidad veritativa / principio de funcionalidad veritativa / carácter veritativo funcional
> Explicación: Esta propiedad es la base de la semántica de la lógica proposicional. Permite construir tablas de verdad para analizar el comportamiento de cualquier expresión lógica compleja.

- **critical** · adecuacion_nivel · evaluador: La respuesta exige producir el término técnico 'funcionalidad veritativa', vocabulario de lógica filosófica ajeno al registro de 1er año de la tecnicatura, de modo que el alumno falla por léxico y no por desconocer el principio de las tablas de verdad.
- **major** · adecuacion_programa · evaluador: La Unidad 1 lista 'tablas de verdad, tautologías, equivalencias e inferencia' pero no introduce la denominación 'funcionalidad veritativa', prerrequisito terminológico que la pregunta da por enseñado.
- **major** · situacion_profesional · evaluador: 'En el diseño de algoritmos' es vocabulario pegado encima de una pregunta de definición terminológica pura; el contexto no modifica en nada el problema.

**Pregunta 12** (cuestionario 3, Matemática)

> **numeric** — Para optimizar el almacenamiento de registros en una tabla, se modela el espacio ocupado por un proceso mediante la expresión $E(x) = (x + 5)(x - 5) + 25$. Al simplificar esta expresión algebraica utilizando la diferencia de cuadrados, ¿qué valor numérico se obtiene para $E(x)$?
> Respuesta: 0 (sin tolerancia)
> Explicación: La expresión $(x + 5)(x - 5)$ es un producto notable que resulta en $x^2 - 25$. Al sumar el término constante $25$, los valores se cancelan, dejando únicamente el término cuadrático.

- **critical** · correccion_disciplinar · evaluador: $(x+5)(x-5)+25 = x^2-25+25 = x^2$, que no es un valor numérico sino una expresión dependiente de $x$: la respuesta marcada como correcta (0) es falsa y la propia explicación la contradice al decir que queda "únicamente el término cuadrático".
- **major** · adecuacion_nivel · evaluador: El enunciado pide "qué valor numérico se obtiene para $E(x)$" sin fijar ningún $x$ ni declarar dominio, de modo que la consigna es irresoluble tal como está formulada y el alumno no puede saber qué se le pide.

**Pregunta 1** (cuestionario 1, Matemática)

> **multiple_choice** — En el contexto de la validación de algoritmos, ¿cuál es la característica fundamental que debe poseer una oración para ser considerada una proposición lógica en un sistema de información?
> - Debe ser una oración interrogativa que permita múltiples interpretaciones.
> - Debe contener al menos una variable numérica para ser evaluable.
> - **(correcta)** Debe poseer un valor de verdad único, ya sea verdadero o falso.
> - Debe ser una instrucción ejecutable por el procesador del sistema.
> Explicación: La lógica formal requiere que toda proposición posea un valor de verdad definido. En sistemas de información, esto es crucial para la evaluación de condiciones en estructuras de control.

- **major** · calidad_distractores · evaluador: La opción 1 ('debe contener al menos una variable numérica') no representa ningún error conceptual real sobre qué es una proposición y la opción 0 se autodescarta al declarar 'múltiples interpretaciones', que contradice explícitamente la definición; sólo la opción 3 (confundir proposición con instrucción ejecutable) es diagnóstica.
- **major** · situacion_profesional · evaluador: La frase 'en el contexto de la validación de algoritmos' es decoración: la pregunta es la definición genérica de proposición y se responde igual sin el contexto informático.


