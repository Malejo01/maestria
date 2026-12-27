# EQC12 · Lo que pasa cuando la docente cambia algo después de mandar la tarea (26/12)

Staging, :3400, docente de curso a 1280 y tres alumnos a 390 (Ana entregó, Bruno empezó, Carla no). Datos `eqc-u-`, borrados por id al final. Sin IA ni mails.

## Hallazgos, por daño

### 1 · Un «Hasta» que ya pasó cierra la tarea y la pantalla invita a compartirla (visto)
Tareas → Mandar de nuevo → «Hasta»: ayer → «Volver a mandar la tarea». Se acepta. Dice «La tarea ya está en el curso. Pasales el link para que entren» y arma el mensaje «Tenés tiempo hasta el viernes 25/12» (`u1`, `u6`). Los alumnos ven «Se cerró el 25/12». Un error de día deja afuera a todo el curso.
Probable: `components/share-quiz-dialog.tsx:286` (`yaCerro` solo mira la fecha que no se tocó); el POST de `assignments/route.ts` tampoco lo frena (deducido).
Propuesta: con un «Hasta» ya pasado, botón apagado y «Esa fecha ya pasó. Elegí una de ahora en adelante.» Esfuerzo chico.

### 2 · Corregir una pregunta deja dos tareas iguales, y la vieja invita a mandarla (visto hasta el diálogo)
Tareas → Más → Revisá y aprobá → Quitar la pregunta 2 → Guardar cambios → Guardar como copia. En Mis tareas quedan dos «Guía de fracciones»: una de 3 preguntas, «Mandada», y otra de 4 con «Mandar a mi curso» como botón principal (`u4`). Su diálogo no avisa que el curso ya la tiene.
Deducido: si la manda, el curso recibe una segunda tarea, con la pregunta que se había sacado.
Probable: `app/api/teacher/quizzes/[id]/route.ts:193-219` (la copia conserva el título).
Propuesta: al copiar, renombrar el original a «{título} (versión anterior)». Esfuerzo chico; revisar antes que nada muestre ese título al alumno.

### 3 · A quien había empezado se le borra lo respondido sin avisar, y las dos pantallas se contradicen (visto)
Bruno respondió 1 de 4 (su tarjeta: «1 de 4 respondidas», «Seguir la tarea»). La docente quita una pregunta. Bruno ve «Empezar tarea» y arranca en 1/3. La planilla de la docente sigue diciendo «Empezó (1 de 3)».
Probable: `components/alumno/tarjeta-de-tarea.tsx:66` (el borrador con otro total se descarta).
Propuesta: en la tarjeta, «Tu profe cambió la tarea: empezás de nuevo.» Esfuerzo chico. EQC ya cubrió el cambio con la tarea abierta; este es con la tarea cerrada en el celular.

### 4 · No hay dónde cambiar la fecha (visto)
La tarjeta del grupo ofrece «Cerrar tarea» y «Reabrir». Cerrar pone la fecha de ahora; reabrir la borra («quedó sin fecha límite», `u2`). Para correrla hay que ir a Tareas → Mandar de nuevo, otra sección y con nombre de envío. Ahí anda bien: trae la fecha y los intentos puestos, y quien había empezado sigue donde estaba.
Probable: `components/docente/grupo/tareas-del-grupo.tsx` (botones, cerca de la línea 425).
Propuesta: botón «Cambiar la fecha» en la tarjeta, con el PATCH que ya existe (`{ dueAt }`) y el mismo freno del hallazgo 1. Esfuerzo medio-chico.

### 5 · No se puede dar otro intento a un solo alumno (visto)
Fila de Ana: «Ver sus respuestas», «Ver su ficha», «Armarle una tarea». En su ficha, la tarea figura «Ya la tiene… Ya la hizo». Queda subir los intentos a todo el curso (Mandar de nuevo → 2) o duplicar la tarea para ella.
Deducido: al duplicar, la nota vieja sigue contando en su promedio.
Esfuerzo: medio, seguramente con migración. Para Mauro.

### 6 · La nota no se mueve al quitar una pregunta mal hecha (visto; es el comportamiento elegido)
El diálogo lo dice: «Las notas ya puestas no se mueven» (`u3`). Ana conserva el 6,7 con la pregunta quitada contada, y su tarjeta dice «3 preguntas». No hay forma de anularla.
Propuesta para decidir: «No contar esta pregunta», que recalcule. Esfuerzo medio. Para Mauro.

### 7 · Al alumno no le llega aviso del cambio (visto para la corrección)
Confirmada la respuesta larga, la docente lee «Ya la ve». Ana tiene la nota nueva en la tarjeta, pero en Avisos solo está «Tarea nueva».
Deducido: tampoco avisa el cambio de fecha ni la reapertura (el contador no cambió).
Para decidir; no hay propuesta chica que yo recomiende.

## Lo que anduvo bien
- Nota a mano de la respuesta larga: 6,7 → 7,5 en el grupo, la planilla, la ficha, el impreso, los dos CSV y la tarjeta de la alumna.
- Vencida: «Para hoy», tarjeta, planilla y Mis tareas coincidieron (2 sin entregar, «Se cerró el 25/12»).
- Reabrir «Compartir» de una tarea mandada: no molesta. «Volver a mandar la tarea» trae fechas e intentos puestos y muestra otra vez el link y el mensaje. No lo cuento como hallazgo.

## No probado
Docente particular, diagnósticos, respuestas cortas revisadas, corregir la clave (solo quitar), «Deshacer» del cierre, y un alumno que entrega justo mientras cambia la fecha.
