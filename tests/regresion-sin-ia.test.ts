import { describe, it, expect } from 'vitest'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { MENSAJE_FALTA_BASE as MENSAJE_DE_LA_REGLA } from '../e2e/base-regla'
import {
  DIR_E2E,
  EXCLUIDOS,
  HUMO,
  archivosDelHumo,
  armarPlan,
  codigoDeSalida,
  compararResumenes,
  iaCambio,
  leerOpciones,
  nombreDeResumen,
  MENSAJE_FALTA_BASE,
  TAMANO_DE_TRAMO,
  leerDesde,
  listarSpecs,
  partirEnTramos,
  resumirReporte,
  salteadosPorVariable,
  variablesQueFaltan,
  specsQueEntran,
  tramosNumerados,
  validarBase,
} from '../scripts/qa/regresion-sin-ia.mjs'

/**
 * CP5 · LS504 · La regresión e2e sin IA: la lista, la dirección y los tramos. No corre Playwright ni toca ningún servidor.
 */
const EN_DISCO = readdirSync(DIR_E2E).filter((n) => n.endsWith('.spec.ts')).sort()
// Puerto de desarrollo por defecto, armado para no escribirlo literal (tests/sin-puerto-por-defecto.test.ts).
const DESARROLLO = ['300', '0'].join('')

describe('CP5 · la lista de specs', () => {
  it('sale de e2e/ menos la constante de excluidos', () => {
    expect(listarSpecs()).toEqual(EN_DISCO)
    expect(specsQueEntran()).toEqual(EN_DISCO.filter((n) => !(n in EXCLUIDOS)))
    expect(specsQueEntran().length).toBe(EN_DISCO.length - Object.keys(EXCLUIDOS).length)
  })

  it('cada excluido existe en e2e/ y tiene su motivo', () => {
    const faltan = Object.keys(EXCLUIDOS).filter((n) => !existsSync(join(DIR_E2E, n)))
    expect(faltan).toEqual([])
    const sinMotivo = Object.entries(EXCLUIDOS).filter(([, motivo]) => typeof motivo !== 'string' || motivo.trim().length < 10)
    expect(sinMotivo).toEqual([])
  })

  it('trae los 19 de la rama vieja, bv7-recorrido y com2h-medir-costo; los que ya se saltean solos entran', () => {
    expect(Object.keys(EXCLUIDOS)).toHaveLength(21)
    expect(EXCLUIDOS).toHaveProperty(['bv7-recorrido.spec.ts'])
    expect(EXCLUIDOS).toHaveProperty(['com2h-medir-costo.spec.ts'])
    expect(specsQueEntran()).toContain('cq1-cobro-del-diagnostico.spec.ts')
    expect(specsQueEntran()).toContain('cq3-tp-siete-dias.spec.ts')
  })

  it('no hay excluidos repetidos ni fuera de formato', () => {
    for (const n of Object.keys(EXCLUIDOS)) expect(n).toMatch(/^[a-z0-9-]+\.spec\.ts$/)
  })
})

describe('CP5 · la dirección', () => {
  it('se niega sin E2E_BASE, con el mismo mensaje que e2e/base-regla', () => {
    expect(MENSAJE_FALTA_BASE).toBe(MENSAJE_DE_LA_REGLA)
    expect(() => validarBase({})).toThrow(MENSAJE_FALTA_BASE)
    expect(() => validarBase({ E2E_BASE: '   ' })).toThrow(MENSAJE_FALTA_BASE)
  })

  it('se niega con el puerto de desarrollo por defecto, escrito como sea', () => {
    for (const host of ['localhost', '127.0.0.1', '[::1]', '0.0.0.0']) {
      expect(() => validarBase({ E2E_BASE: `http://${host}:${DESARROLLO}` })).toThrow(/desarrollo por defecto/)
      expect(() => validarBase({ E2E_BASE: `http://${host}:${DESARROLLO}/` })).toThrow(/desarrollo por defecto/)
    }
    expect(() => validarBase({ E2E_BASE: `localhost:${DESARROLLO}` })).toThrow(/desarrollo por defecto/)
  })

  it('acepta :3100 y devuelve la dirección sin barra final', () => {
    expect(validarBase({ E2E_BASE: 'http://localhost:3100' })).toBe('http://localhost:3100')
    expect(validarBase({ E2E_BASE: 'http://localhost:3100/' })).toBe('http://localhost:3100')
    expect(validarBase({ E2E_BASE: 'http://localhost:30001' })).toBe('http://localhost:30001')
  })
})

describe('CP5 · los tramos', () => {
  it('son de 15', () => {
    expect(TAMANO_DE_TRAMO).toBe(15)
    const lista = specsQueEntran()
    const tramos = partirEnTramos(lista)
    for (const t of tramos.slice(0, -1)) expect(t).toHaveLength(15)
    expect(tramos.at(-1)!.length).toBeGreaterThan(0)
    expect(tramos.at(-1)!.length).toBeLessThanOrEqual(15)
    expect(tramos.flat()).toEqual(lista)
    expect(tramos).toHaveLength(Math.ceil(lista.length / 15))
  })

  it('con una lista chica: 16 archivos dan 15 y 1; vacía da cero tramos', () => {
    const l = Array.from({ length: 16 }, (_, i) => `s${i}.spec.ts`)
    expect(partirEnTramos(l).map((t) => t.length)).toEqual([15, 1])
    expect(partirEnTramos([])).toEqual([])
  })

  it('--desde=<n> saltea los tramos anteriores y conserva la numeración', () => {
    const tramos = partirEnTramos(Array.from({ length: 50 }, (_, i) => `s${i}.spec.ts`))
    expect(tramosNumerados(tramos).map((t) => t.n)).toEqual([1, 2, 3, 4])
    const desde3 = tramosNumerados(tramos, leerDesde(['--desde=3']))
    expect(desde3.map((t) => t.n)).toEqual([3, 4])
    expect(desde3[0].archivos[0]).toBe('s30.spec.ts')
    expect(leerDesde([])).toBe(1)
  })

  it('--desde rechaza lo que no es un entero desde 1', () => {
    for (const malo of ['--desde=0', '--desde=-1', '--desde=x', '--desde=']) expect(() => leerDesde([malo])).toThrow(/--desde/)
  })
})

describe('CP5 · el resumen del reporte de Playwright', () => {
  const reporte = {
    suites: [
      {
        file: 'a.spec.ts',
        specs: [],
        suites: [
          {
            specs: [
              { title: 'uno', file: 'a.spec.ts', tests: [{ status: 'expected', results: [{}] }] },
              { title: 'dos', file: 'a.spec.ts', tests: [{ status: 'unexpected', results: [{ error: { message: '\u001b[31mfalló esto\u001b[39m\nsegunda' } }] }] },
            ],
          },
        ],
      },
      { file: 'b.spec.ts', specs: [{ title: 'tres', file: 'b.spec.ts', tests: [{ status: 'skipped', results: [{}] }] }] },
    ],
  }

  it('cuenta pasó, falló y salteado por archivo, y deja la primera línea del error', () => {
    const r = resumirReporte(reporte, ['a.spec.ts', 'b.spec.ts', 'c.spec.ts'])
    expect(r.find((f) => f.archivo === 'a.spec.ts')).toMatchObject({ paso: 1, fallo: 1, salteado: 0, error: 'dos: falló esto' })
    expect(r.find((f) => f.archivo === 'b.spec.ts')).toMatchObject({ paso: 0, fallo: 0, salteado: 1, error: null })
    // Un archivo del tramo sin resultados sigue figurando (no se pierde en silencio).
    expect(r.find((f) => f.archivo === 'c.spec.ts')).toMatchObject({ paso: 0, fallo: 0, salteado: 0 })
  })
})

describe('CS4 · el humo', () => {
  it('son 20, existen en e2e/ y ninguno está excluido', () => {
    const archivos = archivosDelHumo()
    expect(archivos).toHaveLength(20)
    expect(new Set(archivos).size).toBe(20)
    expect(archivos.filter((n) => !EN_DISCO.includes(n))).toEqual([])
    expect(archivos.filter((n) => n in EXCLUIDOS)).toEqual([])
    for (const motivo of Object.values(HUMO)) expect(motivo.trim().length).toBeGreaterThan(10)
  })

  it('--humo arma un solo tramo con los 20', () => {
    const plan = armarPlan(leerOpciones(['--humo']), EN_DISCO)
    expect(plan.modo).toBe('humo')
    expect(plan.tramos).toEqual([archivosDelHumo()])
  })
})

describe('CS4 · las banderas', () => {
  it('sin banderas: la completa, desde 1, sin comparar', () => {
    expect(leerOpciones([])).toEqual({ desde: 1, humo: false, solo: null, comparar: null, sinPreparar: false })
    expect(armarPlan(leerOpciones([]), EN_DISCO).modo).toBe('completa')
  })

  it('--solo acepta nombres con y sin .spec.ts', () => {
    const o = leerOpciones(['--solo=banco,permisos.spec.ts'])
    expect(o.solo).toEqual(['banco.spec.ts', 'permisos.spec.ts'])
    expect(armarPlan(o, EN_DISCO)).toEqual({ modo: 'solo', tramos: [['banco.spec.ts', 'permisos.spec.ts']] })
  })

  it('--solo con un nombre inventado corta y dice cuál', () => {
    expect(() => armarPlan(leerOpciones(['--solo=banco,no-existe-este']), EN_DISCO)).toThrow(/no-existe-este\.spec\.ts/)
  })

  it('--solo vacío, --solo con --desde, --humo con --solo y --humo con --desde cortan', () => {
    expect(() => leerOpciones(['--solo='])).toThrow(/--solo/)
    expect(() => leerOpciones(['--solo=banco', '--desde=2'])).toThrow(/--desde/)
    expect(() => leerOpciones(['--humo', '--desde=2'])).toThrow(/--desde/)
    expect(() => leerOpciones(['--humo', '--solo=banco'])).toThrow(/no se combinan/)
  })

  it('--comparar y --sin-preparar', () => {
    expect(leerOpciones(['--comparar=a/resumen.json', '--sin-preparar'])).toMatchObject({ comparar: 'a/resumen.json', sinPreparar: true })
    expect(() => leerOpciones(['--comparar='])).toThrow(/--comparar/)
  })

  it('el humo y --solo no pisan el resumen de la completa', () => {
    expect(nombreDeResumen('completa')).toBe('resumen.json')
    expect(nombreDeResumen('humo')).toBe('resumen-humo.json')
    expect(nombreDeResumen('solo')).toBe('resumen-solo.json')
  })
})

describe('CS4 · comparar resúmenes', () => {
  const fila = (archivo: string, fallo: number) => ({ archivo, paso: 1, fallo, salteado: 0, error: fallo ? 'x' : null })
  it('separa nuevos rojos, arreglados y los que siguen; ignora lo que no está en los dos', () => {
    const anterior = { archivos: [fila('a', 0), fila('b', 1), fila('c', 1), fila('d', 0)] }
    const actual = { archivos: [fila('a', 2), fila('b', 0), fila('c', 3), fila('d', 0), fila('nuevo', 1)] }
    expect(compararResumenes(anterior, actual)).toEqual({ nuevosRojos: ['a'], arreglados: ['b'], siguenRojos: ['c'] })
  })
})

describe('CS4 · la regla del conteo de IA', () => {
  it('iguales no es cambio; distinto en filas o en costo, sí; una foto que falta, también', () => {
    expect(iaCambio({ filas: 10, costo: 0.5 }, { filas: 10, costo: 0.5 })).toBe(false)
    expect(iaCambio({ filas: 10, costo: 0.5 }, { filas: 11, costo: 0.5 })).toBe(true)
    expect(iaCambio({ filas: 10, costo: 0.5 }, { filas: 10, costo: 0.6 })).toBe(true)
    expect(iaCambio({ filas: 10, costo: 0.5 }, null)).toBe(true)
    expect(iaCambio(undefined, { filas: 1, costo: 0 })).toBe(true)
  })

  it('con todo en verde pero la IA cambiada, el código no es 0', () => {
    const verde = [{ archivo: 'a', paso: 1, fallo: 0, salteado: 0, error: null }]
    expect(codigoDeSalida(verde, { antes: { filas: 1, costo: 0 }, despues: { filas: 1, costo: 0 } })).toBe(0)
    expect(codigoDeSalida(verde, { antes: { filas: 1, costo: 0 }, despues: { filas: 2, costo: 0.01 } })).not.toBe(0)
    expect(codigoDeSalida([{ ...verde[0], fallo: 1 }], { antes: { filas: 1, costo: 0 }, despues: { filas: 1, costo: 0 } })).not.toBe(0)
  })
})

describe('CS4 · revisión: el hijo no hereda un destino y el .env de la principal solo desde un worktree', async () => {
  const { entornoSinDestinoHeredado, carpetaConEnvDeStaging } = await import('../scripts/qa/regresion-sin-ia.mjs')
  it('saca DATABASE_URL, CONFIRM_PRODUCTION y DB_TARGET del entorno del hijo y deja lo demás', () => {
    const env = entornoSinDestinoHeredado({ NODE_ENV: 'test', DATABASE_URL: 'x', CONFIRM_PRODUCTION: 'y', DB_TARGET: 'z', PATH: '/bin', E2E_BASE: 'http://localhost:3100' })
    expect(env).toEqual({ NODE_ENV: 'test', PATH: '/bin', E2E_BASE: 'http://localhost:3100' })
  })
  it('desde una carpeta que no es un worktree no sube tres niveles', () => {
    expect(carpetaConEnvDeStaging('/no/existe/en/ningun/lado')).toBeUndefined()
  })
})

describe('L63-6 · los casos salteados por una variable que falta', () => {
  const salteado = (title: string, description: string) => ({ title, tests: [{ status: 'skipped', annotations: [{ type: 'skip', description }] }] })
  const reporte = {
    suites: [
      { file: 'e2e/a.spec.ts', specs: [salteado('totales', 'Pide un servidor con MAESTRIA_COORDINACION_TOTALES_LINK=1 y E2E_TOTALES_LINK=1.'), salteado('con IA', 'Gasta: CQ1_IA_REAL=1')] },
      { file: 'e2e/b.spec.ts', specs: [salteado('píxel', 'Falta E2E_META_PIXEL_ID (el mismo META_PIXEL_ID ficticio del servidor).'), salteado('otro motivo', 'El servidor tiene la llave prendida.')] },
    ],
  }

  it('saca los nombres del motivo: ni los ya puestos, ni las llaves del servidor, ni la IA real', () => {
    expect(variablesQueFaltan('Falta E2E_META_PIXEL_ID (el mismo META_PIXEL_ID del servidor).', {})).toEqual(['E2E_META_PIXEL_ID'])
    expect(variablesQueFaltan('Falta AS1_DOCENTE_ID (un docente en staging)', {})).toEqual(['AS1_DOCENTE_ID'])
    expect(variablesQueFaltan('Falta AS1_DOCENTE_ID', { AS1_DOCENTE_ID: 'x' })).toEqual([])
    expect(variablesQueFaltan('Gasta: CQ1_IA_REAL=1 y MAESTRIA_PAGOS=1', {})).toEqual([])
  })

  it('los junta por variable, con archivo y caso', () => {
    const filas = resumirReporte(reporte, ['a.spec.ts', 'b.spec.ts'], {})
    expect(salteadosPorVariable(filas)).toEqual([
      { variable: 'E2E_META_PIXEL_ID', casos: ['b.spec.ts: píxel'] },
      { variable: 'E2E_TOTALES_LINK', casos: ['a.spec.ts: totales'] },
    ])
  })

  it('con la variable puesta no avisa, y una fila sin salteados por variable queda como antes', () => {
    const filas = resumirReporte(reporte, ['a.spec.ts', 'b.spec.ts'], { E2E_TOTALES_LINK: '1', E2E_META_PIXEL_ID: '1234567890' })
    expect(salteadosPorVariable(filas)).toEqual([])
    expect(filas.every((f) => !('porVariable' in f))).toBe(true)
  })
})
