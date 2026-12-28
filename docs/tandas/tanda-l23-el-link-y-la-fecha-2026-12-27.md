# Tanda L23 · El link nuevo que avisa, «Agendar» dentro de la fecha y la primera visita de la alumna del curso (27/12)

Sale del recorrido de ux-ui por L20, L21 y L22 en :3100, a 390 y 1280 px. Las capturas quedaron fuera del repo, en el scratchpad (`l22-ux/`).
- **Rama:** `loop10/pre`.
- **Sin migraciones y sin IA.**
- **Textos nuevos:** en Borrador (L23).

## Decisiones del consejo
- **C426 (alcance):** entran a, b y c, con los hallazgos 1 a 4 y los detalles 5, 6, 7 y 9.
  - **Quedan afuera:**
    - el 8, el mismo tema ofrecido en varios lugares, porque pide decidir qué lugar manda y se mira en otra vuelta;
    - el 10, que sigue siendo cierto.
- **C427 (un link nuevo avisa antes de matar al anterior):**
  - **Qué:** el seguimiento muestra `CURSOS_INSTITUTO.docente.link.aviso`, el texto que ya usa la lista, antes de «Nuevo link» cuando el link todavía sirve (`vencePronto`). En la lista, con `vencePronto` o `vencido`, «Nuevo link» va pegado a la línea del reloj y sale de la fila de botones.
  - **Si es un solo curso,** «Hoy» lleva a su seguimiento, que muestra el link y la sugerencia. Si son varios, lleva a la lista.
  - **Por qué:** un clic invalida un link que quizá ya está repartido, y en la lista el botón que se pide queda quinto.
- **C428 («Agendar» dentro de la tarjeta de la fecha):**
  - **Qué:**
    - **Primera vez:** si la fecha se acaba de poner, el aviso y «Agendar» van dentro de la tarjeta de `PonerLaFecha`, debajo de «Listo», con el texto nuevo `agendarPrimera`. No se repiten en el encabezado.
    - **Cambio de fecha:** sigue como en C412.
    - **Fecha y sugerencia:** la fecha del examen va antes de la sugerencia de la docente.
    - **Sin cupo:** el motivo no se repite sobre «Generar» si la caja del pase lo muestra. El botón lo referencia con `aria-describedby`.
    - **Día de simulacro:** si la caja de la semana del final ya ofrece repasar, «Para hoy» no se dibuja.
  - **Por qué:** la confirmación llegaba después del pedido, el foco salteaba «Agendar» y el `.ics` es el único recordatorio fuera de la app.
- **C429 retirada (27/12, antes de implementar):** choca con C42/CH2 (`docs/tandas/tanda-ch-2026-12-20.md`), que pide la vista previa «a la vista y antes de la casilla mientras no comparte», porque la alumna «ve el dato antes de darlo». Esa es la opción más estricta para el consentimiento informado, y la fijan `compartir-con-el-docente.test.tsx` y `e2e/cg5-como-te-ve.spec.ts`. Ante la duda, se queda C42. L23-c no se hace: el hallazgo 4 queda para Mauro.
- ~~C429 (la primera visita de la alumna del curso):~~
  - **Qué:** para quien ya tiene resultados y no decidió si comparte, «Así te ve tu docente» llega plegado en un `<details>` cerrado que se puede abrir. El texto del consentimiento y la casilla quedan como están.
  - **Por qué:** en la primera pantalla no hay ninguna acción de estudio. La vista previa sigue a un clic.
  - **Para Mauro:** es parte de lo que se informa antes de consentir; se revierte con un commit.

## Ítems

### L23-a · El link en el instituto (C427, hallazgos 1 y 3, detalle 6)
- **Archivos:**
  - `components/institucion/seguimiento/seguimiento-del-curso.tsx` y su test;
  - `components/institucion/cursos-docente.tsx` y su test;
  - `components/docente/panel-del-docente.tsx`, con `panel-del-docente.l21b.test.tsx` y `cr2`.
  - Si el panel necesita el `cursoId` del curso afectado, y solo para eso: `app/(app)/teacher/page.tsx` y su test.
  - No toca `lib/textos.ts`.
- **Aceptación:**
  - En el seguimiento, con `vencePronto`, `link.aviso` aparece antes de «Nuevo link». Con `vencido` y `vencidoViejo`, no aparece.
  - En la lista, con `vencePronto` o `vencido`, «Nuevo link» es hermano de la línea del reloj y no está en la fila de botones. Con `vigente`, como hoy.
  - En «Hoy», si el link y la sugerencia son del mismo curso, o hay un solo curso afectado, el `href` es `/teacher/institucion/seguimiento?curso=<id>`. Si son varios, la lista.
- **Verificación:**
  - `npx vitest run components/institucion components/docente "app/(app)/teacher" tests/sistema-de-diseno.test.ts tests/textos-sin-uso.test.ts tests/esperas-en-tests.test.ts tests/supuestos-institucion.test.ts`
  - `RELOJ_DE_PRUEBA=2027-01-15 npx vitest run --config vitest.reloj.config.ts components/institucion components/docente`

### L23-b · La fecha y la acción del día en la materia (C428, hallazgo 2, detalles 5, 7 y 9)
- **Archivos:**
  - `app/(app)/autodidacta/[id]/page.tsx`, con un test nuevo `page.l23b.test.tsx` y los tests de la página que se rompan;
  - `components/autodidacta/poner-la-fecha.tsx` y su test;
  - `components/autodidacta/practicar-a-medida.tsx` y su test;
  - `lib/textos.ts`, solo `AUTODIDACTA.calendario.agendarPrimera`: «Agendá el examen en tu calendario para que te avise.» (Borrador L23).
  - No toca `compartir-con-el-docente.tsx`, que es de c.
- **Aceptación:**
  - Al guardar la fecha por primera vez, `[data-agendar-examen]` queda dentro de la tarjeta de `PonerLaFecha`, después de «Listo», con `agendarPrimera`. Aparece una sola vez en el DOM y no hay aviso en el encabezado. Con Tab desde «Listo», el siguiente foco es «Agendar».
  - Al cambiar la fecha, como en C412.
  - Con fecha y sugerencia, «Examen el …» aparece antes de la sugerencia en el DOM.
  - Sin cupo y con la caja del pase visible, el motivo aparece una vez menos y «Generar» tiene `aria-describedby` hacia el motivo.
  - En día de simulacro, si la caja ofrece repasar, «Para hoy» no se dibuja. El repaso espaciado sigue saliendo.
- **Verificación:** `npx vitest run "app/(app)/autodidacta" components/autodidacta tests/sistema-de-diseno.test.ts tests/regiones-vivas-montadas.test.ts tests/region-vacia-ultimo-hijo.test.ts tests/textos-sin-uso.test.ts tests/voseo.test.ts`
- **Riesgos:** los e2e `cg1` (CK2), `l13` y `by-volver`. Los adapta qa.

### L23-c · «Así te ve tu docente» plegado en la primera visita (C429, hallazgo 4)
- **Archivos:**
  - `components/autodidacta/compartir-con-el-docente.tsx` y sus tests.
  - Si hace falta un texto para el `summary`, solo en el bloque de ese componente en `lib/textos.ts` (Borrador L23). Si existe el título «Así te ve tu docente», usá ese.
- **Aceptación:**
  - Con resultados y sin decidir, «Así te ve tu docente» queda dentro de un `<details>` cerrado. El texto del consentimiento y la casilla no cambian.
  - Al abrirlo se ve lo mismo que hoy.
  - Sin resultados, o ya decidido, como hoy.
  - Las guardias de consentimiento siguen en verde, en particular `tests/consentimiento-de-curso-guardian.test.ts`. Si una guardia lo prohíbe, frenar y avisar.
- **Verificación:** `npx vitest run components/autodidacta/compartir-con-el-docente "app/(app)/autodidacta" tests/consentimiento-de-curso-guardian.test.ts tests/sistema-de-diseno.test.ts tests/textos-sin-uso.test.ts`

## Archivos en común
- `page.tsx` es solo de b.
- `lib/textos.ts`:
  - b toca `AUTODIDACTA.calendario`;
  - c, solo si hace falta, el bloque de su componente.
- **Orden de integración:** a, c, b.

## Para Mauro
- **El hallazgo 4 de ux-ui:** la alumna recién sumada a un curso, con resultados y sin decidir, no tiene ninguna acción de estudio en la primera pantalla, porque «Así te ve tu docente» va abierto antes de la casilla (C42). Hay dos opciones: plegar la vista previa, lo que acota C42 porque se consiente sin verla abierta, o subir la acción del día por encima de la tarjeta, aunque CH2 pidió no mover la tarjeta. ¿Cuál preferís? Mientras tanto queda C42.
- **Textos en Borrador (L23):** `agendarPrimera`, más el del `summary` si hace falta.
