# Tanda L58 · «Me preparo solo» de punta a punta (29/12)

Sale de ux62 sobre `0a04d0451`. Una cuenta nueva llega por el link de un programa con banco (Análisis Matemático I del Instituto Demo), se prepara sola, hace el diagnóstico, practica y vuelve al día siguiente. Sin IA real: la corrección escrita y el simulacro se cortaron en el navegador. Todo es del equipo A. Cada ítem lleva test (primero en rojo, después en verde) en un archivo propio `*.l58x.test.ts(x)`.

| Ítem | Qué | Dónde | Criterio de aceptación | Quién |
|---|---|---|---|---|
| C687 (alta) | La pestaña «Practicar» no sabe de la materia. A quien se prepara solo le pregunta el nivel y le pide subir el programa | `lib/navegacion.ts:64` | Si la persona tiene materias de «Me preparo solo», «Practicar» lleva a `/autodidacta` (la lista, o la materia si hay una sola). Sin materias propias, igual que hoy. La alumna de un aula sin materias propias no cambia. Va avisado a B por `para-equipo-b.md`, porque la barra es compartida | prog-l40a |
| C688 (alta) | Quien llega por el link de un programa vuelve de Google y lee «Subí el programa de tu materia…», cuando el temario ya está cargado | `lib/textos.ts:4542`, `components/entrada/bienvenida.tsx:447` | Si se llega con un programa, «Ya tenés el temario: poné la fecha y hacé el diagnóstico.» | prog-l40c |
| C690 | «Empezar con el diagnóstico» no lo empieza: deja en la materia con otro botón | `lib/textos.ts:3941` y su pantalla | El botón crea la materia y abre el diagnóstico. Si eso no se puede sin otro paso, que diga «Crear mi materia» | prog-l40b |
| C691 | Si ya entraste con Google, no terminaste la bienvenida y abrís un link de programa, terminás en `/autodidacta` vacío | `app/(publica)/preparar/entrar-con-google.tsx:27` | El programa del link se recuerda también con sesión iniciada, y al terminar la bienvenida se llega a esa materia | prog-l40a |
| C692 | Sin link, «No tengo profe: me preparo solo» aparece recién en el paso 2 de 3, como enlace, después de «Acá hacés las tareas que te manda tu profe» | `lib/textos.ts:3326` y la bienvenida | «Me preparo solo» se ofrece en el primer paso del alumno, al mismo nivel que «Tengo un código» | prog-l40c |
| C693 | Sin cupo, el plan sigue listando tareas diarias que no se pueden practicar | el plan de la materia | Sin cupo, las tareas del día no ofrecen «Practicar» y remiten al aviso de cupo. Sin texto comercial nuevo: se reusa el aviso que ya existe | prog-l40b |
| C694 | Con solo el diagnóstico hecho, la lista dice «Practicaste 8 de 9 temas · Última práctica: hoy» | `lib/autodidacta-lista.ts:85` | El diagnóstico no cuenta como práctica: «Hiciste el diagnóstico» hasta la primera práctica | prog-l40d |
| C695 | Con una materia ya creada, la lista sigue encabezada por «Subí el programa o escribí los temas…» | la lista de `/autodidacta` | Con materias, el encabezado invita a seguir; el «Subí el programa» queda en «Agregar otra materia» | prog-l40c |
| C696 | Una pregunta incoherente en el banco de Análisis (Dominio e imagen, numérica sobre √(x²−5x+6)) | banco del programa (staging) | Se retira en staging con `retirada_motivo`, con el script de retiros que ya existe (en seco y después `--aplicar`). En producción, la busca Claude por su texto, con solo lectura, y si está la suma al archivo de retiros | prog-l40d |

**Textos:** los de C688, C690, C692, C694 y C695 no son comerciales ni de privacidad, así que los aprueba el consejo. Van marcados «Aprobado por el consejo (L58)».

**Para Mauro:**
- **Las preguntas escritas del banco gastan IA:** el diagnóstico y la práctica de «Me preparo solo» traen preguntas de respuesta escrita, que se corrigen con IA al tocar «Verificar», y no se pueden saltear. Va con la decisión pendiente sobre la respuesta corta en la práctica sin pase.
- **El simulacro durante el piloto:** cada botón (10, 20 o 40 preguntas) genera con IA al primer toque, sin confirmar y sin tope (`app/(app)/autodidacta/[id]/page.tsx:973-974`).
- **El cupo gratis:** el texto dice «el diagnóstico y 2 prácticas», pero el código permite 2 diagnósticos (`lib/autodidacta.ts:331`). ¿Cuál vale?
- **«Sacar el pase» sin precio:** termina en «Ese plan todavía no tiene precio cargado». Puede ser la configuración de staging; hay que verificarlo en producción.
