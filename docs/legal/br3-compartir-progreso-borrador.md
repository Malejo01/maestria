# Compartir el progreso con el profe (BR3) · BORRADOR para que Mauro apruebe (no está publicado)

Va a `/privacidad` (después de «Me preparo solo» y estudiantes menores de 18 años, ver `menores-me-preparo-solo-borrador.md`) solo si Mauro lo aprueba. Hoy `/privacidad` no dice nada sobre mostrarle a un docente lo que hace un alumno que se prepara solo, así que conviene publicarlo antes de mandar links de programas reales. Al publicar, actualizar `LEGAL_LAST_UPDATED` en `lib/legal-config.ts`.

## Texto propuesto para `/privacidad`

**Compartir tu progreso con quien te pasó un link de «Me preparo solo».** Si entrás a una materia desde el link de un programa que te pasó un docente, te preguntamos si querés compartir tu progreso con esa persona. La casilla viene sin marcar. Si la marcás, esa persona puede ver tu nombre, la fecha de tu examen, cuántas prácticas hiciste, en qué temas vas bien y en cuáles te cuesta (sin notas), cuándo lo usaste por última vez y cómo te fue en el examen. No ve tus respuestas ni lo que escribís. Si no la marcás, entrás igual y solo sumás a los números generales, sin tu nombre. Podés cambiarlo cuando quieras desde la materia, en «Compartir con tu profe»: al retirarlo, esa persona deja de ver tu detalle en el momento. Guardamos la fecha en que lo aceptaste y, si lo retiraste, la fecha en que lo hiciste.

## Qué hay detrás de cada frase (para que Mauro lo verifique)

- Casilla sin marcar de antemano: es lo que pide BR3 y lo implementa BR2 (la entrada por el link); acá solo está el cambio posterior. Verificar en BR2 antes de publicar.
- Qué se muestra: lo arma `lib/progreso-compartido.ts` (`armarVistaDelPrograma`); no incluye respuestas, ni notas numéricas, ni mails.
- «Sin tu nombre»: los números (entraron, diagnóstico, 2 o más prácticas, rindieron) cuentan a todos sin nombre.
- «Al retirarlo, deja de ver tu detalle»: el detalle solo se arma para consentimientos vigentes (marcado y no retirado después); no hay copia aparte.
- Fechas guardadas: columnas `compartido_en` y `retirado_en` (migración 071).
- Los comentarios de la encuesta (BR4) muestran el nombre solo en la materia donde el alumno aceptó compartir.
- Quién ve esto: solo los administradores de MaestrIA (`/admin/programas`); los demás docentes no ven nada.

## Para decidir (Mauro)

- Aprobar o ajustar el párrafo.
- Si «quien te pasó un link» debe nombrar al profe o a la institución cuando haya un programa real (hoy el texto es genérico porque el repo es público y no lleva nombres).
- Si tus alumnos menores de edad necesitan un aviso aparte (ver el borrador de menores).
