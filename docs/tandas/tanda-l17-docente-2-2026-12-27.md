# Tanda L17 · Segunda vuelta docente (27/12, 04:51)

Sale de la segunda vuelta de ux-ui por el lado docente, después de L14 a L16: `loop9/pre` en :3100, a 390 y 1280. Rama `loop9/pre`, sin migraciones ni IA. Los textos nuevos van en Borrador (L17).

## Decisiones del consejo
- **C387:** entran las trabas 1 a 5 y la 7. Las menores también: el enlace del repaso con `temas=Importadas` y el formato de los criterios al importar.
- **C388 (traba 6):** el aviso de fin de plan le dice «un curso» a la docente particular, pero es texto de un plan y de su cupo. El consejo no decide eso, así que va a «Para Mauro» con la propuesta: «Después seguís gratis con hasta 2 alumnos».
- **C389 (traba 8, cuentas sin modalidad):** el menú dice «Cursos» y el contenido, «grupos». No se toca ahora: hace falta revisar la regla de `lib/navegacion.ts` y cuántas cuentas sin modalidad hay en producción (es un agregado de solo lectura). Queda para L18. Para las particulares y las de curso, la traba 8 queda cerrada con esta vuelta.
- **C390 (materia sin nivel ni año):** solo les pasa a materias viejas. Entra únicamente la bajada del paso 1: «Primero decinos nivel y año. Después subís el programa.».

## Ítems
- **L17-a · Corregir sin dar por terminada la tarea antes de tiempo** (`components/docente/correcciones.tsx`, `components/docente/filtro-de-revision.tsx`, la página de correcciones).
  - Al confirmar, si quedan respuestas del mismo alumno en la misma tarea, el aviso dice que la nota es parcial: «Guardada. Todavía falta 1 respuesta de Ana en esta tarea: la nota puede cambiar.».
  - Con el filtro por alumno aparece «Volver a la ficha de Ana», también junto al aviso final.
  - Al corregir lo último, el título pasa a «Ya corregiste todo lo de Ana», sin recargar.
  - **Criterio de aceptación:**
    - un test con 2 largas de la misma tarea: después de la primera, el aviso es el parcial; después de la segunda, el de siempre;
    - el enlace lleva a la ficha;
    - el título cambia en vivo.
- **L17-b · El plan oficial con una materia que no está en el plan** (`teacher-subject-wizard.tsx`, `seccion-plan-oficial.tsx`).
  - Si el nombre no está en el plan del año, aparece «{materia} no está en el plan oficial de {año}. Elegí la más parecida o escribí tus temas.», junto con «Escribirlo yo».
  - «No se encontraron temas…» sale solo si se buscó algo.
  - El buscador se oculta mientras no haya ejes.
  - Va además la bajada del paso 1 de C390.
  - **Criterio de aceptación:** tests de los tres casos y del texto del paso 1.
- **L17-c · Lo que erró, sin repetidas** (`components/docente/preguntas-erradas.tsx` y `lib/banco-a-tarea.ts`).
  - Las respuestas se agrupan por pregunta: una tarjeta con «La erró 60 veces» y la última respuesta marcada.
  - El encabezado cuenta preguntas («1 pregunta errada»), y el botón del repaso sube arriba de la lista.
  - El enlace del repaso no lleva `temas=Importadas`: se usa `CATEGORIA_POR_DEFECTO` de `lib/importar-moodle-constantes.ts`.
  - **Criterio de aceptación:**
    - un test con la misma pregunta errada en 3 intentos da 1 tarjeta con «La erró 3 veces» y la última respuesta;
    - el conteo coincide con el botón;
    - el enlace no trae «Importadas».
- **L17-d · Armar el repaso sin pedir tema, y los nombres al importar** (`components/subject-content.tsx` e `importar-de-moodle.tsx` con sus textos).
  - Si `sePuedeSinTema` y no hay ningún tema elegido, la tarjeta dice «Con las N del Banco» y la bajada, «Ya podés seguir. Elegir temas es opcional.».
  - Al importar, el nombre por defecto pasa a «Importadas de Moodle · {materia} · {d/m}».
  - Si un ensayo no trae criterios, el aviso explica el formato: «Escribilos así: Criterios: uno; dos; tres.».
  - **Criterio de aceptación:** tests de los tres.

## Revisión (27/12)
La revisión no encontró bloqueantes.
- **C391 (L17-c):** la consulta de lo que erró trae una fila por pregunta, con cuántas veces se erró. El tope pasa a contar preguntas.
- **C392:**
  - **L17-a:**
    - el aviso parcial compara por `alumnoId`, para que no lo confundan dos homónimos;
    - cuenta también las cortas en espera de esa tarea;
    - el título en vivo usa un contexto que le informan las dos listas, en vez del `MutationObserver`.
  - **L17-c:**
    - el texto pasa a «La última vez que la erró marcó»;
    - las respuestas se agrupan por consigna y correcta, sin el índice, que es el lugar entre las respondidas.
- **C393 (L17-b):**
  - «No está en el plan» aparece solo si la materia no tiene unidades;
  - con cero ejes sale «No encontramos temas del plan…».
- **Para Mauro:** que «Por tema» de Mi progreso y «Por unidad» se publiquen juntos. La primera es de B y todavía dice «Flojo».
- **C394 (lo que iba a ser L18):** «Cursos» en la barra fue una decisión de AN1, y AT3 la alineó en la miga. Para que una cuenta sin modalidad vea «Grupos» habría que revertir esa decisión de producto. No se toca: queda en «Para Mauro», que ya lo tiene anotado.
