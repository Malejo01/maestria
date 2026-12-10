# Cómo medir el peso de JS de una ruta

El 10/12 el peso de las rutas se midió varias veces (LS87, LS99, LS104, LS105, LS107) con métodos distintos. Esto deja uno solo, el que está probado en esta carpeta. Lo que no se probó está marcado.

Con Turbopack (el valor por defecto de `next build` en Next 16) la salida del build **no imprime «First Load JS»** por ruta. El dato sale de un archivo que el build escribe aparte.

## 1. Armar el build (también en un worktree)

```bash
npx next build
```

En la carpeta principal alcanza con eso. **En un worktree** falla con «Could not find the Next.js package»: el `node_modules` del worktree es un enlace a la carpeta principal y Turbopack no encuentra la raíz. Se arregla con un `turbopack.root` temporal en `next.config.mjs`, apuntando a la carpeta principal (la que tiene el `node_modules` real):

```js
const nextConfig = {
  turbopack: { root: '<ruta absoluta de la carpeta principal>' },   // <- temporal, solo para medir
  images: { ... },
```

Antes de tocar nada, respaldá los dos archivos que el build cambia, y restauralos al terminar:

- `next.config.mjs`: copiá el original a otro lado y devolvelo después (que no entre en un commit).
- `next-env.d.ts`: el build lo reescribe (cambia `./.next/dev/types/…` por `./.next/types/…`). Mismo trato: respaldo y restauración. Con el `git status` vacío al final se ve que no quedó nada.

`.next/` está ignorado: no hace falta limpiarlo, pero cada build lo pisa (ver «Antes y después»).

## 2. Qué se suma

El build escribe `.next/diagnostics/route-bundle-stats.json`: una lista con una entrada por ruta.

```json
{ "route": "/aulas", "firstLoadUncompressedJsBytes": 1463018, "firstLoadChunkPaths": [".next/static/chunks/2v152_g0gieya.js", "…"] }
```

- `firstLoadChunkPaths` son los chunks de cliente que baja la ruta al entrar por primera vez, **con los comunes incluidos** (el chunk de textos, el runtime de Turbopack, React…). No son «solo los de la página».
- `firstLoadUncompressedJsBytes` es la suma de esos archivos sin comprimir.

Para gzip y brotli (lo que viaja por la red, con la compresión máxima) se comprimen esos mismos archivos con `zlib` de Node. Este script (`peso.cjs`, no está en el repo; es un ejemplo probado) se corre desde la raíz del repo, con el build hecho:

```js
const fs = require('fs'), zlib = require('zlib')
const rutas = JSON.parse(fs.readFileSync('.next/diagnostics/route-bundle-stats.json', 'utf8'))
const kb = (n) => (n / 1024).toFixed(0).padStart(5) + ' KB'
for (const pedida of process.argv.slice(2)) {
  const r = rutas.find((x) => x.route === pedida)
  if (!r) { console.log(pedida, 'no está en route-bundle-stats.json'); continue }
  let crudo = 0, gz = 0, br = 0
  for (const p of r.firstLoadChunkPaths) {
    const b = fs.readFileSync(p)
    crudo += b.length
    gz += zlib.gzipSync(b, { level: 9 }).length
    br += zlib.brotliCompressSync(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).length
  }
  console.log(pedida.padEnd(30), 'sin comprimir', kb(crudo), '· gzip', kb(gz), '· brotli', kb(br), '· informado', kb(r.firstLoadUncompressedJsBytes), '· chunks', r.firstLoadChunkPaths.length)
}
```

```bash
MSYS_NO_PATHCONV=1 node peso.cjs "/aulas" "/teacher" "/teacher/alumnos/[userId]"
```

`MSYS_NO_PATHCONV=1` es para Git Bash en Windows: sin él convierte `"/aulas"` en `C:/Program Files/Git/aulas` y la ruta no se encuentra. El nombre de la ruta es el de la lista (con `[userId]` tal cual).

La suma de los archivos da unos 2 KB menos que `firstLoadUncompressedJsBytes` (por ejemplo 1428 contra 1429 KB en `/aulas`): sirve cualquiera de los dos, pero comparar siempre con el mismo.

### Encontrar qué chunk es qué

Un chunk grande se identifica buscando en él un texto que solo esté en un archivo de código. Así se vio que el chunk común de 175 KB es `lib/textos.ts`:

```bash
grep -l "Abrir el menú de tu cuenta" .next/static/chunks/*.js
```

(ese texto es de `CUENTA.abrirMenu`; sirve cualquier cadena de `lib/textos.ts`). Sobre el chunk: 175 KB sin comprimir, 57 KB gzip y 48 KB brotli, y lo cargan 57 de las 58 rutas. Se descarga una vez por navegador y queda en caché.

## 3. Antes y después

Un build pisa el anterior, así que el «antes» hay que guardarlo **antes** del segundo build. Así lo hicieron los ítems de la tarde:

1. **Dos builds completos con los mismos pasos** (el mismo `turbopack.root`, la misma ruta, la misma medida). LS99b/LS104 armó el «antes» sobre la misma rama: reemplazó temporalmente los 4 archivos tocados (`components/docente/esta-semana`, `mis-alumnos`, `mis-materias` y `agregar-alumno`) por su versión de `HEAD` con `git show HEAD:<archivo>`, construyó, y después restauró los 4 desde copias. LS87, LS99 y LS105 compararon el número de la misma ruta en la base y en la rama.
2. **Comparar la misma columna** (`firstLoadUncompressedJsBytes` con `firstLoadUncompressedJsBytes`, brotli con brotli). Mezclar bases distintas (con y sin otro PR mergeado) hace que el número no signifique nada: un cambio ajeno mueve la medición.
3. Si hace falta, copiar `.next/diagnostics/route-bundle-stats.json` a otro lado antes del segundo build para no depender de la memoria (esto último no se probó).

### Otra forma de sumar (LS99b/LS104)

Para `/teacher` se sumaron los chunks del manifiesto de cliente de la página, `.next/server/app/(app)/teacher/page_client-reference-manifest.js` (y el equivalente de `alumnos/[userId]`). Dentro hay una lista de chunks con el prefijo `p0+"…"`, que equivale a `/_next/static/chunks/`: un script propio de Python (no está en el repo) sacó los nombres únicos con la regex `p0\+"([^"]+\.js)"` y sumó, por cada `.next/static/chunks/<nombre>`, los bytes y el `gzip.compress` de Python con el nivel por defecto (no se midió brotli). Es **otra suma**, de los chunks que el manifiesto asocia a la página, no los de «primera carga»: por eso da otro número que `route-bundle-stats.json`. Para `/teacher` dio 23 chunks, 842,1 KB (286,4 KB gzip) antes y 21 chunks, 780,6 KB (266,2 KB gzip) después: −61,5 KB, la misma diferencia que el −61 KB de abajo. Sirve para comparar un cambio; no mezclar las dos medidas en una misma tabla.

## Resultados del 10/12

| Ítem | Qué | Antes → después |
|---|---|---|
| LS87 (#548) | `copiaParaTarea` sale de `banco-guardadas` (traía el SDK de IA, `@neondatabase/serverless` y `zod` al navegador); `RevisionEnVivo` y `ShareQuizDialog` con `next/dynamic` | `/aulas`: 1735 → 1430 KB sin comprimir (−305 KB) |
| LS99 (#556) | `SubirPrograma` perezoso (el asistente de materia, la importación y `lib/areas.ts` salen de la carga) | Ficha del alumno: 1577 → 1491 KB (−86 KB) |
| LS104 | Lo mismo en las demás pantallas que lo usan | `/teacher`: −61 KB (sumando los chunks del manifiesto: 842,1 → 780,6 KB) |
| LS105 | `ArmarDiagnostico` perezoso | −11 KB: no compensa, no se mergeó (queda en `ls/ls105-armar-diagnostico-perezoso`). Lo pesado llega por `AprobarDiagnostico`, que está a la vista |
| LS107 | El chunk común de 175 KB es `lib/textos.ts` | 49 KB brotli (58,9 KB gzip, medido comprimiendo el archivo del chunk con `zlib` de Node), una descarga por navegador: se deja. `experimental.turbopackRemoveUnusedExports` podría bajar ~30 KB brotli por ruta, pero es experimental y no se probó |

Con el método de arriba, sobre la base de `loop4/integracion` de esa tarde (antes de LS99 y LS104), el build dio:

| Ruta | Sin comprimir | gzip | brotli |
|---|---|---|---|
| `/aulas` | 1428 KB | 468 KB | 406 KB |
| `/teacher` | 1442 KB | 473 KB | 411 KB |
| `/teacher/alumnos/[userId]` | 1572 KB | 507 KB | 441 KB |

(`/aulas` coincide con el 1430 KB de LS87.)

## Qué no se midió acá

- Peso de JS de las rutas **del servidor** o del HTML: esto es solo lo que baja el navegador.
- Lo que carga después de la primera pintura (los `next/dynamic` perezosos no están en `firstLoadChunkPaths`: por eso bajan). Cuánto tarda en abrirse cada diálogo perezoso es otra medición (LS99 le puso precarga al acercar el puntero y `aria-busy` mientras baja).
- Tiempos (LCP, INP): están en [vitales-2026-12-10.md](vitales-2026-12-10.md) y se miden con otro método.
