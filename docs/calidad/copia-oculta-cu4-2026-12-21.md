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

Tomas del 21/12, ~7:20 h, sobre `tanda-cu/integracion` (`87746aa1` + el arreglo de la fecha de la siembra). Las corrió el lead: dev en :3100 recién reiniciado y build de producción en :3200, sola en la máquina.

### Dev, :3100, 10 vueltas

| Pantalla | Cargas | Con `S:n` | Vida mediana (ms) | Vida máxima (ms) | Con dos copias | Con dos copias en `#contenido` | Con dos visibles | Con mensajes de hidratación |
|---|---|---|---|---|---|---|---|---|
| autodidacta | 10 | 10 | 9 | 268 | 10 | 0 | 0 | 0 |
| cursos | 10 | 10 | 17 | 542 | 10 | 0 | 0 | 0 |
| seguimiento | 10 | 10 | 10 | 1078 | 3 | 0 | 0 | 0 |
| banco | 10 | 10 | 80 | 130 | 10 | 0 | 0 | 0 |
| history | 10 | 10 | 11 | 817 | 10 | 0 | 0 | 0 |
| instituto | 10 | 0 | — | — | 0 | 0 | 0 | 0 |
| informe-inexistente | 10 | 0 | — | — | 0 | 0 | 0 | 0 |

IA atajada: 0 llamadas. `ai_usage_log` de los usuarios sembrados: antes 0, después 0.

### Build, :3200, 10 vueltas

| Pantalla | Cargas | Con `S:n` | Vida mediana (ms) | Vida máxima (ms) | Con dos copias | Con dos copias en `#contenido` | Con dos visibles | Con mensajes de hidratación |
|---|---|---|---|---|---|---|---|---|
| autodidacta | 10 | 10 | 1 | 119 | 10 | 0 | 0 | 0 |
| cursos | 10 | 10 | 50 | 375 | 10 | 0 | 0 | 0 |
| seguimiento | 10 | 10 | 41 | 1143 | 10 | 0 | 0 | 0 |
| banco | 10 | 10 | 87 | 116 | 10 | 0 | 0 | 0 |
| history | 10 | 10 | 56 | 585 | 10 | 0 | 0 | 0 |
| instituto | 10 | 0 | — | — | 0 | 0 | 0 | 0 |
| informe-inexistente | 10 | 0 | — | — | 0 | 0 | 0 | 0 |

IA atajada: 0 llamadas. `ai_usage_log` de los usuarios sembrados: antes 0, después 0. Sesión: de :3100 (la cookie sirvió en los dos puertos; no hizo falta `CU4_SOLO_PUBLICAS`).

## Conclusión

Regla (tanda CU, CU4):

- **Solo oculta + visible, sin mensajes de hidratación, o solo en dev:** es la revelación agrupada de React. Los e2e se ajustan (`contenido(page)`); la app no cambia.
- **Dos visibles, o un mensaje de render del cliente en el build:** doble render real. Se anota la pantalla y el componente que se actualizó antes de revelarse, y va a **CU5**, en su propia rama, con su test. CU4 no toca la app.

Conclusión: **es la revelación agrupada de React y no un doble render.** En dev y en el build, cada pantalla con streaming (las 5 con sesión) tiene la copia `div[hidden][id^="S:"]` durante la carga. Vive entre 1 y 87 ms en la mediana y hasta ~1,1 s en el seguimiento. En las 140 cargas no hubo nunca dos copias dentro de `#contenido`, ni dos visibles, ni un mensaje de render del cliente. Las dos pantallas públicas no hacen streaming. **No va CU5 de la app.** El arreglo correcto es el de los e2e (`contenido(page)`), con la guardia `copia-oculta-en-e2e` para que no vuelva. La copia también está en producción, así que todo spec que busque un marcador fuera de `#contenido` puede tropezar con ella, en dev o en el build.

## Lo que cambió en los e2e

- `contenido(page)` en `e2e/ayudas.ts` (`page.locator('#contenido')`): la copia oculta queda fuera de `#contenido`.
- 33 llamadas de 12 specs (contadas sobre `git diff loop6/pre -- e2e`, sin `ayudas.ts` ni el spec nuevo) (`bz-seguimiento`, `cg5-como-te-ve`, `ci3-sugerencia`, `cj3-por-unidad`, `ck3-reforzar`, `cm1-tp-retomado`, `cm2-orden-del-curso`, `cn2-buscar-en-el-curso`, `co2-sugerencia-vencida`, `cq3-tp-siete-dias`, `cr2-sugerencia-vencida-en-hoy`, `cs6-datos-largos`) pasaron de `página.locator('[data-…]')` / `getByLabel(C.docente.crear.nombre…)` a `contenido(página)…`. Las otras 6 (`vista.locator('[data-comparten]')` en bz) ya buscan dentro del locator acotado que devuelve `seguimiento()` y quedaron como estaban. No cambia lo que afirma ningún spec.
- `tests/copia-oculta-en-e2e.test.ts`: guardia angosta; ningún marcador de la lista se busca a nivel de página. Si la medición encuentra otros marcadores dobles, se suman a su lista.
- Quedan 304 localizadores a nivel de página que no se tocan (C160).

## CV4 · Los 27 marcadores del humo y el trinquete del resto

Cada marcador se verificó leyendo el componente que lo dibuja (no contra :3100, que CV4 no corre): ¿vive dentro de `<main id="contenido">` (`components/caparazon/caparazon.tsx`) o en un portal / el encabezado?

**Dentro de `#contenido`: 25, pasados a `contenido(página).locator(…)`.**

| Spec | Marcadores (líneas) |
|---|---|
| `by-volver` | `data-para-hoy` :109, `data-progreso-unidades` :114, `data-practicar-a-medida` :116, `data-repasar-hoy` :129 |
| `cr1-portal-lo-practicado` | `data-progreso-unidades` :142, `data-para-hoy` :146, `data-pase` :148, `data-post-examen` :150 |
| `banco` | `data-pregunta-del-banco` :21 y :25, `data-sumar-del-banco` :58 y :68 |
| `bo5-banco-a-tarea` | `data-pregunta-del-banco` :69 y :146, `data-armar-con-banco` :91 y :152, `data-aviso-del-banco` :92 |
| `cr2-sugerencia-vencida-en-hoy` | `data-acceso-cursos-del-instituto` :122, `data-curso` :141 y :142, `data-acceso…/data-cursos-del-instituto` :159 |
| `docente-e-invitado` | `data-destacada` :111 |
| `teclado-capas` | `data-recorrido="crear-grupo"` :407 |
| `bz-seguimiento` | `data-alumno` :247 |
| `co2-sugerencia-vencida` | `data-sugerencia-del-docente` :155 |

**Fuera de `#contenido`: 2, sin cambio y con `// fuera de #contenido: …`.**
- `docente-e-invitado` :107, `data-aviso="tareaNueva"`: la campanita del encabezado (popover de avisos).
- `teclado-capas` :404, `data-recorrido-globo`: el globo del recorrido, `createPortal` al body (`components/sistema/recorrido.tsx`).

**Trinquete** (`TRINQUETE` en `tests/copia-oculta-en-e2e.test.ts`): 63 archivos del resto de `e2e/`, 237 localizadores `<página>.locator('[data-…')` congelados. Un archivo nuevo parte de 0; ninguno puede subir; si baja, se baja su número.
