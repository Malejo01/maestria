# Rendimiento en celular de lo nuevo de `loop6` · CH7 (20/12/2026)

Continúa `rendimiento-celular-2026-12-06.md` (AQ1). Se midió lo que cambió desde entonces: `/autodidacta`, la materia, `/history`, la portada del portal, «Hoy» y el seguimiento del curso. **Solo se midió: no se arregló nada** (las propuestas están al final).

## Cómo se midió

- Build de producción del worktree `ch7-medir` (rama `tanda-ch/ch7`, con CH1 a CH6), con `MAESTRIA_PORTAL_INSTITUCION=1 MAESTRIA_INSTITUCIONES=1 MAESTRIA_INSTITUCIONES_CURSOS=1` en el build y en el start. Servido con `scripts/qa/prod-contra-staging.mjs --puerto=3200` contra STAGING (el script comprobó `deployment_env = staging`). Turbopack pidió `turbopack.root` en el worktree: se puso temporalmente y se revirtió (`next.config.mjs` y `next-env.d.ts` quedaron sin cambios).
- Chromium móvil 390 × 844, CPU 4×, red «4G lenta» (150 ms, 1,6 Mbps, la de AA3, AM8 y AQ1, para poder comparar), caché apagada, mediana de 3 cargas en frío, 3 s de espera tras `load`. Las medidas son las de `scripts/qa/lib/vitales.mjs` (las mismas de `rendimiento-celular.mjs`); se corrió una copia fuera del repo que además guarda el elemento LCP y las rutas `/api/` que pide la página. La portada sin sesión se midió también con `rendimiento-celular.mjs` y `medir-lcp.mjs` (sin red limitada).
- Sesiones: el build de producción no tiene el ingreso de desarrollo, así que las cookies salieron del dev server de staging (`:3000`, mismo `AUTH_SECRET`) con `/api/auth/callback/dev`, igual que en `vitales.mjs`. Docente: `stg-user-0008` (`stg-user-0008`, la de AQ1). Alumna con muchas materias: `stg-demo-sofia`. Siembra ficticia `stg-ch7-…` (una alumna con 2 materias y resultados, una docente miembro del Instituto Demo con un curso y 6 alumnos que comparten), borrada al final (0 usuarios `stg-ch7-` restantes).
- Máquina: otros dos dev servers vivos (`:3000` y `:3100`) y sin vitest ni otros builds durante la medición. El TBT absoluto no es comparable con el de otros días.

## Tabla (mediana de 3, 4G lenta)

| Pantalla | FCP | LCP | TBT | CLS | JS KB | Elemento LCP | LCP del 06/12 |
|---|---|---|---|---|---|---|---|
| `/autodidacta` (alumna, 2 materias) | 944 | **5304** | 657 | **0,159** | 470 | `h1` «Me preparo solo para un examen» | no medida |
| `/autodidacta` (`stg-demo-sofia`, 54 materias, control) | 936 | **5664** | 686 | **0,213** | 470 | el mismo `h1` | no medida |
| `/autodidacta/<id>` (materia con resultados) | 1088 | 1088 | 732 | **0,138** | 503 | `h1` con el nombre de la materia | no medida |
| `/history` (`stg-demo-sofia`) | 1020 | 1020 | 661 | 0,002 | 517 | `p` «Lo que hiciste, los temas que te conviene refor…» | no medida |
| `/history` (alumna sembrada) | 1024 | 1024 | 722 | 0,045 | 517 | el mismo `p` | no medida |
| `/i/instituto-demo` (sin sesión) | 1888 | 1888 | 324 | 0,000 | 330 | `p` «Instituto de formación docente ficticio para…» | no medida (portada nueva) |
| `/teacher` (`stg-user-0008`) | 1076 | **5972** | 665 | 0,027 | 512 | `p` de la oferta de la demo («Con una materia y alumnos de ejemplo…») | 1376 |
| `/teacher/institucion/seguimiento` (docente del Instituto Demo, 6 alumnos) | 1088 | 1124 | 662 | 0,000 | 466 | `p` «Ves el nombre de cada persona…» | no medida |

Corridas sueltas de LCP: `/autodidacta` 5860 / 5148 / 5304; `stg-demo-sofia` 5732 / 5356 / 5664; `/teacher` (6 corridas) 6472, 5680, **1080**, 6308, 5972, 5632 (una de seis no mostró la oferta como elemento más grande; las otras cinco, entre 5,6 y 6,5 s).

Portada sin sesión, con las herramientas del repo: `rendimiento-celular.mjs` (4G lenta) FCP/LCP 1868, TBT 308, CLS 0, INP 16 ms, JS 330 KB, puntaje ≈ 92; `medir-lcp.mjs` (solo CPU 4×, sin red limitada, 5 cargas) mediana 508 ms.

Comparación con el 06/12: solo `/teacher` está en las dos mediciones. Pasó de **1376 a 5972 ms** (JS 461 → 512 KB). Ver la causa más abajo: no es una regresión del servidor sino que la docente sembrada `stg-user-0008` ahora muestra la oferta de la demo, que llega después de un fetch.

**Cumplen LCP ≤ 2,5 s:** `/autodidacta/<id>`, `/history`, `/i/instituto-demo`, `/teacher/institucion/seguimiento`. **No cumplen:** `/autodidacta` y `/teacher` (con la docente sembrada `stg-user-0008`). CLS ≥ 0,1 en `/autodidacta` (0,159 y 0,213) y en `/autodidacta/<id>` (0,138).

## Gasto de IA

Filas de `ai_usage_log` en staging (consulta de solo lectura con `resolveDbTarget`, marcador `deployment_env = staging`): **antes 1277, después 1277: diferencia 0.** Ninguna pantalla medida pidió una ruta de generación: las rutas `/api/` observadas fueron `contexto`, `viewer`, `profile`, `avisos`, `autodidacta`, `materias-progreso`, `repaso`, `quiz/history`, `teacher/plan|programs|ejemplo|onboarding|…` (todas lecturas).

## Causa de cada pantalla fuera de la meta (leída en el código y confirmada con los tiempos de red)

Sonda de una carga a 4G lenta: el evento `load` llega a los **3,9–4,4 s** (≈ 500 KB de JS a 1,6 Mbps con la CPU 4× más lenta) y recién entonces el navegador empieza a pedir `/api/…`.

### `/autodidacta` (LCP 5,3 s, CLS 0,16)

`app/(app)/autodidacta/page.tsx` es un componente de cliente (`'use client'`). Hasta que `/api/autodidacta` no responde, `estado` es `null` y la pantalla dibuja solo «Armando tu espacio» con un `Cargando` (líneas 85 a 89); el `h1` de «Me preparo solo para un examen» (línea 97) sale recién después. En la sonda: `load` a 3887 ms, `/api/autodidacta` responde a 5111 ms, `/api/student/materias-progreso?detalle=0` a 5407 ms (la tarjeta de cada materia llega en un segundo fetch y acomoda la lista: de ahí el CLS 0,16 a 0,21). Es exactamente el patrón de AQ1: el contenido espera un fetch del navegador que el servidor podría hacer (`leerAutodidacta(viewer.id)` y `leerResumenDeMaterias` ya existen y son los que usan las rutas `/api/autodidacta` y `/api/student/materias-progreso`). El `layout.tsx` de la carpeta ya llama a `getViewer()` en el servidor, así que el usuario ya está resuelto ahí.

### `/teacher` con la docente sembrada `stg-user-0008` (LCP 6,0 s; 1,1 s en una corrida de seis)

El elemento más grande es la tarjeta de oferta de la demo (`components/docente/demo-guiada.tsx`, `DemoGuiada`). Solo se dibuja cuando `useMateriaDeEjemplo()` (`components/docente/materia-de-ejemplo.tsx`) recibe la respuesta de `/api/teacher/ejemplo` y no hay ejemplo creado, y además `descartada` (leída de `localStorage` en un `useEffect`) es falsa. En la sonda `/api/teacher/ejemplo` responde a 5854 ms, y es el octavo de 13 fetches que dispara «Hoy» al hidratar (cola de conexiones a 1,6 Mbps). La tarjeta aparece tarde y, como es más grande que los accesos y el título, pasa a ser el LCP. La medición de AQ1 dio 1376 ms con la misma cuenta; no se sabe por qué entonces no se vio la oferta (el estado de `stg-user-0008` en staging cambió desde el 06/12: no se pudo comprobar si tenía ejemplo creado o pasos hechos). Hoy la oferta aparece, y es el caso de una docente nueva, que es justamente a quien se le ofrece. El resto de «Hoy» (título, accesos, plan, buscador) sale en el HTML y pinta a 1,1 s; la corrida de 1080 ms es la que no mostró la oferta como elemento grande.

Esta causa no es el patrón limpio de AQ1: aun con el estado del ejemplo leído en el servidor, la tarjeta depende de `localStorage` (`descartada` arranca en `true` hasta hidratar), así que no se dibujaría antes de que cargue el JS (~4,4 s). Ver propuesta 2.

## Propuestas (no se aplicó ninguna)

### 1. `/autodidacta`: primera lectura en el servidor (patrón AQ1, el único que entra)

- Archivos: `app/(app)/autodidacta/page.tsx` pasa a Server Component (lee `getViewer()`, y en paralelo `leerAutodidacta(viewer.id)` y `leerResumenDeMaterias(viewer.id)`, con el mismo `try/catch` que cae al camino de siempre); el contenido actual pasa a `app/(app)/autodidacta/autodidacta-cliente.tsx` (`'use client'`) con una prop `inicial?: { estado, resumen }`; con `inicial`, `estado` y `resumen` arrancan cargados y se saltan los dos primeros fetches (el mismo cambio que `practicar-cliente.tsx` en AQ1). Se mantiene `loading.tsx`. Tests: adaptar `page.test.tsx` y agregar uno de que con `inicial` el `h1` está en el primer render y que sin él se pide como hoy.
- Sin cambiar textos ni lógica. El `h1` y las tarjetas (con su avance) saldrían en el HTML: LCP esperado cercano al primer pintado (≈ 1 a 1,9 s, como `/practicar` en AQ1) y CLS ≈ 0 en la lista (las tarjetas llegan ya completas).
- Estimación: 2 a 2,5 h (el archivo tiene 398 líneas y varios `useEffect` que leen `?aprobada=1` y el código del link; esos quedan del lado del cliente sin tocar). Riesgo: `leerResumenDeMaterias` pesa más que `leerAutodidacta` (`stg-demo-sofia` tiene 54 materias): conviene medir el TTFB antes y después.

### 2. `/teacher`: la oferta de la demo (no es AQ1 puro; proponer, no hacer sin decidir)

- Opción A (cambia lógica, acotada): que la oferta no dependa de un fetch ni de `localStorage` para dibujarse. La página (ya Server Component, `app/(app)/teacher/page.tsx`) lee el estado del ejemplo como lee el plan (`materia-de-ejemplo-server.ts`) y el «descartada» pasa de `localStorage` a una cookie que el servidor también lee. Archivos: `app/(app)/teacher/page.tsx`, `components/docente/panel-del-docente.tsx`, `components/docente/demo-guiada.tsx`, `components/docente/materia-de-ejemplo.tsx` (`useMateriaDeEjemplo` con estado inicial) y sus tests. Estimación: 2 a 3 h, con migración de quien ya la descartó en `localStorage` (vuelve a verla una vez). Cambia dónde se guarda una preferencia: decisión de Mauro.
- Opción B (sin tocar código): aceptar que la oferta es un elemento opcional que llega tarde y que el LCP «real» de una docente que ya tiene ejemplo o pasos hechos es el de AQ1 (≈ 1,1 a 1,4 s). Menos honesta con una docente nueva, que es la que la ve.
- Opción C (mínima, 1 h): que el estado `estado === null` reserve el hueco de la tarjeta (alto fijo) para que no mueva nada. No baja el LCP, sí el CLS.

### 3. CLS de `/autodidacta/<id>` (0,138)

Sin causa leída todavía (el LCP está en 1,1 s). Probable: bloques que llegan por fetch después del `h1` (`/api/autodidacta/<id>/curso`, `/compartir`, `/opinion`, `/api/student/repaso`) y empujan lo de abajo. Mirar con `scripts/qa/medir-cls.mjs` y reservar alto. Estimación: 1 h. Va como ítem, no se tocó.

## Lo que se dejó como estaba

- Ningún archivo del repo cambió salvo este `.md`. No se tocó `images.unoptimized`, no se crearon índices ni migraciones, no se subieron dependencias, no se copiaron `.env*` (el script lee `.env.staging.local` y de `.env.local` solo las claves de IA, que no se usaron).
- Servidor de `:3200` detenido. Los dev servers de `:3000` y `:3100` siguen como estaban.
- No se midieron `/practicar`, `/aulas` ni la ficha del alumno: no estaban en el encargo.

## CH7b · después (`/autodidacta` leída en el servidor, commit `a400ca88`)

Mismo método que arriba (build de producción con las tres variables, :3200 contra staging, 390 px, CPU 4×, 4G lenta, mediana de 3). Alumna sembrada `stg-ch7-` con 2 materias y resultados (borrada al final) y `stg-demo-sofia` (54 materias). Control: `/history` de `stg-demo-sofia`, que no cambió.

| Pantalla | LCP antes → después | CLS antes → después | FCP después | TBT antes → después | JS KB antes → después | Elemento LCP después |
|---|---|---|---|---|---|---|
| `/autodidacta` (alumna sembrada, 2 materias) | 5304 → **1060** | 0,159 → **0,000** | 1060 | 657 → 690 | 470 → 470 | `h1` «Me preparo solo para un examen» |
| `/autodidacta` (`stg-demo-sofia`, 54 materias) | 5664 → **1108** | 0,213 → **0,141** | 1060 | 686 → 701 | 470 → 470 | el mismo `h1` |
| `/autodidacta/<id>` (extra, no cambió) | 1088 → 1140 | 0,138 → 0,138 | 1140 | 732 → 835 | 503 → 503 | `h1` de la materia |
| `/history` (`stg-demo-sofia`, control) | 1020 → 1044 | 0,002 → 0,002 | 1044 | 661 → 641 | 517 → 517 | `p` «Lo que hiciste…» |

El control de `/history` da lo mismo que en la primera medición (1020 → 1044 ms, TBT 661 → 641): la máquina está igual. Corridas de LCP: alumna 1944 / 1016 / 1060 (la primera, en frío del servidor); `stg-demo-sofia` 1176 / 1060 / 1108.

**TTFB** (inicio de la respuesta, `responseStart`): 31 ms (alumna) y 20 ms (`stg-demo-sofia`). Es bajo porque `loading.tsx` se envía de inmediato (streaming) y la lectura del servidor llega después, dentro del mismo documento; por eso se midió además cuándo termina el HTML (`responseEnd`, con la red limitada): **432 ms** (alumna) y **821 ms** (`stg-demo-sofia`, más datos). No se midió el TTFB «antes» (no estaba en la primera tanda de medidas).

Las rutas `/api/` ya no incluyen `/api/autodidacta` ni `/api/student/materias-progreso`: solo quedan las de contexto, viewer, perfil, avisos y `repaso`.

**CLS restante en `stg-demo-sofia` (0,141):** con 54 materias queda algo que se acomoda después (no se leyó la causa; la alumna de 2 materias dio 0). **`/autodidacta/<id>` sigue en 0,138** (ítem aparte, propuesta 3).

**Gasto:** `ai_usage_log` en staging, antes 1277 y después 1277: diferencia 0. Servidor de :3200 detenido; `next.config.mjs` y `next-env.d.ts` revertidos.

## CI5 · Medición final en build de producción (commit `5a9a5fcc`)

Mismo método que CH7 y CH7b: build de producción con `MAESTRIA_PORTAL_INSTITUCION=1 MAESTRIA_INSTITUCIONES=1 MAESTRIA_INSTITUCIONES_CURSOS=1`, servido con `prod-contra-staging.mjs --puerto=3200` contra STAGING (el script comprobó `deployment_env = staging`), 390 × 844, CPU 4×, 4G lenta, caché apagada, mediana de 3 cargas en frío, 3 s tras `load`. Cookies del dev de staging en :3100; :3000 no se usó. Siembra ficticia `stg-ci5f-…`, borrada al final (0 filas con `ci5f`).

| Pantalla | CLS CH7b → CI5 | LCP CH7b → CI5 | Elemento LCP | `responseEnd` CH7b → CI5 | Nodos que saltan |
|---|---|---|---|---|---|
| `/autodidacta` (`stg-demo-sofia`, 54 materias) | 0,141 → **0,000** | 1108 → 1208 | `h1` | 821 → 970 | ninguno (en la 1.ª corrida, con el servidor en frío, el pie: 0,072) |
| `/autodidacta` (alumna `stg-ci5f-`, 2 materias) | 0,000 → 0,000 | 1060 → 1032 | `h1` | 432 → 786 (*) | ninguno |
| `/autodidacta/<id>` (con resultados) | 0,138 → **0,000** | 1140 → 1224 | `p` de «Repasar hoy» | — → 867 | ninguno |
| `/autodidacta/<id>` (en un curso) | no medida → **0,565** | no medida → **5892** | `p` de «Compartir con tu docente» | — → 823 | todo lo de abajo de la tarjeta, en un salto a ~5,9 s |
| `/history` (control) | 0,002 → 0,002 | 1044 → 1040 | `p` «Lo que hiciste…» | — → 235 | pestaña «Por tema» (0,0016) |

(*) No comparable: la alumna de CH7b no tenía respuestas para repasar; la de CI5 tiene 4 erradas y «Repasar hoy» muestra 4. La comparable es `stg-demo-sofia`: +149 ms.

**Cumple** en `/autodidacta` y en la materia con resultados: el LCP de sofía sube 100 ms (el tope) y el `responseEnd` 149 ms (tope 200). `/api/student/repaso` ya no se pide al cargar.

**No cumple: la materia en un curso (CLS 0,565, LCP 5,9 s).** `compartir-con-el-docente.tsx` arranca con `curso = null` y pide `/api/autodidacta/<id>/curso` en un `useEffect`; con CPU 4× y 4G lenta la respuesta llega a ~5,9 s, la tarjeta aparece arriba y empuja todo, y pasa a ser el LCP. En dev (sin limitar) eran 0,035: por eso CI5 no lo vio. Sin curso la ruta responde vacía y no mueve nada. Va como **CI8**.

**Gasto:** `ai_usage_log` en staging 1277 antes y después.

## CJ5 y CI8 · build de producción (base `bbc34947`, 20/12/2026)

Mismo método que CI5 final: build de producción con `MAESTRIA_PORTAL_INSTITUCION=1 MAESTRIA_INSTITUCIONES=1 MAESTRIA_INSTITUCIONES_CURSOS=1`, servido con `prod-contra-staging.mjs --puerto=3200` contra STAGING (el script comprobó `deployment_env = staging`), 390 × 844, CPU 4×, 4G lenta, caché apagada, mediana de 3 cargas en frío, 3 s tras `load`. `turbopack.root` puesto y revertido. Cookies del dev de staging en :3100 (`/api/auth/callback/dev`); :3000 no se usó. Siembra ficticia `stg-cj5-…` (borrada al final). Medido en dos tandas de build: «antes» (`bbc34947`), «después 1» (pie) y «después 2» (pie + tarjeta del curso sin portal).

| Pantalla | CLS antes → después | LCP antes → después | `responseEnd` antes → después | Nodos que saltan antes → después |
|---|---|---|---|---|
| `/history` (`stg-demo-sofia`) | 0,002 → 0,002 | 1056 → 1044 | 239 → 234 | pestaña «Por tema» (0,0016, no es el pie) → igual |
| `/history` (alumna sembrada) | no medida → 0,000 | no medida → 1060 | — → 226 | — → ninguno |
| `/autodidacta` (`stg-demo-sofia`, 54 materias) | 0,000 (mediana; **1.ª carga 0,072**) → 0,000 (3 de 3) | 1492 → 1232 | 965 → 939 | **el pie** (1.ª carga) → ninguno |
| `/autodidacta` (alumna, 2 materias) | 0,000 → 0,000 | 1116 → 1088 | 831 → 810 | ninguno |
| `/autodidacta/<id>` (con resultados) | 0,000 → 0,000 | 1544 → 1324 / 1264 | 1343 → 855 / 872 | ninguno |
| `/autodidacta/<id>` (curso, nunca decidió; CI8) | 0,000 (1.ª carga **0,072: el pie**) → 0,000 | 1560 → 1436 (*) | 1264 → 1290 | **el pie** (1.ª carga) → ninguno |
| `/autodidacta/<id>` (curso, **ya marcó**) | **0,291** → **0,000** | **5784 → 1452** (mediana 5784 → 1452) | 1289 → 1310 | la tarjeta entra a los ~5,7 s y empuja todo → ninguno |
| `/autodidacta/<id>` (curso, **ya desmarcó**) | **0,428** → **0,000** | **5504 → 1572** | 1273 → 1263 | ídem → ninguno |

(*) Medianas de las corridas de la 2.ª tanda; en la 1.ª con el servidor frío hubo una carga de 4372 ms (el `responseEnd` también: 4153), que no se repitió. Las 3 corridas de la 2.ª tanda: 1592 / 1772 / 1436 (antes 1976 / 1548 / 1560). Ruido del servidor en frío, no del cambio.

Los dos casos «ya decidió» (marcó / desmarcó) **no tenían «antes» en CI5**: se sembraron para esta medición (con el cambio del pie ya aplicado; el pie no estaba entre sus nodos).

### Causa

1. **El pie «Términos y condiciones»** (`components/caparazon/caparazon.tsx`): confirmado. Aparece como nodo que salta (`footer … y 719→0`, 0,0723) en la **primera carga en frío** de `/autodidacta` y de la materia en un curso: con el contenido todavía corto, el pie entra en la pantalla (a y = 719 de 844) y se va hacia abajo cuando llega el resto. Las cargas siguientes (servidor caliente, el contenido llega antes del primer cuadro) dan 0, por eso la mediana de CI5 decía 0,000 y CH7 midió 0,045 en `/history`. Arreglo: `main` con `min-h-dvh` (además de `flex-1`): el pie empieza siempre bajo el borde. No se tocó el pie, sus textos ni su posición (sigue en el flujo, sobre la barra inferior a 390).
2. **La tarjeta del curso de quien ya decidió** (aviso del lead): confirmado en build de producción. `CompartirConElDocente` la dibujaba con `createPortal` en `#lugar-de-la-tarjeta-del-curso`, y un portal no existe en el HTML del servidor: la tarjeta (~465 px) solo aparecía después de hidratar (~5,7 s con CPU 4× y 4G lenta), era el LCP y empujaba todo lo de abajo (0,29 y 0,43). CI8 resolvió el caso de quien **nunca decidió** (va arriba, con el HTML) pero no este. Arreglo: si el servidor ya leyó el curso y ella decidió, la página monta `<CompartirConElDocente enSuLugar>` dentro del lugar (sin portal): llega con el primer HTML. Quien nunca decidió y quien no tiene lectura del servidor (fetch) quedan como estaban.

### Decisión para revisar

Quien ya decidió ahora ve la **sugerencia de la docente** (si hay una) en el lugar de la tarjeta (más abajo en la página) y no bajo el título, porque es un solo componente. Si se quiere la sugerencia arriba, hay que partir el componente en dos (aviso/sugerencia y tarjeta) con un estado compartido: fuera del alcance de CJ5.

### Gasto

`ai_usage_log` en staging: antes 1277, después 1277 (0 filas nuevas). Ninguna pantalla medida pidió una ruta de generación.
