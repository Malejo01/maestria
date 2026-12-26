# Verificación de EQB36.3 y EQB37 en staging · 23/12

Base: `loopB/integracion` (`83808d49`) en `:3400`, staging, IA simulada (las cortas quedan sin corregir). A 390 y 1280.

**Resumen:** 5 OK (2, 3, 4, 5, 6) y 1 OK con un texto que falla (1). Sin P0 ni P1. Nuevo: 1 P2 y 4 P3.
axe serio y crítico: 0 en lo auditado. Sin avisos de hidratación. En consola solo el 500 esperado de `/api/student/assignments/1527/corregir` (sin IA) y un 404 por una URL de ficha mal escrita en mi script.

**Cambio respecto del pedido en el punto 1:** el curso de Laura (plan Aula) no deja mandar tareas a un solo alumno («Mandar a un solo alumno viene con el plan Particular»). Lo hice con la particular `eqb-monica-1` (materia 1149), que estaba sin alumnos con cuenta ni invitados activos salvo Lucía. Por eso se ve el texto de la particular y **la variante de curso no se probó en pantalla**. `eqb-monica-2` no sirvió: su código `EQBMO2` tiene una «O» y no se puede usar (ver P3-4).

## Por punto

| # | Qué | Estado | Evidencia |
|---|---|---|---|
| 1 | Alumno quitado (EQB36.3) | **OK, texto mal en número (P2-1)** | Ver la tabla de abajo. `1-antes-*`, `1-despues-*` |
| 2 | «Falta corregir» con link | **OK** | En la ficha (fila) y en la planilla de la tarea 1919/1522 es un link a `/teacher/correcciones?alumno=…&tarea=1522`, con nombre accesible, 44 px de alto, se llega con Tab y Enter lo abre. La página muestra solo las 2 cortas de Nadia en esa tarea. La tarjeta «Tareas» dice «Falta corregir». `2-*` |
| 3 | Del lado del alumno | **OK** | Thiago: «1 Tareas con nota» con una tarea esperando (antes 2). Resultado de una tarea solo de cortas: «Tarea entregada» y «Espera que tu docente la corrija», sin «Correctas / Incorrectas», a 390 y 1280 (`3-resultado-cortas-*`). La invitada no tiene contador en «Mi progreso» (ver «Observado»). |
| 4 | CSV y hoja del curso de Laura | **OK** | Nadia: «Falta corregir» en promedio, mejor y en la columna de la tarea. Renata (no hizo nada): en blanco. Cero: «0,0». Thiago: 7,1 y «Falta corregir» en su columna. `4-*` |
| 5 | Informe a la familia | **OK** | Desde la ficha, «Compartir informe» > «Armar el link». Dice «Entregó 1 tarea; falta que su docente la corrija.» Sin mails. `5-*` |
| 6 | Después de corregir | **OK** | Corregí desde el link (1 Bien, 1 Mal). Aviso «quedó en 5,0 sobre 10». Ficha «Nota de tareas: 5,0 de 10», fila «1 de 2 bien», planilla de la tarea y del curso 5,0, CSV 5,0, «Ver cómo me fue» y tarjeta del alumno 5,0, informe a la familia «En las tareas de este período: nota 5,0 de 10.» «Falta corregir» desaparece de Nadia. Como la invitada no ve historial en «Mi progreso», corregí también a Thiago: su «Mi progreso» pasa a «2 Tareas con nota» con 10 de 10. `6-*` |
| 7 | Consola, hidratación, axe | **OK** | Ver el resumen. |

### Punto 1 · números antes y después de quitar a `eqb-verif37 Quito`

Lo quité desde su ficha («Quitar de mis alumnos» > «Quitar»).

| Dato | Antes | Después |
|---|---|---|
| Alumnos | 3 (1 invitada) | 2 (1 invitada) |
| Nota de tareas de la materia | 5,0 | 10 |
| Tareas entregadas (encabezado y hoja) | 4 | 1 |
| Tarea «del grupo»: entregaron / promedio / intentos | 2 de 3 · 5,0 · 2 | 1 de 2 · 10 · 1 |
| Sueltas (entregada y cortas) | 1 de 1 · 1 hecho | «Los alumnos ya no están.» · 0 hechos |
| Suelta programada | «Abre el 5/1» | «Los alumnos ya no están.» |
| Temas | Sueltos 0 % y Del grupo 50 % (2 flojos) | Del grupo 100 % (0 flojos) |
| «Con temas flojos» / «Debajo de 6» | 1 / 1 | 0 / 0 |
| Hoy | «1 de 1 entregó «suelta cortas» y 2 tareas más»; «2 entregaron la tarea» | «1 de 1 entregó «del grupo»»; «1 entregó la tarea» |
| Campanita | «2 terminaron la tarea» y 2 avisos de las sueltas | «1 alumno terminó la tarea» (del grupo) |
| Hoja impresa, tabla «Tareas» | 5 filas | 2 (del grupo y Causas); ninguna suelta |

- Ya no aparece «Pendiente» ni «0 de 1».
- «Ver quién la hizo» desde Mis tareas abre; en las sueltas el panel dice «Los alumnos ya no están.».
- Las consultas quedan confirmadas contra la base real, no solo contra el SQL simulado de los tests.

## Lo nuevo

### P2-1 · Con un solo alumno quitado dice «Los alumnos ya no están.»
- **Qué ve** (Mónica, materia > Tareas, 390 y 1280, `1-despues-grupo-tareas-1280.png`): en las tres sueltas mandadas a una sola persona, «Los alumnos ya no están.» en lugar de «El alumno ya no está.».
- **Por qué frena:** se lee como si se hubieran ido todos.
- **Causa:** la app manda «a un alumno» como lista (`destinatarios`, `para_varios`; `components/docente/mandar-a-un-alumno.tsx` l. 223). El singular de EQB36.3c solo sale con las individuales viejas (`solo_user_id`). `destinatariosTotal` cuenta solo activos, así que acá vale 0 y no sirve para distinguir.
- **Archivos:** `app/api/teacher/classrooms/[id]/report/route.ts` (~l. 426), `components/docente/grupo/tareas-del-grupo.tsx` l. 278-281.
- **Propuesta:** que el informe devuelva `destinatariosElegidos` (`lista.userIds.length + lista.invitacionIds.length`) y que `textoYaNoEsta` use el plural solo si es mayor que 1. Los textos ya existen en `SIN_DESTINATARIOS`. Sumar un test con lista de un solo destinatario.
- **Esfuerzo:** chico. **Impacto:** alto (es el camino normal de la particular).

### P3-1 · En Mis tareas se pierde el nombre de quien se fue
- **Qué ve** (`1-despues-mis-tareas-*`): antes «Mandada a eqb-verif37 Quito», después «Mandada a 1 alumno»; la programada, «en 1 alumno».
- **Propuesta:** `TAREA_QUIEN`/lista de Mis tareas: cuando ningún elegido sigue, «Mandada a un alumno que ya no está» y, programada, «Programada para el {fecha}, para un alumno que ya no está». En plural, «a alumnos que ya no están» (`lib/textos.ts` ~l. 5767).
- **Esfuerzo:** chico. **Impacto:** bajo-medio.

### P3-2 · Desde «Falta corregir» se aterriza en «Sin respuestas largas por corregir»
- **Qué ve** (390, `2-correcciones-pliegue-390.png`): primero «Respuestas para corregir», su explicación y «Sin respuestas largas por corregir.»; la primera corta queda al borde de la pantalla.
- **Propuesta:** con filtro `alumno` y `tarea`, no dibujar la sección sin pendientes, o poner primero la que tiene. Componente de `/teacher/correcciones`.
- **Esfuerzo:** chico. **Impacto:** medio.

### P3-3 · En la ficha a 390 el link se corta
- **Qué ve** (`2-ficha-foco-390.png`): en la tabla «Lo que hizo» se lee «Falta corregir» cortado contra el borde derecho; hay que desplazar la tabla.
- **Propuesta:** en celular, apilar tarea y resultado (como la planilla de la tarea, que ya usa tarjetas). `components/docente/ficha-alumno.tsx` ~l. 540.
- **Esfuerzo:** chico-medio. **Impacto:** bajo.

### P3-4 · Dato de staging: el código `EQBMO2` no se puede usar
- `normalizeJoinCode` descarta la «O» (`lib/classrooms.ts` l. 11 y 31) y responde «El código tiene 6 caracteres.». El link `/aula/EQBMO2` de `eqb-monica-2` no puede funcionar. La app nunca genera «O»; es del sembrado. Corregir el dato antes de la próxima verificación.

## Observado, sin contar como hallazgo
- «Mi progreso» de un invitado solo muestra «Cómo te va en cada tema»: no tiene historial ni notas. La nota la ve en la tarjeta y en «Ver cómo me fue». No parece de estas tandas.
- En Hoy, «Le falta: {tema}» muestra el tema más flojo y se puede leer como tarea sin entregar (`lib/textos.ts` l. 476). Ya venía.

## Los 3 de mejor impacto/esfuerzo
1. P2-1: singular cuando la lista tenía una sola persona.
2. P3-2: que el link de «Falta corregir» aterrice en lo que hay para corregir.
3. P3-1: «un alumno que ya no está» en Mis tareas.

## No medido
IA real, mails, celular físico, papel (solo emulación de impresión), modo oscuro, `prefers-reduced-motion`, la variante de curso de «ya no está en el curso», y corregir ensayos.

## Ids, datos creados y cambiados en staging
- **Creado, para limpiar al cierre** (materia 1149, `eqb-monica-1`, programa 3954):
  - Invitados `eqb-verif37 Quito` (`guest_d518891722b7f51b90d3f5863ad647a1`, quedó **quitado**) y `eqb-verif37 Queda` (`guest_d225d677795e8e16ca46dd8ee242231c`).
  - Cuestionarios 1921 (suelta entregada), 1922 (suelta programada), 1923 (del grupo), 1924 (suelta cortas); asignaciones 1524, 1525, 1526, 1527.
  - Intentos 6448 a 6451.
- **Creado en el curso 1275:** 2 links de informe a la familia de `eqb-verif36 Nadia`, sin revocar.
- **Cambiado:** corregí las cortas de Nadia (intento 6445: 5,0) y de Thiago (intento 6447: 10). La tarea 1522 ya no tiene cortas pendientes.
- Base de staging: solo `SELECT`, comprobando antes `deployment_env = staging`. No se tocó código ni git.
