// BS6 · Prueba, sobre el build de producción, que el texto de un PDF se extrae sin `@napi-rs/canvas` (como en Vercel).
//
//   npm run build && node scripts/qa/bs6-pdf-en-build.mjs
//
// No levanta `next start` (pediría base de datos y sesión): carga el bundle compilado de la ruta
// `/api/teacher/programs/extract` con el mismo runtime de Turbopack que usa el servidor y llama a
// `extraerTextoDePrograma` del bundle, no al fuente. Para reproducir Vercel (Node, bundle de producción, sin el
// paquete nativo de canvas) hace que `@napi-rs/canvas` no se pueda resolver. Con `--con-canvas` lo deja disponible.
// Sale con código 1 si algún PDF no devuelve texto.
import { createRequire } from 'node:module'
import { readFileSync, readdirSync, writeFileSync, unlinkSync } from 'node:fs'
import { join, resolve } from 'node:path'

const require = createRequire(import.meta.url)
const raiz = resolve(import.meta.dirname, '../..')
const conCanvas = process.argv.includes('--con-canvas')
const rutaDir = join(raiz, '.next/server/app/api/teacher/programs/extract')
const MINIMO = 500 // un programa de verdad tiene bastante más; un PDF vacío da 0

if (!conCanvas) {
  const Module = require('node:module')
  const original = Module._resolveFilename
  Module._resolveFilename = function (pedido, ...resto) {
    if (/@napi-rs\/canvas/.test(pedido)) {
      const e = new Error(`Cannot find module '${pedido}'`)
      e.code = 'MODULE_NOT_FOUND'
      throw e
    }
    return original.call(this, pedido, ...resto)
  }
}

let ruta
try { ruta = readFileSync(join(rutaDir, 'route.js'), 'utf8') } catch { console.error('Falta el build: corré `npm run build` antes.'); process.exit(2) }
const chunk = ruta.match(/R\.c\("server\/chunks\/([^"]*lectura-programa-server_ts[^"]*)"\)/)?.[1]
if (!chunk) { console.error('La ruta compilada no incluye lib/lectura-programa-server.'); process.exit(2) }
const id = Number(readFileSync(join(raiz, '.next/server/chunks', chunk), 'utf8').match(/module\.exports=\[(\d+),/)?.[1])

// Copia de la ruta que además exporta el runtime (R), para pedirle el módulo por su número.
const copia = join(rutaDir, '_bs6.js')
writeFileSync(copia, `${ruta}\nmodule.exports=R;`)
let R
try { R = require(copia) } finally { unlinkSync(copia) }
const modulo = R.m(id).exports
const extraer = Object.values(modulo).filter((f) => typeof f === 'function' && f.length === 2)

const dir = join(raiz, 'qa-fixtures/programas-terciario')
const pdfs = readdirSync(dir).filter((f) => f.endsWith('.pdf'))
let fallas = 0
for (const nombre of pdfs) {
  const buffer = readFileSync(join(dir, nombre))
  const t0 = performance.now()
  let resultado = null
  let error = null
  for (const f of extraer) {
    try {
      const r = await f(buffer, 'application/pdf')
      if (r && typeof r.texto === 'string') { resultado = r; break }
    } catch (e) { error = e }
  }
  const ms = Math.round(performance.now() - t0)
  if (resultado && resultado.texto.length >= MINIMO) {
    console.log(`OK     ${nombre}: ${resultado.texto.length} caracteres, ${resultado.paginas} páginas, ${ms} ms`)
  } else {
    fallas++
    console.log(`FALLA  ${nombre}: ${resultado ? `texto de ${resultado.texto.length} caracteres` : `error: ${String(error?.message ?? 'sin función de extracción').slice(0, 120)}`} (${ms} ms)`)
  }
}
console.log(`${conCanvas ? 'Con' : 'Sin'} @napi-rs/canvas · ${pdfs.length - fallas}/${pdfs.length} PDF con texto`)
process.exit(fallas ? 1 : 0)
