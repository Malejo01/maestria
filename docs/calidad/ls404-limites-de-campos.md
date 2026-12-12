# LS404 · Límites de campos del lado del servidor

Los formularios del docente (y la entrada del alumno a un grupo) frenaban el largo con `maxLength` en la pantalla. Eso lo hace el
navegador: un pedido armado a mano pasa de largo. Esta tanda revisó cada ruta de `app/api/teacher/**` y `app/api/student/**` que
guarda texto del usuario, más la entrada del invitado a un grupo (`/api/classrooms/join`, el único texto que escribe un alumno que
no es una respuesta), y le pidió tres cosas:

1. el mismo tope que la pantalla,
2. nada de caracteres de control,
3. nada que quede vacío después del `trim` donde la pantalla exige algo.

## Qué es «carácter de control»

C0 (0 a 31) y DEL, C1 (127 a 159) y los separadores de línea y de párrafo de Unicode (U+2028, U+2029). En un campo de una línea no
se admite ninguno (tampoco el salto de línea ni la tabulación); en uno de varias líneas se admiten el salto de línea y la tabulación.

## Lo nuevo

- `lib/texto-de-campo.ts` (con `lib/texto-de-campo.test.ts`): `tieneControles`, `sinControles`, `leerCampo` (recorta, mide, rechaza
  controles y vacío), `mensajeDeCampo`, `textoSeguro` (lo mismo para un esquema de Zod), `metadatoLimpio`, `identificadorCorto` y
  `nombreDePersonaLimpio`. Los mensajes (voseo) están en `TEXTO_DE_CAMPO`, `lib/textos.ts`.
- `tests/topes-de-campo.test.ts`: la guardia (ver abajo).
- Nuevos topes en `TOPES_DOCENTE` (`lib/topes-docente.ts`): `jurisdiccion` 120 y `contextoPedagogico` 20.000. Los topes que ya
  existían no cambiaron.

## Criterio: rechazar o limpiar

- **Rechazar con 400 y mensaje** donde la ruta ya devolvía 400 por el largo o el vacío (nombre de grupo, de materia, título, nombre
  del alumno, contexto, ficha, banco).
- **Limpiar en silencio** donde la ruta ya recortaba sin avisar o el texto no lo escribe nadie a mano: próximos pasos del informe, nota
  de una corta, respuesta de un ensayo, nombre del invitado, nombre y tipo del archivo subido, preguntas que van al banco (pueden venir
  de la IA o de un archivo: se les sacan los controles, no se rechaza la pregunta).
- **Un valor viejo que ya traía controles puede reenviarse igual** (título de cuestionario, nombre de materia): así un autoguardado sobre
  un dato anterior a esta tanda no se rompe. Sólo se rechaza si el valor es otro.

## Tabla: campo, tope del cliente, tope del servidor antes y después

«—» es que no tenía tope o la pantalla no pone `maxLength`. «Ctrl» es la regla de caracteres de control; «Vacío» es el rechazo de lo
que queda vacío después del `trim`.

| Campo | Ruta | Cliente | Servidor antes | Servidor ahora |
|---|---|---|---|---|
| Nombre del grupo (crear) | `POST /api/teacher/classrooms` | — | 120, vacío | 120, vacío, **Ctrl**, **tipo** (un objeto ya no se guarda como «[object Object]») |
| Nombre del grupo (renombrar) | `PATCH /api/teacher/classrooms/[id]` | — | 120, vacío | 120, vacío, **Ctrl**, **tipo** |
| Nombre del alumno (alta) | `POST /api/teacher/alumnos` | 80 | 80, vacío | 80, vacío, **Ctrl** (se mira antes de juntar espacios) |
| Nombre de la materia nueva (alta) | `POST /api/teacher/alumnos` | 80 | 80 (recorta), vacío | 80, vacío, **Ctrl** |
| «Otro» de la preparación (alta y ficha) | `POST /api/teacher/alumnos`, `PATCH /api/teacher/alumnos/[userId]` | 60 | 60, vacío | 60, vacío, **Ctrl** |
| Qué prepara el alumno (contexto) | `PATCH /api/teacher/alumnos/[userId]` | 120 | 120 | 120, **Ctrl**, **tipo** |
| Próximos pasos del informe | `POST /api/teacher/alumnos/[userId]/informes` | 800 | 800 (recorta) | 800 (recorta), **Ctrl** (se sacan) |
| Nombre en la ficha | `POST /api/teacher/fichas` | 80 | 80, vacío | 80, vacío, **Ctrl** |
| Campos cortos de la ficha (año, institución, orientación, contacto, responsable) | `POST /api/teacher/fichas` | 120 | 120 | 120, **Ctrl** (una línea) |
| Cómo evalúa, observaciones | `POST /api/teacher/fichas` | 1000 | 1000 | 1000, **Ctrl** (admite saltos de línea) |
| Temas que le cuestan (ficha) | `POST /api/teacher/fichas` | — | 200 c/u, no recortaba (`'   '` valía) | 200 c/u, recorta, **Vacío**, **Ctrl** |
| Temas marcados desde un diagnóstico | `POST /api/teacher/diagnosticos/marcar-temas` | — | sin tope por tema (sólo 200 temas) | 200 por tema (el de la ficha), recorta, **Vacío**, **Ctrl** |
| Nota de una respuesta corta | `POST /api/teacher/correcciones/cortas` | 300 | 300, sin controles | sin cambios (ya cumplía) |
| Título del cuestionario (crear) | `POST /api/teacher/quizzes` | 120 | 120, vacío | 120, vacío, **Ctrl**, **tipo** |
| Título del cuestionario (editar) | `PATCH /api/teacher/quizzes/[id]` | 120 | 120, vacío | 120, vacío, **Ctrl** (salvo el viejo reenviado igual) |
| Materia del cuestionario | `POST /api/teacher/quizzes` | — | vacío | vacío, **Ctrl**, **tipo** |
| Contexto pedagógico del cuestionario | `POST /api/teacher/quizzes` | — | **sin tope** | 20.000, **Ctrl** (varias líneas) |
| Nombre de la materia (crear) | `POST /api/teacher/programs` | — | 120, vacío | 120, vacío, **Ctrl**, **tipo** |
| Nombre de la materia (editar) | `PATCH /api/teacher/programs/[id]` | — | 120, vacío | 120, vacío, **Ctrl** (salvo el viejo reenviado igual), **tipo** |
| Jurisdicción | `POST` y `PATCH /api/teacher/programs` | — | **sin tope** | 120, **Ctrl** |
| Nombre y tipo del archivo del programa | `POST /api/teacher/programs` | — | **sin tope** | 255 y 100, sin controles (se limpian) |
| Ícono y color de la materia | `POST` y `PATCH /api/teacher/programs` | — | **sin tope** (cualquier texto) | identificador corto `a-z0-9-` de hasta 30; si no, el valor por defecto o el actual |
| Título propio de un diagnóstico | `POST /api/teacher/diagnosticos/[id]/cuestionarios` | 80 | 80 | 80, **Ctrl** |
| Enunciado y explicación de una guardada | `PATCH /api/teacher/banco/guardadas/[id]` | 2000 | 2000, vacío (enunciado) | 2000, vacío (enunciado), **Ctrl** (admite saltos de línea) |
| Opciones de una guardada | `PATCH /api/teacher/banco/guardadas/[id]` | 500 | 500, vacío | 500, vacío, **Ctrl** (una línea) |
| Respuestas aceptadas de una guardada | `PATCH /api/teacher/banco/guardadas/[id]` | 2000 (todas juntas) | 500 c/u, hasta 5, vacío | 500 c/u, hasta 5, vacío, **Ctrl** |
| Pregunta que entra al banco (guardar, importar, examen viejo) | `POST /api/teacher/banco/**` | — | JSON de hasta 20.000 y esquema de la app | igual, y se le sacan los **Ctrl** a todos sus textos |
| Pedazos al separar un tema | `POST /api/teacher/programs/[id]/separar-tema` | 200 | 200, vacío | 200, vacío, **Ctrl** (rechaza el pedido; saltos de línea y tabulaciones siguen colapsando a un espacio) |
| Nombres de alumnos al importar una lista | `POST /api/teacher/grupos/[id]/importar` | — | 200, vacío, sin controles | sin cambios (ya cumplía: `limpiar` de `lib/importar-alumnos.ts`) |
| Respuesta de un ensayo | `POST /api/quiz/save-result` y la corrección (`limpiarRespuesta`) | 6000 | 6000 (recorta) | 6000 (recorta), **Ctrl** (se sacan; saltos de línea y tabulaciones se conservan) |
| Nombre del invitado al entrar a un grupo | `POST /api/classrooms/join` | 80 | 80 (recorta); un objeto se guardaba como «[object Object]» | 80, juntando espacios, **Ctrl** (se sacan), **tipo**; sin nombre sigue pidiéndolo |

## Qué no se tocó, y por qué

- **Respuesta corta del alumno** (`/api/student/assignments/[id]/corregir`, `/api/quiz/grade-short-answer`): ya tiene tope (2000). No se
  le sacan controles a propósito: el veredicto de la corrección se firma sobre el texto exacto, y cambiarlo rompería la firma.
- **Rutas con texto que sólo viaja a la IA y no se guarda** (`regenerate-question` con la nota de rechazo, `ensayos/rubrica`, `programs/extract`,
  `programs/guide`): ya recortan o tienen tope de pedido (LS280, LS381). No se sumó la regla de controles porque no se guarda.
- **Rutas de admin** (`/api/admin/**`): fuera del alcance. Sus pantallas están en la tabla de la guardia como «fuera» con su motivo.
- **Filtro de búsqueda del banco** (100) y **códigos** (grupo, ingreso por mail, promocional): no son texto que se guarde.
- Los **ids** (`classroomId`, `alumno`, `invitacion`…) ya los resolvieron LS332/LS365 (`esIdDeLaBase`, `esIdDeTexto`).

## La guardia

`tests/topes-de-campo.test.ts` recorre `components/` y `app/` buscando cada `maxLength` y exige que esté en una tabla. La tabla da, para cada uno:

- `servidores`: el campo, de dónde se lee el tope del servidor (se compara con el de la pantalla, número contra número) y dónde lo aplica la
  ruta (el texto tiene que seguir apareciendo en ese archivo), o
- `fuera`: el motivo.

Un `maxLength` nuevo sin fila rompe el test; uno que cambia de valor en la pantalla sin cambiar en el servidor, también (se probó
cambiando a mano `separar-tema.tsx` de 200 a 201: rojo; revertido). No cubre qué ruta guarda qué campo: eso lo declara la fila, no se
deduce. Tampoco mira los topes de pantalla que no usan `maxLength` (un `slice` en el cliente, un contador).

## Tests (rojo a verde)

Cada ruta con fix tiene primero su test en rojo y después el arreglo:

- `app/api/teacher/classrooms/route.controles.test.ts` (11 casos): crear y renombrar con nulo, salto de línea, tabulación, DEL y U+2028; objeto como nombre.
- `app/api/teacher/programs/route.controles.test.ts` y `app/api/teacher/programs/[id]/route.controles.test.ts`: nombre, jurisdicción, archivo, ícono y color; el nombre viejo reenviado igual.
- `app/api/teacher/quizzes/route.controles.test.ts`: título y materia al crear, contexto pedagógico, título al editar (y el viejo reenviado igual).
- `lib/agregar-alumno.controles.test.ts`: nombre, materia nueva y «otro» con cada control.
- `app/api/teacher/alumnos/[userId]/route.controles.test.ts`: contexto y «otro» de la preparación.
- `app/api/teacher/diagnosticos/[id]/cuestionarios/route.controles.test.ts`, `marcar-temas/route.test.ts` (casos nuevos), `lib/fichas.test.ts`, `lib/banco-guardadas.test.ts`, `lib/separar-guardado.test.ts`, `lib/ensayo.test.ts`, `lib/informe-familia.test.ts` y `app/api/classrooms/join/route.test.ts` (casos nuevos).
- `lib/texto-de-campo.test.ts`: el helper.

Resultado: 110 archivos y 1032 tests en `app/api/teacher`, `app/api/classrooms`, `app/api/student` y las `lib` tocadas; `tests/` completo 92 archivos y 1337 verdes (5 archivos y 12 tests omitidos de antes); `tsc` y `eslint` limpios.

## Para Mauro

- Nada de migraciones ni variables.
- Un docente que **sigue editando algo que ya tenía controles** (un título o un nombre de materia viejos) no se entera: se le deja reenviarlo igual. Si prefiere que se limpien de golpe, es un `UPDATE` con `regexp_replace` sobre `teacher_quizzes.title`, `teacher_programs.subject_name`, `classrooms.name` y `classroom_members.display_name`; no se hizo porque toca datos.
- Los temas marcados desde un diagnóstico ahora tienen tope de 200, el mismo que la ficha: antes entraba uno más largo y después la ficha no se podía volver a guardar entera.
