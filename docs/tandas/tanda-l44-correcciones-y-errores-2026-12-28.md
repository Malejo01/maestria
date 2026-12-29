# Tanda L44 · Corregir respuestas y los estados de error (28/12)

Sale del recorrido de ux-ui por la corrección de respuestas cortas y los estados de error del lado docente.
- **Pantallas:** a 390 y 1280, en claro y en oscuro.
- **Capturas:** scratchpad `ux44/`.
- **Datos:** sembrados con `eqa-ux44-`, ya borrados.

**Alcance:** sin migraciones y sin IA. Los textos van en Borrador L44.

**Lo que está bien:**
- la corrección se entiende sola;
- los filtros tienen salida;
- el lote devuelve el foco;
- Cursos y Materias distinguen «falló» de «vacío»;
- nada ajeno muestra datos;
- axe no da hallazgos en las seis pantallas.

## Decisiones del consejo

| # | Qué | Prio. | Decisión |
|---|---|---|---|
| **C562** | Si un alumno pega un link o una palabra larga, Corregir respuestas gana scroll horizontal: 907 px a 390 y 193 px a 1280 | P1 | Poner `[overflow-wrap:anywhere]` en «Lo que escribió» (`cortas-para-revisar.tsx`), en la respuesta larga y en su vista resumida (`correcciones.tsx`), y también en el motivo de la IA y en la nota. Sumar `min-w-0` en el article. Revisar los otros lugares donde la docente ve texto del alumno: la ficha y lo que erró. |
| **C563** | El Banco no avisa nada cuando falla la carga | P2 | El mismo bloque con «Reintentar» que tienen Materias y Cursos, con el texto «No pudimos cargar tu banco. Tus preguntas están guardadas. Probá de nuevo.» |
| **C564** | Si falla guardar una revisión, el foco cae en el body | P2 | Con el error, el foco vuelve al botón: en las cortas, «Estoy de acuerdo con la IA», y en las largas, «Confirmar y pasar al siguiente». |
| **C565** | La docente que abre el link de su propio curso ve «Te invitó {ella}» | P2 | Va a B, porque `/aula/{codigo}` es la entrada del alumno: se le pasó en para-equipo-b §31. Si B no lo toma, queda para revisar. |
| **C566** | El link de un curso cerrado no dice qué hacer | P2 | También va a B, por la misma pantalla: para-equipo-b §31. |
| **C567** | Con la sesión vencida, «No se pudo guardar la revisión. Probá de nuevo.» aparece junto al aviso global | P3 | Ese texto no se muestra si el error es 401. |
| **C568** | Corregir muestra las preguntas al revés del orden de la tarea | P3 | Ordenar por `question_index`. |
| **C569** | Un alumno quitado o una tarea borrada dan la 404 genérica, que dice «enlace mal escrito» | P3 | `not-found` propio en `/teacher/alumnos/[id]` («Ese alumno ya no está entre los tuyos.», con «Ver mis alumnos») y en `/teacher/tareas/[id]` («Esa tarea ya no está.», con «Ver mis tareas»). |
| **C570** | El texto de los bloques de error: «falló la consulta… avisá con este detalle» | P3 | Cambia a «No es que esté vacío: algo falló al cargar. Probá de nuevo en un rato; si sigue igual, avisanos.» El detalle técnico sigue disponible para el admin donde ya estaba. |

**Sin cubrir:**
- guardar una revisión con éxito;
- el historial del alumno, que es de B;
- una tarea borrada desde otra pestaña.

**Criterio de aceptación:**
- Cada ítem tiene un test que falla antes del cambio.
- C562 tiene un e2e en `e2e/l44-correcciones.spec.ts` que siembra una corta con una palabra de 300 caracteres y verifica que no haya scroll horizontal a 390 ni a 1280.
- `tsc`, las áreas y `tests/` quedan en verde.
