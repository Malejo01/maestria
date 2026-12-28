# Tanda L33 · «Me preparo solo»: el día del examen y el día después (28/12)

Sale de la segunda pasada de ux-ui sobre L30, a 390, 768 y 1280 px, en claro y en oscuro. Las capturas están en el scratchpad (`l30-ux/`), fuera del repo.
- **Qué confirmó:** lo que hace L30 se cumple.
- **Qué sigue frenando:** el día del examen sin cupo y el día después del examen.
- **Condiciones:** sin migraciones y sin IA. Los textos van en Borrador (L33).

## Decisiones del consejo

### C472 · El día del examen sin cupo, el título no pide repasar
- **Qué cambia:** con `elExamen && sinCupo`, el título dice «Hoy es el examen. Abajo tenés lo que conviene mirar antes de entrar. Mucha suerte.».
- **Por qué:** el título de hoy pide repasar y no hay botón para hacerlo.

### C473 · Pasado el examen no se ofrece el diagnóstico
- **Qué cambia:** con `yaRindio`, no se muestra «Para empezar» en la materia ni «Empezar con el diagnóstico» en la tarjeta de la lista.
- **Por qué:** ya no hay plan posible, y la acción del día es «¿Cómo te fue?».

### C474 · Pasado el examen, sin pase, no hay tarjeta de simulacro vacía
- **Qué cambia:** con `yaRindio && !puedeGenerar(acceso, 'simulacro')`, la sección del simulacro no se dibuja.

### C475 · Sin cupo, lo resaltado tiene acción
- **Qué cambia:** con `sinCupo`, «Para hoy» y la caja de la semana del final dejan el marco de acción y pasan a `border border-borde bg-superficie-tarjeta`.
- **El texto:** «Ya usaste las prácticas gratis en esta materia. Podés mirar cómo vas en Mi progreso.».

### C476 · El plegado abierto no es una caja dentro de otra
- **Qué cambia:** dentro de un plegado, el `<form>` de `PracticarAMedida` va sin borde y sin relleno propios.
- **Qué no cambia:** el portal mantiene su caja.

### C477 · Sin fecha, poner la fecha es la acción del día
- **Qué cambia:** `pideLaFecha` cuenta como «otra acción del día» (C460), así que el plegado llega cerrado.
- **Qué hay que ajustar:** el e2e de L30 que esperaba el plegado abierto sin fecha.
- **Por qué:** se veían dos botones principales y la página medía unos 3450 px a 390.

### C478 · Menores
- **El foco:** el `summary` de los plegados lleva `rounded-lg`.
- **El subtítulo de la lista:** con el tope de materias alcanzado, no dice «Subí el programa o escribí los temas…».

## Para Mauro
- **Pasado el examen y sin cupo se sigue ofreciendo el pase** («El pase habilita todo: el plan completo y los simulacros»). Con cupo no se ofrece (BS2).
  - Cuándo se ofrece el pase es comercial, así que el consejo no lo toca.
  - **¿Lo saco también sin cupo?**
- **Textos en Borrador (L33).**

## L33-a · Ítem (un solo programador: todo es la misma página)
- **Archivos:**
  - `app/(app)/autodidacta/[id]/page.tsx` y sus tests;
  - `components/autodidacta/semana-del-final.tsx`, `tarjeta-de-materia.tsx` y `practicar-a-medida.tsx`, con sus tests;
  - `app/(app)/autodidacta/autodidacta-cliente.tsx`, para el subtítulo;
  - `lib/textos.ts`, solo esos textos;
  - `e2e/l30-me-preparo-solo.spec.ts`, solo los casos que cambian (C458 y C460 sin fecha).
- **Aceptación:**
  - un test por decisión, de C472 a C478;
  - los tests de L30 adaptados sin debilitarlos;
  - en verde las guardias de contraste (con el condicional literal), de sistema de diseño, de textos sin uso, de voseo y de títulos.
- **Verificación:** `npx vitest run "app/(app)/autodidacta" components/autodidacta lib/autodidacta-lista tests/contraste-de-estados.test.ts tests/contraste-sobre-fondos-de-estado.test.ts tests/sistema-de-diseno.test.ts tests/textos-sin-uso.test.ts tests/voseo.test.ts tests/titulos-de-pagina.test.ts tests/copia-oculta-en-e2e.test.ts --maxWorkers=1`, más `tsc`.

## L33-b · Lo que encontró la revisión de L33 (C480)
1. Pasado el examen, el párrafo `data-sin-evaluar` no pide hacer el diagnóstico (`!yaRindio`). Si sin esa frase el párrafo queda vacío, no se dibuja.
2. **Una sola acción principal.** Con la fecha pedida y resultados, la sugerencia de la docente no es principal, porque ya lo es el botón de la fecha.
3. **Plegado cerrado.** Pasado el examen y sin resultados, el plegado no llega abierto solo porque el diagnóstico ya no esté disponible: `open` empieza con `!yaRindio && (…)`.
4. **Caja sin marco de acción.** El día del examen, sin flojos y con cupo, la caja de la semana del final no tiene botón, así que no lleva marco de acción (mismo criterio que C475).
5. **Sin «Gratis: el diagnóstico».** Pasado el examen, el texto de lo gratis no menciona el diagnóstico (`&& !yaRindio` en el segundo argumento de `T.gratis`).

## L33-c · El tope del básico después del examen (C481)
- **Qué pasa:** pasado el examen, `T.topeDelBasico.quedan(práctica, diagnóstico, …)` todavía puede decir «… y 1 diagnóstico», igual que pasaba con `T.gratis` antes de C480.
- **Arreglo:** con `examenYaPaso(dias)`, el segundo argumento va en 0.
- **Test:** uno en `page.l33.test.tsx`, con el básico.
