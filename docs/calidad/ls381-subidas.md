# LS381 · Las subidas de archivos

Rutas y pantallas revisadas: `POST /api/teacher/programs/extract` y `POST /api/curriculum/parse-program` (programa en PDF, DOCX, DOC o foto), `POST /api/admin/programas` (lote de programas, solo admin), `POST /api/teacher/banco/examen-viejo/leer` (examen en PDF, DOCX, DOC o foto), la importación de Moodle XML y GIFT (`lib/importar-moodle.ts`, se lee en el navegador y solo viaja JSON a `/api/teacher/banco/importar`), la importación de alumnos en CSV (`lib/importar-alumnos.ts`, también en el navegador, y `POST /api/teacher/grupos/[id]/importar`) y los CSV que se descargan (planilla del grupo, planilla de la tarea, opiniones). Todo con mocks y archivos armados en el test.

## Las cuatro preguntas

| Pregunta | Resultado |
|---|---|
| ¿Tope de tamaño antes de leerlo entero? | Cada ruta tiene su tope (5 MB programas, 4 MB examen) y lo mira antes de leer el contenido del archivo, pero **`req.formData()` junta el pedido entero en memoria antes de que se pueda mirar `file.size`**. Corregido: si el `Content-Length` ya declara más que el tope más 512 KB de formulario, 413 sin leer nada (`lib/peso-del-pedido.ts`, en `extract`, `parse-program` y `examen-viejo`). Un pedido sin `Content-Length` sigue frenado por el límite de la plataforma (4,5 MB en Vercel) y por el `file.size` de cada ruta. El Moodle (5 MB) y el CSV de alumnos (1 MB) miran `file.size` en el navegador antes de leer, y el servidor del banco corta el pedido a 3 MB y el de alumnos a 200 nombres por pedido. |
| ¿Tipo por contenido, no por extensión? | Sí en los tres caminos de documentos: extensión o tipo del navegador, y además los primeros bytes (`%PDF`, `PK`, la firma de DOC, PNG, JPEG, `RIFF…WEBP`) antes de abrir el cupo o la IA. **Hueco corregido en `examen-viejo`:** para un .docx solo se miraba `PK`, que dice cualquier zip; un zip cualquiera o una bomba abría el cupo de IA y recién después fallaba al leerlo. Ahora se revisa el directorio del zip (`revisarZip`, el mismo de los programas) antes del cupo. El Moodle y el CSV se leen como texto y el formato se decide por el contenido (`<` al principio = XML, si no GIFT / lista), no por la extensión. |
| Vacío, corrupto, ZIP bomba, XML con entidades externas o billion laughs | **Vacío:** `extract` y `parse-program` lo frenan en la cabecera (400) y `examen-viejo` con `size === 0`; tests nuevos. **Corrupto:** PDF o Word que no se abre = 422 sin gastar IA (BI7a). **Bomba:** `revisarZip` (LS286) lee solo el directorio central y rechaza más de 100 MB descomprimidos o más de 5.000 entradas, también la declaración zip64; ya cubría `extract` y `parse-program`, y ahora también `examen-viejo`. **XML:** el lector es propio (`leerXml`), no hay DTD, ni entidades externas, ni expansión: un `<!DOCTYPE …>` hace fallar la lectura («Etiqueta inválida») y una entidad que no es de las cinco de XML o numérica queda como problema; no hay XXE ni billion laughs. Quedan fijados con tests. **Hueco real corregido:** un archivo cortado en medio de una etiqueta de cierre (`…</quiz`) hacía que la lectura **no terminara nunca** (el índice volvía a 0 y cada vuelta sumaba un nodo): el navegador del docente se colgaba subiendo un Moodle XML truncado. Ahora da un problema y la importación avisa. |
| ¿El CSV con fórmulas vuelve a exportarse sin neutralizar? | **Sí, era real.** `descargarCsv` (planilla de notas del grupo y de la tarea) ponía todo entre comillas pero no neutralizaba: el nombre de un invitado que entra como `=HYPERLINK("http://…","clic")` o un nombre pegado en la lista de alumnos se bajaba tal cual al Excel del docente. Ahora pasa por `lib/csv-seguro.ts` (`armarCsv`): un apóstrofo delante de `= + - @` o tabulador. El CSV de opiniones ya lo hacía (`celdaCsv`); ahora comparte la misma función. La importación del CSV de alumnos descarta caracteres de control y la fórmula queda como nombre; la protección está al exportar. |

## Corregido (un test cada uno)

1. Exportación de CSV sin fórmulas (`lib/csv-seguro.test.ts`: 6 inicios peligrosos, el caso común, comillas y el archivo completo).
2. `leerXml` sin cuelgue con cierre cortado (`lib/moodle-xml-validar.test.ts`: 5 archivos truncados) más tests que fijan XXE, billion laughs, entidad desconocida, anidado de 50.000 niveles y XML hostil por `importarDeMoodle`.
3. Tope por `Content-Length` antes de `formData()` (`lib/peso-del-pedido.test.ts` y un 413 en cada una de las tres rutas).
4. `examen-viejo`: un .docx con `PK` pero sin zip, y una bomba, dan 422 antes del cupo (2 casos); vacío y tipo que no coincide, sin abrir el cupo (3 casos).
5. `extract` y `parse-program`: un cuerpo que no es un formulario da 400 (no un error sin atrapar); un campo de texto llamado `file` no cuenta como archivo.

## Para decidir (sin cambiar)

- **`/api/admin/programas` (lote, solo admin)** lee cada archivo entero y mira el peso después; con varios archivos el pedido está acotado por la plataforma. No le agregué el tope previo: es una ruta de admin y no se pidió. Si se quiere, `pedidoDeclaraMasDe(req, MAXIMO_POR_PEDIDO * PESO_MAXIMO_BYTES)`.
- **El pedido sin `Content-Length` (chunked)** no se puede cortar antes de leer con `formData()`. Haría falta leer el cuerpo como flujo con tope, algo más grande de tocar; hoy lo frena Vercel (4,5 MB).
- **`revisarZip` confía en los tamaños que declara el zip.** Un zip que miente (declara poco y descomprime mucho) lo rechaza la librería al abrirlo (comprueba el tamaño real contra el declarado), pero sin tope de memoria propio. No se probó con una bomba que mienta: no hay dependencia nueva para armarla.
- Sin dependencias nuevas ni migraciones.

## Verificación

`npx vitest run` de los archivos tocados y los vecinos (csv, moodle, peso del pedido, extract, parse-program, examen-viejo, opiniones, planilla, importar, admin/programas, tests/sistema, tests/cuerpo-json): 362 verdes en 30 archivos más 84 de la tanda de rutas; `tsc` y eslint limpios.

## LS386 · El lote del admin y el resto de las rutas con `formData()`

Se buscaron en `app/` todas las lecturas de cuerpo entero (`req.formData()`, `req.arrayBuffer()`, `req.blob()`): quedaban cuatro rutas, y solo `POST /api/admin/programas` (el lote de programas del admin) no cortaba por `Content-Length`.

- **`/api/admin/programas`:** acepta hasta 5 archivos (`MAXIMO_POR_PEDIDO`) de 5 MB cada uno (`PESO_MAXIMO_BYTES`). Ahora, si el pedido declara más de 5 × 5 MB (más los 512 KB de formulario de `peso-del-pedido`), responde 413 sin leerlo, con un texto nuevo en `PROGRAMAS_ADMIN.errores.pedidoGrande` (voseo). Antes juntaba todo en memoria y recién después miraba el peso de cada archivo.
- **Las otras tres** (`extract`, `parse-program`, `examen-viejo`) ya lo hacían desde LS381; no se tocó `parse-program` en esta tanda.
- **Candado:** `tests/subidas-con-tope-de-pedido.test.ts` falla si una ruta de `app/` lee el pedido entero y no llama a `pedidoDeclaraMasDe` antes (lista de excepciones vacía, solo se achica). Una subida nueva ya no puede olvidarse del tope.
- **Test de la ruta:** 413 sin llamar a `leerArchivoDePrograma` ni `crearBorrador`, y un lote que cabe sigue pasando.
- Sigue sin cubrirse el pedido sin `Content-Length` (chunked): lo frena la plataforma. Sin migraciones ni dependencias.

Verificación: `npx vitest run app/api/admin/programas tests/subidas-con-tope-de-pedido tests/sistema tests/textos` verde; `tsc` y eslint limpios.
