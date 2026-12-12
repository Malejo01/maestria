# LS388 · El veredicto del quiz, anunciado

Rama `ls/ls388-veredicto-anunciado`.

## Qué pasaba

Al tocar «Verificar», el panel «Correcto» / «Respuesta incorrecta» / «Sin calificar» aparecía en pantalla pero no estaba en una región viva: un lector de pantalla no lo decía. Y en la vista previa del docente «Verificar» desaparece al verificar, así que el foco caía al `<body>`.

## Qué se hizo (`components/quiz-engine.tsx`)

- **Una región viva más, siempre montada y oculta** (`<Anuncio data-veredicto>`, `role="status"`, `sr-only`), justo después de la de «vale tu primera respuesta». Cambia de texto una sola vez por verificación. El motor se monta de nuevo con cada pregunta: al pasar de pregunta arranca vacía y no repite el veredicto anterior. Con la devolución «al final» no dice nada (no hay veredicto a la vista).
- **Textos (`VEREDICTO` en `lib/textos.ts`)**: «Tu respuesta es correcta», «Tu respuesta es incorrecta», «Esta respuesta quedó sin calificar», «Tu respuesta quedó en corrección» (ensayo). Son distintos de los títulos visibles a propósito: no se lee dos veces lo mismo y los títulos siguen siendo únicos en pantalla.
- **Foco**: si tras verificar el foco quedó en el `<body>` (el botón desapareció o se deshabilitó), va a «Siguiente» (o «Volver al editor» en la última de la vista previa). Si la persona ya estaba en otro control, no se le roba. En el quiz normal el mismo botón pasa de «Verificar» a «Siguiente» y conserva el foco.
- `Anuncio` acepta atributos `data-*`.

## Práctica de invitados y TP

- La práctica de invitados usa el mismo motor (`QuizOverlay` → `QuizEngine`): queda cubierta.
- El trabajo práctico no tiene veredicto por pregunta; al corregir manda el foco al título de la devolución, que se lee. No se tocó.

## Tests

`components/quiz-engine.ls388.test.tsx`: región montada y vacía antes; «correcta» y «incorrecta» se dicen en el mismo nodo; una sola región con el veredicto tras re-render y ningún `role=status` visible; al pasar de pregunta vuelve a vacía; foco a «Siguiente» en la vista previa; foco que ya estaba en otro control no se roba; sin vista previa el botón conserva el foco.
`components/quiz-engine*`, `results-screen*`, `autodidacta`, `sistema` y `regiones-vivas-montadas`: 32 archivos, 290 verdes (`--maxWorkers=2`). `tsc` y eslint sin hallazgos. No se probó con lector de pantalla ni en el navegador.

## Textos para Mauro

Los cuatro de `VEREDICTO` (solo los oye un lector de pantalla).
