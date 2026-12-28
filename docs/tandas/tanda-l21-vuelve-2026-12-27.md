# Tanda L21 · La alumna vuelve por su calendario, el link del curso avisa antes de vencer, F8 ensayada y el reloj adelantado (27/12)

Sale de lo que quedó abierto en L18 y en L20 y de la cola del roadmap, siguiendo el orden de foco del encargo del 19/12.
- **Rama:** `loop10/pre`.
- **Migraciones:** ninguna; la 085 sigue libre.
- **IA real:** solo en c, con tope de USD 2 en Claude y 0 en Gemini.
- **Textos nuevos:** solo los de b, en Borrador (L21).

Antes de entrar, se verificó que estos candidatos ya estaban hechos:
- los `#ancla` de la nota 8 de B;
- el filtro de correcciones por alumno (L15-a);
- la cuenta del alumno ante la invitación (L10);
- `conLinkVigente` en el admin;
- `com4d` y `com5`, que ya se saltean cuando les falta lo que piden.

## Decisiones del consejo
- **C411 (alcance):** entran a, b, c y d.
  - **Quedan afuera**, porque son de Mauro o esperan algo:
    - «Quitar» a una docente del portal (C348);
    - las tareas al curso (C347);
    - alargar el plazo del link del curso, que es una decisión de seguridad;
    - el stock del banco con las marcadas (C357), que cambia el gasto;
    - el clic en «Generar» que gasta una práctica, que es cupo;
    - F8 en producción, que espera la #593;
    - partir `lib/textos.ts`.
- **C412 («Agendar» a la vista cuando se pone o cambia la fecha):**
  - **Qué:** cuando la fecha se pone por primera vez o se cambia en esta visita, `AgendarExamen` sale en el encabezado, junto al aviso que ya existe (`agendarNueva` o `agendarDeNuevo`), y no en el plegado. Nunca sale dos veces. Al recargar, vuelve al plegado.
  - **Por qué:** el `.ics` (`lib/calendario-del-examen.ts:115-128`) es el único recordatorio fuera de la app, porque a las alumnas no les mandamos mails (C20 y C340). Desde L18, quien pone la fecha por primera vez no lo ve. Se le preguntó a Mauro en L18 y en L20. Es mover un botón que ya existe y se revierte con un commit.
- **C413 (un solo botón primario en la materia propia):**
  - **Qué:** «Generar», en «Elegí qué practicar», pasa a secundario en dos casos: cuando la página ya muestra el primario de la acción del día, y cuando no hay resultados y el diagnóstico se puede hacer. En el portal no cambia nada.
  - **Por qué:** sigue a C408 y a CD4, y es la pregunta para Mauro de L20. Solo cambia la jerarquía visual, no lo que se cobra.
- **C414 (el link del curso avisa antes de vencer):**
  - **Qué:** el aviso empieza 5 días antes del vencimiento y sigue hasta 7 días después, la misma ventana que CR2. Sale en la lista de cursos y en el acceso «Cursos del instituto» de «Hoy». No pasa por `lib/avisos-docente*.ts` (C346), no lee nada de las alumnas y no alarga el plazo.
  - **Por qué:** el link dura 30 días (`lib/cursos-institucion.ts:8`). En plena cursada del piloto, un curso deja de sumar alumnas sin que la docente se entere.
- **C415 (F8 ensayada en staging):**
  - **Qué:** se corre con los mismos parámetros que en producción (80 servibles, 10 marcadas) y un tope de USD 2. Las reglas de lectura de C359 quedan como están y no se retira nada (C361). El foco está en las respuestas cortas.
  - **Por qué:** en producción hay una sola corrida, sin reintentos, y `--correr` nunca se ejecutó. Las cortas no pasan por el verificador (`lib/verificar-pregunta.ts:49`) y son el 25 % del banco.
- **C416 (el reloj adelantado, aparte y para siempre):**
  - **Qué:** una configuración de vitest aparte que adelanta solo `Date` a `RELOJ_DE_PRUEBA`. Se barren tres fechas: 2/1, 15/1 y 2/3/2027.
  - **Por qué:** el reloj ya puso la suite en rojo dos veces (#589 y `ceacc405`).
- **C417 (gasto):** USD 2, solo para c. El loop queda en unos USD 9,7 de 20.

## Ítems

### L21-a · «Agendar» a la vista y un solo primario (C412, C413)
- **Problema:**
  - `app/(app)/autodidacta/[id]/page.tsx:569`: el `alGuardar` de `PonerLaFecha` hace `setFechaCambiada(false); setFechaNueva(false)`.
  - `components/autodidacta/agendar-examen.tsx:30`: `AvisoDeAgendar` aparece solo con `fechaCambiada || fechaNueva`.
  - `page.tsx:708-718`: `AgendarExamen` aparece solo dentro del plegado.
  - `components/autodidacta/practicar-a-medida.tsx:320-326`: «Generar» es primario siempre.
- **Solución:**
  - En `alGuardar` de `PonerLaFecha`, `setFechaNueva(true)`.
  - Con `fechaCambiada || fechaNueva`, `<AgendarExamen …/>` va en el encabezado, después de `AvisoDeAgendar`, y no en el plegado.
  - Una prop `secundario?: boolean` en `PracticarAMedida`, que pone `variante="secundario"` en «Generar».
  - La página calcula `hayPrimarioDelDia`, que vale `true` en dos casos:
    - con resultados, cuando se dibuja el primario de «Para hoy»;
    - sin resultados, cuando el diagnóstico se puede hacer: `puedeGenerar(acceso,'diagnostico') && !topeDe('diagnostico') && !diagnosticoUsado && diag.preguntas > 0`.
  - En el portal, siempre `false`.
- **Archivos:**
  - `app/(app)/autodidacta/[id]/page.tsx`, con un test nuevo `page.l21a.test.tsx` y los tests de la página que se rompan;
  - `components/autodidacta/practicar-a-medida.tsx` y su test;
  - `components/autodidacta/agendar-examen.tsx` y su test, solo si hace falta.
  - No toca `lib/textos.ts`.
- **Aceptación:**
  - Al guardar la fecha por primera vez, `[data-agendar-examen]` queda fuera de `[data-ajustes-de-la-materia]`, una sola vez, con `agendarNueva`.
  - Al cambiarla, lo mismo, con `agendarDeNuevo`.
  - Si en la visita no se cambió nada, el botón está solo en el plegado.
  - Con el primario de «Para hoy», «Generar» es secundario; con la práctica de hoy hecha, vuelve a ser primario.
  - Sin resultados y con el diagnóstico disponible, «Generar» es secundario; con el diagnóstico usado, primario.
  - En el portal, «Generar» siempre es primario.
- **Verificación:** `npx vitest run "app/(app)/autodidacta" components/autodidacta/practicar-a-medida components/autodidacta/agendar-examen components/autodidacta/poner-la-fecha tests/sistema-de-diseno.test.ts tests/regiones-vivas-montadas.test.ts tests/region-vacia-ultimo-hijo.test.ts tests/textos-sin-uso.test.ts`
- **Riesgos:**
  - `e2e/cg1-calendario.spec.ts:117-166` (CK2) busca el botón dentro del plegado. Lo adapta qa.
  - `sePuedeAgendar` sigue mandando.

### L21-b · El link del curso avisa antes de vencer (C414)
- **Problema:**
  - `components/institucion/cursos-docente.tsx:245`: un link a 2 días de vencer se ve igual que uno nuevo.
  - `:224`: el orden solo tiene en cuenta la sugerencia vencida.
  - `app/(app)/teacher/page.tsx:99-121`: `leerInstituto` solo lee las sugerencias.
  - `components/docente/panel-del-docente.tsx:55-63`: el detalle solo habla de sugerencias.
  - `cursosDeLaDocente` (`lib/cursos-institucion-server.ts:64-84`) ya trae `linkVigente` y `venceEl`. Un link solo se revoca al cerrar el curso, así que en un curso abierto `!linkVigente` quiere decir que venció.
- **Solución:**
  - En `lib/cursos-institucion.ts`:
    - una función pura `estadoDelLinkDelCurso({ linkVigente, venceEl }, ahora)`, que devuelve `'vigente' | 'vencePronto' | 'vencido' | 'vencidoViejo'`;
    - la constante `DIAS_DE_AVISO_DEL_LINK = 5`.
  - **En la lista:** `vencePronto` y `vencido` van primero. La línea va en `text-texto`, con un ícono de reloj, y dice «El link vence el {fecha}. Armá uno nuevo y volvé a pasarlo.»; si venció, se usa el texto que ya existe.
  - **En «Hoy»:**
    - `leerInstituto` suma `linksPorVencer: { cursoId, curso, estado }[]` en el mismo `try`. Si falla, queda como hoy.
    - En `PanelDelDocente`, el aviso del link va antes que el de la sugerencia, con la marca de CR2.
    - Los textos son `linkPorVencer(curso, fecha)`, `linkVencido(curso)` y `linksPorVencer(n)`, y el `href` es `/teacher/institucion/cursos`.
  - Los textos van en Borrador (L21), en `CURSOS_INSTITUTO.docente.link` y `.enHoy`.
- **Archivos:**
  - `lib/cursos-institucion.ts` y su test;
  - `components/institucion/cursos-docente.tsx` y su test;
  - `app/(app)/teacher/page.tsx` y `page.test.tsx`;
  - `components/docente/panel-del-docente.tsx` y un test nuevo, `panel-del-docente.l21b.test.tsx`;
  - `lib/textos.ts`, solo esos dos bloques.
- **Aceptación:**
  - Con el reloj fijo, un link que vence en 3 días queda primero y con la línea nueva. Uno que vence en 20 días se ve como hoy.
  - En «Hoy», un link vencido hace 2 días marca el acceso y nombra el curso. Uno vencido hace 10 días no.
  - Si hay link por vencer y sugerencia vencida, el detalle habla del link.
  - Si la lectura falla, «Hoy» queda como hoy.
  - No aparece ningún dato de alumnas y `lib/avisos-docente*.ts` no cambia.
- **Verificación:** `npx vitest run lib/cursos-institucion.test.ts components/institucion/cursos-docente "app/(app)/teacher/page.test.tsx" components/docente/panel-del-docente tests/supuestos-institucion.test.ts tests/vista-del-curso-guardian.test.ts tests/textos-sin-uso.test.ts tests/voseo.test.ts tests/sistema-de-diseno.test.ts`

### L21-c · F8 ensayada en staging (C415)
- **Qué se corre:**
  1. `--estimar`.
  2. `--correr --tope-usd=2`, con los valores por defecto: `--n=80`, `--marcadas=10` y el juez de siempre.
  - Desde la carpeta principal, para que cargue su entorno de staging, y con el código de `loop10/pre`: `npx tsx .claude/worktrees/<wt>/scripts/medir-banco-del-programa.ts --env=staging …`.
  - Nadie lee, copia ni imprime `.env*`.
  - El JSON queda en la carpeta temporal.
- **Qué entra al repo:** solo `docs/calidad/f8-staging-2026-12-27.md`, con agregados:
  - la tasa y el intervalo de Wilson por tipo;
  - la lectura de C359;
  - el cruce con las marcadas;
  - el gasto;
  - las fallas del propio script.
  - No se cambian umbrales ni reglas. Si aparece un bug del script, se arregla aparte, en L21-c1.
- **Aceptación:**
  - el gasto no pasa de USD 2 y queda anotado;
  - cada tipo tiene su lectura, y la de `short_answer` está explicada;
  - en el repo no entran enunciados ni el JSON;
  - queda escrito si el script se puede correr tal cual en producción.
- **Verificación:** `npx vitest run scripts/medir-banco-del-programa.test.ts lib/qa/muestra-banco.test.ts tests/sin-secretos.test.ts`
- **Riesgos:** el banco de staging salió de lotes de prueba, y el informe lo dice. Con unas 20 cortas, el intervalo queda ancho.

### L21-d · El reloj adelantado (C416)
- **Solución:**
  - Un archivo nuevo, `vitest.reloj.config.ts`, que es `mergeConfig` de la base más `setupFiles: ['./tests/reloj-adelantado.ts']`.
  - Un archivo nuevo, `tests/reloj-adelantado.ts`, que:
    - lanza un error si falta `RELOJ_DE_PRUEBA`;
    - en `beforeEach`, si `!vi.isFakeTimers()`, hace `vi.useFakeTimers({ toFake: ['Date'], now: new Date(RELOJ_DE_PRUEBA), shouldAdvanceTime: true })`;
    - en `afterEach`, desinstala solo lo que instaló él.
  - El barrido se corre con tres fechas.
  - Los tests de A que fallen se arreglan fijando la hora o pasando `ahora`, sin cambiar lo que comprueban.
  - Los de B se listan en un § nuevo de `para-equipo-b.md`.
- **Archivos:**
  - los dos nuevos;
  - los tests de A que fallen;
  - el § de `para-equipo-b.md`.
  - **No se tocan:**
    - `vitest.config.ts`, `tests/setup-vitest.ts`, `package.json` ni `e2e/`;
    - los tests de las carpetas de a y de b, hasta que a y b estén integrados.
- **Aceptación:**
  - la suite de siempre no cambia;
  - con cada fecha, los de A dan verde, salvo los de B listados;
  - un test con `setTimeout` real no se cuelga;
  - si fallan más de 30 archivos de A, se frena y se avisa.
- **Verificación:** `RELOJ_DE_PRUEBA=2027-01-02 npx vitest run --config vitest.reloj.config.ts --maxWorkers=2` (y lo mismo con 2027-01-15 y 2027-03-02), más `npx vitest run tests/esperas-en-tests.test.ts`.

## Archivos en común
- **Integración:** c, b, a, d, en ese orden.
- **Al final:**
  - `npm test` completo;
  - `npm run build`;
  - qa con `cg1` y con L13.1-a.

## Para Mauro
- **C412 y C413:** las tomó el consejo; cada una se revierte con un commit. Lo de «Un clic en Generar gasta una práctica» sigue siendo tuyo.
- **El link del curso:** ahora avisa, pero sigue durando 30 días. Hay tres opciones: alargarlo a 60 o 90 días; sumar un «Alargar» que mueva solo la fecha de vencimiento, sin cambiar el link; o dejarlo como está. Es una decisión de seguridad.
- **F8:** con el ensayo te llega la decisión de las cortas con números: (a) dejar de servirlas o (b) verificar las numéricas al armar. La corrida en producción espera a la #593.
- **Textos en Borrador (L21):** los de b.
- **Siguen abiertos:** C348, C347, C357 y la excepción de C123, que vence sola el 1/1/2027.
