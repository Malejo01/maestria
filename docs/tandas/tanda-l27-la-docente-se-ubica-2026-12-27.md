# Tanda L27 · La docente se ubica: la pestaña a la vista, la consigna del Banco, un solo verbo, «Lo que erró» desde la ficha (27/12)

Sale del recorrido de ux-ui por el lado docente particular, en :3100 a 390 y 1280 px. Las capturas quedaron fuera del repo, en el scratchpad (`l26-ux/`).
- **Rama:** `loop10/pre`.
- **Sin migraciones y sin IA.**
- **Textos nuevos y cambiados:** en Borrador (L27).

## Decisiones del consejo

### C440 · Alcance
- **Entran** los hallazgos 1 a 7.
- **Queda afuera** el 8: el padding del `summary` abierto en la consigna de correcciones. Ese código es de B y se le pasa en `para-equipo-b.md`.

### C441 · La pestaña activa se ve
- **Qué:** a 390, la pestaña activa de Tareas se desplaza a la vista, al montar y cuando cambia la cuenta.
- **Por qué:** quien llega desde «Hoy» no sabe en qué sección está.

### C442 · La consigna del Banco se lee
- **Qué:** la consigna respeta los saltos de línea, viene recortada a 4 renglones y tiene «Ver la consigna entera» fuera del `label`, con el mismo texto que en correcciones.
- **Por qué:** un TP ocupaba media pantalla en un solo párrafo.

### C443 · Un solo verbo: «Armar»
- **Qué:**
  - El acceso de «Hoy» dice «Armar tarea» en vez de «Generar».
  - En la práctica de un alumno, el botón dice «Armar la tarea» mientras la cantidad sea la que llegó cargada.
- **Por qué:** la pestaña y el título dicen «Armar», y en ese caso no se genera nada con IA.
- **Para Mauro:** es un texto de un botón principal, en Borrador. Se revierte con un commit.

### C444 · «Lo que erró» desde la ficha y un título que no engaña
- **Qué:**
  - En «Lo que hizo» de la ficha, cuando hay erradas y una asignación, aparece «Ver lo que erró».
  - En `/teacher/correcciones` filtrado por alumno y tarea, sin nada para corregir, el título es «Respuestas de {alumno}».
- **Por qué:** «Hoy» ofrece ver lo que erró y la ficha no. Además, el título decía «para corregir» cuando no había nada.

### C445 · El examen viejo
- **Qué:**
  - Un archivo vacío dice «Ese archivo está vacío. Elegí otro.».
  - Si la lectura falla, el foco vuelve a «Leer el examen».
  - Sin cambios en el gasto: L26 ya corta antes del cupo.

### C446 · «Revisar las N preguntas»
- **Qué:** con «Solo del banco» y menos preguntas que las pedidas, el botón apagado dice la cantidad que va a haber, no la pedida.
- **Por qué:** decía «Revisar las 20» con 8.

## Ítems

### L27-ab · La pestaña y la consigna del Banco (C441 y C442)
- **Archivos:**
  - `components/docente/pestanas-de-tareas.tsx` y su test;
  - `components/docente/banco-de-preguntas.tsx` y su test.
  - Si «Ver la consigna entera» necesita texto propio, va en `lib/textos.ts`. Si no, se reusa `ENSAYO.correcciones.verConsigna`/`plegarConsigna`.
- **Aceptación:**
  - Con la pestaña activa fuera de la vista, la tira se corre con `scrollTo` (revisión: así la página no se mueve) hasta `[aria-current="page"]`. En jsdom se prueba con un mock.
  - Con movimiento reducido no hay `smooth`.
  - La consigna del Banco tiene `whitespace-pre-line` y un recorte de 4 renglones cuando es larga, con el mismo umbral de largo que `Consigna` en correcciones. «Ver la consigna entera» va fuera del `label` de la casilla y se abre con teclado.
- **Verificación:** `npx vitest run components/docente/pestanas-de-tareas components/docente/banco-de-preguntas tests/sistema-de-diseno.test.ts tests/textos-sin-uso.test.ts tests/region-vacia-ultimo-hijo.test.ts`

### L27-c · Un solo verbo y «Revisar las N» (C443 y C446)
- **Archivos:**
  - `lib/textos.ts`: `generar` de los accesos de «Hoy» (cerca de :5216), los textos del repaso y `BANCO_EN_ARMAR.revisar` si hace falta;
  - `components/docente/accesos-grandes.tsx`;
  - `components/subject-content.tsx` (:1088 y :1112) con sus tests;
  - el componente de Armar donde está «Revisar las N preguntas» y su test.
  - **e2e:** buscá con `grep -rn "Generar la tarea\|'Generar'" e2e/` y avisame cuáles hay que adaptar, sin tocarlos.
- **Aceptación:**
  - «Hoy» dice «Armar tarea».
  - En el repaso, con la cantidad igual a la que llegó cargada, el botón dice «Armar la tarea». Si se sube la cantidad (va a hacer falta IA), dice «Generar la tarea».
  - Con «Solo banco», con 8 y 20 pedidas, el botón dice «Revisar las 8 preguntas».
  - AM3, LS467 y los tests de `subject-content` en verde.
- **Verificación:** `npx vitest run components/subject-content components/docente/accesos-grandes components/docente tests/textos-sin-uso.test.ts tests/voseo.test.ts`

### L27-de · La ficha, el título y el examen viejo (C444 y C445)
- **Archivos:**
  - `components/docente/ficha-alumno.tsx` y su test;
  - `app/(app)/teacher/correcciones/page.tsx` y su test;
  - `lib/extraer-preguntas.ts`, `components/docente/traer-de-examen-viejo.tsx` y sus tests;
  - `lib/textos.ts`, solo los textos nuevos: `verLoQueErro`, el título «Respuestas de {alumno}» y `vacio` del examen viejo, todos en Borrador (L27).
- **Aceptación:**
  - En la ficha, el link «Ver lo que erró» va a `urlDeRevisionDelAlumno(userId, asignacionId)`, con `min-h-11`, solo cuando hay erradas y asignación.
  - El h1 de correcciones con `?alumno=&tarea=` y sin pendientes dice «Respuestas de {alumno}». Con pendientes queda igual.
  - Un archivo de 0 bytes en el examen viejo muestra `vacio`.
  - Después de un error de lectura, el foco está en «Leer el examen».
- **Verificación:** `npx vitest run components/docente/ficha-alumno "app/(app)/teacher/correcciones" lib/extraer-preguntas components/docente/traer-de-examen-viejo tests/textos-sin-uso.test.ts tests/voseo.test.ts`

## Archivos en común
- `lib/textos.ts`: c toca los accesos, el repaso y el banco en Armar; de toca solo los textos nuevos de sus tres pantallas.
- **Orden de integración:** ab, de, c.

## Para Mauro
- **C443:** el botón principal de «Hoy» pasa de «Generar» a «Armar tarea».
- **Textos en Borrador (L27).**
