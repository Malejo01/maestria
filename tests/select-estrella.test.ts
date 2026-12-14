/**
 * LS343 · Un `SELECT *` / `x.*` / `RETURNING *` trae columnas que nadie pidió (correos, tokens, quién lo cargó). Los que quedan
 * están acá, cada uno con por qué no llega al cliente. Uno nuevo rompe el test: pedí las columnas, o anotalo con su motivo.
 * Una anotación que ya no tiene la estrella también rompe (la lista no junta archivos viejos).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = path.resolve(__dirname, '..')
const ESTRELLA = /(?:select|returning)[ \t]+(?:\w+\.)?\*|,[ \t]*\w+\.\*[ \t]*(?:,|from)|select[ \t]+\*[ \t]*,/i

const PERMITIDOS: Record<string, string> = {
  'lib/codigos-descuento-server.ts': 'c.*: pasa por codigoDesdeFila, que arma el objeto campo por campo; sin correos ni tokens',
  'lib/diagnostico-server.ts': 'fichas_alumno: solo se leen temas y materia vía fichaDesdeFila; no sale de lib/',
  'lib/fichas-server.ts': 'fichas_alumno: todo pasa por fichaDesdeFila (explícito); la estrella cubre columnas de migraciones que pueden faltar',
  'lib/reportes-server.ts': 'CTE interna: el SELECT de afuera nombra cada columna; el correo del reporte sale solo en el admin',
  'app/(entrada)/sign-in/dev/page.tsx': 'CTE interna: el SELECT de afuera nombra id, name, role y conteos; solo existe en staging',
}

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const r = path.join(dir, n)
    if (statSync(r).isDirectory()) return n === 'node_modules' || n === '.next' ? [] : archivos(r)
    return /\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n) ? [r] : []
  })
}

const CON_ESTRELLA = ['lib', 'app', 'components']
  .flatMap((c) => archivos(path.join(RAIZ, c)))
  .map((r) => path.relative(RAIZ, r).split(path.sep).join('/'))
  .filter((rel) => ESTRELLA.test(readFileSync(path.join(RAIZ, rel), 'utf8')))

describe('LS343 · columnas explícitas hacia el cliente', () => {
  it('ningún archivo nuevo usa SELECT * o RETURNING *', () => {
    expect(CON_ESTRELLA.filter((rel) => !(rel in PERMITIDOS))).toEqual([])
  })
  it('cada anotación sigue teniendo su estrella', () => {
    expect(Object.keys(PERMITIDOS).filter((rel) => !CON_ESTRELLA.includes(rel))).toEqual([])
  })
})
