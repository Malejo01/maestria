# Tanda L41 · «Me preparo solo»: lo que se promete y lo que se ve (28/12)

**De dónde sale:** del recorrido de ux-ui después de L40, como alumna nueva y como alumna que ya lo usa. Se miró a 390 y 1280 px, en claro y en oscuro. Las capturas están en el scratchpad (`ux41/`).
- **Sin migraciones ni IA.** Los textos van en Borrador L41.
- **Contraste, teclado y errores al generar:** quedaron bien. No se tocan.

## Decisiones del consejo

| # | Qué | Prioridad | Decisión |
|---|---|---|---|
| **C533** | «Todavía no rendí» y «No aprobé» muestran «Archivando…» (`como-te-fue.tsx`, un solo `archivando`) | P1 | Guardar cuál se tocó. «Archivando…» solo para «Aprobé». La otra opción tocada dice «Guardando…» y las tres quedan deshabilitadas. Reversible. |
| **C534** | `paseExplicado` promete «todo hasta tu examen», pero el pase vale hasta el examen + 7, u hoy + 7 sin fecha (`paseHastaPara`) | P1 | Tres textos según la fecha (abajo), en Borrador L41 y a «Para Mauro», porque es comercial. Se cambia porque el texto de hoy dice algo que no pasa: se corrige el hecho, no se decide el precio ni qué incluye el pase. |
| **C535** | Con pase, en la semana del final, la lista dice «Hoy: simulacro» sin botón | P2 | Botón primario «Hacer el simulacro» a `/autodidacta/{id}#para-hoy`, con aria «Hacer el simulacro: {materia}». |
| **C536** | Sin fecha, el enlace dice «Cambiar la fecha» | P2 | «Poner la fecha del examen» cuando `fechaExamen` es null. |
| **C537** | El día después, la encuesta `post_examen` aparece 2 o 3 s tarde y empuja el contenido (CLS 0,10 a 390) | P2 | Leerla en el servidor como la de `segunda_practica` (`useEncuestaInicial`). Se mantiene BR8. |
| **C538** | Semana del final sin cupo o sin pase: la primera caja solo repite lo del encabezado y lo de abajo | P3 | Si la caja no tiene botón ni flojos propios, no se dibuja. |
| **C539** | Sin cupo, «Podés mirar cómo vas en Mi progreso» la saca de la materia | P3 | Ancla a `#progreso-unidades` con «Podés mirar cómo vas en cada unidad». |
| **C540** | La lista vacía repite dos párrafos y deja «Crear mi materia» abajo del primer pantallazo a 390 | P3 | En la vacía se saca `vacio.detalle`. |
| **C541** | El botón flotante «Algo no anduvo» tapa «Abrir» y otras acciones a 390 | P3 | Es global. Primero se averigua de quién es: si es de B (deuda o accesibilidad), va a `para-equipo-b.md`; si es de A, se corre en el celular con un margen inferior en las listas. |

### Los tres textos de C534 (Borrador L41)
- **Fecha futura:** «Con el pase tenés simulacros y seguís practicando hasta 7 días después de tu examen.»
- **Sin fecha:** «Con el pase tenés simulacros y seguís practicando por 7 días. Si ponés la fecha del examen, vale hasta 7 días después.» Antes de dejarlo, comprobar en `lib/autodidacta.ts` que poner la fecha después de pagar corre el pase. Si no lo corre, sacar la segunda frase.
- **El día del examen:** «Con el pase tenés simulacros y seguís practicando por 7 días.»

## Aceptación
Cada ítem tiene un test de componente o de función que falla antes del cambio. C537 lleva un e2e que mide que la encuesta ya está en el HTML del servidor. Corren `tsc`, las áreas y `tests/`.

## No cubierto (para otra vuelta)
- El tope del básico del instituto: en `:3100` el piloto está vigente.
- El foco mientras «Armando tus preguntas…».
