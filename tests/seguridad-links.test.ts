/**
 * LS293 · Los links que muestran datos sin sesión (el informe para la familia, el link de un grupo, la baja de mails,
 * la invitación a una institución): token largo y al azar, guardado como hash, página que no se indexa ni filtra el
 * link por Referer, y respuesta igual para un token inválido, vencido o revocado. Guardia de fuente: lee el código.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = path.resolve(__dirname, '..')
const leer = (rel: string) => readFileSync(path.join(RAIZ, rel), 'utf8')

const PAGINAS_CON_LINK = [
  'app/(entrada)/informe/[token]/page.tsx',
  'app/(entrada)/avisos-mail/baja/page.tsx',
  'app/(app)/teacher/institucion/unirse/[token]/page.tsx',
  'app/(aula)/aula/[codigo]/page.tsx',
  'app/(publica)/preparar/page.tsx',
]

describe('LS293 · las páginas con un link que vale como llave', () => {
  it.each(PAGINAS_CON_LINK)('%s no se indexa', (rel) => {
    expect(leer(rel)).toMatch(/robots:\s*\{\s*index:\s*false/)
  })

  it.each(PAGINAS_CON_LINK.filter((r) => !r.includes('preparar')))('%s no manda el link por Referer', (rel) => {
    expect(leer(rel)).toMatch(/referrer:\s*'no-referrer'/)
  })

  it.each(PAGINAS_CON_LINK.filter((r) => /informe|aula|preparar/.test(r)))('%s se arma en cada pedido (nada cacheado)', (rel) => {
    expect(leer(rel)).toMatch(/dynamic = 'force-dynamic'/)
  })

  it('robots.txt también las deja afuera', () => {
    const robots = leer('app/robots.ts')
    for (const ruta of ['/informe/', '/aula/', '/preparar', '/teacher', '/api/']) expect(robots).toContain(`'${ruta}'`)
  })
})

describe('LS293 · el token del informe y de la invitación', () => {
  it('sale de 32 bytes al azar, se guarda como hash y la forma se valida antes de ir a la base', () => {
    const informe = leer('lib/informe-familia-server.ts')
    expect(informe).toMatch(/randomBytes\(32\)/)
    expect(informe).toMatch(/token_hash = \$\{hashDelToken\(token\)\}/)
    expect(informe).toMatch(/if \(!tokenConForma\(token\)\) return null/)
    expect(leer('lib/instituciones.ts')).toMatch(/randomBytes\(32\)/)
    expect(leer('lib/instituciones-server.ts')).toMatch(/token_hash = \$\{hashDelToken\(token\)\}/)
  })

  it('un informe inválido, vencido o revocado responde lo mismo (null), y se lee de la base en cada pedido', () => {
    const informe = leer('lib/informe-familia-server.ts')
    const lectura = informe.slice(informe.indexOf('export async function leerInformePublico'))
    expect(lectura).toMatch(/if \(!f \|\| !linkVigente\(/)
    expect(lectura.match(/return null/g)?.length).toBeGreaterThanOrEqual(3)
    expect(lectura).not.toMatch(/unstable_cache|cache\(/)
  })

  it('la invitación a la institución se gasta una sola vez, y vence', () => {
    const f = leer('lib/instituciones-server.ts')
    expect(f).toMatch(/usada_el IS NULL\s+AND vence_el > NOW\(\)/)
  })

  it('la página del informe muestra un nombre corto y nada de email', () => {
    expect(leer('lib/informe-familia.ts')).toMatch(/nombre: nombreCorto\(datos\.nombre\)/)
    expect(leer('app/(entrada)/informe/[token]/page.tsx')).not.toMatch(/\.email|teacher_name|docente\.nombre/)
  })
})
