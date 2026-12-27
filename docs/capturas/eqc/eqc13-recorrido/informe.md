# EQC13 · Lo que había quedado sin probar (26/12)

Staging, :3400, docente particular (casi todo a 390) y dos alumnos a 390. Datos `eqc-w-`, borrados por id al final. Sin mails.

**Aviso sobre la IA:** al entregar Bruno una respuesta corta que no coincidía, el servidor intentó corregirla con el modelo (`/api/student/assignments/…/corregir`). La llamada falló (`status: error`, sin tokens ni costo). Mi bloqueo cortaba las rutas del navegador y no esa llamada del servidor. Borré la fila de `ai_usage_log` (id 3347).

**Cómo armé los casos:** las tareas y el diagnóstico se cargaron por API y SQL (crear el diagnóstico de verdad genera con IA); para vencerlo cambié la fecha en la base.

## Hallazgos, por daño

### 1 · Se corrige la clave y el alumno sigue leyendo la mala (visto)
Guía de Ana, «¿Cuánto es 2 + 2?» con «9» como correcta. Ana responde 4. La docente marca «4» → Guardar → Guardar como copia. Ana sigue viendo «Correcta: B) 9», con cruz, 6,7, y el tema en «Errores que se repiten» (`w3`). En Avisos no hay nada. La ficha sigue diciendo que la erró. La docente no tiene cómo arreglarlo.
Que la nota no se mueva está decidido (EQC12, hallazgo 6, para Mauro). Lo nuevo es que la clave equivocada queda escrita como verdad para el alumno. «Explicame el error» pediría explicar por qué 4 está mal (deducido).
Probable: `app/api/teacher/quizzes/[id]/route.ts` (la copia no toca los intentos).
Propuesta mínima: en el diálogo, «Si corregiste la respuesta correcta, quien ya la rindió sigue viendo la anterior. Avisale.» Arreglarlo de verdad (recalcular o anular) es decisión de Mauro. Esfuerzo de lo mínimo: chico.

### 2 · El diagnóstico a medias se pierde, y el diálogo dice lo contrario (visto)
Ana responde 1 de 2 y sale. La docente ve «No lo rindieron (2)», sin señal de que Ana empezó. Al cerrar, el diálogo dice «Lo que ya respondieron queda en el reporte y no se borra», y su respuesta no está: queda solo en su celular. Vencido, su tarjeta dice «Se cerró el 26/12» y el reporte, 0 de 2.
Probable: `lib/textos.ts:1995`.
Propuesta: «Nadie más va a poder empezarlo. Cuenta lo que ya entregaron; quien lo dejó a la mitad no aparece.» Esfuerzo chico.
Aparte, anda como está diseñado: quien lo tenía abierto al cerrarse puede entregar hasta 2 horas después (`lib/diagnostico-alumnos.ts:135`), y el reporte pasa de 0 a 1.

### 3 · El reporte de una pregunta no se puede cerrar y el alumno no se entera (visto)
Bruno reporta desde el cuestionario y lee «No vas a recibir una respuesta automática». La docente recibe el aviso, ve el texto y «Revisar y editar» (`w1`); corrige y guarda. El recuadro naranja sigue igual, sin «Ya está». A Bruno no le llega nada. El aviso de «resuelto» existe, pero solo si lo resuelve el administrador (`lib/avisos-alumno-server.ts`).
Probable: `components/docente/grupo/reportes-del-grupo.tsx`.
Propuesta: botón «Ya la revisé» que lo resuelva y use el aviso que ya existe. Esfuerzo medio; revisar qué significa para el buzón del administrador.

### 4 · A 390, la barra de «Revisá y aprobá» queda con una palabra por renglón (visto)
Al editar una pregunta: «0 / de / 3 / revisadas / · / 1 / editada», montado sobre «Cambios sin guardar» (`w6`).
Causa probable: `components/teacher-quiz-review.tsx:551-557`, el párrafo tiene `min-w-0 flex-1` y se achica entre el botón de reportar, la marca y «Guardar».
Propuesta: `basis-full sm:basis-0` en el párrafo. Esfuerzo mínimo.

### 5 · La tarjeta del diagnóstico muestra una nota (visto)
En Tareas de la materia: «Promedio (mejor intento): 10 de 10». Al alumno y en el reporte se le dice que no lleva nota.
Probable: `components/docente/grupo/tareas-del-grupo.tsx:403`, sin excluir el diagnóstico.
Propuesta: no dibujar ese renglón en un diagnóstico. Esfuerzo mínimo.

### 6 · «Revisar cortas» deja a la vista las respuestas largas (visto una vez)
Desde «Para hoy», a 390, la sección de cortas quedó a 1350 px en una pantalla de 844.
Probable: `components/docente/cortas-para-revisar.tsx:359`; la sección carga después de que el navegador busca `#cortas` (deducido).
Propuesta: desplazar a la sección cuando termina de cargar. Esfuerzo chico.

### 7 · «Confirmar y mostrar al alumno» apagado sin decir por qué (visto)
Con la nota escrita sigue apagado hasta marcar el criterio.
Probable: `components/docente/correcciones.tsx:263`.
Propuesta: debajo, «Marcá cada criterio para confirmar.» Esfuerzo mínimo.

### 8 · A quien sacaron se le dice «Todavía no estás en ningún grupo» (visto)
Bruno tenía tareas y un 10 (`w5`). «Todavía» sugiere que nunca entró. Su nota sigue en Mi progreso.
Propuesta: si tiene intentos de un grupo, «Ya no estás en el grupo de tu profe. Lo que hiciste sigue en Mi progreso.» Esfuerzo chico.

## Las preguntas del punto 1
- **¿Encuentra cada cosa?** Sí: larga y corta desde «Para hoy», cambiar la fecha desde la tarjeta, corregir desde Tareas o desde el reporte, y cómo le fue desde la ficha.
- **¿«Grupo» o «curso»?** No en Hoy, ficha, Mis tareas, la página de la materia ni Corregir. El diálogo de la copia decía «los grupos» a las 22:1x; a las 22:29, ya integrado el último cambio, dice «tus alumnos».
- **«Cambiar la fecha» en las individuales:** las que se mandan hoy a alumnos elegidos ya lo tienen. Faltaría solo en las viejas de la lista aparte (deducido) y el diagnóstico tiene «Cerrar».

## Lo que anduvo bien
- Sacar y volver a sumar: vuelven las tareas, la nota, los intentos y la corta pendiente. Afuera, a la docente le dice «El alumno ya no está».
- La copia queda como «(versión anterior)» y las notas de la corta y la larga coinciden entre la docente y el alumno.

## No probado
Alumno sin cuenta, volver por link o código (usé «Volver a sumar»), «Sugerir nota», lector de pantalla y modo oscuro.
