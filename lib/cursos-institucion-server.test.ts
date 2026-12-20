import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, capturar } = vi.hoisted(() => ({ sqlMock: vi.fn(), capturar: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: capturar }))

import { cursosDisponibles, estadoDeLa076, NoSePudoComprobarLa076, olvidarLa076, tieneLa076, tieneLa076ParaLeer } from './cursos-institucion-server'
import { olvidarLa066 } from './instituciones-server'
import { olvidarLa074 } from './portal-institucion-server'
import { olvidarAvisosDeValvulas } from './valvula-de-migracion'

const LLAVES = { MAESTRIA_INSTITUCIONES_CURSOS: '1', MAESTRIA_INSTITUCIONES: '1' }
const texto = (n: number) => (sqlMock.mock.calls[n][0] as TemplateStringsArray).join('?')

/** La base contesta según lo que se le pregunta: 066 (to_regclass instituciones), 074 (columna institucion_id), 076. */
function base({ la066, la074, la076 }: { la066: boolean; la074: boolean; la076: boolean }) {
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const t = partes.join('?')
    if (t.includes("to_regclass('instituciones')")) return [{ tabla: la066 ? 'instituciones' : null }]
    if (t.includes("column_name = 'institucion_id'")) return la074 ? [{ hay: 1 }] : []
    if (t.includes("to_regclass('cursos_institucion')")) return [{ tabla: la076 ? 'cursos_institucion' : null, columna: la076 ? 1 : null }]
    return []
  })
}

beforeEach(() => {
  sqlMock.mockReset()
  capturar.mockReset()
  olvidarLa076()
  olvidarLa066()
  olvidarLa074()
  olvidarAvisosDeValvulas()
})

describe('BZ1 · tieneLa076', () => {
  it('pregunta por la tabla y por la columna curso_id', async () => {
    base({ la066: true, la074: true, la076: true })
    expect(await tieneLa076()).toBe(true)
    expect(texto(0)).toContain("to_regclass('cursos_institucion')")
    expect(texto(0)).toContain("column_name = 'curso_id'")
    expect(texto(0)).toContain('table_schema = current_schema()')
  })
  it('falta la tabla o falta la columna: no', async () => {
    sqlMock.mockResolvedValueOnce([{ tabla: null, columna: 1 }])
    expect(await tieneLa076()).toBe(false)
    olvidarLa076()
    sqlMock.mockResolvedValueOnce([{ tabla: 'cursos_institucion', columna: null }])
    expect(await tieneLa076()).toBe(false)
  })
  it('recuerda el sí para siempre', async () => {
    sqlMock.mockResolvedValueOnce([{ tabla: 'cursos_institucion', columna: 1 }])
    expect(await tieneLa076()).toBe(true)
    expect(await tieneLa076()).toBe(true)
    expect(sqlMock).toHaveBeenCalledTimes(1)
  })
  it('recuerda el no unos 5 minutos', async () => {
    sqlMock.mockResolvedValue([{ tabla: null, columna: null }])
    const t0 = 1_000_000
    expect(await tieneLa076(t0)).toBe(false)
    expect(await tieneLa076(t0 + 60_000)).toBe(false)
    expect(sqlMock).toHaveBeenCalledTimes(1)
    expect(await tieneLa076(t0 + 6 * 60_000)).toBe(false)
    expect(sqlMock).toHaveBeenCalledTimes(2)
  })
  it('si la base falla: error (no «no»), sin recordarlo más de 10 s, y avisa', async () => {
    sqlMock.mockRejectedValueOnce(Object.assign(new Error('red'), { code: '08006' }))
    const t0 = 2_000_000
    expect(await estadoDeLa076(t0)).toBe('error')
    expect(capturar).toHaveBeenCalledTimes(1)
    sqlMock.mockResolvedValueOnce([{ tabla: 'cursos_institucion', columna: 1 }])
    expect(await tieneLa076(t0 + 11_000)).toBe(true)
  })
})

describe('BZ1 · cursosDisponibles', () => {
  it('con todo: sí', async () => {
    base({ la066: true, la074: true, la076: true })
    expect(await cursosDisponibles(LLAVES)).toBe(true)
  })
  it('sin la variable de cursos o sin la de instituciones, ni consulta', async () => {
    base({ la066: true, la074: true, la076: true })
    expect(await cursosDisponibles({ MAESTRIA_INSTITUCIONES: '1' })).toBe(false)
    expect(await cursosDisponibles({ MAESTRIA_INSTITUCIONES_CURSOS: '1' })).toBe(false)
    expect(sqlMock).not.toHaveBeenCalled()
  })
  it.each([
    ['la 066', { la066: false, la074: true, la076: true }],
    ['la 074', { la066: true, la074: false, la076: true }],
    ['la 076', { la066: true, la074: true, la076: false }],
  ])('sin %s: no', async (_n, estado) => {
    base(estado)
    expect(await cursosDisponibles(LLAVES)).toBe(false)
  })
})

describe('BZ1 · A1 · tres resultados: sí, no comprobado y error', () => {
  const caida = () => sqlMock.mockRejectedValue(Object.assign(new Error('red'), { code: '08006' }))
  it('ante un error, escribir LANZA y leer filtra como si la 076 existiera', async () => {
    caida()
    await expect(tieneLa076(1_000)).rejects.toBeInstanceOf(NoSePudoComprobarLa076)
    expect(await tieneLa076ParaLeer(2_000)).toBe(true)
  })
  it('el «no» comprobado: ni escribe con guarda ni filtra al leer', async () => {
    sqlMock.mockResolvedValue([{ tabla: null, columna: null }])
    expect(await estadoDeLa076(1_000)).toBe('no')
    expect(await tieneLa076(1_000)).toBe(false)
    expect(await tieneLa076ParaLeer(1_000)).toBe(false)
  })
  it('el error no se recuerda como «no»: pasados 10 s, vuelve a preguntar y puede dar sí', async () => {
    caida()
    expect(await estadoDeLa076(1_000)).toBe('error')
    sqlMock.mockReset()
    sqlMock.mockResolvedValue([{ tabla: 'cursos_institucion', columna: 1 }])
    expect(await estadoDeLa076(20_000)).toBe('si')
  })
  it('cursosDisponibles ante un error de la 076: no disponible (404), sin lanzar', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      const t = partes.join('?')
      if (t.includes("to_regclass('instituciones')")) return [{ tabla: 'instituciones' }]
      if (t.includes("column_name = 'institucion_id'")) return [{ hay: 1 }]
      throw Object.assign(new Error('red'), { code: '08006' })
    })
    expect(await cursosDisponibles(LLAVES)).toBe(false)
  })
})
