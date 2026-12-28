# Tanda L24 · Un tema se ofrece en un solo lugar, «Practicar hoy» llega a algo y /practicar en tableta (27/12)

Sale de lo que L23 dejó afuera y de la nota 20 de B:
- **Detalle 8 de ux-ui:** el mismo tema se ofrece en varios lugares.
- **Sugerencia de la revisión de L23-b:** `#para-hoy` sin ancla.
- **`para-equipo-a.md` §20:** `/practicar` en tableta.

**Rama:** `loop10/pre`. **Sin migraciones y sin IA.** Los textos nuevos, si hacen falta, van en Borrador (L24).

## Decisiones del consejo
- **C430 (alcance):** entran a, b y c. El detalle 10 (link vencido sin nadie que comparta) sigue afuera porque lo que dice es cierto.
- **C431 (un tema, un lugar):**
  - **Qué:** con la sugerencia de la docente a la vista, sus temas no vuelven a ofrecerse como botón «Practicar este tema» en «Lo que tenés que reforzar», igual que C407 hizo con «Qué cambió». La sugerencia manda porque la eligió la docente y ya tiene su botón.
  - **«Práctica de hoy»** (el plan del día) se queda como está: es el plan, no una oferta suelta.
  - **Por qué:** con sugerencia, «Límites indeterminados» aparecía tres veces, con tres botones que hacían casi lo mismo.
- **C432 («Practicar hoy» llega a algo):** si «Para hoy» no se dibuja (`paraHoyVacio`, o un día de simulacro con la caja de la semana del final), `#para-hoy` lleva a la caja de la semana del final o, si no hay, a «Práctica de hoy». El ancla es la de la acción primaria del día.
  - **Por qué:** desde la lista, «Practicar hoy» dejaba a la alumna arriba de todo, sin decirle nada.
- **C433 (/practicar en tableta):**
  - **Qué:** a 768 y 1024, «Volver a Mis tareas» y «¿Qué nivel querés trabajar?» toman el mismo ancho que la tarjeta de «Preparar un examen».
  - **Por qué:** se veían con anchos desparejos (recorrido EQD6 de B). La pantalla es de A desde CD3.

## Ítems

### L24-a · Un tema, un lugar (C431)
- **Archivos:**
  - `app/(app)/autodidacta/[id]/page.tsx`, con un test nuevo `page.l24a.test.tsx`;
  - si hace falta un helper puro, `lib/que-cambio.ts` y su test.
  - `TemasAReforzar` ya recibe `yaOfrecidos`.
- **Aceptación:**
  - Con la sugerencia a la vista, cuando la dibuja el servidor o la tarjeta (`sugerenciaEnLaTarjeta`), sus temas no tienen «Practicar este tema» en «Lo que tenés que reforzar». Se dibujan con el mismo tratamiento que los de «Qué cambió».
  - Sin sugerencia, como hoy. Los de «Qué cambió» siguen excluidos.
- **Verificación:** `npx vitest run "app/(app)/autodidacta" components/autodidacta/progreso-por-unidad lib/que-cambio tests/a-reforzar-alumno-a.test.ts tests/textos-sin-uso.test.ts`

### L24-b · El ancla de «Practicar hoy» (C432)
- **Archivos:** `app/(app)/autodidacta/[id]/page.tsx`, con un test nuevo `page.l24b.test.tsx`.
- **Coordinación:** L24-a y L24-b tocan la misma página. Las hace **un solo programador, en orden**: primero a, después b.
- **Aceptación:**
  - Con `#para-hoy` y sin la sección «Para hoy», el scroll va a la caja de la semana del final si está, o a «Práctica de hoy» si no.
  - El efecto (L240-246) usa el mismo destino.
  - Con la sección, como hoy.
  - Ningún `id` se repite.
- **Verificación:** la misma de L24-a, más `tests/regiones-vivas-montadas.test.ts`.

### L24-c · /practicar en tableta (C433)
- **Archivos:** `app/(app)/practicar/practicar-cliente.tsx` (o el componente que arme esos bloques) y su test.
  - No toca lo de B fuera de `/practicar`.
- **Aceptación:**
  - Los tres bloques comparten el mismo contenedor de ancho (`max-w-…` y `mx-auto` iguales) a 768 y 1024.
  - Sin literales, solo tokens y clases del sistema.
  - Un test que fije que los tres comparten el contenedor.
- **Verificación:** `npx vitest run "app/(app)/practicar" tests/sistema-de-diseno.test.ts`

## Para Mauro
- **C431:** con la sugerencia de la docente a la vista, sus temas no repiten el botón en «Lo que tenés que reforzar». Se revierte con un commit.
