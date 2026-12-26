# L9-4 · La materia de la invitada del portal a 390, medida en build

Tanda: [tanda-l9-2026-12-26.md](../tandas/tanda-l9-2026-12-26.md), ítem L9-4. Fecha: 26/12/2026. **Solo se midió: la app no cambió.**

## Resultado en una línea

La materia de la invitada **sigue sin pasar**: TBT de 812 ms (umbral 600) y LCP de 2,84 s (umbral 2,5). En CY4 el LCP pasaba. La portada sin sesión pasa los umbrales, pero queda por encima de CS5.

## La regla, escrita antes de medir

Un arreglo entra solo si baja el TBT más de un 15 % (fuera del ruido de CY5a, −6 %) sin subir el CLS, y no cambia ni el texto ni el diseño.

## Antes y ahora

Mediana de 12 cargas en frío (4 corridas de 3). «Antes» es la mediana de 3 de cada documento (las dos corridas de CY4). LCP y TBT en ms; KB de JavaScript transferido.

| Pantalla | | TBT | LCP | CLS | JS KB | Elemento del LCP |
|---|---|---|---|---|---|---|
| 4 · materia de la invitada, 2 resultados | CY4 (21/12) | 621 · 672 | 2372 · 2372 | 0 | 518 | `p` «Elegí qué unidades repasar…» |
| | **ahora** | **812** | **2836** | 0 | **556** | `p` «Viene todo el programa y empezamos por lo que más te cuesta. Si querés…» |
| 0 · portada sin sesión | CS5 | 180 | 1900 | — | — | — |
| | **ahora** | **392** | **2056** | 0 | 352 | `p` «Instituto de formación docente ficticio para probar el portal. Elegí t…» |

El CLS de 0,16 de la portada que depende de DC2 (b) no aparece en esta medición, que es sin sesión y sin invitada.

### Las tomas (LCP / TBT)

| Corrida | 0 · portada | 4 · materia |
|---|---|---|
| 1 | 2132/501 · 2168/669 · 2040/251 | 2060/573 · 2844/492 · 2868/762 |
| 2 | 2044/325 · 2048/383 · 2088/350 | 2096/941 · 2828/647 · 2864/696 |
| 3 | 2064/420 · 2068/404 · 2040/402 | 2156/944 · 2876/1045 · 2860/871 |
| 4 | 2024/345 · 2036/306 · 2140/414 | 2096/747 · 2868/897 · 2816/862 |

## Cómo leer los números

- **El TBT de la materia tiene mucho ruido:** la mediana por corrida fue 573, 696, 944 y 862. La máquina es compartida (el server de B escuchaba en :3400; CPU al 32 % después de la última corrida). Aun la mejor corrida está en el límite del umbral. Para un A/B con regla de −15 % hacen falta ramas intercaladas y 10 cargas o más por rama.
- **El LCP de la materia es estable:** la primera carga de cada corrida da unos 2,1 s y las otras dos, de 2,8 a 2,9 s (mismo patrón que en CY4). El FCP es 1,4 s. **La causa de la diferencia entre FCP y LCP no se diagnosticó.**
- La comparación con CY4 y CS5 es entre días y cargas de máquina distintas: sirve como orden de magnitud. Los KB de JS sí son comparables (+38 KB desde CY4); no se atribuyó cuál ítem los sumó (haría falta compilar `345e4754`).

## Atribución por módulo

`node scripts/qa/peso-de-pagina.mjs --por-modulo "(app)/autodidacta/[id]" "(portal)/i/[slug]"`: la materia tiene 24 trozos (338 KB gzip) y la portada 11 (146 KB gzip). El método atribuye por grupo de carga, no byte a byte; lo de abajo se confirmó buscando cadenas dentro de cada trozo y siguiendo los imports.

| Trozo (KB gzip) | Qué es | ¿Entra en L9-4a? |
|---|---|---|
| 91,8 | común a las dos pantallas; trae los textos (`lib/textos.ts`) | No: partir textos es CT1, de Mauro |
| 42,6 | Framer Motion | No: es peso común (CS5) |
| 30,6 · 20,2 · 15,8 | Radix (diálogos y menú) y `next-auth/react` | No: caparazón y primitivas |
| 24,7 · 22,5 | código de la pantalla de la materia (`page.tsx` y lo que importa de entrada) | Sí, en parte |
| 12,2 | **zod**, en el navegador | Ver A |
| 7,2 | **`lib/areas.ts`** (textos de prompts, por ejemplo «Sos especialista en evaluación de matemática») | Ver B |

- **zod** entra por una sola cadena: `practicar-a-medida` → `question-type-selector` → `lib/tipos-moodle` → `lib/ensayo` → `lib/texto-de-campo`, que importa `zod`. `ensayo` solo usa `sinControles`.
- **`lib/areas.ts`** entra porque `lib/autodidacta.ts` importa `perfilDeArea` y `tiposPermitidos`, y la pantalla importa `lib/autodidacta`.
- `page.tsx` importa de entrada componentes que la invitada no ve al abrir: `TrabajoPractico`, `CompartirConElDocente` (arrastra `temas-del-alumno` y `vista-del-curso`), `CompartirConProfe` y `Encuesta`.

## Propuesta: L9-4a

Un A/B por arreglo, en build, con la regla de arriba.

1. **C · Diferir con `next/dynamic`** `TrabajoPractico` y las tarjetas que no son del portal (`CompartirConElDocente`, `CompartirConProfe`, `Encuesta`). Está dentro de `app/(app)/autodidacta/**`. Es el candidato más grande; **su ganancia no está medida**. Vigilar el CLS y el foco de las tarjetas.
2. **B · Sacar `lib/areas` del navegador** (7 KB gzip): que los tipos por defecto lleguen calculados desde el servidor. Toca `lib/autodidacta*`.
3. **A · Sacar zod del navegador** (12 KB gzip): mover `sinControles` a un módulo sin zod. **Toca `lib/ensayo.ts` y `lib/texto-de-campo.ts`, fuera de los archivos de la spec:** decide el lead.

**Expectativa:** A y B suman unos 19 KB gzip sobre 556 KB transferidos. Es poco probable que solos bajen el TBT un 15 %; conviene medir los tres juntos primero y, si no pasan la regla, no entran.

## Cambios al spec

`e2e/cy4-carga-del-piloto.spec.ts`: pantalla «0 · la portada sin sesión»; con `E2E_SESION_BASE` igual a `E2E_BASE` se saltean las pantallas que piden cuenta (2, 3, 3b, 5, 6 y 7).

El comando de la tanda usa `-g "^(0|4) ·"`, que no selecciona nada porque Playwright compara contra el título completo. El que anda:

```bash
CY4_MEDIR=1 E2E_BASE=http://localhost:3100 E2E_SESION_BASE=http://localhost:3100 npx playwright test e2e/cy4-carga-del-piloto.spec.ts --workers=1 -g " (0|4) · "
```

## Entorno, gasto y limpieza

- Build de `loop8/pre-sig` (`7e0ad43f`), servido en :3100 con `scripts/qa/prod-contra-staging.mjs` y las variables del portal, instituciones y banco.
- Ese script presta las claves de IA de producción al server. Para medir sin ellas se cargó un `--require` por `NODE_OPTIONS` (en el scratchpad) que las deja vacías. No se leyó ningún `.env` a mano.
- `ai_usage_log` de staging: 1872 antes y 1872 después en las 4 corridas. Pedidos a rutas de IA: 0.
- Filas `stg-cy4-` después de cada corrida: 0 usuarios, 0 cursos, 0 programas.

## L9-4a · A/B

**No pasa la regla: B no baja el TBT de la materia.** Mediana de 552 ms en A y 602 ms en B (+9 %; la regla pedía más de −15 %).

- **A (base):** `loop8/pre-sig`. **B:** `tanda-l9/4a-carga` (`2ff8c361`), que difiere `TrabajoPractico` y `CompartirConProfe` y saca `lib/areas` del cliente.
- **Regla, escrita antes de medir:** B entra si el TBT de la pantalla 4 (mediana de todas las cargas) baja más de un 15 % contra A, el CLS no sube y el LCP no empeora más allá del ruido.
- **Método:** el de L9-4. Un build por rama, un solo server en :3100, intercalado A 3 cargas, B 3, A 3… en 5 rondas: 15 cargas por rama y por pantalla. El mismo spec (el de `l8sig`) para las dos.

| Pantalla | Rama | n | TBT ms, mediana (rango) | LCP ms, mediana (rango) | CLS | JS KB |
|---|---|---|---|---|---|---|
| 4 · materia | A | 15 | 552 (325–843) | 2776 (1992–2864) | 0 | 556 |
| 4 · materia | B | 15 | 602 (342–801) | 2784 (2000–2904) | 0 | 543 |
| 0 · portada (control) | A | 15 | 319 (199–473) | 2056 (1920–2288) | 0 | 352 |
| 0 · portada (control) | B | 15 | 259 (211–588) | 2024 (1960–2124) | 0 | 352 |

| Ronda | TBT materia, A | TBT materia, B |
|---|---|---|
| 1 | 630 | 602 |
| 2 | 531 | 398 |
| 3 | 333 | 693 |
| 4 | 467 | 794 |
| 5 | 832 | 535 |

- **TBT:** no hay mejora que se distinga del ruido. B gana tres rondas y pierde dos, y el control, que no cambia entre ramas, se movió −19 %. La máquina es compartida (el server de B estaba en :3400). Esta medición no permite afirmar que B empeore; sí que no llega a la regla.
- **LCP:** sin cambio (2776 contra 2784). **CLS:** 0 en las dos.
- **JS:** −13 KB en la materia (556 a 543). La portada no cambia.
- A también varió respecto de L9-4 (812 ms entonces, 552 ahora, con el mismo código): los valores sueltos de TBT no sirven para comparar entre sesiones.
- `ai_usage_log`: 1872 antes y después en las 10 corridas; 0 pedidos de IA; 0 filas `stg-cy4-` al terminar cada una.
