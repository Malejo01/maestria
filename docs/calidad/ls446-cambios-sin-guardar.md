# LS446 · Cambios sin guardar que se pierden

Se barrieron los formularios con texto largo o varios pasos y se vio cuáles se autoguardan y cuáles no. Los que no, ahora avisan.

## Qué hay

- `hooks/use-cambios-sin-guardar.ts`: `useCambiosSinGuardar(sucio)`. Mientras `sucio` sea verdadero:
  - cerrar la pestaña o recargar muestra el aviso del navegador (`beforeunload` con `preventDefault`);
  - el formulario figura en un registro (`lib/cambios-sin-guardar.ts`).
  Al guardar (`sucio` falso) o al desmontarse, se apaga solo. Varios formularios a la vez no se pisan (cada uno se registra con su id).
- `components/sistema/aviso-de-cambios-sin-guardar.tsx`, montado una vez en el caparazón (`components/caparazon/caparazon.tsx`):
  mientras el registro tenga algo, un clic en un link que sale de la pantalla no navega y pregunta («Tenés cambios sin guardar» /
  «Seguir editando» / «Salir sin guardar»; textos en `CAMBIOS_SIN_GUARDAR`). «Salir sin guardar» navega con `router.push`.
- `lib/cambios-sin-guardar.ts` (`destinoDeLaSalida`) decide qué clic se frena. No frena: clic con modificador o botón del medio, `target`
  distinto de la misma pestaña, descarga, `#ancla`, el mismo lugar, otro sitio ni `mailto:`/`tel:`.

## Por qué así (App Router)

El App Router no deja bloquear una navegación: no hay un evento «antes de cambiar de ruta» (`router.events` no existe). Lo que sí se puede es
mirar el clic en el `<a>` en la fase de captura del documento, antes de que llegue a Next, y preguntar. Cubre los links de la barra y de
la página. **No cubre:**

- el botón «atrás» (o «adelante») del navegador: queda sin aviso dentro de la app (sí avisa si se sale del sitio);
- una navegación por código (`router.push` desde un botón): quien la hace la decide (los formularios de abajo no navegan solos).

## Formulario por formulario

| Formulario | Se autoguarda | Qué se hizo |
|---|---|---|
| Corrección de un ensayo (`correcciones.tsx`, una tarjeta por respuesta) | No | Hook por tarjeta: avisa si el borrador (niveles, devoluciones, nota) cambió desde que se abrió o desde que llegó la sugerencia de la IA. La tarjeta que se confirma sale de la lista y se apaga sola |
| Informe a la familia, próximos pasos (`compartir-informe.tsx`) | No | Avisa con el diálogo abierto, algo escrito y el link todavía sin armar. Una vez armado el link no hay nada que perder; ahí rige la confirmación de cierre que ya existía (BM2b) |
| Ficha del alumno (`ficha-pedagogica.tsx`) | **No** (se guarda con el botón) | Avisa si el nombre o algún campo difiere de lo último guardado (o de lo que se abrió). Al guardar se actualiza la referencia; si el guardado falla, sigue avisando |
| Asistente de materia (`teacher-subject-wizard.tsx`) | No | Avisa con el asistente abierto y nombre, temario o «cómo das la materia» distintos de los que traía al abrirse (al editar una materia, los de la materia). Se apaga mientras guarda |
| Revisión de un cuestionario ya guardado (`teacher-quiz-review.tsx`) | No | Ya tenía su propio `beforeunload` y su diálogo al cerrar; se pasó al hook compartido (queda su diálogo de «Salir» y gana el aviso de links) |
| Revisión en vivo de un cuestionario recién generado (`revision-en-vivo.tsx`) | **Sí**: borrador con PATCH tras una pausa y `keepalive` al irse | Sin cambios. Conserva su aviso propio para el tramo de generar sin borrador creado. El nombre de la tarea (opcional) no se guarda hasta «Guardar»: es corto y se vuelve a poner |
| Crear una tarea (`subject-content.tsx`) | — | Sin cambios: son selecciones (temas, cantidad, tipos), no texto largo; lo que se escribe nace en la revisión en vivo, que se autoguarda |
| Reparto de una práctica (`reparto/`) | — | Sin cambios: elegir quién queda afuera es una selección corta que se confirma con un botón |
| Respuesta de un ensayo y respuestas del alumno | Sí (cola de guardado pendiente, M1) | Sin cambios |

## Tests

- `lib/cambios-sin-guardar.test.ts`: el registro (cuenta, avisa sólo al pasar de sin a con y al revés, baja) y `destinoDeLaSalida` (qué se frena y qué no).
- `hooks/use-cambios-sin-guardar.test.tsx`: sin cambios no frena; con cambios frena `beforeunload`; se apaga al guardar y se enciende si vuelve a cambiar; se apaga al desmontar; dos formularios a la vez no se pisan.
- `components/sistema/aviso-de-cambios-sin-guardar.test.tsx`: sin cambios el clic sigue; con cambios se frena y pregunta; «Salir sin guardar» navega a donde iba y «Seguir editando» se queda; no frena el mismo lugar, otro sitio ni una pestaña nueva; si se guarda con el aviso abierto, se va.
- `components/docente/cambios-sin-guardar.test.tsx`: la ficha (avisa al escribir, se apaga al guardar, sigue avisando si el guardado falla) y la corrección de un ensayo (avisa al escribir, se apaga al desmontar).
- `tests/cambios-sin-guardar.test.ts` (guardia): los cinco formularios de arriba usan el hook y nadie más escucha `beforeunload` por su cuenta, salvo `revision-en-vivo.tsx` (con su motivo).

## Para mirar en el navegador

- Docente → «Corregir respuestas»: escribir una devolución y tocar «Materias» en la barra: aparece «Tenés cambios sin guardar». «Seguir editando» se queda; «Salir sin guardar» navega. Recargar la pestaña muestra el aviso del navegador.
- Docente → ficha de un alumno: escribir en «Observaciones», cambiar de pantalla desde la barra: avisa. Guardar y volver a intentar: sale sin preguntar.
- Docente → asistente de materia (al crear o editar): cambiar el nombre y recargar: avisa.

## Para Mauro

Nada de migraciones ni variables.
