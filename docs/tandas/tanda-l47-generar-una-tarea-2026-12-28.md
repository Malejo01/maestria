# Tanda L47 · Generar una tarea (28/12)

Sale del recorrido de ux-ui como docente particular, a 390 y 1280, en claro y en oscuro. No se llamó a la IA: las respuestas de `/api/generate-quiz` y `regenerate-question` se simularon en el navegador, incluido el streaming. Las capturas están en `ux47/`, en el scratchpad. No hay migraciones y los textos van en Borrador L47.

**Lo que está bien:**
- el foco va a «Revisá y aprobá»;
- las preguntas aparecen de a una;
- si la generación se corta a la mitad, ofrece pedir las que faltan;
- el 503 ofrece ir al banco;
- el 500 deja reintentar;
- «Quitar» tiene Deshacer;
- guardar sin red avisa y después guarda;
- mandar entrega el link y el mensaje.

## Decisiones del consejo

| # | Qué | Prio. | Decisión |
|---|---|---|---|
| **C587** | El editor acepta una pregunta con el enunciado o la opción correcta vacíos, la guarda y se puede mandar al alumno | P1 | **Cliente** (`revisar-cuestionario.tsx`, y lo mismo en `teacher-quiz-review` si edita): no aplica si un campo queda vacío después de `trim`. Muestra el error junto al campo y le pone el foco: «Completá el enunciado.» / «Completá la opción {letra}.» **Server**: el PATCH y el POST de `/api/teacher/quizzes[/id]` responden 400 si una pregunta no está publicada, tiene el enunciado vacío o le falta la opción o la respuesta correcta. Un borrador sí se puede guardar incompleto. |
| **C588** | Con 429, la pantalla dice «Se cortó la conexión con la IA. Tocá Reintentar» | P1 | Si el server manda un mensaje, se muestra ese. Con 429 no se ofrece Reintentar hasta que pase el plazo. El genérico queda solo para la falla de red: «Revisá tu conexión y tocá Reintentar.» |
| **C589** | Si la docente navega dentro de la app mientras genera, pierde todo sin aviso | P2 | Antes de navegar, se pide confirmación: «Se están armando tus preguntas. Si salís, se cortan.», con «Seguir acá» y «Salir igual». Cubre los enlaces de la app, además del `beforeunload` que ya está. |
| **C590** | «Editar» abre con el foco en «Aplicar cambios» y el enunciado queda fuera de la pantalla a 390 | P2 | El foco va al enunciado. |
| **C591** | El foco cae en `body` al reintentar con éxito, durante «Rehacer» o si falla, y si falla «Listo: guardar» | P2 | Al reintentar con éxito, va al H2 «Revisá y aprobá». En Rehacer y Guardar se usa `aria-disabled` en vez de `disabled`, o el foco vuelve al botón. |
| **C592** | Después de un error y «Volver», el enfoque vuelve a «Teoría y ejercicios» | P2 | Se conserva el enfoque que había elegido, igual que los temas, la cantidad y el formato. |
| **C593** | Detalles | P3 | Los radios y campos del editor pasan a 44 px de alto. El texto de los esqueletos pasa a un token con contraste de 4,5:1. Se agregan landmarks en la revisión y en `#detalle-probar` (axe «region»). |

**Queda para revisar:**
- «Suele tardar menos de un minuto.»: primero hay que medirlo;
- el selector de dificultad, que hoy no existe y siempre manda «intermedio», es de producto;
- el diálogo del 402, que no se evaluó.

**Aceptación:**
- cada ítem tiene un test que falla antes del cambio;
- C587 tiene un test de la ruta con una pregunta vacía, que da 400;
- C587 y C588 tienen un e2e en `e2e/l47-generar.spec.ts` que intercepta la IA con `page.route`, sin IA real;
- `tsc`, las áreas y `tests/` en verde.
