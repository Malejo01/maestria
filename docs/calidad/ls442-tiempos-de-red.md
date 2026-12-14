# LS442 · Pedidos del cliente que pueden quedar colgados

## Qué había

`lib/pedir-json.ts` no tenía ningún tope: `pedirJson` y los ~100 `fetch(` sueltos de `components/` y `app/` esperaban lo que tardara la red. Con mala señal (celular, 3G que se corta) un pedido podía quedar sin respuesta para siempre: el botón en «Guardando…», la pantalla en «Cargando…». Solo unos pocos sitios llevaban su propio `AbortController` (p. ej. `mis-aulas.tsx`).

## La solución: un solo lugar

Todos esos pedidos pasan por `window.fetch`, que ya estaba envuelto (`instalarAvisoDeSesionVencida`, `lib/sesion-vencida.ts`: aviso de sesión vencida y vaciado de lecturas, BK6/LS64). El tope se puso ahí, así que cubre `pedirJson` (incluida la lectura compartida) y todos los `fetch` crudos, y los que se escriban mañana, sin tocar ~100 archivos.

`lib/tope-de-red.ts` (nuevo):
- **20 s** para lo común (alcanza de sobra para leer o guardar, aun con 3G).
- **130 s** para lo que usa IA o lee/sube archivos (lista `RUTAS_LARGAS`: generar y explicar, leer y guiar programas, diagnósticos, reparto, trabajo práctico, examen viejo, corregir tipos, regenerar pregunta, etc.). Un poco más que el `maxDuration` de 120 s del servidor, para que si el servidor corta, el mensaje sea el suyo.
- Pasado el tiempo el pedido se **aborta** y falla con `ERRORES.sinConexion` («No pudimos conectarnos. Revisá tu internet y probá de nuevo.»), que ya es el texto que usan las pantallas. Cada pantalla ya atrapaba el error de red (guardia LS392), así que el botón se destraba y se ve el aviso de siempre.
- El reloj se frena cuando llegan los encabezados de la respuesta: la generación en vivo (que responde en pedazos) no se corta por tiempo.
- Si quien pide trae su propia señal (`mis-aulas`, etc.), sigue funcionando: se combina, y su cancelación corta también el cuerpo, con su motivo.
- Solo rutas propias `/api/…` (no `/api/auth`, no otros orígenes, no `Request` armados).

Para que valga también en las pantallas públicas y de entrada (sign-in, ingreso con mail, probar), que no montan el aviso de sesión vencida, `RegistrarPwa` (en el layout raíz) instala el envoltorio. Es idempotente.

## Al desmontar

Se barrió con el compilador de TS: ningún `useEffect` de cliente que pide y guarda estado deja de cancelarse, salvo `sincroniza-contexto.tsx` (`router.refresh()` sobre la ruta actual: inocuo y cancelarlo desperdicia la sincronización). Los pedidos por clic (botones) no tienen efecto que cancelar y con el tope su ventana de «setState tardío» queda acotada a 20 s (130 s en IA).

## Tests

- `lib/tope-de-red.test.ts` (6): el tope por ruta, el aborto con el mensaje, el reloj frenado, la señal propia.
- `lib/sesion-vencida.test.ts` (+5): a los 20 s un pedido común falla con «No pudimos conectarnos», la IA a los 130 s, uno que respondió no se aborta después, la señal propia cancela, y no toca lo ajeno a `/api/`.
- `components/cuenta/interruptores-de-avisos.ls442.test.tsx` (1, fake timers): un guardado que nunca responde queda en «Guardando…» a los 19 s y a los 20,5 s se destraba, dice «No pudimos guardar tu elección» y el interruptor vuelve a como estaba.
- `tests/tope-de-red.test.ts` (6): toda ruta de `app/api` que usa IA o declara `maxDuration` > 20 tiene el tope largo (falla si se agrega una ruta lenta sin listar), el largo cubre el mayor `maxDuration`, el envoltorio usa el tope y se instala desde el layout raíz, ningún `fetch` del cliente va a otro origen, y el barrido de efectos sin limpieza (+ autotest).
- Verde: `lib`, `components/sistema`, `components/pwa`, `components/cuenta` y las guardias de fetch/peso del cliente (468 archivos, 5432 tests). tsc y eslint limpios.
- Los tests se escribieron junto con el cambio; el del interruptor se colgaba por construcción sin el tope (el pedido de prueba nunca responde).

## Sobre la guardia «nada de `fetch(` crudo en components»

No se agregó: con el tope en el envoltorio global un `fetch` crudo ya no cuelga, y la lista tendría ~65 archivos sin ganar nada. En su lugar la guardia mira que el envoltorio esté armado, instalado desde el layout raíz, y que no haya pedidos a otros orígenes desde el navegador.

## Límites

- El tope termina con los encabezados: una respuesta que se queda a mitad de cuerpo no se corta (es raro; las lecturas del cuerpo de JSON son chicas).
- `navigator.sendBeacon`/`XMLHttpRequest`: no se usan en el repo.
- No se probó con red real: hace falta una prueba con «Offline»/«Slow 3G» del navegador contra staging.
- 20 s puede ser poco para una subida de archivo grande por mala señal a una ruta que no está en la lista larga: hoy ninguna subida está fuera de la lista (parse-program, extract, guide, examen-viejo y admin/programas están dentro).
- Sin migraciones ni variables.
