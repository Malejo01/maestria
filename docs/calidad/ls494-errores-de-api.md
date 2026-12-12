# LS494 · Los textos de error de la API, en `lib/textos.ts`

## Qué se hizo

- **341 literales** `error: '…'` con espacios, repartidos en **112 archivos** de `app/api` (282 textos distintos), pasaron a `ERRORES_API.<clave>` en `lib/textos.ts` con **la misma redacción**, sin cambiar status ni lógica. 280 son claves nuevas (bloque «LS494» al final de `ERRORES_API`); 2 ya existían y se reusaron. También los literales dentro de un condicional (`error: a ? 'x' : 'y'`) o un `||`.
- **Códigos de máquina** (`no_disponible`, `email_invalido`, `limite`, `no_se_pudo_enviar`, `ya_integra`, `invalida`…): no se tocaron. Se reconocen por forma: minúsculas, dígitos y `_`, sin espacios.
- Los tests de `app/api` que comparaban con el literal pasan a comparar con la clave (7 archivos).
- Los nombres de las claves salen de las primeras palabras del texto (`noSePudoGuardar`, `faltaElTitulo`…): cámbienlos si prefieren otros.

## Guardia

- Nueva: `tests/errores-de-api-en-textos.test.ts` (con el compilador de TypeScript, en todo `app/api`): ningún `error:` lleva un literal con espacios, tampoco en las ramas de un condicional o un `||`. Pasan códigos de máquina, constantes y propiedades. Lista `EXCEPCIONES` con motivo, que solo se achica (y falla si sobra una).
- Excepciones (4 plantillas con un dato adentro; pasarlas a una función de textos cambia la forma de `ERRORES_API`, que los otros chequeos recorren como cadenas):
  - `teacher/alumnos/[userId]` («Hasta N caracteres.»);
  - `teacher/classrooms` y `teacher/classrooms/[id]` («El nombre del aula puede tener hasta N caracteres.»: dice «aula», no «grupo»);
  - `teacher/quizzes/[id]/regenerate-question` («La pregunta N no existe en este cuestionario»: dice «cuestionario», no «tarea»).
- Ajustada: `tests/errores-de-la-api.test.ts` (LS408/LS417/LS430) mira ahora también los textos que las rutas toman de `ERRORES_API.*`, con las mismas excepciones por ruta que antes (admin, cron, diagnostic-report, y las del vocabulario). Las constantes que solo usan rutas exentas pueden nombrar migraciones o decir «No encontrado».
- Un texto que antes se escapaba porque estaba en un condicional y el regex no lo veía: «No se pudo generar este cuestionario» (`teacher/diagnosticos/[id]/cuestionarios`, pasivo y con «cuestionario», que ahí es excepción). Queda en `REDACCION_PENDIENTE` del test, sin cambiar el texto.

## Para Mauro: textos con detalles técnicos o poco claros (misma redacción, propuesta aparte)

Casi todos están en rutas de **admin** y `diagnostic-report` (para el equipo, no para alumnos ni docentes); no hay apuro.

| Clave | Texto de hoy | Propuesta para personas |
|---|---|---|
| `faltaCorrerLaMigracion037` / `038` / `072` | Falta correr la migración 0NN. | «Esta función todavía no está lista. Avisanos y la dejamos andando.» (el número va al registro, no a la pantalla) |
| `noEncontrado` (16 usos, admin y diagnostic-report) | No encontrado | Se deja así a propósito en admin: imita una ruta que no existe. |
| `pedidoInvalido` | Pedido inválido | «No pudimos entender el pedido. Recargá la pantalla y probá de nuevo.» (ya existe `pedidoIlegible`) |
| `idInvalido`, `estadoInvalido` | Id inválido · Estado inválido | «No encontramos eso. Recargá la pantalla.» |
| `noSePudoGuardar`, `noSePudoCambiarElEstado`, `noSePudoAcreditar`, `noSePudoCrearElCodigo`, `noSePudoLeerElUso`, `noSePudieronLeerLos…` (códigos, opiniones, reportes), `noSePudoArmarElAviso`, `noSePudieronMandarLosMails`, `noSePudoHacerElRespaldo`, `noSePudoArmarElReporte` | pasivo «No se pudo…» | forma «No pudimos…. Probá de nuevo en un momento.», como el resto de la app |
| `noSePudoGenerarEsteCuestionario` | No se pudo generar este cuestionario | «No pudimos generar esta tarea. Probá de nuevo en un momento.» (en el diagnóstico «cuestionario» es lo que se arma: a decidir) |
| las 4 plantillas de arriba | «aula», «cuestionario» | grupo / tarea |

Otras con «Falta…» sin decir qué hacer (`faltaLaPregunta`, `faltaLaRespuesta`, `faltaLaTarea`, `faltaElTitulo`, `faltaLaMateria`…): mensajes de validación que una pantalla bien armada no debería dejar llegar; no son técnicos.

## Verificación

`--maxWorkers=2`: `app/api` 154 archivos y 1475 tests, `tests/` 159 archivos y 2202 tests (5 archivos skipped), `lib/` 457 archivos y 5446 tests, todos en verde. tsc limpio (salvo `.next/types/validator.ts`, generado) y eslint sin salida. Sin migraciones ni variables.
