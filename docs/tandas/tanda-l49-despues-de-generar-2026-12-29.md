# Tanda L49 · Después de generar · 29/12

Sale del recorrido de ux-ui (sin IA real, datos `eqa-ux49-`): agregar y editar preguntas, «Probarlo yo», mandar con fechas e intentos, y el 402. No hay ningún P1. Las capturas están en el scratchpad de A, en `ux49/`. Cada programador escribe sus tests en su propio archivo (`*.c5NN.test.ts[x]`).

| # | Qué pasa | P | Qué se hace | Dueño |
|---|---|---|---|---|
| C594 | En «Probarlo yo», «Volver a intentar» genera preguntas nuevas con la IA (y para la docente pasa por el tope) y guarda un intento a su nombre | P2 | Pasa a B: `components/results-screen.tsx` es suyo (`para-equipo-b.md` §34) | B |
| C595 | Fechas al revés o iguales: el error lo da recién el servidor (400), aparece debajo del botón, habla de «apertura» y «fecha límite», y el foco se pierde | P2 | Se valida en el cliente, como `yaPaso`, debajo de «Desde», con `aria-invalid` y el foco ahí: «“Desde” tiene que ser antes que “Hasta”.» | prog-l40d |
| C596 | Intentos: con «1.5» o con más de 1000 dice «mayor que cero» | P2 | «Escribí un número entero, de 1 a 1000.» | prog-l40d |
| C597 | El 402 dentro de «Mandar la tarea» es un callejón sin salida, y «Mandar» sigue habilitado | P2 | Mostrar `PantallaDeLimite` en el mismo diálogo y deshabilitar «Mandar». Sacar «Después te damos el link…» mientras dure el bloqueo | prog-l40d |
| C598 | Numérica con «abc»: el aviso amarillo «podés guardar igual» convive con el error que bloquea, que además queda lejos del campo y dice «Completá» | P2 | El error va pegado al campo: «Escribí un número o una fracción, por ejemplo 5, 0,5 o 3/4.» El aviso amarillo no se muestra mientras bloquea | prog-l40a |
| C599 | «+ Agregar otra pregunta»: mientras agrega y después de un error, el foco cae en el BODY | P2 | `aria-disabled` y el foco vuelve al botón | prog-l40a |
| C600 | Sin conexión, el aviso de agregar muestra solo el título | P3 | Descripción: «Revisá tu conexión y probá de nuevo.» | prog-l40a |
| C601 | Al cerrar el 402 de generar o de agregar, el foco va al H1 | P3 | Vuelve al botón que lo abrió | prog-l40d |
| C602 | El 402 dice «cuestionarios» | P3 | «Armaste {n} de {tope} tareas.» / «El plan gratis arma hasta {tope} tareas cada 30 días.» (`vocabulario-tarea`) | prog-l40d |
| C603 | Numérica: «5,5» se muestra como «11/2 (5,5)», y «1.500» se guarda como mil quinientos sin avisar | P3 | Mostrar el decimal tal como se escribió y poner debajo del campo: «El punto con tres cifras después cuenta como miles: 1.500 es mil quinientos.» | prog-l40a |

Para Mauro (comercial): «Con 1 bloque generás sin ese tope» no explica qué es un bloque. Y si no hay precio configurado, el diálogo termina en «Todavía no se puede pagar este plan en línea», con «Volver» como única salida.
