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

## LS399 · La guardia también recorre los helpers sin `'use client'`

El límite de la primera versión: un helper de `lib/` o `hooks/` que hace `fetch` pero no declara `'use client'` no se miraba, aunque corra en el navegador. Ahora la guardia (`tests/fetch-del-cliente-con-manejo.test.ts`) arma el **grafo de imports** con el compilador de TS (`importsDe` en `tests/lib/fetch-sin-manejo.ts`): desde cada client component sigue los imports (`@/…` y relativos, incluidos `export … from` y `import()` dinámicos; sin los `import type`) de forma transitiva por los módulos sin `'use client'`. No entra en otro client component (ése ya se mira por su cuenta), ni en `app/api/`, ni en los tests. Los módulos alcanzados pasan por el mismo analizador con `ignorarLaDirectiva`.

**Un helper que devuelve el `Response` crudo** (`return fetch(...)`, `return await fetch(...)`, `(u) => fetch(u)`) se cuenta como manejado en quien lo llama. Un callback de `.then(() => fetch(...))` no: ahí manda la cadena, y vuelve a exigirse el `catch`. Con esa regla, dos excepciones de la tanda anterior (el pasamanos de `use-pendientes-de-guardado.ts`) dejaron de hacer falta y se sacaron de la lista.

**Resultado:** el grafo alcanza más de 50 módulos sin directiva. Aparecieron **4 hallazgos** y ninguno resultó un error real; los cuatro quedan en la lista de excepciones con su motivo:

- `lib/pedir-json.ts` · `leerCompartida`: es el corazón de `pedirJson`; el pedido compartido lleva `.then(ok, olvidar)` y el error le llega a cada llamador, que lo convierte en un error tipado.
- `lib/consentimiento-cookies.ts` · `avisarConsentimientoAlServidor`: documentado «nunca tira»; la elección ya quedó en la cookie y sin sesión el servidor da 401 a propósito.
- `lib/latido-en-vivo.ts` · `enviarLatido`: latido «se manda y se olvida» (AO1), no cambia nada de lo que ve el alumno.
- `lib/guardar-preguntas.ts` · `patch`: devuelve `{ res, data }`; `guardarPreguntas` mira `res.status`/`res.ok` y todo va en su `try/catch`, que devuelve `{ ok: false, error }` para que el diálogo lo muestre.

Tests nuevos (6): el grafo alcanza helpers (`lib/pedir-json.ts` entre ellos) y no entra en la API ni en los tests; las tres formas de devolver el `Response`; un helper que se queda con la respuesta sin mirarla se marca; el callback de `.then` no cuenta; y un archivo sin directiva, sin pedir que se ignore, no se mira.

Límites que quedan: no se sigue una referencia indirecta (`fetchImpl = fetch` pasado como parámetro, como en `lib/guardado-pendiente.ts`, que no se tocó); no se miran `XMLHttpRequest` ni `navigator.sendBeacon`; y un módulo sin directiva que solo importa un servidor-solo no entra en el grafo (no corre en el navegador).

Verificación: `npx vitest run tests/fetch-del-cliente-con-manejo`: 13 verdes; `tsc` y eslint limpios.

## LS401 · Los menores del revisor

- **Borrar algo que ya no existe (404).** Una materia o un cuestionario ya borrados desde otra pestaña o dispositivo dejaban el diálogo abierto con el texto genérico de error. Un 404 es lo que se quería, así que se trata como borrado: se saca de la lista, se cierra el diálogo y sale un aviso suave, sin `destructive` («Esa materia ya no estaba» / «Ese cuestionario ya no estaba», `ERRORES.yaNoEstaba`). Cualquier otro error sigue como en LS392. Código: `handleDeleteActiveProgram` y `handleDeleteQuiz` en `components/docente/use-panel-docente.ts`. Tests (2) en `use-panel-docente.ls392.test.tsx`: el cuestionario sale del store y no hay aviso destructivo; la materia sale del store, `showDeleteDialog` queda en `false` y el aviso es el suave.
- **El aviso de la ficha como región viva ya montada (patrón LS90c).** El aviso «No pudimos traer la preparación…» llevaba `role="alert"` y nacía con el texto: los lectores de pantalla avisan lo que cambia en una región que ya existía. Ahora el contenedor `<div role="status" className="empty:sr-only" data-aviso-de-preparacion>` está siempre montado (vacío no ocupa lugar ni se oculta con `display:none`) y el aviso, con su «Probar de nuevo», entra adentro; es `status` (cortés), como en `link-de-grupo.tsx`. Tests (3) en `ficha-alumno.ls392.test.tsx`: la región existe con `role="status"` y vacía antes del error y el aviso entra en la MISMA región; no usa `hidden` (`empty:sr-only`); y al reintentar con éxito el aviso sale y la región queda. Los tests anteriores buscan ahora el texto en vez de `role="alert"`. La guardia `tests/regiones-vivas-montadas.test.ts` sigue verde.

Verificación: `npx vitest run components/docente/ficha components/docente/use-panel tests/regiones-vivas tests/fetch tests/textos tests/sistema` verde; `tsc` y eslint limpios. Sin migraciones ni dependencias.
