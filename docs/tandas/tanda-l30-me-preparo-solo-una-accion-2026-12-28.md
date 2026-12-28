# Tanda L30 · «Me preparo solo»: lo que la pantalla empuja tiene que existir (28/12)

Sale del recorrido de ux-ui por «Me preparo solo» en tres momentos: el primer día, a mitad de camino, y la semana del final con el día después. Fue en :3100, a 390 y 1280 px. Las capturas quedaron fuera del repo, en el scratchpad (`l29-ux/`).
- **Rama:** `loop10/pre`.
- **Sin migraciones y sin IA.**
- **Textos nuevos:** en Borrador (L30).

## Decisiones del consejo

### C457 · Sin cupo, la lista no ofrece «Practicar hoy»
- **Qué cambia:** si ya no quedan prácticas gratis en la materia, la tarjeta de la lista queda con «Abrir» y la línea «Ya usaste las prácticas gratis.».
- **Por qué:** hoy el botón principal lleva a una pantalla sin nada para practicar.
- **También en el día de simulacro sin pase (C437):** si ese día no hay cupo, tampoco se ofrece.

### C458 · Después del examen, ningún «Generar» primario
- **Qué cambia:** una vez que pasó el examen, «Generar» va como secundario.
- **Por qué:** la acción de ese día es «¿Cómo te fue?».

### C459 · La encuesta, al final y nunca en la semana del final
- **Qué cambia:** «¿Te sirvieron estas prácticas?» va al final de la página, no entre la acción del día y el resto. No se muestra mientras rige el aviso de la semana del final, el día del examen incluido.
- **Por qué:** interrumpe el estudio y, sin cupo, separa el motivo de la salida.

### C460 · «Elegí qué practicar» plegado
- **Qué cambia:** el formulario de práctica libre (unidades, cantidad, tipos y «Generar») va en un `details` con `ResumenDesplegable` y el título «Elegí qué practicar», como el bloque plegado que ya tiene la página.
- **Cuándo se abre solo:**
  - con `?practicar`;
  - mientras genera;
  - si hubo un error;
  - si no hay ninguna otra acción del día.
- **Por qué:** a 390 se lleva más de una pantalla, compite con «Práctica de hoy» y entierra el plan y el progreso.

### C461 · Sin cupo o sin pase, menos controles apagados
- **Sin pase:** el simulacro no dibuja sus tres botones apagados. Quedan el título, la descripción y la línea de que vienen con el pase.
- **Sin cupo:**
  - no se dibuja el formulario de práctica libre;
  - la caja del pase va justo debajo de «Para hoy»;
  - el motivo se dice una sola vez.
- **Por qué:** con tantos controles grises parece roto, y es lo primero que ve alguien nuevo.
- **Qué no cambia:** el precio, el texto del pase y cuándo se ofrece.

### C462 · El día del examen, en la lista
- **Qué cambia:** con 0 días, la tarjeta dice «Hoy es el examen. Mucha suerte.».
- **Para Mauro:** no ofrecer el pase el mismo día del examen es comercial. Queda como está.

### C463 · Menores
- **El plan:** las filas de repaso dicen de qué («Repaso · {temas}») cuando tienen temas.
- **La lista vacía:** «Tengo un código de mi profe» va debajo del formulario de alta, no entre el título y el formulario.

## Ítems

### L30-a · La lista (C457, C462 y la lista vacía de C463)
- **Archivos:**
  - `lib/autodidacta-lista.ts` y su test;
  - `lib/resumen-de-materias-server.ts` y su test;
  - `app/(app)/autodidacta/autodidacta-cliente.tsx` (o donde esté la sección `mis-materias`) y su test;
  - `lib/textos.ts`, solo esos textos.
- **Aceptación:**
  - Con el cupo agotado (la misma regla que usa la página de la materia; buscala y reusala, no la copies), `puedePracticarHoy` es falso y la tarjeta muestra la línea.
  - Con 0 días, la línea del examen.
  - Con `sinNinguna`, el acceso del código va después del formulario.
  - El reloj adelantado (`vitest.reloj.config.ts` con `RELOJ_DE_PRUEBA=2027-01-02`) en verde para estos archivos.
- **Verificación:** `npx vitest run lib/autodidacta-lista lib/resumen-de-materias "app/(app)/autodidacta" tests/textos-sin-uso.test.ts tests/voseo.test.ts tests/sistema-de-diseno.test.ts --maxWorkers=1`, más `tsc`.

### L30-b · La materia (C458, C459, C460, C461 y el plan de C463)
- **Archivos:**
  - `app/(app)/autodidacta/[id]/page.tsx` y sus tests (`page*.test.tsx`);
  - los componentes de esa página que haga falta tocar en `components/autodidacta/`;
  - `lib/textos.ts`, solo esos textos.
- **Aceptación:**
  - Con el examen ya pasado, ningún botón primario de generar.
  - La encuesta va como último bloque de la página y no aparece con `avisoDeLaSemanaDelFinal(dias) !== null`.
  - «Elegí qué practicar» va plegado, salvo en los cuatro casos de C460.
  - Sin pase, el simulacro no tiene botones apagados.
  - Sin cupo, no está el formulario de práctica y la caja del pase va debajo de «Para hoy». El motivo aparece una sola vez.
  - El plan dice «Repaso · {temas}».
  - LS135 en verde (región vacía como último hijo).
- **e2e:** buscá con grep los que tocan «Generar» o los tipos de pregunta en `/autodidacta/` y listámelos con el cambio que necesitan, sin tocarlos.
- **Verificación:** `npx vitest run "app/(app)/autodidacta" components/autodidacta tests/textos-sin-uso.test.ts tests/voseo.test.ts tests/sistema-de-diseno.test.ts tests/region-vacia-ultimo-hijo.test.ts --maxWorkers=1`, más `tsc`.

## Archivos en común
- `lib/textos.ts`: a toca el bloque `lista`; b, los de la materia.
- **Orden de integración:** a, b.

## Para B (`para-equipo-b.md`)
- Antes de crear la primera materia, la barra dice «Mis tareas / Practicar / Mi progreso». Después dice «Mis materias».

## Para Mauro
- **C462:** ¿se ofrece el pase el mismo día del examen? Hoy sí.
- **C460:** la práctica libre queda plegada. Es un cambio de primera vista.
- **Textos en Borrador (L30).**
