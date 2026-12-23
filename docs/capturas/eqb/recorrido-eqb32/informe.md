# Recorrido general de cierre (EQB32) · Mónica, Laura y un invitado · 23/12

Base: `loopB/integracion` (`2ef7e5c6`) en `:3400`, staging, IA simulada (la generación, interceptada; la corrección con IA y «Preguntar» de la ayuda fallan porque no hay clave).
Recorrido: Mónica (`eqb-monica-2`, `eqb-monica-1` solo Hoy y Tareas) a 390, Laura (`eqb-laura-1`) a 1280, y un invitado del curso de Laura a 390.
No se reporta lo ya arreglado por B ni lo de «Cómo hago» para la particular (EQB32.2, en curso).

**Resumen:** 0 P0, 1 P1, 6 P2, 4 P3. axe (serio y crítico): 0 en las pantallas medidas. Sin avisos de hidratación.
En consola, solo los errores esperados (500 y 502 por falta de IA, 404 de URL que probé a mano) y avisos de `next/image` sobre LCP en la ayuda.

## P1

### 1. Invitado: «Ver cómo me fue» no muestra cómo le fue
- **Qué ve** (390, `g-como-me-fue.png`): termina la tarea, en la tarjeta toca «Ver cómo me fue» y cae en «Mi progreso» con los temas solamente. No están su intento, sus respuestas ni la nota.
- **Por qué la frena:** el link promete algo que no está. El invitado es el caso normal de un curso: no puede repasar en qué se equivocó.
- **Dónde:** `app/(app)/history/page.tsx` (la rama `viewer.isGuest` dibuja solo `ProgresoPorTema` e ignora `?intento=`); `components/alumno/tarjeta-de-tarea.tsx` (~l. 82, ofrece el link igual).
- **Propuesta:** que la rama del invitado, con `?intento=`, muestre `components/alumno/progreso/detalle-del-intento` (el servidor ya filtra por el dueño; hay que confirmar que acepte al invitado). Mientras tanto, no dibujar el link al invitado.
- **Esfuerzo:** medio (ocultar el link: chico). **Impacto:** alto.

## P2

### 2. Una corta que la IA no pudo corregir desaparece de la cuenta del resultado
- **Qué ve** (390, `g-resultado-pantalla.png`): «2 de 5 correctas», «67% de aciertos», «6,67/10», 2 correctas y 1 incorrecta. En el primer intento, «1 de 5 correctas» y «25%».
- **Por qué la frena:** 2 de 5 no es 67 %. Durante la pregunta se avisa «Sin calificar» (`g-corta-sin-ia-4.png`), en el resultado no. Solo pasa cuando falla la corrección.
- **Dónde:** `components/results-screen.tsx` ~l. 629-650 (la nota al pie existe solo para `essay`).
- **Propuesta:** debajo del porcentaje, una línea para las cortas sin calificar. Texto en `lib/textos.ts`:
  `sinCalificarEnElResultado: (n) => n === 1 ? '1 respuesta quedó sin calificar y no cuenta en tu nota.' : `${n} respuestas quedaron sin calificar y no cuentan en tu nota.``
- **Esfuerzo:** chico. **Impacto:** alto.

### 3. Si «Sugerir nota» falla, el error queda fuera de la pantalla
- **Qué ve** (1280 `l-sugerir-error.png`; a 390 igual): toca el botón, dice «Sugiriendo», vuelve y no pasa nada a la vista. El aviso está 834 px más abajo a 1280 y 1100 px a 390, junto a «Confirmar».
- **Por qué la frena:** parece que el botón no anda y vuelve a tocar.
- **Dónde:** `components/docente/correcciones.tsx` (`sugerir`, l. 115; un solo estado `error` para sugerir y confirmar).
- **Propuesta:** un estado de error propio para sugerir, con `role="alert"`, pegado al botón. El texto actual (`noSePudoSugerir`) sirve.
- **Esfuerzo:** chico. **Impacto:** medio.

### 4. El informe para imprimir llama «flojos» a todos los temas y da por no hechas las tareas que no abrieron
- **Qué ve** (1280, `l-informe-papel.png`): «Temas flojos del curso» lista 67 %, 79 %, 83 % y 90 %. En «Tareas», la programada figura «0 de 24».
- **Por qué la frena:** es la hoja que Laura le muestra a dirección o a las familias. Un 90 % como «flojo» y un «0 de 24» de algo que todavía no abrió se leen mal.
- **Dónde:** `lib/textos.ts` ~l. 2040 (`temas`, `temasParticular`), `lib/informe-para-imprimir.ts` (`temasParaImprimir`, `tareasParaImprimir`).
- **Propuesta:** `temas: 'Aciertos por tema del grupo'` y `temasParticular: 'Aciertos por tema de la materia'` (sigue ordenado del más bajo al más alto). Para la programada, en «La hicieron»: `'Abre el 25/12'`.
- **Esfuerzo:** chico. **Impacto:** medio-alto.

### 5. «Las que más erraron»: la de desarrollo dice «Correcta: —»
- **Qué ve** (1280, `l-mas-erraron-ensayo.png`): primera de la lista, «La erraron 11 de 19», «Correcta: —» con tilde verde.
- **Por qué la frena:** parece un dato roto. Además, en una respuesta larga «errar» no dice qué criterio falló.
- **Dónde:** `lib/preguntas-de-la-tarea.ts` (`correctaEnTexto`, l. 72), `components/docente/grupo/preguntas-de-la-tarea.tsx` l. 94.
- **Propuesta:** para `essay`, no dibujar la línea «Correcta». Texto del conteo: `'No la lograron 11 de 19 en el primer intento'`. Revisar si «Armar un repaso con estas» tiene que incluirla.
- **Esfuerzo:** chico. **Impacto:** medio.

### 6. El buscador no encuentra el informe ni la descarga de notas
- **Qué ve** (1280, `l-buscador-descargar-notas.png`): «descargar notas» da «No encontramos nada». «imprimir informe» (el nombre del botón) solo ofrece preguntarle a la IA.
- **Por qué la frena:** «Imprimir informe» está detrás de «Más acciones del curso» y el buscador es la salida natural.
- **Dónde:** `lib/como-hago.ts` (coordinar con EQB32.2, que lo está tocando).
- **Propuesta:** dos entradas, «Descargar las notas del curso» (palabras: notas, planilla, excel, csv) e «Imprimir el informe del curso» (informe, imprimir, PDF, dirección), con destino la página del grupo.
- **Esfuerzo:** chico. **Impacto:** medio.

### 7. Particular: «0 tareas entregadas» con entregas a la vista
- **Qué ve** (390, `m-quien-hizo-2.png`): el recuadro dice «0 tareas entregadas» y abajo, en «Solo para un alumno», dos tareas «Entregado»; la planilla de Mónica cuenta 1 por alumno.
- **Por qué la frena:** en particulares casi todo se manda a un alumno, así que el número contradice lo que ve.
- **Dónde:** el resumen del informe del grupo (`summary.tareasEntregadas`, excluye las individuales) y `components/docente/grupo/pagina-del-grupo.tsx`.
- **Propuesta:** con `modalidad = 'particular'`, contar también las individuales en ese recuadro.
- **Esfuerzo:** chico-medio. **Impacto:** medio.

## P3

8. **La guía «Mandarle una tarea a un solo alumno» no sirve con el plan Aula.** Dice que desde la ficha se toca «Mandarle una tarea que ya tengo»; a Laura la ficha le muestra «Mandar a un solo alumno viene con el plan Particular» y ese botón no está (`l-ficha.png`, `l-ayuda-mandar.png`). Propuesta: abrir la guía (`content/ayuda/`) con «Mandar a un solo alumno viene con el plan Particular.». Chico.
9. **Mientras carga el grupo** se lee «0 alumnos», «Alumnos (0)», «Tareas (0)» unos segundos (dev; `m-grupo-cargando.png`). Propuesta: sin número hasta tener el dato. `pagina-del-grupo.tsx`. Chico.
10. **«grupo» donde en la misma pantalla se dice otra cosa.** Invitado: el botón dice «Entrar al curso» y después «en este grupo», «Sumarme a otro grupo», «Entrar al grupo». Laura: nombres accesibles «EQB 2.º A: abrir el grupo» y «Copiar link del grupo» (en Cursos). Mónica: en «Mails que recibís», «armar tu primer grupo» (`m-avisos-mail.png`). `lib/textos.ts`. Chico. La frase de consentimiento ya está en «Para Mauro».
11. **La nota con dos formatos:** «6,67/10» en el resultado y «6,7 de 10» en la tarjeta. `results-screen.tsx` (`formatearNumero`). Chico.

## Lo que funciona bien
- **Mónica, la semana:** Hoy, Armar (temas, enfoque, cantidad), Revisá y aprobá, guardar y mandar a una alumna, con link y WhatsApp listos. Sin desbordes a 390.
- **«Quién hizo»** de una tarea recién mandada a una sola: «Julieta todavía no la hizo» con «Mandarle el link».
- **Corregir:** la respuesta larga con criterios calcula la nota y confirma «Listo: la tarea de … quedó en X sobre 10»; la corta recalcula; «Estoy de acuerdo con la IA en las 3» pide confirmación y dice cuántas quedan Bien y Mal.
- **Imprimir** (una hoja y temas A y B, con clave aparte), **GIFT y Moodle XML**, **CSV** por tarea y por curso (BOM y tildes bien).
- **Laura:** Hoy con cifras que se actualizan, filtros de «Quién hizo» coherentes, mandar al curso, «Recordarles» con los nombres, plan Aula explicado donde bloquea (mandar a algunos, ficha).
- **Buscador:** alumnos, tareas, Moodle, imprimir una tarea, y vacío claro.
- **Invitado:** código mal escrito, nombre vacío, primeros pasos, tareas con fecha e intentos, «Todavía no abre» y «Se cerró», aviso de privacidad de lo que ve la profe, y aparece al instante en el «Quién hizo» de Laura.
- **Accesibilidad:** axe sin serios ni críticos (también Corregir en oscuro); «Saltar al contenido» y orden de Tab en Hoy correctos.

## No medido
IA real, mails, importar el GIFT en un Moodle, teclado completo (solo la cabecera de Hoy), modo oscuro fuera de Corregir, `prefers-reduced-motion`.

## Datos creados o cambiados en staging (todo `eqb-`)
- Invitado `eqb-invitada Cierre` en el grupo 1275 (EQB 2.º A), con 2 intentos de «EQB Tarea 2».
- Tarea 1918 «EQB Lengua 1.º año · El cuento · 23/12» (IA simulada), mandada a Julieta en el grupo 1276.
- «eqb-recorrido19 · armar» (ya existía) mandada al curso 1275 (asignación 1521).
- Corregidas: la respuesta larga de Julieta (particular), una larga de Valentina (curso) y una corta de Bruno (particular).
- No se borró nada. No se tocó código ni git.

## Los 3 de mejor impacto/esfuerzo
1. La cuenta del resultado con cortas sin calificar (2).
2. El error de «Sugerir nota» junto al botón (3).
3. Informe: «Aciertos por tema» y la programada como programada (4).

El P1 (1) va antes que los tres si se hace completo; ocultar el link al invitado es chico.
