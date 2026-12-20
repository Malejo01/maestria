import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock } = vi.hoisted(() => ({ sqlMock: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))

import { crearMateriaDelPrograma, materiaDelProgramaDe } from './materia-del-programa-server'
import type { ProgramaCompartido } from './programas-compartidos-server'

const PROGRAMA: ProgramaCompartido = {
  id: 7, slug: 'abcdefg', nombre: '  Didáctica General ', carrera: 'Profesorado de Primaria', anio: 2, nivel: 'Superior', estado: 'publicado',
  temario: [{ id: 'u-1', name: 'Unidad 1', topics: [{ id: 'u-1-t-1', name: 'Tema A' }, { id: 'u-1-t-2', name: 'Tema B' }] }],
  perfil: null, archivoNombre: null, creadoPor: 'a', creadoEl: '2026-12-11T10:00:00Z', actualizadoEl: '2026-12-11T10:00:00Z', version: '2026-12-11 10:00:00.123456+00', publicadoEl: '2026-12-11T10:00:00Z',
}
const texto = (n: number) => (sqlMock.mock.calls[n][0] as TemplateStringsArray).join('?')
const valores = (n: number) => sqlMock.mock.calls[n].slice(1)
const sinColumna = () => Object.assign(new Error('no existe'), { code: '42703' })

beforeEach(() => {
  sqlMock.mockReset()
})

describe('BR2 · crear la materia desde el programa', () => {
  it('copia el temario, enlaza el programa y no usa IA ni otra lectura', async () => {
    sqlMock.mockResolvedValueOnce([{ id: 91 }])
    const r = await crearMateriaDelPrograma('alu-1', PROGRAMA, { fechaExamen: '2027-03-01', compartir: false })
    expect(r).toEqual({ id: 91, creada: true })
    expect(sqlMock).toHaveBeenCalledTimes(1)
    expect(texto(0)).toMatch(/programa_compartido_id/)
    const v = valores(0)
    expect(v).toContain('Didáctica General')
    expect(v).toContain(7)
    expect(v).toContain('2027-03-01')
    const unidades = JSON.parse(v.find((x) => typeof x === 'string' && x.includes('Tema A') && x.startsWith('[')) as string)
    expect(unidades[0].topics.map((t: { name: string }) => t.name)).toEqual(['Tema A', 'Tema B'])
  })

  it('la casilla sin marcar guarda falso; marcada, la fecha del consentimiento', async () => {
    sqlMock.mockResolvedValue([{ id: 1 }])
    await crearMateriaDelPrograma('alu-1', PROGRAMA, { fechaExamen: null, compartir: false })
    await crearMateriaDelPrograma('alu-1', PROGRAMA, { fechaExamen: null, compartir: true })
    expect(valores(0)).toContain(false)
    expect(valores(1)).toContain(true)
    expect(texto(1)).toMatch(/CASE WHEN \? THEN NOW\(\) ELSE NULL END/)
    expect(valores(0)).toContain(null) // «todavía no sé»: sin fecha
  })

  it('no duplica: el INSERT lleva NOT EXISTS y, si no insertó, devuelve la que ya tenía', async () => {
    sqlMock.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: 55 }])
    const r = await crearMateriaDelPrograma('alu-1', PROGRAMA, { fechaExamen: null, compartir: true })
    expect(texto(0)).toMatch(/WHERE NOT EXISTS/)
    expect(r).toEqual({ id: 55, creada: false })
  })

  it('BR2b · la carrera de dos pestañas: el INSERT pierde contra el índice único (sin fila) y relee la que ganó', async () => {
    sqlMock.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: 77 }])
    const r = await crearMateriaDelPrograma('alu-1', PROGRAMA, { fechaExamen: null, compartir: false })
    expect(texto(0)).toMatch(/ON CONFLICT DO NOTHING\s+RETURNING id/)
    expect(texto(1)).toMatch(/programa_compartido_id = \?/)
    expect(sqlMock).toHaveBeenCalledTimes(2)
    expect(r).toEqual({ id: 77, creada: false })
  })

  it('BR2b · si no hay fila ni materia que releer, no inventa un id', async () => {
    sqlMock.mockResolvedValueOnce([]).mockResolvedValueOnce([])
    expect(await crearMateriaDelPrograma('alu-1', PROGRAMA, { fechaExamen: null, compartir: false })).toBeNull()
  })

  it('sin la 071 no lanza: null', async () => {
    sqlMock.mockImplementation(async () => {
      throw sinColumna()
    })
    expect(await crearMateriaDelPrograma('alu-1', PROGRAMA, { fechaExamen: null, compartir: false })).toBeNull()
    expect(await materiaDelProgramaDe('alu-1', 7)).toBeNull()
  })

  it('otro error sí sube', async () => {
    sqlMock.mockImplementation(async () => {
      throw new Error('caída')
    })
    await expect(crearMateriaDelPrograma('alu-1', PROGRAMA, { fechaExamen: null, compartir: false })).rejects.toThrow('caída')
  })
})

describe('BR2 · materiaDelProgramaDe', () => {
  it('busca solo entre las activas y personales de ese alumno', async () => {
    sqlMock.mockResolvedValueOnce([{ id: 12 }])
    expect(await materiaDelProgramaDe('alu-1', 7)).toBe(12)
    expect(texto(0)).toMatch(/personal = TRUE AND status = 'active' AND programa_compartido_id/)
    sqlMock.mockResolvedValueOnce([])
    expect(await materiaDelProgramaDe('alu-1', 7)).toBeNull()
  })
})

describe('CQ2 · crear con tope', () => {
  const transaccion = vi.fn()
  beforeEach(() => {
    transaccion.mockReset()
    ;(sqlMock as unknown as { transaction: unknown }).transaction = transaccion
  })
  // `tieneLa074` pregunta a la base una vez y recuerda el sí: la primera consulta de cada caso es esa.
  it('el candado va antes del INSERT condicionado, en una sola transacción, con el tope', async () => {
    sqlMock.mockResolvedValue([{ hay: 1 }])
    transaccion.mockResolvedValue([[{}], [{ id: 91 }]])
    const r = await crearMateriaDelPrograma('alu-1', PROGRAMA, { fechaExamen: null, compartir: false }, { conTope: 5 })
    expect(r).toEqual({ id: 91, creada: true })
    expect(transaccion).toHaveBeenCalledTimes(1)
    const [candado, insertar] = transaccion.mock.calls[0][0] as unknown[]
    expect(candado).toBeDefined()
    expect(insertar).toBeDefined()
  })
  it('si no entró, no la tenía y ya hay 5 que cuentan: devuelve tope', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => (partes.join('?').includes('COUNT(*)') ? [{ n: 5 }] : partes.join('?').includes('information_schema') ? [{ hay: 1 }] : []))
    transaccion.mockResolvedValue([[{}], []])
    expect(await crearMateriaDelPrograma('alu-1', PROGRAMA, { fechaExamen: null, compartir: false }, { conTope: 5 })).toBe('tope')
  })
})
