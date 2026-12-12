# LS353 · Estados vacíos (11/12/2026)

Se revisaron las listas y tablas de `components/` y `app/` (mapas sobre datos sin una guarda cercana, componentes que devuelven `null` al vaciarse y tablas con solo encabezado). **El sistema ya está bastante cubierto**: los ejemplos del pedido (grupo sin tareas, tarea sin entregas, Banco sin guardadas, historial sin intentos, «Esta semana» sin alumnos o sin actividad, admin sin filas, pestaña de consejos, errores del alumno, invitaciones) ya muestran `EstadoVacio` o un texto. Hay 3 casos que no, y se arreglaron (no llegué a 5: el resto de lo que parecía vacío resultó deliberado).

## Arreglados (un test cada uno: `components/estados-vacios-ls353.test.tsx`)

| # | Pantalla | Antes | Ahora |
|---|---|---|---|
| 1 | Alumno · «Cómo vas en cada unidad» (autodidacta, `components/autodidacta/progreso-por-unidad.tsx`) | Con una materia sin unidades: título y detalle, y nada debajo | Texto que dice que la materia no tiene unidades todavía |
| 2 | Docente · armar un diagnóstico (`components/docente/armar-diagnostico.tsx`) | Con una materia sin temas: el selector de temas quedaba con solo el rótulo y la lista vacía | Texto que dice que no hay temas de donde armarlo |
| 3 | Docente · detalle de la materia (`components/docente/mis-materias.tsx`) | «Temario completo» sin unidades: el rótulo solo | Texto «todavía no tiene unidades ni temas, editala» |

## Textos nuevos en `lib/textos.ts` (para que Mauro los apruebe)

- `AUTODIDACTA_PROGRESO.sinUnidades`: «Tu materia todavía no tiene unidades cargadas. Cuando las tenga, acá ves cómo vas en cada una.»
- `DIAGNOSTICO.dialogo.sinTemas`: «Esta materia todavía no tiene temas cargados, así que no hay de dónde armar el diagnóstico. Cargá el temario y volvé a probar.»
- `MIS_MATERIAS.temarioVacio`: «Esta materia todavía no tiene unidades ni temas. Editala para cargar el temario.»

## Vistos y no tocados

- `components/docente/grupo/temas-de-practica.tsx`: sin temas devuelve `null`, pero a propósito: la pestaña «Práctica» del grupo ni se muestra si no hay temas (`hayTemasParaElegir`, AK1), así que no queda ninguna pantalla en blanco. Lo probé primero como caso a arreglar y lo revertí.

- `components/subject-content.tsx`: una unidad sin temas, al expandirla, no muestra nada. Es la pantalla de una materia sin temas; no la cubrí porque el test necesita armar casi toda la pantalla (mocks de store y de generación). Queda para otra pasada.
- `components/docente/seccion-diagnostico.tsx`: un diagnóstico sin cuestionarios mostraría solo la fecha; no es un estado alcanzable hoy.
- Devuelven `null` a propósito (hay otra explicación en la pantalla o es un complemento): `dominio-por-tema`, `ya-lo-dominas`, `reportes-del-grupo`, `repasar-hoy`, `temas-de-tu-profe`, `traer-alumnos`.
