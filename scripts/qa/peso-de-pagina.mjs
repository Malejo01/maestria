// O18 · Suma el JS de cliente que puede cargar una página, según su client-reference-manifest.
// Correr después de `npm run build`:  node scripts/qa/peso-de-pagina.mjs "(app)/aulas" "(app)/teacher"
// CS5 · Con `--por-modulo`: por página, los 15 trozos más pesados (gzip) con los módulos de cliente de cada uno, y los trozos
// comunes a todas las páginas dadas. `--dir=<ruta>` apunta a otra carpeta `.next` (se lee, no se toca); `--top=<n>` cambia los 15; `--modulos=<n>` cuántos módulos listar por trozo (6).
// Ojo: el manifiesto lista, por módulo, todos los trozos de su grupo: la atribución es por grupo de carga, no byte a byte.
//   node scripts/qa/peso-de-pagina.mjs --por-modulo --dir=../l6pul/.next "(app)/autodidacta" "(app)/history" "(app)/teacher"
import { readFileSync, existsSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import vm from 'node:vm'
import { comunes, lineaDeTrozo, masPesados, sumar, trozosDeUnManifiesto } from './lib/por-modulo.mjs'
const args = process.argv.slice(2)
const porModulo = args.includes('--por-modulo')
const opcion = (nombre, defecto) => args.find((a) => a.startsWith(`--${nombre}=`))?.slice(nombre.length + 3) ?? defecto
const dirNext = opcion('dir', '.next').replace(/[\\/]+$/, '')
const top = Number(opcion('top', '15'))
const modulosPorTrozo = Number(opcion('modulos', '6'))
const rutas = args.filter((a) => !a.startsWith('--'))
if (porModulo) {
  const paginas = []
  const pesos = new Map()
  for (const ruta of rutas) {
    const ctx = { globalThis: {} }; ctx.self = ctx.globalThis
    vm.runInNewContext(readFileSync(`${dirNext}/server/app/${ruta}/page_client-reference-manifest.js`, 'utf8'), ctx)
    const trozos = trozosDeUnManifiesto(Object.values(ctx.globalThis.__RSC_MANIFEST)[0])
    for (const t of trozos.keys()) {
      if (pesos.has(t)) continue
      const p = `${dirNext}/${t}`
      if (!existsSync(p)) continue
      const b = readFileSync(p); pesos.set(t, { crudo: b.length, gz: gzipSync(b).length })
    }
    paginas.push({ ruta, trozos })
  }
  const kb = (n) => `${(n / 1024).toFixed(0)} KB`
  for (const { ruta, trozos } of paginas) {
    const s = sumar(trozos, pesos)
    console.log(`\n${ruta}: ${trozos.size} trozos, ${kb(s.crudo)} crudo, ${kb(s.gz)} gzip. Los ${top} más pesados:`)
    for (const t of masPesados(trozos, pesos, top)) console.log(lineaDeTrozo(t, modulosPorTrozo))
  }
  if (paginas.length > 1) {
    const comun = comunes(paginas.map((p) => p.trozos))
    const s = sumar(comun, pesos)
    console.log(`\nComunes a las ${paginas.length} páginas: ${comun.size} trozos, ${kb(s.crudo)} crudo, ${kb(s.gz)} gzip:`)
    for (const t of masPesados(comun, pesos, comun.size)) console.log(lineaDeTrozo(t, modulosPorTrozo))
  }
  process.exit(0)
}
for (const ruta of rutas) {
  const archivo = `${dirNext}/server/app/${ruta}/page_client-reference-manifest.js`
  const ctx = { globalThis: {} }; ctx.self = ctx.globalThis
  vm.runInNewContext(readFileSync(archivo, 'utf8'), ctx)
  const m = Object.values(ctx.globalThis.__RSC_MANIFEST)[0]
  const archivos = new Set()
  for (const lista of Object.values(m.entryJSFiles ?? {})) for (const f of lista) archivos.add(f)
  for (const mod of Object.values(m.clientModules ?? {})) for (const c of mod.chunks ?? []) if (String(c).endsWith('.js')) archivos.add(c)
  let crudo = 0, gz = 0, katex = 0
  for (const f of archivos) {
    const p = `${dirNext}/${f.replace(/^\/?_next\//, '')}`
    if (!existsSync(p)) continue
    const b = readFileSync(p); crudo += b.length; const g = gzipSync(b).length; gz += g
    if (b.includes('katex-mathml') || b.includes('KaTeX parse error')) katex += g
  }
  console.log(`${ruta}: ${archivos.size} archivos, ${(crudo/1024).toFixed(0)} KB, ${(gz/1024).toFixed(0)} KB gzip (con KaTeX: ${(katex/1024).toFixed(0)} KB gzip)`)
}
