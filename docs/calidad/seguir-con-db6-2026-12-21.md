# DB6 · «Seguí con…» después de CZ1, y la pregunta «¿Es tuya?»

Tanda: [tanda-db-2026-12-21.md](../tandas/tanda-db-2026-12-21.md), ítem DB6 (C215, C232). Fecha: 21/12/2026. Solo medición: la app no cambió.

## Decisión: **la tanda siguiente lleva un arreglo**

La mediana de «Seguí con…» en la pantalla 3 es de **10,6 s** y de **10,3 s** en las dos corridas, muy por encima del umbral de 5 s. CZ1 no la movió (CY4: 9,6 s). La pregunta «¿Es tuya?» (3b) aparece a los **4,9 s** y **5,0 s**.

## Cómo se midió

- El mismo build «con» que DB5 (`tanda-db/integracion` en `f4c9ee79`, servido en :3200) y la misma sesión de medición. Dos corridas de `-g "(3|3b|8) · "`, con 3 cargas cada una (la carga de reconocimiento y dos más; cada carga trae su invitada y su cuenta nuevas, porque el traspaso las gasta).
- **3:** la cuenta se llama como el nombre de la invitada (primera palabra igual), así que el traspaso es automático y mide «Seguí con…». **3b** (variante nueva del spec, con otro nombre de cuenta, `Zulema Ficticia`): la invitada y la cuenta no coinciden, el traspaso pregunta y se mide cuánto tarda en aparecer «¿Es tuya?» (el párrafo `[data-pregunta-del-traspaso]`), desde el inicio de la navegación.
- 390 × 844, CPU 4×, 4G lenta, sin caché.

## Tabla

Tiempos hasta que aparece el texto, en ms (3 cargas por corrida):

| | corrida 1 | mediana | corrida 2 | mediana |
|---|---|---|---|---|
| 3 · «Seguí con…» | 11270 / 10251 / 10625 | **10625** | 10216 / 10422 / 10264 | **10264** |
| 3b · «¿Es tuya?» | 4830 / 4875 / 4968 | **4875** | 4921 / 5042 / 5044 | **5042** |

Carga de la pantalla (mediana de las 3 cargas de medición):

| | LCP | CLS | TBT | JS KB |
|---|---|---|---|---|
| 3 corrida 1 / 2 | 2328 / 2392 | 0 / 0 | 309 / 288 | 339 |
| 3b corrida 1 / 2 | 2332 / 2392 | **0,15 / 0,15** | 277 / 280 | 339 |

Observación: en 3b el CLS da 0,15, por encima del umbral de 0,1 (la pregunta entra y mueve lo de abajo). Es un hallazgo aparte de DB6; el caso 3 queda en 0.

## Regla aplicada

La regla escrita: con el nombre igual, si la mediana de «Seguí con…» es de 5 s o más, la tanda siguiente lleva un solo arreglo con su A/B; si da menos, C215 se cierra. **Da 10,3–10,6 s: C215 sigue abierto y va un arreglo.** La pregunta (3b) tarda 4,9–5,0 s, cerca del mismo umbral: el arreglo puede mirarlas juntas, porque comparten el camino (el traspaso, `router.refresh()` después del primer dibujo).

## Chequeos

- `ai_usage_log`: 1279 antes y después en las dos corridas; pedidos de IA 0.
- Filas `stg-cy4-` después: 0 usuarios, 0 cursos, 0 programas.
- Sin `CY4_MEDIR`, el spec sale salteado (9 skipped, verificado).
- `next.config.mjs` y `next-env.d.ts` sin cambios. :3100 y :3200 apagados; :3000 no se tocó.
