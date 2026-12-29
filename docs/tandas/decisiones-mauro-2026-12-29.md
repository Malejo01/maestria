# Decisiones de Mauro · 29/12, 14:00

Uso del plan: 61 % de la semana el día 5 de 7, con la renovación el jueves a las 18:00. Los dos equipos siguen.

## «Me preparo solo» y lo gratis
| # | Decisión | Equipo |
|---|---|---|
| **K1** | **Simulacro:** confirmación antes de generar («¿Armamos un simulacro de N preguntas?») y tope de **2 simulacros por día** durante el piloto. | A |
| **K2** | **Cupo gratis: 1 diagnóstico + 2 prácticas,** como dice el texto. Se corrige el código. | A |
| **K3** | **La práctica sin pase va sin respuesta corta:** opción múltiple, verdadero/falso y numéricas. Con pase, todos los tipos. | A |
| **K4** | **Lo que se practicó como invitado ese día cuenta en el cupo** de la cuenta que se crea. | A |

## Coordinación del instituto
| # | Decisión | Equipo |
|---|---|---|
| **K5** | **Se aprueban los tres textos de privacidad de la coordinación:** el del link de coordinación («Vas a poder invitar y quitar docentes y ver los totales del instituto, sin nombres de alumnos ni sus respuestas.»), el de la invitación («De los cursos con link ve solo totales, sin nombres de alumnos.») y el del encabezado («Los grupos y los cursos con link de tus docentes, en conjunto. Solo totales: nunca nombres de alumnos ni sus respuestas.»). Salen de Borrador. | A |
| **K6** | **Los totales del instituto aparecen desde 3 cursos.** Con menos: «Todavía no hay suficientes cursos para mostrar totales». | A |
| **K7** | **A coordinación se pasa solo con el link de coordinación.** Si hubo un error, se quita a la persona del instituto y se le manda el link correcto. No se suma otra salida. | A |
| **K8** | **Los totales de un curso cerrado se conservan,** marcados «cerrado», para el informe del piloto. | A |
| **K9** | **Frenar a los alumnos particulares en el curso del instituto:** con el código del grupo del curso del instituto entra solo quien viene por el link o la invitación del instituto. | A |

## Planes y pagos
| # | Decisión | Equipo |
|---|---|---|
| **K10** | **El plan vencido vence igual con un solo grupo:** el gratis de 35 es solo para el curso del instituto. | A |
| **K11** | **Con el plan vencido no se puede mandar una tarea ya guardada.** Se puede ver y exportar. | A |
| **K12** | **Cerrar un curso cuando el plan no alcanza:** el diálogo dice cuántos alumnos quedan fuera del cupo y que no van a recibir tareas nuevas hasta que amplíe el plan. | A |
| **K13** | **Moodle queda cerrado en el gratis** en los tres lugares que faltan, igual que en «Mis tareas». | A |
| **K14** | **Una sección «Tu plan» en Mi cuenta,** con el plan, el vencimiento y si hay un pago pendiente. La hace B porque Mi cuenta es suya, con los datos de A. Los textos van a Borrador. | B, con A |
| **K15** | **Pago pendiente:** «Tu pago está en revisión. Si en 5 días no se acredita, escribinos y lo resolvemos.» (a Borrador). | A |
| **K16** | **Sin precio cargado:** «Este plan todavía no está a la venta. Escribinos y te lo habilitamos.», sin el campo de código (a Borrador). Los precios de los pases **sí están cargados en Production** (10000 / 18000 / 25000): lo de staging es solo staging. | A |

## Generar, portal y programas
| # | Decisión | Equipo |
|---|---|---|
| **K17** | **Selector de dificultad al generar:** básica, intermedia o avanzada. Por defecto, intermedia. | A |
| **K18** | **Explicar el «bloque»** en el aviso de cupo, por ejemplo «Con 1 bloque (10 preguntas más este mes) generás sin ese tope» o el texto que proponga A (a Borrador). | A |
| **K19** | **Se aprueba la portada del portal:** «Elegí tu materia y respondé preguntas de su programa, con la explicación de cada una. No hace falta cuenta.» | A |
| **K20** | **«Cargar a mano» un programa:** el editor vacío, sin IA. Es un cambio grande: va después de lo demás. | A |
| **K21** | **Mirar el banco de producción con consultas de solo lectura** (agregados por materia y tipo) y dejar en «Para Mauro» qué materias no alcanzan para una demo de 5, 10 y 20 preguntas. Lo arma Claude con lotes, con el OK de Mauro. | A |

## Orden de publicación (29/12)
1. **#602 (A).** Va primera.
2. **B pone al día la #601:** choca en `components/teacher-quiz-review.tsx`.
3. **#601 (B).** Después del deploy, Claude corre la **087**: primero staging, después producción.
