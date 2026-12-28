# Tanda L15 · Corregir más rápido (27/12)

Sale de lo que L14 dejó afuera (C371) y del punto de la revisión que se pasó a esta tanda (C376). Todo es del recorrido de ux-ui del lado docente. Se trabaja en la rama `loop9/pre`, sin migraciones ni IA. Los textos nuevos van marcados Borrador (L15).

| Ítem | Qué | Archivos | Criterio de aceptación |
|---|---|---|---|
| L15-a | **Corregir lo de un alumno.** `/teacher/correcciones?alumno=<id>` filtra todo lo pendiente de ese alumno, en todas sus tareas. Hoy `filtroDeRevision` solo filtra si recibe `alumno` y `tarea` juntos. El enlace «Corregirla» de la ficha (L14-c) pasa a llevar el alumno | `lib/revision-del-alumno.ts`, la página y la consulta de correcciones, `components/docente/ficha-alumno.tsx` (solo ese enlace) y sus tests | Con `alumno` y `tarea`, igual que hoy. Con solo `alumno`, se ve únicamente lo de ese alumno y arriba dice de quién es, con «Ver todo» para sacar el filtro. Un `alumno` de otro docente no muestra nada y no da error. Sin `alumno`, igual que hoy |
| L15-b | **Corregir un TP con menos toques.** En cada alumno se suma «Todo logrado», que marca todos los criterios en «logrado» y después se pueden cambiar. Cuando «Confirmar y pasar al siguiente» está apagado, arriba se explica qué falta: «Falta marcar 2 criterios.» o «Falta la nota.» | `components/docente/correcciones.tsx` (la parte del TP), `lib/textos.ts` (`ENSAYO.correcciones`) y sus tests | Un toque en «Todo logrado» deja los criterios en logrado sin confirmar. La línea de lo que falta está asociada al botón con `aria-describedby`, que es el punto de B que A toma porque toca el mismo componente. Si «Sugerir nota» falla, la corrección a mano sigue igual |
| L15-c | **«Corregir respuestas», más corto.** Si no hay respuestas largas, el título y el párrafo de las largas quedan en una sola línea. Si hay largas y cortas, arriba aparecen dos anclas, «3 largas» y «13 cortas», que llevan a cada sección | la página o el componente de correcciones y sus tests | Con 0 largas no aparece el bloque de las largas. Con las dos, las anclas llevan a sus `id` y el foco queda en el título de la sección. Con una sola de las dos, no hay anclas |

**Decisión del lead:**
- **C378:** de la traba 7, «Marcar las iguales como Bien/Mal» queda afuera. ux-ui vio respuestas repetidas solo en la semilla y no sabemos cuánto pasa en un curso real. La traba 8 (curso o grupo) sigue esperando una cuenta particular de verdad para confirmarla.
- **C379:** «Todo logrado» calcula la nota solo si está vacía, y no confirma. Una nota ya cargada (a mano o sugerida) se respeta. Con la nota fuera de rango, la línea no dice «Falta la nota.».

## Revisión (27/12)
- **L15-b, bloqueante (C381):** después de «Todo logrado», al bajar un criterio la nota se quedaba en 10. Ahora la nota se recalcula mientras la docente no la haya escrito a mano. Además, las consignas pasan a h3 dentro de la sección «Respuestas largas».
- **L15-a:** un error al leer el nombre ya no se muestra como «no es tu alumno». Con todo corregido, el título lo dice. Las anclas dejan abrir en otra pestaña.
- **L14-a, bloqueante (C380, sigue a C375):** el tema de relleno `sin-tema` se guardaba en la tarea y en «A reforzar» juntaba errores distintos. Ahora una tarea armada desde el Banco sin tema elegido lleva los temas propios de sus preguntas, y «Agregar otra pregunta» no aparece en ese caso.
- **Para Mauro:** con una nota sugerida, por ejemplo 5, «Todo logrado» la conservaba; con C381, cambiar un criterio la recalcula. También queda por decidir qué tema lleva una tarea del Banco con preguntas fuera del temario: hoy, el de la pregunta.
