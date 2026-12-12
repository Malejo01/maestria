# LS466 · Sucio si falla el guardado, y qué pierde el alumno al salir

## 1. Tests de «si falla, sigue con cambios»

Sobre LS446/LS446b (ya mergeado en esta rama). Cada pantalla se monta junto a `AvisoDeCambiosSinGuardar` y un link de la app; se hace un clic en el link y se mira si pregunta (`tests/lib/salir-por-un-link.tsx` espera el turno en que el aviso decide).

| Pantalla | Archivo | Casos |
| --- | --- | --- |
| Ficha pedagógica | `components/docente/ficha-pedagogica.sucio-si-falla.test.tsx` | falla (500) → aviso; falla la red → aviso; guarda bien → sin aviso; mientras guarda → aviso |
| Corregir respuestas | `components/docente/correcciones.sucio-si-falla.test.tsx` | confirmar falla → aviso; confirma bien (la corrección sale de la lista) → sin aviso; sin tocar → sin aviso |
| Asistente de materia | `components/teacher-subject-wizard.sucio-si-falla.test.tsx` | rechazo del servidor → aviso; falla la red → aviso; mientras guarda → aviso; guarda bien (el padre cierra el asistente) → sin aviso |

Son 11 tests, todos verdes. No salieron rojos antes porque el arreglo ya estaba (LS446b): son los que faltaron para fijarlo. El asistente se prueba con un padre que cierra en `onOpenChange(false)`, como la pantalla real; sin eso el asistente queda abierto y sucio, que es correcto.

## 2. ¿Pierde algo el alumno al irse?

| Qué | Dónde vive lo escrito | Qué pasa al irse |
| --- | --- | --- |
| Respuesta corta o ensayo a medio escribir | Estado del motor (`answerState.selection`, `quiz-engine.tsx`); el borrador local (`useGuardarBorrador`, M1) se escribe cuando cambia `currentQuiz`, o sea con cada respuesta ya enviada, no con lo que se está tipeando | Recargar, cerrar la pestaña o el botón «atrás» pierden el texto de la pregunta en curso, sin aviso. Las preguntas ya respondidas sí se recuperan («seguir donde estaba») |
| Salir del cuestionario | `handleExit` | Ya pregunta («¿Salís del cuestionario? Se pierde lo que respondiste hasta ahora.»). Ese texto es inexacto para las tareas y cuestionarios con borrador (lo respondido se puede retomar), pero es el lado conservador |
| Links de la barra durante un cuestionario | `QuizOverlay` (z-40) tapa la barra de la app | No son alcanzables: no hay cómo salir por un link de la barra con el cuestionario abierto. El aviso de LS446 no haría falta ahí |
| Reporte de error (`FeedbackButton`) | Montado en `AppGuards`, por encima de las rutas: `description` es estado del botón | Cerrar el panel con la X o navegar por la app **no** borra lo escrito (solo se limpia al enviar bien). Se pierde al recargar o cerrar la pestaña |
| Encuesta de autodidacta (`components/autodidacta/encuesta.tsx`) | Estado local, comentario opcional | Se pierde al irse; es una encuesta corta y opcional |
| Otros textos largos del alumno | `short-answer-input`, `essay-input` (ya contados), `ingreso-con-email` (una línea) | Sin hallazgos nuevos |

## 3. Propuesta (no implementada: es una decisión visible)

1. **Respuesta corta y ensayo en un cuestionario: sí conviene proteger, pero no con el aviso de links.** Ahí los links de la barra no se alcanzan; lo que se pierde es por recarga, cierre de pestaña o «atrás». Dos opciones, de menor a mayor:
   - `beforeunload` mientras haya texto escrito y sin enviar en la pregunta actual (reutiliza `useCambiosSinGuardar(textoSinEnviar)`, que ya pone el `beforeunload` y registra el formulario; el aviso de links no se dispara porque no hay links visibles). Lo más barato y no cambia lo que ve el alumno salvo el diálogo del navegador al recargar.
   - Guardar el texto en curso en el borrador local (M1) además de las respuestas enviadas: se recupera al volver, sin preguntar nada. Es más cambio (el borrador hoy guarda `answers`) y toca la regla de qué es «lo respondido».
   Recomiendo la primera: es chica, no se ve salvo el caso que hoy pierde trabajo, y deja la segunda para si Mauro la quiere.
2. **Reporte de error:** no hace falta el aviso de links (sobrevive a la navegación). Sí podría sumarse `useCambiosSinGuardar(description.trim() !== '' && status !== 'sent')` por la recarga; es opcional.
3. **Encuesta del autodidacta:** sin cambios (corta y opcional).
4. **Texto de «Salir del cuestionario»:** decir lo que de verdad pasa según el caso (con borrador se puede retomar). Es un texto visible; lo decide Mauro.
