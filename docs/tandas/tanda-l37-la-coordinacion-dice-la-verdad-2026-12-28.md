# Tanda L37 · La coordinación: decir la verdad y empezar por lo suyo (28/12)

**De dónde sale:** del recorrido de ux-ui por la coordinación del instituto, como coordinación, docente del instituto y admin.
- **Cómo:** a 390 y 1280 px, más el modo oscuro, con las llaves institucionales prendidas.
- **Capturas:** en el scratchpad (`coord-ux/`).

**Sin migraciones ni IA.** Los textos van en Borrador L37.

**Fuera de esta tanda:**
- **Para Mauro (comercial):** la docente de un instituto ve «Terminó tu prueba» y el bloqueo del plan. ¿Las docentes de un instituto pagan aparte?
- **Para B (§27):** cuando quitan a su docente, la alumna no ve en «Mis materias» que salió del curso.
- **Para L38:** el bloque «Para hacer» de la coordinación («Se sumó X», «X todavía no armó un grupo», las invitaciones vencidas).
- **Para Mauro, de fondo:** los totales de los cursos con link en la coordinación. La privacidad que se le promete a la docente y a los alumnos dice que la coordinación no los ve.

## Decisiones del consejo

### C508 · Quitar a una docente dice lo que pasa
- **El diálogo:** «Conserva sus grupos y sus alumnos. Sus cursos del instituto (los que tienen link) se cierran para siempre: los alumnos salen del curso, dejan de compartir su avance y el link deja de servir.»
- **La lista:** «Si quitás a un docente, sus grupos siguen siendo suyos; sus cursos del instituto se cierran.»
- **Por qué:** hoy dice «no se borra nada de lo suyo», que es falso.

### C509 · Archivar o desasignar un programa avisa qué cursos cierra
- **Con cursos abiertos sobre el programa,** el diálogo del admin suma: «Los N cursos del instituto armados sobre este programa se cierran para siempre: sus alumnos salen y dejan de compartir. Publicarlo de nuevo no los reabre.»
- **Lo mismo** en desasignar.
- **La cuenta** se lee con `LIMIT`.

### C510 · La docente ve sus cursos cerrados y por qué
- **El problema:** con cursos cerrados, «Cursos del instituto» dice «Todavía no armaste ningún curso», y no es cierto.
- **Qué cambia:** los cerrados aparecen en una lista plegada, «Cerrados», con el motivo cuando se sabe:
  - «se archivó el programa»;
  - «te quitaron del instituto»;
  - «lo cerraste vos».
- **Si no se sabe el motivo:** solo la fecha.
- **La docente quitada** no llega a esta pantalla, que da 404. Ver C516.

### C511 · El ejemplo inventado no está en la coordinación
- **Qué cambia:** se saca «Ver el seguimiento de ejemplo» de la pantalla de la coordinación.
- **Por qué:** usa los nombres reales de los programas con números inventados, y parece real.
- **Qué queda:** la docente lo sigue teniendo, donde ya estaba.

### C512 · Quien coordina y no tiene materias empieza por la coordinación
- **Qué cambia:** con `coordinacion` y sin materias propias, en Hoy la tarjeta de coordinación va primera.
- **Lo que no va:** ni el contador del plan, ni «Tus primeros pasos», ni «0 de 5».
- **Lo que queda:** «Dar clases también: creá tu materia» como enlace secundario.

### C513 · La coordinación habla de grupos y de instituto
- **Qué cambia:** en las pantallas de coordinación, las aulas son «grupos» y se dice «instituto», nunca «institución» ni «cursos» para las aulas.
- **Dónde:** `lib/textos.ts` ~7892, ~7978 y ~7987.

### C514 · Revocar, copiar y las invitaciones
- **Al revocar:** el foco va a «Invitaciones sin usar» y se ve «Listo, revocaste la invitación».
- **Si copiar falla:** se ve «No pudimos copiarlo. Mantené apretado el link para copiarlo a mano.» Vale para la invitación y para el link del curso.
- **Las invitaciones:** muestran la hora además de la fecha, también en el título del diálogo de revocar.
- **Al cerrar un curso o al fallar «Generar link»:** el foco no cae en `body`.

### C515 · La pantalla de la coordinación, más fácil de recorrer
- **Encabezado:** un enlace «Invitar a un docente» que baja al bloque de invitar.
- **La tabla a 390:** dice `{materia} · {docente}`.
- **«Alumnos activos»:** pasa a «Alumnos», y se suma la columna «Tareas», que la consulta ya trae.
- **Si la coordinación da clases y tiene cursos del instituto:** un enlace «Mis cursos del instituto».
- **Un texto:** «Los cursos con link los arma cada docente; los programas y el portal los maneja MaestrIA.»

### C516 · Volver y entender dónde se está
- **El seguimiento de la docente:** suma el enlace «Cursos del instituto», arriba del título.
- **La docente que ya no es del instituto:** en Cursos del instituto y en Seguimiento ve «Ya no sos docente de {instituto}. Tus grupos siguen en Cursos.» en lugar del 404.
- **La invitación sin sesión:** dice «Te invitaron a un instituto. Entrá con la cuenta con la que das clases.»

## Ítems

### L37-a · Lo que no se deshace (C508, C509 y C510)
- **Archivos:**
  - `lib/textos.ts`;
  - `components/institucion/gestion-de-la-institucion.tsx`;
  - el diálogo de archivar y desasignar de `/admin/programas/*` y su lectura de la cuenta;
  - `components/institucion/cursos-docente.tsx` y la lectura de cursos de la docente (`app/api/teacher/institucion/cursos/route.ts` y su lib), para traer los cerrados con `LIMIT`;
  - sus tests.
- **El motivo del cierre:** si la base no lo guarda, se infiere solo cuando no hay duda, por ejemplo con el programa archivado y la fecha de cierre igual a la de archivo. Si no, va solo la fecha. **Sin migración.**
- **Aceptación:** un test por decisión. Los tests de quitar y de archivar comprueban el texto nuevo.
- **Verificación:**
  - `npx vitest run components/institucion app/admin/programas "app/api/teacher/institucion" lib/instituciones* lib/cerrar-cursos* lib/portal-institucion* tests --maxWorkers=2`;
  - `tsc`;
  - eslint.

### L37-b · Hoy y la pantalla de la coordinación (C511, C512, C513 y C515)
- **Archivos:**
  - `components/docente/panel-del-docente.tsx`;
  - `app/(app)/teacher/institucion/page.tsx`;
  - `components/institucion/tabla-de-cursos.tsx`;
  - `lib/instituciones-server.ts`, solo para exponer `tareas`, que ya se lee;
  - sus tests;
  - `lib/textos.ts`.
- **Aceptación:** un test por decisión. Con coordinación y sin materias, en Hoy la tarjeta de coordinación es la primera y no hay contador del plan.
- **Verificación:** la de L37-a, más `components/docente` y `"app/(app)/teacher/institucion"`.

### L37-c · El foco, copiar y volver (C514 y C516)
- **Archivos:**
  - `components/institucion/gestion-de-la-institucion.tsx`, solo el foco y el aviso;
  - `components/institucion/invitar-docente.tsx`;
  - `components/institucion/cursos-docente.tsx`, solo copiar y el foco;
  - `app/(app)/teacher/institucion/seguimiento/page.tsx`;
  - `app/(app)/teacher/institucion/cursos/page.tsx`;
  - la página de unirse;
  - sus tests;
  - `lib/textos.ts`.
- **Aceptación:**
  - un test por decisión;
  - copiar con el portapapeles que falla muestra el aviso;
  - la docente quitada ve el texto y no el 404.
- **Verificación:** la de L37-b.

## Archivos en común
- **`lib/textos.ts`:** a, b y c tocan bloques distintos.
- **`gestion-de-la-institucion.tsx` y `cursos-docente.tsx`:** los tocan a y c, en partes distintas.
- **Orden de integración:** a, b, c.

### L37-d · Lo que marcó el revisor (C518 y C519)
- **C518, sin salto para la coordinación sin materias:** hoy `empiezaPorCoordinar` espera a que lleguen las materias, así que el primer pintado muestra el inicio de siempre y después salta.
  - **Arreglo:** si es coordinación, `app/(app)/teacher/page.tsx` lee en el servidor si tiene materias, con `SELECT 1 … LIMIT 1` y el mismo criterio que la lista, y pasa `coordinaSinMaterias`.
  - **En el panel:** `cuantasMaterias === null ? coordinaSinMaterias : cuantasMaterias === 0`.
  - **Test:** el del primer pintado, con `materiasDelDocente: null`.
- **C519, con la cuenta caída:** si falla la cuenta de cursos de C509, el diálogo de archivar o desasignar dice «Si hay cursos del instituto sobre este programa, se cierran para siempre.».
  - Lugares: `app/admin/programas/[clave]/page.tsx` y `app/admin/instituciones/[id]/page.tsx`. Pasan `null` cuando la cuenta falla.
- **Otros arreglos:**
  - corregir el comentario viejo de `app/(app)/teacher/institucion/seguimiento/page.tsx:76`;
  - sumar la lectura nueva de `app/admin/programas/[clave]/page.tsx` a las paralelas, si la página ya las agrupa.
- **Archivos:** los nombrados, más `components/docente/panel-del-docente.tsx`, el editor del programa, el de la institución, sus tests y `lib/textos.ts`, en Borrador L37.
- **Aceptación:** un test por punto.
- **Verificación:**
  - `npx vitest run components/docente components/admin "app/(app)/teacher" app/admin tests --maxWorkers=2`;
  - `tsc`;
  - eslint.
