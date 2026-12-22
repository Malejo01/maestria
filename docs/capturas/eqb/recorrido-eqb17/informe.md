# Recorrido EQB17 · 22/12 · Mónica a 390, Laura a 1280

Staging en :3400, entrada por id (`eqb-monica-2`, `eqb-laura-1`), IA simulada. Capturas en `monica/` y `laura/`. Nada se commiteó.

**Resultado: el P0 está resuelto. No hay P0 ni P1 nuevos.** Queda «grupo» en la ficha y en la página de la materia de la particular.

## Verificación

| # | Qué | Sí / No | Captura |
|---|---|---|---|
| 1a | «Mandar tarea» desde la página del grupo abre «Mandar la tarea» | Sí, las dos | `laura/05-mandar.png`, `monica/05-mandar.png` |
| 1b | Al cerrar, el foco vuelve a «Mandar tarea» (con contorno visible) | Sí | `laura/10-foco.png`, `monica/10-foco.png` |
| 1c | Reenviar precarga fecha e intentos (30/12 20:00, 2) | Sí | `laura/11-reabrir.png`, `monica/11-reabrir.png` |
| 2a | «Listo» con cambios sube el contador sin guardar | Sí. «1 de 4 revisadas · 1 editada», ningún pedido de escritura | `laura/23-listo-con-cambio.png` |
| 2b | «Listo» sin cambios no lo sube | Sí | `laura/22-listo-sin-cambios.png` |
| 2c | «Editar» otra pregunta también cuenta la anterior | Sí | `laura/24-editar-otra.png` |
| 2d | Nombres «Editar la pregunta N» y «Rehacer la pregunta N»; rótulo encabezado | Sí | `laura/20-revisar.png` |
| 3 | Sumar a una individual vieja (1885, solo de Bruno) desde la ficha de Julieta | Sí. 200; la API devuelve los 2 destinatarios; «Quién hizo» conserva la entrega de Bruno | `monica/18-ficha-sumada.png`, `monica/20-materia-tras-sumar.png`, `monica/22-quienhizo-1496.png` |
| 4a | Mónica sin «grupo» en la ficha | **No**: «Quitar de mis grupos» al pie | `monica/16-ficha.png` |
| 4b | Sin «grupo» en la nota de la materia, el título de «Mandar tarea» y los errores | Sí. Los 3 errores se probaron con la respuesta simulada en el navegador | `monica/12-materia-tareas.png`, `monica/04-lista.png`, `monica/19-error.png` |
| 4c | Cerrada en Mis tareas | Sí. Laura: «Cerrada en EQB 2.º A»; Mónica: «Cerrada · mandada a 4 alumnos» | `laura/14-mis-tareas.png`, `monica/14-mis-tareas.png` |
| 4d | Nota del plan Aula en la ficha de Laura | Sí, bajo «Armarle una tarea nueva», a 1280 y 390 | `laura/16-ficha-1280.png`, `laura/16-ficha-390.png` |
| 5a | «Quién hizo» programada sin «En vivo» ni filtros | Sí | `laura/24-quienhizo-1494-1280.png` |
| 5b | «Exportar a Moodle» entero a 1280 | Sí, al bajar hasta el final del diálogo | `laura/08-moodle.png`, `laura/11b-reabrir-moodle.png` |
| 5c | «Queda hasta las 23:59.» solo con 23:59 | Sí | `laura/07-con-fechas.png` |
| 6a | axe sin serios ni críticos, claro y oscuro | Sí, limpio en todas (se fue `landmark-unique`) | `*/oscuro-*.png` |
| 6b | Consola sin errores ni hidratación | Sí. El único fue un 400 provocado por el recorrido («Desde» posterior a «Hasta») | |

## Hallazgos nuevos

### P2
**M1 · Mónica todavía lee «grupo» en la ficha y en la página de la materia** (390).
- Ve: «Quitar de mis grupos» (ficha; el diálogo dice «de tus grupos»), «…No cuentan para el promedio del grupo…» y «Los invitados pueden practicar el temario de este grupo…» (dos veces, página de la materia). Captura `monica/15-materia-cerrada.png`.
- La frena: no tiene grupos; «quitar de mis grupos» no dice de dónde lo saca.
- Cambio en `lib/textos.ts` (líneas ~165, ~585, ~5699), variantes para particular: `Quitar de mis alumnos`, `¿Quitar a ${nombre} de tus alumnos?`, `No cuentan para el promedio ni para los pendientes.`, `…practicar el temario de esta materia…`, `Los invitados de esta materia solo hacen las tareas que mandás.` Los componentes reciben la modalidad.
- Esfuerzo S/M. Impacto medio.

### P3
- **«Listo» no dice el número** (`lib/textos.ts:1462`): `Listo: terminar de editar la pregunta ${n}`. S.
- **«Solo para un alumno»** (`textos.ts:165`): la descripción habla de «diagnósticos», pero la lista muestra tareas comunes. Texto: `Lo que le mandaste a un solo alumno. No cuenta para el promedio ni para los pendientes.` S.
- **«Quién hizo» programada** (`components/docente/grupo/planilla-de-tarea.tsx`): quedan las 24 filas «Sin empezar» con «…», y a 390 el «Ordenar por». Con el aviso alcanzaría. S.
- **Laura (curso) lee «grupo»** en «Mandar una tarea al grupo» y «Lo que le mandaste al grupo», mientras la navegación y el diálogo dicen «curso» (`mandar-tarea-al-grupo.tsx`, `lib/textos.ts`). S/M.

## 3 cambios de mejor impacto/esfuerzo
1. M1: «Quitar de mis alumnos» y los dos textos de la materia.
2. Descripción de «Solo para un alumno».
3. Número de pregunta en el «Listo».

## Datos que creé o cambié en staging
- Creada 1887 `eqb-recorrido17 · mandar` (Laura), mandada a EQB 2.º A (asignación 1497), hasta 30/12 20:00, 2 intentos. Queda abierta.
- Creada 1888 `eqb-recorrido17 · cerrada` (Mónica), mandada a la materia (asignación 1498) y **cerrada**.
- **Sembrada modificada:** la asignación 1496 (tarea 1885, «El cuento») pasó de solo Bruno a Bruno y Julieta.
- La 1883 no se guardó: las ediciones quedaron en el navegador de la prueba. No borré nada.
