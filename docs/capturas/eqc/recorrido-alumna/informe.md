# EQC1.0-A · Recorrido de una alumna con cuenta (390x844 y 1280x800)

Staging en http://localhost:3400, 26/12. Datos ficticios `eqc-a-`. IA simulada con `page.route`.

## P1

**P1-1 · Si falla la explicación del error durante el cuestionario, no se puede reintentar.**
- Ve: «Explicar con IA» → «No se pudo cargar la explicación. Por favor intentá de nuevo.». Cierra, vuelve a tocar y sale el mismo texto, sin pedir nada al servidor, aun con la ruta ya sana (390, captura 40).
- Causa (confirmada): `components/quiz-engine.tsx:845-848` y `:929`: guarda el texto del error como si fuera la explicación (`setDetailedExplanation`) y el siguiente toque muestra lo guardado. En resultados (`components/results-screen.tsx:331`) el error no se cachea.
- Propuesta: no guardar el error en `detailedExplanation`; estado aparte, y en el modal un botón «Probar de nuevo» (texto nuevo en `lib/textos.ts`; mover ahí también «No pudimos cargar la explicación.»).
- Esfuerzo: chico. Impacto: alto.

## P2

**P2-1 · «Se pierde lo que respondiste hasta ahora» es falso.**
- Ve: al tocar la X (390, captura 24). Sale, vuelve a entrar y encuentra «Tenés un cuestionario empezado · 2 de 5 respondidas» (captura 26). Además el servidor deja fijada la primera respuesta de cada pregunta.
- Por qué frena: no se anima a salir, o cree que al volver puede responder distinto.
- Causa (confirmada): `lib/textos.ts:1809`; `components/quiz-engine.tsx:1518` solo cambia de vista, no borra el borrador; `app/api/student/assignments/[id]/corregir/route.ts` (primera selección fija).
- Propuesta: en tareas, «Lo que respondiste queda guardado en este dispositivo. Podés seguir después.». Revisar el caso de la práctica y la vista previa antes de cambiar el texto para todos.
- Esfuerzo: chico. Impacto: alto.

**P2-2 · Durante el cuestionario y en resultados hay dos botones de reporte, y el flotante tapa contenido.**
- Ve: a 390 el círculo flotante queda encima de la opción D (captura 27), de «Respuesta incorrecta» (21) y de la tarjeta «Incorrectas» (30, 32). El mismo control ya está en el encabezado.
- Causa (confirmada): `components/feedback-button.tsx:359` lo dibuja siempre; el del encabezado está en `components/quiz-engine.tsx:1046` y `components/quiz-overlay.tsx:120`.
- Propuesta: en celular, con `activeView` en `quiz` o `results`, no dibujar el flotante (queda el del encabezado, que tiene que abrir el mismo formulario).
- En `/practicar` a 390 el flotante además corta el título «¿Qué nivel querés trabajar?» (55).
- Esfuerzo: chico-medio. Impacto: medio-alto.

**P2-3 · «Por tema» se contradice: «Flojo · Te cuesta un poco» y, abajo, «10 de 10» en el mismo tema.**
- Ve: en Mi progreso, pestaña «Por tema», «Suma de fracciones» figura Flojo y en «Dominio por tema» tiene 10 de 10 (390, captura 51). En la base acertó 3 de 6 en ese tema.
- Por qué frena: no sabe si le va bien o mal. El 10 es la MEJOR nota del tema y la pantalla no lo dice.
- Causa (confirmada): `components/alumno/progreso/dominio-por-tema.tsx:91` muestra `max_score` sin rótulo.
- Propuesta: «Tu mejor vez: 10 de 10» y título «Tu mejor nota por tema» (`lib/textos.ts:2986`); o sacar el bloque y dejar solo «Cómo te va en cada tema».
- Esfuerzo: chico. Impacto: alto.

**P2-4 · En «Lo que hice» no se sabe qué tarea es cada tarjeta.**
- Ve: cuatro tarjetas tituladas igual, con la materia; no dice «Tarea 2» ni «Práctica» (1280, captura 57; 390, 50).
- Causa (confirmada): `components/alumno/progreso/intento-del-historial.tsx:43` y `:78` muestran solo `intento.subject`; `app/api/quiz/history/route.ts:109-131` no trae el título de la tarea.
- Propuesta: título = nombre de la tarea (o «Práctica»), materia en la línea chica. Requiere sumar `tq.title` al SELECT (sin migración).
- Esfuerzo: chico-medio. Impacto: alto.

**P2-5 · «Errores que se repiten» dice «Sin temas pendientes» a quien falló 0 de 5 y nunca pidió una explicación.**
- Ve: 0 errores que se repiten y «los errores que se te repitan van a aparecer acá», con dos temas en Flojo (captura 52).
- Causa (confirmada por código): la lista sale de `student_misconceptions` (`lib/a-reforzar-alumno-server.ts`), que solo se escribe al pedir una explicación (`app/api/user/tips/route.ts:86`). No probé con `tipText` para ver la lista llena.
- Propuesta, texto nuevo del vacío: «Acá aparecen los errores que pidas que te expliquen. Para ver cómo venís en cada tema, mirá Por tema.». El cambio de fondo (anotar el error sin pedir explicación) es decisión aparte.
- Esfuerzo: chico (texto). Impacto: medio.

## P3

- **«Sumarme a otro grupo» sin estar en ninguno** (390, captura 18). `lib/textos.ts:2849`. Con cero grupos: «Sumarme a un grupo con un código». Chico.
- **Tarea programada dice «Todavía no abre · desde … · sin empezar»** y muestra además «Hasta el …» y un botón apagado «Empezar tarea» (captura 13). `components/alumno/tarjeta-de-tarea.tsx:75-77,100-108`. No mostrar intentos ni botón mientras está programada. Chico.
- **Resultados repite el título**: insignia «Buen trabajo» y título «Buen trabajo» (32); «A seguir practicando» / «Seguí practicando» (30). `components/results-screen.tsx:519-530`. Sacar la insignia cuando dice lo mismo. Chico.
- **«Sin intentos disponibles · Usaste tu único intento»** dice lo mismo dos veces y deja un botón apagado «Hacer otro intento» (56, 1280). `tarjeta-de-tarea.tsx:74-77,100-111`. Sin intentos: ocultar el botón, como en vencida. Chico.
- **`/practicar` no tiene título de página y vuelve a preguntar el nivel** a quien ya está en un grupo de 2.º de secundaria; «Volver a Mis tareas» queda en medio (55). `app/(app)/practicar/practicar-cliente.tsx:178,216-218`. Sumar h1 «Practicar» y preseleccionar el nivel del grupo. Chico-medio.
- **Después de superar la revancha, la pregunta sigue ofreciendo «Revancha»** (41). `components/quiz-engine.tsx:1576`. Chico.

## Entrada (bloque 7) · se arregla en EQC1.1

- Recargar en la pantalla 2 de 3 vuelve a «¿Cómo entrás?» (captura 04). `components/entrada/bienvenida.tsx:181-184` solo anota en la URL el paso del docente.
- Código bien formado pero inexistente: se guarda el rol y termina la bienvenida antes de validar (06). `bienvenida.tsx:218-225`.
- Con código real, «Entrar al grupo» no la suma: pide confirmar otra vez en `/aula/<código>` (09, 10). Mismo lugar.
- Atrás del navegador desde `/aula` muestra otra vez «¿Cómo entrás?» con la cuenta ya dada de alta, y elegir «Soy docente» → «en un curso» la convierte en DOCENTE (07, 08; comprobado con SELECT en eqc-a-alu4, devuelto a ALUMNO). `bienvenida.tsx:169-178` no mira si ya está dada de alta.
- Cuenta sin rol que llega por el link: después de entrar al grupo le preguntan si es docente o alumno (15, 16). `components/entrada/link-de-grupo.tsx:150` no guarda el rol (solo lo hace el camino de Google, `:180-184`). En la pantalla 2 sí dice «Ya estás en el grupo de tu profe».
- Ya adentro, abrir `/aula/<código>` ofrece «Entrar al curso como…» sin decir que ya está (12). `link-de-grupo.tsx:298`.

## Números (comprobado contra la base)

- Tarea 1: 4 de 5, 8,0 (intento 6505). La primera respuesta, fijada en una sesión anterior, mandó sobre la de la última vuelta: coherente con el diseño.
- Tarea 3: 0 de 5, 0,0 (6506). Tarea 2: 3 de 5, 6,0 (6508). Práctica desde el grupo: 4 de 5 (6509, sin tarea); la revancha superada no cambia la cuenta.

## Lo que anduvo bien

- Los números cierran entre resultado, Mis tareas, Mi progreso y la base (notas 8,0 / 0,0 / 6,0; 3 tareas y 1 práctica; intentos por tema).
- Retomar a mitad: «Tenés un cuestionario empezado» tras recargar y tras salir, en el mismo navegador.
- La primera respuesta queda fijada en el servidor: recargar no deja mejorar la nota.
- Mis tareas: estados claros para disponible, vencida y hecha; vacíos con acción en sin grupo y sin tareas; Mi progreso vacío explica qué va a aparecer.
- Sin desborde horizontal en ninguna captura. Oscuro bien en resultados y cuestionario. Teclado en el cuestionario: 1 + Enter verifica, Esc pide confirmación, el foco queda en la capa y en «Algo no anduvo». Con `prefers-reduced-motion` funciona (solo el aviso de Framer en consola de desarrollo).
- Consola: sin errores ni avisos de hidratación; los únicos errores fueron los 500 que forcé.
- Ninguno de los hallazgos cae en los archivos de A.

## Lo que NO probé

- El recorrido propio de `/practicar` (nivel, año, materia, generar) ni «Elegir varios temas»; solo la práctica desde el grupo.
- Los otros tipos de pregunta (los mira qa) y el invitado.
- El error de la explicación desde la pantalla de resultados (por código reintenta al reabrir); corte por cupo (429); sin conexión.
- «Errores que se repiten» y «Mis tips» con datos.
- Cambiar los filtros de «Lo que hice»; la campanita; un segundo intento completo de la Tarea 2.
- Lector de pantalla, axe, zoom 200 %; oscuro fuera de cuestionario y resultados. Cuestionario y resultados a 1280 solo en parte.
- El recorrido de `prefers-reduced-motion` se cayó una vez («Page crashed», con poca memoria) y se repitió bien.

## Ids creados (no borré nada)

- Usuarios: `eqc-a-docente`, `eqc-a-alu1` a `eqc-a-alu5` (emails `<id>@staging.invalid`). `eqc-a-alu4` quedó en ALUMNO; `eqc-a-alu1`, `alu2` y `alu4` pasaron por la bienvenida.
- Materia (`teacher_programs`) 4425. Grupos 1297 (`3N9XXX`) y 1299 (`9T27KT`, sin tareas).
- `teacher_quizzes` 1938, 1942, 1943, 1945, 1949. Asignaciones 1541, 1543, 1544, 1546, 1547.
- Intentos de `eqc-a-alu5`: 6505, 6506, 6508, 6509; más borradores del servidor (primeras respuestas) y filas de miembro de grupo.
