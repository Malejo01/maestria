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
- Esfuerzo: chico-medio. Impacto: medio-alto.

## P3

- **«Sumarme a otro grupo» sin estar en ninguno** (390, captura 18). `lib/textos.ts:2849`. Con cero grupos: «Sumarme a un grupo con un código». Chico.
- **Tarea programada dice «Todavía no abre · desde … · sin empezar»** y muestra además «Hasta el …» y un botón apagado «Empezar tarea» (captura 13). `components/alumno/tarjeta-de-tarea.tsx:75-77,100-108`. No mostrar intentos ni botón mientras está programada. Chico.
- **Resultados repite el título**: insignia «Buen trabajo» y título «Buen trabajo» (32); «A seguir practicando» / «Seguí practicando» (30). `components/results-screen.tsx:519-530`. Sacar la insignia cuando dice lo mismo. Chico.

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
