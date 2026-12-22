import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * LS372 · Todo destino interno que la app escribe (`href`, `router.push`, `redirect`, textos, navegación y la ayuda)
 * tiene que tener una ruta en `app/` (con sus grupos `(app)`, `(publica)`… y sus segmentos dinámicos), un archivo
 * en `public/` o un redirect de `next.config.mjs`. Lo armado con `${variable}` entra con la variable como un
 * segmento cualquiera. Quedan afuera las líneas que comparan o filtran rutas (`pathname`, `startsWith`: son prefijos,
 * no destinos) y los archivos que solo listan prefijos.
 */
const RAIZ = path.resolve(__dirname, '..')

function archivos(dir: string, salida: string[] = []): string[] {
  if (!existsSync(dir)) return salida
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n === '.next') continue
    const p = path.join(dir, n)
    if (statSync(p).isDirectory()) archivos(p, salida)
    else salida.push(p)
  }
  return salida
}

function rutasDeLaApp(): RegExp[] {
  const rutas: string[] = []
  const app = path.join(RAIZ, 'app')
  for (const f of archivos(app)) {
    const rel = path.relative(app, f).replace(/\\/g, '/')
    const m = rel.match(/^(.*?)\/?(?:page|route)\.tsx?$/)
    if (m) rutas.push('/' + m[1].split('/').filter((s) => s && !/^\(.*\)$/.test(s) && !s.startsWith('@')).join('/'))
    else if (/^(sitemap|robots|manifest|twitter-image|opengraph-image|icon|apple-icon)\./.test(rel)) {
      const base = rel.replace(/\.\w+$/, '')
      rutas.push('/' + (base === 'sitemap' ? 'sitemap.xml' : base === 'robots' ? 'robots.txt' : base === 'manifest' ? 'manifest.webmanifest' : base))
    }
  }
  for (const f of archivos(path.join(RAIZ, 'public'))) rutas.push('/' + path.relative(path.join(RAIZ, 'public'), f).replace(/\\/g, '/'))
  rutas.push('/aulas/progreso') // redirect de next.config.mjs (BE2)
  return rutas.map(aExpresion)
}

function aExpresion(ruta: string): RegExp {
  const partes = ruta.split('/').filter(Boolean)
  if (partes.length === 0) return /^\/$/
  let s = '^'
  for (const p of partes) {
    if (/^\[\[\.\.\..*\]\]$/.test(p)) s += '(?:/.*)?'
    else if (/^\[\.\.\..*\]$/.test(p)) s += '/.+'
    else if (/^\[.*\]$/.test(p)) s += '/[^/]+'
    else s += '/' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  }
  return new RegExp(s + '$')
}

const LITERAL = /(['"`])(\/[a-z][A-Za-z0-9_\-/.${}[\]?=&%:#]*)\1/g
const ES_PREFIJO = /pathname|startsWith\(|disallow|\.replace\(\/|\.test\(/
const SOLO_PREFIJOS = ['lib/rutas-publicas.ts', 'app/robots.ts', 'lib/pwa.ts', 'lib/sentry-scrub.ts']

function destinosSinRuta(codigo: string, rel: string, rutas: RegExp[]): string[] {
  if (SOLO_PREFIJOS.includes(rel)) return []
  const rotos: string[] = []
  for (const linea of codigo.split('\n')) {
    if (/^\s*(\/\/|\*|\/\*)/.test(linea) || ES_PREFIJO.test(linea)) continue
    for (const m of linea.matchAll(LITERAL)) {
      const url = m[2]
      if (url.startsWith('/api') || url.startsWith('/_next')) continue
      const ruta = url.replace(/\$\{[^}]*\}/g, 'x').split(/[?#]/)[0].replace(/(.)\/$/, '$1')
      if (!rutas.some((r) => r.test(ruta))) rotos.push(url)
    }
  }
  return rotos
}

// EQB5.1b · Recorren el repo entero: con la máquina cargada el global de 15 s no alcanza.
const TIEMPO = 120_000

describe('enlaces internos (LS372)', () => {
  const rutas = rutasDeLaApp()

  it('todo destino interno escrito en app/, components/, lib/ y hooks/ tiene su ruta', () => {
    const rotos: string[] = []
    for (const dir of ['app', 'components', 'lib', 'hooks']) {
      for (const f of archivos(path.join(RAIZ, dir))) {
        if (!/\.tsx?$/.test(f) || /\.test\./.test(f)) continue
        const rel = path.relative(RAIZ, f).replace(/\\/g, '/')
        for (const u of destinosSinRuta(readFileSync(f, 'utf8'), rel, rutas)) rotos.push(`${rel}: ${u}`)
      }
    }
    expect(rotos).toEqual([])
  }, TIEMPO)

  it('las imágenes y enlaces de content/ (ayuda y novedades) existen', () => {
    const rotos: string[] = []
    for (const f of archivos(path.join(RAIZ, 'content'))) {
      if (!f.endsWith('.md')) continue
      const texto = readFileSync(f, 'utf8')
      for (const m of texto.matchAll(/\]\((\/[^)\s]*)\)|href="(\/[^"]*)"/g)) {
        const url = (m[1] ?? m[2]).split(/[?#]/)[0]
        if (!rutas.some((r) => r.test(url))) rotos.push(`${path.relative(RAIZ, f).replace(/\\/g, '/')}: ${url}`)
      }
    }
    expect(rotos).toEqual([])
  }, TIEMPO)

  it('los enlaces a /ayuda/<guía> y /novedades/<nota> escritos a mano apuntan a un .md de content/', () => {
    const rotos: string[] = []
    for (const dir of ['app', 'components', 'lib']) {
      for (const f of archivos(path.join(RAIZ, dir))) {
        if (!/\.tsx?$/.test(f) || /\.test\./.test(f)) continue
        for (const m of readFileSync(f, 'utf8').matchAll(/['"`]\/(ayuda|novedades)\/([a-z0-9-]+)['"`]/g)) {
          if (!existsSync(path.join(RAIZ, 'content', m[1], `${m[2]}.md`))) rotos.push(`${path.relative(RAIZ, f).replace(/\\/g, '/')}: /${m[1]}/${m[2]}`)
        }
      }
    }
    expect(rotos).toEqual([])
  }, TIEMPO)

  it('el chequeo detecta un destino sin ruta y deja pasar uno con ruta, uno dinámico y un prefijo', () => {
    expect(destinosSinRuta("const a = '/aula'", 'lib/x.ts', rutas)).toEqual(['/aula'])
    expect(destinosSinRuta("href=\"/aula/ABC\"", 'lib/x.ts', rutas)).toEqual([])
    expect(destinosSinRuta('href={`/teacher/grupos/${id}/imprimir`}', 'lib/x.ts', rutas)).toEqual([])
    expect(destinosSinRuta("href=\"/teacher/grupos/${id}/nada\"", 'lib/x.ts', rutas)).toHaveLength(1)
    expect(destinosSinRuta("if (pathname.startsWith('/teacher/grupos'))", 'lib/x.ts', rutas)).toEqual([])
    expect(destinosSinRuta("href=\"/sign-in?callbackUrl=%2Fx\"", 'lib/x.ts', rutas)).toEqual([])
  })
})
