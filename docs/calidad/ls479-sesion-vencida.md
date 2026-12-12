# LS479 · La sesión vence a mitad de un formulario

Qué pasa en cada formulario largo cuando el guardado da 401 `sesion_vencida` (BJ lo devuelve en JSON y el marco muestra la franja «Tu sesión venció»). No se tocó la auth ni `proxy.ts`.

## Hallazgo común

- Ningún formulario recarga solo ante el 401: no hay `location.reload/assign` ni `router.refresh()` en los caminos de error (los `refresh` son después de un éxito). El texto escrito vive en estado del componente y no se borra en el `catch`.
- Lo que sí fallaba: el `fetch` global envuelto avisaba y devolvía el cuerpo tal cual, `{ error: 'sesion_vencida' }`. Más de 30 formularios leen `data.error` y lo pintan, así que algunos mostraban el código crudo (o, si `textoDelError` lo descartaba por no ser castellano, un genérico que no decía qué hacer).
- Corrección: el `fetch` envuelto (`lib/sesion-vencida.ts`) ahora devuelve el mismo 401 con `{ error: <texto que dice qué hacer>, codigo: 'sesion_vencida' }`. `pedirJson` y `esRespuestaDeSesionVencida` reconocen el `codigo` además del `error`. `textoDelError` nunca devuelve el código. Texto nuevo: `SESION_VENCIDA.sinGuardar` («Tu sesión venció, así que no se pudo guardar. Lo que escribiste sigue en pantalla: copialo antes de volver a entrar.»).

## Tabla por formulario

| Formulario | ¿El texto queda? | ¿Recarga sola? | ¿El aviso dice qué hacer? (antes → ahora) | ¿Se recupera al volver a entrar? |
|---|---|---|---|---|
| Asistente de materia (`teacher-subject-wizard.tsx`) | Sí: el diálogo no se cierra (solo en éxito) | No | Toast genérico «no se pudo guardar» → toast con el texto de sesión vencida, más la franja | No: lo escrito vive solo en la pantalla |
| Ficha pedagógica (`ficha-alumno.tsx`, `editor-preparacion.tsx`, `ficha-invitacion.tsx`) | Sí: el valor del campo es estado y el `catch` solo cambia el estado a `fallo` | No | Mensaje de fallo genérico, más la franja (ahora `ficha-invitacion` muestra el texto de sesión vencida en vez del código) | No |
| Correcciones con devolución (`correcciones.tsx`) | Sí: nota y devoluciones son estado de la tarjeta | No | «No se pudo confirmar» (no decía por qué) → el texto de sesión vencida, más la franja | No |
| Editor de preguntas / revisar cuestionario (`guardar-preguntas.ts`, `teacher-quiz-review.tsx`) | Sí: devuelve `{ ok: false, error }` y el borrador del editor queda | No | El `error` del servidor (era el código) → texto de sesión vencida | No |
| Ensayo del alumno al mandar (`quiz-engine.tsx` → `results-screen.tsx` → `lib/guardado-pendiente.ts`) | Sí, y además queda guardado en el dispositivo | No | Antes: el 401 se trataba como error definitivo, se BORRABA el pendiente y se mostraba «No se pudo guardar: sesion_vencida» → ahora estado propio `sesion-vencida`: el pendiente queda en `localStorage`, sin reintentos a ciegas, y se dice «Tu resultado quedó guardado en este dispositivo y se manda solo cuando vuelvas a entrar» | Sí: `reintentarTodos` lo vuelve a mandar al cargar cualquier pantalla del alumno con sesión nueva (mismo `clientAttemptId`, no duplica) |
| Reporte de error (`feedback-button.tsx`) | Sí: la descripción se borra solo en éxito | No | Genérico → texto de sesión vencida | No |

El caso grave era el resultado del alumno: con un 401 perdía el intento (se descartaba del almacén). Es el único cambio de comportamiento más allá del texto.

## Tests

- `tests/sesion-vencida-formularios.test.tsx` (nuevo): correcciones y reporte con 401 simulado (el texto sigue, avisa, no aparece el código); `textoDelError` no devuelve el código; el `fetch` envuelto devuelve el texto y el `codigo`; el resultado del alumno distingue el 401, queda en el almacén y se manda al volver a entrar; la pantalla de resultados lo dice.
- `lib/sesion-vencida.test.ts`: el contrato del `fetch` envuelto pasó de «respuesta intacta» a «mismo status, texto para personas y código estable».

## Para Mauro (decisión, no implementado)

Propuesta: guardar un borrador local de los formularios largos (asistente de materia, devoluciones de correcciones, editor de preguntas, reporte) en `localStorage` mientras se escribe, y ofrecerlo al volver a entrar («Tenés un borrador de hoy a las 10:12: Recuperarlo / Descartarlo»). Ya existe la pieza para el cuestionario (`lib/borrador-cuestionario.ts`). Costos: privacidad en dispositivos compartidos (habría que atarlo al id de la persona y vencerlo), y decidir qué campos entran. Hoy solo el resultado del alumno se recupera.

Textos nuevos para revisar: `SESION_VENCIDA.sinGuardar`, `GUARDADO_DEL_RESULTADO.sesionVencida`.

## Observación

`pedirJson` y el `fetch` envuelto disparan los dos el evento de aviso (ya pasaba antes); la franja es una sola, así que es inofensivo.
