/**
 * LS329 · Un `route.ts`, `page.tsx` o `layout.tsx` de `app/` solo exporta lo que Next admite.
 *
 * Next valida los exports de esos archivos al generar `.next/types`: un helper exportado (`export function etagDe`) no es
 * un handler y, con webpack, rompe el chequeo de tipos del build (Turbopack lo tolera, por eso pasó desapercibido). Los
 * helpers viven en `lib/`. Los tipos (`export type`, `export interface`) no cuentan: no existen en tiempo de ejecución.
 */
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = path.resolve(__dirname, '..')

/** Lo que Next permite exportar de una ruta, página, layout o archivo de convención. */
export const EXPORTS_PERMITIDOS = new Set([
  'GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS',
  'dynamic', 'dynamicParams', 'revalidate', 'runtime', 'maxDuration', 'fetchCache', 'preferredRegion',
  'generateStaticParams', 'metadata', 'generateMetadata', 'viewport', 'generateViewport',
  'generateImageMetadata', 'generateSitemaps', 'alt', 'size', 'contentType', 'experimental_ppr', 'default',
])

const ARCHIVOS_DE_NEXT = /^(route|page|layout|template|loading|error|global-error|not-found|default|sitemap|robots|manifest|opengraph-image|twitter-image|icon|apple-icon)\.(ts|tsx)$/

/** Los nombres que exporta un archivo (sin tipos). */
export function nombresExportados(fuente: string): string[] {
  const sinComentarios = fuente.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  const nombres: string[] = []
  for (const m of sinComentarios.matchAll(/^export\s+(?:async\s+)?(?:function\*?|class|enum)\s+([A-Za-z0-9_$]+)/gm)) nombres.push(m[1])
  for (const m of sinComentarios.matchAll(/^export\s+(?:const|let|var)\s+([A-Za-z0-9_$]+)/gm)) nombres.push(m[1])
  // `export const { GET, POST } = handlers`
  for (const m of sinComentarios.matchAll(/^export\s+(?:const|let|var)\s*\{([^}]*)\}/gm)) {
    for (const parte of m[1].split(',')) {
      const nombre = parte.trim().split(':').pop()?.trim().split('=')[0].trim()
      if (nombre) nombres.push(nombre)
    }
  }
  // `export { a, b as c }` y `export { a } from '…'` (no `export type { … }`)
  for (const m of sinComentarios.matchAll(/^export\s*\{([^}]*)\}/gm)) {
    for (const parte of m[1].split(',')) {
      const nombre = parte.trim().split(/\s+as\s+/).pop()?.trim()
      if (nombre) nombres.push(nombre)
    }
  }
  if (/^export\s+default\b/m.test(sinComentarios)) nombres.push('default')
  if (/^export\s+\*/m.test(sinComentarios)) nombres.push('*')
  return nombres
}

/** Los exports de más que tiene la fuente. */
export function exportsDeMas(fuente: string): string[] {
  return [...new Set(nombresExportados(fuente).filter((n) => !EXPORTS_PERMITIDOS.has(n)))]
}

function archivosDeNext(dir: string, salida: string[] = []): string[] {
  for (const e of readdirSync(path.join(RAIZ, dir), { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.next') continue
    const rel = `${dir}/${e.name}`
    if (e.isDirectory()) archivosDeNext(rel, salida)
    else if (ARCHIVOS_DE_NEXT.test(e.name)) salida.push(rel)
  }
  return salida
}

describe('LS329 · exports de rutas, páginas y layouts', () => {
  it('ninguno exporta algo que Next no admite (los helpers van a lib/)', () => {
    const archivos = archivosDeNext('app')
    expect(archivos.length).toBeGreaterThan(100)
    const mal = archivos
      .map((a) => ({ a, extra: exportsDeMas(readFileSync(path.join(RAIZ, a), 'utf8')) }))
      .filter((x) => x.extra.length > 0)
      .map((x) => `${x.a}: ${x.extra.join(', ')}`)
    expect(mal, `Mové estos exports a lib/:\n${mal.join('\n')}`).toEqual([])
  })

  describe('autotest del detector', () => {
    it('deja pasar handlers, configuración de segmento, tipos y default', () => {
      const ok = [
        "export const dynamic = 'force-dynamic'",
        'export async function GET() {}',
        'export function POST() {}',
        'export const maxDuration = 60',
        'export const metadata = {}',
        'export default function Pagina() {}',
        'export type Cuerpo = { a: 1 }',
        'export interface Otro {}',
        "export const { GET, POST } = handlers",
        "export type { X } from './x'",
      ].join('\n')
      expect(exportsDeMas(ok)).toEqual([])
    })

    it('marca un helper exportado, de cualquier forma', () => {
      expect(exportsDeMas('export function etagDe() {}')).toEqual(['etagDe'])
      expect(exportsDeMas('export async function ayudante() {}')).toEqual(['ayudante'])
      expect(exportsDeMas('export const TOPE = 5')).toEqual(['TOPE'])
      expect(exportsDeMas('export { a, b as c }')).toEqual(['a', 'c'])
      expect(exportsDeMas("export { GET, util } from './x'")).toEqual(['util'])
      expect(exportsDeMas('export const { GET, extra } = handlers')).toEqual(['extra'])
      expect(exportsDeMas("export * from './x'")).toEqual(['*'])
      expect(exportsDeMas('export class Cosa {}')).toEqual(['Cosa'])
    })

    it('no se deja engañar por comentarios', () => {
      expect(exportsDeMas('// export function etagDe() {}\n/*\nexport const X = 1\n*/\nexport async function GET() {}')).toEqual([])
    })
  })
})
