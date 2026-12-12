# LS365 · Cuerpos JSON basura en las rutas que escriben

Se probó cada ruta POST, PATCH, PUT y DELETE de `app/api` (unas 130) con 13 cuerpos: vacío, JSON roto, `null`, arreglo, texto y número sueltos, `{}`, tipos equivocados, números como string, ids fuera de int4, negativos, objeto anidado donde va texto y strings enormes. Se midió el estado, si se abría un uso de IA (`guardAiCall`) y si un string de más de 20.000 caracteres llegaba a la base. La mayoría ya estaba bien (LS295 y los esquemas zod): lo que quedaba se corrigió.

## Corregido (un test por caso en `tests/cuerpos-basura.test.ts` y `lib/resultado-del-cliente.test.ts`)

| Ruta | Antes | Ahora |
|---|---|---|
| `POST /api/quiz/save-result` (alumno e invitado) | Un cuerpo sin cifras daba 500 (el `captureRouteFailure` saltaba en cada reintento del cliente, que reintenta los 5xx). Un `subject` de 1 MB, un `answers` enorme o `totalQuestions: 99999999999` llegaban a la base sin tope. | 400 con `lib/resultado-del-cliente.ts`: cifras enteras de 0 a 500, nota de 0 a 10, textos de hasta 300, hasta 100 temas, `answers` hasta 500 entradas y 1 MB. En una tarea las cifras del cliente se descartan (se recalculan), así que ahí solo se mira la forma de los textos. |
| `PATCH /api/teacher/classrooms/[id]/practica-temas` | Un cuerpo `"x"` o `123` lanzaba (`'temas' in 123`) y daba 500. | `leerCuerpoJson`: 400. |
| `POST /api/curriculum/parse-program` | `req.formData()` lanzaba con un cuerpo JSON o vacío: error sin atrapar. Un campo de texto llamado `file` pasaba por archivo. | 400 «Falta subir un archivo.»; solo vale un archivo de verdad. |
| `POST /api/teacher/ensayos/rubrica` | `consigna: {}` pasaba como «[object Object]» (más de 10 caracteres), abría un uso de IA y le mandaba eso al modelo. | Solo texto; si no, 400 antes del guard. |
| `POST /api/quiz/revancha` | `{}` abría un uso de IA y le pedía al modelo una revancha de «undefined». | 400 sin pregunta de verdad, antes del guard. |
| `POST /api/generate-quiz` (`resolveQuizRequest`) | `{}`, `topics` que no es arreglo o `subject` objeto abrían el uso de IA y fallaban después al recorrer los temas. | 400 «Faltan la materia, los temas o el modo.» antes del guard. |

## Revisado sin cambios

- Los helpers de `a-reforzar`, `racha`, `feedback/avisos/visto` y `autodidacta/*/opinion` ya acotan lo que toman (hasta 100 entradas, textos de 200 a 2000, ids enteros, 50 ids).
- Los strings de 100 KB a 1 MB en cualquier campo no llegaron a la base en ninguna otra ruta: o los corta un `slice`, o el zod, o el tope de entrada de LS280/LS289.
- Los 503 de `cuenta/avisos` y `banco/guardadas/[id]` son la válvula de migración (la tabla no existe en el mock), no un error.
- Los 500 que dio el barrido en `teacher/classrooms` (código único) y `reparto/.../deshacer` son artefactos del mock de la base (devuelve una fila inventada), no de la ruta.

## No se cambió (para decidir)

- `ayuda/como-hago`, `explain-error` y `generate-quiz` abren el uso de IA con cuerpos como `{ pregunta: '12' }` porque la forma es válida; es correcto, lo frena el tope de LS280/LS289.
- `save-result` sigue sin zod: la forma se valida a mano porque en una tarea el cuerpo trae campos que se descartan. Si se pasa a zod, hay que mantener esa distinción.

## Verificación

`npx vitest run tests/cuerpos-basura.test.ts lib/resultado-del-cliente app/api/quiz tests/cuerpo-json-en-rutas tests/ia-con-guardia tests/respuestas-sin-detalle` verde (145 tests), más 589 de las áreas tocadas; `tsc` y eslint limpios.
