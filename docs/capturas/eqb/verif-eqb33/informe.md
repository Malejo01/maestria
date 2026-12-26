# Verificación de EQB33 en staging · 23/12

Base: `loopB/integracion` (`bff8aa2e`) en `:3400`, staging, sin IA real (la corta y «Sugerir nota» fallan porque no hay clave).
Con Laura (`eqb-laura-1`), Mónica (`eqb-monica-2`) y el invitado `eqb-invitada Cierre`, a 390 y 1280.

**Resumen:** 7 puntos OK y 2 parciales (6 y 7). Sin P0 ni P1. Nuevo: 4 P2 y 4 P3.
axe serio y crítico: 0 (también el grupo y «Mi progreso» del invitado en oscuro). Sin avisos de hidratación. En consola, solo los 500 esperados por la falta de IA y el aviso de Motion con movimiento reducido.

## Por punto

| # | Qué | Estado | Evidencia |
|---|---|---|---|
| 1 | Invitado, «Ver cómo me fue» | **OK** | Muestra nota, respuestas y aciertos. Con un intento por delante no hay «Correcta:» ni «Explicame el error», y el HTML no lleva la clave. Con el id de otro alumno (6425), de un compañero de la misma tarea (6389), uno inexistente y `abc`: «No pudimos abrir ese intento…», sin nada ajeno. Sin intentos, aparecen la clave y «Explicame el error». `1-como-me-fue-390.png`, `1-intento-ajeno-1280.png` |
| 2 | Corta sin corregir | **OK** | «2 de 5 correctas · 2 esperan que tu docente las corrija», «67% de aciertos sobre las 3 calificadas», «6,7/10» en el resultado y «6,7 de 10» en la tarjeta. `2-resultado-390.png`, `2-resultado-1280.png` |
| 3 | Error de «Sugerir nota» | **OK** | El aviso queda 56 px debajo del botón, a la vista en los dos anchos. `3-sugerir-error-390.png` |
| 4 | Informe de Laura | **OK** | «Temas flojos del curso: Ningún tema flojo.»; las programadas dicen «Abre el 29/12» y «Abre el 25/12». `4-informe-papel.png`, `4-informe.pdf` |
| 5 | «Las que más erraron» | **OK** | La de desarrollo no dibuja «Correcta:». `5-desarrollo-390.png`, `5-desarrollo-1280.png` |
| 6 | Buscador | **Parcial** | «descargar notas» e «imprimir informe» encuentran su entrada con Laura («del curso») y con Mónica. «Mostrame dónde» funciona con Mónica; con Laura ilumina «Crear curso» (P2-2). |
| 7 | Mónica, entregas sueltas | **Parcial** | Coherentes: recuadro 2 tareas entregadas = columna 1 + 1 = CSV = hoja impresa; nota 7,0; «1 sin actividad» es Dante (no entró), igual que «No respondieron nada (1)»; última actividad igual en pantalla, CSV y hoja. No coinciden los temas de la hoja (P2-3). |
| 8 | Carga y «curso» | **OK** | Mientras carga: «… alumnos» y pestañas sin número (el «Diagnósticos (0)» ya tiene su dato). El `/aulas` del invitado dice «curso» y nunca «grupo». `8-grupo-cargando-390.png` |
| 9 | Consola, hidratación, axe | **OK** | Ver el resumen. |

## Lo nuevo

No hay P0 ni P1.

### P2-1 · «Mi progreso» pinta como mal las cortas que esperan corrección
- **Qué ve** (invitado, 390, `2-sin-intentos-como-me-fue-390.png`): el resultado dijo «2 esperan que tu docente las corrija» y 1 incorrecta; en «Ver cómo me fue» las preguntas 4 y 5 salen en naranja con la cruz «Mal», igual que la que sí está mal. Sin intentos por delante, además, con «Correcta:».
- **Por qué la frena:** cree que las hizo mal y las cuentas no cierran (tres cruces y la nota dice 2 de 3).
- **Dónde:** `components/alumno/progreso/detalle-del-intento.tsx` ~l. 72-85 (solo mira `is_correct`; `null` cae en «Mal»). El componente es el mismo para quien tiene cuenta.
- **Propuesta:** con `is_correct === null` y que no sea ensayo, tarjeta neutra (`border-borde bg-superficie-tarjeta`), ícono `Clock` y una línea. Texto en `lib/textos.ts`: `esperaATuDocente: 'Espera que tu docente la corrija. Todavía no cuenta en tu nota.'` (sin tarea: `'Quedó sin calificar y no cuenta en tu nota.'`).
- **Esfuerzo:** chico. **Impacto:** alto.

### P2-2 · «Mostrame dónde» señala «Crear curso»
- **Qué ve** (Laura, 390 y 1280, `6-eqb-laura-1-imprimir-donde-1280.png`): el globo dice «Abrí tu curso tocando su nombre…» y el borde iluminado está en «+ Crear curso».
- **Por qué la frena:** toca lo iluminado y termina creando otro curso.
- **Dónde:** `lib/como-hago.ts`, entradas `descargar-notas` e `imprimir-informe` (`objetivo: 'crear-grupo'`); `components/docente/mis-grupos.tsx`.
- **Propuesta:** `data-recorrido="abrir-grupo"` en el nombre del primer curso de la lista y usarlo como `objetivo`; si no hay ninguno, seguir en `crear-grupo`. El texto actual sirve.
- **Esfuerzo:** chico. **Impacto:** medio-alto.

### P2-3 · Particular: la hoja dice que no hay respuestas y arriba muestra un tema flojo
- **Qué ve** (Mónica, `7-monica-impreso-1280.png`): en la planilla, Julieta «Gramática básica (40%)»; debajo, «Temas flojos de la materia: Todavía no hay respuestas para ver los temas.» La pestaña dice «Temas (0)».
- **Por qué la frena:** es la hoja que le muestra a la familia y se contradice sola.
- **Dónde:** `app/api/teacher/classrooms/[id]/report/route.ts` ~l. 155-175: la consulta de temas de la materia excluye las tareas individuales, la de cada alumno no.
- **Propuesta:** con modalidad particular, incluir las sueltas también en los temas de la materia (hoja y pestaña «Temas»), como ya se hace con el recuadro y la columna.
- **Esfuerzo:** chico-medio. **Impacto:** medio.

### P2-4 · «Temas flojos» cuenta las cortas sin calificar como mal (ya venía de antes)
- **Qué ve** (Laura, `4-informe-papel.png` y la planilla del curso): la invitada tiene «Pendiente y ordenada (33%)». En la base son 2 bien, 1 mal y 3 sin calificar: 67 % de lo calificado. «Función lineal» figura con 33 % y es 43 %.
- **Por qué la frena:** la docente sale a reforzar un tema que no hace falta, y contradice el «sobre las calificadas» que ve el alumno.
- **Dónde:** el mismo `report/route.ts`, l. 162 y 182 (`COUNT(*)` como total incluye `is_correct IS NULL`). Revisar también las otras consultas que agrupan por `is_correct`.
- **Propuesta:** total = `COUNT(*) FILTER (WHERE ans.is_correct IS NOT NULL)`, y descartar el tema que quede en 0.
- **Esfuerzo:** chico. **Impacto:** medio-alto.

### P3
1. **Planilla:** la invitada figura con «Tareas hechas 1» y «Aprobados 2» (cuenta intentos aprobados). `report/route.ts` ~l. 234 y 309. Contar tareas: `bool_or(passed)` por tarea. Ya venía de antes. Chico.
2. **CSV de la particular:** «Tareas hechas 1» sin ninguna columna que diga cuál; las sueltas no tienen columna de nota (solo aparece «eqb-recorrido20 · a todos», vacía). Sumar una columna por tarea suelta, vacía para quien no la recibió. Chico-medio.
3. **«Sugerir nota» con teclado:** al apretar Enter el foco cae al `body` porque el botón se deshabilita mientras sugiere. `components/docente/correcciones.tsx` ~l. 170: usar `aria-disabled` o devolverle el foco al terminar. Chico.
4. **«Temas flojos» no dice el umbral:** con «Ningún tema flojo.» y muchos flojos por alumno en la planilla, no se sabe con qué vara. En `lib/textos.ts`, sumar debajo del título: `'Temas con menos del N % de aciertos entre todos.'` (N desde el umbral). Chico.

## Los 3 de mejor impacto/esfuerzo
1. Las cortas en espera, neutras en «Mi progreso» (P2-1).
2. «Mostrame dónde» sobre el nombre del curso (P2-2).
3. Temas flojos sin contar lo no calificado (P2-4), junto con P2-3 porque tocan las mismas consultas.

## No medido
IA real, mails, teclado completo, el texto libre de la IA en «Cómo hago» (fuera de la tanda). `prefers-reduced-motion` solo se cargó en el grupo, el informe y Hoy, sin medir animaciones.

## Ids, datos usados y cambiados en staging
- Usuarios: `eqb-laura-1`, `eqb-monica-2`, invitado `guest_3c05643989b39f5bcb6b5c335622112b`.
- Grupos 1275 (`EQBLA2`) y 1276 (`EQBMO2`). Asignaciones 1499 (Tarea 1), 1500 (Tarea 2), 1502 y 1503 (sueltas de Mónica).
- Intentos: 6439 y 6440 (previos), 6425 (`eqb-alumno-12`) y 6389 (`eqb-alumno-10`) para el acceso ajeno.
- **Creado:** intento 6441, el tercero de la invitada en la Tarea 2 (dos cortas sin calificar). Ya no le quedan intentos en esa tarea.
- «Sugerir nota» sobre la respuesta 33236 (Camila) falló y no guardó nada.
- Lecturas directas a la base de staging: solo `SELECT`, comprobando antes `deployment_env = staging`. No se tocó código ni git.
