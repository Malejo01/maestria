# LS434 · Revisión de los motivos de las excepciones de las guardias

Se abrió cada archivo anotado como excepción y se comprobó que el motivo sea cierto, que la cantidad coincida y que no haya un campo con validación propia sin `aria-invalid`. `tests/tablas-y-listas.test.ts` no existe en la rama (solo `tests/respaldo-tablas.test.ts`, que no es una guardia de excepciones): se saltea.

## `tests/campos-con-error.test.ts` (LS412)

Veredicto: **OK** = motivo cierto y cantidad correcta · **Falso** = el campo sí tiene validación propia · **Preciso** = motivo dudoso o inexacto, se reescribió.

| Archivo | Motivo anotado | Veredicto | Qué se hizo |
|---|---|---|---|
| `components/quiz-mode-dialog.tsx` | Cantidad con mínimo y máximo (min/max) y botones − y + | Falso: valida el rango, marca el borde en rojo y dice «rangoInvalido», pero el lector de pantalla no se enteraba | `aria-invalid` cuando se muestra el error y `aria-describedby` al texto del rango (que ahora tiene id). Sale de la lista (1 → 0) |
| `components/docente/correcciones.tsx` | Edición de texto: sin validación propia | Falso para la nota: acepta 0 a 10 y el botón se apaga fuera de rango sin decir por qué | La nota lleva `propsDeError` y un aviso «La nota va de 0 a 10.» (`ENSAYO.correcciones.notaInvalida`) cuando está escrita y fuera de rango. Quedan 2 devoluciones de texto libre (3 → 2) |
| `components/docente/traer-de-examen-viejo.tsx` | Sin validación en el navegador | Falso para la respuesta esperada de la abierta y el número de la numérica: `guardar()` los frena con «Pregunta N: …» | Tras un «Guardar» frenado, esos dos campos llevan `aria-invalid` (se recalcula en vivo al corregirlos). Quedan 7 (9 → 7) |
| `components/admin/gasto-anuncios.tsx` | Los errores salen en un aviso general (no hay validación de un campo) | Falso para el monto: `parsearMonto` lo valida antes de mandar | El monto lleva `aria-invalid` y `aria-describedby` al aviso (id `gasto-estado`); se limpia al escribir. Quedan 3 (4 → 3) |
| `components/curriculum-selector.tsx` | «El segundo es el filtro de materias» | Cantidad bien (2), pero el segundo campo es «Año de la carrera», no un filtro (el otro input es el selector de archivo) | Motivo corregido |
| `components/docente/ficha-pedagogica.tsx` | Ficha opcional; el que tiene validación (el primero) lleva aria-invalid | Dudoso: la edad fuera de 1 a 119 se descarta sin avisar | Motivo más preciso: dice que es el nombre el que valida y que la edad fuera de rango se descarta sin mensaje. No se tocó el campo (agregar un mensaje es una decisión de producto; ver «Para Mauro») |
| `components/admin/acreditar-plan.tsx` (6) | Errores en aviso general | OK: solo restricciones nativas (`required`, `min`/`max`) y selects con valores fijos; el error es del pedido | Sin cambios |
| `components/admin/codigos.tsx` (8) | Ídem | OK: `required`/`maxLength`/`min`/`max` nativos; sin validación propia en JS | Sin cambios |
| `components/admin/editor-de-programa.tsx` (2) | Ídem | OK: dos selects (año y nivel) con opciones fijas | Sin cambios |
| `components/admin/buzon-de-reportes.tsx` (1) | Ídem | OK: mensaje opcional con tope de largo | Sin cambios |
| `components/admin/compartir-programa.tsx`, `links-por-canal.tsx`, `components/institucion/invitar-docente.tsx` | Solo lectura (link para copiar) | OK (`readOnly`) | Sin cambios |
| `components/docente/agregar-alumno.tsx` (2) | Link de solo lectura y tipo de preparación opcional | OK: el selector no tiene error propio y los campos con validación ya llevan `aria-invalid` | Sin cambios |
| `components/docente/editar-guardada.tsx` (4) | Edición de texto: sin validación propia | OK: enunciado, opciones, respuestas aceptadas y explicación no se validan; el único campo validado (el número) ya lleva `aria-invalid` | Sin cambios |
| `components/docente/importar-alumnos.tsx` (2) | Grupo de destino y texto pegado; el archivo lleva aria-invalid | OK: el archivo usa `propsDeError`; el texto se lee en vivo y se explica en la vista previa | Sin cambios |
| `components/docente/importar-de-moodle.tsx` (2) | Botón apagado hasta que se puede | OK: el botón se apaga sin materia (con aviso asociado) y el título es opcional (tiene valor por defecto) | Sin cambios |
| `components/docente/grupo/traer-alumnos.tsx` (1) | Botón apagado hasta elegir | OK | Sin cambios |
| `components/docente/separar-tema.tsx` (1) | «Guardar» apagado con menos de dos | OK | Sin cambios |
| `components/docente/armar-diagnostico.tsx`, `compartir-informe.tsx`, `contar-como-le-fue.tsx`, `cortas-para-revisar.tsx` | Texto libre opcional | OK: solo `maxLength` nativo | Sin cambios |
| `components/share-quiz-dialog.tsx` (4) | Desde/hasta, link de solo lectura y mensaje; «Intentos» valida | OK: no hay validación cruzada de desde/hasta en el cliente; `errorDeIntentos` cubre el campo que sí valida | Sin cambios |
| Filtros y búsquedas (`diagnostico/vista`, `admin/embudo`, `filtros-del-historial`, `buscador-de-la-barra`, `banco-con-armado`, `banco-de-preguntas`, `buscador-de-alumnos`, `elegir-alumnos`, `controles-de-planilla`, `mis-grupos`, `mis-materias`) | Filtro o búsqueda | OK: ninguno valida ni muestra error | Sin cambios |
| `components/quiz-answer-inputs/*` (5), `components/quiz-engine.tsx` (2) | Respuesta del alumno: no se valida, se corrige | OK: una respuesta mala es una respuesta incorrecta, no un error de formulario | Sin cambios |
| `components/teacher-quiz-review.tsx` (17) | Los errores se dicen por pregunta y al guardar | OK por motivo (el error es del pedido o por pregunta); la cantidad coincide (la guardia la fija) | Sin cambios. Es el archivo más grande: si algún día se agrega un campo con validación propia, conviene sacarlo de esta lista |

Cantidades: la guardia exige que coincidan exacto (bajar el número obliga a editar la lista), así que las cantidades de los archivos sin cambios quedan comprobadas por el test.

## `tests/landmarks.test.ts` (LS411)

| Entrada | Motivo | Veredicto |
|---|---|---|
| `RAMA_ALTERNATIVA` · `(publica)/layout.tsx -> (entrada)/layout.tsx` | Sin sesión dibuja el marco de la entrada; con sesión, el caparazón | OK: `if (!viewer) return <EntradaLayout>` y si no, `Caparazon` |
| `MAIN_ALTERNATIVO` · `quiz-engine.tsx`, `results-screen.tsx` | `<main>` del cuestionario / resultados a pantalla completa | OK: ambos dibujan su `<main>` (el comentario de `QuizOverlay` lo documenta) |
| `MAIN_ALTERNATIVO` · `onboarding-gate.tsx` | Reemplaza a todo el contenido mientras no terminó el alta | OK: dibuja su propio `<main>` |
| `MAIN_ALTERNATIVO` · `pagina-no-encontrada.tsx` | `role="main"` solo sin marco, decidido con `closest(main)` | OK |
| `NAV_EXCLUYENTES` · `admin/nav-admin.tsx` | Pestañas del celular (`md:hidden`) y barra lateral (`hidden md:flex`) | OK: el `<header>` lleva `md:hidden` y el `<aside>` `hidden … md:flex`. Los dos `<nav>` comparten el mismo `aria-label`, justificado porque nunca se ven juntos |

## `tests/encabezados.test.ts`

| Entrada | Veredicto | Qué se hizo |
|---|---|---|
| `SOLO_REDIRIGEN` · `tips`, `sign-up` | OK: ambas hacen `redirect` | Sin cambios |
| `RAMA_ALTERNATIVA` · `(publica)/layout -> (entrada)/layout` | OK (mismo caso que en landmarks) | Sin cambios |
| `H1_ALTERNATIVOS` · `history` (3) | Falso: decía «la página lleva el de carga». El h1 de la página es el de la pantalla del invitado; los otros dos están en `historial-cliente.tsx` (con sesión y sin sesión) | Motivo reescrito |
| `H1_ALTERNATIVOS` · `teacher/page` (5) | Impreciso: decía «un h1 por sección (Hoy, Alumnos, Tareas, Materias)». El panel dibuja dos (Hoy, oculto, y Grupos) y los esqueletos suman tres (Hoy, Alumnos, Tareas); «Materias» no suma | Motivo reescrito |
| `informe/[token]`, `avisos-mail/baja`, `preparar`, `practicar` (7 pasos + borrador), `aula/[codigo]`, `probar/[nivel]`, `imprimir-una`, `diagnosticos/cargar`, `alumnos/invitacion`, `tareas/[id]/revisar`, `alumnos/[userId]`, `grupos/[id]`, `(entrada)/page` | OK: los h1 salen de estados que se excluyen (verificados abriendo página y componentes) | Sin cambios |

## Para Mauro

- Texto nuevo (voseo): «La nota va de 0 a 10.» en la corrección de respuestas largas.
- Decisión pendiente (no se tocó): en la ficha pedagógica, una edad fuera de 1 a 119 se descarta sin avisar. Si se quiere un mensaje, es un cambio de producto aparte.
