# LS472 · Contraste de los tokens en los dos temas (WCAG 1.4.3 y 1.4.11)

## Qué se midió

La razón de contraste (luminancia relativa, fórmula a mano en `tests/lib/contraste.ts`, sin dependencias) de la matriz completa de `app/tokens.css`, tema claro y tema oscuro:

- **Texto (4,5:1; 3:1 si es grande o un ícono con significado):** `texto`, `texto-suave`, `accion`, `accion-hover`, `logrado`, `flojo` sobre `superficie-base`, `superficie-tarjeta`, `superficie-suave`, `accion-tenue`, `logrado-fondo`, `flojo-fondo`. Más `texto-sobre-accion` sobre `accion`, `accion-hover`, `logrado` y `flojo`.
- **Componentes (3:1):** `foco` y `accion` sobre las seis superficies; `borde-fuerte` (el borde de los campos, `border-borde-fuerte` en `Campo`) sobre base, tarjeta y suave.
- No hay un token «en camino»: los estados son `logrado` y `flojo`.

Las guardias por uso que ya existían (`contraste-de-estados`, `contraste-fondos-translucidos`, `contraste-sobre-fondos-de-estado`, LS370/LS389) miran los pares que cada componente usa, en los dos temas. La nueva, `tests/contraste-de-tokens.test.ts` (26 tests), mira la matriz entera y deja por escrito lo que falla.

## Resultado

**Pasa** (los dos temas): `texto` (12,4–17,8), `accion-hover`, `logrado` y `flojo` (4,57–8,09) sobre todo; `accion` y `texto-suave` sobre base y tarjeta; el foco (4,6–8,1); `texto-sobre-accion` sobre los cuatro botones (5,18–8,33). Todo el texto llega a 3:1 en las 72 combinaciones.

**No llega a 4,5:1 (texto chico):**

| Tema | Par | Razón | Qué pasa hoy |
|---|---|---|---|
| claro | `texto-suave` / `superficie-suave` | 4,45 | sobre esos fondos va `text-texto` (guardia LS6/LS10/LS50) |
| claro | `texto-suave` / `logrado-fondo` | 4,39 | idem |
| claro | `texto-suave` / `flojo-fondo` | 4,45 | idem |
| oscuro | `accion` / `superficie-suave` | 4,07 | los usos de íconos y gráficos pasan 3:1 y están contados (LS370) |
| oscuro | `accion` / `logrado-fondo` | 3,96 | idem |
| oscuro | `accion` / `flojo-fondo` | 4,30 | idem |

**No llega a 3:1 (borde que identifica un campo, 1.4.11):** `borde-fuerte`, 1,49–1,60 en claro y 1,35–1,85 en oscuro, sobre las tres superficies donde cae un campo.

**Fuera de la medida, por decisión de diseño:** `borde` (1,01–1,36) y `accion-tenue-borde` (1,27–1,75) son separadores decorativos de tarjetas y filas (481 y 26 usos): la tarjeta se entiende por su contenido y su fondo, WCAG 1.4.11 no pide 3:1 ahí. Si Mauro prefiere más separación visual, es otra decisión.

## Propuestas para Mauro (cambios de token: visibles, no aplicados)

La guardia las deja como excepción con motivo y **comprueba que estos valores cumplen** (últimos tests del archivo).

| Token | Tema | Valor actual | Propuesto | Razón con el propuesto (peor caso) | Efecto |
|---|---|---|---|---|---|
| `texto-suave` | claro | `#667085` | `#646e83` | 4,52 (antes 4,39) sobre las seis superficies | casi imperceptible (−2 puntos de luminosidad); permite usar `text-texto-suave` sobre fondos suaves y de estado |
| `accion` | oscuro | `#5b82ff` | `#6a8eff` | 4,51 (antes 3,96) sobre las seis superficies; `texto-sobre-accion` sobre el botón 5,60 → sigue ≥ 4,5 | el azul de acento se ve un poco más claro en oscuro; `accion-hover` (`#8ca6ff`) queda más claro que `accion` |
| `borde-fuerte` | claro | `#c8cdd6` | `#818da1` | 3,00 sobre base, tarjeta y suave (antes 1,43–1,60) | **cambio grande**: los bordes de los campos pasan de gris muy claro a gris medio |
| `borde-fuerte` | oscuro | `#3a424f` | `#66758c` | 3,01 (antes 1,39–1,85) | idem, en oscuro |

**Sobre `borde-fuerte`:** el token se usa 142 veces, no solo en campos (cards, divisores…). Subir el valor cambiaría el aspecto de toda la app. Alternativa de menor alcance: un token nuevo `borde-campo` (con esos valores) que use solo `Campo` y los controles de formulario (`components/sistema/campo.tsx`, selects, casillas), y dejar `borde-fuerte` como está. Recomiendo esa.

Los tokens se generan desde `tokens.json`; el cambio es en origen y se vuelve a generar `app/tokens.css` (no se editó nada).

## Guardia

`tests/contraste-de-tokens.test.ts`:
- texto sobre las seis superficies a 4,5:1 y todos a 3:1, por tema; foco y acento a 3:1; `texto-sobre-accion` a 4,5:1;
- `borde-fuerte` a 3:1 sobre base/tarjeta/suave;
- la lista `FALLAS` (los 12 pares de arriba: 6 de texto y 6 de borde) con el valor medido y el motivo, y que cada una **siga fallando** con ese valor: si un token cambia (para bien o para mal), el test pide actualizar la lista;
- las cuatro propuestas cumplen los umbrales.

No hay hexadecimales en componentes: lo que lleva hex es el test, que es donde se calcula.

## Límites

- Se miden los tokens puros, no cada uso: un texto con `opacity` o un fondo translúcido lo cubren las otras guardias.
- Texto sobre imágenes, degradés o capas con transparencia (el fondo de los diálogos, `bg-black/50`) no entra.
- El estado `hover`/`disabled` no se mide (los deshabilitados están exentos en WCAG).
- Sin migraciones ni variables.


## BS3: aplicado

Se aplicaron `borde-control` (claro `#7f8ba0`, oscuro `#6b7a91`, 3:1 sobre base, tarjeta y suave) y `accion` oscuro `#6a8dff`. Queda un par bajo 4,5:1: **`accion` sobre `logrado-fondo` en oscuro, 4,47:1, a 0,03 del umbral** (antes 3,96). No aparece en pantallas hoy; sigue en FALLAS de `tests/contraste-de-tokens.test.ts`. Los tokens se regeneran con `node scripts/generar-tokens.mjs` y se comprueban con `npm run tokens:check`.
