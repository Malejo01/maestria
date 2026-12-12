# LS425 · Estados vacíos

Se recorrieron las listas y paneles del docente, del alumno y del invitado. **Casi todo ya decía qué pasa y qué hacer** (AG4 y LS353 lo
dejaron cubierto con `EstadoVacio`); lo que faltaba era que cada caso tuviera su test y dos vacíos que no ofrecían un primer paso.
Se verificó también que el vacío no se confunde con «cargando» ni con un error de lectura (LS95).

## Arreglados (con su test)

| Pantalla | Antes | Ahora | Test |
| --- | --- | --- | --- |
| Docente · Mis tareas, filtro «Tareas»/«Diagnósticos» sin resultados | «No hay ninguna de este tipo con este filtro.», un texto suelto, sin salida | Estado vacío con el botón «Ver todas» (saca el filtro) | `components/docente/mis-tareas.test.tsx` |
| Alumno · «Errores que se repiten» sin ninguno | Título y detalle, sin acción | Suma «Empezar a practicar» (un toque) | `app/(app)/history/historial-cliente.test.tsx` |

## Ya estaban bien, ahora con test

| Pantalla | Qué dice | Test |
| --- | --- | --- |
| Docente · Banco sin preguntas guardadas | «Todavía no tenés preguntas guardadas» + «Armar una tarea» | `components/estados-vacios-ls425.test.tsx` |
| Docente · Banco con filtros sin resultado | Distinto del anterior: «No hay preguntas con esos filtros» + «Limpiar filtros» | ídem |
| Docente · Banco cargando | No muestra ninguno de los dos vacíos | ídem |
| Docente · Diagnósticos del grupo | Vacío + «Armar diagnóstico»; con el grupo cerrado explica por qué no hay botón; cargando no es vacío | ídem |
| Docente · Diagnóstico de la ficha | «Todavía no le armaste un diagnóstico» con «Armar diagnóstico» a la vista; un error de lectura ofrece «Reintentar», no el vacío | ídem |
| Docente · Buzón de reportes | «No hay reportes en este estado.» | ídem |
| Docente · Mis tareas sin tareas / «Las que probé yo» sin ninguna / sin leer todavía | «Armar una tarea» (lleva a crear); sin leer no hay vacío | `mis-tareas.test.tsx` |
| Alumno · Mis tareas sin grupo | «Sumarme» lleva el foco al campo del código; cargando no es vacío | `components/alumno/mis-aulas-codigo.test.tsx` |

## Guardia

`tests/estados-vacios.test.ts`:
1. Recorre con el compilador de TypeScript toda la app y exige que **cada `<EstadoVacio>` tenga título y, además, un detalle o una acción**
   (nada de «No hay datos» a secas).
2. Lista las pantallas que pueden quedar vacías (docente: materias, alumnos, cursos, tareas, banco, buzón, planilla, tareas del grupo,
   diagnósticos, ficha, esta semana; alumno: tareas, historial, errores que se repiten, materias, avisos) y exige que su componente exista,
   que sus textos de vacío existan en `lib/textos.ts` y que su test los nombre. Una pantalla nueva con lista se suma a esa tabla.

## Vistos y no tocados

- **«Para hoy» (`inicio-del-docente.tsx`)** desaparece cuando no hay nada urgente (devuelve `null`): es a propósito, la pantalla sigue con «Esta semana», que sí tiene vacío.
- **Avisos (campanita)** ya tiene `SinAvisos` (título, detalle y acción opcional), probado en `campanita.test.tsx`.
- **Invitado:** su «Mis tareas» vacío usa `mensajeSinTareas` (esperando / invitado / con práctica), probado en `lib/aula-pendiente.test.ts`.
- **Panel de administración** (`app/admin/ai-usage`: «Sin datos todavía.») dice qué pasa pero no hay nada para hacer: se dejó.
- **Tarea sin entregas:** la lista de tareas del grupo muestra «0 de N»; no hay una pantalla vacía aparte.

## Textos nuevos (para Mauro)

- `MIS_TAREAS.verTodas` = «Ver todas».
- «Errores que se repiten» reutiliza `MI_PROGRESO.empezar` («Empezar a practicar»): sin texto nuevo.
