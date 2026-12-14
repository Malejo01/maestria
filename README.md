# MaestrIA

MaestrIA es una plataforma web de generación y gestión de cuestionarios educativos asistidos por IA, para **cualquier materia** (no solo matemática) y **cualquier nivel** (Primario, Secundario, Superior). Tiene dos roles con experiencias completamente distintas: **ALUMNO** (practica de forma autónoma o dentro de un aula) y **DOCENTE** (crea programas de materia, genera cuestionarios y gestiona aulas con seguimiento de sus alumnos).

> Nació como una app de práctica de matemática ("Malejo Math") y en agosto de 2026 se generalizó a cualquier disciplina, rebrandeada como MaestrIA.

## Stack técnico

- **Framework**: Next.js 16 (App Router, React 19), TypeScript.
- **UI**: Tailwind CSS 4 + shadcn/ui (Radix UI primitives), framer-motion, KaTeX para renderizado de fórmulas LaTeX.
- **Estado cliente**: Zustand (`lib/store.ts`).
- **Auth**: NextAuth v5 (Auth.js) con proveedor Google OAuth, estrategia JWT. Sesiones de invitado (guest) vía cookie firmada propia para alumnos que entran a un aula sin cuenta.
- **Base de datos**: PostgreSQL serverless (Neon) accedida con `@neondatabase/serverless`, sin ORM — SQL crudo con tagged templates, migraciones numeradas a mano en `scripts/*.sql` + runners en `scripts/run-migration-*.ts`.
- **IA generativa**: Google Gemini vía Vercel AI SDK (`ai` + `@ai-sdk/google`), usando `generateObject` con esquemas Zod para forzar salida estructurada.
- **Parsing de archivos** (para que el docente suba su programa de materia): `mammoth` (.docx), `pdf-parse` (.pdf), `tesseract.js` (OCR de imágenes/escaneos), `word-extractor` (.doc legacy).
- **Testing**: Vitest (unit tests en `lib/*.test.ts` y `tests/`).
- **Deploy**: Vercel (proyecto vinculado a v0.app, cada merge a `main` despliega automáticamente).

## Roles y flujos principales

### ALUMNO
1. **Onboarding**: elige nivel/grado (persistido en `users.nivel/grado` y cacheado en el JWT) — no se le vuelve a preguntar en sesiones futuras.
2. **Practicar** (`/practicar`): elige materia/tema y genera un cuestionario on-demand vía IA, adaptado a su nivel y dificultad.
3. **Aulas** (`/aulas`, `/aula/[codigo]`): se une a un aula de un docente con un código, ve cuestionarios asignados con ventana de disponibilidad (`opensAt`/`dueAt`) y límite de intentos, y puede entrar **como invitado** (sin cuenta Google) tipeando solo un nombre.
4. **Historial** (`/history`): ve intentos pasados, dominio de temas (derivado de `quiz_attempts`; `topic_mastery` se retiró en AM12), racha de días (`streak`) y "puntos débiles" (`weak_points`) detectados automáticamente.
5. **Tips** (`/tips`): consejos personalizados generados por IA a partir de errores recurrentes (misconceptions) detectados en sus intentos.

### DOCENTE
1. **Programas de materia** (`teacher-subject-wizard.tsx`): crea la estructura de su materia de 3 formas — subir un archivo (programa en PDF/Word/imagen, extraído y estructurado por IA), elegir del currículum oficial precargado, o armarlo manualmente. Cada programa tiene unidades → temas, un perfil pedagógico (nivel, complejidad, metodología) e ícono/color propios.
2. **Generación de cuestionarios**: a partir de un programa, genera preguntas con tipos configurables (opción múltiple, verdadero/falso, numérica, respuesta corta), las guarda o las comparte.
3. **Aulas** (`/teacher` → gestor de aulas): crea un aula ligada a un programa, obtiene un código de unión, ve la lista de miembros (verificados vs. invitados) y les asigna cuestionarios con fecha de apertura/vencimiento y cantidad máxima de intentos.
4. **Reportes**: por aula, ve desempeño agregado y por alumno (`/api/teacher/classrooms/[id]/report`).
5. **Exportación Moodle GIFT**: cualquier cuestionario se puede exportar al formato GIFT de Moodle, con soporte por tipo de pregunta y renderizado LaTeX (`lib/moodle-export.ts`).

## Motor de preguntas — tipos extensibles

El sistema de preguntas es una unión discriminada por `type` (`lib/types.ts`): `multiple_choice`, `short_answer`, `true_false`, `numeric`. Cada tipo define su propio Zod schema (generación), su componente de respuesta (`components/quiz-answer-inputs/*`), su lógica de corrección y su exportador GIFT. `short_answer` se corrige con IA (no hay matching exacto posible) vía `/api/quiz/grade-short-answer`.

## Personalización pedagógica por IA (`lib/education-context.ts`)

El corazón "inteligente" de la generación de contenido: dado nivel + grado + materia, construye un system prompt que ajusta automáticamente:
- Rango etario y etapa de desarrollo cognitivo.
- Registro lingüístico (vocabulario, longitud de oraciones, uso de emojis en primaria).
- Estrategia disciplinar (distractores diagnósticos típicos según sea Matemática, Ciencias Naturales, Sociales o Lengua).
- Tono de la retroalimentación/explicación (empático en primaria, riguroso en superior).
- Reglas anti-alucinación (no salirse del programa oficial del grado) y reglas de formato LaTeX/moneda.

## Deduplicación y normalización de preguntas (`lib/question-dedup.ts`, `lib/normalize-questions.ts`)

Evita que un alumno reciba el mismo ejercicio disfrazado de otro tipo o redacción (firma léxica + firma numérica), y normaliza preguntas "legacy" guardadas antes de que existieran los tipos extendidos, para que sigan siendo compatibles con el motor actual.

## Modelo de datos (resumen)

Migraciones SQL numeradas en `scripts/`, aplicadas manualmente vía runners TS. Tablas principales:
- `users`, `accounts` — identidad (NextAuth + rol ALUMNO/DOCENTE + nivel/grado persistido).
- `quiz_attempts`, `quiz_answers` — historial de intentos y respuestas (con `question_type` + `answer_payload` polimórfico desde la migración 013).
- `student_misconceptions`, `student_tips` — seguimiento de progreso y tips generados.
- `curriculum` — currículum oficial precargado (actualmente jurisdicción Salta, desacoplado vía `DEFAULT_JURISDICTION`).
- `subjects` — registro de metadata (ícono/color) tanto para materias curriculares como creadas libremente por docentes.
- `teacher_programs` — programas de materia de cada docente (unidades/temas, perfil pedagógico, nivel/grado/jurisdicción).
- `teacher_quizzes` — cuestionarios guardados/compartidos por un docente.
- `classrooms`, `classroom_members`, `classroom_assignments` — aulas, membresía (incluye invitados no verificados) y asignaciones con ventana de tiempo/intentos.
- `programas_compartidos` — plantillas de solo lectura que arma el admin (nombre, carrera, año, nivel, temario, estado, slug); migración 071. Las materias de «Me preparo solo» (`teacher_programs` con `personal = TRUE`) que salieron de uno llevan `programa_compartido_id` y el consentimiento de compartir (`compartir_con_profe`, `compartido_en`, `retirado_en`).
- `opiniones_materia` — la encuesta de «Me preparo solo» (una fila por alumno, materia y momento); migración 072.

## Programas compartidos del instituto (tanda BR)

Un admin carga el programa de una materia una sola vez y reparte **un link por materia**; cada alumno practica con el temario ya armado, sin subir nada. Rige sobre «Me preparo solo» (`teacher_programs.personal`). Los programas reales nunca van al repo: en staging y en los tests solo hay los ficticios de `qa-fixtures/programas-terciario/`.

- **Programas compartidos (BR1, migración 071).** `/admin/programas` (solo `ADMIN_EMAILS`, 404 para el resto): se suben varios archivos (PDF, Word o foto), cada uno se lee **una sola vez** con la lectura de BK1 (`lib/programas-compartidos-lectura-server.ts`) y queda como borrador; se corrigen datos, unidades y temas y se publica. Estados `borrador` → `publicado` → `archivado` (de archivado se vuelve a publicar; de publicado no se vuelve a borrador). El slug (`generarSlug`, 7 caracteres) se genera al publicar por primera vez y no cambia más. Lógica pura en `lib/programas-compartidos.ts` (slug, estados, validación del temario, link y mensaje de WhatsApp); SQL en `lib/programas-compartidos-server.ts`; API en `app/api/admin/programas`. La edición lleva una `version` (`actualizado_el::text` de Postgres) y devuelve 409 si otra persona guardó antes: se compara texto contra texto porque una fecha de JS pierde los microsegundos. El link se arma con el origen del pedido (`urlDelPedido`), así que en staging abre en staging.
- **Entrada por el link (BR2, migración 073).** `/preparar?programa=<slug>[&codigo=<CÓDIGO>]` muestra la materia y su carrera, «Entrá con Google» (el `callbackUrl` conserva programa y código) y «¿Cuándo rendís?». `materiaDelProgramaDe` (`lib/materia-del-programa-server.ts`) devuelve la materia activa que el alumno ya tiene de ese programa, y si no, se **copia** el temario (sin IA, costo 0) y la materia queda enlazada por `programa_compartido_id`: corregir el programa después no cambia las materias ya creadas. El índice único parcial `uq_teacher_programs_programa_alumno` (073) impide dos materias activas del mismo programa por dos pestañas a la vez. Un slug que no existe, un borrador o un programa archivado muestran «Este link ya no está activo».
- **Compartir el progreso con el profe (BR3).** La casilla de la entrada **nunca viene marcada** y se puede cambiar desde la materia («Compartir con tu profe: sí / no»); se guarda `compartido_en` y, al retirarlo, `retirado_en`, y el admin deja de ver el detalle en ese momento. `/admin/programas/<slug>/alumnos` muestra el detalle (nombre, examen, prácticas, progreso por unidad y tema, último uso) **solo de quienes comparten**, y números de todos sin nombre (entraron, diagnóstico, 2 o más prácticas, rindieron). Con pocos que no aceptaron los números por exclusión los identificarían: con menos de `MINIMO_SIN_ACEPTAR` (3) que no aceptaron, los números cuentan solo a los que aceptaron (`lib/progreso-compartido.ts`).
- **Encuesta y opiniones (BR4, migración 072).** Una tarjeta no bloqueante, una sola vez por materia y momento: tras la 2.ª práctica o TP («¿Te sirvió?», «¿Qué cambiarías?», «¿La recomendarías?») y tras el examen («¿MaestrIA te ayudó a prepararte?»). `/admin/opiniones` suma promedios por pregunta y por materia, comentarios (con nombre solo si el alumno aceptó compartir) y CSV; con menos de `MINIMO_PARA_PROMEDIO` (3) respuestas no se muestra el promedio (`lib/opiniones.ts`).
- **Válvulas.** Sin la 071 la pantalla de admin avisa que falta y el link muestra «ya no está activo»; sin la 072 la tarjeta no aparece; sin la 073 todo anda como antes. Antes de correr la 073 en una base con datos, revisar que ningún alumno tenga dos materias activas del mismo programa.

## Autenticación y autorización

- Auth.js v5 con Google OAuth únicamente, estrategia JWT (sin hit a DB en cada request; el rol se cachea en el token y se refresca con `update()` tras onboarding).
- `proxy.ts` (middleware) protege rutas: redirige no-autenticados a `/sign-in`, bloquea a ALUMNO el acceso a `/teacher` y `/api/teacher/*`.
- Sesiones de invitado independientes (`lib/guest-session.ts`) para que un alumno entre a un aula solo con su nombre, sin cuenta — se resuelven en cada endpoint vía `getViewer()` (`lib/auth-session.ts`), que unifica sesión NextAuth + sesión guest.

## Lecturas y escrituras en el cliente

Cómo pide y guarda datos el navegador. Si agregás una pantalla que lee del servidor, usá esto y no un `fetch` suelto.

- **`pedirJson(url, init?)`** (`lib/pedir-json.ts`): un `fetch` de JSON que no confunde «falló» con «vino vacío». Devuelve `{ data }` o `{ error, codigo? }`; un 401 `sesion_vencida` dispara el aviso global y vuelve como `{ error: <texto>, codigo: 'sesion_vencida' }`.
- **`fetchCompartido(url)`** (`lib/pedir-json.ts`): si dos partes de la pantalla piden el mismo GET mientras viaja, hacen un solo pedido. Se olvida al resolverse, salvo `/api/teacher/plan` y `/api/teacher/ejemplo`, que se guardan unos 15 s (LS7). Para que se junten, las URLs tienen que ser idénticas.
- **`sembrarLectura(url, cuerpo)`** y **`olvidarLectura(url)`** (`lib/pedir-json.ts`): la primera deja una lectura que la página ya trajo para que las demás partes no la pidan; la segunda hace que la próxima vaya al servidor (p. ej. cambió el plan). `olvidarLecturas()` es solo para tests.
- **Escrituras con `pedirJson`:** un `pedirJson` con método distinto de GET vacía las lecturas en vuelo y guardadas, antes y después de escribir. Así un GET posterior no recibe datos de antes.
- **`useCargaInicial(cargar, { activo, repetirCon })`** (`lib/use-carga-inicial.ts`): la carga inicial de una pantalla. Cada carga recibe `{ vigente }` y, si venció (se desmontó o cambió la dependencia), no debe hacer `setState`. Con StrictMode hay una sola carga. Es solo para cargas de datos.
- **`fetch` global envuelto** (`lib/sesion-vencida.ts`, `instalarAvisoDeSesionVencida`): cubre los `fetch` que no pasan por `pedirJson`. Ante un 401 `sesion_vencida` de una ruta propia `/api/...` (menos `/api/auth`) dispara el aviso de «Tu sesión venció» (BK6). Devuelve el mismo 401 pero con el cuerpo reescrito (LS479): `error` es un texto para personas (en una escritura, «lo que escribiste sigue en pantalla»; en una lectura, el título neutro) y `codigo: 'sesion_vencida'` queda para reconocerlo; `pedirJson` y `esRespuestaDeSesionVencida` leen el `codigo` o el `error` crudo. `errorParaMostrar` devuelve `null` para ese error, así los formularios no suman un segundo alerta.
- **`esElMismoFetch(a, b)`** (`lib/sesion-vencida.ts`, LS44): cuenta el `fetch` envuelto y el original como el mismo. El envoltorio se instala en el primer commit y, sin esto, lo pedido un instante antes y un instante después viajaba dos veces.
- **Escrituras por cualquier camino** (`registrarAlEscribir` en `lib/sesion-vencida.ts`, LS64): el `fetch` envuelto también avisa, antes y al terminar, cada POST/PATCH/PUT/DELETE a una ruta propia `/api/` (menos `/api/auth`), aunque no pase por `pedirJson`. Las lecturas en vuelo quedan invalidadas y quien esperaba una reintenta una sola vez (`fetchCompartido`); si la relectura también se invalidó, recibe esa respuesta tal cual.
- **Ids:** las columnas `SERIAL` llegan al cliente como número, aunque `QuizAttempt.id` y `AttemptAnswer.id` (`lib/types.ts`) estén tipados `string`. El cliente los pasa a texto al recibirlos, en un solo lugar (`conIdTexto` en `app/(app)/history/historial-cliente.tsx`), y no compara con `===` un número contra un texto (LS31e, LS59). Lo que viene de la URL o de un `<select>` se convierte con `Number(...)` al usarlo.

## Guardias de fuente

Tests que no prueban una función: recorren el código entero (`app/`, `components/`, `lib/`, `scripts/` o lo versionado) y fallan si algo se cuela. Si uno falla en tu rama, el mensaje da archivo y línea; se arregla en el código, no aflojando la regla (las excepciones, cuando existen, viven en una lista del propio test, con motivo). Se corren con `npx vitest run tests/<archivo>`.

| Archivo | Qué exige | Cómo se arregla cuando falla | De dónde salió |
|---|---|---|---|
| `tests/sistema-de-diseno.test.ts` | En `app/` y `components/` (sin `components/ui/`): ningún hexadecimal, `rgb()`/`hsl()` ni color escrito a mano, ni sombras, ni degradés, ni rojo, ni `animate-*` de Tailwind o `@keyframes` (toda animación es de Framer Motion), ni `role="button"` sobre un `div` o `span`. | Usar el token de `app/tokens.css` (o `border` en vez de sombra); animar con Framer Motion y `useReducedMotion()`. | Rediseño (bloque 6) |
| `tests/contraste-sobre-fondos-de-estado.test.ts` | `text-texto-suave` no va sobre `bg-logrado-fondo`, `bg-flojo-fondo` ni `bg-superficie-suave` (no llega a 4,5:1), ni en los hijos del elemento con ese fondo. | `text-texto`. | LS50; extendido en LS96b |
| `tests/sin-caracteres-de-control.test.ts` | Ningún `.ts`, `.tsx`, `.sql`, `.md`, `.css` ni `.json` (versionado o nuevo sin ignorar) tiene un byte de control, salvo tabulación y saltos de línea. | Borrar el byte (un `\b` escrito como 0x08 en una regex es el caso típico); el mensaje dice archivo, línea y código del byte. | LS77 (y LS42, por la velocidad) |
| `tests/dialogos-con-titulo.test.ts` | Cada `DialogContent`, `AlertDialogContent`, `SheetContent` y `DrawerContent` tiene su `*Title` y su `*Description` (o `aria-describedby` en la apertura). | Agregar el título (con `sr-only` si el diseño no lo muestra) y la descripción, o `aria-describedby={undefined}`. Si el título lo pone un componente de adentro, anotarlo por diálogo en el test. | LS86 |
| `tests/cliente-sin-servidor.test.ts` | Ningún componente de cliente alcanza, por una cadena de imports de valor, la base de datos, el SDK de IA, la lectura de archivos ni `next/headers`. | Mover lo compartido a un módulo sin servidor (como `lib/banco-copia.ts`) o cargar el componente con `next/dynamic`. | LS87 y LS94 |
| `tests/clases-viejas.test.ts` | Fuera de `components/ui/`, ninguna clase de color de shadcn: `text-foreground`, `text-muted-foreground`, `text-destructive`, `text-primary-foreground`, `bg-muted`, `bg-destructive`, `border-destructive`, `bg-`/`border-foreground`. | Usar el token: `text-texto`, `text-texto-suave`, `text-flojo`, `bg-superficie-base`, `bg-flojo`, `border-flojo`. | LS100, LS100d |
| `tests/clases-sueltas.test.ts` | En `app/` y `components/` (menos `components/ui/`): ni `text-xs/sm/base/lg/xl` ni `text-[Npx]`, ni `rounded-xl/2xl/3xl`, ni `bg-card`, `border-border` o `*-primary`. Una lista `TODAVIA_CON_CLASES_SUELTAS` con lo que falta migrar, que solo se achica (falla si un archivo de la lista ya no las tiene). No cuentan las clases con variante (`sm:text-sm`), `text-[15px]` de los campos ni los `text-[var(--…)]`. Tampoco cuentan los `text-*` de tamaño sobre `<Button>`, `<DialogTitle>`, `<DialogDescription>`, `<Badge>` y `<Textarea>` (el primitivo trae su tamaño y `tokens.css` está en `@layer base`: ahí los tokens tipográficos no aplican). Guardia inversa: en esos cinco, `cuerpo*`, `nota`, `titulo-*` y `etiqueta` en el `className` fallan (lista `TODAVIA_CON_TOKEN_DE_TEXTO_EN_PRIMITIVOS`, que solo se achica). | Usar el token: `cuerpo-s`, `nota`, `rounded-lg`, `bg-superficie-tarjeta`, `border-borde`, `text-accion`/`bg-accion-tenue`; y sacar el archivo de la lista. | LS190 |
| `tests/botones-en-forms.test.ts` | En `app/` y `components/` (sin `components/ui/`), ningún `<button>` ni `<Button>` sin `type` dentro de un `<form>` del mismo archivo (sin `type`, envía el formulario). `<Boton>` del sistema ya lo pone; una etiqueta con un `{...props}` directo no se puede juzgar y se saltea. No cubre un `<Form>` ni un componente que dibuja su propio `<form>`, ni un botón que otro archivo dibuja adentro de un form. | Poner `type="button"` (o `submit` si es el que envía). | LS97, LS111 |
| `tests/regiones-vivas-montadas.test.ts` | En `app/` y `components/` (sin `components/ui/`), ninguna etiqueta con `role="status"` o `aria-live` que se monte junto con su texto: `cond && <p role="status">`, una rama de `cond ? … : …`, lo que devuelve un `return` temprano, o una región con `empty:hidden`, `hidden` o `sm:hidden` en sí misma (`display:none` no anuncia). Un lector de pantalla anuncia lo que cambia en una región ya montada, no la que nace con el mensaje. Tres patrones válidos: (1) contenedor siempre montado con el texto adentro, (2) lo mismo con `className="empty:sr-only"` (no ocupa lugar ni suma `gap`; `empty:hidden` no sirve: `display:none` no anuncia), (3) `<Anuncio texto={…} />`. Hay una lista de excepciones con motivo (los «Cargando…» con spinner, lo que ya está a la vista al cargar, la vista previa de lo que se escribe, la cuenta del paso del wizard): cada excepción es un fragmento de la etiqueta y cubre un solo sitio, así que un sitio nuevo falla aunque la cuenta del archivo no cambie, y uno arreglado también (hay que sacarlo de la lista). No ve regiones colgadas de un `||`, un `??` o un `.map`. `role="alert"` no cuenta. | Mover la región fuera de la condición y poner el texto adentro. | LS118, LS123 |
| `tests/region-vacia-ultimo-hijo.test.ts` | En `app/` y `components/` (sin `components/ui/`), ningún elemento con `space-y-*` en su `className` termina con una región vacía y absoluta como último hijo JSX (`<Anuncio />` o una etiqueta con `empty:sr-only`, también tras un `&&` o en una rama de `?:`): al ser hijo para `:last-child`, el elemento real de antes recibe un margen de más al pie. No ve un componente que dibuja el `<Anuncio>` por dentro (como `PracticaExtra`). | Pasar la región a primer hijo, o el contenedor a `flex flex-col gap-*`. | LS118a2, LS118a3 |
| `tests/anuncio-sin-doble-lectura.test.ts` | En cada componente de `app/` y `components/` (sin `components/ui/`) que usa `<Anuncio texto={X} />`, todo `{X}` que aparezca como hijo JSX en otro lugar del mismo componente (también las ramas de `cond ? X : null` y `cond && X`) tiene que estar dentro de un elemento con `aria-hidden` (propio o de un ancestro). Sin eso, el lector de pantalla lee el aviso visible y también el `<Anuncio>`. Se compara el texto de la expresión sin espacios; no sigue valores a través de variables. | Ponerle `aria-hidden="true"` al aviso visible. | LS133 |
| `tests/voseo.test.ts` | Los textos de `lib/textos.ts`, los textos fijos de `components/` y `app/`, y los prompts de IA no tutean; los prompts piden voseo rioplatense. | Escribir en voseo; un falso positivo se anota en `EXCEPCIONES` del test, con motivo. | AM3 |
| `tests/migrations.test.ts` | Migraciones numeradas sin repetir `.sql` ni runner, y sin saltos no declarados. | Tomar el número siguiente; un hueco aceptado se declara en `KNOWN_GAPS`. | — |
| `tests/sin-secretos.test.ts` | Ningún archivo versionado trae una clave o contraseña real (Neon, Anthropic, Google, Resend, connection string de Neon). | Sacar la clave del repo y rotarla; las claves van en `.env*.local`, en Vercel o en variables del sistema. | — |
| `tests/un-proveedor-de-sesion.test.ts` | La sesión del navegador se lee una sola vez por marco: la raíz no pone proveedor y ningún marco anida otro. | Usar el proveedor del marco, con la sesión del servidor. | LS41 y LS43 |
| `tests/aw3-pixel-solo-en-tres-paginas.test.ts` | El píxel de Meta lo montan solo `/profes`, `/precios` y `/sign-in`, se lee del servidor (sin `NEXT_PUBLIC_`) y `/precios` y `/sign-in` lo montan solo sin sesión. | Sacar el píxel de la pantalla o del layout compartido. | AW3 |
| `tests/al0-rutas-del-alumno.test.ts` | Una ruta de `app/api/student`, `app/api/quiz` o `app/api/classrooms` que nombra respuestas correctas, aceptadas o explicaciones tiene que estar en la lista del test, con motivo. | Servir las preguntas con `preguntaParaElAlumno` o, si de verdad corresponde, sumar la ruta a la lista con su motivo. | AL0 |
| `tests/datos-y-logs.test.ts` | Sentry filtra con `scrubEvent` y no graba sesiones; `ai_usage_log` escribe solo columnas de una lista cerrada; ningún log imprime texto de preguntas, respuestas, emails ni nombres, ni el objeto entero de un error de IA. | Loguear con `errorParaLog`; no agregar columnas con contenido de alumnos. | BL2 |
| `tests/deployment-env-updated-at.test.ts` | Todo `UPDATE deployment_env` (o `ON CONFLICT … DO UPDATE`) pone `updated_at` a mano. | Agregar `updated_at = NOW()`. | — (tabla de la migración 017) |
| `tests/middleware-matcher.test.ts` | El `matcher` de `proxy.ts` deja afuera `api/auth` y las dos copias del patrón (la del archivo y la del test) coinciden. | Restaurar el patrón; actualizar las dos copias juntas. | Incidente del 10/8/2026 (305 `MissingCSRF`) |
| `tests/anonimizacion-staging.test.ts` | La anonimización de staging cubre lo que agregan las migraciones 063–068. | Sumar el bloque a `scripts/anonymize-staging.ts`. | AQ6 |

## Scripts útiles

```bash
npm run dev          # servidor de desarrollo
npm run build         # build de producción
npm run test           # tests con Vitest
npm run lint            # ESLint
npm run e2e             # pruebas de punta a punta (Playwright) contra staging
```

### Pruebas de punta a punta (`npm run e2e`)

Ocho recorridos con Playwright, en `e2e/`, contra el servidor de desarrollo de **staging** (`npm run dev:staging`; si no está corriendo, Playwright lo levanta). Entran por `/sign-in/dev`, así que **no corren contra producción** ni en el CI (no hay base de staging en GitHub Actions): se corren a mano antes de un PR que toque estos recorridos.

1. El docente crea una materia (del plan oficial), un grupo y una tarea, y la manda.
2. Un invitado entra por el código del grupo y hace la tarea.
3. Un alumno corta la conexión a mitad de una tarea, recarga y sigue donde estaba.
4. El docente abre la página del grupo y ordena la planilla.
5. El docente arma un diagnóstico para un grupo eligiendo temas.
6. Un alumno no puede entrar a `/teacher`.
7. Nada de la barra se sale de la pantalla a 360, 390 y 768 px, en visitante, alumno y docente (`e2e/anchos.spec.ts`).
8. Accesibilidad con axe-core (WCAG 2.1 AA; falla con `serious`/`critical`) en el panel docente, el grupo, una pregunta y los resultados (`e2e/accesibilidad.spec.ts`). Hace una tarea sin tope de intentos con Sofía.

La IA siempre está simulada (`simularGeneracion` en `e2e/ayudas.ts`; el diagnóstico simula sus dos rutas): correrlas no gasta. Usan a Irina (docente) y a Sofía (alumna) de staging. Los recorridos 1 y 2 dejan en staging una materia, un grupo y una tarea con el prefijo "E2E ·"; el invitado se quita del grupo al final para no llenar el tope del plan de Irina. El navegador es el Chromium que trae `@playwright/test` 1.63.0 ya instalado en la máquina; en otra máquina, `npx playwright install chromium` una vez. Para un solo archivo: `npx playwright test e2e/planilla.spec.ts`.

El login real con Google no está cubierto (no se puede automatizar sin una cuenta de prueba): sigue siendo manual.

Las migraciones se corren individualmente, ej: `npx tsx scripts/run-migration-015.ts`.

## Variables de entorno

Ver `.env.local.example`: conexión a Postgres (Neon), credenciales de Auth.js/Google OAuth, y la API key de Google Generative AI (Gemini).

## Novedades y Actualizaciones Recientes

- **Documentación Legal (Argentina)**: Se agregaron las páginas de Términos y Condiciones (`/terminos`) y Políticas de Privacidad (`/privacidad`), adaptadas a la Ley 25.326 de Argentina. Cubren los **tres** tipos de usuario que existen en el modelo de datos: docente registrado, alumno con cuenta propia de Google y alumno invitado sin cuenta — la distinción que importa no es el rol sino si hay o no una cuenta, porque sólo la cuenta implica entregar un correo electrónico. El contacto de ejercicio de derechos ARCO vive en [lib/legal-config.ts](lib/legal-config.ts), en un solo lugar para los dos documentos.
- **Tour de bienvenida del docente**: El panel muestra una presentación de dos pantallas con las tres formas de armar el temario (subir un archivo, partir del diseño curricular, escribirlo a mano). La marca de "ya lo vio" es `users.teacher_tour_seen_at` (migración 020) y la escribe el servidor recién al cerrarlo: antes vivía en `localStorage` y se marcaba al abrirlo, así que una recarga a destiempo se lo comía para siempre y volvía a aparecer en cada navegador nuevo.
- **Sistema de Feedback**: Nuevo botón para reportar problemas (`feat(feedback)`) que captura automáticamente el contexto de la aplicación.
- **Mantenimiento y Deuda Técnica**: Actualización a ESLint 9 (Next 16 + TS) e inventario de deuda técnica.
- **Mejoras de Infraestructura**:
  - Corrección de rutas de Sentry (sourcemaps con Turbopack) e instrumentación de fallos (`captureRouteFailure`).
  - Normalización del host de Neon DB para prevenir saltos del guardrail de base de datos no unpooled, y mejor reporte de variables de entorno faltantes.
  - Fix en el runner de cuestionarios por pregunta.
- **Footer y avisos legales**: El `<Footer />` global vive en `app/(app)/layout.tsx`. Como ni la pantalla de ingreso (`/sign-in`) ni la de entrar a un aula por código (`/aula/[codigo]`) están bajo ese layout — son pantallas sueltas a propósito —, ambas llevan además un [`<LegalNotice />`](components/legal-notice.tsx) al pie del formulario: son los dos puntos donde efectivamente se recolecta el dato, y un alumno que entra como invitado no pasa por ningún otro lado.
