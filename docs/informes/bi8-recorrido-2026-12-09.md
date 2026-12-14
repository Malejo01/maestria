# BI8: recorrido ux-ui de lo que cambió después de BI5

Lo hizo el agente ux-ui el 9/12/2026, sobre el servidor de staging en `loop3/integracion` (commit e460270). Recorrió la pantalla con Agus a 390 px y con Laura a 1280 px, y con una cuenta nueva para la bienvenida. Las capturas están en [`docs/capturas/bi8/`](../capturas/bi8/).

**Gasto: unos USD 0,002**, en una sola llamada (la lectura del PDF). La práctica de 5 preguntas no se pudo hacer: Agus llegó al tope de IA (429, «12 usos… en 22 horas»). El tope no se tocó y tampoco se buscó otro camino para saltearlo.

## Lo que ya quedó bien

- **`/preparar?codigo=…`:** cabe en una sola pantalla a 390 px. «Entrá con Google» lleva directo a Google, sin pasar por `/sign-in`.
- **Bienvenida:** es de una sola pantalla («Preparate para tu examen» y «Seguir»), sin pregunta de rol ni «tu profe».
- **El PDF del programa se lee:** 4 unidades y 24 temas en 7,7 s. El nombre propuesto es «Didáctica de la Matemática», con tildes. «Ver lo que leímos» muestra lo leído completo.
- **Página de la materia:** el orden es el nuevo y el plan aparece plegado a 7 días más los simulacros. «Reforzar» muestra solo los temas en Flojo, y los rótulos de unidad ya no se repiten.
- **Accesibilidad:** axe da 0 violaciones en modo claro y oscuro, a 390 y a 1280 px. El foco se ve en todos los controles.
- **Alto de la página a 390 px:** bajó de unos 8.000 px a **5.813 px**.

## Hallazgos y dónde se resuelven

| # | Hallazgo | Gravedad | Ítem |
|---|---|---|---|
| 1 | Si la generación falla (por ejemplo, con el 429 del tope), la página de la materia desaparece y queda solo una línea roja, sin salida | Bloqueante | LS22 |
| 2 | El mensaje del tope («usos de IA», «en 22 horas») no se entiende | Importante | LS22 (texto en la página; el tope no se toca) |
| 3 | «Lo que tenés que reforzar» ocupa unos 1.030 px, con 10 botones antes de la acción principal | Importante | LS23 |
| 4 | «Cómo vas en cada unidad» ocupa unos 2.700 px y repite los temas en Flojo | Importante | LS23 |
| 5 | El aviso dice «no llegó a 4 temas», pero en la página se ven 12 temas «Sin datos»: 4 sin evaluar y 8 con pocas respuestas | Importante | LS22 |
| 6 | En el plan, la fecha se parte en dos renglones a 390 px y los temas no quedan alineados | Importante | LS22 |
| 7 | «Ver lo que leímos» no muestra ninguna señal de que se puede abrir | Importante | LS23 |
| 8 | El nombre de una materia no se puede cambiar | Importante | LS24 |
| 9 | A 1280 px, «Lo que ya sabés» se estira y deja una caja casi vacía | Menor | LS22 |
| 10 | «Elegí al menos una unidad.» aparece desde el principio y parece un error | Menor | LS22 |
| 11 | Hay dos formatos de rótulo de unidad, según venga el dato | Menor | Datos viejos; queda anotado |
| 12 | El plan salta a los simulacros sin separación | Menor | LS22 |
| 13 | La barra inferior dice «Mis tareas» a quien no tiene profe | Menor | Queda para «Lo que sigue» (toca `lib/navegacion.ts`) |
| 14 | Después de la bienvenida aparece un spinner vacío | Menor | LS22 |

## Lo que no se vio

Quedaron sin ver:

- la práctica (el aviso de espera, el botón de símbolos de LS17 y «Qué cambió»);
- el resultado del diagnóstico de LS18, que en ese momento estaba en otra rama;
- una materia creada con el nombre nuevo;
- el modo de movimiento reducido.

Para ver la práctica hay que esperar a que se libere el tope de Agus en staging.
