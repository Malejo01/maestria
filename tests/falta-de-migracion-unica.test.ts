/**
 * LS332 · «Falta la migración» se pregunta en un solo lugar: `esFaltaDeMigracion` (lib/valvula-de-migracion.ts, 42P01 o 42703).
 * Un código suelto de tabla o columna inexistente en lib/ o app/ rompe este test: usá el helper. Si de verdad mirás UN solo
 * código (por ejemplo, solo la columna, porque la tabla sí tiene que existir), anotá el archivo acá con el motivo.
 * Una excepción que ya no tiene el literal también rompe el test: la lista no se llena de archivos viejos.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = path.resolve(__dirname, '..')
const CARPETAS = ['lib', 'app', 'components']
const LITERAL = /['"]42(?:P01|703)['"]/

const HELPER = 'lib/valvula-de-migracion.ts'

/** Archivo -> por qué mira un solo código. Comportamiento anterior a LS332, sin cambiar. */
const EXCEPCIONES: Record<string, string> = {
  'app/admin/planes/page.tsx': 'solo 42703: columna de la 037 (la tabla existe)',
  'app/api/quiz/history/route.ts': 'solo 42703: columna opcional de la consulta',
  'app/api/student/assignments/[id]/route.ts': 'solo 42703: columna opcional de la consulta',
  'app/api/teacher/quizzes/[id]/route.ts': 'solo 42703: la columna `variante` (062) al copiar el cuestionario',
  'lib/a-reforzar-server.ts': 'solo 42703: resolved_at/resolved_by (031)',
  'lib/ai-usage.ts': 'solo 42703: columnas de la 049',
  'lib/alumnos-docente-server.ts': 'solo 42703: esColumnaInexistente',
  'lib/avisos/lectura-server.ts': 'faltaLaTabla mira solo 42P01 (035: la tabla)',
  'lib/codigos-descuento-server.ts': 'solo 42P01: la tabla de la 038',
  'lib/embudo-mails-server.ts': 'solo 42P01: la tabla',
  'lib/hitos-server.ts': 'solo 42703: la 067 reintenta sin la columna',
  'lib/mail-practico-server.ts': 'solo 42P01: la tabla',
  'lib/mails-bienvenida-server.ts': 'solo 42P01: la tabla',
  'lib/mails-seguimiento-server.ts': 'una consulta mira solo 42703 (columna)',
  'lib/modalidad-server.ts': 'solo 42703: columna de modalidad',
  'lib/opiniones-server.ts': 'solo 42P01: la tabla de la 072',
  'lib/pagos-server.ts': 'solo 42P01: la tabla',
  'lib/planes-server.ts': 'solo 42703: columnas de la 026 y la 037',
  'lib/programas-compartidos-server.ts': 'solo 42P01: la tabla de la 071',
  'lib/racha-server.ts': 'solo 42P01: la tabla de la 032',
  'lib/valoraciones-server.ts': 'solo 42P01: la tabla de la 033',
}

function archivos(dir: string): string[] {
  const salida: string[] = []
  for (const nombre of readdirSync(dir)) {
    const ruta = path.join(dir, nombre)
    if (statSync(ruta).isDirectory()) {
      if (nombre === 'node_modules' || nombre === '.next') continue
      salida.push(...archivos(ruta))
    } else if (/\.(ts|tsx)$/.test(nombre) && !/\.test\.(ts|tsx)$/.test(nombre)) {
      salida.push(ruta)
    }
  }
  return salida
}

const CON_LITERAL = CARPETAS.flatMap((c) => archivos(path.join(RAIZ, c)))
  .map((ruta) => path.relative(RAIZ, ruta).split(path.sep).join('/'))
  .filter((rel) => LITERAL.test(readFileSync(path.join(RAIZ, rel), 'utf8')))

describe('LS332 · una sola pregunta por «falta la migración»', () => {
  it('ningún archivo compara 42P01 o 42703 a mano fuera del helper y de la lista de excepciones', () => {
    const sueltos = CON_LITERAL.filter((rel) => rel !== HELPER && !(rel in EXCEPCIONES))
    expect(sueltos).toEqual([])
  })

  it('cada excepción sigue teniendo el literal (si ya no, se saca de la lista)', () => {
    const viejas = Object.keys(EXCEPCIONES).filter((rel) => !CON_LITERAL.includes(rel))
    expect(viejas).toEqual([])
  })

  it('el helper existe y es el que tiene los dos códigos', () => {
    expect(CON_LITERAL).toContain(HELPER)
  })
})
