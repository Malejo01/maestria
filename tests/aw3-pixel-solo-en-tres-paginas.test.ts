/**
 * AW3 · El píxel de Meta vive solo en /profes, /precios y /sign-in.
 * Ninguna otra pantalla (ni un layout compartido) lo importa.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = join(__dirname, '..')
const PERMITIDAS = [
  'app/(entrada)/profes/page.tsx',
  'app/(publica)/precios/page.tsx',
  'app/(entrada)/sign-in/[[...sign-in]]/page.tsx',
]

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
    .filter((f) => !/\.test\.tsx?$/.test(f) && !f.includes(join('components', 'publico')))
    .filter((f) => /pixel-de-meta|aviso-de-cookies/.test(readFileSync(f, 'utf8')))
    .map((f) => relative(RAIZ, f).replaceAll('\\', '/'))
    .sort()

  it('solo esas tres páginas lo montan', () => {
    expect(montan).toEqual([...PERMITIDAS].sort())
  })

  it('lo leen del servidor, sin NEXT_PUBLIC_', () => {
    for (const p of PERMITIDAS) {
      const t = readFileSync(join(RAIZ, p), 'utf8')
      expect(t).toContain('process.env.META_PIXEL_ID')
    }
    expect(readFileSync(join(RAIZ, 'components/publico/pixel-de-meta.tsx'), 'utf8')).not.toContain('NEXT_PUBLIC_')
  })
})
