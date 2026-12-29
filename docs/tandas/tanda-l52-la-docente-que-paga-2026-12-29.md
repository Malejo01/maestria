# Tanda L52 · La docente que paga · 29/12

Sale del recorrido de ux-ui por el tope, el vencido, el checkout simulado y `/precios/gracias` (staging, `eqa-ux52-` ya borrado). No se pagó nada ni se usó IA. Capturas en `ux52/`. Nada de esta tanda toca precios, montos, planes ni cupos: lo comercial va a «Para Mauro». Los textos van como Borrador L52 y los tests en `*.l52X.test.ts[x]`.

| # | Qué pasa | P | Qué se hace | Dueño |
|---|---|---|---|---|
| C621 | El vencido, el 402 y el plan por vencer dicen «Todavía no se puede pagar este plan en línea» y solo ofrecen «Volver». `OpcionesDePago` solo conoce `MAESTRIA_LINK_*`, aunque `/precios/pagar` paga con el checkout | P1 | Si no hay link pero sí checkout, mostrar «Ver planes y precios» hacia `/precios`. Si no hay ninguno de los dos, el texto de siempre | prog-l40a |
| C623 | El menú dice «Tus alumnos solo pueden ver» y el panel, «responden las tareas que ya les mandaste» | P2 | Un solo texto, que coincida con lo que hace el código (verificarlo en `planes.ts`). El 402 nombra también materias y grupos | prog-l40b |
| C624 | Vencida, la docente puede empezar lo que no va a poder terminar: generar (elige cantidad y enfoque), sumar un alumno, crear una materia (4 pasos) | P2 | Con estado `vencido`, esos botones abren directo el `DialogoDeLimite` | prog-l40d |
| C625 | El bloque «Tu plan venció» mide 509 px a 390 y se repite en cada sección. Al volver al gratis no hay ningún aviso | P2 | Completo solo en «Hoy». En el resto, una línea con «Ver planes». Al quedar dentro del gratis: «Volviste al plan gratis.» | prog-l40b |
| C628 a/b/d | `/precios/gracias`: un pago cancelado dice «lo rechazó»; el rechazado y el vencido solo ofrecen «Volver a Precios»; el pendiente no se actualiza solo | P2 | «El pago se canceló. Podés armarlo de nuevo.»; «Intentar de nuevo» hacia `/precios/pagar` con el mismo plan, forma y cantidad; que el pendiente se vuelva a consultar cada tanto, con un tope | prog-l40a |
| C629 | `/precios/pagar`: después de un error, el foco cae al body | P3 | `aria-disabled` con guarda, o devolver el foco al botón | prog-l40a |
| C630 | Con 10 de 10 tareas usadas, «Hoy» solo muestra los alumnos | P3 | Sumar al contador «0 de 10 tareas» y «Ver planes» | prog-l40b |

**Para Mauro:**
- **C622:** una particular vencida con 4 alumnos en un solo grupo queda «gratis», porque `cabeEnElGratis` admite un curso de hasta 35 sin mirar la modalidad. Con dos grupos, sí vence. ¿Cuál es la regla?
- **C626:** sin precio cargado, el muro del 3.er alumno muestra a la vez el campo de código y «el pago es con el link», pero no hay link.
- **C627:** el pago pendiente o vencido no se ve en ningún lado salvo `/precios/gracias`. Sería una sección «Tu plan» en `/cuenta`, con textos comerciales. `/cuenta` es de B.
- **C628c:** un pendiente de 9 días que se está revisando dice «No hace falta que hagas nada».
- **Mandar:** a una particular vencida no la frena mandar una tarea ya guardada (`planes.ts:548`). ¿Es lo querido?
