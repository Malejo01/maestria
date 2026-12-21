// CT1 · Qué exportaciones de lib/textos.ts alcanza el grafo de cliente de cada pantalla, y cuánto ahorraría partir el archivo.
// Solo lee: el código fuente y, con --contra-build, el `.next` de un build ya hecho. No levanta servidor, no escribe, no usa IA.
//
//   node scripts/qa/textos-por-pantalla.mjs [--contra-build[=<.next>]] [--json] [--top=20] [ruta…]
//
// Las rutas se dan como «/autodidacta», «/teacher», «/i/[slug]»… (sin los grupos «(app)»). Sin rutas, imprime todas.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs'
import { join, relative, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import {
  ahorroPorContexto, exportacionesDeTextos, grafoDeCliente, importsDeUnModulo, leeElArchivoDeTextos, nombraLosTextos,
  resolverConArchivos, resumenPorRuta,
} from './lib/textos-por-pantalla.mjs'
import { nombreDeModulo } from './lib/por-modulo.mjs'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const TEXTOS = 'lib/textos.ts'
const args = process.argv.slice(2)
const flag = (n) => args.find((a) => a === `--${n}` || a.startsWith(`--${n}=`))
const valor = (n) => flag(n)?.split('=')[1]
const filtro = args.filter((a) => !a.startsWith('--'))
const top = Number(valor('top') ?? 20)
const contraBuild = flag('contra-build')
const salidaJson = Boolean(flag('json'))
const kb = (n) => `${(n / 1024).toFixed(1)}`

const SALTAR = new Set(['node_modules', '.next', '.claude', '.git', 'docs', 'design-reference', 'qa-fixtures', 'public', 'test-results'])
function recorrer(dir, salida = []) {
  for (const n of readdirSync(dir)) {
    if (SALTAR.has(n)) continue
    const p = join(dir, n)
    const st = statSync(p)
    if (st.isDirectory()) recorrer(p, salida)
    else if (/\.(ts|tsx|mjs|js)$/.test(n)) salida.push(relative(RAIZ, p).replaceAll('\\', '/'))
  }
  return salida
}

const todos = recorrer(RAIZ)
const conjunto = new Set(todos)
const leer = (r) => (conjunto.has(r) ? readFileSync(join(RAIZ, r), 'utf8') : undefined)
const resolver = resolverConArchivos((r) => conjunto.has(r))

const exportaciones = exportacionesDeTextos(readFileSync(join(RAIZ, TEXTOS), 'utf8'))
const archivoTextos = { bytes: statSync(join(RAIZ, TEXTOS)).size, exportaciones: exportaciones.length }

// Entradas: cada app/**/page.tsx con los layout.tsx de sus carpetas, del más externo al más interno.
const paginas = todos.filter((r) => /^app\/(.*\/)?page\.tsx$/.test(r))
const nombreDeRuta = (p) => {
  const partes = dirname(p).split('/').slice(1).filter((s) => !/^\(.*\)$/.test(s))
  return '/' + partes.join('/')
}
const rutas = new Map() // ruta -> { pagina, entradas, grafo }
for (const p of paginas) {
  const partes = dirname(p).split('/')
  const entradas = []
  for (let i = 1; i <= partes.length; i++) {
    const l = `${partes.slice(0, i).join('/')}/layout.tsx`
    if (conjunto.has(l)) entradas.push(l)
  }
  // Los archivos especiales (error, loading, not-found) de cada carpeta también entran al manifiesto de la página.
  for (let i = 1; i <= partes.length; i++) {
    for (const esp of ['error', 'loading', 'not-found', 'template']) {
      const f = `${partes.slice(0, i).join('/')}/${esp}.tsx`
      if (conjunto.has(f)) entradas.push(f)
    }
  }
  if (conjunto.has('app/global-error.tsx')) entradas.push('app/global-error.tsx')
  entradas.push(p)
  const ruta = nombreDeRuta(p)
  const clave = rutas.has(ruta) ? `${ruta} (${dirname(p)})` : ruta
  rutas.set(clave, { pagina: p, entradas, grafo: grafoDeCliente(entradas, leer, resolver, TEXTOS) })
}

const alcances = new Map([...rutas].map(([k, v]) => [k, { nombres: v.grafo.nombres, todo: v.grafo.todo }]))
const resumen = resumenPorRuta(alcances, exportaciones)
// Lo común a las rutas con caparazón (las que cargan components/caparazon/caparazon.tsx).
const conCaparazon = new Map([...alcances].filter(([k]) => rutas.get(k).grafo.modulosCliente.has('components/caparazon/caparazon.tsx')))
const resumenCaparazon = resumenPorRuta(conCaparazon, exportaciones)

// Escenario por contexto: alumno, docente, admin, portal de institución y público/entrada.
const ALUMNO = ['/autodidacta', '/history', '/practicar', '/aulas', '/preparar', '/cuenta', '/reportes']
const contextoDe = (ruta) => {
  if (ruta.startsWith('/teacher')) return 'docente'
  if (ruta.startsWith('/admin')) return 'admin'
  if (ALUMNO.some((a) => ruta === a || ruta.startsWith(a + '/'))) return 'alumno'
  return 'público'
}
const porContexto = ahorroPorContexto(alcances, exportaciones, contextoDe)

// Importadores de los textos en todo el repo.
const importadores = { total: 0, cliente: 0, libSinCliente: 0, tests: 0, otros: 0, reexportan: [] }
const lecturas = { leen: [], nombran: [], nombranComoGrep: [] }
for (const r of todos) {
  if (r === TEXTOS) continue
  const f = leer(r)
  const esTest = /\.test\.(ts|tsx|mjs)$/.test(r) || r.startsWith('tests/')
  if (esTest && /\.(ts|tsx)$/.test(r)) {
    if (nombraLosTextos(f)) {
      lecturas.nombran.push(r)
      if (/^(tests\/[^/]+\.ts|lib\/[^/]+\.test\.ts)$/.test(r)) lecturas.nombranComoGrep.push(r)
    }
    if (leeElArchivoDeTextos(f)) lecturas.leen.push(r)
  }
  const m = importsDeUnModulo(f)
  const aTextos = m.imports.filter((i) => resolver(r, i.desde) === TEXTOS)
  if (!aTextos.length) continue
  importadores.total++
  if (esTest) importadores.tests++
  else if (m.usaCliente) importadores.cliente++
  else if (r.startsWith('lib/')) importadores.libSinCliente++
  else importadores.otros++
  if (aTextos.some((i) => i.reexporta) && !esTest) importadores.reexportan.push(r)
}
const intermedios = new Set()
const reexportanAlCliente = new Set()
for (const v of rutas.values()) {
  for (const x of v.grafo.intermedios) intermedios.add(x)
  for (const x of v.grafo.reexportan) reexportanAlCliente.add(x)
}

// Cruce con el build.
function leerManifiesto(dirNext, paginaFuente) {
  const sub = dirname(paginaFuente).replace(/^app\/?/, '')
  const f = join(dirNext, 'server', 'app', sub, 'page_client-reference-manifest.js')
  if (!existsSync(f)) return null
  const ctx = { globalThis: {} }
  ctx.self = ctx.globalThis
  vm.runInNewContext(readFileSync(f, 'utf8'), ctx)
  return Object.values(ctx.globalThis.__RSC_MANIFEST)[0]
}
const cruces = new Map()
if (contraBuild) {
  const dirNext = valor('contra-build') ?? join(RAIZ, '.next')
  for (const [ruta, v] of rutas) {
    if (filtro.length && !filtro.includes(ruta)) continue
    const m = leerManifiesto(dirNext, v.pagina)
    if (!m) { cruces.set(ruta, null); continue }
    const enManifiesto = new Set(
      Object.keys(m.clientModules ?? {}).map(nombreDeModulo).filter((n) => /^(app|components|lib|hooks)\//.test(n)),
    )
    const enGrafo = new Set([...v.grafo.fronteras].filter((n) => /^(app|components|lib|hooks)\//.test(n)))
    cruces.set(ruta, {
      soloManifiesto: [...enManifiesto].filter((n) => !enGrafo.has(n)).sort(),
      soloGrafo: [...enGrafo].filter((n) => !enManifiesto.has(n)).sort(),
      coinciden: [...enGrafo].filter((n) => enManifiesto.has(n)).length,
    })
  }
}

const elegidas = [...rutas.keys()].filter((r) => !filtro.length || filtro.includes(r))

function elegidasContexto() {
  return [...porContexto].filter(([r]) => !filtro.length || filtro.includes(r)).map(([ruta, a]) => ({ ruta, contexto: a.contexto, cantidad: a.cantidad, bytes: a.bytes, gz: a.gz }))
}

if (salidaJson) {
  console.log(JSON.stringify({
    archivoTextos, comun: resumen.comun, comunCaparazon: resumenCaparazon.comun, rutasConCaparazon: conCaparazon.size, union: resumen.union, soloServidor: resumen.soloServidor,
    porContexto: elegidasContexto(),
    importadores, intermedios: [...intermedios].sort(), lecturas,
    rutas: elegidas.map((r) => ({ ruta: r, ...resumen.porRuta.get(r), diferidos: [...rutas.get(r).grafo.diferidos] })),
  }, null, 1))
  process.exit(0)
}

const L = (s = '') => console.log(s)
L(`lib/textos.ts: ${kb(archivoTextos.bytes)} KB de fuente, ${archivoTextos.exportaciones} exportaciones`)
L(`Alcanzado por algún cliente: ${resumen.union.cantidad} exportaciones, ${kb(resumen.union.bytes)} KB fuente, ${kb(resumen.union.gz)} KB gzip`)
L(`Compacto (sin comentarios ni sangría) de lo alcanzado: ${kb(resumen.union.compacto)} KB`)
L(`Común a todas las rutas: ${resumen.comun.cantidad} exportaciones, ${kb(resumen.comun.bytes)} KB fuente, ${kb(resumen.comun.gz)} KB gzip`)
L(`Rutas con caparazón: ${conCaparazon.size} de ${rutas.size}; común a todas ellas: ${resumenCaparazon.comun.cantidad} exportaciones, ${kb(resumenCaparazon.comun.bytes)} KB fuente, ${kb(resumenCaparazon.comun.gz)} KB gzip`)
L(`Solo de servidor: ${resumen.soloServidor.cantidad} exportaciones, ${kb(resumen.soloServidor.bytes)} KB fuente, ${kb(resumen.soloServidor.gz)} KB gzip`)
L()
L('| Ruta | Exportaciones | KB fuente | KB gzip | Techo KB fuente | Techo KB gzip | import * |')
L('|---|---|---|---|---|---|---|')
for (const r of elegidas) {
  const p = resumen.porRuta.get(r)
  L(`| ${r} | ${p.cantidad} | ${kb(p.bytes)} | ${kb(p.gz)} | ${kb(p.techo.bytes)} | ${kb(p.techo.gz)} | ${p.conTodo ? 'sí' : 'no'} |`)
}
L()
L('Escenario realista: un trozo por contexto (lo que usan rutas de más de un contexto va al común). Ahorro por ruta:')
L('| Ruta | Contexto | Exportaciones que salen | KB fuente | KB gzip |')
L('|---|---|---|---|---|')
for (const a of elegidasContexto()) L(`| ${a.ruta} | ${a.contexto} | ${a.cantidad} | ${kb(a.bytes)} | ${kb(a.gz)} |`)
L()
L(`Las ${top} más pesadas de lo común a las rutas con caparazón (fuente / gzip suelto):`)
for (const e of exportaciones.filter((e) => resumenCaparazon.comun.nombres.includes(e.nombre)).sort((a, b) => b.bytes - a.bytes).slice(0, top)) {
  L(`  ${kb(e.bytes).padStart(6)} KB / ${kb(e.gz).padStart(5)} KB  ${e.nombre}`)
}
L()
L('Solo de servidor (las más pesadas):')
for (const e of exportaciones.filter((e) => resumen.soloServidor.nombres.includes(e.nombre)).sort((a, b) => b.bytes - a.bytes).slice(0, top)) {
  L(`  ${kb(e.bytes).padStart(6)} KB / ${kb(e.gz).padStart(5)} KB  ${e.nombre}`)
}
L()
L(`Importadores de los textos (imports estáticos de valores): ${importadores.total}`)
L(`  'use client' directos: ${importadores.cliente}`)
L(`  módulos de lib/ sin 'use client': ${importadores.libSinCliente}`)
L(`  tests: ${importadores.tests} · otros (app/ de servidor, componentes de servidor, scripts…): ${importadores.otros}`)
L(`  módulos intermedios (sin 'use client') que el cliente alcanza y piden textos: ${intermedios.size}`)
L(`  módulos que reexportan los textos: ${importadores.reexportan.length} (alcanzados desde el cliente: ${reexportanAlCliente.size})`)
L(`Tests que nombran «textos.ts»: ${lecturas.nombran.length} en todo el repo; con el grep del consejo (tests/*.ts y lib/*.test.ts): ${lecturas.nombranComoGrep.length}`)
L(`Tests que leen el archivo (cadena «textos» + readFile*): ${lecturas.leen.length}`)
for (const t of lecturas.leen.sort()) L(`  LEE ${t}`)
L('Los que solo nombran (grep del consejo):')
for (const t of lecturas.nombranComoGrep.sort()) L(`  ${lecturas.leen.includes(t) ? 'LEE   ' : 'nombra'} ${t}`)
if (cruces.size) {
  L()
  L('Cruce con el build (módulos de frontera «use client» de app/, components/, lib/ y hooks/):')
  for (const [r, c] of cruces) {
    if (!c) { L(`  ${r}: sin manifiesto en el build`); continue }
    L(`  ${r}: coinciden ${c.coinciden} · solo en el manifiesto ${c.soloManifiesto.length} · solo en el grafo ${c.soloGrafo.length}`)
    for (const n of c.soloManifiesto.slice(0, 8)) L(`      manifiesto: ${n}`)
    for (const n of c.soloGrafo.slice(0, 8)) L(`      grafo: ${n}`)
  }
}
