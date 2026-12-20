/**
 * AW3 · El píxel de Meta vive solo en /profes, /precios y /sign-in.
 * Ninguna otra pantalla (ni un layout compartido) lo importa.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = join(__dirname, '..')
const PERMITIDAS = [
  // BU2: el cuerpo de /profes lo comparten la página de siempre y sus tres variantes por ángulo; lo monta este único componente.
  'components/profes/pagina-profes.tsx',
  'app/(publica)/precios/page.tsx',
  'app/(entrada)/sign-in/[[...sign-in]]/page.tsx',
]

/** Los dos componentes del píxel; el resto de components/publico sí se revisa. */
const PROPIOS = ['components/publico/pixel-de-meta.tsx', 'components/publico/aviso-de-cookies.tsx']

function archivos(dir: string, salida: string[] = []): string[] {
  for (const nombre of readdirSync(dir)) {
    if (nombre === 'node_modules' || nombre === '.next') continue
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) archivos(ruta, salida)
    else if (/\.(ts|tsx)$/.test(nombre)) salida.push(ruta)
  }
  return salida
}

describe('píxel de Meta (AW3)', () => {
  const montan = [...archivos(join(RAIZ, 'app')), ...archivos(join(RAIZ, 'components'))]
    .filter((f) => !/\.test\.tsx?$/.test(f) && !PROPIOS.includes(relative(RAIZ, f).replaceAll('\\', '/')))
    .filter((f) => /pixel-de-meta|aviso-de-cookies/.test(readFileSync(f, 'utf8')))
    .map((f) => relative(RAIZ, f).replaceAll('\\', '/'))
    .sort()

  it('solo esas tres páginas lo montan', () => {
    expect(montan).toEqual([...PERMITIDAS].sort())
  })

  it('lo leen del servidor, sin NEXT_PUBLIC_', () => {
    expect(readFileSync(join(RAIZ, PERMITIDAS[0]), 'utf8')).toContain('process.env.META_PIXEL_ID')
    expect(readFileSync(join(RAIZ, 'lib/pixel-visitante.ts'), 'utf8')).toContain('process.env.META_PIXEL_ID')
    expect(readFileSync(join(RAIZ, 'components/publico/pixel-de-meta.tsx'), 'utf8')).not.toContain('NEXT_PUBLIC_')
  })

  it('/precios y /sign-in lo piden al helper de su propia página, que aplica la guardia (BU1, C16)', () => {
    const pedidos: Record<string, string> = {
      'app/(publica)/precios/page.tsx': 'precios',
      'app/(entrada)/sign-in/[[...sign-in]]/page.tsx': 'sign-in',
    }
    for (const p of PERMITIDAS.slice(1)) {
      const t = readFileSync(join(RAIZ, p), 'utf8')
      // LS489: en /precios se lee junto con el plan (Promise.all); lo que importa es que pase por el helper que mira la sesión y el origen.
      expect(t).toContain(`pixelParaPagina('${pedidos[p]}', `)
      expect(t).toMatch(/await pixelParaPagina\(|await Promise\.all\(\[[^\]]*pixelParaPagina\(/)
      expect(t).not.toContain('process.env.META_PIXEL_ID')
    }
    const h = readFileSync(join(RAIZ, 'lib/pixel-visitante.ts'), 'utf8')
    expect(h).toContain('getViewer()')
    expect(h).toContain('pixelPermitido(')
    // C16: solo la URL, nunca la cookie de origen.
    expect(h).not.toMatch(/COOKIE_DE_ORIGEN|cookies\(/)
    // Ante un error, sin píxel.
    expect(h).toMatch(/catch \{\s*return undefined/)
  })

  it('/profes, que es estática, depende de la marca del proxy: el componente la lee y el proxy la pone', () => {
    const c = readFileSync(join(RAIZ, 'components/publico/pixel-de-meta.tsx'), 'utf8')
    expect(c).toContain('hayMarcaSinPixel(document.cookie)')
    // En el servidor y al hidratar cuenta como puesta: ante la duda, sin píxel.
    expect(c).toMatch(/hayMarcaSinPixel\(document\.cookie\), \(\) => true/)
    const p = readFileSync(join(RAIZ, 'proxy.ts'), 'utf8')
    expect(p).toContain('aplicarMarcaSinPixel(')
    expect(p).toContain('COOKIE_SIN_PIXEL')
  })

  it('/profes sigue estática: no lee la sesión ni las cookies en el servidor', () => {
    for (const pagina of ['app/(entrada)/profes/page.tsx', 'app/(entrada)/profes/[angulo]/page.tsx', PERMITIDAS[0]]) {
      const t = readFileSync(join(RAIZ, pagina), 'utf8')
      if (pagina !== PERMITIDAS[0]) expect(t, pagina).toContain("export const dynamic = 'force-static'")
      expect(t, pagina).not.toMatch(/getViewer|next\/headers|cookies\(\)|searchParams|headers\(\)/)
    }
  })
})
