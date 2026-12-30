import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'

/**
 * L63 · La canónica (y el `og:url`) del layout raíz las hereda toda página que no diga otra cosa: con «/» ahí, cada una decía ser
 * la portada, y quien arma la vista previa de un link podía mostrar la de la portada.
 */
vi.mock('@/lib/auth-session', () => ({ getViewer: vi.fn() }))
vi.mock('@/lib/cursos-institucion-server', () => ({}))
vi.mock('@/lib/portal-institucion-server', () => ({ leerPortal: vi.fn(async () => ({ slug: 'instituto-demo', nombre: 'Instituto Demo', descripcion: '' })), nombreDelPortal: vi.fn() }))
vi.mock('@/components/portal/sumarse-al-curso', () => ({ SumarseAlCurso: () => null }))

import { generateMetadata as delPortal } from '@/app/(portal)/i/[slug]/page'
import { generateMetadata as delCurso } from '@/app/(portal)/i/[slug]/c/[token]/page'

const leer = (f: string) => readFileSync(f, 'utf8')
const de = (nombre: string) => (readdirSync('app', { recursive: true }) as string[]).map((r) => `app/${r.replaceAll('\\', '/')}`).filter((r) => r.endsWith(`/${nombre}`))
const canonicaDe = (f: string) => leer(f).match(/canonical:\s*'([^']*)'/)?.[1]

describe('la canónica es de cada página, no se hereda', () => {
  it('ningún layout la declara, y el raíz tampoco pone og:url', () => {
    const layouts = de('layout.tsx')
    expect(layouts).toContain('app/layout.tsx')
    expect(layouts.filter((f) => /canonical|alternates/.test(leer(f)))).toEqual([])
    expect(leer('app/layout.tsx').match(/openGraph: \{[^}]*\}/)![0]).not.toContain('url:')
  })

  it.each([
    ['app/(entrada)/page.tsx', '/'],
    ['app/(entrada)/profes/page.tsx', '/profes'],
    ['app/(entrada)/profes/[angulo]/page.tsx', '/profes'],
    ['app/(entrada)/alumnos/page.tsx', '/alumnos'],
    ['app/(entrada)/cursos/page.tsx', '/cursos'],
    ['app/(entrada)/institutos/page.tsx', '/institutos'],
    ['app/(publica)/precios/page.tsx', '/precios'],
  ])('%s se declara %s', (pagina, canonica) => {
    expect(canonicaDe(pagina)).toBe(canonica)
  })

  it('solo la portada dice ser «/»', () => {
    expect(de('page.tsx').filter((f) => canonicaDe(f) === '/')).toEqual(['app/(entrada)/page.tsx'])
  })

  it('el portal de un instituto se declara a sí mismo', async () => {
    const md = await delPortal({ params: Promise.resolve({ slug: 'instituto-demo' }) })
    expect(md.alternates?.canonical).toBe('/i/instituto-demo')
  })

  it('el link de un curso no declara ninguna: ni la portada ni una URL con el token', async () => {
    const md = await delCurso({ params: Promise.resolve({ slug: 'instituto-demo', token: 'secreto-ficticio' }) })
    expect(md.alternates).toBeUndefined()
    expect(JSON.stringify(md)).not.toContain('secreto-ficticio')
  })
})
