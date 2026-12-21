# CY4 · La carga de los caminos del piloto a 390, medida en build

Tanda: [tanda-cy-2026-12-21.md](../tandas/tanda-cy-2026-12-21.md), ítem CY4. Fecha: 21/12/2026. **Solo se midió: no se arregló nada** (la app no cambió).

## Resultado en una línea

De las 7 pantallas, **3 pasan** (el link del curso sin y con cuenta, y la portada con el traspaso) y **4 no** (la materia de la invitada, los cursos de la docente, el seguimiento con 30 alumnas y la ficha del admin). Por la regla escrita antes de medir: **CY5 con esas pantallas** (ver «La regla aplicada»). Las dos corridas dieron lo mismo en cada pantalla.

## Cómo se midió

El método de CH7, CI5, CJ5 y CS5, para poder comparar.

- Build de producción de `345e4754` (CY1–CY3, CY6 y el arreglo de la marca de CX6), servido en :3200 con `scripts/qa/prod-contra-staging.mjs` contra staging, con `MAESTRIA_PORTAL_INSTITUCION`, `MAESTRIA_INSTITUCIONES` y `MAESTRIA_INSTITUCIONES_CURSOS`.
- Chromium a 390 × 844, CPU 4×, «4G lenta» (150 ms, 1,6 Mbps) y sin caché. Mediana de 3 cargas en frío, con 3 s de espera después de `load`, con `scripts/qa/lib/vitales.mjs`.
- Sesiones: la cookie sale del dev server de staging de :3100 (como CU4, C161); las cookies de `localhost` no distinguen puerto. **No se usó :3000 ni su ingreso.**
- Medida por `e2e/cy4-carga-del-piloto.spec.ts` (se saltea sin `CY4_MEDIR=1`). Siembra `stg-cy4-…` sobre el Instituto Demo: una docente, 3 cursos, 30 alumnas con nombre largo que comparten (3 prácticas cada una sobre los 12 temas del temario), una cuenta, y la invitada del portal con 2 resultados. IA atajada: 0 pedidos.
- La pantalla 3 gasta la invitada (el traspaso la reclama), así que **cada carga trae su invitada y su cuenta nuevas**.
- La pantalla 7b (1366 px) usa el mismo método con una pantalla de escritorio (sin celular ni toque; CPU 4× y 4G lenta igual, para comparar con la 7a).
- Antes de cada pantalla, una carga de reconocimiento comprueba que respondió 200 y terminó en la ruta esperada, y anota el elemento del LCP.

## La tabla (mediana de 3 cargas; entre paréntesis, la segunda corrida)

LCP y TBT en ms. KB de JavaScript transferido.

| # | Pantalla | LCP | CLS | TBT | JS KB | Elemento del LCP | ¿Pasa? |
|---|---|---|---|---|---|---|---|
| 1 | `/i/instituto-demo/c/‹token›` sin sesión | 1404 (1424) | 0 (0) | 354 (366) | 321 | `p` «Para sumarte a un curso necesitás una cuenta…» | Sí |
| 2 | el mismo link con una cuenta, antes de sumarse | 2120 (2156) | 0 (0) | 366 (350) | 321 | `p` «Al sumarte no compartís nada…» | Sí |
| 3 | `/i/instituto-demo` con cuenta + invitada (traspaso) | 2180 (2216) | 0 (0,089) | 414 (471) | 335 | `p` «Instituto de formación docente ficticio…» | Sí (CLS cerca) |
| 4 | `/autodidacta/‹id›` de la invitada, 2 resultados | 2372 (2372) | 0 (0) | **621 (672)** | 518 | `p` «Elegí qué unidades repasar…» | **No: TBT** |
| 5 | `/teacher/institucion/cursos`, 3 cursos | 1616 (1656) | 0 (0) | **828 (804)** | 468 | `p` «Armá un curso sobre un programa de tu instituto…» | **No: TBT** |
| 6 | `/teacher/institucion/seguimiento?curso=‹id›`, 30 alumnas | 2476 (2548) | 0 (0) | **716 (740)** | 476 | `p` «Ves el nombre de cada persona…» | **No: TBT** |
| 7a | `/admin/instituciones/3` a 390 | **2704 (2700)** | 0 (0) | **699 (535)** | 381 | `p` «El portal está prendido…» | **No: LCP** (y TBT en la 1.ª) |
| 7b | `/admin/instituciones/3` a 1366 | **2676 (2712)** | 0 (0) | 547 (519) | 381 | `p` «El portal está prendido…» | **No: LCP** |

Umbrales: LCP 2,5 s, CLS 0,1, TBT 600 ms.

Las tomas sueltas (LCP / TBT, en ms), primera corrida · segunda corrida:

| # | 1.ª corrida | 2.ª corrida |
|---|---|---|
| 1 | 1436/314 · 1384/354 · 1404/374 | 1432/382 · 1424/366 · 1416/344 |
| 2 | 2120/384 · 2124/366 · 2076/350 | 2192/360 · 2108/350 · 2156/341 |
| 3 | 2176/328 · 2192/430 · 2180/414 (CLS 0 · 0 · 0,089) | 2216/365 · 2272/471 · 2192/479 (CLS 0,089 · 0,089 · 0) |
| 4 | 1584/811 · 2400/621 · 2372/567 | 1608/652 · 2388/672 · 2372/695 |
| 5 | 1140/828 · 1616/672 · 1828/843 | 1132/804 · 1656/641 · 1688/890 |
| 6 | 2112/716 · 2476/694 · 2852/767 | 2048/719 · 2828/740 · 2548/817 |
| 7a | 2152/699 · 2912/700 · 2704/528 | 1952/597 · 2700/535 · 2748/534 |
| 7b | 1968/555 · 2676/499 · 2692/547 | 1940/518 · 2712/536 · 2724/519 |

**Cuánto tarda en aparecer «Seguí con…» (pantalla 3):** 10,4 · 9,6 · 9,6 s (primera corrida) y 9,8 · 9,6 · 9,6 s (segunda); mediana **9,6 s** desde el inicio de la navegación. Es la primera carga, antes del `router.refresh()`: la portada se ve a los 2,2 s con el instituto, y la línea de lo practicado como invitada llega ~7 s después (traspaso por `POST /api/student/guest/claim`, el refresco y la línea de CX6). La regla no mira este tiempo, así que **no dispara CY5 por sí solo**; queda anotado para el consejo.

## Comparación con lo medido antes

| Pantalla | Antes | Ahora | Nota |
|---|---|---|---|
| `/i/instituto-demo` sin sesión | LCP 1,9 s, TBT 324 (CH7, C177), TBT 180 (CS5) | no se midió sin sesión; con cuenta + invitada, LCP 2,2 s, TBT 414–471 | el traspaso suma ~0,3 s de LCP y ~100 ms de TBT |
| `/autodidacta/‹id›` | TBT 383–456, LCP 1,2 s (CS5, alumna con 2 resultados) | TBT 621–672, LCP 2,4 s (invitada) | no es la misma pantalla de la misma persona; sube TBT 50 % y LCP al doble |
| `/teacher/institucion/seguimiento` | TBT 662 (CH7) y 371–413 (CS5), LCP 1,1–1,3 s, 6 alumnos | TBT 716–740, LCP 2,5 s, **30 alumnas** | el LCP casi se duplica con 30 alumnas |
| `/teacher/institucion/cursos`, el link del curso, la portada con cuenta, la ficha del admin | no existía medición | la tabla de arriba | línea de base |

Las condiciones son las mismas, pero la máquina y la siembra no: son órdenes de magnitud, no diferencias finas.

## La regla aplicada

Escrita antes de medir: si ninguna pantalla pasa LCP 2,5 s, CLS 0,1 ni TBT 600 ms, no se arregla nada; si una o más pasan alguno, el consejo arma CY5, con un solo arreglo por pantalla, el patrón de AQ1 (leer en el servidor lo que hoy llega por fetch), archivos escritos antes de empezar y un A/B limpio como CS5 (`git revert --no-commit`); si el A/B no mejora, se revierte (C149).

**Pasan algún umbral cuatro pantallas, así que hace falta CY5 con estas pantallas:**

1. **4 · `/autodidacta/‹id›` de la invitada** (TBT 621 y 672).
2. **5 · `/teacher/institucion/cursos`** (TBT 828 y 804; es la peor).
3. **6 · `/teacher/institucion/seguimiento`** (TBT 716 y 740; LCP 2,48 y 2,55 s en el límite).
4. **7 · `/admin/instituciones/‹id›`** (LCP 2,70 y 2,70 s a 390; 2,68 y 2,71 s a 1366). El TBT queda en 519–547 a 1366 y en 535–699 a 390.

Lo que se vio y el consejo tiene que tener en cuenta al escribir CY5:

- **El patrón de AQ1 no encaja a primera vista.** Las pantallas 5 y 6 ya son Server Components (`page.tsx` sin `'use client'`, sin fetch del navegador para lo principal). El TBT de 700–830 ms parece ser la hidratación del caparazón del docente y de los componentes de cliente de la pantalla, y CS5 ya mostró que el peso común está en los textos, Framer Motion y Radix (no se arregla por pantalla). Antes de elegir el arreglo de cada una hace falta atribuirlo con `scripts/qa/peso-de-pagina.mjs --por-modulo`; si el arreglo es compartir el peso común, la respuesta es el plan para partir `lib/textos.ts` de CS5, que va «para revisar con Mauro» (no lo decide el consejo solo).
- **El LCP de 5, 6 y 7 salta entre cargas** (por ejemplo, 1,1 · 1,6 · 1,8 s en la pantalla 5, y 2,0 · 2,7 · 2,7 s en la 7a): la primera carga de cada tanda sale más rápida. El elemento del LCP es siempre un `p` de texto, no una imagen. La mediana es el valor que decide, pero el ruido es de ±0,5 s en el LCP: un A/B de CY5 necesita al menos 5 cargas por rama.
- **`app/(portal)` no tiene `loading.tsx`** (dato de la tanda). Las pantallas 1 a 3 pasan sin él; un `loading.tsx` es una opción de CY5 solo si se mide que ayuda (C160: el *streaming* deja la copia oculta).
- **Pantalla 3, CLS 0,089 en 3 de 6 cargas** (0 en el resto): bajo el umbral, pero casi en él. Lo más probable es la línea «Progreso recuperado» de CX6 al aparecer. No cuenta para la regla; si CY5 toca la portada, hay que reservarle el alto.
- **«Seguí con…» a los 9,6 s** (ver arriba): conviene que CY5 decida si se mide mejor o se aprieta el camino del traspaso.

## Lo que no se midió, y por qué

- **El link del curso sin sesión no se midió con el traspaso** (no tiene): es la pantalla 1.
- **La pantalla 3 mide la primera carga con invitada; el tiempo hasta «Seguí con…»** sale de una carga aparte con las mismas condiciones, no de las tres medidas de `vitales.mjs`. Se hicieron 3 por corrida.
- **La ficha del admin a 1366 usa CPU 4× y 4G lenta** (no la red de un proyector): sirve para comparar con la de 390, no como «lo que ve Mauro».
- **El INP a 1366 queda vacío** (sin toque, `vitales.mjs` no genera interacciones): no estaba en la regla.
- **`/teacher` («Hoy»)** no se midió, por decisión de la tanda (CH7, opción A).
- El JSON de la primera corrida se borró al lanzar la segunda (Playwright vacía la carpeta de salida): sus medianas y tomas están en este documento; el de la segunda quedó en `medidas-2.json` del scratchpad.

## Gasto de IA y limpieza

- `ai_usage_log` de staging: **1279 filas antes y 1279 después**, en las dos corridas. Pedidos a rutas de IA: 0.
- Filas `stg-cy4-` después: **0 usuarios, 0 cursos, 0 programas** (verificado por el propio spec al terminar).
- `next.config.mjs` y `next-env.d.ts` sin cambios (`git status`: solo los dos archivos nuevos de CY4 y la tanda sin trackear).
- Gasto de Claude y de Gemini: USD 0.
