# Tanda L59 · Decisiones K1–K20 de Mauro (29/12)

Fuente: `docs/tandas/decisiones-mauro-2026-12-29.md` (rama `tanda-bj/00-encargo`), que manda. Va sobre `loop10/pre`, después de abrir la PR de L48–L58 (`loop15/integracion`).

Reglas de la tanda:
- Cada ítem lleva test, primero en rojo y después en verde, en un archivo propio `*.l59x.test.ts(x)`.
- Los textos que Mauro dio por aprobados llevan «Aprobado por Mauro (K…)».
- Los que dijo «a Borrador» llevan «Borrador L59 (K…)» y se muestran, como los demás comerciales.
- Los de privacidad (K5) salen de Borrador.
- Sin migraciones, salvo que un ítem no se pueda hacer sin una. En ese caso se avisa antes y se reserva la 094.

| Ítem | Qué | Criterio de aceptación | Quién |
|---|---|---|---|
| K1 | Simulacro de «Me preparo solo» | Antes de generar, una confirmación: «¿Armamos un simulacro de N preguntas?». Tope de 2 simulacros por día durante el piloto, contado en el servidor. Al llegar al tope, un aviso y ningún pedido a la IA. | prog-l40b |
| K2 | Cupo gratis: 1 diagnóstico + 2 prácticas | `lib/autodidacta.ts:331` permite un solo diagnóstico gratis. El segundo pedido se frena en el servidor con el aviso que ya existe. | prog-l40d |
| K3 | La práctica sin pase va sin respuesta corta | Sin pase (portal, autodidacta gratis y el alumno de un curso sin pase), los tipos son opción múltiple, verdadero/falso y numéricas, tanto en el pedido como en el banco. Con pase, todos los tipos. Lo decide el servidor, no solo la pantalla. | prog-l40d |
| K4 | Lo practicado como invitado ese día cuenta en el cupo | Al crear la cuenta, las prácticas y simulacros de invitado del mismo día cuentan en el cupo de la cuenta. Las de días anteriores, no. | prog-l40d |
| K5 | Los tres textos de privacidad de la coordinación | Salen de Borrador y se muestran: el del link de coordinación, el de la invitación (con la llave de totales) y el del encabezado. | prog-l40c |
| K6 | Los totales del instituto aparecen desde 3 cursos | Con menos de 3 cursos que pasan el mínimo, en vez de los totales: «Todavía no hay suficientes cursos para mostrar totales». | prog-l40c |
| K7 | A coordinación se pasa solo con el link | No cambia código. Se comprueba que quitar a alguien del instituto y mandarle un link de coordinación funciona, y la ayuda del admin lo dice en una línea. | prog-l40c |
| K8 | Los totales de un curso cerrado se conservan | La coordinación sigue viendo los totales de un curso cerrado, marcado «cerrado», y cuentan para el informe del piloto. | prog-l40c |
| K9 | Frenar a los alumnos particulares en el curso del instituto | Con el código del grupo de un curso del instituto entra solo quien viene por el link o la invitación del instituto. Los demás leen un aviso y no se suman. La pantalla `/aula/{codigo}` es de B: se toca solo la ruta del servidor, y se coordina con B por `para-equipo-b.md`. | prog-l40a |
| K10 | El plan vencido vence igual con un solo grupo | El gratis de 35 alumnos vale solo para el curso del instituto. Una particular con el plan vencido y un solo grupo ve «Tu plan venció». | prog-l40b |
| K11 | Con el plan vencido no se manda una tarea ya guardada | «Mandar» queda frenado en el servidor y en la pantalla. Ver y exportar, sí. | prog-l40b |
| K12 | Cerrar un curso cuando el plan no alcanza | El diálogo dice cuántos alumnos quedan fuera del cupo y que no van a recibir tareas nuevas hasta que amplíe el plan. | prog-l40c |
| K13 | Moodle cerrado en el gratis | En los tres lugares que faltan, igual que en «Mis tareas», y también en el servidor. | prog-l40a |
| K14 | «Tu plan» en Mi cuenta (lo hace B) | A expone una función de servidor con el plan, el vencimiento y si hay un pago pendiente, con su test, y se la pasa a B por `para-equipo-b.md`. | prog-l40b |
| K15 | Pago pendiente | «Tu pago está en revisión. Si en 5 días no se acredita, escribinos y lo resolvemos.» (Borrador L59). | prog-l40b |
| K16 | Sin precio cargado | «Este plan todavía no está a la venta. Escribinos y te lo habilitamos.», sin el campo de código (Borrador L59). | prog-l40b |
| K17 | Selector de dificultad al generar | Básica, intermedia o avanzada, con intermedia por defecto. Se manda al servidor y llega al prompt. | prog-l40a |
| K18 | Explicar el «bloque» | Por ejemplo, «Con 1 bloque (10 preguntas más este mes) generás sin ese tope», con el número real del plan (Borrador L59). | prog-l40c |
| K19 | Portada del portal | «Elegí tu materia y respondé preguntas de su programa, con la explicación de cada una. No hace falta cuenta.» (Aprobado por Mauro, K19). | prog-l40c |
| K20 | «Cargar a mano» un programa | Va después de lo demás, en una tanda propia (L60). | — |
| ux63-a | La revancha saltea el cupo | La pantalla es de B (§40). A frena en el servidor la práctica que llega sin materia desde una autodidacta sin cupo, si se puede saber de dónde viene. Si no se puede, queda en manos de B. | prog-l40d |

**K21:** listo, en el informe. Lo midió el lead con consultas de solo lectura sobre producción.

## Decisiones de Mauro del 29/12 a la noche (O1–O5)

- **O1 (K7):** «Quitar» en la ficha del admin, con su excepción en la guardia de seguridad, aprobada por Mauro. Antes de quitar, un aviso dice cuántos cursos se cierran (Borrador L59). prog-l40c.
- **O2 (K8):** la casilla para dejar de sumar sigue en el curso cerrado. prog-l40c.
- **O3 (K12):** con un plan pago pasado de cupo, los que quedan afuera no reciben tareas nuevas, y el diálogo lo dice. Siguen viendo lo anterior. prog-l40b.

## Decisiones del consejo (para revisar)

- **O3, quiénes quedan afuera:** el código no lo definía en ningún lado (solo cuántos). Quedan adentro los primeros del cupo por fecha de llegada a la docente: la más vieja entre su ingreso a un grupo abierto y la creación de su invitación, con desempate por id. Se cuenta por persona, con el mismo criterio que el cupo. En Aula, el mismo orden dentro de cada curso. Una tarea al grupo con alguien afuera se guarda para la lista (052), así que quien entra después al grupo no la recibe solo. Sin la 052, se manda como hoy y no se muestra el aviso.

## Revisión de L59 (sobre `3d921edec`)

Sin bloqueantes. Las rutas tocadas no tienen fallas de acceso, la excepción de O1 queda limitada a su ruta y K3 no lee los tipos del cuerpo.

**Se arreglan:**
- **K14:** faltaba la función de servidor para B. La hace prog-l40b.
- **ux63-a:** faltaba el freno en el servidor. Lo hace prog-l40a, o queda en manos de B.
- **K9:** con el código suelto se podía elegir un nombre pendiente y entrar como otra persona. prog-l40a.
- **K16:** sin precio, el pase no dejaba tipear un código del 100 %.
- **K12 con K10:** el cierre respeta la modalidad.
- **K11:** el 402 del diagnóstico decía un error genérico; ahora dice que el plan venció.
- **O3:** el cambio de fechas de una tarea individual va después de que la creación sale bien.
- **K7:** la línea de ayuda en la ficha del admin.

**Para revisar (límites conocidos, anotados):**
- **K1:** ~~dos pedidos en paralelo pueden pasar el tope de 2 simulacros por día~~. Cerrado el 30/12: el simulacro se reserva antes de generar, con un candado por cuenta (L62, `lib/autodidacta-server.l62d.test.ts`).
- **K2:** el diagnóstico se descuenta al responder la primera pregunta. Pedir varios sin responder no se frena (era así antes).
- **O3:** una tarea mandada al grupo con alguien afuera queda para una lista fija. Volver a mandarla «al grupo», aun después de ampliar el plan, da «ya está mandada».
