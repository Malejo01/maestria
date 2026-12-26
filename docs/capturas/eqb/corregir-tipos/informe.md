# EQB10.2 punto 3 · «Corregir N preguntas» con datos (ux-ui, 22/12/2026)

Persona: Mónica, profe particular que nunca usó la app. Tarea «EQB Tarea de Lengua 3 · Para corregir» (quiz 1681). Anchos 390 y 1280, modo claro. La IA nunca fue real.

## Cómo se probó (qué es simulado)
- **Pasada 1 (simulada):** `POST .../corregir-tipos` responde 503 con `{error}`. Capturas `03-*`, `07-*`.
- **Pasada 2 (simulada):** respuesta armada a mano con la forma de `PropuestaDeCorreccion`. La pregunta «mesa» va `via:'regla'` y la de «rápido» `via:'ia'`. Capturas `04-*`, `08-*`, `09-*`.
- **Pasada 3 (servidor real, sin IA):** al servidor real se le mandó solo la pregunta «mesa», que la regla corrige sin gastar IA. Captura `11-*`.
- Guardia: toda ruta `generate*` / `grade-short-answer` interceptada. Nunca se disparó.
- **Ojo, dato de staging alterado por mi prueba.** En la pasada 3 hice clic en «Aplicar» en Mis tareas con la lista de preguntas recortada. Mi script mandó una sola pregunta, así que el índice 0 de la respuesta cayó sobre la pregunta 1. Ese PATCH real guardó: la pregunta 1 de 1681 (opción múltiple «¿Cuál de estas palabras es un verbo?») pasó a ser un verdadero/falso ««mesa» es un sustantivo.».
  - Es un error de mi script, no de la app.
  - **Hay que volver a correr el seed** (`npx tsx scripts/seed-staging-eqb.ts --env=staging`).
  - Las capturas `01`–`10` son anteriores y muestran la tarea buena. La `12` ya muestra el estado alterado.

## Qué anda bien
- El botón se encuentra: está en la tarjeta (naranja, contorno) y en el aviso de «Revisá y aprobá» (1280 y 390).
- El nombre accesible del botón de la tarjeta incluye el título de la tarea: «Corregir 2 preguntas: EQB Tarea de Lengua 3 · Para corregir».
- El diálogo sale del `Dialog` de shadcn: `aria-labelledby` y `aria-describedby` presentes, Escape cierra.
- El foco vuelve al botón que abrió el diálogo, con Escape y con Cancelar, en las dos pantallas.
- El foco entra al diálogo en «Cancelar».
- Los textos están en voseo («Mirá», «destildá», «tocá», «Probá») y salen de `CORREGIR_TIPOS` y `ERRORES.corregirTipos`.
- El número del botón del diálogo baja al destildar («Aplicar 2 cambios» pasa a «Aplicar 1 cambio»).
- En Revisar, al aplicar desaparecen el aviso y el botón (`marcadas` pasa a 0). Aparecen «Cambios sin guardar» y un toast claro.
- En cada tarjeta de la revisión la pregunta marcada tiene su propio aviso con «Pasar a opción múltiple» y «Editar».
- Consola: solo el `Failed to load resource 503` de la pasada simulada. Sin errores ni avisos de hidratación.
- Reduced motion: la regla global de `app/globals.css:209` baja la animación del diálogo a 1e-05 s. OK.

**Nada bloquea.**

## Hallazgos

1. **Molesta · la tarjeta no explica qué está mal** (`components/docente/mis-tareas.tsx:385-388`, capturas `01-tarjeta-390/1280`).
   - Mónica ve un botón naranja «Corregir 2 preguntas» sin una línea que diga por qué.
   - No sabe si puede mandar la tarea igual, y «Mandar a mis alumnos» está justo debajo.
   - Propuesta:
     - Una línea `nota text-flojo` sobre el botón, con el texto nuevo `CORREGIR_TIPOS.pistaTarjeta`: «Hay preguntas de verdadero o falso escritas como pregunta (por ejemplo «¿Es…?»). Podés mandarla igual, pero conviene corregirlas.»
     - Verificar la parte de «Podés mandarla igual» con el equipo.
   - Esfuerzo bajo, impacto alto.

2. **Molesta · jerga «tipo no encaja con la consigna»** (`lib/textos.ts:1506,1509`).
   - Una profe no sabe qué es un «tipo». Es el texto de `resumen`, `detalle` y de `TIPO_INCOHERENTE.aviso`.
   - Propuesta:
     - `resumen(n)`: «Hay 2 preguntas de verdadero o falso escritas como pregunta.» Hay que cubrir también los otros dos problemas (`vf-pregunta-abierta`, `numerica-conceptual`), por ejemplo «Hay 2 preguntas que conviene reescribir para que se puedan contestar bien.»
     - `detalle`: «Mirá cada cambio y destildá los que no quieras.»
   - Esfuerzo bajo, impacto alto.

3. **Molesta · el diálogo promete algo falso en Revisar** (`lib/textos.ts:1509`, captura `08-*`).
   - El detalle dice «Nada se guarda hasta que toques Aplicar», pero en Revisar «Aplicar» no guarda. El toast después dice «Quedaron en la pantalla sin guardar».
   - Propuesta: `detalle` como función con un parámetro `guarda: boolean`.
     - En Mis tareas: «Al tocar Aplicar se guarda la tarea.»
     - En Revisar: «Al tocar Aplicar los cambios quedan en pantalla; guardás vos después.»
   - Pasar el parámetro desde `corregir-tipos-dialog.tsx:137`.
   - Esfuerzo bajo, impacto medio.

4. **Molesta · «Aplicar» queda fuera de pantalla** (`corregir-tipos-dialog.tsx:134,198`, capturas `04-*-390/1280`).
   - El pie no es sticky. Con 2 preguntas ya queda cortado a 1280x800 y más abajo del pliegue a 390. Con 8 preguntas hay que scrollear toda la lista.
   - Propuesta:
     - `DialogContent`: `flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl`.
     - Cabecera: `p-6 pb-3`.
     - Lista: `flex-1 overflow-y-auto px-6`.
     - `DialogFooter`: `border-t border-borde bg-superficie-base px-6 py-4`.
   - Esfuerzo bajo, impacto alto.

5. **Molesta · regla e IA se distinguen solo por un sufijo gris** (`corregir-tipos-dialog.tsx:170-173`, captura `04-*`).
   - «· corregida automáticamente» / «· reescrita por MaestrIA» van pegados al texto largo del problema, en `nota text-texto-suave`.
   - Lo que reescribe la IA merece más atención de la docente que un cambio mecánico.
   - Propuesta:
     - Una píldora aparte, antes del texto del problema.
     - Regla: `etiqueta rounded-full bg-superficie-base px-2 py-0.5 text-texto-suave` con «Cambio simple».
     - IA: `etiqueta rounded-full bg-flojo-fondo px-2 py-0.5 text-flojo` con ícono `Sparkles`: «Reescrita con IA · revisala».
     - Textos nuevos: `porRegla: 'Cambio simple'`, `porIa: 'Reescrita con IA · revisala'`.
   - Esfuerzo bajo, impacto medio.

6. **Molesta · nombre accesible de las casillas** (`corregir-tipos-dialog.tsx:154-174`).
   - El nombre sale de la etiqueta: «Pregunta 2Es verdadero o falso, pero… · corregida automáticamente». No hay separador y no dice cuál es la pregunta.
   - Propuesta:
     - `aria-label={T.casilla(p.indice + 1, p.antes.question)}`.
     - Texto nuevo: `casilla: (n, q) => 'Aplicar el cambio de la pregunta ' + n + ': ' + q`.
     - Dejar el `label` visible.
   - Esfuerzo bajo, impacto medio.

7. **Molesta · abrir el diálogo ya gasta IA** (`corregir-tipos-dialog.tsx:57-79`, ruta `route.ts:63-69`).
   - Al abrir se hace el POST. Si alguna pregunta necesita IA, cuenta una llamada del bucket `quiz_generation` antes de que la docente decida nada. El texto de carga es solo «Armando las correcciones…».
   - Propuesta: `buscando` = «Armando las correcciones… Las que necesitan a MaestrIA pueden tardar unos segundos.»
   - Si el equipo lo prefiere, pedir primero las de regla y ofrecer las de IA con un botón.
   - Esfuerzo bajo (texto) o medio (flujo), impacto medio.

8. **Detalle · el aviso de Revisar no dice cuáles son** (`teacher-quiz-review.tsx:530`).
   - «Hay 2 preguntas…» no nombra la 2 y la 3.
   - Propuesta: `resumen(n, numeros)`, por ejemplo «Hay 2 preguntas para corregir: la 2 y la 3.»
   - Esfuerzo bajo, impacto bajo.

9. **Detalle · foco perdido al aplicar en Revisar** (`teacher-quiz-review.tsx:527-548`).
   - El botón y el aviso se desmontan. El foco queda en `H1 "Mis tareas"` o en `BODY`.
   - Propuesta: al aplicar, llevar el foco al botón «Guardar» (`ref`), que pasó a estar activo.
   - Esfuerzo bajo, impacto bajo.

10. **Detalle · el estado de error repite el cierre y deja huecos** (`corregir-tipos-dialog.tsx:140-141,198-201`, captura `03-*-390`).
    - Hay «Cancelar» y la X («Cerrar»). Con error, «Cancelar» no cancela nada: mejor «Cerrar».
    - Hay ~60 px vacíos arriba y abajo de `CargaFallida` a 390.
    - El detalle crudo del servidor («IA no disponible…») se muestra tal cual.
    - Propuesta: con `error && !propuestas`, el texto del botón secundario pasa a `T.cerrar = 'Cerrar'`.
    - Esfuerzo bajo, impacto bajo.

11. **Detalle · Mis tareas desmonta el diálogo** (`mis-tareas.tsx:464`).
    - `{corrigiendo && <CorregirTiposDialog …>}` corta la animación de salida. El foco sí volvió bien con Cancelar y Escape.
    - Propuesta: renderizarlo siempre con `abierto={Boolean(corrigiendo)}` y guardar el último quiz en un ref para que no parpadee.
    - Esfuerzo bajo, impacto bajo.

12. **Detalle · objetivos táctiles** (`corregir-tipos-dialog.tsx:156`).
    - La casilla mide 20 px (`size-5`) a 390.
    - La etiqueta es clicable y cubre el texto, así que no bloquea.
    - Propuesta: `after:absolute after:-inset-3` sobre la casilla para ampliar el área.
    - Esfuerzo bajo, impacto bajo.

## No verificado
- El resultado de la pasada real de «Aplicar» en Mis tareas: el script cerró el navegador con «Guardando…» en curso, así que no vi el toast ni el número del botón bajar de 2 a 1 en la tarjeta.
- El estado «Queda como está: motivo» (una propuesta con `despues: null`).
- El modo oscuro: no encontré el control de tema por nombre y no hay captura.
- Lector de pantalla real: solo se midieron roles y nombres.

## Los 3 de mejor impacto/esfuerzo
1. **Hallazgo 4 (pie fijo del diálogo).** Solo clases, y «Aplicar» siempre a la vista.
2. **Hallazgos 1 y 2 (texto de la tarjeta y del aviso).** Solo `lib/textos.ts` y una línea: explican qué está mal sin hablar de «tipos».
3. **Hallazgos 5 y 6 (píldora regla/IA y nombre accesible de la casilla).** Pocas líneas, y se ve y se oye qué corrige sola y qué reescribe la IA.

## Capturas
Están en esta carpeta, con sufijo `-390` y `-1280`:
- `01-tarjeta`, `02-boton-foco`
- `03-dialogo-error`
- `04-dialogo-exito-simulado`
- `05-dialogo-foco`
- `06-revision-aviso`, `06b-revision-arriba`
- `07-revision-error`, `08-revision-exito`, `09-revision-aplicado`
- `10-revision-pregunta-marcada`
- `11-dialogo-regla-real-sin-ia-1280`
- `12-tras-aplicar-real-1280`: ya con el dato alterado.
- `13-dialogo-error-oscuro-390`: salió en claro, el toggle de tema no se activó.
