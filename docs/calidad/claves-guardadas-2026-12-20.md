# CF1 · Auditoría de claves y distractores en lo guardado (staging, 20/12/2026)

Sin IA, solo lectura, contra **staging**. Reglas: `lib/validar-claves.ts`. Script: `scripts/qa/auditar-claves-guardadas.ts --env=staging`. Datos crudos: `docs/calidad/claves-guardadas-2026-12-20.json`. Costo: USD 0 (no se llamó a ningún modelo).

## N

| | Cantidad |
|---|---|
| Cuestionarios en `teacher_quizzes` | 64 |
| De prueba (e2e: prefijo `E2E` o `stg-`, o «Pregunta de prueba»), aparte | 23 (109 preguntas auditables) |
| Reales (incluye cuestionarios de ejemplo del demo) | 41 |
| **N = preguntas reales auditables** (opción múltiple, V/F, numérica) | **227** |
| N sin repetidas (mismo enunciado y opciones: copias del mismo cuestionario) | 150 |
| Otros tipos (corta, correspondencia, etc.), no auditados | 26 |

N >= 100, así que hay porcentaje. Pero es un N chico y **muy repetido**: 77 de las 227 son copias (por ejemplo, el mismo enunciado en cinco cuestionarios casi idénticos). Por materia, solo matemática (N = 147) llega a 100; lengua (59), ejemplo del demo (16) y ciencias naturales (5) quedan «sin significancia» y se informan como cantidades. De las 227, 154 son de opción múltiple de cuatro opciones; las otras 73 se reparten entre verdadero o falso, numéricas y otros tipos con opciones, sin N suficiente para sacar una tasa propia de las reglas de V/F y numéricas.

No se miraron las respuestas de los intentos (`quiz_answers`): el N de `teacher_quizzes` alcanzó y las repetiría.

## Tasa por regla (preguntas reales, N = 227)

| Regla | Casos | Tasa |
|---|---|---|
| clave fuera de las opciones | 0 | 0,0 % |
| no hay una sola correcta | 0 | 0,0 % |
| opciones duplicadas | 0 | 0,0 % |
| opciones casi duplicadas | 0 | 0,0 % |
| distractor igual a la clave | 0 | 0,0 % |
| «ninguna»/«todas» con otra correcta | 0 | 0,0 % |
| V/F con clave no booleana | 0 | 0,0 % |
| numérica sin número legible | 0 | 0,0 % |
| numérica con tolerancia absurda | 0 | 0,0 % |
| explicación nombra otra opción | 0 | 0,0 % |
| **sesgo de longitud** (la correcta es la más larga por 1,5x y 12 caracteres) | 10 | 4,4 % (4,7 % sin repetidas) |

Por materia solo matemática es significativa: sesgo de longitud 6,1 % (9 de 147); el resto de las reglas, 0. En lengua hay 1 caso de sesgo de longitud (N = 59, sin significancia).

## Sesgo en el conjunto

- **Posición**, 4 opciones: la correcta cae en A/B/C/D 53/23/48/30 (N = 154, chi2 = 15,9, supera el 7,81 del 5 %): parece sesgada hacia A y C. **Sin las repetidas** es 35/20/30/20 (N = 105, chi2 = 6,4): parejo. El sesgo aparente viene de las copias; con este N no se puede afirmar un sesgo del generador, aunque B y D bajan en las dos cuentas y vale repetir la medida con más preguntas.
- **Longitud**: la correcta es la única más larga en 35 de 154 (22,7 %); el azar daría ~38,5 (25 %). **No hay sesgo de longitud en el conjunto.** Los 10 casos de la tabla son los extremos (la correcta mide el doble o más que las otras), concentrados en preguntas conceptuales de geometría y de lengua.

## Qué se encontró y qué no

1. **Las reglas «duras» dan 0.** En lo guardado no hay claves fuera de rango, ni múltiples, ni duplicadas, ni V/F rotas, ni numéricas sin número. La generación y el validador actual dejan una base limpia en estos aspectos; no hay un bug de generación que arreglar acá.
2. **Un único hallazgo real: la correcta mucho más larga** (4 a 5 %, en una sola materia con N suficiente). Es un rasgo de la generación (el modelo detalla la correcta y deja cortos los distractores) que un alumno puede usar de pista; no un error de la validación. No se arregla en este ítem. Si Mauro quiere actuar, el lugar es el prompt de `lib/education-context.ts` (pedir distractores de largo parecido) y se mediría antes y después.
3. **Una lección sobre la propia auditoría** (primera corrida, ya corregida): con una normalización que borraba signos y una similitud del 90 %, aparecieron «casos» que eran falsos: `5` contra `−5` (el menos se perdía) y dos opciones con LaTeX distinto. También marcaba como «casi iguales» distractores que difieren en una sola palabra clave («vértices» y «lados») y son a propósito. Se corrigió: el signo y el LaTeX cuentan, el umbral es 95 % y mínimo 20 caracteres. Con esto la regla de casi duplicadas queda para erratas y pequeñas variantes de escritura, no para distractores finos.
4. **Límites.** Estas reglas no ven si la clave es *verdadera* (eso es CF6, con IA); un distractor «también correcto» pasa; «explicación nombra otra opción» solo reconoce letras y la frase «la respuesta correcta es …». Staging tiene pocas preguntas reales, y muchas son de QA o del demo; no es una muestra del uso real de producción.

## Ejemplos

Los 10 ejemplos de «sesgo de longitud» están en el JSON, con el id del cuestionario y el número de pregunta (la consigna sale solo en la consola: staging es un clon de producción y el repo es público). Las demás reglas no tienen ejemplos porque dieron 0.

## Para CF6

Hay 227 preguntas verificables (150 sin repetidas) en staging: cumple el piso de 100 que pide la tanda, siempre que se tome la muestra de 60 de las **sin repetidas**.
