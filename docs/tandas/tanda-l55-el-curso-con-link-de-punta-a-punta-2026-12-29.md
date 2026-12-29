# Tanda L55 · El curso con link de punta a punta (29/12)

Sale del recorrido ux56 sobre `fde1230f5`: una docente del Instituto Demo arma un curso con link, dos alumnas entran y practican, la coordinación mira los totales y la docente cierra el curso. Sin IA real. Todo es del equipo A (portal e instituto). Cada ítem lleva test (primero en rojo, después en verde) en un archivo propio `*.l55x.test.ts(x)`.

| Ítem | Qué | Dónde | Criterio de aceptación | Quién |
|---|---|---|---|---|
| C668 (alta) | Una cuenta nueva sin rol que toca «Sumarme» en el link ve «¿Cómo entrás?», «Soy docente» y «¿Tu profe te pasó un código?», aunque ya está sumada | `components/portal/sumarse-al-curso.tsx:96`, la ruta de sumarse, `components/onboarding-gate.tsx:59` | Al sumarse con el rol vacío, la cuenta queda ALUMNO y con la bienvenida hecha, en el servidor y en la misma operación, y cae en la materia con «Te sumaste a…». Una cuenta con rol no cambia. Antes, confirmar qué guarda la bienvenida que sea obligatorio. e2e a 390 | prog-l40a |
| C669 | La docente no sabe que sus alumnos entran con Google | `lib/textos.ts:9671` (`cursos.detalle`) | «Armá un curso sobre un programa de tu instituto y pasales el link a tus alumnos. Para sumarse entran con una cuenta de Google, y ellos deciden si comparten su avance con vos.» | prog-l40c |
| C670 | La docente nueva del instituto ve «Creá tu materia con su temario» y la guía de la profe particular, también después de cerrar su único curso | `app/(app)/teacher/page.tsx:149-180`, `components/docente/primeros-pasos.tsx` | Docente de instituto sin materias propias: el botón principal es «Armar mi primer curso», que lleva a los cursos, y no se ve la guía, ni con cursos cerrados. La docente particular no cambia | prog-l40d |
| C671 | En el seguimiento, con una sola respuesta por tema, todo sale «flojo» y nunca «bien» | `lib/autodidacta-progreso.ts:29`, seguimiento del curso | Debajo de los chips: «Con pocas respuestas por tema todavía no aparece «Bien».», y «N sin datos» cuando corresponde. La regla no cambia | prog-l40c |
| C672 | La alumna con el diagnóstico hecho figura «0 prácticas · Sin actividad» | `lib/cursos-institucion-server.ts:489-492` y `:535-538` | Con temas y 0 prácticas, la actividad dice «Solo diagnóstico» | prog-l40c |
| C673b | Después de cerrar, el seguimiento dice «Todavía no tenés cursos abiertos», como si nunca hubiera habido | `lib/textos.ts:9839` | «No tenés cursos abiertos», como en Cursos | prog-l40c |
| C673a | La invitación a la coordinación habla solo de grupos | `lib/textos.ts:8396` | **Para Mauro:** es texto de privacidad (como H5). Queda en Borrador: «De los cursos con link ve solo totales, sin nombres de alumnos.» No se muestra hasta que lo apruebe | — |

Fuera de esta tanda: C660 (la respuesta corta en la práctica sin pase) sigue esperando a Mauro.

**Textos:** el consejo aprueba C669, C671, C672 y C673b porque no son comerciales ni de privacidad. Después de ux57 aprueba también «“Bien” aparece recién cuando hay varias respuestas correctas en un tema.» (reemplaza el de C671), «Armar un curso» (C670, con cursos cerrados), «Abriendo tu materia…» (C668) y «Abriendo la materia nueva…» (revisión de L54). Quedan marcados «Aprobado por el consejo (L55)» en `lib/textos.ts`. C673a no.
