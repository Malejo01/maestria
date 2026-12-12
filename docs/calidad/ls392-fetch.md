# LS392 · Los `fetch` del cliente sin manejo de error

## El barrido

LS336 había arreglado cinco pantallas que fallaban en silencio. Acá se hizo el barrido completo con un analizador del compilador de TypeScript (`tests/lib/fetch-sin-manejo.ts`): recorre `app/`, `components/`, `hooks/` y `lib/`, se queda con los archivos `'use client'` y, en cada `fetch(` (también `window.fetch` y `globalThis.fetch`), exige dos cosas:

1. **Mira la respuesta:** la función que lo contiene lee `.ok` o `.status`.
2. **Atrapa el error de red con un `catch` que hace algo:** el `fetch` va dentro del `try` de un `try/catch`, o en una cadena que termina en `.catch(...)`. Un `catch {}` vacío o un `.catch(() => {})` cuenta como **mudo**: se traga el error igual que no atraparlo.

Los pedidos por `pedirJson` (`lib/pedir-json.ts`) no aparecen: ese helper ya cumple las dos cosas. La guardia es `tests/fetch-del-cliente-con-manejo.test.ts` (7 tests: sin hallazgos fuera de la lista, cada excepción sigue haciendo falta, y 5 casos del analizador).

Resultado: de unos 65 archivos con `fetch(`, la mayoría ya pasa por `pedirJson` o es de servidor. Aparecieron **11 hallazgos**: 3 reales, y 8 que son legítimos y quedan en la lista de excepciones con su motivo.

## Corregido (un test cada uno)

| Dónde | Qué pasaba | Ahora |
|---|---|---|
| `components/docente/use-panel-docente.ts` · `handleDeleteActiveProgram` | Borrar una materia con un error del servidor o sin red: el `return` mudo y un `catch { // noop }`. El diálogo quedaba abierto como si el botón no anduviera. | Aviso destructivo («No pudimos borrar la materia») con el motivo: «No se borró nada. Probá de nuevo…» o, sin red, «No pudimos conectarnos. Revisá tu internet…». |
| `components/docente/use-panel-docente.ts` · `handleDeleteQuiz` | Lo mismo con un cuestionario. | «No pudimos borrar el cuestionario», con los dos motivos. |
| `components/docente/ficha-alumno.tsx` · segunda lectura de la ficha | Un 500 o un corte de red se tomaba por «no hay ficha» (`res.ok ? … : null`, más `.catch(() => {})`) y el editor de «Qué prepara» se abría vacío: un «Guardar» pisaba la fecha y el tipo de examen que ya había. | Un 404 sigue siendo «no hay ficha»; cualquier otro error muestra un aviso con `role="alert"` («No pudimos traer la preparación de este alumno. Probá de nuevo.») y **«Probar de nuevo»**, y el editor no se abre hasta que la lectura llegue. |

Textos nuevos en `ERRORES` de `lib/textos.ts` (voseo): `borrarMateria`, `borrarCuestionario`, `leerPreparacion`, `reintentar`. Tests: `components/docente/use-panel-docente.ls392.test.tsx` (5: 500 y red caída de cada borrado, y el borrado bien no avisa) y `components/docente/ficha-alumno.ls392.test.tsx` (4: 500, corte de red, reintento que llega, y 404 que no es error).

## Excepciones (en `tests/fetch-del-cliente-con-manejo.test.ts`, con su motivo)

- `corregir-tipos-dialog.tsx`: el pedido se guarda como promesa (para no repetir la llamada de IA en StrictMode); quien la espera mira `res.status`/`res.ok` y atrapa el error.
- `practicar-cliente.tsx` (`generateQuiz`) y `subject-content.tsx` (`resolveTeacherProgramId`): lanzan si `!res.ok`; el que las llama lo atrapa y lo muestra.
- `hooks/use-pendientes-de-guardado.ts`: pasamanos del `fetch` de la cola de guardado, cuyo reintento es a propósito (`lib/guardado-pendiente.ts`, que no se tocó).
- Complementos que, si fallan, no se muestran y no rompen nada: la entrada «Me preparo solo» (`/api/autodidacta`), el número de reportes nuevos del menú de admin y el perfil de `sesion-al-dia.tsx`.
- `use-panel-docente.ts` · `/api/teacher/tour`: fire-and-forget documentado (el tour vuelve en la próxima visita).

## Límites

- El analizador solo mira archivos con `'use client'`. Un helper de `lib/` que se usa desde el cliente pero no lo declara (como `lib/guardado-pendiente.ts`) no entra; los que hay pasan por `pedirJson` o tienen su propia guardia.
- «Mira `.ok`» es por función: una función que lee `.ok` de otra respuesta pero no de este `fetch` lo pasaría. Es una guardia contra el olvido, no una prueba de corrección.
- Sin migraciones ni dependencias.

## Verificación

`npx vitest run tests/fetch-del-cliente-con-manejo components/docente/use-panel-docente components/docente/ficha-alumno tests/sistema tests/textos`: verdes (68 + 13 + 21 en las corridas parciales); `tsc` y eslint limpios.
