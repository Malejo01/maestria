# LS421 · Los errores del lado del cliente

Rama `ls/ls421-errores-del-cliente`. Se barrieron los `catch` y los `!res.ok` de `app/`, `components/`, `hooks/` y los helpers de `lib/` que hablan con el servidor, buscando mensajes crudos de JavaScript o «HTTP 500» en pantalla.

## Qué había

El helper ya existía: `textoDelError(causa, alternativa)` (`lib/mensaje-de-error.ts`) deja pasar el texto del servidor si es para personas, dice «No pudimos conectarnos…» si es de red y si no, la alternativa. Lo usan unos 17 archivos; la gran mayoría de los `catch` ya estaba bien (muestran un texto propio de `lib/textos.ts`). Se reusó, no se creó otro. Lo que se escapaba:

| Dónde | Antes | Ahora |
|---|---|---|
| `lib/pedir-json.ts` (lo usan muchas pantallas) | sin `error` del servidor: «HTTP 500»; sin red: `err.message` («Failed to fetch») o «No se pudo conectar» | `ERRORES.generico`; sin red, `textoDelError(err, ERRORES.sinConexion)` |
| `lib/guardar-preguntas.ts` | «HTTP 500» y `error.message` / «Error de red» | `ERRORES.guardarCuestionario.titulo` y `textoDelError(error, ERRORES.sinConexion)` |
| `components/teacher-quiz-review.tsx` (2 toasts de regenerar) | `data?.error \|\| «HTTP 500»` | `data?.error \|\| ERRORES.generico` |
| `components/docente/ficha-invitacion.tsx` | `cuerpo.error` o «HTTP 500» | `ERRORES.generico` |
| `components/docente/grupo/mandar-tarea-al-grupo.tsx` | `error.message` en el toast | `textoDelError(error, T.noSeLeyoLaTarea)` |
| `components/docente/use-panel-docente.ts` | `error.message` o «Error desconocido al exportar a Moodle.» | `textoDelError(error, ERRORES.generico)` |

Como `pedirJson` ya no devuelve «HTTP 500», `components/docente/grupo/tareas-del-grupo.tsx` (que reconocía ese texto para poner el suyo) ahora también reconoce el genérico.

## Excepciones, con motivo

- `components/explanation-modal.tsx`: `err.message` solo cuando es el corte de IA, cuyo texto escribe el servidor en castellano y dice cómo seguir.
- `app/admin/**` (página de planes): lo ve el equipo, no el público; la guardia no la mira.
- Los `throw new Error(\`HTTP ${status}\`)` quedan: son el camino al `catch`, que los pasa por `textoDelError` (probado en `lib/mensaje-de-error.test.ts`).
- Los `console.error(…error.message…)` son log, no pantalla.

## Guardia y tests

- `tests/errores-del-cliente.test.ts`: ningún `err.message`, `error.message`, `causa.message` ni `String(err)` como texto en el cliente (salvo la excepción), y «HTTP ${…}» solo dentro de un `new Error(…)`; además prueba que `textoDelError` neutraliza «Failed to fetch», «NetworkError», «Unexpected token <», «TypeError…», «HTTP 500» e «Internal Server Error» y deja pasar el castellano del servidor.
- `lib/pedir-json.test.ts` actualizado (el 500 sin `error` devuelve el genérico).
- 550 archivos, 6260 verdes (`lib`, `components/docente`, `components/autodidacta`, `app/(app)`, `teacher-quiz-review`, `sistema-de-diseno`, la guardia), `--maxWorkers=2`. `tsc` y eslint sin hallazgos. Suite completa no corrida.

## Para Mauro

Sin textos nuevos: se usan «Algo salió mal de nuestro lado. Probá de nuevo en un momento.» y «No pudimos conectarnos. Revisá tu internet y probá de nuevo.», que ya existían.
