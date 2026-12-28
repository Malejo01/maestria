# Tanda L35 · La docente: un paso menos y un inicio que dice qué pasó (28/12)

**De dónde sale:** de un recorrido de ux-ui por el lado docente.
- **Perfil:** docente nueva, modalidad curso, plan gratis, con la IA simulada.
- **Tamaños:** 390 y 1280 px, más el modo oscuro.
- **Capturas:** en el scratchpad (`docente-ux/shots/`).

**Sin migraciones, sin IA y sin variables.** Los textos nuevos van como Borrador (L35).

**Lo de B (G4):** corregir una clave no cambia las notas ni la planilla; las notas solo se recalculan con G4. Queda en `para-equipo-b.md` §25.
- Lo que propuso ux-ui va para ellos: el atajo «¿La clave está mal?», el aviso «rindieron con la clave vieja» y recalcular las notas.
- A no toca `teacher-quiz-review` en lo de la clave.

**Regla de B (§24 de `para-equipo-a.md`):** una pantalla con notas lee `quiz_attempts.score`, nunca la cuenta de aciertos.

## Decisiones del consejo

### C492 · El enfoque de la materia llega marcado
- **El problema:** en «Generar la tarea» el enfoque se pedía otra vez.
- **Qué cambia:** para la docente, `modo` arranca con el enfoque que eligió en el paso 4 de «Crear materia».
- **Si la materia no tiene enfoque:** se sigue pidiendo, como hoy.

### C493 · «Esta semana» dice lo que cuenta
- **Qué cambia:** el detalle dice «La última tarea de cada grupo y la práctica de los últimos 7 días.»
- **Por qué:** hoy dice «Los últimos 7 días», pero las entregas de la última tarea no se filtran por fecha.
- **Qué no cambia:** la cuenta. Cambia solo el texto, para que no prometa de más.

### C494 · Los lunes no se repite el resumen
- **Qué cambia:** si «El resumen del lunes» ya dice «N de M entregaron», «Para hoy» no repite ese ítem.

### C495 · Sin materia, un solo camino
- **El problema:** hoy, sin materia, compiten tres principales y los accesos llevan a pantallas sin salida.
- **Qué cambia:**
  - el único principal es «Cargá tu temario»;
  - los cuatro accesos se ocultan;
  - «Ver la demo» va como secundario.

### C496 · Una tarea ya mandada se edita, no se «revisa y aprueba»
- **Qué cambia:** si la tarea ya fue mandada a algún grupo:
  - el menú dice «Editar preguntas»;
  - la pantalla de edición no muestra el contador «N de M revisadas».

### C497 · El contador de arriba se entiende
- **Qué cambia:** dice «N alumnos en tu curso (entran hasta M con el link) · plan X». Sigue el vocabulario del grupo o del curso.
- **El cupo por nombre:** queda solo en el diálogo de importar, donde ya se explica.

### C498 · El mismo vocabulario en todos lados
- **Qué cambia:**
  - los errores del seguimiento y de «practicar en este grupo» pasan por `vocabularioDe`;
  - el paso 1 dice «Creá tu materia con su temario».

### C499 · Un nombre automático más corto
- **Qué cambia:** el nombre sugerido de la tarea es «{tema} y N más · {fecha}», sin repetir la materia.
- **Qué no cambia:** los nombres ya guardados.

## Ítems

### L35-a · Armar y editar la tarea (C492, C496 y C499)
- **Archivos:**
  - `components/quiz-mode-dialog.tsx`;
  - `components/docente/acciones-de-cuestionario.tsx`;
  - la pantalla de revisión, solo el contador;
  - donde se arma el nombre sugerido;
  - sus tests y `lib/textos.ts`.
- **Aceptación:**
  - un test por decisión;
  - el enfoque marcado no cambia lo que se manda si la docente elige otro.
- **Verificación:**
  - `npx vitest run components/docente components/quiz-mode-dialog* "app/(app)/teacher" tests --maxWorkers=2`;
  - `tsc`;
  - eslint sobre lo tocado.

### L35-b · El inicio de la docente (C493, C494, C495 y C497)
- **Archivos:**
  - `components/docente/panel-del-docente.tsx`;
  - `components/docente/inicio-del-docente.tsx`;
  - `lib/inicio-docente.ts`;
  - `lib/esta-semana-server.ts`, solo si hace falta para C494;
  - sus tests y `lib/textos.ts`.
- **Aceptación:**
  - un test por decisión;
  - sin materia, un solo principal;
  - un lunes, el ítem de entregas aparece una sola vez.
- **Verificación:** la de L35-a, más `lib/inicio-docente* lib/esta-semana*`.

### L35-c · El vocabulario (C498)
- **Archivos:** `lib/textos.ts` (los textos de las líneas ~334, ~2417, ~2418 y ~6536), sus usos y sus tests.
- **Aceptación:** con la modalidad curso, no queda «grupo» en esos textos, y con la modalidad particular no queda «curso».
- **Verificación:**
  - `npx vitest run tests lib/textos* lib/vocabulario* components/docente --maxWorkers=2`;
  - `tsc`.

## Archivos en común
- `lib/textos.ts`: a, b y c tocan bloques distintos.
- **Orden de integración:** c, a, b.

## Para después (L36)
- **El ítem «Cerró «{tarea}»: {n} preguntas las erró la mitad o más»**, con el botón «Armar un repaso», en «Para hoy».
- **Un 405 del `GET` de `/api/teacher/onboarding/grupo`** que vio ux-ui con la sesión de docente. Sin sesión, la ruta responde 401 y el `GET` está exportado: puede ser una compilación vieja del dev server. Lo confirma el e2e de L35.

---

# Tanda L36 · Lo que quedó de L35 (28/12)

**De dónde sale:** de los e2e de L35. No tiene migraciones ni IA. Los textos van en Borrador (L36).

## Decisiones del consejo

### C500 · Sin materia, nada que después desaparezca
- **Qué cambia:** mientras no se leyeron las materias, el lugar de los accesos muestra un esqueleto neutro, sin botones (`aria-busy`). Recién al leerlas aparece «Creá tu materia con su temario» o los cuatro accesos.
- **Por qué:** hoy los accesos se ven unos 1,3 s antes de cambiar. Llevan a pantallas sin salida, y todo lo de abajo salta.

### C501 · Sin materia, «+ Curso» no compite
- **Qué cambia:** el «+ Curso» / «+ Grupo» de la barra (`components/caparazon/caparazon.tsx`, `agregarCorto`) va como secundario mientras la docente no tiene materia.
- **El dato:** la barra lo recibe de quien ya lo sabe, sin una consulta nueva. Si no llega, queda como está.

### C502 · «Para hoy» dice que cerró una tarea y qué erraron
- **Qué cambia:** cuando una tarea cerró (`dueAt` pasado) en los últimos 7 días y tiene preguntas que la mitad o más erraron, «Para hoy» suma «Cerró «{tarea}»: {n} preguntas las erró la mitad o más.». El botón es «Armar un repaso», el mismo camino de repaso que ya existe.
- **Las cuentas:**
  - las preguntas erradas salen de la misma cuenta que «Las que más erraron» (`lib/preguntas-de-la-tarea*`);
  - las notas, si hicieran falta, de `quiz_attempts.score` (regla de B, §24).
- **Cuántas:** como mucho una por grupo, y nunca la misma tarea que ya nombra el resumen del lunes (C494).

## Ítems

### L36-a · El inicio sin saltos (C500 y C501)
- **Archivos:** `components/docente/panel-del-docente.tsx`, `components/docente/accesos-grandes.tsx`, `components/caparazon/caparazon.tsx`, sus tests y `lib/textos.ts`, si hace falta.
- **Aceptación:**
  - un test por decisión;
  - antes de leer las materias, no hay ningún botón de acceso.
- **Verificación:**
  - `npx vitest run components/docente components/caparazon tests --maxWorkers=2`;
  - `tsc`;
  - eslint.

### L36-b · Cerró la tarea (C502)
- **Archivos:**
  - `lib/inicio-docente.ts`;
  - la lectura de las tareas cerradas en el servidor del inicio, solo la que alimenta `armarInicio`;
  - `lib/preguntas-de-la-tarea-server.ts`, para leer y no para cambiar la cuenta;
  - `components/docente/inicio-del-docente.tsx`;
  - sus tests y `lib/textos.ts`.
- **Aceptación:**
  - un test con la tarea cerrada y erradas;
  - uno sin erradas, donde no aparece;
  - uno con más de 7 días, donde no aparece;
  - uno de un lunes con la tarea en el resumen, donde no se repite.
- **Topes:** toda consulta nueva lleva `LIMIT` o ventana (LS443).
- **Verificación:**
  - `npx vitest run lib/inicio-docente* lib/preguntas-de-la-tarea* components/docente tests --maxWorkers=2`;
  - `tsc`;
  - eslint.

### L36-c · Lo que pidió la revisión (C504 a C506)
- **C504 · Un filtro en «Mis materias» no deja a «Hoy» sin materia.** `sinMateria` usa la cuenta sin filtros (`materiasDelDocente`) y no la lista filtrada. Si esa cuenta no llegó todavía, cuenta como «leyendo».
- **C505 · «Para hoy» no nombra dos veces la misma tarea.** Si una tarea ya sale en «Cerró», la fila «N de M entregaron» no la nombra.
- **C506 · Las cerradas tienen su propio tope de tiempo.** Si `leerCerradas` no termina en 1,5 s, devuelve `[]` y «Esta semana» sale igual. Vale para la página y para `/api/teacher/esta-semana`.
- **Para revisar, sin cambios:**
  - el tope de 5 grupos se aplica antes de saber si hay erradas;
  - `'mixto'` llega marcado casi siempre, porque es el valor por defecto;
  - los accesos ya no salen en el HTML del servidor (C500). Se arregla pasándole al panel la cantidad de materias desde el servidor.
- **Archivos:**
  - `components/docente/panel-del-docente.tsx`;
  - `lib/inicio-docente.ts`;
  - `lib/esta-semana-server.ts`;
  - `app/(app)/teacher/page.tsx`, solo si hace falta;
  - `app/api/teacher/esta-semana/route.ts`, solo si hace falta;
  - sus tests.
- **Aceptación:** un test por decisión. En C504, con un filtro y la lista vacía, «Hoy» sigue con los accesos.
- **Verificación:**
  - `npx vitest run components/docente lib/inicio-docente* lib/esta-semana* "app/(app)/teacher" app/api/teacher/esta-semana tests --maxWorkers=2`;
  - `tsc`;
  - eslint.

### L36-d · Un filtro sin resultados no es «no tenés materias» (C507)
- **El problema:** qa lo vio con una materia cargada y el filtro `zzz-ninguna`. «Mis materias» (`components/docente/mis-materias.tsx`, cerca de las líneas 454 y 554) dice «Todavía no cargaste ninguna materia», porque mira la lista filtrada.
- **Qué cambia:** con algún filtro puesto y la lista vacía, se dice «Ninguna materia coincide con lo que buscaste.», con el botón secundario «Sacar los filtros», que vacía los filtros del store. Sin filtros, queda como hoy.
- **Archivos:** `components/docente/mis-materias.tsx`, su test y `lib/textos.ts`, en Borrador L36.
- **Aceptación:** un test con filtro y lista vacía; otro sin filtro y lista vacía, donde queda como hoy; y uno de que «Sacar los filtros» vuelve a pedir la lista sin filtros.
- **Verificación:** `npx vitest run components/docente tests --maxWorkers=2`, `tsc` y eslint.
- **Medido por qa, sin cambios:** al pasar del esqueleto de C500 a «sin materia», lo de abajo sube 80 px a 1280 y 24 px a 390. Queda para revisar.
