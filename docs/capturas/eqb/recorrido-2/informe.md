# Recorrido 2 de B (22/12) · Mónica a 390, Laura a 1280

Staging :3400 reiniciado, rutas /api/teacher/* y /api/user/profile en 200 con sesión (comprobado para las dos docentes). Entrada por id (`eqb-monica-2`, `eqb-laura-1`). Capturas en `monica/` y `laura/` de esta carpeta. No se usó IA. No se creó nada en la base (ver el final).

## 1. Lo arreglado que se ve bien

- **Hoy**: las cifras cierran. Laura: «23 de 24 entregaron «Tarea 1» · 10 de 24, «Tarea 2»»; fila de curso «EQB 2.º A · 10 de 24 entregaron» con «Ver quién falta». Botones con destino claro («Ver quién entregó», «Revisar cortas»). Año en el vencimiento del plan. (`monica/01-hoy-390`, `laura/01-hoy-1280`, `laura/25-hoy-completa-1280`)
- **Mis tareas (Mónica)**: «Mandada a Bruno Prueba EQB», «Ver quién la hizo», «Mandar de nuevo». Pestañas Guardadas/Armar/Banco con chevron a 390. (`monica/02`)
- **Banco sin IA**: tildás 3 y aparece una barra fija «3 preguntas elegidas · Quitar la selección · Armar tarea con estas (3)», sin tapar nada. (`monica/09`)
- **Ficha de Julieta**: «Contarle cómo le fue» arma «…Para reforzar: Gramática básica.»; texto de nivel nuevo («Con 5 respuestas ya se ve el nivel…»). (`monica/13`, `14`)
- **Corregir**: «Confirmar y pasar al siguiente», «Faltan 2 de 2», «Parcial (cuenta como bien)». **Borrador local**: escribí, recargué y apareció «Tenés cambios sin guardar del 22 dic · 07:23 · Recuperarlos / Descartar». Recuperar devuelve el texto; Descartar lo limpia. (`monica/16`, `17`)
- **Imprimir** (A/B y respuestas aparte) y **Moodle XML** (aviso «Exportación lista · Se descargó eqb-tarea-de-lengua-2-el-cuento.xml»). (`monica/19`)
- **Quién hizo (Laura)**: columna Estado («Sin empezar», «Empezó (1 de 5)», «Hecha»), resumen «Quién falta (14): 5 empezaron y 9 no la abrieron», «Saltar la lista» lleva a «Las que más erraron». **Escape** cierra el diálogo y el menú de fila y devuelve el foco al botón que lo abrió. (`laura/04`, `07`)
- **«Contarle» desde la planilla con flojos**: Martina (6,0) → «…Tu mejor nota fue 6,0 de 10. Para reforzar: Función lineal.» (`laura/05`)
- **CSV de notas**: «Entró con cuenta», una columna por tarea con su mejor nota (incluye la programada, vacía). (`laura/14-notas-eqb-2-a.csv`)
- **Asistente de materia**: el aviso de borrador aparece al reabrirlo; recupera nivel, año y nombre. (`laura/22`)
- **Oscuro** (Hoy, Mis tareas, Corregir, planilla): contraste correcto, sin cajas blancas. **Foco**: anillo de 2 px (3 px en buscador y botones de la barra) en toda la barra; la secuencia de Tab es lógica.
- **Consola**: 0 errores y 0 avisos en todo el recorrido de Mónica; en Laura 1 aviso de hidratación una sola vez (ver 3.9).

## 2. Regresiones y lo que sigue sin arreglar

No encontré una regresión funcional. Sin arreglar o a medias:
- **Vocabulario «cuestionario» vs «tarea»** sigue en Armar (ver 3.3). EQB6 cambió el h1 y quedó todo lo demás.
- **Dos nombres para lo mismo** en la tarjeta de tarea del grupo: «Ver cómo van» (abierta) y «Ver quién la hizo» (cerrada) (ver 3.10).
- **Botón flotante de comentarios** (el círculo azul abajo a la derecha) sigue tapando texto en 390 (ver 3.8).
- **«Corregir tipos»** no se pudo probar: ahora el botón es «Corregir N preguntas» y solo aparece si hay preguntas marcadas; el sembrado no tiene ninguna. Conviene sembrar una tarea con una opción múltiple de consigna incompatible.
- **Diagnóstico del curso**: la pestaña está vacía («Todavía no armaste un diagnóstico…»); armarlo pide IA y no se probó. «Temas (4)» sí se vio y se entiende.
- **Confirmar un ensayo/«Confirmar y pasar al siguiente»**: no se confirmó para no alterar el sembrado.

## 3. Hallazgos nuevos, de más a menos frenar

**3.1 · «Quién hizo» a 1280: cada fila mide 110 px y la lista se desplaza dentro de un recuadro (Laura)** · `laura/04-planilla-1280.png`
- Por qué frena: con 24 alumnos son unos 2.600 px dentro de una caja de unos 650; el scroll interno compite con el de la página y con 30 alumnos se vuelve largo. Los botones «Recordarle / Copiar el mensaje» van debajo del nombre y la columna Alumno queda angosta (los nombres largos se parten).
- Propuesta: acciones en una columna final alineada a la derecha (`<td class="whitespace-nowrap text-right">`, botones `size="sm"` en una línea; en 1280 caben las tres columnas de acciones), filas de `h-14`, y quitar el `max-h` del contenedor para que scrollee la página (o subir a `max-h-[70vh]`). El nombre `min-w-[14rem]`. Sin textos nuevos.
- Esfuerzo: M · Impacto: alto.

**3.2 · Una tarea programada aparece como «Entregaron 0 de 24» en rojo y «Quién falta (24)» (Laura)** · `laura/02-grupo-tareas-1280.png`
- Qué ve: «EQB Tarea 3 · Proporcionalidad», desde el 25/12, ya muestra la píldora naranja de alerta y la lista de los 24 que «faltan», con «Intentos: 3 · 0 hechos». Todavía no abrió.
- Por qué frena: parece un problema urgente y es una tarea futura; además «Quién falta» cuenta como pendiente a todo el curso.
- Propuesta: si `opensAt` es futuro, la píldora pasa a neutra (`bg-superficie-suave text-texto`) con «Abre el 25/12», se oculta «Quién falta» y se muestra «Programada». Textos en `lib/textos.ts`: `programadaAbre: (fecha) => \`Abre el \${fecha}\``, `estadoProgramada: 'Programada'`. El estado `programada` ya existe en `AssignmentState`.
- Esfuerzo: S · Impacto: alto.

**3.3 · «Cuestionario» y «tarea» mezclados en el mismo flujo (Mónica y Laura)** · `monica/03-armar-390.png`
- Qué ve: título «Armar la tarea», debajo «ELEGIR TEMAS PARA EL CUESTIONARIO», botón «Generar cuestionario», diálogo «Enfoque del cuestionario»; en Materias, «Crear cuestionario»; en el menú de la cuenta, «0 de 60 cuestionarios · vence el 22/3»; en el Banco, «Armar tarea con estas».
- Por qué frena: Mónica no sabe si «cuestionario» y «tarea» son cosas distintas; la guía le dice que arme una tarea y el botón dice otra cosa.
- Propuesta (reversible): en `lib/textos.ts` línea ~7811 `titulo: 'Elegir temas para la tarea'`; línea ~7758 `generarCuestionario: 'Generar la tarea'` (o «Armar la tarea»); línea ~6480 `grupoDeModos: 'Enfoque de la tarea'`; línea ~3019 `crearCuestionario: 'Crear tarea'`. El tope del plan (`… cuestionarios`) lo decide Mauro: es precio/plan, solo se anota.
- Esfuerzo: S · Impacto: medio-alto.

**3.4 · Hoy a 390: la tarjeta de entregas ocupa seis líneas y «Ver quién entregó» no dice a cuál tarea lleva (Mónica; Laura en 1280 igual de ambiguo)** · `monica/01-hoy-390.png`
- Qué ve: «1 de 1 entregó «EQB Tarea de Lengua 1 · Gramática» · 1 de 1, «EQB Tarea de Lengua 2 · El cuento»» en una columna de 190 px, con el botón al lado. El destino es `/teacher/grupos/…?pestaña=tareas` (sin tarea): en el caso de Laura la tarea 1 está cerrada y la que pide acción es la 2.
- Propuesta: a 390 poner el botón debajo del texto (`flex-col items-stretch sm:flex-row sm:items-center`), recortar el nombre con prefijo común («Lengua 1 · Gramática») o mostrar solo la tarea con más faltantes y «y 1 más». Que el link lleve a `&tarea=<id>` de la abierta con más faltantes. Textos: `hoy.entregaron: (n, m, nombre) => \`\${n} de \${m} entregaron «\${nombre}»\`` más «y 1 tarea más».
- Esfuerzo: M · Impacto: medio.

**3.5 · «Contarle cómo le fue» cambia de plantilla según haya o no temas flojos (Laura)** · `laura/05-contarle-planilla-1280.png`
- Qué ve: Martina (con flojos) recibe «hiciste la tarea de EQB Tarea 2 · Función lineal. Tu mejor nota fue 6,0 de 10. Para reforzar…»; Julieta y Benjamín (sin flojos) reciben «hiciste la tarea de EQB Matemática 2.º año: acertaste 4 de 5. Muy bien, seguí así.». Una dice el nombre de la tarea y la nota; la otra nombra la materia y cuenta aciertos.
- Por qué frena: la docente manda el mensaje a muchos alumnos; que algunos digan la materia como si fuera la tarea y que la nota de la planilla (8,0) no aparezca confunde.
- Propuesta: una sola base: «Hola Julieta, hiciste la tarea «Tarea 2 · Función lineal»: tu mejor nota fue 8,0 de 10.» + cierre «Muy bien, seguí así.» o «Para reforzar: X.». Se arregla en el generador del mensaje (misma función que usa la ficha).
- Esfuerzo: S · Impacto: medio.

**3.6 · «Revisá y aprobá» a 390: la barra pegada arriba es translúcida y deja ver los botones de abajo (Mónica)** · `monica/11-revisa-final-390.png`
- Qué ve: al bajar, «Aprobar / Editar» de la tarjeta se transparentan detrás de «Volver · Guardar cambios».
- Propuesta: fondo opaco `bg-superficie` (o `bg-fondo`) y `shadow-[var(--sombra-s)]` del token en vez del alfa; borde inferior `border-b border-borde`.
- Esfuerzo: S · Impacto: medio. (El primer render muestra además el h1 «Mis tareas» con anillo de foco: el foco se mueve ahí al entrar; mejor moverlo al título «Revisá y aprobá».)

**3.7 · Dos mensajes de error casi iguales apilados (Mónica, con el servidor roto; vale igual con cualquier falla)**
- Qué ve en Alumnos, Materias y Armar: «No pudimos cargar tus materias. No es que no haya nada cargado: falló la consulta. Probá de nuevo…» y justo debajo «No pudimos leer tus materias. Tus datos están a salvo.» + «Reintentar». En Armar, además, queda «Elegí una materia» arriba, sin salida.
- Propuesta: dejar uno solo: «No pudimos cargar tus materias. Tus datos están a salvo. Probá de nuevo en unos instantes.» + «Reintentar». Que Armar oculte «Elegí una materia» si hay error. Textos: unificar el bloque (el primero lo pone el contenedor y el segundo el hijo; que el hijo no escriba el suyo).
- Esfuerzo: S · Impacto: medio (poco frecuente, pero desconcierta cuando pasa).

**3.8 · El botón flotante de comentarios tapa texto a 390 (Mónica)** · `monica/18-cortas-390.png`
- «No me acuerdo bien, creo que era otra cos…» queda cortado por el círculo azul, y en Hoy tapa el borde del botón «Ver avisos».
- Propuesta: dejar `pb-24` en el contenedor (ya hay en parte) y `pr-14` en tarjetas con texto en `<sm`, o que el botón flotante se esconda al scrollear hacia abajo (`useReducedMotion` para la transición).
- Esfuerzo: S · Impacto: bajo-medio.

**3.9 · Aviso de hidratación una vez en Hoy de Laura a 1280**: primera carga tras el reinicio, `A tree hydrated but some attributes of the server rendered HTML didn't match…`. No se reprodujo en 12 cargas siguientes (Laura y Mónica, 390 y 1280). Puede ser el HTML de servidor de EQB8.5 con el primer render en frío; conviene mirarlo con un build de producción.

**3.10 · Botones de la tarjeta de tarea del grupo con dos nombres** (`laura/02`): «Ver cómo van» (abierta/programada) y «Ver quién la hizo» (cerrada). Unificar en «Ver quién la hizo» (`lib/textos.ts:2190` `verComoVan`) y que la ayuda (línea 6643) lo cite igual.

**3.11 · «Recuperarlos» del asistente de materia vuelve al paso 1** (`laura/22`, `23`): recupera nivel, año y nombre, pero la docente queda en «Paso 1 de 4», con la impresión de que perdió el avance. Guardar también el paso y abrir en ese paso. Esfuerzo: S.

**3.12 · «Nota de tareas» y «Mejor nota» contiguas en la tabla de alumnos del grupo** (`laura/09`): para quien hizo una sola tarea son iguales y no se entiende la diferencia. Propuesta: encabezado «Promedio de tareas» y «Mejor tarea», o una sola columna con la otra en el tooltip. Además, notas «10» en pantalla vs «10,0» en el CSV y «8,0» en la planilla: un solo formato (un decimal).

**3.13 · Detalles**
- Mónica, Mis tareas: el botón «Mandar de nuevo» es primario y enorme en cada tarjeta; en una lista de 20 pesa más que el resto. `variant="outline"` salvo en la primera.
- «Sugerir nota» sigue ahí con la sugerencia ya cargada y «Logrado» preseleccionado (`laura/08`): «Sugerir de nuevo» evita pensar que no se sugirió nada.
- En el encabezado el anillo de foco mide 3 px en buscador y botones de la barra, 2 px en el resto: uniformar a 3.
- Mónica, avatar: el birrete del badge queda recortado en el borde superior a 390.
- «Quién hizo»: el recuadro de la región queda con borde azul de foco permanente después de abrirla (`laura/04`, `28`): quitarlo si el foco no está dentro.

## Datos creados en staging

Ninguno. Solo se leyó y se usaron borradores locales del navegador (se descartaron). Se descargó un XML (`monica/22-…xml`) y un CSV (`laura/14-notas-eqb-2-a.csv`) como archivos de la carpeta de capturas. Sin tareas duplicadas ni mensajes mandados.

## Los 3 de mejor impacto / esfuerzo

1. 3.2 Tarea programada sin alarma (S, alto).
2. 3.3 Un solo vocabulario «tarea» en Armar (S, medio-alto).
3. 3.1 Filas de «Quién hizo» a una línea con las acciones a la derecha (M, alto).
