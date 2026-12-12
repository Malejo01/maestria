# LS359 · Doble envío (11/12/2026)

Se revisaron los botones y atajos de teclado que disparan un POST, PATCH, DELETE o PUT desde `components/` y `app/`. **La app ya se defiende bien:** casi todas las acciones que crean filas o gastan IA (mandar tarea, generar, unirse con link, pagar, pista, revancha, guardar en el banco, duplicar, aprobar) ponen un estado `enviando`/`creando`/`armando` antes del primer `await` y apagan el botón con `disabled`. Se buscaron los que no.

## Arreglados (un test cada uno: doble clic o doble Enter → un solo pedido)

| # | Dónde | Qué pasaba | Arreglo |
|---|---|---|---|
| 1 | `components/docente/banco-de-preguntas.tsx` · «Sí, sacar» | Dos DELETE; el segundo da 404 y mostraba un aviso de error después de haber borrado | Estado `borrandoGuardada`: el handler no entra dos veces y el botón va `disabled` con `aria-busy` |
| 2 | `components/docente/compartir-informe.tsx` · «Sí, dejar de compartir» | Igual (segundo DELETE → «no se pudo») | `revocando`, igual |
| 3 | `components/docente/mis-alumnos.tsx` · «Sí, quitarlo» (invitación pendiente) | Igual | `quitando`, igual |
| 4 | `components/docente/grupo/crear-grupo.tsx` · Enter en el nombre | El botón se apaga con `creando`, pero Enter llamaba a `crear()` igual: podían crearse dos grupos | `if (creando) return` |
| 5 | `components/alumno/mis-aulas.tsx` · Enter en el código para sumarse | Igual: el botón se apagaba, el Enter no | `if (isJoining) return` |

Tests: `banco-guardadas.test.tsx`, `compartir-informe.test.tsx`, `mis-alumnos.test.tsx`, `grupo/crear-grupo.test.tsx`, `mis-aulas-codigo.test.tsx` (uno nuevo en cada archivo; todos rojos antes, verdes después). Sin textos nuevos.

## Vistos y no tocados

- `components/docente/reparto/mandar-practica.tsx` · «Sí, deshacer» (`deshacer`): sin estado de «en curso» ni `disabled`. Un segundo POST deshace lo ya deshecho y puede dar un aviso falso. No lo arreglé: el componente es grande y no hay test de ese camino; queda anotado.
- `components/admin/gasto-anuncios.tsx` (quitar un gasto): admin, no se tocó.
- `components/docente/grupo/temas-de-practica.tsx` · `guardar` y `app/(app)/autodidacta/page.tsx` · `volver`: sin `disabled`, pero son PATCH idempotentes (el primero ya quedó, el segundo no cambia nada); `temas-de-practica` además encola los pedidos.
- Los formularios con `type="submit"` sin `disabled` (`entrada/campo-codigo`, `entrada/bienvenida`, `pagos/resumen-de-pago` «Aplicar») no mandan nada al servidor: navegan o solo actualizan estado.
