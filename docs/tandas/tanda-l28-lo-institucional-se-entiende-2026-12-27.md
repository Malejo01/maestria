# Tanda L28 · Lo institucional se entiende: adónde va la tarea, la directora llega a su coordinación, qué se cuenta (27/12)

Sale del recorrido de ux-ui por lo institucional (coordinación, docente del instituto y alumna que entra por el link), en :3100 a 390 y 1280 px. Las capturas quedaron fuera del repo, en el scratchpad (`l28-ux/`).
- **Rama:** `loop10/pre`.
- **Sin migraciones y sin IA.**
- **Textos nuevos o cambiados:** en Borrador (L28).
- **Confirmado con datos:** la nota 22 de B (la dueña no cuenta como alumna).

## Decisiones del consejo

### C447 · La tarea armada desde un curso del instituto dice adónde va
- **Qué pasa hoy:** el diálogo «Mandar la tarea» dice «Va para tu curso de {materia}» y, al abrirse, ya crea un grupo nuevo con otro link. Las alumnas del curso del instituto no la reciben (C347, para Mauro).
- **Qué cambia:**
  - Para una materia con curso del instituto, el diálogo lo dice: la tarea no llega a ese curso, se puede exportar a Moodle o mandar a un grupo aparte, con otro link.
  - El grupo nuevo se crea recién cuando la docente confirma.
  - Debajo de «Armar una tarea con estos temas» del seguimiento, una nota corta: «No les llega sola a las alumnas del curso.».
- **Por qué:** hoy la docente cree que mandó la tarea a sus alumnas y no les llega nada. Esto no decide C347: solo dice la verdad mientras tanto.

### C448 · La coordinación, a un toque desde «Hoy»
- **Qué cambia:** quien es coordinación ve en «Hoy», antes de «Cursos del instituto», una tarjeta «Coordinación de tu instituto» que lleva a `/teacher/institucion`.
- **Por qué:** hoy solo se llega desde Mi cuenta.

### C449 · El «Hoy» de la docente del instituto
- **Qué cambia:** si la docente ya tiene un curso del instituto, la guía «Tus primeros pasos» se pliega y la tarjeta del instituto queda como principal.
- **Por qué:** hoy la guía genérica le pide crear un curso que ya tiene.

### C450 · Qué cuenta la coordinación
- **Qué cambia:**
  - El estado vacío pasa a decir «Acá se cuentan los grupos donde tus docentes mandan tareas. Los cursos con link del programa todavía no aparecen.».
  - El título queda «Grupos de la institución».
- **Por qué:** el texto de hoy promete que van a aparecer cursos que no aparecen.
- **Qué no se dice:** nada sobre quién ve qué. Eso es de privacidad y lo decide Mauro.

### C451 · Quien abre el link del curso sin sesión sabe adónde entra
- **Qué cambia:**
  - El título nombra el curso y la materia, sin el nombre de la docente. Mostrarlo a quien tenga el link sin cuenta queda para Mauro.
  - El detalle dice «Entrá con Google para sumarte. Tu docente ve tu avance solo si después vos querés.», coherente con C42.

### C452 · La primera vez de la directora
- **Sin otros docentes:**
  - «Invitar a un docente» va arriba, con «Empezá por invitar a tus docentes.»;
  - «Temas que más cuestan» no se muestra.
- **Al generar un link de invitación:** la lista «Invitaciones sin usar» se actualiza sola.

### C453 · Lo que se puede deshacer sin querer
- **«Nuevo link» con el link vigente:** pide confirmación con `ConfirmarAccion`: «¿Armar un link nuevo? El que ya pasaste deja de servir. No saca a nadie que ya se sumó.».
- **Al cancelar «Quitar»:** el foco vuelve al botón. Solo se desvía si de verdad se quitó.
- **El banco:** el texto de cuántas preguntas tiene suma «sin contar las que ya usaste».

## Ítems

### L28-a · La tarea del curso del instituto y el banco (C447 y el texto del banco de C453)
- **Archivos:**
  - `components/share-quiz-dialog.tsx` y sus tests;
  - lo que crea el grupo (`POST /api/teacher/onboarding/grupo` y quien lo llama desde el diálogo);
  - el componente del seguimiento con «Armar una tarea con estos temas» (buscalo en `components/institucion/`) y su test;
  - el componente o texto del banco «tiene N para estos temas»;
  - `lib/textos.ts`, solo esos textos.
- **Aceptación:**
  - Abrir el diálogo no hace ningún `POST`. El grupo se crea al confirmar «Mandar».
  - Con una materia de curso del instituto (`cursos_institucion` de esa materia o de ese programa), el diálogo dice que no llega a ese curso y ofrece las dos salidas.
  - Sin curso del instituto, el diálogo queda como hoy.
  - En el seguimiento, la nota aparece bajo el botón de Armar.
  - El texto del banco suma «sin contar las que ya usaste» solo si hay usadas.
- **Verificación:** `npx vitest run components/share-quiz-dialog components/institucion app/api/teacher/onboarding tests/textos-sin-uso.test.ts tests/voseo.test.ts tests/sistema-de-diseno.test.ts --maxWorkers=1`, más `tsc`.

### L28-b · «Hoy» para coordinación y para la docente del instituto (C448 y C449)
- **Archivos:**
  - `app/(app)/teacher/page.tsx` y su test;
  - `components/docente/panel-del-docente.tsx` y sus tests;
  - `lib/textos.ts`, solo esos textos.
- **Aceptación:**
  - Con `puedeVerLaCoordinacion(rol)`, la tarjeta «Coordinación de tu instituto» aparece antes de «Cursos del instituto», con el mismo estilo, `min-h-11` y destino `/teacher/institucion`.
  - Sin ese rol, no aparece.
  - Con al menos un curso del instituto, la guía de primeros pasos va plegada (un `details` o el patrón que ya use el panel) y la tarjeta del instituto va primera.
  - Sin cursos del instituto, todo queda igual.
- **Verificación:** `npx vitest run "app/(app)/teacher/page" components/docente/panel-del-docente tests/textos-sin-uso.test.ts tests/voseo.test.ts tests/sistema-de-diseno.test.ts tests/region-vacia-ultimo-hijo.test.ts --maxWorkers=1`, más `tsc`.

### L28-c · La coordinación, el link del curso y los diálogos (C450 a C453)
- **Archivos:**
  - `app/(app)/teacher/institucion/page.tsx` y su test;
  - `components/institucion/*` (invitar, gestión, `cursos-docente`, `quitar-alumno`) y sus tests;
  - `components/portal/sumarse-al-curso.tsx` y su test;
  - `lib/textos.ts`, solo esos textos.
- **Aceptación:**
  - Coordinación: el estado vacío y el título dicen lo de C450.
  - El link del curso sin sesión: el h1 nombra el curso y la materia, sin la docente, y el detalle dice lo de C451.
  - La primera vez de la directora: sin otros docentes, «Invitar» va primero y temas no se muestra.
  - «Generar link» refresca la lista con `router.refresh()`.
  - «Nuevo link», con el link vigente, pasa por `ConfirmarAccion`. Con el link vencido, no pregunta.
  - Cancelar «Quitar» devuelve el foco al botón.
- **Verificación:** `npx vitest run "app/(app)/teacher/institucion" components/institucion components/portal/sumarse-al-curso tests/textos-sin-uso.test.ts tests/voseo.test.ts tests/sistema-de-diseno.test.ts --maxWorkers=1`, más `tsc`.

## Para Mauro
- **C347 sigue abierta:** que las tareas lleguen a las alumnas del curso del instituto. L28 solo lo dice en pantalla.
- **C450:** la coordinación no dice nada sobre quién ve qué de los cursos con link. ¿Querés que lo diga, y con qué texto?
- **C451:** ¿mostrar el nombre de la docente a quien abre el link del curso sin cuenta?
- **Textos en Borrador (L28).**
