# LS427 · Bundle del cliente

Parte de LS346 (`ls346-peso-cliente.md`: el exportador a Moodle ya es perezoso, KaTeX ya es `import()`, Framer Motion es compartido por decisión del sistema de diseño).

## Medida

`npx next build` en este worktree **no builda**: `node_modules` es un enlace y Turbopack falla. La medida real queda para el lote. Mientras tanto, estimación por fuente: se recorrió el grafo de imports de cada `page.tsx` contando los bytes de fuente de los módulos de cliente que cuelgan de ella (aproximación, no es el chunk final).

Rutas de cliente más pesadas por esa cuenta (KB de fuente de cliente): `/teacher/alumnos/[userId]` 1094, `/teacher/alumnos/invitacion/[id]` 972, `/aulas` 906, `/teacher/grupos/[id]` 894, `/teacher` 861, `/teacher/tareas/[id]/revisar` 726, `/history` 711. Rutas para medir antes/después en el lote: las dos de alumnos del docente (ficha y invitación), `/teacher` y `/aulas`.

## Qué pesaba y se difirió

`TeacherQuizReview` (`components/teacher-quiz-review.tsx`, ~63 KB de fuente, el mayor componente de cliente) se importaba estático desde `aprobar-diagnostico` (colgaba de `seccion-diagnostico` -> ficha del alumno, ficha de invitación y «Armar diagnóstico»), `aprobar-practica` y `mis-tareas`. Sólo se usa dentro de un diálogo o al tocar «Revisar». Además `mis-tareas` importaba estático `RevisionEnVivo` -> `RevisarCuestionario`, que también tira de piezas de ese archivo.

Cambio: `components/docente/revision-perezosa.tsx` exporta `TeacherQuizReview` y `RevisionEnVivo` con `next/dynamic` (`ssr: false`). Tres archivos cambian una línea de import. Estado de carga: `<p role="status">` con `CARGANDO.pantalla` (igual que las pestañas del grupo, LS391) para la revisión en un diálogo; para la revisión en vivo, que reemplaza la pantalla entera, el mismo aviso que ya usa `subject-content` (`REVISAR_CUESTIONARIO.abriendo`). La ruta `/teacher/tareas/[id]/revisar` (`revisar-tarea`) sigue estática: es la pantalla en sí.

Se esperaba que la ganancia llegue a la ficha del alumno, la invitación y «Armar diagnóstico» (dejan de cargar ~63 KB de fuente al entrar). Sin medir.

## Candidatos revisados y no tocados

- KaTeX: el JS ya es `import()`; sólo `katex.min.css` es estático (chico; las fuentes se piden al usarse).
- XLSX / CSV / jsPDF: no existen en el repo (ni dependencia ni import).
- Framer Motion: ~134 componentes lo usan en un chunk compartido; diferirlo en pantallas que no animan al entrar obligaría a quitar la animación que el sistema exige. No se toca.
- date-fns: nadie lo importa (dependencia sin uso en `app`, `components`, `lib`, `hooks`); candidata a sacarse de `package.json`, pero eso toca el lockfile: queda para el lead/Mauro.
- recharts: nadie lo importa en el cliente (mismo comentario).
- `canvas-confetti` y `zod`: igual que en LS346.
- `lib/textos.ts` (329 KB de fuente) entra en todo cliente que importa algo de él; los bundlers sacan los exports que no se usan (tree-shaking de `export const`), por eso no se parte; confirmar con la medida del lote.

## Tests

- `components/docente/revision-perezosa.test.tsx` (1): muestra el estado `status` y después la revisión.
- `tests/bundle-diferido.test.ts` (4): quién importa estático `teacher-quiz-review`, `revision-en-vivo` y `revisar-cuestionario`, y que el envoltorio use `dynamic()` con `role="status"`. Se escribió junto con el cambio (no se vio en rojo antes); al correrlo la primera vez atrapó que `mis-tareas` seguía arrastrando la pieza por `RevisionEnVivo`, y eso se corrigió.
- Corridos en verde: `components/docente` completo (80 archivos, 655 tests) antes del último cambio; después, `mis-tareas`, `aprobar-doble-envio`, `accesos-grandes`, `estados-de-carga`, `sistema-de-diseno`, los dos nuevos. tsc y eslint limpios.
