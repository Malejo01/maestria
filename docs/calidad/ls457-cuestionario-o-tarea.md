# LS457 · «Cuestionario» o «tarea» en lo que ve la docente

Regla (la de LS430): lo que la docente **guarda, abre, borra, importa, revisa o manda** se llama **tarea**. Siguen diciendo «cuestionario» **generar** (el botón, el paso, la revisión mientras se arma, la cuota de generación) y los **diagnósticos**. Los textos del alumno y los errores de la API no se tocan acá (los de la API los cubre LS430).

Éxito y error de un mismo flujo cambiaron juntos: guardar, borrar, abrir, importar, borrador.

## Textos que cambiaron

| Dónde | Antes | Ahora |
|---|---|---|
| `components/teacher-quiz-review.tsx` toast al guardar | Cuestionario guardado | Tarea guardada |
| `ERRORES.guardarCuestionario.titulo` (su error) | No pudimos guardar el cuestionario | No pudimos guardar la tarea |
| `ERRORES.borrarCuestionario.titulo` | No pudimos borrar el cuestionario | No pudimos borrar la tarea |
| `ERRORES.yaNoEstaba.cuestionario` (borrar algo que ya no está) | Ese cuestionario ya no estaba | Esa tarea ya no estaba |
| `REVISAR_CUESTIONARIO.tituloGuardado` | Tu cuestionario está guardado | Tu tarea está guardada |
| `REVISAR_CUESTIONARIO.sinBorrador` | Se guardó como cuestionario listo: … | Se guardó como tarea lista: … |
| `BORRADOR.noSePuede` | Este cuestionario todavía es un borrador. Revisalo … antes de asignarlo, compartirlo o duplicarlo. | Esta tarea todavía es un borrador. Revisala … antes de asignarla, compartirla o duplicarla. |
| `BORRADOR.noSePudoSaber` | …si el cuestionario está listo… | …si la tarea está lista… |
| `CONFIRMAR.quitarPregunta.detalle` | Sale de este cuestionario cuando guardes los cambios… | Sale de esta tarea cuando guardes los cambios… |
| `teacher-quiz-review.tsx`, botón de quitar pregunta | Quitar esta pregunta del cuestionario | Quitar esta pregunta de la tarea |
| `teacher-quiz-review.tsx`, aviso de conflicto | Este cuestionario ya fue rendido … ya lo rindieron | Esta tarea ya fue rendida … ya la rindieron |
| `ACCIONES_DE_CUESTIONARIO.noSeAbrio` | No se pudo abrir el cuestionario | No se pudo abrir la tarea |
| `BUZON.revisar` | Revisar y editar el cuestionario | Revisar y editar la tarea |
| `AVISOS_DOCENTE.reportesDetalle` | En un cuestionario tuyo | En una tarea tuya |
| `IMPORTAR_MOODLE.detalle` / `.noDisponible` | …a un cuestionario nuevo / …como cuestionario nuevo | …a una tarea nueva / …como tarea nueva |
| `IMPORTAR_MOODLE.tituloDelCuestionario` | Nombre del cuestionario | Nombre de la tarea |
| `IMPORTAR_MOODLE.destino.cuestionario` | A un cuestionario nuevo | A una tarea nueva |
| `PRIMEROS_PASOS` (mandar al grupo y a un alumno, y ver la ficha) | Elegí el cuestionario que aprobaste y mandalo…; mandarle el cuestionario a tu grupo / alumno; armar y guardar un cuestionario (paso 3); cuando un alumno resuelva el cuestionario; armá más cuestionarios | la tarea que aprobaste y mandala…; mandarle la tarea…; armar y guardar una tarea; resuelva la tarea; armá más tareas |
| `lib/como-hago.ts` (globo del paso de mandar) | Tocá este botón para mandarle el cuestionario a tu grupo. | …mandarle la tarea a tu grupo. |

Tests y e2e que repetían esas frases se actualizaron: `components/docente/revisar-cuestionario.test.tsx`, `components/docente/revision-en-vivo.test.tsx`, `lib/avisos-docente.test.ts`, `e2e/importar-moodle.spec.ts` (la etiqueta «Nombre de la tarea»).

## Textos que siguen diciendo «cuestionario» (con el motivo)

| Dónde | Motivo |
|---|---|
| `PRIMEROS_PASOS.pasos.cuestionario` | Es el paso de generar y nombra «Generar cuestionario» |
| `WIZARD_TEMARIO.comoDas` | Cuenta cómo MaestrIA arma los cuestionarios |
| `PLAN.limite.tituloCuestionarios` / `detalleCuestionarios`, `PLAN.vencimiento.noPuede`, `PRECIOS.aulaCursoDetalle`, `DISTINTIVO_DEL_PLAN`, `REPARTO` | Cuota de generación («Generaste 3 de 10 cuestionarios») |
| `MIS_MATERIAS.crearCuestionario`, `AREA_DE_LA_MATERIA.modoMixto`, `PROGRAMA_PENDIENTE.bloqueo.generar`, `MODO_Y_CANTIDAD`, `ERRORES.armarCuestionario`, `GENERACION_FALLO`, `AVISOS_EN_VIVO.loteCaido`, `ARMAR_TAREA.pasoTemas` | Generar |
| `REVISAR_CUESTIONARIO.titulo`, `.tituloParcial`, `.armandoTodo`, `.sinTemas` | La pantalla «Revisá tu cuestionario» mientras se genera |
| `MAILS_DOCENTE` | Cita lo que dice esa pantalla |
| `DIAGNOSTICO` | LS430: los diagnósticos siguen diciendo «cuestionario» |
| `ATAJOS`, `AVISOS_ALUMNO`, `RACHA`, `MI_PROGRESO`, `CUESTIONARIO_EMPEZADO`, `CUESTIONARIO_ACCESIBLE`, `PISTA`, `AUTODIDACTA`, `CARGANDO` | Lo ve el alumno o es la pantalla de resolver |
| `REGIONES.intentosDelAlumno`, `components/classroom-student-dialog.tsx` («Cuestionarios resueltos») | Son los intentos del alumno e incluyen práctica, que no es una tarea |
| `components/docente/mis-materias.tsx` («armar el cuestionario») | Llega desde «Crear cuestionario»: es generar |
| `TOPES_DOCENTE_TEXTOS.preguntas` | El tope se muestra al generar y al guardar; LS448 toca esa misma línea, se decide al integrar |
| `ERRORES_API` y los mensajes de `app/api/teacher/quizzes/**` | Los cubre LS430 (en el lote 80 ya dicen «tarea») |

## Guardia

`tests/vocabulario-tarea.test.ts` (5 tests): recorre todos los textos de `lib/textos.ts` (strings y lo que devuelven las funciones) y los textos escritos a mano en `components/docente/**`, `teacher-quiz-review.tsx` y `classroom-student-dialog.tsx`; falla si aparece «cuestionario» fuera de `EXCEPCIONES_DE_TEXTOS` o `EXCEPCIONES_DE_COMPONENTES` (cada una con su motivo). Las excepciones de componentes tienen que seguir apareciendo, y las de textos tienen que existir. Probado en rojo cambiando de vuelta «Tu tarea está guardada» y el toast: falló nombrándolos.

Límites: es por texto, no mira lo que el servidor devuelve a mano (`app/api/**`, LS430), ni el contenido de `content/` (ayuda y novedades), ni `lib/ayuda.ts`.
