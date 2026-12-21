# CY5a · El A/B del seguimiento (los temas de cada alumna solo con «Ver temas» abierto)

Tanda: [tanda-cy5-2026-12-21.md](../tandas/tanda-cy5-2026-12-21.md), ítem CY5a. Fecha: 21/12/2026. Método de CY4 con más cargas y un control en la misma sesión.

## Decisión: **se revierte** (C149)

La pantalla 6 (seguimiento con 30 alumnas) baja el TBT **6 %** (672 → 631 ms con 12 cargas por rama), y el criterio pedía al menos 10 %. LCP (sin cambio: 2438 → 2426 ms), CLS (0 en las dos) y JS (488 KB en las dos) quedan bien, pero la ganancia está dentro del ruido de la máquina: los controles, que no cambian entre ramas, se movieron 7 % (ver abajo). El arreglo reduce el DOM de la pantalla de 4030 a 910 elementos (medido en el test) y no se nota en TBT en esta máquina.

Para quien lea después: el cambio es correcto y los tests pasan; se revierte solo porque la regla de CY4 pide una ganancia medida. Si en el piloto la docente reporta lentitud en el seguimiento en un celular real, es el primer candidato para volver a aplicarlo (commit `a629bf2f`).

## Cómo se midió

- Mismo worktree (`cy5a`, `tanda-cy5/cy5a` con `origin/loop6/pre` mergeado, `622a4fd3`). «Con» es la punta; «sin» es la punta con `git revert --no-commit a629bf2f`, abortado después. `git status` queda limpio.
- Un build por cambio de rama con `turbopack.root` puesto y revertido, y las tres llaves (`MAESTRIA_PORTAL_INSTITUCION`, `MAESTRIA_INSTITUCIONES`, `MAESTRIA_INSTITUCIONES_CURSOS`). Servido en :3200 con `scripts/qa/prod-contra-staging.mjs` y `ADMIN_EMAILS=stg-admin-qa@staging.invalid`. Sesiones desde un dev server en :3100 (`E2E_SESION_BASE`), levantado desde este worktree con las variables de staging y las mismas llaves. No se tocó :3000.
- `CY4_MEDIR=1 e2e/cy4-carga-del-piloto.spec.ts`, 390 × 844, CPU 4×, 4G lenta, sin caché, 3 cargas por corrida. Corridas parciales con `-g "(1|5|6|8) · "` (pantallas 1, 5, 6 y el test de IA) y dos corridas del spec entero.
- Orden: con 1-2, sin 1-2 (espec entero), **y después, intercalando:** con 3-4, sin 3-4, con 5-6, sin 5-6.

## La ventana de carga (corridas descartadas)

A las 19:29 el lead avisó que corría la suite completa y un build de DA durante unos 20 minutos. Las corridas **con 1-2** (hechas antes del aviso, sin saber si ya había carga) y **sin 1-2** (19:50-20:05, pegadas a la ventana) se descartan para la decisión: en sin 1 y sin 2 el TBT de la pantalla 6 fue 1069 y 2142 ms y el del control (pantalla 1) bailó entre 257 y 404. La decisión usa solo las corridas 3 a 6 (20:06-20:30), con el equipo ya libre.

## Pantalla 6, 12 cargas por rama (corridas 3 a 6)

| Corrida | con: TBT (3 tomas) | con: LCP | sin: TBT (3 tomas) | sin: LCP |
|---|---|---|---|---|
| 3 | 567 / 668 / 538 | 1920 / 2424 / 2464 | 571 / 730 / 657 | 2004 / 2464 / 2504 |
| 4 | 698 / 635 / 640 | 1944 / 2460 / 3408 | 683 / 665 / 778 | 2080 / 2440 / 2476 |
| 5 | 623 / 576 / 626 | 1872 / 2428 / 2416 | 617 / 646 / 507 | 2104 / 2756 / 2436 |
| 6 | 622 / 639 / 722 | 1944 / 3228 / 2512 | 774 / 790 / 679 | 2100 / 2436 / 2544 |

| Métrica (mediana de 12) | sin | con | Cambio | Criterio |
|---|---|---|---|---|
| TBT | 672 ms | 630,5 ms | **−6,2 %** | al menos −10 %: **no** |
| LCP | 2438 ms | 2426 ms | −12 ms | no sube más de 100 ms: sí |
| CLS | 0 | 0 | 0 | queda en 0: sí |
| JS | 488 KB | 488 KB | 0 | no sube: sí |

Medianas por corrida del TBT de la pantalla 6: con 567 / 640 / 623 / 639; sin 657 / 683 / 617 / 774.

## Controles (las pantallas que no cambian)

| Pantalla | sin (TBT, 12 cargas) | con | Diferencia |
|---|---|---|---|
| 1 · link del curso sin sesión | 291,5 ms | 271 ms | −7 % |
| 5 · cursos de la docente | 658,5 ms | 706,5 ms | +7 % |

Los dos controles quedan fuera de ±5 %, en sentidos opuestos: ese es el ruido de la máquina, del mismo tamaño que la ganancia de la pantalla 6. La regla pedía repetir la rama que se movió; se repitió tres veces (corridas 3 a 6 de las dos ramas) y el ruido sigue siendo de ±7 %. El LCP y el JS de los controles son iguales entre ramas (1398 ms / 322 KB y 1512-1518 ms / 480 KB).

## La puerta de control contra CY4

La pantalla 1 de la rama «sin» da un TBT de 291,5 ms (medianas por corrida 265 a 315) contra 354 y 366 en CY4: la máquina rinde claramente más que en CY4 (−18 %), pero el LCP es parecido (1398 contra 1404). Los números de esta sesión valen para comparar entre ramas; no se usan para sacar ninguna pantalla de CY4 de la regla. Las siete pantallas de la rama «sin» salen de la corrida sin 1, que cae en la ventana de carga, así que no se publican como línea de base. La pantalla 6 «sin» limpia es la de arriba (LCP 2438, TBT 672, JS 488 KB; en CY4 2476/716/476).

## Conteo de elementos (del test)

`container.getElementsByTagName('*').length` con la tabla de 30 alumnas y nada abierto: **4030 en la base y 910 con el cambio**. En la base, el test nuevo da rojo (180 `[data-unidad]`, esperado 0).

## Chequeos del A/B

- `ai_usage_log` de staging: 1279 antes y 1279 después en las 12 corridas. Pedidos de IA: 0 en todas.
- Filas `stg-cy4-` al final de cada corrida: 0 usuarios, 0 cursos, 0 programas.
- `next.config.mjs` y `next-env.d.ts` quedaron sin cambios (`git status` limpio salvo las dos tandas sin trackear).
- :3200 y :3100 apagados al terminar; solo queda el :3000 de la carpeta principal, que no se tocó.
- La siembra es `stg-cy4-` (la del spec de CY4, que no se toca).
