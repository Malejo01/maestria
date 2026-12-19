# BV0 · Portal del instituto: cómo practica un invitado un programa compartido

Fecha: 19/12/2026. Loop del 19/12 ([encargo](../tandas/loop-2026-12-19.md), BV). Decide: el lead, con el consejo (ver «Decisiones del consejo» en [el informe](../informes/loop-2026-12-19.md)). Mauro puede dar vuelta cualquier punto.

## Contexto

La demo del lunes 21/12 pide que alguien abra `/i/<slug>` **sin cuenta**, ponga su nombre, recorra carreras → años → materias del instituto y practique **el programa entero, una unidad o un tema, con cuestionario o TP**, como un alumno de «Me preparo solo», sin pase ni cobro.

Lo que ya hay y está probado:

- **Invitados:** una fila en `users` con `is_guest = true` y una cookie firmada (`lib/guest-session.ts`); `getViewer()` los resuelve igual que a una cuenta. Hoy solo nacen al unirse a un grupo (`/api/classrooms/join`). El traspaso a una cuenta (`/api/student/guest/claim`) mueve intentos, confusiones, grupos y uso de IA.
- **«Me preparo solo»** (`/autodidacta/[id]`): una materia personal es una fila de `teacher_programs` con `personal = TRUE` y `user_id` del alumno. Esa pantalla ya tiene «Práctica de hoy», «Practicá lo que quieras» (todo, una o varias unidades, un tema; 5, 10 o 20 preguntas; cuestionario o TP con cuatro tipos), «Practicar este tema», el progreso por unidad y tema, y los mensajes de progreso. Genera por `/api/generate-quiz` con `teacherProgramId` y el TP por `/api/autodidacta/[id]/trabajo-practico`.
- **Programas compartidos** (071, BR): `crearMateriaDelPrograma()` copia el temario de un programa publicado a una materia personal, sin IA, idempotente (073).
- **Hoy los invitados no entran a nada de eso:** el proxy rebota `/autodidacta` sin sesión de NextAuth, todas las rutas de `/api/autodidacta` responden 401 al invitado, `generate-quiz` le da 403 con una materia personal y su tope `autodidacta` es 0.

## Opciones

| | Qué es | Reusa | Falta |
|---|---|---|---|
| **(a)** Materia personal del invitado | Al tocar «Practicar», el invitado recibe la copia del programa como materia personal suya (la misma de BR2) y practica en `/autodidacta/[id]` | Toda la pantalla de «Me preparo solo»: práctica a medida, TP, progreso por tema, verificador, mensajes | Abrir `/autodidacta` y `/api/autodidacta` al invitado **solo con materias del portal**; acceso sin pase para esas materias; tope `autodidacta` del invitado; pasar las materias al traspaso a cuenta |
| **(b)** Grupo del instituto por programa | Un `teacher_programs` del admin con su grupo; el invitado se une solo al entrar y practica como en `/aula` | Grupos, invitados, práctica del grupo, reportes del docente | **No hay TP ni «Practicá lo que quieras» en el grupo**; una fila de grupo por programa que Mauro tendría que crear; mezcla la demo con los cupos y planes del docente (el admin como dueño de grupos) |
| **(c)** Practicar sin guardar nada | Generar sin materia (como `/probar`) | — | Sin progreso por tema, sin TP, sin «Mi progreso»: no cumple lo que pide la demo |

## Decisión: (a)

Es la que más código probado reusa para lo que se va a mostrar (la pantalla entera de «Me preparo solo», que ya pasó los recorridos de Agus con IA real) y la que no toca grupos, cupos ni planes. Lo nuevo es acotado: una portada, una entrada con el nombre y una marca de «materia del portal» que se calcula, no se guarda.

### Cómo queda

1. **Datos (migración 074, aditiva, solo staging):**
   - `instituciones`: `slug TEXT` (único cuando no es nulo), `descripcion TEXT NOT NULL DEFAULT ''`, `portal_activo BOOLEAN NOT NULL DEFAULT FALSE`, `carreras JSONB NOT NULL DEFAULT '[]'` (solo el **orden** en que se muestran las carreras; una carrera que no está en la lista va al final, por orden alfabético).
   - `programas_compartidos.institucion_id INTEGER NULL REFERENCES instituciones(id) ON DELETE SET NULL`, con índice.
   - **Ninguna columna nueva en `teacher_programs`.** Que una materia es «del portal» se calcula: `teacher_programs.programa_compartido_id` → `programas_compartidos.institucion_id` → `instituciones.portal_activo`, más la variable global. Si Mauro apaga el portal, las materias de invitados del portal dejan de abrirse en el momento (404), sin tocar filas.
2. **Válvula (dos llaves):** `MAESTRIA_PORTAL_INSTITUCION=1` (nueva, apagada por defecto, independiente de `MAESTRIA_INSTITUCIONES`) **y** `portal_activo` del instituto. Con cualquiera apagada, o sin la 074, `/i/<slug>` es la 404 de siempre, como si no existiera, y nada de lo demás cambia.
3. **Código de datos** en `lib/portal-institucion.ts` (puro: forma, slug, agrupar carreras → años → materias, textos de válvula) y `lib/portal-institucion-server.ts` (consultas):
   - `portalGlobalActivo(env?)`;
   - `leerPortal(slug)` → `{ id, slug, nombre, descripcion, carreras: [{ nombre, anios: [{ anio, materias: [{ slug, nombre, unidades, temas }] }] }] } | null` (null también con cualquier llave apagada);
   - `programaDelPortal(slugInstituto, slugPrograma)` → el `ProgramaCompartido` publicado y asignado, o null;
   - `portalDeLaMateria(programId)` → `{ slug, nombre } | null` (la marca calculada de arriba; null con cualquier llave apagada);
   - para el admin: `listarInstituciones()`, `crearInstitucionDelPortal()`, `editarInstitucion()`, `asignarProgramas()`.
4. **Entrar sin cuenta (BV4):** `POST /api/i/[slug]/entrar { nombre }` crea un invitado **sin grupo** (mismo `newGuestId` y cookie que `/aula`, mismo tope de nombre y caracteres) y lo deja entrar; si ya hay alguien (invitado o cuenta), no crea otro. Tope por IP para no llenar `users` de invitados. La portada pide el nombre solo cuando la persona toca una materia (ver la portada primero no pide nada).
5. **Practicar (BV5):** `POST /api/i/[slug]/materias { programa }` exige un viewer (invitado o cuenta), busca la materia con `materiaDelProgramaDe()` o la crea con `crearMateriaDelPrograma()` (sin fecha de examen, sin compartir) y devuelve el id. El navegador va a `/autodidacta/<id>`.
6. **«Me preparo solo» en modo portal (BV5):**
   - `/autodidacta` y `/api/autodidacta` pasan a la lista de rutas que el proxy no rebota (cada una ya resuelve quién mira); el invitado solo pasa si la materia es del portal (`portalDeLaMateria`), si no, lo de siempre (401 o 404). Quien no es nadie va al ingreso como hoy.
   - `MateriaConPlan.portal: { slug, nombre } | null`. Con portal: acceso sin límite de lo gratis (no hay pase, ni precio, ni cartel del pase, ni 402), sin «Compartir con tu profe», sin encuesta, sin «¿Cómo te fue?» ni fecha de examen; un «Volver a <instituto>» arriba y, para el invitado, el empujón suave «Guardá tu progreso con Google».
   - `generate-quiz` y el TP aceptan al invitado dueño de una materia del portal. Tope `autodidacta` del invitado: el mismo que el del alumno (12 por día, 10 por hora); como un invitado solo puede tener materias personales por el portal, el resto de los invitados sigue igual. El presupuesto diario de invitados (USD 3) sigue rigiendo.
   - El traspaso a cuenta (`/api/student/guest/claim`) suma las materias personales, sus resultados y usos; si la cuenta ya tiene la materia del mismo programa, se queda la de la cuenta y la del invitado se archiva (no se pierde nada; 073).
7. **Admin (BV2):** `/admin/instituciones` (solo `ADMIN_EMAILS`, 404 para el resto): lista, crear (nombre, slug, descripción, carreras en orden), editar, asignar programas publicados, prender o apagar el portal y copiar el link `/i/<slug>`. Aparte del alta con coordinación de BC2, que queda como está.
8. **Vista docente de ejemplo (BV6):** `/teacher/institucion/seguimiento?i=<slug>`, detrás de la misma variable global, visible para el admin aunque no integre ninguna institución, y para la coordinación. Materias = los programas asignados al instituto (nombres reales que carga Mauro, nunca alumnos); cursos, alumnos y números **generados en código** con nombres inventados (determinísticos por semilla), con el cartel «Ejemplo: así vas a ver a tus alumnos». No lee ninguna fila de alumnos.

### Lo que se deja afuera a propósito

- Reconocer al mismo invitado entre navegadores (BS0b): el portal lo hereda cuando llegue.
- Datos reales en la vista docente, docentes del instituto, cursos: segunda etapa (después del lunes).
- Un shell propio del portal: el invitado usa la barra de invitado de siempre; la vuelta a la portada es el «Volver a <instituto>» de la materia y de «Mis materias».

### Cómo se vuelve atrás

Apagar `MAESTRIA_PORTAL_INSTITUCION` (o `portal_activo`): todo lo nuevo queda en 404 y las materias de invitados del portal dejan de abrirse. La 074 es aditiva: no hace falta revertirla.

## Plan y estimaciones (sábado 19/12 a la noche → domingo 20/12, 20:00)

| Ítem | Quién | Estimación | Orden |
|---|---|---|---|
| BV1 · 074 + `lib/portal-institucion*.ts` | lead | 1 h | primero |
| BV2 · `/admin/instituciones` | programador A | 2,5 h | después de BV1 |
| BV3 + BV4 · portada `/i/[slug]`, entrar con el nombre | programador B | 3 h | después de BV1 |
| BV5 · modo portal de «Me preparo solo», topes, traspaso | programador C | 3,5 h | después de BV1 |
| BV6 · vista docente de ejemplo | programador D | 2,5 h | en paralelo (solo lee `leerPortal`) |
| qa · tests de válvula, permisos y e2e del portal con IA simulada | qa | toda la noche | en paralelo |
| ux-ui · recorrido de Rectora (390, Android) y Secretaria (1280) en staging | ux-ui | domingo a la mañana | después de integrar |
| BV7 · recorrido con IA real | lead + qa | domingo a la noche | después de las 20:00 |
| BV8 + BV9 · guion y pasos de Mauro | lead | 1 h | domingo |

Si algo no llega: **se recorta la vista docente (BV6) antes que el modo alumno.**
