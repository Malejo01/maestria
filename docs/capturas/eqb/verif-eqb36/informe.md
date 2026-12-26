# Verificación de EQB36.1 y EQB36.2 en staging · 23/12

Base: `loopB/integracion` (`f525ede5`) en `:3400`, staging, sin IA real (la corta no se corrige). A 390 y 1280.

**Resumen:** 4 OK (2, 3, 4 y 6), 1 parcial (1) y 1 OK con salvedad (5). Sin P0 ni P1. Nuevo: 2 P2 y 3 P3.
Las consultas quedan confirmadas contra la base: el intento sin nada corregido no entra en ningún promedio y el 0 corregido sí.
axe serio y crítico: 0 en lo auditado (también invitada y curso en oscuro con movimiento reducido). Sin avisos de hidratación. En consola, solo los 500 esperados (`/api/student/assignments/1522/corregir`, sin IA; y el que forcé en el punto 4), unos 404 por una URL de ficha que escribí mal en el script, y el aviso de Motion con movimiento reducido.

## Por punto

| # | Qué | Estado | Evidencia |
|---|---|---|---|
| 1a | Alumno: resultado, «Mi progreso», tarjeta | **Parcial** | Resultado, «Ver cómo me fue» (con las dos preguntas neutras, reloj) y tarjeta en `/aulas` dicen «Espera que tu docente la corrija», sin nota ni «Desaprobado». Invitada y `eqb-alumno-19`. Pero el resumen de «Mi progreso» dice «2 Tareas con nota» y una no tiene nota (P2-1). |
| 1b | Docente: informe, planillas, CSV, ficha | **Parcial** | Planilla del curso, planilla de la tarea, CSV (columna de la tarea) y la fila de la ficha dicen «Falta corregir». Thiago sigue en 7,1 con 2 tareas hechas y 1 aprobada; Nadia sin promedio. La tarjeta «Tareas» de la ficha de Nadia dice «Todavía sin tareas hechas» (P2-2). Hoja impresa y columna de promedio del CSV quedan vacías (P3-1). |
| 1c | Control: 0 sobre corregidas | **OK** | «0,0 de 10» y «0/3» en la tarjeta, «Ver cómo me fue», planilla, CSV y ficha. Entra en el promedio del curso: pasó de 7,285 a 6,994 (= 7,285 × 24 / 25). Nadia no lo movió. |
| 2 | Mónica, botón de copiar | **OK** | Nombre accesible «Copiar link de la materia EQB Lengua 1.º año» (el texto visible sigue «Copiar link»). Se llega con Tab, foco visible, Enter copia y dice «Copiado». Ningún «del grupo». `2-*.png` |
| 3 | `eqb-nueva-5`, globo de crear curso | **OK** | «Tocá este botón. Si todavía no tenés materias, primero creás una; después elegís la materia…». El botón abre «Primero creá la materia de este curso.» `3-*.png` |
| 4 | Mónica, `/api/teacher/alumnos` demorado 9 s | **OK** | Primero «Entraron 3 alumnos.» y a los ~12,8 s «…Dante todavía no entró.». Nunca aparece «invitado». Con la lectura en 500 queda «Hay 1 invitado que todavía no entró.», como respaldo. `4-*.png` |
| 5 | Hoja de la materia de Mónica | **OK, con salvedad** | «2 tareas entregadas» = tabla «Tareas» (1 + 1) = columna «Tareas hechas» (1 + 0 + 1). La materia no tiene ningún diagnóstico: que no se listen lo probé agregando uno **simulado** a la respuesta en el navegador (no aparece). `5-*.png`, `5-monica-informe.pdf` |
| 6 | Consola, hidratación, axe | **OK** | Ver el resumen. |

## Lo nuevo

### P2-1 · «Tareas con nota» cuenta la que espera corrección
- **Qué ve** (`eqb-alumno-19`, «Mi progreso», 390 y 1280, `1-alumno19-progreso-390.png`): «2 Tareas con nota», y abajo una sola con nota (7,1) y otra «Espera que tu docente la corrija».
- **Por qué frena:** las cuentas no cierran y parece que hay una nota escondida.
- **Archivo:** `app/api/quiz/history/route.ts`, consulta `totals` (~l. 186); la suma `lib/history-stats.ts` (`total`).
- **Propuesta:** en `totals`, `COUNT(*) FILTER (WHERE att.assignment_id IS NULL OR att.total_questions > COALESCE(att.ungraded_answers, 0))::int AS attempts`, o sea, el criterio único de la tanda. Aparte (ya venía): cuenta intentos y no tareas.
- **Esfuerzo:** chico. **Impacto:** medio-alto.

### P2-2 · La ficha dice «Todavía sin tareas hechas» a quien entregó
- **Qué ve** (Laura, ficha de `eqb-verif36 Nadia`, 390 y 1280, `1-docente-ficha-nadia-390.png`): arriba «Tareas · Todavía sin tareas hechas»; abajo, en «Lo que hizo», la tarea del 23/12 con «Falta corregir», y en la planilla «1 tarea hecha».
- **Por qué frena:** la docente puede reclamarle una tarea que ya entregó.
- **Archivo:** `components/docente/ficha-alumno.tsx`, `DosTarjetas` (~l. 782).
- **Propuesta:** `tareas.nota === null ? (tareas.intentos > 0 ? FALTA_CORREGIR : REPORTE_DOS.tareas.vacio) : …`. Revisar el mismo patrón en `app/(entrada)/informe/[token]/page.tsx` l. 103 (no lo probé: la ficha de Nadia no ofrece compartir).
- **Esfuerzo:** chico. **Impacto:** alto.

### P3-1 · Hoja impresa y CSV dejan el promedio en blanco
- **Qué ve** (`1-docente-papel-1280.png`): Nadia «Tareas hechas 1» y «Promedio» y «Mejor tarea» vacíos, igual que Renata, que no hizo nada. La hoja no tiene columnas por tarea, así que en papel no aparece «Falta corregir».
- **Archivo:** `components/docente/grupo/planilla-del-grupo.tsx` l. 107-108 (`filasDelCsv`, sirve a los dos).
- **Propuesta:** `alumno.averageScore === null && (alumno.tareasHechas ?? 0) > 0 ? FALTA_CORREGIR : notaCsv(…)`, igual para la mejor.
- **Esfuerzo:** chico. **Impacto:** medio.

### P3-2 · El resultado sin nada corregido muestra «0 correctas · 0 incorrectas»
- **Qué ve** (`1-alumno19-resultado-1280.png`, `1-invitada-resultado-390.png`): debajo de «Espera que tu docente la corrija», dos recuadros en 0 con «Ver».
- **Por qué frena:** se lee como «no hice nada bien», y «Ver» no tiene qué mostrar.
- **Archivo:** `components/results-screen.tsx` (~l. 695-730).
- **Propuesta:** no dibujar los dos recuadros cuando no hay nada calificado.
- **Esfuerzo:** chico. **Impacto:** medio.

### P3-3 · «Falta corregir» no lleva a corregir
- **Qué ve** (Laura, planilla de la tarea y ficha): el texto no es un enlace. Las cortas están en Tareas → «Corregir respuestas», bajo «Respuestas cortas para revisar», y hay que saberlo.
- **Archivo:** `components/docente/grupo/planilla-de-tarea.tsx` l. 361, `ficha-alumno.tsx` l. 540.
- **Propuesta:** enlazarlo a `/teacher/correcciones`. En `lib/textos.ts`, nombre accesible `faltaCorregirDe: (nombre: string) => \`Falta corregir: ir a las respuestas de ${nombre}\``.
- **Esfuerzo:** chico-medio. **Impacto:** medio.

## Los 3 de mejor impacto/esfuerzo
1. La tarjeta «Tareas» de la ficha (P2-2).
2. «Tareas con nota» sin las que esperan (P2-1).
3. «Falta corregir» en el promedio de la hoja y el CSV (P3-1).

## No medido
IA real, mails, celular físico, papel (solo PDF y emulación de impresión), corregir las cortas y ver que la nota aparezca, el informe a la familia, un diagnóstico real en la hoja de la particular.

## Ids, datos usados y creados en staging
- Usuarios: `eqb-laura-1`, `eqb-monica-2`, `eqb-nueva-5`, `eqb-alumno-19` (Thiago).
- Curso 1275 (`EQBLA2`), materia 1276 (`EQBMO2`).
- **Creado, para limpiar al cierre:**
  - Invitados `eqb-verif36 Nadia` (`guest_276b0f36e1cbc45d45adedd5fec5f83e`) y `eqb-verif36 Cero` (`guest_41da23419ceaa283cafac22c29912a8c`).
  - Tareas 1919 «eqb-verif36 · solo cortas» (asignación 1522) y 1920 «eqb-verif36 · control opciones» (asignación 1523), materia 4365.
  - Intentos 6445 (Nadia, 2 sin corregir), 6446 (Cero, 0 de 3), 6447 (Thiago, 2 sin corregir).
- Con esto el curso de Laura quedó en 27 alumnos, 7 tareas, 38 entregas y nota 7,0.
- Base de staging: solo `SELECT`, comprobando antes `deployment_env = staging`. No se tocó código ni git.
