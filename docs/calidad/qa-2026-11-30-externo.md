# Calidad de las preguntas — 2026-11-30

- **Modo:** evaluador externo (agente-externo) — hallazgos importados; calibrá el evaluador externo con `calibrate.ts --importar-hallazgos`
- **Generador:** el de cada archivo (no se regeneró) · **Evaluador:** externo:agente-externo
- **Gasto:** Gemini USD 0.0000 · Claude USD 0.0000 · total USD 0.0000 (techo USD 2.0000)
- **Atención:** Sin casos de calibración propios (el fixture sólo cubre la persona de Superior): primario-docente-multimateria, primario-inicial-matematica, secundario-historia, secundario-lengua. Sus hallazgos del evaluador son una opinión sin calibrar, no una medición.
- **Atención:** Este informe no pasó por la calibración de esta corrida: no lo cites como medición de calidad de Claude.

## Por persona

| Persona | Cuestionarios | Preguntas | critical | major | minor | Sin hallazgos | Sin major ni critical |
|---|---|---|---|---|---|---|---|
| Docente de primaria — Primario, multi-materia | 10/10 | 50 | 1 | 7 | 7 | 72% | 84% |
| Alumno de 1º/2º grado — Primario, Matemática | 10/10 | 50 | 9 | 18 | 9 | 38% | 56% |
| Profesor de Historia — Secundario | 10/10 | 50 | 1 | 26 | 2 | 42% | 46% |
| Profesora de Lengua — Secundario | 10/10 | 50 | 1 | 63 | 1 | 4% | 6% |
| Profesor de Matemática — Superior, Tecnicatura en Análisis de Sistemas | 5/5 | 25 | 0 | 22 | 7 | 12% | 24% |

### Hallazgos por dimensión

| Persona | adecuacion_nivel | correccion_disciplinar | calidad_distractores | adecuacion_programa | situacion_profesional | higiene_formato |
|---|---|---|---|---|---|---|
| Docente de primaria — Primario, multi-materia | 2 | 4 | 7 | 2 | — | 0 |
| Alumno de 1º/2º grado — Primario, Matemática | 19 | 11 | 5 | 1 | — | 0 |
| Profesor de Historia — Secundario | 2 | 9 | 18 | 0 | — | 0 |
| Profesora de Lengua — Secundario | 0 | 6 | 12 | 47 | — | 0 |
| Profesor de Matemática — Superior, Tecnicatura en Análisis de Sistemas | 0 | 9 | 3 | 0 | 17 | 0 |

_«—» = dimensión que no se evaluó (no aplica al nivel o no hubo evaluador); 0 = se evaluó y no hubo hallazgos. `higiene_formato` la resuelve el lint._

## Docente de primaria — Primario, multi-materia

Primario, 4to Año · materias: Educación Artística, Matemática · tipos: multiple_choice, true_false, short_answer · intermedio/mixto

50 preguntas en 10 cuestionario(s). Gasto: Gemini USD 0.0000, Claude USD 0.0000.

Resumen del evaluador:
> La mayoría de las 50 preguntas está en programa y bien resuelta (números hasta 100.000, divisibilidad, 12x25, 782 dividido 23 igual a 34, 2²·3·5, y que el 1 no es primo). Hay equilibrio entre Educación Artística y Matemática, pero hay repetición: idx 10 y 30 son la misma pregunta casi textual, y 3/4/33 (patrimonio) y 14/32 (contaminación sonora) preguntan lo mismo. Los defectos de dato son el apero con "recado" como adicional a la montura (idx 21), la clasificación inventada de circuitos (idx 23) y la frecuencia absoluta de grados superiores (idx 45 y 48). Los distractores de arte son absurdos y la correcta es la más larga y matizada.

### Ejemplos (los más graves, con la pregunta completa)

**Pregunta 22** (cuestionario 5, Educación Artística)

> **short_answer** — Un compañero dice que el apero es solo la montura del caballo. ¿Qué elementos del folklore material deberías explicarle que también forman parte del apero?
> Respuestas aceptadas: recado, estribos y riendas / el recado y los estribos / riendas, estribos y freno
> Explicación: El apero es un conjunto completo de piezas. Además de la montura, incluye elementos como los estribos, el freno, las riendas y el recado, que son fundamentales para el trabajo del gaucho.

- **critical** · correccion_disciplinar · evaluador: El "recado" es justamente la montura criolla, así que listarlo como elemento adicional a la montura es un dato inventado, y la lista cerrada de respuestas aceptadas no admite otras combinaciones válidas.

**Pregunta 2** (cuestionario 1, Educación Artística)

> **multiple_choice** — Un alumno dice que las obras de arte solo existen en los museos grandes. ¿Qué lugar de tu barrio también permite que los vecinos vean producciones artísticas locales?
> - Únicamente las tiendas de ropa del centro
> - Solo los libros de texto de la biblioteca
> - **(correcta)** La biblioteca de la escuela o centros culturales barriales
> - Solo las galerías de arte de otros países
> Explicación: A veces pensamos que el arte está lejos, pero en nuestro barrio hay muchos espacios donde los artistas muestran sus trabajos. ¿Te fijaste alguna vez en los murales o exposiciones de tu centro cultural?

- **major** · calidad_distractores · evaluador: Las tres incorrectas llevan "únicamente", "solo", "otros países" y son absurdas, y la correcta es la más larga y matizada.

**Pregunta 12** (cuestionario 3, Educación Artística)

> **multiple_choice** — Un alumno escribe en su cuaderno: 'El Himno a Güemes es una canción que solo se canta en la escuela'. ¿Qué concepto sobre el cancionero patrio le ayudaría a entender mejor su importancia histórica?
> - **(correcta)** Que es una obra musical de nuestra historia nacional.
> - Que es una canción moderna de la radio local.
> - Que solo se usa para aprender a cantar afinado.
> - Que es una pieza de teatro sin importancia.
> Explicación: Es normal pensar que las canciones patrias son solo escolares. Sin embargo, estas piezas forman parte de nuestra identidad nacional y nos conectan con nuestra historia. ¿Podrías investigar en qué otros momentos o lugares se entonan para honrar a nuestros héroes?

- **major** · calidad_distractores · evaluador: Las tres incorrectas ("canción moderna de la radio local", "pieza de teatro sin importancia") son absurdas y no corresponden a un error de comprensión del cancionero patrio.

## Alumno de 1º/2º grado — Primario, Matemática

Primario, 1er Año · materias: Matemática · tipos: multiple_choice, true_false · basico/mixto

50 preguntas en 10 cuestionario(s). Gasto: Gemini USD 0.0000, Claude USD 0.0000.

Resumen del evaluador:
> Dos patrones. El más repetido: el registro supera a un lector de 6 años, con palabras que un chico no usa (cardinalidad, equivalentes, dígito, semicírculos, operación) y oraciones de 20 a 27 palabras con dos relaciones o dos pasos, que es el fallo que el sistema registra como error de matemática. El más grave: siete preguntas (idx 0, 10, 20, 24, 40, 41, 45) tienen respuesta marcada no deducible, falsa o con más de una opción defendible. Los distractores de las preguntas de formas son relleno y la correcta suele ser la más larga. Las de cálculo con sumas y restas y las de conteo y comparación de números están bien escritas.

### Ejemplos (los más graves, con la pregunta completa)

**Pregunta 1** (cuestionario 1, Matemática)

> **multiple_choice** — Si tu mochila está debajo de la mesa y tu silla está a la derecha, ¿dónde está la mochila respecto a la silla?
> - Atrás y a la izquierda 🖍️
> - Arriba y a la derecha 🎒
> - Adelante y a la derecha 📏
> - **(correcta)** Abajo y a la izquierda 🪑
> Explicación: ¡Qué buen ejercicio de ubicación! Imagina que estás sentado en tu lugar: si la mochila está abajo y la silla a la derecha, la mochila está abajo y a la izquierda de donde te sientas.

- **critical** · correccion_disciplinar · evaluador: Ninguna relación une la mochila (debajo de la mesa) con la silla (a la derecha), así que "abajo y a la izquierda" no se deduce del enunciado.
- **major** · adecuacion_nivel · evaluador: Una sola oración de 22 palabras encadena dos posiciones y pregunta por una tercera relación, algo que un chico de 6 años no puede seguir sin ayuda.

**Pregunta 11** (cuestionario 3, Matemática)

> **multiple_choice** — Si doblamos una hoja de papel cuadrada 🟦 por la mitad, ¿qué forma obtenemos?
> - Una estrella ⭐
> - Un círculo 🔴
> - Un cuadrado más grande 🟦
> - **(correcta)** Un triángulo 🔺
> Explicación: ¡Qué divertido es jugar con papel! Al doblar un cuadrado, podemos crear nuevas formas como rectángulos o triángulos.

- **critical** · correccion_disciplinar · evaluador: Doblar un cuadrado por la mitad da un rectángulo (o un triángulo sólo si se dobla por la diagonal) y el rectángulo no está entre las opciones, así que "triángulo" no es lo que verá el chico al doblar.
- **major** · calidad_distractores · evaluador: Estrella, círculo y "cuadrado más grande" son absurdos para un doblez y no representan ningún error típico.

**Pregunta 18** (cuestionario 4, Matemática)

> **true_false** — La cardinalidad de un grupo de juguetes 🧸 nos indica la cantidad total de elementos que hay en él.
> Respuesta: Verdadero
> Explicación: ¡Exacto! La cardinalidad es como decir 'tengo cinco juguetes'. Es el número que nos cuenta cuántos hay en total. 🔢

- **critical** · adecuacion_nivel · evaluador: La verdad o falsedad de la oración depende de leer "cardinalidad", un término que un chico de 6 años no puede decodificar ni usa hablando.

## Profesor de Historia — Secundario

Secundario, 4to Año · materias: Historia · tipos: multiple_choice, short_answer · intermedio/teorico

50 preguntas en 10 cuestionario(s). Gasto: Gemini USD 0.0000, Claude USD 0.0000.

Resumen del evaluador:
> Cuestionario completo de Historia 4to Año (50 preguntas): los temas están todos dentro del programa y casi todos los datos duros (Onganía, Revolución Libertadora, CONADEP, bolcheviques, Plan Cóndor) son correctos. El patrón dominante es el de distractores de relleno en las opciones múltiples (alternativas absurdas, con absolutos como «exclusivamente» o «todos», o directamente opuestas al tema), y le sigue el short_answer que pide una palabra sin que exista un término único, con listas aceptadas que mezclan conceptos distintos (22, 28, 33, 34, 42). En varias preguntas la respuesta ya está en el enunciado (5, 15, 16, 25, 27, 44), los mismos conceptos se repiten (hipótesis, microhistoria, historia cultural, memoria) y muchas empiezan con «Un texto plantea…» sin ningún texto.

### Ejemplos (los más graves, con la pregunta completa)

**Pregunta 35** (cuestionario 7, Historia)

> **short_answer** — Durante el auge del neoliberalismo en las décadas finales del siglo XX, las economías regionales sufrieron una reconfiguración profunda. ¿Qué fenómeno de desarticulación social ocurrió en las regiones debido al cierre de empresas estatales que funcionaban como centros de vida comunitaria?
> Respuestas aceptadas: pueblos fantasma / despoblamiento / desarticulación social
> Explicación: El cierre de ramales ferroviarios o empresas estatales no solo fue una decisión económica, sino que provocó el aislamiento y la decadencia de pueblos enteros. Este proceso es central para analizar el impacto social del neoliberalismo en el interior del país.

- **critical** · correccion_disciplinar · evaluador: No existe un término canónico: se aceptan «pueblos fantasma», «despoblamiento» y «desarticulación social» (esta última ya está en el enunciado) y el alumno sólo puede adivinar la palabra del generador.

**Pregunta 6** (cuestionario 2, Historia)

> **short_answer** — Un texto plantea que el modelo de sustitución de importaciones (ISI) no solo buscaba la industrialización, sino también reducir la dependencia externa. ¿Cuál es el nombre del proceso económico que define el reemplazo de productos manufacturados extranjeros por bienes producidos localmente?
> Respuestas aceptadas: sustitución de importaciones / industrialización por sustitución de importaciones
> Explicación: El modelo ISI fue fundamental para el desarrollo industrial en América Latina. Recordá que el objetivo central era la autonomía económica mediante la producción nacional de bienes de consumo.

- **major** · calidad_distractores · evaluador: La respuesta («sustitución de importaciones») figura textualmente en el enunciado, así que la pregunta no mide nada.

**Pregunta 7** (cuestionario 2, Historia)

> **multiple_choice** — Durante el peronismo, se implementaron políticas sociales y económicas que transformaron la estructura de clases. ¿Qué concepto describe la alianza entre el Estado, los sindicatos y los empresarios para fomentar el mercado interno?
> - Justicialismo
> - **(correcta)** Corporativismo
> - Liberalismo económico
> - Neoliberalismo
> Explicación: El peronismo reconfiguró la relación entre los actores sociales. Identificar este concepto es clave para entender la dinámica del Estado interventor en ese período.

- **major** · correccion_disciplinar · evaluador: Presentar «corporativismo» como el concepto que describe la alianza Estado-sindicatos-empresarios del peronismo es una lectura historiográfica discutida dada como dato, y «Justicialismo» también es defendible.

## Profesora de Lengua — Secundario

Secundario, 4to Año · materias: Lengua y Literatura · tipos: multiple_choice, short_answer · intermedio/teorico

50 preguntas en 10 cuestionario(s). Gasto: Gemini USD 0.0000, Claude USD 0.0000.

Resumen del evaluador:
> Cuestionario completo de Lengua 4to Año (50 preguntas): todos los temas están en el programa, pero 47 de 50 preguntas son recitado de definiciones («¿cómo se denomina…?», «¿cuál es la función…?») sin que el alumno lea ni analice un texto; sólo las preguntas 26, 36 y 38 trabajan sobre un caso concreto. Por eso el primer hallazgo va como critical: el cuestionario entero no evalúa comprensión. En las opciones múltiples los distractores son conductas absurdas o frases opuestas al tema, y en los short_answer abiertos (2, 31) la lista cerrada de respuestas premia adivinar la palabra del generador. «Cita de autoridad» se repite tres veces (16, 42, 46) y tesis, argumentos y contraargumentación también se repiten.

### Ejemplos (los más graves, con la pregunta completa)

**Pregunta 1** (cuestionario 1, Lengua y Literatura)

> **short_answer** — En el contexto de un debate académico, ¿qué nombre recibe la técnica que consiste en retomar los argumentos del oponente para demostrar sus contradicciones internas?
> Respuestas aceptadas: refutación / contraargumentación
> Explicación: Identificar las falacias o contradicciones en el discurso ajeno es fundamental para una escucha crítica. Esta técnica es esencial para fortalecer tu propia postura en cualquier intercambio de ideas.

- **critical** · adecuacion_programa · evaluador: Casi todo el cuestionario (47 de 50) son definiciones de manual sin texto ni caso concreto; sólo las preguntas 26, 36 y 38 operan sobre una situación dada, así que el cuestionario no mide la comprensión que dice medir.
- **major** · correccion_disciplinar · evaluador: «Refutación» es la técnica descripta, pero la lista acepta «contraargumentación», que es otra estrategia (presentar una postura opuesta a la propia).

**Pregunta 2** (cuestionario 1, Lengua y Literatura)

> **multiple_choice** — Al participar en una discusión grupal, ¿cuál es la función principal de los conectores de contraste como 'sin embargo' o 'no obstante'?
> - **(correcta)** Oponer una idea nueva a la anterior para matizar o contradecir.
> - Introducir una conclusión definitiva sobre el tema tratado.
> - Añadir información complementaria que refuerza la idea anterior.
> - Sustituir el sujeto de la oración para evitar repeticiones.
> Explicación: El uso preciso de conectores permite que tu pensamiento fluya con claridad. Estas partículas son herramientas poderosas para matizar opiniones y demostrar que has comprendido la complejidad del tema en debate.

- **major** · adecuacion_programa · evaluador: Se contesta recitando el manual (función de «sin embargo») sin operar sobre ningún texto ni caso, y no mide comprensión.

**Pregunta 3** (cuestionario 1, Lengua y Literatura)

> **short_answer** — En la escucha comprensiva y crítica, ¿qué proceso cognitivo implica distinguir entre los hechos objetivos expuestos y las opiniones personales del orador?
> Respuestas aceptadas: análisis crítico / discriminación de información / evaluación de fuentes
> Explicación: La capacidad de separar datos verificables de juicios de valor es el núcleo del pensamiento crítico. Es una habilidad que te permitirá navegar con mayor autonomía en la sobreabundancia de información actual.

- **major** · correccion_disciplinar · evaluador: No hay un término único para «distinguir hechos de opiniones» y la lista acepta tres expresiones sueltas («análisis crítico», «discriminación de información», «evaluación de fuentes»).
- **major** · adecuacion_programa · evaluador: Se contesta recitando el manual (nombre del proceso de distinguir hecho y opinión) sin operar sobre ningún texto ni caso, y no mide comprensión.

## Profesor de Matemática — Superior, Tecnicatura en Análisis de Sistemas

Superior, 1er Año · materias: Matemática · Tecnicatura Superior en Análisis de Sistemas · tipos: multiple_choice, numeric, short_answer · avanzado/mixto

25 preguntas en 5 cuestionario(s). Gasto: Gemini USD 0.0000, Claude USD 0.0000.

Resumen del evaluador:
> Los temas están todos dentro de las siete unidades y las respuestas numéricas son correctas (P(2)=8, imagen [40,100], mínimo 4, límite 8, tasa media 17, derivada en 20 igual a 30, x=300). El patrón que se repite es el decorado: sólo 5 de 25 preguntas (idx 5, 6, 12, 16, 21; un 20 %) están situadas de verdad en el dominio, contra el mínimo de la mitad, y 17 más son vocabulario de sistemas pegado a un ejercicio genérico (polinomios, límites, derivadas, cuadráticas). Además hay descuidos de rigor: C(x) llamado costo marginal, f(t)=0 llamada inecuación, un gráfico en [-3,3] con respuesta (-∞,0), y x^n con n real sin dominio. Las preguntas 9 y 14 repiten la misma condición de continuidad.

### Ejemplos (los más graves, con la pregunta completa)

**Pregunta 1** (cuestionario 3, Matemática)

> **short_answer** — En el contexto de un sistema de gestión de inventarios, si definimos una expresión algebraica que representa el costo total de almacenamiento en función de la cantidad de unidades $x$, ¿qué condición fundamental debe cumplir dicha expresión para ser clasificada formalmente como un polinomio en la variable $x$?
> Respuestas aceptadas: exponentes naturales / exponentes enteros no negativos / exponentes no negativos
> Explicación: Un polinomio requiere que los exponentes de la variable sean números naturales (incluyendo el cero) y que los coeficientes pertenezcan al cuerpo de los números reales. La presencia de exponentes negativos o fraccionarios invalidaría la estructura polinómica necesaria para el modelado de costos.

- **major** · situacion_profesional · evaluador: El "sistema de gestión de inventarios" decora la definición de polinomio: sin el contexto la pregunta es idéntica.

**Pregunta 2** (cuestionario 3, Matemática)

> **short_answer** — En un sistema de control de stock, el costo de mantenimiento de un servidor se modela mediante el producto notable $(3x + 2y)^2$. Calculá el desarrollo de esta expresión algebraica para determinar el costo total expandido.
> Respuestas aceptadas: 9x^2 + 12xy + 4y^2 / 9x^2+12xy+4y^2
> Explicación: Para resolver este producto notable, aplicamos la regla del cuadrado de un binomio: $(A + B)^2 = A^2 + 2AB + B^2$. En este caso, $A = 3x$ y $B = 2y$, resultando en $(3x)^2 + 2(3x)(2y) + (2y)^2 = 9x^2 + 12xy + 4y^2$.

- **major** · situacion_profesional · evaluador: Decir que el costo de un servidor "se modela mediante el producto notable (3x+2y)^2" es decoración, el ejercicio es desarrollar un cuadrado de binomio.

**Pregunta 3** (cuestionario 3, Matemática)

> **short_answer** — Al optimizar el rendimiento de un algoritmo de procesamiento de datos, se presenta una expresión de la forma $(a - b)^2$. ¿Cuál es la denominación técnica del resultado obtenido al desarrollar este producto notable?
> Respuestas aceptadas: cuadrado de un binomio / cuadrado de una diferencia
> Explicación: El desarrollo $(a - b)^2 = a^2 - 2ab + b^2$ es un producto notable fundamental denominado cuadrado de un binomio. Identificar esta estructura permite simplificar expresiones complejas en el diseño de algoritmos de manera eficiente.

- **major** · correccion_disciplinar · evaluador: El resultado de desarrollar (a-b)^2 es un "trinomio cuadrado perfecto"; "cuadrado de un binomio" nombra el producto notable, no el resultado como pide la consigna.
- **major** · situacion_profesional · evaluador: "Al optimizar el rendimiento de un algoritmo se presenta (a-b)^2" no cambia el problema, solo lo decora.


