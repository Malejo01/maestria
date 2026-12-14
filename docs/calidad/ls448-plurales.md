# LS448 · Singular y plural

## Qué había

`lib/textos.ts` ya tenía un helper de plural, `contar(n, singular, plural)` (LS367): «1 unidad», «3 unidades». Lo usaban unas pocas funciones; el resto del archivo elige la forma a mano con `n === 1 ? '1 alumno' : \`${n} alumnos\`` y esas están bien. LS362 (números argentinos) no toca esto: `formatearNumero` formatea el número, no la palabra.

Lo que fallaba eran las funciones con **un solo molde en plural**: `(n) => \`${n} alumnos\``. Con 1 decían «1 alumnos».

## Cómo se buscó

No a ojo: un recorrido de todo lo que exporta `lib/textos.ts` (más de 300 funciones, a cualquier profundidad). Cada función se llama con el número 1, con 0 y con 2, una vez con el número en todos los argumentos y una vez por cada posición (los demás argumentos van en 5), y se mira la frase. El recorrido encontró **unas 70 funciones** que decían «1 <plural>». Las cazadas fueron:

- **Días, alumnos, preguntas, temas, cuestionarios, caracteres, archivos, ingresos, unidades, minutos, respuestas, pasos, veces, letras**, en frases de plan, cupos, topes, vencimientos, simulacro, banco, importación, mails, avisos y fichas.
- **«X de N <plural>»** con N = 1 («1 de 1 alumnos», «5 de 1 temas»): ahora «1 de 1 alumno».
- Concordancia del verbo cuando el número entra en la frase («hacen falta 1 cuestionarios» → «hace falta 1 cuestionario»; «las primeras 1» → «la primera»; «le quedan 1 días» → «le queda 1 día»; «Llegaron 1 de 5» → «Llegó 1 de 5»).

Todas pasan ahora por `contar` o, donde la frase cambia más que la palabra, por una elección de forma completa. No convertí las decenas de `n === 1 ? … : …` que ya estaban bien: no cambiaban nada en pantalla, y la guardia las vigila igual.

## Fuera de `textos.ts`

Un barrido de `app/`, `components/` y `lib/` con la forma `{n} <plural>` encontró y arregló:

| Archivo | Texto |
|---|---|
| `components/diagnostic-course-report.tsx` | «Las N respuestas escritas…», «N de M cuestionarios mezclaban…», «N respuestas escritas excluidas» |
| `components/diagnostic-report-card.tsx` | «Otras N respuestas tuyas…» |
| `components/curriculum-selector.tsx` | «✓ N unidades · M temas detectados» |
| `components/teacher-quiz-review.tsx` | «N preguntas.» al guardar |
| `app/(app)/teacher/diagnostico/vista.tsx` | «N alumnos · M cuestionarios» |
| `lib/planes.ts` | tres mensajes de tope y de plan vencido |
| `lib/evidencia-del-muro.ts` | «probá primero con tus N alumnos» |

Quedan como estaban, con motivo: los mensajes de error de la API con constantes (`LARGO_MAXIMO_NOMBRE_DE_GRUPO`, `MAX_PREGUNTAS_POR_EXAMEN`: nunca valen 1), `humanizeRetryAfter` (minutos y horas siempre ≥ 2 por cómo se arma), `ultimaActividad` («hace N días» solo desde 2), los textos que se mandan a la IA (`lib/quiz-generation.ts`, `lib/trabajo-practico-ia.ts`: no los lee una persona), `app/(entrada)/sign-in/dev` (pantalla de desarrollo), y `components/admin/acreditar-plan.tsx` (cupos de plan, siempre grandes).

## El 0

Con 0 va en plural. El recorrido busca «0 <sustantivo en singular>» sobre una lista de los sustantivos que se cuentan en la app (alumno, tarea, pregunta, día…) y no encontró ninguno: las funciones que tratan el 0 aparte ya dicen «ninguno», «todavía no» o «0 <plural>».

## Guardia

`tests/textos-plurales.test.ts` (8 tests):

- Recorre las funciones de `lib/textos.ts` (más de 300) y verifica que con **1** no salga «1 <palabra terminada en s>», con **0** no salga «0 <sustantivo en singular>», y con **2** no salga «2 <sustantivo en singular>».
- `EXCEPCIONES`: lo que el recorrido no puede juzgar, cada una con su motivo. Hoy son las variantes `varios` / `muchos` que van junto a un `uno` (solo se llaman con 2 o más) y la lista de nombres de `INICIO_DOCENTE`. Una excepción que ya no hace falta, o que ya no existe, hace fallar el test: la lista no junta polvo.
- Palabras que terminan en «s» y no se cuentan: «más», «mes», «es», «vos», «gratis», los días de la semana.
- Probado en rojo antes de arreglar: con el `textos.ts` sin tocar el test marcó 70 funciones.
- También prueba el detector (casos con y sin error) y `contar` con 0, 1 y 2.

`lib/textos-plurales.test.ts` (el de LS367) suma 11 casos de 0, 1 y 2 sobre las funciones que más se ven: caracteres del código, cupos y plan gratis, «hace N días», veces, días para un examen, botón de la prueba, topes, ingresos sin cuenta, banco, pasos.

Límites: el recorrido ve lo que devuelve la función con números; no ve los textos en JSX que arman la frase en el componente (los barrí a mano, arriba), ni distingue una cantidad de un número ordinal o de un código (por eso las excepciones).

## Gramática de paso que no toqué

`PLAN.limite.detalleGratis` dice «pasá a el tope» cuando el nivel es el tope (`nombreDeNivel` devuelve «el tope»). Es un error de contracción, no de plural; queda anotado, no lo cambié.
