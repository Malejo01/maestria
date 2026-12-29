# Tanda L51 · L48 en el navegador · 29/12

Sale del recorrido de ux-ui con `MAESTRIA_COORDINACION_TOTALES_LINK=1` en staging. Los datos `eqa-ux51-` ya se borraron. No hay ningún P1. Las capturas están en `ux51/`. Cada programador escribe sus tests en su propio archivo (`*.l51X.test.ts[x]`).

| # | Qué pasa | P | Qué se hace | Dueño |
|---|---|---|---|---|
| C614 | Al cerrar un curso, el diálogo dice «todos tus alumnos salen del curso» y después «6 pasan a contar en tu plan» | P2 | «6 alumnos siguen en el grupo de tareas de {materia} y pasan a contar en tu plan.» | prog-l40d |
| C615 | Con la casilla ya marcada, el alumno sigue viendo «Todavía no compartís nada» y «Ver la casilla» | P2 | Con la casilla marcada, esas dos líneas no se muestran | prog-l40b |
| C616 | La materia del instituto todavía deja «Cambiar de materia» y el chip «Con cálculos» (el PATCH de `/area` da 200) | P3 | El consejo lo cierra, en línea con J3: los dos se ocultan y el servidor responde 403 con `noSeEdita` | prog-l40c |
| C617 | En «Materias», nada dice que esa materia es del instituto, y «Borrar» usa el texto de cualquier materia | P3 | Chip «Programa del instituto» y la línea `noSeEdita`. Al borrar: «Se borran sus tareas. El curso del instituto y su link quedan.» (confirmarlo contra el DELETE) | prog-l40d |
| C618 | Una docente que es solo del instituto ve «0 alumnos en tu curso» en «Materias» y «Tareas» | P3 | Con `soloCursosDelInstituto`, esa línea no se muestra en ninguna sección, como ya pasa en «Hoy» | prog-l40d |
| C619 | Totales: «Alumnos que comparten 5» con 7; «no hay datos suficientes» sin decir por qué; la nota sin escala | P3 | «Alumnos en cursos con 5 o más», «Se muestra cuando 5 o más practicaron» y «6,8 de 10» (confirmar la escala en el código) | prog-l40b |
| C620 | El aviso del 28/2 dice «lo de esos cursos» | P3 | «Desde el 16 de marzo, los alumnos de esos cursos cuentan en tu plan, y también las tareas que generes para ellos.» | prog-l40d |

Para Mauro (comercial): cuando el plan no alcanza, el diálogo de cerrar no dice qué pasa si la docente cierra igual.
