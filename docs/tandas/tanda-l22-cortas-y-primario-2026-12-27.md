# Tanda L22 · Las cortas con un revisor al armar (medido en staging), un solo primario con la sugerencia de la docente, «Hoy» del instituto sin lecturas de más y el seguimiento que avisa del link (27/12)

Sale de lo que quedó abierto en L21 y en el informe F8 (`docs/calidad/f8-staging-2026-12-27.md`).
- **Rama:** `loop10/pre`.
- **Migraciones:** ninguna; la 085 sigue libre.
- **IA:** solo en a, con tope de USD 1,5 en Claude y 0 en Gemini, y solo en staging.
- **Textos nuevos:** ninguno.

Antes de armar la tanda se verificó:
- la vista docente con datos reales ya está (`leerVistaDelCurso` y `/teacher/institucion/seguimiento`);
- el bucle de `cursosReales` no es un N+1 real;
- no existe ningún revisor de cortas al armar. `lib/cortas-revisadas.ts` es BO3, la revisión de la docente.

## Decisiones del consejo
- **C418 (alcance):** entran a, b, c y d.
  - **Quedan afuera:**
    - elegir entre (a) y (b) de las cortas, y cualquier cambio en qué se sirve o en el armado;
    - F8 en producción, que espera la #593;
    - alargar el link o sumar «Alargar»;
    - el clic en «Generar» que gasta;
    - C347, C348 y C357;
    - partir `lib/textos.ts`.
- **C419 (la tercera vía de las cortas, medida pero no prendida):**
  - **Qué:** un revisor de cortas puro (`lib/qa/revisor-de-cortas.ts`) y un script de solo lectura que lo corre sobre las 20 cortas de F8 (semilla «f8»). Después juzga con el juez de F8 la original y la versión revisada, armada en memoria.
  - **Límites:** no escribe en la base, no toca el armado (`lib/programas-compartidos-banco*.ts`) y se niega a correr con `--env=production`.
  - **Por qué:**
    - F8 mostró que las cortas fallan por la consigna y por las aceptadas, no por la clave.
    - La opción (b) no ataca eso.
    - Mauro necesita el costo por corta.
    - No cambia nada de lo que ve la alumna.
- **C420 (cómo se lee, escrito antes de medir):** se recomienda si se cumplen las tres:
  1. retira o completa al menos 4 de las 5 que el juez marca en la original;
  2. retira como mucho el 20 % de las cortas sanas;
  3. ninguna completada vuelve con «más de una correcta», con otro error (clave o consigna, ajuste de la revisión antes de correr) ni la frena `motivoDeNoAptaParaElBanco`.
  - Las constantes van en el módulo puro, con su test, y no se tocan después de correr.
  - Con n = 20, el resultado orienta.
  - El revisor es `claude-sonnet-5-5` y el juez sigue siendo `claude-opus-5` con esfuerzo bajo.
- **C421 (un solo primario con la sugerencia de la docente):**
  - **Qué:** «Practicar estos temas» es principal solo si la alumna hizo el diagnóstico y no hay primario del día. Si la sugerencia es la principal, «Generar» pasa a secundario. Vale en los dos lugares donde se dibuja.
  - **Por qué:** sigue a C408, C413 y CD4. Es solo jerarquía visual.
- **C422 (lo del instituto se lee solo en «Hoy»):**
  - **Qué:** `leerInstituto` corta antes de cualquier consulta cuando la sección no es «Hoy».
  - **Por qué:** el acceso solo se dibuja en «Hoy».
- **C423 (el link no tapa la sugerencia vencida):**
  - **Qué:** con las dos, el acceso muestra dos líneas, con los textos que ya existen. El `href` va a la lista.
  - **Por qué:** la ventana del link puede tapar entera la de la sugerencia.
- **C424 (el seguimiento dice si el link no sirve):**
  - **Qué:** bajo el encabezado del curso, la línea del link (mismos textos y estilo que la lista) y un «Nuevo link» secundario que usa la ruta que ya existe. No lee nada de las alumnas ni alarga el plazo.
  - **Por qué:** con el link vencido, el seguimiento dice «Cuando alguien elija compartir, aparece acá.», pero nadie puede sumarse.
- **C425 (gasto):** hasta USD 1,5, solo en a. El loop queda, como mucho, en USD 9,8 de 20.

## Ítems

### L22-a · La tercera vía de las cortas, medida en staging (C419, C420)
- **Solución:**
  - **`lib/qa/revisor-de-cortas.ts`**, puro, sin base y sin IA:
    - `SISTEMA_DEL_REVISOR_DE_CORTAS`;
    - `esquemaDeLaRevision` (zod): `{ admite_varias, ambigua, falta_informacion, faltan_aceptadas: string[] (máx. 5), motivo }`;
    - `parsearRevision`, que devuelve null si la forma no es la esperada;
    - `accionDeLaRevision`, que decide por las banderas: retirar si `ambigua || faltaInformacion`; completar si hay `faltanAceptadas` nuevas; si no, dejar;
    - `aplicarRevision(pregunta, revision)`, que suma aceptadas sin duplicar, comparando con `normalizeAnswerText` (`lib/short-answer-grading.ts:92`);
    - las constantes de C420 y `leerLaTerceraVia(resumen)`.
  - **`scripts/revisar-cortas-del-banco.ts`**:
    - toma la muestra de F8 (`--semilla=f8 --n=80`) y se queda con las `short_answer`;
    - con `--todas`, revisa todas las cortas servibles, solo para la tasa de retiro;
    - por corta hace: (1) el revisor; (2) el juez de F8 sobre la original; (3) si quedó completada, el juez y `motivoDeNoAptaParaElBanco` sobre la revisada;
    - el tope funciona como en F8: peor caso antes de cada llamada, sin reintentos, `--tope-usd` como máximo 1,5;
    - `generateObject` directo, sin fila en `ai_usage_log`;
    - el JSON va a `rutaDeSalida`;
    - imprime los USD por corta;
    - usa `soloLectura` y `argumentosConEntorno`;
    - se niega con `--env=production`.
  - **`scripts/medir-banco-del-programa.ts`:** solo exportar `leerBanco` y el tipo `Fila`.
  - **La corrida la hace el lead**, desde la carpeta principal con el código de `loop10/pre`: primero `--estimar` y después `--correr --tope-usd=1.5`.
- **Archivos:** los dos nuevos con sus tests, los dos `export` y `docs/calidad/f8-cortas-tercera-via-2026-12-27.md`, este último solo con agregados.
- **Aceptación:**
  - con un juez y un revisor de mentira, la acción sale de las banderas;
  - completar no duplica aceptadas, aunque cambien las mayúsculas o las tildes;
  - con `--env=production` tira antes de leer la base;
  - el tope corta antes de pasarse;
  - una sentencia que no sea SELECT tira;
  - el informe trae: retiradas, completadas y dejadas; cuántas de las marcadas se atacan; los retiros de cortas sanas; la re-juzgada de las completadas con Wilson; las que frenan las reglas; los USD por corta; el gasto; y la lectura de C420;
  - no entran enunciados ni el JSON;
  - el gasto no pasa de USD 1,5.
- **Verificación:** `npx vitest run lib/qa/revisor-de-cortas.test.ts scripts/revisar-cortas-del-banco.test.ts scripts/medir-banco-del-programa.test.ts lib/qa/muestra-banco.test.ts tests/sin-secretos.test.ts`
- **Riesgos:**
  - Si el banco cambió, la muestra no es la misma: el script imprime los ids.
  - Con n = 20, el intervalo es ancho.
  - El juez puede tener sesgo. Por eso el revisor es otro modelo y la original se vuelve a juzgar.

### L22-b · Un solo primario con la sugerencia de la docente (C421)
- **Problema:**
  - `components/autodidacta/sugerencia-del-docente.tsx:33`: el botón es principal siempre que `hizoDiagnostico`.
  - `app/(app)/autodidacta/[id]/page.tsx:537`: la página no mira `hayPrimarioDelDia`.
  - `components/autodidacta/compartir-con-el-docente.tsx:289`: el segundo lugar donde se dibuja, con la misma regla.
  - `page.tsx:440`: «Generar» solo mira `hayPrimarioDelDia`.
- **Solución:**
  - `SugerenciaDelDocente` suma `secundario?: boolean`, con la variante `hizoDiagnostico && !secundario ? 'principal' : 'secundario'`. `CompartirConElDocente` la pasa.
  - En la página:
    - `sugerenciaPrincipal = !portal && materia.hizoDiagnostico && !hayPrimarioDelDia && puedeGenerar(acceso,'practica') && !topeDe('medida')`, sin `generando`;
    - `secundario={!sugerenciaPrincipal}` en los dos lugares;
    - «Generar» con `secundario={hayPrimarioDelDia || (Boolean(sugerenciaDelServidor) && sugerenciaPrincipal)}`.
- **Archivos:**
  - `app/(app)/autodidacta/[id]/page.tsx`, con un test nuevo `page.l22b.test.tsx` y los tests de la página que se rompan;
  - `sugerencia-del-docente.tsx` y su test;
  - `compartir-con-el-docente.tsx` y `compartir-con-el-docente-sugerencia.test.tsx`.
  - No toca `lib/textos.ts`.
- **Aceptación:**
  - Con el primario de «Para hoy» y una sugerencia, la sugerencia y «Generar» quedan secundarios.
  - Con la práctica de hoy hecha y fuera de la semana del final, la sugerencia es principal y «Generar» secundario.
  - Sin diagnóstico, la sugerencia es secundaria (CI6b).
  - Sin cupo, como hoy.
  - En el portal, nada cambia.
  - Como mucho, un principal habilitado en el DOM.
- **Verificación:** `npx vitest run "app/(app)/autodidacta" components/autodidacta/sugerencia-del-docente components/autodidacta/compartir-con-el-docente components/autodidacta/practicar-a-medida components/autodidacta/semana-del-final tests/sistema-de-diseno.test.ts tests/regiones-vivas-montadas.test.ts tests/region-vacia-ultimo-hijo.test.ts`
- **Riesgos:** con resultados y sin consentimiento respondido, «Generar» puede quedar primario al lado de la tarjeta, que es un caso raro. `e2e/ci3-sugerencia.spec.ts` lo adapta qa.

### L22-c · «Hoy» del instituto: leer solo ahí, y que el link no tape la sugerencia (C422, C423)
- **Problema:**
  - `app/(app)/teacher/page.tsx:101-140`: `leerInstituto` corre en todas las secciones, aunque `hoy` ya está calculado en `:70`.
  - `components/docente/panel-del-docente.tsx:73-79`: `detalleDelLink ?? …` deja afuera la sugerencia vencida. Pasa lo mismo con el `href` en `:84`.
- **Solución:**
  - Si `!hoy`, `leerInstituto` devuelve vacío antes de la primera consulta.
  - En el panel, con link y sugerencias vencidas, dos `<span className="nota block">`: `detalleDelLink` y `enHoy.vencida(curso)` o `enHoy.vencidas(n)`. El `href` va a la lista.
- **Archivos:**
  - `app/(app)/teacher/page.tsx` y `page.test.tsx`;
  - `components/docente/panel-del-docente.tsx`, `panel-del-docente.l21b.test.tsx` y `panel-del-docente.cr2.test.tsx`.
- **Aceptación:**
  - Con `?seccion=tareas`, `alumnos`, `materias`, `?vista=grupos` y `?agregar=1`, no se llama a `cursosDisponibles`, `miInstitucion`, `sugerenciasDeMisCursos` ni `cursosDeLaDocente`.
  - Sin sección y con `?seccion=hoy`, como hoy.
  - Con un link vencido hace 2 días y una sugerencia vencida, se nombran las dos.
  - Solo con la sugerencia, como hoy (`#sugerir`).
  - No aparece ningún dato de alumnas y `lib/avisos-docente*.ts` no cambia.
- **Verificación:**
  - `npx vitest run "app/(app)/teacher/page.test.tsx" components/docente/panel-del-docente tests/supuestos-institucion.test.ts tests/sistema-de-diseno.test.ts tests/textos-sin-uso.test.ts`
  - `RELOJ_DE_PRUEBA=2027-01-15 npx vitest run --config vitest.reloj.config.ts components/docente/panel-del-docente "app/(app)/teacher/page.test.tsx"`

### L22-d · El seguimiento dice si el link del curso no sirve (C424)
- **Problema:**
  - `app/(app)/teacher/institucion/seguimiento/page.tsx:58`: ya lee `cursosDeLaDocente`, pero no le pasa el link a `SeguimientoDelCurso` (`:145-163`).
  - `components/institucion/seguimiento/seguimiento-del-curso.tsx`: el encabezado (`:170-175`) no dice nada del link, y en `:238-239` dice «Cuando alguien elija compartir…» aunque el link haya vencido.
  - El patrón ya está en `components/institucion/cursos-docente.tsx:253-260`, con los textos de `CURSOS_INSTITUTO.docente.link` (`porVencer`, `vencido`, `nuevo`, `generando`, `error`). La ruta es `PATCH /api/teacher/institucion/cursos/[id]` con `{ accion: 'renovar_link' }`, como en `components/institucion/quitar-alumno.tsx:41-45`.
- **Solución:**
  - La página calcula en el servidor `estadoDelLinkDelCurso(cursoActivo, new Date())` y pasa `linkDelCurso={{ estado, venceEl }}` como string.
  - El componente muestra bajo el encabezado:
    - con `vencePronto` o `vencido`, una línea con `Clock` en `text-texto`;
    - con `vencidoViejo`, la línea en `text-texto-suave`, sin ícono;
    - en los tres casos, «Nuevo link» secundario. Si sale bien, muestra el `setLink` y el bloque `linkNuevo` que ya existen, y el estado pasa a `vigente`.
- **Archivos:**
  - la página del seguimiento y su `page.test.tsx`;
  - `seguimiento-del-curso.tsx` y su test.
  - No toca `lib/textos.ts`, la ruta ni `lib/cursos-institucion*.ts`.
- **Aceptación:**
  - Con el reloj fijo:
    - si vence en 3 días, «El link vence el …» y «Nuevo link»;
    - si venció hace 20 días, `link.vencido` en suave;
    - si está vigente a 20 días, nada.
  - Con 200, se ve `[data-link-nuevo]` y la línea se va. Con error, `role="alert"` con `link.error`.
  - `leerVistaDelCurso` no cambia.
- **Verificación:**
  - `npx vitest run "app/(app)/teacher/institucion" components/institucion/seguimiento lib/cursos-institucion.test.ts tests/vista-del-curso-guardian.test.ts tests/supuestos-institucion.test.ts tests/consentimiento-de-curso-guardian.test.ts tests/sistema-de-diseno.test.ts tests/textos-sin-uso.test.ts tests/esperas-en-tests.test.ts`
  - `RELOJ_DE_PRUEBA=2027-01-15 npx vitest run --config vitest.reloj.config.ts components/institucion/seguimiento`
- **Riesgos:** `e2e/bz-seguimiento.spec.ts` lo adapta qa.

## Archivos en común
- No se pisan:
  - a: `lib/qa`, `scripts` y `docs/calidad`;
  - b: autodidacta;
  - c: `/teacher` y el panel;
  - d: el seguimiento.
- Ninguno toca `lib/textos.ts`.
- **Orden de integración:** c, d, b y a. La corrida de a se hace después de integrarlo.
- **Al final:**
  - `npm test`;
  - `npm run build`;
  - el reloj con las tres fechas;
  - qa con `ci3`, `cr2`, `co2` y `bz-seguimiento`.

## Para Mauro
- **Las cortas:** con L22-a te van a llegar tres opciones con números: (a) dejar de servirlas; (b) verificar las numéricas al armar, que no ataca lo que se vio; (c) un revisor al armar, con su costo por corta y cuántas se pierden. Mientras no decidas, producción sigue igual.
- **C421:** la sugerencia de la docente le deja el principal a «Para hoy». Se revierte con un commit.
- **C424:** el seguimiento avisa y permite armar un link nuevo. Alargar el link sigue siendo tuyo.
