# LS483 · Se cae la red a mitad de algo

Caso: `fetch` rechaza (`TypeError: Failed to fetch`) o el tope de LS442 aborta el pedido con «No pudimos conectarnos…». Se revisó cada cliente que escribe: aviso claro, botón que se destraba, lo escrito que queda, sin spinner eterno y sin texto técnico.

## Helpers que ya existen (no se agregó ninguno)

- `textoDelError(error, alternativa)` (`lib/mensaje-de-error.ts`): reconoce los mensajes de red del navegador y devuelve `ERRORES.sinConexion` («No pudimos conectarnos. Revisá tu internet y probá de nuevo.»); lo técnico (HTTP 500, TypeError, JSON roto) cae en la alternativa.
- `pedirJson`: ante un rechazo devuelve `{ error: ERRORES.sinConexion }`.
- El envoltorio de `window.fetch` (LS442) corta a los 20 s (130 s la IA) con ese mismo mensaje.

## Resultado por cliente

| Cliente | Antes | Veredicto |
|---|---|---|
| Respuesta del cuestionario (corrección con IA y de tareas) | `catch` → «No pudimos conectarnos para corregir.»; la respuesta queda «sin calificar» con botón de reintento (`retryShortAnswerGrading`) | OK (el texto está escrito en `quiz-engine.tsx`, no en textos: menor) |
| Terminar el cuestionario | La cola `ColaDeGuardado` (M1) deja el intento en localStorage, `EstadoDelGuardado` dice «Sin conexión: lo guardamos apenas vuelva internet» y reintenta con el evento `online` y al montar | OK, **sin pérdida**; cubierto por `results-screen-reintento`, `results-screen-autodidacta-falla`, `lib/guardado-pendiente.corrida` |
| Ficha pedagógica | `catch {}` → «No se pudo guardar. Probá de nuevo.» (igual con y sin red) | **Arreglado**: sin red dice `ERRORES.sinConexion`; un rechazo del servidor sigue diciendo «No se pudo guardar» |
| Asistente de materia (guardar) | `catch` → toast «No pudimos guardar la materia» con `textoDelError` (sin red: el mensaje de conexión); `isSaving` se baja en `finally`; el estado del asistente no se toca | OK. Sin test de render nuevo: el componente es enorme; se confirmó por lectura |
| Mandar la tarea | Va por `pedirJson`, que ya devuelve el mensaje de conexión; el diálogo y sus campos quedan | OK (tests LS392 existentes) |
| Unirse desde el link del grupo | `catch {}` → «No pudimos sumarte al grupo» aun sin red | **Arreglado**: `textoDelError(error, GRUPO.noPudimosSumarte)` |
| Unirse desde «Mis aulas» | toast con `textoDelError` | OK; `finally` baja `isJoining` y el código queda en el campo |
| Reporte de error | `textoDelError` → mensaje de conexión; `status: 'error'` deja reenviar; la descripción no se borra | OK |
| Pago (iniciar el checkout) | `pedirJson` → `{error}`; `setPagando(false)` | OK |

Ningún cliente quedó con un spinner eterno ni un crash.

## Hallazgos

- **Sin pérdida grave.** Lo único con riesgo de pérdida es el resultado del cuestionario y ya está en cola persistente.
- Menores sin tocar: textos escritos en el código (`quiz-engine.tsx`: «No pudimos conectarnos para corregir.», `mis-aulas.tsx`: título «No pudimos sumarte») en vez de `lib/textos.ts`; el alta de un grupo por link muestra «Probá de nuevo en un momento» (`GRUPO.sinConexion`) en la carga inicial pero el mensaje de `ERRORES` al unirse (dos redacciones parecidas).

## Cambios

- `components/docente/ficha-pedagogica.tsx`: estado `sin_conexion`.
- `components/entrada/link-de-grupo.tsx`: `catch (error)` con `textoDelError`.
- `components/sin-conexion.ls483.test.tsx` (7): ficha (3), link del grupo, pago, reporte, «Mis aulas». Rojos sin los dos arreglos: ficha (2), link del grupo (1); el resto fija lo que ya andaba.

## Qué mirar en el navegador

DevTools → Network → Offline: guardar una ficha de alumno (aviso de conexión, el botón vuelve a andar, el nombre sigue), y entrar a un grupo por link con el nombre escrito.
