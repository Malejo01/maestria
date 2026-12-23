# Compartir el progreso con el profe (BR3) · BORRADOR para que Mauro apruebe (no está publicado)

Va a `/privacidad` (después de «Me preparo solo» y estudiantes menores de 18 años, ver `menores-me-preparo-solo-borrador.md`) solo si Mauro lo aprueba. Hoy `/privacidad` no dice nada sobre mostrarle a otra persona lo que hace un alumno que se prepara solo, así que conviene publicarlo antes de mandar links de programas reales. Al publicar, actualizar `LEGAL_LAST_UPDATED` en `lib/legal-config.ts`.

**BS4 (21/12):** la primera frase de «Qué ve si la marcás» es ahora la misma, palabra por palabra, que la casilla de `/preparar` y la pantalla de la materia (`COMPARTIR_QUE_VE` y `COMPARTIR_NO_VE` en `lib/textos.ts`): «si aprobaste el examen cuando lo cuentes» reemplaza a «cómo te fue». **Sigue siendo borrador: no está publicado; lo aprueba y lo publica Mauro.**

Versión revisada con las reglas finales de BR3, BR3b y BR3c (n chico, retiro aunque el programa se haya borrado, quién ve, casilla sin marcar).

## Texto propuesto para `/privacidad`

**Compartir tu progreso con quien te pasó un link de «Me preparo solo».** Algunos programas de «Me preparo solo» llegan por un link que te pasa el equipo de MaestrIA (el «profe»). Cuando entrás por uno de esos links, te preguntamos si querés compartir tu progreso con esa persona. La casilla viene sin marcar y entrás igual si no la marcás.

*Qué ve si la marcás.* MaestrIA le muestra a tu profe: tu nombre, la fecha de tu examen, cuántas prácticas hiciste, cuándo usaste MaestrIA por última vez, en qué temas vas bien y en cuáles te cuesta (sin notas), y si aprobaste el examen cuando lo cuentes. No ve tus respuestas ni tus preguntas, ni tu mail. (Para el texto final: «cuántas prácticas» cuenta solo las prácticas, no el diagnóstico ni los simulacros ni los trabajos prácticos; «por última vez» toma cualquier actividad en la materia. Si se prefiere nombrar los trabajos prácticos, hay que cambiar también la consulta de `lib/progreso-compartido-server.ts`.) Si dejás un comentario en la encuesta de la materia, tu nombre aparece junto a ese comentario solo en la materia donde aceptaste compartir.

*Qué ve si no la marcás.* Solo cantidades, sin nombre: cuántas personas entraron, cuántas hicieron el diagnóstico, cuántas practicaron dos o más veces y cuántas rindieron. Si fueran muy pocas las personas que no aceptaron (menos de tres), esas cantidades se calculan solo entre quienes aceptaron, para que no se pueda deducir qué hizo cada persona que no compartió. Tus comentarios de la encuesta, si no aceptaste, se ven sin nombre.

*Quién lo ve.* Solo quienes administran MaestrIA, que son quienes mandan esos links. Otros docentes y otros alumnos no ven nada de esto.

*Podés cambiarlo cuando quieras.* En tu materia, en «Compartir con tu profe», elegís «Sí» o «No». Al elegir «No», esa persona deja de ver tu detalle en el mismo momento. Si el programa ya no existe, podés dejar de compartir igual. Guardamos la fecha en que lo aceptaste y, si lo retiraste, la fecha en que lo hiciste.

## Qué hay detrás de cada frase (para que Mauro lo verifique)

- **Casilla de BR2 (verificada en `origin/br/br2-entrar-por-el-link`):** viene sin marcar (`useState(false)` en `app/(publica)/preparar/empezar-con-el-programa.tsx`) y al crear la materia guarda `compartir_con_profe` y `compartido_en` solo si se marcó (`lib/materia-del-programa-server.ts`). Texto actual (`PREPARAR.programa.compartir`): «Compartir mi progreso con el profe que me pasó este link (MaestrIA le muestra tu nombre, en qué temas vas bien y en cuáles te cuesta)». Ayuda: «Si no la marcás, entrás igual. Lo podés cambiar después desde tu materia.»
  - **No coincide del todo con este borrador:** la casilla promete nombre y temas, pero también se muestra la fecha del examen, cuántas prácticas hiciste, el último uso y cómo te fue. Un consentimiento tiene que cubrir todo lo que se ve. **Cambio propuesto, para la rama de BR2** (el texto está en `PREPARAR.programa.compartir`): «Compartir mi progreso con el profe que me pasó este link (MaestrIA le muestra tu nombre, la fecha de tu examen, cuántas prácticas hiciste, en qué temas vas bien y en cuáles te cuesta, y cómo te fue)». Lo demás de la ayuda queda igual. Si Mauro prefiere el texto corto, entonces este borrador y la pantalla de la materia (`COMPARTIR_PROGRESO.queVe`, que ya lista todo) tienen que ser los que digan el detalle.
- **«Qué ve si la marcás»:** lo arma `lib/progreso-compartido.ts` (`armarVistaDelPrograma`); no incluye respuestas, ni notas numéricas, ni mails. «Cómo te fue» muestra «Aprobó» (materia archivada), «Sin respuesta» (la fecha pasó) o nada.
- **Comentarios con nombre:** `decideNombreConsentido` (`lib/progreso-compartido-server.ts`) deja el nombre solo en las materias con consentimiento vigente; la pantalla `/admin/opiniones` y el CSV usan lo mismo.
- **«Menos de tres»:** `MINIMO_SIN_ACEPTAR = 3` en `lib/progreso-compartido.ts`. Con 1 o 2 personas que no aceptaron, las cantidades cuentan solo a quienes aceptaron; con 0, o con 3 o más, cuentan a todos. En las opiniones, el promedio por materia no se muestra con menos de 3 respuestas (`MINIMO_PARA_PROMEDIO`).
- **«Quién lo ve»:** solo ADMIN_EMAILS (`/admin/programas/<clave>/alumnos` y `/admin/opiniones`); los demás reciben 404. Hoy quien administra es quien manda los links: si eso cambia (otra persona carga programas, o un instituto), el texto tiene que cambiar.
- **Retiro:** apaga `compartir_con_profe` y guarda `retirado_en`; el detalle deja de armarse en ese momento, no hay copia aparte. Funciona aunque el programa se haya borrado (BR3c). Volver a darlo guarda `compartido_en`.
- **Fechas guardadas:** columnas `compartido_en` y `retirado_en` (migración 071).
- **Plazo de conservación:** hoy no hay un plazo específico: el consentimiento y las fechas se guardan mientras exista la materia. Si Mauro quiere fijar uno, hay que decirlo acá y programarlo.

## Para decidir (Mauro)

- Aprobar o ajustar el párrafo.
- Si «el equipo de MaestrIA (el “profe”)» alcanza o conviene nombrar a la institución cuando haya un programa real (hoy el texto es genérico: el repo es público y no lleva nombres).
- Si los menores de edad necesitan un aviso aparte (ver `menores-me-preparo-solo-borrador.md`): hoy este texto no distingue edades.
- Si se quiere un plazo para borrar el consentimiento y sus fechas.
