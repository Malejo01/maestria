/**
 * LS310 · Una ruta nueva de `app/api` no entra sin un test que la importe.
 *
 * Falla si algún `app/api/**\/route.ts` no lo importa ningún `*.test.ts(x)` (por ruta relativa, por `@/app/api/...` o
 * por `./route`, con `import`, `import()` o `require`; un `vi.mock` de la ruta no cuenta: eso no la prueba).
 *
 * SIN_TEST es la lista de lo que todavía no tiene, cada una con su motivo. SOLO SE ACHICA: si una de la lista ya tiene
 * test, este archivo falla y hay que sacarla. No se agrega una ruta nueva acá: se le escribe el test.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = path.resolve(__dirname, '..').replace(/\\/g, '/')

/** Las rutas que siguen sin test, con el motivo. LS302b (docente) las va sacando de acá. */
const PENDIENTE_LS302B = 'las rutas del docente: las cubre LS302b (rama ls/ls302b-rutas-docente); se saca de la lista cuando entre'
export const SIN_TEST: Record<string, string> = {
  'app/api/auth/[...nextauth]/route.ts': 'solo reexporta los handlers de NextAuth (`export const { GET, POST } = handlers`): no tiene lógica propia que probar',
  'app/api/teacher/programs/cleanup-temp/route.ts': 'borra archivos temporales vencidos con un secreto de cron; sin test a propósito (decisión del lead en LS308)',
  'app/api/teacher/alumnos/quitar-sin-respuestas/route.ts': PENDIENTE_LS302B,
  'app/api/teacher/avisos/route.ts': PENDIENTE_LS302B,
  'app/api/teacher/classrooms/[id]/members/[memberId]/route.ts': PENDIENTE_LS302B,
  'app/api/teacher/correcciones/route.ts': PENDIENTE_LS302B,
  'app/api/teacher/correcciones/[answerId]/sugerir/route.ts': PENDIENTE_LS302B,
  'app/api/teacher/diagnosticos/impreso/[quizId]/route.ts': PENDIENTE_LS302B,
  'app/api/teacher/diagnosticos/marcar-temas/route.ts': PENDIENTE_LS302B,
  'app/api/teacher/ejemplo/route.ts': PENDIENTE_LS302B,
  'app/api/teacher/ensayos/rubrica/route.ts': PENDIENTE_LS302B,
  'app/api/teacher/esta-semana/route.ts': PENDIENTE_LS302B,
  'app/api/teacher/evidencia/route.ts': PENDIENTE_LS302B,
  'app/api/teacher/fichas/route.ts': PENDIENTE_LS302B,
  'app/api/teacher/grupos/[id]/diagnosticos/route.ts': PENDIENTE_LS302B,
  'app/api/teacher/informes/[id]/route.ts': PENDIENTE_LS302B,
  'app/api/teacher/onboarding/grupo/route.ts': PENDIENTE_LS302B,
  'app/api/teacher/onboarding/route.ts': PENDIENTE_LS302B,
  'app/api/teacher/plan/route.ts': PENDIENTE_LS302B,
  'app/api/teacher/quizzes/[id]/impact/route.ts': PENDIENTE_LS302B,
  'app/api/teacher/referidos/route.ts': PENDIENTE_LS302B,
  'app/api/teacher/tour/route.ts': PENDIENTE_LS302B,
}

/** Las importaciones de un test: `from '…'`, `import('…')`, `require('…')`. Un `vi.mock('…')` no es una importación. */
function importaciones(fuente: string): string[] {
  return [...fuente.matchAll(/(?:\bfrom|\bimport\(|\brequire\()\s*['"]([^'"]+)['"]/g)].map((m) => m[1])
}

/** Qué rutas (relativas a la raíz, con `.ts`) importa un test que está en `archivo` (relativo a la raíz). */
export function rutasImportadas(archivo: string, fuente: string, raiz = RAIZ): Set<string> {
  const salida = new Set<string>()
  for (const spec of importaciones(fuente)) {
    let absoluta: string
    if (spec.startsWith('@/')) absoluta = path.posix.join(raiz, spec.slice(2))
    else if (spec.startsWith('.')) absoluta = path.posix.resolve(raiz, path.posix.dirname(archivo), spec)
    else continue
    absoluta = absoluta.replace(/\.ts$/, '')
    if (absoluta.endsWith('/route')) salida.add(`${path.posix.relative(raiz, absoluta)}.ts`)
  }
  return salida
}

/** De las rutas dadas, las que ningún test importa. */
export function rutasSinTest(rutas: string[], tests: { archivo: string; fuente: string }[], raiz = RAIZ): string[] {
  const cubiertas = new Set<string>()
  for (const t of tests) for (const r of rutasImportadas(t.archivo, t.fuente, raiz)) cubiertas.add(r)
  return rutas.filter((r) => !cubiertas.has(r))
}

function listar(dir: string, cumple: (nombre: string) => boolean, salida: string[] = []): string[] {
  for (const n of readdirSync(path.join(RAIZ, dir))) {
    if (n === 'node_modules' || n === '.next') continue
    const rel = `${dir}/${n}`
    if (statSync(path.join(RAIZ, rel)).isDirectory()) listar(rel, cumple, salida)
    else if (cumple(n)) salida.push(rel)
  }
  return salida
}

describe('LS310 · cada ruta de app/api tiene un test que la importa', () => {
  const rutas = listar('app/api', (n) => n === 'route.ts').sort()
  const tests = ['app', 'lib', 'components', 'tests', 'hooks']
    .filter((d) => { try { return statSync(path.join(RAIZ, d)).isDirectory() } catch { return false } })
    .flatMap((d) => listar(d, (n) => /\.test\.tsx?$/.test(n)))
    .map((archivo) => ({ archivo, fuente: readFileSync(path.join(RAIZ, archivo), 'utf8') }))
  const sin = rutasSinTest(rutas, tests)

  it('hay rutas y tests que mirar', () => {
    expect(rutas.length).toBeGreaterThan(100)
    expect(tests.length).toBeGreaterThan(500)
  })

  it('ninguna ruta sin test fuera de la lista de excepciones: una ruta nueva se entrega con su test', () => {
    const nuevas = sin.filter((r) => !(r in SIN_TEST))
    expect(nuevas, `Rutas sin ningún test que las importe (escribí uno, junto a la ruta: route.test.ts):\n${nuevas.join('\n')}`).toEqual([])
  })

  it('la lista de excepciones solo se achica: si una ya tiene test, hay que sacarla', () => {
    const conTest = Object.keys(SIN_TEST).filter((r) => rutas.includes(r) && !sin.includes(r))
    expect(conTest, `Estas rutas ya tienen test: sacalas de SIN_TEST:\n${conTest.join('\n')}`).toEqual([])
  })

  it('toda excepción es una ruta que existe y tiene motivo', () => {
    for (const [ruta, motivo] of Object.entries(SIN_TEST)) {
      expect(rutas, `${ruta} ya no existe: sacala de SIN_TEST`).toContain(ruta)
      expect(motivo.trim().length, ruta).toBeGreaterThan(10)
    }
  })
})

describe('LS310 · el detector, con una fuente sintética', () => {
  const R = '/repo'
  const ruta = 'app/api/x/y/route.ts'
  const otra = 'app/api/x/otra/route.ts'
  const sin = (archivo: string, fuente: string, rutas = [ruta]) => rutasSinTest(rutas, [{ archivo, fuente }], R)

  it('un test hermano que importa ./route la cubre', () => {
    expect(sin('app/api/x/y/route.test.ts', `import { GET } from './route'`)).toEqual([])
  })

  it('con extensión, en un test con otro nombre y con comillas dobles', () => {
    expect(sin('app/api/x/y/route.seguridad.test.ts', `import { GET } from "./route.ts"`)).toEqual([])
  })

  it('un test en otra carpeta que sube con ../ la cubre', () => {
    expect(sin('app/api/x/y/__tests__/a.test.ts', `import { POST } from '../route'`)).toEqual([])
    expect(sin('tests/a.test.ts', `import { POST } from '../app/api/x/y/route'`)).toEqual([])
  })

  it('por el alias @/app/api/...', () => {
    expect(sin('tests/a.test.ts', `import { POST } from '@/app/api/x/y/route'`)).toEqual([])
  })

  it('import dinámico y require', () => {
    expect(sin('tests/a.test.ts', `const { GET } = await import('@/app/api/x/y/route')`)).toEqual([])
    expect(sin('tests/a.test.ts', `const r = require('@/app/api/x/y/route')`)).toEqual([])
  })

  it('un ./route de otra carpeta no cubre ésta', () => {
    expect(sin('app/api/x/otra/route.test.ts', `import { GET } from './route'`)).toEqual([ruta])
  })

  it('un vi.mock de la ruta no es probarla', () => {
    expect(sin('tests/a.test.ts', `vi.mock('@/app/api/x/y/route', () => ({}))`)).toEqual([ruta])
  })

  it('un import de otra cosa llamada route (lib/route, un paquete) no cuenta', () => {
    expect(sin('app/api/x/y/a.test.ts', `import { x } from '@/lib/route'`)).toEqual([ruta])
    expect(sin('app/api/x/y/a.test.ts', `import { x } from 'route'`)).toEqual([ruta])
  })

  it('sin ningún test, la ruta queda sin test; con dos rutas, solo la no cubierta', () => {
    expect(rutasSinTest([ruta], [], R)).toEqual([ruta])
    expect(sin('app/api/x/y/route.test.ts', `import { GET } from './route'`, [ruta, otra])).toEqual([otra])
  })
})
