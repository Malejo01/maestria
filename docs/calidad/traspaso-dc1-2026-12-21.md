# DC1 · El traspaso en una sola transacción: el A/B

Tanda: [tanda-dc-2026-12-21.md](../tandas/tanda-dc-2026-12-21.md), ítem DC1 (C236), sección «A/B (al final)». Fecha: 21/12/2026.

## Decisión: **queda**

- La mediana de «Seguí con…» (pantalla 3) baja de **10461 ms** a **7032 ms**, o sea **0,672 × la de «sin»**. La regla pide menos de 5000 ms **o** como mucho 0,70 ×, así que la cumple por la segunda condición.
- El control (LCP de la pantalla 1) se mueve **−1,1 %** (1416 → 1400 ms). La regla admite ±5 %.
- La 3b no empeora: «¿Es tuya?» pasa de 5012 a 4866 ms (**−2,9 %**). El tope era +5 %.
- El CLS de la 3 sube de 0 a 0,135. Se informa y no decide, como dice la regla.

Queda por menos de 3 puntos de margen (0,672 contra 0,70) y sin llegar a los 5 s.

## Cómo se midió

- **Builds.** «Con»: `tanda-dc/integracion` en `288073d3`, el build ya hecho en el worktree `dc`. «Sin»: `5b5e38fb` (`loop6/pre` sin DC), construido en `cy5a` con `turbopack.root` puesto para el build y revertido después (`git checkout -- next.config.mjs next-env.d.ts`).
- **Servidores.**
  - Cada rama se sirvió en :3200 con `scripts/qa/prod-contra-staging.mjs`. Las tres llaves del portal estaban puestas, junto con `ADMIN_EMAILS=stg-admin-qa@staging.invalid`.
  - Las sesiones salieron de un dev server de staging en :3100 (`E2E_SESION_BASE`), que sirvió `cy5a` (`5b5e38fb`) con su `turbopack.root` temporal.
  - El de `l6pre` no servía para las sesiones: tiene la portada vieja, con acordeón y sin los pasos de BW1, y `llegarA` no la recorre.
- **Spec.** `CY4_MEDIR=1`, `e2e/cy4-carga-del-piloto.spec.ts -g "(1|3|3b) · "`, con las condiciones de siempre: 390 × 844, CPU 4×, 4G lenta, sin caché. Cada corrida hace 3 cargas de medición y 3 sondas de «aparece» por pantalla.
- **Orden intercalado:** sin 1 (22:51), con 1 (22:56), con 2 (23:01), sin 2 (23:09), sin 3 (23:14), con 3 (23:23). Son 3 corridas por rama, o sea **9 tomas por rama y pantalla**. Corrió un solo Playwright por vez, con la máquina sola; :3000 no se tocó.
- **Una corrida repetida.** El primer intento de «con 3» cortó en la siembra, antes de medir: la invitada no pudo entrar al portal de :3100 por el tope de 60 entradas por hora por IP (`reglaDeTope`). Ese tope vive en la memoria del dev server y se gastó con las 5 corridas anteriores, a 12 invitadas cada una. Se reinició :3100 y se repitió la corrida. El build medido no tuvo nada que ver. Para la próxima: con más de 4 corridas seguidas de 3/3b, reiniciar :3100 en el medio.

### Paso 0 (en el spec, igual en las dos ramas)

- **Medición del claim y del RSC.** En `sonda()`, un `addInitScript` envuelve `fetch` y anota dos tipos de pedido:
  - el `POST /api/student/guest/claim`;
  - los RSC (encabezado `RSC: 1` o `_rsc=`), marcando los que son prefetch.

  De cada uno guarda cuándo sale, cuándo llegan los encabezados y cuándo termina el cuerpo (leído de una copia), en ms desde el inicio de la navegación. El «RSC del refresco» es el primer RSC que no es prefetch y sale después de la respuesta del claim. Así se mide en las 3 sondas de cada corrida, que suman 9 por rama.
- **Chequeo de datos después de cada carga.** Corre en las 6 cargas de la 3 y en las 6 de la 3b de cada corrida, con `expect.soft`:
  - **3 (traspaso):** espera hasta 30 s a que la invitada quede reclamada por la cuenta. Después exige que la invitada no tenga filas en `teacher_programs`, `quiz_attempts` ni `autodidacta_resultados`, y que la cuenta tenga exactamente lo que tenía la invitada antes de la carga.
  - **3b (pregunta):** a los 3 s, la invitada sigue con lo mismo y con `claimed_by_user_id` NULL, y la cuenta tiene 0 en las tres tablas.

## Tabla de medianas (9 tomas por rama)

| Pantalla | Métrica | sin | con | Cambio |
|---|---|---|---|---|
| 1 · link del curso sin sesión (control) | LCP | 1416 | 1400 | −1,1 % |
| 3 · portada con cuenta + invitada (traspaso) | **«Seguí con…» aparece** | **10461** | **7032** | **−32,8 % (0,672 ×)** |
| 3 | LCP | 2460 | 2360 | −4,1 % |
| 3 | CLS | 0 | 0,135 | (informa) |
| 3 | TBT | 326 | 280 | |
| 3b · invitada de otro nombre (pregunta) | **«¿Es tuya?» aparece** | **5012** | **4866** | **−2,9 %** |
| 3b | LCP | 2360 | 2164 | −8,3 % |
| 3b | CLS | 0,15 | 0,16 | (informa) |
| 3b | TBT | 290 | 298 | |

Los tiempos están en ms. El JS es 322 KB en la 1 y 339 KB en la 3 y la 3b, igual en las dos ramas.

Tomas por corrida (en el orden de las corridas):

| | sin | con |
|---|---|---|
| 3 · «Seguí con…» | 10893/10563/10461 · 11527/10287/10514 · 10112/10428/10404 | 7111/7145/7032 · 6703/7006/6901 · 7021/7124/7468 |
| 3b · «¿Es tuya?» | 5077/4952/5012 · 4899/4969/4967 · 5265/5077/5271 | 5092/4601/4828 · 5025/4616/5147 · 4866/4968/4816 |
| 1 · LCP | 1624/1380/1456 · 1396/1416/1636 · 1640/1396/1376 | 1392/1400/1616 · 1428/1596/1388 · 1400/1380/1600 |

Las 9 tomas de «con» en la 3 quedan todas por debajo de la más baja de «sin» (6703–7468 contra 10112–11527).

## Paso 0: el claim y el RSC del refresco

Las medianas de 9 sondas por rama, en ms desde el inicio de la navegación:

| | sin | con | Cambio |
|---|---|---|---|
| 3 · el claim sale (≈ hidratación) | 4744 | 4435 | (no cambia el camino) |
| 3 · **duración del claim** (200) | **4668** | **1654** | **−3014 ms (−65 %)** |
| 3 · el RSC del refresco sale | 9436 | 6202 | |
| 3 · **duración del RSC del refresco** (200) | **984** | **797** | **−187 ms (−19 %)** |
| 3 · el RSC termina | 10418 | 6999 | |
| 3b · el claim sale | 4705 | 4615 | |
| 3b · duración del claim (409 `preguntar`) | 244 | 238 | igual |

**Lectura.**
- El camino es el que describe C235: hidratación (~4,4–4,7 s), claim, `router.refresh()` (un RSC) y el dibujo de «Seguí con…», unos 40 ms después de que termina el RSC.
- La transacción saca **3 s del claim** (4,67 → 1,65 s).
- El T+ (`pedidasYaPublicadas` en paralelo) saca ~0,19 s del RSC.
- En la 3b no hay RSC del refresco, porque la pregunta no refresca. El 409 tarda lo mismo en las dos ramas: CZ1 corre antes de `reclamarInvitado` y DC1 no lo tocó.
- Además del refresco, se ven los prefetch de `/i/instituto-demo/pedir` y de `/autodidacta/‹id›`. Son los mismos en las dos ramas y no entran en la cuenta.
- Lo que queda en «con» son ~4,4 s de hidratación, 1,65 s de claim y 0,8 s de RSC. Mientras el traspaso lo dispare el navegador, el piso que estimó C235 (~6 s) sigue en pie. Bajar de 5 s pide sacar el traspaso de después de hidratar, y eso está fuera de DC1.

## CLS

- **3:** sube de 0 a **0,135** en las 9 tomas. Es lo que anticipó la regla: con el arreglo, «Seguí con…» llega a los ~7 s, dentro de la ventana de la carga (`load` + 3 s + los toques), y empuja lo de abajo. En «sin» llegaba a los ~10,5 s, fuera de la ventana. No decide.
- **3b (aparte, para DC2):** da **0,16** en «con» contra 0,15 en «sin», en las 9 tomas de cada rama. DC2 (la pregunta después del encabezado) no bajó el CLS de la pregunta: ya no empuja el h1 ni la descripción, pero sigue empujando el buscador y la lista de carreras, que a 390 son casi toda la pantalla. Según la tanda, se informa y no decide. Es dato para la opción (b), que va a «para revisar con Mauro».

## Chequeos

- **Datos:** 36 de 36 en cada rama. Son 12 por corrida: 6 cargas de la 3 y 6 de la 3b.
  - En la 3, la invitada queda sin filas y con `claimed_by_user_id` puesto, y la cuenta tiene lo que tenía la invitada.
  - En la 3b, no se movió nada.
  - Ningún traspaso quedó a medias, tampoco en «sin», donde la página se cerraba con el claim todavía en el servidor.
- **IA:** `ai_usage_log` de staging dio 1279 antes y 1279 después en las 6 corridas (y en los dos intentos cortados), con 0 pedidos de IA.
- **Limpieza de staging:** después de cada corrida, incluidas las cortadas, quedaron 0 usuarios, 0 cursos y 0 programas `stg-cy4-`. La limpieza es la del `afterAll` del spec, que también borra las invitadas `stg-cy4-inv…`.
- **Servidores:** :3100 y :3200 quedaron apagados (solo se pararon las cadenas de procesos que levantó esta medición). :3000 no se tocó.
- **Worktrees:**
  - `next.config.mjs` y `next-env.d.ts` quedaron sin cambios en `dc` y `cy5a`.
  - `cy5a` quedó detached en `5b5e38fb`, sin cambios en archivos versionados: la copia del spec se volvió atrás después de medir.
  - El cambio del spec queda sin commitear solo en `dc`.
