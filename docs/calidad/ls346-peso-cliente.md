# LS346 · Peso de lo que viaja al navegador

Método: grafo de imports de valor (los `import type` se borran al compilar) desde los 261 archivos `'use client'` de `app/`, `components/`, `lib/` y `hooks/`, buscando paquetes pesados y módulos de servidor. Es análisis de fuente; no se midió el tamaño de los bundles (el build no corre en los worktrees, ver LS329).

## Lo que no es un problema

| Qué | Resultado |
|---|---|
| `lib/*-server`, `@/lib/db`, `ai-guard`, `auth-session` | Los 41 imports desde componentes de cliente son todos `import type`: no viajan. `tests/peso-cliente.test.ts` lo exige desde ahora. |
| `katex` | Ya se carga con `import('katex')` dentro de `components/latex-renderer.tsx` (con caché y enfriamiento tras un fallo). Solo la hoja de estilos `katex.min.css` es estática: llega con cualquier pantalla que muestre fórmulas (24 componentes). Sacarla exigiría cargarla a mano y arriesga un parpadeo sin estilo. |
| `framer-motion` | 134 componentes de cliente lo importan; es el sistema de animación del proyecto (obligatorio). Se comparte en un solo chunk. Sin cambios. |
| `next-auth/react` | Solo `useSession`/`signIn`/`signOut`: es la parte de cliente. |
| `papaparse`, `xlsx`, `pdf*`, `mammoth` | No están como dependencia ni se importan desde el cliente. |

## Lo que se cambió (seguro, chico, igual a la vista)

**Exportador a Moodle** (`lib/moodle-xml.ts` + `moodle-export.ts` + `moodle-xml-validar.ts` + `grafico.ts` + `factorizacion.ts` + `calculada.ts`, ~70 KB de fuente) se importaba estático desde 4 componentes de cliente, pero solo se usa al tocar «Exportar»:

| Componente | Páginas que lo cargan |
|---|---|
| `components/docente/use-panel-docente.ts` (vía `panel-del-docente`, `mis-materias`) | `/teacher` (panel del docente) |
| `components/subject-content.tsx` (vía `mis-aulas`) | las materias del alumno (vía `mis-aulas`) y la pantalla de generar |
| `components/docente/grupo/tareas-del-grupo.tsx` | página del grupo (pestaña Tareas, ya con `dynamic`) |
| `components/docente/grupo/mandar-tarea-al-grupo.tsx` | página del grupo (ya con `dynamic`) |

Ahora los cuatro llaman a `exportarParaMoodleAlPedirlo` (`lib/exportar-moodle-perezoso.ts`), que hace `await import('@/lib/moodle-xml')` recién al exportar y devuelve lo mismo (nombre del archivo; si falla, el error le llega a quien lo pidió). Las pantallas, textos y avisos no cambian; lo único distinto es una demora de milisegundos la primera vez que se exporta. Tests: `lib/exportar-moodle-perezoso.test.ts` (no carga hasta pedirlo; delega; propaga el error) y `tests/peso-cliente.test.ts` (ningún `'use client'` importa como valor un módulo de servidor ni `moodle-xml`/`moodle-export`).

Nota: mi primer análisis marcó `lib/moodle-export` como «de servidor» por el nombre; no lo es (es puro), pero sí es pesado para el cliente.

## Candidatos que no se tocaron

| Candidato | Dónde se carga | Por qué no |
|---|---|---|
| `canvas-confetti` (~6 KB comprimido) | `components/results-screen.tsx` (pantalla de resultados de cualquier tarea o práctica aprobada) | Pasar a `import()` vuelve asíncrono el primer cuadro del festejo y obliga a rehacer los 3 tests de confeti que lo mockean. Ganancia chica. Candidato para un ítem propio. |
| `zod` (~13 KB comprimido) en el cliente | `lib/ingreso-email-formato.ts` (ingreso, `/sign-in`: la primera pantalla del visitante); `lib/corregir-tipos.ts` (revisión de tarea del docente: `teacher-quiz-review`, panel, grupo); `lib/fichas.ts` (ficha pedagógica, mis alumnos); `lib/extraer-preguntas.ts` (traer de examen viejo) | Es la validación compartida con el servidor: reemplazarla por regex duplicaría reglas y puede cambiar qué emails se aceptan. Lo más rentable sería `ingreso-email-formato` (solo valida el email), pero cambia comportamiento: decide el lead. |
| Cadena `teacher-quiz-review` -> `corregir-tipos-dialog` -> `corregir-tipos` -> zod | Revisión de tarea (`revisar-cuestionario`, `revisar-tarea`, `aprobar-practica`, `aprobar-diagnostico`, `revision-en-vivo`) | Todas ya cuelgan de pantallas con `dynamic`; el diálogo de corrección de tipos podría ir con `dynamic` propio, pero se abre desde un estado del componente y hay que mantener foco y animación. Candidato, con test de interacción. |
| `components/subject-content.tsx` y `use-panel-docente.ts` | Panel del docente y materias | Son grandes (cientos de líneas) y ya importan muchos componentes estáticos; partirlos es una tarea aparte. |
