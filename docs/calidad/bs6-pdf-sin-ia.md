# BS6 · El texto del PDF, sin IA y sin `pdf-parse`

## Qué pasaba
`pdf-parse` carga pdfjs con `@napi-rs/canvas` (para `DOMMatrix`, `Path2D`, `ImageData`). En Vercel (Node 24) falla ("DOMMatrix is not defined"), así que desde el hotfix #582 todo PDF iba entero al modelo.

## Qué se cambió
- `lib/pdf-texto.ts` (nuevo): lee el texto con `pdfjs-dist/legacy/build/pdf.mjs` directo. Sin worker (se deja el módulo en `globalThis.pdfjsWorker`), `disableFontFace`, `isEvalSupported:false`, `useSystemFonts:false`, y tres clases vacías de `DOMMatrix`/`Path2D`/`ImageData` sólo si no existen (el texto no dibuja).
- `lib/lectura-programa-server.ts`: `leerPdf` usa eso. Lo demás sigue igual: texto vacío o corto (escaneo) va entero al modelo; PDF roto lanza y quien llama lo manda al modelo como hoy.
- `lib/pdfjs-worker.d.ts`: declaración de tipos del worker.
- Sin cambios en `package.json` ni en `next.config.mjs` (no hizo falta `serverExternalPackages`: pdfjs va dentro del bundle).

## Cómo se prueba
- `npx vitest run lib/pdf-texto.test.ts` (PDF ficticio con texto, escaneo sin texto, PDF roto).
- Sobre el build de producción: `npm run build && node scripts/qa/bs6-pdf-en-build.mjs`. Carga el bundle compilado de `/api/teacher/programs/extract` con el runtime de Turbopack y llama a la extracción del bundle haciendo que `@napi-rs/canvas` no se pueda resolver (la condición de Vercel). `--con-canvas` lo deja disponible.

| Build | Sin canvas | Con canvas |
|---|---|---|
| Antes (`pdf-parse`) | 0/2 PDF: `DOMMatrix is not defined` | 2/2 |
| Después (pdfjs directo) | 2/2 PDF (2719 y 4288 caracteres) | 2/2 |

## Ahorro (PDF ficticios de `qa-fixtures/programas-terciario/`, 2 páginas cada uno)
Sin llamar a ningún modelo. Método: PDF entero ≈ 258 tokens por página (regla documentada de Gemini para PDF) + texto/4; texto extraído ≈ caracteres/4. Son estimaciones.

| PDF | Entrada con el PDF entero | Entrada con el texto | Extracción local |
|---|---|---|---|
| alfabetizacion-inicial | ~1.196 tokens | ~680 | 11 ms (tibio) |
| didactica-de-la-matematica | ~1.588 tokens | ~1.072 | 10 ms (tibio) |

Primera llamada en frío: ~1,4 s (carga de pdfjs). El tiempo del modelo no se midió (no se llamó): con el texto el pedido no lleva el archivo y la lectura heurística de respaldo queda disponible. En un programa real de 20 a 40 páginas la diferencia pesa más (258 por página contra el texto, que casi siempre es menos).

## Qué verifica Mauro en Vercel después del deploy
1. Subir un PDF digital en `/admin/programas` y en la ruta del docente: debe leerse como texto (en `ai_usage` / logs no debe aparecer el camino `archivo`, y la respuesta tarda menos).
2. Que en los logs de Vercel no aparezca `DOMMatrix is not defined` ni `Cannot polyfill`.
3. Un PDF escaneado sigue yendo al modelo (camino `archivo`) y un PDF roto no da 500.

## Notas de la revisión (19/12)
- `scripts/qa/bs6-pdf-en-build.mjs` es **solo manual**: depende de la forma interna del bundle de Next 16 / Turbopack (`R.c`, `R.m`) y escribe un archivo temporal dentro de `.next`. No se engancha al CI.
- **Para revisar (Mauro):** `pdfjs-dist` llega por `pdf-parse@2.4.5`, que lo fija en `5.4.296` exacta. No se agregó a `package.json` porque el encargo no deja cambiar dependencias; conviene declararlo con esa misma versión el día que se saque o se actualice `pdf-parse` (que ya no se usa para extraer).
- Sin tope de páginas propio (tampoco lo tenía `pdf-parse`); el tope de tamaño de la ruta y `maxDuration` siguen afuera.
