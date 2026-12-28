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
