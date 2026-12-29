# Tanda L56 · La coordinación del instituto (29/12)

Sale del recorrido ux58 sobre `1f70873ef`: la coordinación del Instituto Demo invita docentes, mira la coordinación con un solo curso con link y sin grupos, quita a un docente y entra al portal. Sin IA real. Todo es del equipo A. Cada ítem lleva test (primero en rojo, después en verde) en un archivo propio `*.l56x.test.ts(x)`.

| Ítem | Qué | Dónde | Criterio de aceptación | Quién |
|---|---|---|---|---|
| C674 (alta) | Al revocar un link en «Invitaciones sin usar», el de arriba sigue con «Este es el link. Copialo ahora» y «Copiar link»: se puede mandar un link muerto | `components/institucion/invitar-docente.tsx` (estado `link`), `gestion-de-la-institucion.tsx` (revocar) | Si se revoca el link que está a la vista, desaparece. Si no se puede saber cuál es, se oculta ante cualquier revocación | prog-l40b |
| C677 | Dos invitaciones pendientes se ven iguales, y «Generar link» reemplaza el anterior sin avisar | lista de invitaciones, `invitar-docente.tsx` | La fila del link recién generado dice «La que acabás de generar». Al generar otro con uno a la vista, se avisa que el anterior sigue valiendo hasta que se revoque o venza. Sin migración | prog-l40b |
| C675 | Con solo cursos con link, la coordinación habla de grupos: un vacío grande «Todavía no hay grupos» y los totales recién abajo | `app/(app)/teacher/institucion/page.tsx:122-131` | Sin grupos y con cursos con link abiertos, los totales van primero y el vacío de grupos pasa a ser una línea. **El texto del detalle no cambia** (es de privacidad, ver «Para Mauro») | prog-l40c |
| C676 | «Temas que más cuestan» dice «puede no coincidir con la tabla de arriba» y no hay tabla | `lib/textos.ts:8330`, `page.tsx:133-150` | Sin tabla de grupos, no se muestra esa aclaración (o la sección, si solo sale de los grupos) | prog-l40c |
| C679 | Quitar a un docente no avisa que sus cursos dejan de contar en los totales | `lib/textos.ts:8384` | Con la llave de totales: «Sus cursos dejan de contar en los totales de la coordinación.» | prog-l40c |
| C678 | La coordinación no sabe qué hay en su portal ni si le pidieron materias | `components/institucion/tarjeta-del-portal.tsx` | Una línea de solo lectura: «N materias publicadas · M pedidas, en revisión» (sin M si no hay pedidos). Sin mail nuevo | prog-l40d |
| C680 | En el portal, «Volver a mi panel» lleva a /teacher aunque se venga de la coordinación | `components/portal/portada.tsx:234` | La coordinación vuelve a la coordinación | prog-l40d |

**Textos:** el consejo aprueba «La que acabás de generar», el aviso de C677, el de C679 y la línea de C678, porque no son comerciales ni de privacidad. Van marcados «Aprobado por el consejo (L56)».

**Para Mauro:**
- El detalle de la coordinación propuesto por ux58 («Los grupos y los cursos con link de tus docentes, en conjunto. Solo totales: nunca nombres de alumnos ni sus respuestas.») es texto de privacidad. Queda en Borrador.
- Con un solo curso de 5 o más, los «totales de todo el instituto» son los de ese docente, y la coordinación ve en la lista quién es. La invitación al docente no lo dice. Va con C673a.
