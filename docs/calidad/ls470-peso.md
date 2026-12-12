# LS470 · Peso del JS de cliente en las pantallas más usadas

## Cómo se midió

- **Grafo de imports** con la API del compilador de TypeScript (script descartable, no se versiona): desde la página de cada ruta, se siguen los `import` estáticos y se cuenta lo que cae en el bundle de cliente (todo lo alcanzable desde un archivo `'use client'`). Los `import()` y `dynamic()` no cuentan: son otro chunk. Los tamaños son de **fuente**, no de bytes enviados.
- **`next build` no corre en este worktree**: Turbopack no encuentra `next/package.json` porque `node_modules` es un enlace fuera de la raíz del worktree («Could not find the Next.js package»). No hay, entonces, tabla de First Load JS. Para tenerla hay que correr `npm run build` en la carpeta principal y leer la salida (o `ANALYZE` si algún día se agrega, lo que implicaría una dependencia: no se tocó).

## Hallazgo principal

Las librerías pesadas **ya están fuera del camino crítico**:

| Librería | Dónde está | Estado |
|---|---|---|
| `katex` | solo `components/latex-renderer.tsx`, con `import('katex')` bajo demanda (O18); el CSS sí viaja con la página | ya diferido |
| `recharts`, `date-fns`, `xlsx`, `jszip`, `react-markdown`, `pdfjs-dist` | ningún import en `app/`, `components/`, `hooks/`, `lib/` | no se usan en cliente (`recharts`/`date-fns` figuran en `package.json` sin uso: candidatos a sacar, decisión del lead) |
| `mammoth` | solo `lib/lectura-programa-server.ts` (servidor) | no baja al navegador |
| `framer-motion` | 41 archivos, 6 en `/teacher` y `/aulas`, 9 en el layout | está en todo el layout (menú, recorrido, avisos); no se puede diferir sin cambio visible. Propuesta abajo |
| `lucide-react` | 11 a 16 archivos por ruta | importa íconos con nombre (tree-shaking por módulo); sin acción |

Lo que más pesa en el cliente es **propio**: `lib/textos.ts` (330 KB de fuente, entra en todas las rutas), `lib/areas.ts` (41 KB), `lib/alumnos-docente.ts` (38 KB), `lib/planes.ts`, `components/curriculum-selector.tsx` (46 KB en `/practicar`).

## Tabla ruta → qué arrastra al cliente

| Ruta | Archivos de cliente | Fuente | Librerías pesadas | Piezas grandes propias |
|---|---|---|---|---|
| layout `(app)` | 84 | ~758 KB | framer-motion (9) | `textos.ts`, `buscador-de-la-barra` 23 KB, `caparazon`, `menu-usuario`, `recorrido` 16 KB |
| `/teacher` | 88 | ~860 KB | framer-motion (6) | `textos.ts`, `areas`, `alumnos-docente`, `use-panel-docente` 24 KB, `panel-del-docente` |
| `/aulas` | 98 | ~912 KB | framer-motion (6), katex (diferido) | `subject-content` 40 KB, `mis-aulas` 33 KB, `quiz-mode-dialog` 19 KB |
| `/practicar` | 57 | ~685 KB | framer-motion (2) | `curriculum-selector` 46 KB, `store`, `question-mix` |
| `/autodidacta` | 23 | ~432 KB | framer-motion (1) | `textos.ts`, `autodidacta` |
| `/autodidacta/[id]` | 53 | ~610 KB | framer-motion (4) | la página 26 KB |
| `/history` | 63 | ~715 KB | framer-motion (2), katex (diferido) | `historial-cliente` 33 KB (ya difiere cuatro secciones) |

(Los números incluyen `lib/textos.ts` en todas; sin él, `/autodidacta` baja a ~100 KB.)

## Qué se difirió

- **`QuizModeDialog`** (diálogo de modo, cantidad y formatos, 19 KB de fuente): se abre solo al tocar «Generar cuestionario», «Reintentar» o «Practicar todo». Nuevo `components/quiz-mode-dialog-perezoso.tsx`: `dynamic()` con `ssr: false`, se baja la primera vez que `open` pasa a true y queda montado después (la animación de cierre y el foco de vuelta no cambian). Fallback: `<p role="status" class="sr-only">Cargando la pantalla…</p>`. Los tres llamadores (`subject-content`, `results-screen`, `weak-points-section`) solo cambian el import. Saca el diálogo del chunk de `/aulas` y de los resultados.
- Tests: `components/quiz-mode-dialog-perezoso.test.tsx` (no se monta sin abrir; carga accesible y luego el diálogo; sigue montado al cerrar). Los mocks de `subject-content.test.tsx` y `results-screen-reintento.test.tsx` apuntan ahora al wrapper (prueban al llamador, no la carga).

## Qué no se difirió y por qué

- **`DialogoCambiarDeVista`** (4 KB + `alert-dialog` 4 KB, en el layout): el menú de usuario importa `textosDelCambio` del mismo archivo; diferirlo exige partir el módulo. Ganancia chica: se propone si se parte `textosDelCambio` a un módulo mínimo.
- **`Recorrido` (16 KB) y `DemoGuiada`** (9 KB + `lib/recorrido.ts` 14 KB): no se abren por una acción del usuario sino solos (recorrido tras unos segundos de espera, demo según estado): quedan fuera del criterio «solo modales/exportar/importar/imprimir». Candidatos a carga tras la hidratación.
- **Exportar a Moodle**: ya es perezoso (`lib/exportar-moodle-perezoso.ts`). **Impresos** (`tarea-impresa`, `examen-impreso`, `diagnostico-impreso`): ninguno cae en las cinco rutas estudiadas por import estático.
- **Revisión del cuestionario**: hecha en LS427, no se repitió.

## Propuestas (no aplicadas)

1. Partir `lib/textos.ts` (330 KB) por pantalla: es el mayor peso compartido, pero toca todos los consumidores y los guardias por AST; merece su propio ítem.
2. `curriculum-selector` (46 KB) en `/practicar`: cargarlo por `dynamic()` solo si la pantalla lo muestra después de una elección.
3. Sacar `recharts` y `date-fns` de `package.json` si de verdad no se usan (no se hizo: no se toca `package.json`).
4. Con el build del lead, completar esta tabla con First Load JS real y revalidar el orden de las piezas.
