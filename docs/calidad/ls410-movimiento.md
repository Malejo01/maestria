# LS410 · Movimiento reducido

CLAUDE.md: toda animación es de Framer Motion con `useReducedMotion()`. Se revisó con el compilador de TypeScript.

| Qué | Hallado | Estado |
|---|---|---|
| Archivos que importan `framer-motion` | 41 | Los 41 llaman a `useReducedMotion()`. Muestra revisada (flashcard, resultado del diagnóstico, importar programa, pregunta de archivo, «cargando»): con movimiento reducido no hay `y`/`scale`/`rotate` animados (`initial={reducido ? false : …}`, `y: reducido ? 0 : 8`, `duration: 0`). |
| `useReducedMotion` importado y nunca llamado | 0 | — |
| `animate-*` de Tailwind fuera de `components/ui/` | 0 | — |
| `fade-in-50`, `zoom-in-95`, `slide-in-from-*` sueltos (10 usos en `explanation-modal`, `loading-screen`, `quiz-engine`, `results-screen`, `subject-content`) | Son utilidades de `tw-animate-css` que solo mueven algo junto con `animate-in`, que ninguno lleva: no animan hoy | Sin cambios. Si alguien suma `animate-in`, la guardia exige `motion-reduce:`. |
| `@keyframes` / `animation:` propios en CSS de la app | 0 | — |
| `scroll-behavior: smooth` / clase `scroll-smooth` | 0 | `app/globals.css` fuerza `scroll-behavior: auto` y casi 0 ms de transición y animación bajo `prefers-reduced-motion: reduce` (red para lo que no pasa por Framer Motion y para los primitivos de `components/ui/`). |
| `scrollIntoView` / `scrollBy` con `behavior: 'smooth'` | 13; **1 fijo**: `quiz-mode-dialog.tsx:136` (la lista de «Formato» al abrirse) | Corregido: `behavior: sinMovimiento ? 'auto' : 'smooth'`. Los otros 12 ya estaban condicionados. |

## Guardia
`tests/movimiento.test.ts` (analizador `tests/lib/movimiento.ts`, con autotests) en `app/`, `components/` (sin `ui/`), `hooks/` y `lib/`:
- `framer-sin-reducido`: importa `framer-motion` / `motion/react` sin llamar a `useReducedMotion()` ni montar un `MotionConfig reducedMotion`.
- `reducido-sin-llamar`: importa `useReducedMotion` y no lo llama.
- `scroll-suave-fijo`: `behavior: 'smooth'` como literal.
- `animate-sin-motion-reduce`: `animate-*` (salvo `animate-none`) sin `motion-reduce:` en la misma cadena, o `@keyframes` en un CSS sin `prefers-reduced-motion`.
- `scroll-smooth-fijo`: `scroll-smooth` sin `motion-safe:`.

Estaba en rojo (1 hallazgo, el del diálogo) y quedó en verde. Un patrón de «preferencia recibida de un padre» no hizo falta: ningún archivo lo usa.

## Para mirar en el navegador
Con «Reducir movimiento» activado en el sistema (o en las herramientas del navegador, Rendering → prefers-reduced-motion): abrir el diálogo de generar quiz y desplegar «Formato»: la lista aparece sin deslizarse.

## Para Mauro
- Las clases `fade-in-50`, `zoom-in-95` y `slide-in-from-*` sin `animate-in` no hacen nada; son restos y se pueden borrar cuando convenga.
- Sin migraciones ni variables.
