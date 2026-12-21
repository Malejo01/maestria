# La copia oculta del streaming (CU4)

Medición de los `div[hidden][id^="S:"]` que React 19 manda al final del `body` con el HTML en streaming, en dev (:3100) y en un build de producción (:3200). La spec es `e2e/cu4-copia-oculta.spec.ts`; no toca la app. Sin IA: toda llamada a la IA se ataja y se cuenta.

## Qué se midió

Por pantalla y por carga, con un `MutationObserver` instalado antes de que cargue la página:

- cuántos `div[hidden][id^="S:"]` hubo y cuánto vivió cada uno;
- el máximo de copias simultáneas del marcador de la pantalla, en todo el documento y dentro de `#contenido`;
- si alguna vez hubo dos visibles (`getClientRects().length > 0`);
- mensajes de consola de hidratación o render del cliente (`hydrat`, `client render`, `Switched to client rendering`).

Y se afirma, al final de cada carga, que dentro de `#contenido` hay exactamente un marcador visible, que no se pidió IA y que `ai_usage_log` queda igual (filas de los usuarios sembrados por la corrida, no el total de la tabla).

Pantallas: `/autodidacta/<id>`, `/teacher/institucion/cursos`, `/teacher/institucion/seguimiento?curso=<id>`, `/teacher/banco`, `/history`, `/i/instituto-demo`, `/informe/<token inexistente>`. Datos `stg-cu4-…`, borrados al terminar.

## Cómo correrlo

Un solo Playwright a la vez; el build va solo en la máquina (ni otro build ni vitest en paralelo). Nunca :3000.

**Toma 1, dev en :3100:**

```
CU4_VUELTAS=10 E2E_BASE=http://localhost:3100 npx playwright test e2e/cu4-copia-oculta.spec.ts --workers=1 --output=<scratchpad>/cu4-3100
```

Con la regresión: `CU4_VUELTAS=10 E2E_BASE=http://localhost:3100 node scripts/qa/regresion-sin-ia.mjs --solo=cu4-copia-oculta`.

Una vuelta, como parte de la regresión (sin `CU4_VUELTAS`): `E2E_BASE=http://localhost:3100 node scripts/qa/regresion-sin-ia.mjs --solo=cu4-copia-oculta`.

**Toma 2, build de producción en :3200** (después de la 1, sola):

```
npm run build        # con turbopack.root puesto y revertido después, como en CS5
node scripts/qa/prod-contra-staging.mjs --puerto=3200
CU4_VUELTAS=10 E2E_BASE=http://localhost:3200 E2E_SESION_BASE=http://localhost:3100 npx playwright test e2e/cu4-copia-oculta.spec.ts --workers=1 --output=<scratchpad>/cu4-3200
```

- El build no tiene el ingreso de desarrollo: la sesión sale de :3100 (`E2E_SESION_BASE`) y la cookie de `localhost` vale en los dos puertos. Los dos servidores tienen que usar el mismo `AUTH_SECRET` (`.env.staging.local`). Dejá :3100 arriba durante la toma.
- Si la sesión no pasa: `CU4_SOLO_PUBLICAS=1` mide solo `/i/instituto-demo` y `/informe/<inexistente>`, y se anota (C161).
- El build de :3200 sí tiene claves de IA (`prod-contra-staging.mjs` las toma de `.env.local`): por eso se ataja todo y se cuenta. Si el script de regresión no acepta :3200, el comando de arriba (Playwright directo) es el que vale, y se cuenta `ai_usage_log` a mano antes y después (solo lectura, staging; la spec también lo hace y lo escribe en el JSON).

Salida: `test-results/cu4-copia-oculta-<puerto>.json` (una entrada por pantalla, más `llamadasDeIA` y `aiUsageLog.antes/despues`) y una anotación `cu4:<pantalla>` por pantalla en el reporte.

## Resultados

Pendiente de las dos tomas (las corre el lead).

### Dev, :3100, 10 vueltas

| Pantalla | Cargas | Con `S:n` | Vida mediana (ms) | Vida máxima (ms) | Con dos copias | Con dos copias en `#contenido` | Con dos visibles | Con mensajes de hidratación |
|---|---|---|---|---|---|---|---|---|
| autodidacta | | | | | | | | |
| cursos | | | | | | | | |
| seguimiento | | | | | | | | |
| banco | | | | | | | | |
| history | | | | | | | | |
| instituto | | | | | | | | |
| informe-inexistente | | | | | | | | |

IA atajada: _ llamadas. `ai_usage_log`: antes _, después _.

### Build, :3200, 10 vueltas

| Pantalla | Cargas | Con `S:n` | Vida mediana (ms) | Vida máxima (ms) | Con dos copias | Con dos copias en `#contenido` | Con dos visibles | Con mensajes de hidratación |
|---|---|---|---|---|---|---|---|---|
| autodidacta | | | | | | | | |
| cursos | | | | | | | | |
| seguimiento | | | | | | | | |
| banco | | | | | | | | |
| history | | | | | | | | |
| instituto | | | | | | | | |
| informe-inexistente | | | | | | | | |

IA atajada: _ llamadas. `ai_usage_log`: antes _, después _. Sesión: de :3100 / solo públicas.

## Conclusión

Regla (tanda CU, CU4):

- **Solo oculta + visible, sin mensajes de hidratación, o solo en dev:** es la revelación agrupada de React. Los e2e se ajustan (`contenido(page)`); la app no cambia.
- **Dos visibles, o un mensaje de render del cliente en el build:** doble render real. Se anota la pantalla y el componente que se actualizó antes de revelarse, y va a **CU5**, en su propia rama, con su test. CU4 no toca la app.

Conclusión: _pendiente de las tomas_.

## Lo que cambió en los e2e

- `contenido(page)` en `e2e/ayudas.ts` (`page.locator('#contenido')`): la copia oculta queda fuera de `#contenido`.
- 33 llamadas de 12 specs (contadas sobre `git diff loop6/pre -- e2e`, sin `ayudas.ts` ni el spec nuevo) (`bz-seguimiento`, `cg5-como-te-ve`, `ci3-sugerencia`, `cj3-por-unidad`, `ck3-reforzar`, `cm1-tp-retomado`, `cm2-orden-del-curso`, `cn2-buscar-en-el-curso`, `co2-sugerencia-vencida`, `cq3-tp-siete-dias`, `cr2-sugerencia-vencida-en-hoy`, `cs6-datos-largos`) pasaron de `página.locator('[data-…]')` / `getByLabel(C.docente.crear.nombre…)` a `contenido(página)…`. Las otras 6 (`vista.locator('[data-comparten]')` en bz) ya buscan dentro del locator acotado que devuelve `seguimiento()` y quedaron como estaban. No cambia lo que afirma ningún spec.
- `tests/copia-oculta-en-e2e.test.ts`: guardia angosta; ningún marcador de la lista se busca a nivel de página. Si la medición encuentra otros marcadores dobles, se suman a su lista.
- Quedan 304 localizadores a nivel de página que no se tocan (C160).
