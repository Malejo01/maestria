import { describe, expect, it } from 'vitest'
import { anguloDeLaCampana, anguloDelDocente, tablaPorAngulo } from './embudo-angulos'
import type { DocenteConHitos, GastoCargado } from './embudo-hitos'

const docente = (id: string, utmContent: string | null | undefined, hitos: DocenteConHitos['hitos'] = {}): DocenteConHitos => ({
  id,
  registro: '2026-12-09T15:00:00Z',
  canal: 'meta',
  campana: null,
  utmContent,
  hitos,
})
const gasto = (campana: string, montoArs: number, semana = '2026-12-07'): GastoCargado => ({ semana, canal: 'meta', campana, montoArs })
const fila = (t: ReturnType<typeof tablaPorAngulo>, a: string) => t.filas.find((f) => f.angulo === a)!

describe('anguloDeLaCampana (BU3)', () => {
  it('reconoce el ángulo como palabra suelta del nombre de la campaña', () => {
    expect(anguloDeLaCampana('AD-A1-FALTA')).toBe('a1')
    expect(anguloDeLaCampana('PROFES_A2')).toBe('a2')
    expect(anguloDeLaCampana('a3')).toBe('a3')
    expect(anguloDeLaCampana('AD.A3.LUNES')).toBe('a3')
  })
  it('sin ángulo, con dos, o con algo pegado, no atribuye', () => {
    for (const c of ['', null, undefined, 'AD-PRUEBA', 'PROFES-2026-12', 'AD-A1-A2', 'AD-A12', 'AD-A4', 'AD-BA1', 'AD-A1X', 'AD-A1B']) {
      expect(anguloDeLaCampana(c as string), String(c)).toBeNull()
    }
    // el mismo ángulo repetido sigue siendo uno
    expect(anguloDeLaCampana('AD-A2-A2')).toBe('a2')
  })
})

describe('anguloDelDocente (BU3)', () => {
  it('sale del prefijo de utm_content', () => {
    expect(anguloDelDocente({ utmContent: 'a1-falta-feed45' })).toBe('a1')
    expect(anguloDelDocente({ utmContent: 'a3-lunes-story916' })).toBe('a3')
    expect(anguloDelDocente({ utmContent: 'banner-a1' })).toBeNull()
    expect(anguloDelDocente({ utmContent: null })).toBeNull()
    expect(anguloDelDocente({})).toBeNull()
  })
})

describe('tablaPorAngulo (BU3)', () => {
  const docentes = [
    docente('1', 'a1-falta-feed45', { activado: '2026-12-10', primer_pago: '2026-12-12' }),
    docente('2', 'a1-falta-story916'),
    docente('3', 'a2-revisas-feed45', { activado: '2026-12-11' }),
    docente('4', 'a2-revisas-feed45'),
    docente('5', 'a2-revisas-story916'),
    docente('6', undefined),
    docente('7', 'otro-anuncio'),
  ]

  it('cuenta registros, activados y pagos por ángulo, y deja «sin ángulo» aparte', () => {
    const t = tablaPorAngulo(docentes)
    expect(t.filas.map((f) => f.angulo)).toEqual(['a1', 'a2', 'a3', 'sin-angulo'])
    expect(fila(t, 'a1')).toMatchObject({ registros: 2, activados: 1, pagos: 1 })
    expect(fila(t, 'a2')).toMatchObject({ registros: 3, activados: 1, pagos: 0 })
    expect(fila(t, 'a3')).toMatchObject({ registros: 0, activados: 0, pagos: 0 })
    expect(fila(t, 'sin-angulo')).toMatchObject({ registros: 2 })
    expect(t.hayAngulos).toBe(true)
  })

  it('sin gasto que nombre el ángulo: costos en null, no se inventa un reparto, y se avisa', () => {
    const t = tablaPorAngulo(docentes, [gasto('AD-PRUEBA', 90000), gasto('', 30000)])
    for (const a of ['a1', 'a2', 'a3', 'sin-angulo']) {
      expect(fila(t, a)).toMatchObject({ gasto: null, costoPorRegistro: null, costoPorActivado: null, costoPorPago: null })
    }
    expect(t.algunGastoDistingue).toBe(false)
    expect(t.gastoSinAtribuir).toBe(120000)
  })

  it('con campañas que nombran el ángulo, calcula el costo de cada uno', () => {
    const t = tablaPorAngulo(docentes, [gasto('AD-A1-FALTA', 20000), gasto('AD-A1-FALTA', 10000, '2026-12-14'), gasto('AD-A2-REVISAS', 30000)])
    expect(fila(t, 'a1')).toMatchObject({ gasto: 30000, costoPorRegistro: 15000, costoPorActivado: 30000, costoPorPago: 30000 })
    expect(fila(t, 'a2')).toMatchObject({ gasto: 30000, costoPorRegistro: 10000, costoPorActivado: 30000, costoPorPago: null })
    expect(fila(t, 'a3')).toMatchObject({ gasto: null, costoPorRegistro: null })
    expect(t.algunGastoDistingue).toBe(true)
    expect(t.gastoSinAtribuir).toBeNull()
  })

  it('una campaña que junta dos ángulos no se reparte: va a «sin atribuir»', () => {
    const t = tablaPorAngulo(docentes, [gasto('AD-A1-A2', 50000), gasto('AD-A3-LUNES', 8000)])
    expect(fila(t, 'a1').gasto).toBeNull()
    expect(fila(t, 'a2').gasto).toBeNull()
    expect(fila(t, 'a3')).toMatchObject({ gasto: 8000, costoPorRegistro: null })
    expect(t.gastoSinAtribuir).toBe(50000)
  })

  it('gasto en un ángulo sin registros: queda el gasto, el costo en null (no divide por cero)', () => {
    const t = tablaPorAngulo([], [gasto('AD-A3-LUNES', 8000)])
    expect(fila(t, 'a3')).toMatchObject({ gasto: 8000, costoPorRegistro: null, costoPorPago: null })
    expect(t.hayAngulos).toBe(false)
  })

  it('«sin ángulo» nunca lleva gasto', () => {
    expect(fila(tablaPorAngulo(docentes, [gasto('AD-A1-FALTA', 1)]), 'sin-angulo').gasto).toBeNull()
  })

  it('sin docentes ni gasto: cuatro filas en cero', () => {
    const t = tablaPorAngulo([])
    expect(t.filas).toHaveLength(4)
    expect(t.filas.every((f) => f.registros === 0 && f.gasto === null)).toBe(true)
    expect(t.hayAngulos).toBe(false)
    expect(t.gastoSinAtribuir).toBeNull()
  })
})
