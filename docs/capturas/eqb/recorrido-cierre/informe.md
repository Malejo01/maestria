# EQB14.0 · Recorrido de cierre (22/12) · Mónica a 390, Laura a 1280

Staging :3400 (`7da2bdd0` al terminar). Entrada por id (`eqb-monica-2`, `eqb-laura-1`). Capturas en `monica/` y `laura/`. IA simulada (`/api/generate-quiz`) y las demás rutas de IA cortadas en el navegador. Había una suite y un build corriendo: cargas de 3 a 16 s en el dev, no se cuentan como fallos.

**Resultado:** no hay P0. El P0 y los P1 anteriores están arreglados (uno de Mónica, a medias). Hay 3 P1 nuevos.

## 1. P0/P1 anteriores, uno por uno

Los informes originales de EQB0 no quedaron como archivo en `recorrido/`; la lista sale de las tandas EQB1 a EQB4 y del informe de B.

### Laura

| Hallazgo | Estado | Lo visto |
|---|---|---|
| P0 «Mandar a mi curso» falla con el plan Aula al tope | **Arreglado** | El diálogo prepara el curso y habilita el botón (4 s). No reenvié (`laura/21`). |
| P1 «Quién hizo» aplastada en una columna | **Arreglado** | Ocupa todo el ancho, sin scroll interno. Ver N6 (filas altas). |
| P1 «Empezó / sin empezar» | **Arreglado** | Columna Estado, filtros 14/5/9 y columna en el CSV (`laura/10`, `laura/14-*.csv`). |
| P1 Barra de «Revisá y aprobá» tapada | **Arreglado** | Visible y opaca a 1280 y 390. Ver P3 (alto a 390). |
| P1 Sin aviso con revisadas parciales | **Arreglado** | «Revisaste 1 de 4. ¿Aprobar igual las 3 que faltan?» (`laura/55-*`). |
| P1 Aviso sin la nota nueva, «Parcial» ambiguo | **Arreglado** | «…de Valentina… quedó en 8,57 sobre 10. Ya la ve.»; «Parcial (cuenta como bien)». |
| P1 Banco pide IA | **Arreglado** | Con 3 preguntas, materia preelegida, «se arma con ellas, sin IA», guarda (`laura/23`, `24`, `26`). |
| P1 Un ensayo por tarjeta enorme | **Arreglado** | Agrupados por consigna; al confirmar, el foco va al siguiente (`laura/20`). |

### Mónica

| Hallazgo | Estado | Lo visto |
|---|---|---|
| P1-1 «Quién hizo» no se encontraba y se contradecía | **Arreglado** | «Ver quién la hizo» en la tarjeta; dice «alumnos», sin «Buscando…» sin fin. A 390 queda N1. |
| P1-2 Nombres de tarea indistinguibles | **Arreglado** | Sugerido «Materia · Tema · 22/12». No repetí el caso de varios borradores. |
| P1-3 «Mandada a <materia>» | **Arreglado** | «Mandada a Julieta Prueba EQB». |
| P1-4 Tarjeta de alumno partida a 390 | **Arreglado** | Avatar y nombre en fila, sin huecos (`monica/06`). |
| P1-5 Dos «Revisá» con distinto vocabulario; editar no cuenta | **A medias** | Editar cuenta en la sesión. Siguen dos pantallas distintas y las revisadas se pierden al recargar (N8). |
| P1-6 Links y ficha de invitado confusos | **Arreglado** | «Link de la materia (para todos)», «Link de Dante (solo suyo)», «Cuando Dante entre con su link…» (`monica/41`). |

Del recorrido 2 siguen bien: tarea programada «Abre el 25/12» en la tarjeta, barra opaca, «Armar la tarea», Hoy corto. **No quedó arreglado §3.1** (N6). La demo guiada completa los 8 pasos a 390 y «Borrar el ejemplo» funciona.

## 2. Hallazgos nuevos

### P1

**N1 · A 390 el «…» de cada alumno en «Quién hizo» está tapado y se ve como un cuadrado vacío** (Mónica y Laura, 390; `monica/26-menu-fila.png`)
- Pasos: Mis tareas → Ver quién la hizo → tocar el centro del botón de la fila.
- Esperado: abre «Ver su ficha / Recordarle / Copiar el mensaje».
- Pasó: el toque cae en el nombre y no abre (`elementFromPoint` devuelve el `span` del nombre). Con teclado sí abre. En celular ese menú es el único camino a «Recordarle». Entró con EQB2.2.
- Causa: el `th` del nombre conserva `z-[1] bg-superficie-tarjeta` de `primeraCelda`; en la grilla el `z-index` vale aunque sea `static`.
- Propuesta: en `components/docente/grupo/planilla-de-tarea.tsx:289` sumar `max-sm:z-auto max-sm:bg-transparent`. Test de clases y un e2e con `tap`. Esfuerzo S.

**N2 · A 1280, «En vivo» sin nadie rindiendo empuja la lista unos 2.400 px** (Laura; `laura/09`, `04-quienhizo.png`)
- Pasos: curso → Tareas → Ver quién la hizo (Tarea 2).
- Esperado: ver quién falta.
- Pasó: «Ahora no hay nadie rindiendo» y debajo 15 tarjetas de alumnos que terminaron o dejaron hace rato. Los filtros y la tabla quedan tres pantallas abajo. EQB2.2 lo plegó solo en celular.
- Propuesta: usar el mismo plegable en todos los anchos, cerrado si hay 0 rindiendo: «En vivo (0 rindiendo)», botón `flex min-h-11 w-full items-center justify-between` con `aria-expanded`; animación con `useReducedMotion()`. La demo ya sabe desplegarlo (EQB13.1). Esfuerzo S.

**N3 · Desde la ficha, «Mandarle una tarea que ya tengo» ofrece tareas que terminan en error** (Mónica, 390; `monica/29`, `39-mandada-desde-ficha.png`)
- Pasos: ficha de Clara → Mandarle una tarea que ya tengo → «EQB Cierre · El cuento» (ya mandada a Julieta) → Mandarle la tarea.
- Esperado: a Clara le llega; reusar una tarea es lo normal en clases particulares.
- Pasó: 409, «Esta tarea ya está asignada en el grupo. Para cambiar a quién le llega, retirala primero.» Retirarla se la saca a Julieta. Con una tarea sin mandar sí anda.
- Propuesta: que la ruta sume el destinatario a la asignación existente. Si no se puede, marcar la opción antes de elegir («Ya la mandaste a Julieta») y ofrecer «Duplicar y mandar» ahí mismo. Textos: `yaMandadaA: (n) => `Ya la mandaste a ${n}``, `duplicarParaEl: (n) => `Hacer una copia para ${n}``. Esfuerzo M.

### P2

**N4 · La tarea programada sigue tratada como atrasada dentro de «Quién hizo»** (Laura 1280; `laura/18`). «Quién falta (24): 24 no la abrieron», «Recordarle» en las 24 filas, y el mensaje dice «te recuerdo la tarea… para el viernes 1/1» de una tarea que abre el 25/12. Propuesta: si `assignmentState` es `programada`, ocultar En vivo, «Quién falta» y «Recordarle», y mostrar `<p className="cuerpo-s rounded-lg border border-borde bg-superficie-suave p-4">`: `programadaSinAbrir: (f) => `Abre el ${f}. Desde ese día vas a ver acá quién la hizo.``. S.

**N5 · «Mandar de nuevo» una programada abre con «Desde» vacío** (Laura; `laura/27`). El aviso dice que cambian las fechas, pero no que quedaría disponible ya; «Hoy 22/12» en «Hasta» es anterior a la apertura. No envié, así que el efecto es lo que muestra el formulario. Propuesta: precargar «Desde» y «Hasta» con lo vigente y ocultar los atajos anteriores a «Desde». S.

**N6 · Las filas de quien falta miden 113 px a 1280** (Laura; `laura/10`). «Recordarle» y «Copiar el mensaje» se apilan (celda de 268 px); las demás filas miden 61. EQB9.2 figura hecho. Propuesta: en `planilla-de-tarea.tsx:308-315` usar `sm:flex-nowrap` en el `span` de `data-recordarle-en-fila` y, para que entren, `size="icon"` en «Copiar el mensaje» con `aria-label` igual al texto actual (`size-11`). S.

**N7 · Corregir a 390 con un curso tiene 15 px de desborde** (Laura, 390; `laura/42b`). El botón «Estoy de acuerdo con la IA en las 3 de …» no corta; la barra inferior se corre y «Tareas» queda fuera. Propuesta: `h-auto min-h-11 max-w-full whitespace-normal text-left py-2`. S.

**N8 · «Revisá y aprobá»: lo revisado se pierde y hay dos vocabularios** (ambas). Tras editar, aprobar y recargar aparece «0 de 4 revisadas · 1 editada». Al salir de Armar la pantalla dice «Rehacer / Borrar» y sin «Aprobar»; desde Mis tareas, «Regenerar / Quitar / Aprobar» (`laura/26` contra `07`). Propuesta: contar las editadas como revisadas al cargar y guardar las aprobadas en el borrador local que ya existe; mismos textos «Rehacer» y «Quitar» en las dos. M.

**N9 · Sobre la revisión recién generada queda el encabezado de Armar** (ambas; `laura/26`). «Armar la tarea · Elegí los temas que va a cubrir · Cambiar materia» encima de «Revisá y aprobá». «Cambiar materia» invita a perder el paso. Propuesta: no dibujar ese encabezado en el paso de revisión. S.

**N10 · En «Mis alumnos» el nivel del tema se dice solo con color** (Mónica; `monica/06`). «Gramática básica» en verde y «El cuento» en naranja; «Dominado / Flojo» está solo para lector de pantalla (WCAG 1.4.1). Propuesta: píldora visible «Flojo: El cuento» / «Dominado: Gramática básica». S.

### P3

- **«Faltan 1 de 1»** en Corregir: `falta: (n, t) => n === 1 ? `Falta 1 de ${t}` : `Faltan ${n} de ${t}``. Al recargar, el total deja de contar las confirmadas (3 de 4 pasa a 3 de 3).
- **«cuestionario»** sigue en el diálogo de generar: «Las dos cosas en el mismo cuestionario.» → «…en la misma tarea.» (`monica/12`).
- **«grupo» para particular:** «Link del grupo» → «Link de la materia»; «Los demás del grupo no la ven» → «Tus otros alumnos no la ven» (`monica/18`). También «Práctica de invitados» y «Las que más erraron».
- **«Solo para un alumno»** dice «Los diagnósticos que armaste…» y lista las tareas sembradas 1 y 2 (`monica/24`). Las sembré con `solo_user_id`; lo mandado hoy por la UI no cae ahí. Puede ser solo del sembrado: conviene mirar si hay datos viejos así. Texto seguro: «Lo que armaste para un solo alumno.»
- **Nota con dos decimales** en el aviso («8,57») y uno en las planillas.
- **«Contarle»** de Julieta desde la ficha no trae la nota y desde la planilla sí (ella tiene un ensayo sin corregir; puede ser a propósito).
- **Revisar a 390:** la barra fija mide unos 230 px de 844. Dejar fija solo la fila «1 de 4 revisadas · Aprobar y mandar».
- **Diálogo de mandar:** al bajar, el título y la X se van; «En 3 días 25/12» y «El viernes 25/12» son el mismo día.
- **`?revisar=<id inexistente>`** muestra Mis tareas sin decir nada (404): «No encontramos esa tarea.»
- **Alumnos a 390:** tres links del encabezado alineados a la derecha, antes del título.

## 3. axe (WCAG 2.1 AA y buenas prácticas)

**Sin serios ni críticos**, en claro y en oscuro: Hoy, Corregir, ficha, ficha de invitado, Mis tareas, Banco, Alumnos, Materias, Armar, diálogo de generar, revisión, diálogo de mandar y su confirmación, «Contarle», Corregir preguntas, imprimir, alumnos del curso y «Quién hizo».
Moderados: `landmark-unique` en la región de «Quién hizo» (dos regiones con el mismo nombre) y `region` en el menú de la cuenta.
Teclado en Hoy: orden lógico, foco de 2 o 3 px en los 14 primeros. El menú de fila cierra con Escape y devuelve el foco. Modo oscuro sin problemas a la vista. Consola sin errores propios de la app (solo el 404, el 409 y el 503 provocados).

## 4. Datos creados o tocados en staging

**Laura**
- Ensayo confirmado: respuesta `31504` (Valentina, Tarea 1), tres «Logrado», nota 5 ya sugerida; intento en 8,57.
- Cuestionario `1817` «EQB Matemática 2.º año · Función lineal · 22/12», armado del Banco, sin mandar.
- Cuestionario `1813` (por aprobar): la pregunta 1 ahora termina en «(en un plano)». No se aprobó ni se mandó.

**Mónica**
- Cuestionario `1819` «EQB Cierre · El cuento (Mónica)», mandado a Julieta (grupo 1244).
- Cuestionario `1816` mandado a Clara desde su ficha.
- Demo: se creó el ejemplo (grupo 1246) y se borró con «Borrar el ejemplo».

El intento de mandar `1819` a Clara dio 409 (no cambió nada). «Corregir preguntas» se cortó en el navegador, así que no llegó al servidor. Volver a sembrar deja todo como antes.

No probado: subir o importar archivos, confirmar cortas, y «Mandar de nuevo» hasta el final.

## Los 3 de mejor impacto por esfuerzo

1. **N1**, el «…» tapado a 390 (dos clases, S).
2. **N2**, «En vivo» plegado sin nadie rindiendo también a 1280 (S).
3. **N4**, la programada sin «Recordarle» dentro de «Quién hizo» (S).
