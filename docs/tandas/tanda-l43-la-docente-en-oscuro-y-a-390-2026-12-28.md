# Tanda L43 · La docente, en oscuro y a 390 (28/12)

**De dónde sale:** del recorrido de ux-ui como docente particular con plan gratis y 2 grupos.
- **Cómo:** a 390 y a 1280 px, en claro y en oscuro.
- **Capturas:** en el scratchpad, en `ux43/`.

**Sin migraciones ni IA.** Los textos van en Borrador L43.

**Lo que está bien:**
- el contraste en oscuro;
- ningún scroll horizontal;
- la impresión sale en claro;
- el foco inicial en los diálogos de borrar y quitar;
- los vacíos con una sola acción.

## Decisiones del consejo

| # | Qué | Prio. | Decisión |
|---|---|---|---|
| **C553** | «Borrar materia» dice «Se borra con su temario», pero en cascada se van también las tareas, los grupos, las membresías y las asignaciones | P1 | El diálogo cuenta lo que se va, con una consulta chica con `LIMIT`. Particular: «Se borra con su temario y sus {n} tareas. Tus {m} alumnos dejan de verla y perdés su seguimiento. No se puede deshacer.» Curso: «Se borra con su temario, sus {n} tareas y sus {g} cursos, con las entregas de {m} alumnos. No se puede deshacer.» Si no hay nada asociado, el texto de hoy. Si la cuenta falla, un texto genérico que nombre tareas y grupos. No cambia qué se borra. |
| **C554** | El foco se pierde al cerrar «Borrar tarea» y «Agregar alumno» | P2 | El patrón de C529: guardar el disparador y usar `onCloseAutoFocus`. En «Agregar alumno», el foco va a «Agregar otro alumno». |
| **C555** | El grupo a 390: la tarjeta del link va antes del nombre y las pestañas aparecen recién a los 700 px | P2 | Primero el nombre y las acciones. Con alumnos adentro, la tarjeta del link va debajo de las pestañas (`order-*` solo debajo de `md`). |
| **C556** | Dos grupos de la misma materia no se distinguen en «Tu link para alumnos» | P2 | Con más de un grupo por materia, la tarjeta muestra el nombre del grupo. |
| **C557** | «4 alumnos · plan gratis (permite 2)» no lleva a ningún lado | P2 | Enlace «Ver planes» a `/precios`, con `min-h-11 underline`, solo si está pasada del tope. |
| **C558** | «Sí, quitarlo» en un lado y «Quitar» en el otro | P2 | «Sí, quitar» y «No quitar» en los dos lugares, sin género. |
| **C559** | «Armar tarea con estas» pregunta la materia aunque haya una sola opción | P2 | Si las preguntas elegidas son de una sola materia, va directo a Armar. |
| **C560** | En plan gratis se ofrece «Exportar a Moodle» sin avisar que es de un plan pago | P3 | Primero averiguar qué responde. Si el plan no lo permite, la opción dice que es del plan pago, como en `/imprimir`. No cambia quién puede exportar. |
| **C561** | Detalles chicos | P3 | Menú de perfil en claro: `text-texto` sobre el resaltado (4,44:1). «Práctica sin cuenta» solo en la pestaña Práctica. El botón principal pasa a «Mandar tarea» cuando el grupo ya tiene tareas mandadas. «Ver las respuestas en…» y el nombre de la materia en la tarjeta del link llegan a 44 px. |

**Sin cubrir:** generar con IA, las correcciones de respuestas cortas y los estados de error.

## Aceptación
- Cada ítem tiene un test que falla antes del cambio.
- C553 lleva un test de la cuenta con datos sembrados en el mock y un e2e en `e2e/l43-la-docente.spec.ts` que abre el diálogo y lee los números.
- C554 lleva un e2e de foco.
- `tsc`, las áreas y `tests/` en verde.
