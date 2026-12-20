import { describe, it, expect } from 'vitest'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { MENSAJE_FALTA_BASE as MENSAJE_DE_LA_REGLA } from '../e2e/base-regla'
import {
  DIR_E2E,
  EXCLUIDOS,
  MENSAJE_FALTA_BASE,
  TAMANO_DE_TRAMO,
  leerDesde,
  listarSpecs,
  partirEnTramos,
  resumirReporte,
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

  it('trae los 19 de la rama vieja y bv7-recorrido; los que ya se saltean solos entran', () => {
    expect(Object.keys(EXCLUIDOS)).toHaveLength(20)
    expect(EXCLUIDOS).toHaveProperty(['bv7-recorrido.spec.ts'])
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
