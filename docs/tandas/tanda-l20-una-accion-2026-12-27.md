# Tanda L20 · Una acción por pantalla, y el resumen del instituto con nombres (27/12)

Sale del recorrido de ux-ui sobre L18 y L19 en :3100, a 390 y 1280. Las capturas están en el scratchpad (`l19-ux/`), fuera del repo. La rama es `loop10/pre`, que sale de `loop9/integracion` y está en la PR #593. La tanda no trae migraciones ni IA, y los textos nuevos van en Borrador (L20).

## Decisiones del consejo
- **C406 (alcance):** entran a, b, c y d, que son los seis hallazgos importantes y los detalles de A. Quedan afuera:
  - el 12, «Unidad 1 · Temas» con temas escritos: no tiene un lugar claro en el código y se mira en otra vuelta;
  - lo de B: «Guardar con Google» antes del puntaje, en `results-screen.tsx`, se anota en `para-equipo-b.md`.
- **C407 (después de practicar, un solo botón por tema):** «Qué cambió» ofrece la práctica. «Lo que tenés que reforzar» nombra esos mismos temas sin un segundo botón. Sin cupo, esa caja no repite el motivo.
  - **Por qué:** en la captura hay dos «Practicar este tema» iguales, y sin cupo el motivo sale cuatro veces.
- **C408 (el orden en la materia propia):** «Para hoy» va antes de «Tu avance». Con resultados, el diagnóstico pasa a botón secundario. «Elegí qué practicar» llega con «Todo el programa» elegido, igual que en el portal.
  - **Por qué:** a 390, la acción del día cae detrás de la barra inferior, y el diagnóstico compite con ella como primario.
- **C409 (el resumen del instituto dice cuáles):** los programas que no se ven y los de «Otras materias» se nombran, cada uno con su enlace al programa. La fila de un programa dice su año.
  - **Por qué:** antes del piloto, el admin tiene que poder arreglarlo sin buscar uno por uno.
- **C410 (portal):** cuatro cambios.
  - Al mandar «Pedí tu materia» con errores, el foco va al primer campo que falla.
  - Al cambiar de paso, el foco va al título del paso.
  - En los resultados de una materia del portal no aparece «Volver a mi plan».
  - Sin temas a reforzar, la caja no sale naranja.

## Ítems

### L20-a · El orden de la materia propia (C408 y los detalles 9, 10 y 13)
- **Problema:**
  - `app/(app)/autodidacta/[id]/page.tsx:566`: `ResumenDeAvance` va antes de «Para hoy».
  - Con resultados, el bloque del diagnóstico (`!portal && !materia.hizoDiagnostico && conResultados`, cerca de las líneas 790-810) usa un botón primario.
  - «Elegí qué practicar» llega sin nada tildado y con «Generar» apagado.
  - En la semana del final se repite tres veces «repasá lo que tenés que reforzar» (`lib/textos.ts`, cerca de la línea 3917, `semanaDelFinal`).
  - «Ajustes y calendario» abierto deja un hueco (cerca de la línea 701).
- **Solución:**
  - Mover `{!portal && <ResumenDeAvance …/>}` debajo de la sección «Para hoy».
  - Con `conResultados`, el diagnóstico pasa a `variante="secundario"`.
  - Preseleccionar «Todo el programa» en la materia propia, igual que en el portal.
  - `sinPase`: «El simulacro viene con el pase.», sin repetir.
  - «Para hoy» no se dibuja si solo repite el tema que ya está en la caja de la semana.
  - El contenido del plegado lleva `px-4 pb-4 pt-1`, sin margen extra.
- **Archivos:**
  - `app/(app)/autodidacta/[id]/page.tsx`, salvo la línea de `<TemasAReforzar …>`, que es de b;
  - `components/autodidacta/semana-del-final.tsx`;
  - `lib/textos.ts`, solo `AUTODIDACTA.semanaDelFinal` y lo del diagnóstico;
  - los tests: `page.l20a.test.tsx` (nuevo), los que ya existen de la página y `semana-del-final.test.tsx`.
- **Aceptación:**
  - En el DOM, «Para hoy» aparece antes que «Tu avance».
  - Con resultados y sin diagnóstico, el botón del diagnóstico no es primario.
  - «Elegí qué practicar» llega con «Todo el programa» marcado y «Generar» habilitado.
  - La caja de la semana del final no repite la frase.
  - «Para hoy» no repite un tema de la caja.
- **Verificación:** `npx vitest run "app/(app)/autodidacta" components/autodidacta tests/textos-sin-uso.test.ts tests/voseo.test.ts tests/sistema-de-diseno.test.ts tests/a-reforzar-alumno-a.test.ts tests/region-vacia-ultimo-hijo.test.ts`
- **Riesgos:** los e2e `cg1`, `l13`, `ch1`, `l9-3` y `autodidacta-pase` dependen del orden. También `page.ci2.test.tsx` y `page.l18a.test.tsx`.

### L20-b · Un solo botón por tema (C407 y los detalles 8 y 11)
- **Problema:**
  - `components/autodidacta/progreso-por-unidad.tsx:44-84` y `:148` y siguientes: `TemasAReforzar` dibuja «Practicar este tema» para los mismos temas que ofrece `QueCambio`. Sin cupo, repite el motivo.
  - Sin temas, la caja sale naranja con «Seguí practicando desde tu unidad» (`lib/textos.ts`, cerca de la línea 8251).
  - `textoDelCambio`: «pasó de “A reforzar” a Regular».
- **Solución:**
  - Una prop `yaOfrecidos: string[]` en `TemasAReforzar`. Esos temas se muestran como texto, sin botón.
  - La página la pasa con los temas que `QueCambio` ofrece. Para eso exportá una función pura desde `lib/que-cambio.ts`.
  - Sin cupo, la caja no dibuja botones ni el texto del motivo.
  - Sin temas, la caja usa `bg-superficie-tarjeta` y dice «Por ahora no tenés temas para reforzar.» (Borrador L20).
  - Los dos estados van entre comillas.
- **Archivos:**
  - `components/autodidacta/progreso-por-unidad.tsx` y `lib/que-cambio.ts`, con sus tests;
  - de `app/(app)/autodidacta/[id]/page.tsx`, solo la línea de `<TemasAReforzar …>`;
  - `lib/textos.ts`, solo `AUTODIDACTA_PROGRESO`.
- **Aceptación:**
  - Con `QueCambio` ofreciendo X, en «Lo que tenés que reforzar» X no tiene botón.
  - Sin cupo, la caja no tiene botones ni el motivo.
  - Sin temas, la caja usa `bg-superficie-tarjeta` con el texto nuevo.
  - Los dos estados aparecen entre comillas.
- **Verificación:** la misma que en a, más `lib/que-cambio.test.ts`.

### L20-c · El resumen del instituto con nombres (C409)
- **Problema:** `components/admin/instituciones/editor-de-institucion.tsx:209-210` cuenta pero no nombra. La fila de `:365` no dice el año.
- **Solución:**
  - `loQueVeElPortal` también devuelve las listas `noSeVenProgramas` y `otrasProgramas`, con `{ clave, nombre }`, sin romper los conteos.
  - Debajo de cada línea va una `<ul className="nota flex flex-col">` con un enlace a `/admin/programas/<clave>` por programa (`min-h-11`, color de acción con tokens).
  - La fila muestra `[carrera, anio ? `${anio}.º año` : 'Sin año', nivel].join(' · ')`, con los textos en `ADMIN_INSTITUCIONES` (Borrador L20).
  - Si `ProgramaParaAsignar` no trae `clave`, la página la pasa.
- **Archivos:**
  - `components/admin/instituciones/editor-de-institucion.tsx` y su test;
  - `lib/portal-institucion.ts` y su test;
  - `app/admin/instituciones/[id]/page.tsx` y su test;
  - `lib/textos.ts`, solo `ADMIN_INSTITUCIONES`.
- **Aceptación:**
  - Con dos asignados sin publicar, se ven sus dos nombres con enlace.
  - La fila de un programa de 2.º año dice «2.º año».
  - Si no tiene año, dice «Sin año».
- **Verificación:** `npx vitest run components/admin/instituciones app/admin/instituciones lib/portal-institucion.test.ts tests/regiones-vivas-montadas.test.ts tests/region-vacia-ultimo-hijo.test.ts tests/enlaces-externos.test.ts tests/textos-sin-uso.test.ts tests/voseo.test.ts tests/sistema-de-diseno.test.ts`

### L20-d · El portal: el foco y «Volver a mi plan» (C410, detalles 6, 7 y 14)
- **Problema:**
  - `components/portal/pedir-materia.tsx:73-74`: al mandar con errores, el foco se queda en el botón.
  - `components/portal/lista-de-carreras.tsx`: al cambiar de paso, el foco va a `main`.
  - `components/autodidacta/mensaje-de-progreso.tsx:21`: en el portal aparece «Volver a mi plan» (`lib/textos.ts`, cerca de la línea 8233).
- **Solución:**
  - Enfocar el primer campo con error, en el orden del formulario, por `ref`.
  - Enfocar el `h2` del paso, con `tabIndex={-1}`.
  - En el portal, no mostrar ese botón: la prop o el dato que lo indique ya llega, así que hay que ver cómo lo sabe el componente.
- **Archivos:**
  - `components/portal/pedir-materia.tsx`, `components/portal/lista-de-carreras.tsx` y `components/autodidacta/mensaje-de-progreso.tsx`, con sus tests nuevos `*.l20d.test.tsx`;
  - si hace falta pasar el dato, quien dibuja `MensajeDeProgreso`, siempre que no sea `results-screen.tsx`, que es de B. Si lo es, avisá antes.
- **Aceptación:**
  - Con nombre y email vacíos, el foco queda en el primer campo.
  - Al pasar de carrera a año, el foco queda en el título del año.
  - En el portal, «Volver a mi plan» no está.
- **Verificación:** `npx vitest run components/portal components/autodidacta/mensaje-de-progreso tests/esperas-en-tests.test.ts tests/regiones-vivas-montadas.test.ts`

## Archivos en común
- `lib/textos.ts`: cada ítem escribe en su bloque.
- `page.tsx`: a se lo queda entero, salvo la línea de `TemasAReforzar`, que es de b.
- Orden de integración: c, d, b, a.

## Para Mauro
- **Textos en Borrador (L20):** el de la caja sin temas, el `sinPase` acortado y el «N.º año» de la fila.
- **Lo de L18 sigue abierto:** quien pone la fecha por primera vez no ve «Agendar». ux-ui propone mostrarlo junto a la fecha esa primera vez. ¿Lo hacemos?
