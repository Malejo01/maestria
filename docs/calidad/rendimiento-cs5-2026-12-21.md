# CS5 · El TBT del caparazón: medido, atribuido y un solo arreglo (revertido)

Tanda: [tanda-cs-2026-12-21.md](../tandas/tanda-cs-2026-12-21.md), ítem CS5 y decisión C149. Fecha: 21/12/2026, de madrugada.

## Resultado en una línea

La carga diferida del buscador del docente y de las dos campanitas (CS5b) **no bajó el TBT**. La diferencia quedó dentro del ruido y el JS bajó 1 KB, así que **se revirtió**, como pedía C149. El peso del caparazón no está en el buscador: está en el trozo de los textos (`lib/textos.ts`) y en Framer Motion y Radix, que cargan todas las pantallas.

## Cómo se midió

- Build de producción del worktree con la integración de CS (`1d05516e`), servido con `scripts/qa/prod-contra-staging.mjs --puerto=3200` contra staging (el script comprueba el marcador). Se usaron las llaves `MAESTRIA_PORTAL_INSTITUCION`, `MAESTRIA_INSTITUCIONES` y `MAESTRIA_INSTITUCIONES_CURSOS`.
- `turbopack.root` se puso para el build y después se revirtió: `next.config.mjs` y `next-env.d.ts` quedan sin cambios.
- Condiciones de CH7, CI5 y CJ5, para poder comparar: Chromium a 390 × 844, CPU 4×, red «4G lenta» (150 ms, 1,6 Mbps) y caché apagada.
- Cada valor es la mediana de 3 cargas en frío, con 3 s de espera después de `load`. Las medidas salen de `scripts/qa/lib/vitales.mjs`.
- Sesiones por el ingreso de desarrollo de :3000, que usa el mismo `AUTH_SECRET` de staging.
- Usuarios:
  - docente `stg-user-0008`;
  - control `stg-demo-sofia`;
  - siembra ficticia `stg-ch7-…`: una alumna con 2 materias y resultados, y una docente del Instituto Demo con un curso de 6 alumnos que comparten.
- **A/B limpio:** el «sin CS5b» es la misma integración con `git revert --no-commit` del commit de CS5b, compilada y medida igual. Solo cambia CS5b.
- Sin otro build ni e2e en paralelo. :3200 se apagó al terminar cada toma.

## La tabla

TBT en ms. «Antes (1.ª)» es la primera toma, contra el build de `loop6/pre` (`c9f80318`), y quedó descartada por el control (ver abajo).

| Pantalla | Antes (1.ª, descartada) | Sin CS5b | Con CS5b (2 tomas) | LCP sin → con | CLS sin → con | JS KB sin → con |
|---|---|---|---|---|---|---|
| /autodidacta (alumna, 2 materias) | 578 | 427 | 433 · 436 | 1036 → 1084 | 0 → 0 | 478 → 477 |
| /autodidacta/‹id› (con resultados) | 558 | 384 | 383 · 456 | 1236 → 1244 | 0 → 0 | 517 → 516 |
| /autodidacta (`stg-demo-sofia`, control) | 576 | 382 | 393 · 426 | 1220 → 1236 | 0 → 0 | 478 → 477 |
| /history (`stg-demo-sofia`) | 602 | 408 | 421 · 399 | 1024 → 1020 | 0,002 → 0,002 | 521 → 521 |
| /history (alumna sembrada) | 680 | 424 | 400 · 404 | 1036 → 1024 | 0 → 0 | 521 → 521 |
| /i/instituto-demo (sin sesión, piso sin caparazón) | 262 | 180 | 182 · 178 | 1984 → 1892 | 0 → 0 | 334 → 335 |
| /teacher (`stg-user-0008`) | 397 | 389 | 369 · 363 | 5980 → 5380 | 0,054 → 0,054 | 517 → 516 |
| /teacher/institucion/seguimiento | 370 | 413 | 396 · 371 | 1284 → 1260 | 0 → 0 | 476 → 485 |

**Por qué se descartó la primera toma:** la portada del portal no tiene caparazón y no cambia con CS5b. Aun así, su TBT bajó de 262 a 180 ms entre la primera toma y la segunda. Es decir, la máquina no estaba igual: venía de varias horas de builds y suites. La regla de la tanda pide repetir cuando el control se mueve más de ±5 %, y por eso se repitió el «sin CS5b» en las mismas condiciones que el «con CS5b». Con esa toma, la portada queda en 180 contra 178-182 ms.

**Lectura:**
- Con el A/B limpio, el TBT de `/autodidacta` y `/history` queda igual. Las diferencias van de −6 % a +6 % según la toma, dentro del ruido.
- El JS de la alumna bajó 1 KB.
- El umbral de la tanda era al menos −10 % de TBT, con el LCP sin subir más de 100 ms y el CLS en 0. No se cumplió.
- **Se revirtió CS5b** (`fee52bcf`). La herramienta de atribución (CS5a) queda.

## La atribución (`peso-de-pagina.mjs --por-modulo`, CS5a)

Uso: `node scripts/qa/peso-de-pagina.mjs --por-modulo [--dir=<.next>] [--top=15] [--modulos=6] "(app)/autodidacta" "(app)/history"`.

El manifiesto de Next asigna a cada módulo de cliente todos los trozos de su grupo de carga, así que la atribución es por grupo y no byte a byte. Para saber qué hay dentro de los trozos más pesados se buscaron marcas en su contenido.

`/autodidacta`: 20 trozos, 782 KB sin comprimir, 265 KB con gzip. Los más pesados:

| Gzip | Sin comprimir | Trozo | Qué tiene (por su contenido) |
|---|---|---|---|
| 78,0 KB | 242,2 KB | `39hd_hc6mt12i.js` | **Los textos** (`lib/textos.ts`: «Tu plan hasta el examen», «Seguí con»…) |
| 42,6 KB | 125,9 KB | `2m4d4qp5r6crv.js` | **Framer Motion** (`framerAppearId`) |
| 25,2 KB | 74,7 KB | `1ebop65xh2v3l.js` | Radix y `next-auth/react` |
| 20,7 KB | 64,0 KB | `2xlvp9rznjnwz.js` | Radix |
| 15,8 KB | 46,1 KB | `1hcm09nf-q8so.js` | Radix |
| 14,0 KB | 41,5 KB | `1i-7v1n0huz0v.js` | `autodidacta-cliente.tsx` (la pantalla) |
| 11,2 · 11,2 · 10,2 · 9,9 · 8,3 KB | 25–33 KB | cinco trozos más | Grupo del caparazón y del arranque |
| 6,4 KB | 16,9 KB | `11cddbrc2p6ch.js` | Entrada |
| 3,6 KB | 13,8 KB | `2v152_g0gieya.js` | Runtime de Next (`layout-router`, `client-page`) |

- **Comunes a `/autodidacta`, `/history` y `/teacher`:** 18 trozos, 740 KB sin comprimir y 250 KB con gzip. Casi todo el JS de una pantalla con sesión es común a todas.
- **Módulos del grupo común:**
  - `app/(app)/error.tsx`, `app/global-error.tsx`;
  - `components/app-guards.tsx`;
  - `components/caparazon/caparazon.tsx`, `sincroniza-contexto.tsx`;
  - `components/layout/pagina-no-encontrada.tsx`;
  - `components/pwa/registrar-pwa.tsx`;
  - `components/sistema/aviso-sesion-vencida.tsx`, `esqueleto.tsx`, `impresion-en-claro.tsx`;
  - `@vercel/analytics`, `next-auth/react` y `next/link`.

**Por qué no sirvió diferir el buscador:** el buscador (`buscador-de-la-barra.tsx`, con `lib/como-hago`, `lib/recorrido` y `lib/ayuda`) ya pesaba poco en la pantalla de la alumna, porque sus textos y Radix los cargan otras piezas comunes de todos modos. Diferirlo sacó alrededor de 1 KB.

## Gasto de IA

`ai_usage_log` de staging no cambió: la medición solo carga pantallas y no genera nada. Tampoco hubo gasto de Claude ni de Gemini.

## Plan para partir `lib/textos.ts` (sin hacerlo; C149)

El trozo de textos es el más pesado de todas las pantallas con sesión: 78 KB con gzip, y el 30 % del JS de `/autodidacta`. El *tree shaking* por exportación ya funciona (lo que usa solo el servidor no entra), pero los bloques que usa el cliente viajan juntos en un solo trozo compartido. El plan, en pasos chicos y reversibles:

1. **Medir qué bloques usa cada pantalla.** Un script que, por página, liste las exportaciones de `lib/textos.ts` que importan sus módulos de cliente. Sale del grafo de imports, sin cambiar código.
2. **Partir por contexto, con `lib/textos.ts` como barril.** Archivos por contexto, por ejemplo `lib/textos/alumno.ts`, `docente.ts`, `portal.ts`, `comun.ts` y `mails.ts`. `lib/textos.ts` los reexporta, así los 601 importadores no cambian en el primer paso.
3. **Que las pantallas de cliente importen del archivo de su contexto**, de a una carpeta por paso, empezando por el caparazón y lo común.
4. **Las 8 guardias** que hoy leen `lib/textos.ts` como un solo archivo pasan a recorrer `lib/textos/*.ts`: `textos-sin-uso`, `textos-plurales`, `ids-de-texto`, `ids-fuera-de-rango`, el vocabulario y las demás del grupo `textos-*`. Cada una se adapta en el mismo paso en que se parte su bloque.
5. **Medir con este mismo A/B** después de cada paso. Si el TBT no baja al menos 10 %, se revierte ese paso.

Esto es una tanda propia: toca muchos archivos y guardias. Va «para revisar con Mauro» y no lo decide el consejo solo, porque cambia cómo trabaja todo el equipo con los textos.

## Siembra

La siembra ficticia `stg-ch7-…` se volvió a crear para medir y se borró al terminar: quedan 0 usuarios `stg-ch7-`.
