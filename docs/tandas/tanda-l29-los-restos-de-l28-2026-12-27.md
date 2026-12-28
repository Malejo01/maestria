# Tanda L29 · Los restos de L28: el foco al cancelar, «grupo» en toda la coordinación, un aviso que no se contradice (27/12)

Sale de lo que L28 dejó afuera a propósito, según los programadores, la revisión y qa.
- **Rama:** `loop10/pre`.
- **Sin migraciones y sin IA.**
- **Textos nuevos o cambiados:** en Borrador (L29).

## Decisiones del consejo

### C454 · El foco vuelve al botón también en «Cerrar curso» y «Revocar invitación»
- **Qué cambia:** al cancelar o con Escape, el foco vuelve al botón que abrió el diálogo, como en «Quitar» y «Nuevo link» (C453). Se desvía solo si la acción se hizo.
- **Por qué:** con teclado hoy el foco cae arriba de todo y hay que volver a buscar la fila.

### C455 · «Grupo» en toda la coordinación
- **Qué cambia:** con el título en «Grupos de la institución» (C450), la bajada, la columna y el buscador pasan de «curso» a «grupo»: «Buscar un grupo», «Ningún grupo coincide» y lo que diga la tabla.
- **Qué no se toca:**
  - «Mi institución» en Mi cuenta;
  - todo lo que habla de cursos del instituto con link (otra cosa, con su propio nombre).
- **Por qué:** en una misma pantalla, «grupo» y «curso» para lo mismo confunden.

### C456 · Un solo aviso con curso del instituto y plan gratis
- **Qué cambia:** cuando la materia es de un curso del instituto y el grupo nuevo no recibiría por link (plan gratis), el aviso del instituto no dice «con otro link». Queda: «No les llega a las alumnas de tu curso del instituto. Podés exportarla a Moodle.». Debajo sigue el aviso sin link de siempre.
- **Por qué:** hoy los dos avisos se contradicen.

## Ítems

### L29-a · El foco y los textos (C454, C455 y C456)
- **Archivos:**
  - `components/institucion/cursos-docente.tsx` («Cerrar curso») y su test;
  - `components/institucion/gestion-de-la-institucion.tsx` («Revocar invitación») y su test;
  - `components/institucion/cursos-de-la-coordinacion.tsx` y `components/institucion/tabla-de-cursos.tsx` con sus tests;
  - `components/share-quiz-dialog.tsx` (solo el texto del aviso del instituto) y su test;
  - `lib/textos.ts`, solo esos textos.
- **Aceptación:**
  - Cancelar o Escape en «Cerrar curso» y en «Revocar» deja el foco en el botón que abrió el diálogo. Después de cerrar o revocar, el foco va donde iba antes.
  - En la coordinación no queda «curso» para los grupos: ni en la bajada, ni en la columna, ni en el buscador (vacío y sin resultados), ni en el nombre accesible de la tabla.
  - Con curso del instituto y `recibePorLink: false`, el aviso del instituto no dice «con otro link». Con `recibePorLink` distinto de `false`, queda como en L28.
  - Las guardias de textos, voseo y confirmaciones, en verde.
- **Verificación:** `npx vitest run components/institucion components/share-quiz-dialog tests/textos-sin-uso.test.ts tests/voseo.test.ts tests/confirmar-borrados.test.ts tests/sistema-de-diseno.test.ts --maxWorkers=1`, más `tsc`.
- **e2e:** buscá con grep los que miran «Buscar un curso», «Ningún curso coincide» o la columna «Curso» de la coordinación, y listámelos sin tocarlos.

## Para Mauro
- **Textos en Borrador (L29).**
