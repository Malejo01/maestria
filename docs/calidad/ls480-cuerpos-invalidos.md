# LS480 · Las rutas de la API frente a un pedido inválido

## Qué había

La lectura segura del cuerpo ya existe: `lib/cuerpo-json.ts` (`leerCuerpoJson`, `pedidoIlegible`) y su guardia `tests/cuerpo-json-en-rutas.test.ts` (ninguna ruta hace `req.json()` sin `.catch`; única excepción con motivo: la baja de mails, que recibe un formulario). Los ids de la base ya tenían un helper (`esIdDeLaBase`, `lib/id-valido.ts`, LS298), pero cada ruta tenía su propia copia de la validación. Había pruebas puntuales (LS295, LS365, LS408) en unas pocas rutas.

## Qué se agregó

`tests/cuerpos-invalidos-en-rutas.test.ts`: recorre **todas** las `app/api/**/route.ts` que escriben (POST, PUT, PATCH, DELETE: 100 rutas, sin lista que mantener) con la sesión, la base, la IA y los avisos simulados, y a cada método le manda:

- cuerpo que no es JSON (`{`, vacío, `{"a":`), JSON que no es un objeto (`null`, `[]`, `[1,2]`, `5`, `"texto"`, `true`) y un formulario;
- un objeto con **cada campo que la ruta lee** (se sacan del código: `body.x`, `{ a, b } = body`) puesto con el tipo equivocado (un número, un objeto, un arreglo, un booleano, `-1`, `''`);
- para cada id de la URL: `abc`, `-1`, `0`, `1.5`, `99999999999999999999`, `%00`.

Exige: respuesta por debajo de 500 (el 503 de una válvula de migración se acepta: es respuesta pensada), ningún texto técnico en el cuerpo (trazas, `TypeError`, `Unexpected token`, nombres de la base…) y, para los ids numéricos de la URL, que **ningún id malo llegue a la base** (la base simulada anota los valores que recibe: una real lo rechazaría con un 500). Además verifica que el recorrido llegó de verdad (más de 2.000 pedidos, más del 40 % terminan en 400), y que ninguna ruta valide un id con `Number.isFinite(x) && x > 0`.

## Qué dio 500 (o lo habría dado)

Cuerpos no JSON, no objeto y campos con tipo equivocado: **ninguna ruta dio 500** (LS295, LS365 y LS408 ya lo habían cerrado; el recorrido lo confirma en las 100).

Ids de la URL: 10 rutas (y 23 archivos con la misma validación) aceptaban `1.5` o un número que no entra en un int4 (`99999999999999999999`) porque comprobaban `Number.isFinite(id) && id > 0`. Con una base real, el id llega a la consulta y Postgres responde «invalid input syntax» o «out of range for type integer»: un 500. Rojo → verde: el test falló en esas 10 rutas con los ids `1.5` y `99999999999999999999`, y pasa después del arreglo.

Arreglo (sin tocar permisos ni lógica): `!Number.isFinite(x) || x <= 0` y `!Number.isInteger(x) || x <= 0` pasan a `!esIdDeLaBase(x)` (y `isFinite(x) && x > 0` a `esIdDeLaBase(x)`) en 23 rutas: `admin/codigos/[id]`, `admin/reportes/[id]`, `quiz/save-result`, `teacher/classrooms` (+ `[id]`, `assignments`, `assignments/[assignmentId]` y `en-vivo`, `destinatarios`, `members`, `members/[memberId]`, `report`, `students/[userId]`), `teacher/programs/[id]` (+ `area`, `separar-tema`), `teacher/quizzes` (+ `[id]`, `corregir-tipos`, `duplicar`, `impact`, `regenerate-question`, `valoraciones`). Respuesta: el mismo 400/404 con el mismo texto de antes.

## Límites

- La base está simulada (devuelve vacío): lo que pasa **después** de pasar la validación, con una base real, no se prueba acá.
- Se prueba que el id malo no llega a la base solo para los ids numéricos de la URL (`id`, `assignmentId`, `memberId`, `repartoId`, `answerId`, `quizId`). Los ids que van en el cuerpo (`teacherQuizId`, `sourceClassroomId`, …) se validan con el mismo cambio, pero el test no los sigue campo por campo.
- Los ids de texto (`userId`, `clave`) son opacos: los valida `esIdDeTexto` donde hace falta (LS298b).
- Las rutas GET no entran en el recorrido (no leen cuerpo); la guardia del helper de ids sí las mira.

## Para Mauro

Nada de producto. No hay migraciones ni variables.
