import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, tieneLa051, filas } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  tieneLa051: vi.fn(),
  filas: { lista: [] as unknown[] },
}))

vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/preparacion-server', async (importar) => ({
  ...(await importar<typeof import('@/lib/preparacion-server')>()),
  tieneLa051,
}))

import { FICHA_PREPARACION } from '@/lib/textos'
import { leerPreparacionDe, validarPreparacionDelPedido } from './fichas-server'

beforeEach(() => {
  vi.clearAllMocks()
  filas.lista = []
  sqlMock.mockImplementation(async () => filas.lista)
  tieneLa051.mockResolvedValue(true)
})

describe('validarPreparacionDelPedido (AE4)', () => {
  it('un pedido completo y válido', () => {
    expect(validarPreparacionDelPedido({ tipo: 'mesa', otro: '', fecha: '2026-12-12' })).toEqual({
      ok: true,
      preparacion: { tipo: 'mesa', otro: '', fecha: '2026-12-12' },
    })
  })

  it('vacío, null y vacíos por campo cuentan como «sin dato»', () => {
    const sinDato = { ok: true, preparacion: { tipo: null, otro: '', fecha: null } }
    expect(validarPreparacionDelPedido(null)).toEqual(sinDato)
    expect(validarPreparacionDelPedido(undefined)).toEqual(sinDato)
    expect(validarPreparacionDelPedido({})).toEqual(sinDato)
    expect(validarPreparacionDelPedido({ tipo: '', otro: '', fecha: '' })).toEqual(sinDato)
    expect(validarPreparacionDelPedido({ tipo: null, fecha: null })).toEqual(sinDato)
  })

  it('solo fecha, sin tipo, vale', () => {
    expect(validarPreparacionDelPedido({ tipo: null, fecha: '2026-12-12' })).toEqual({
      ok: true,
      preparacion: { tipo: null, otro: '', fecha: '2026-12-12' },
    })
  })

  it('tipo fuera de la lista: error en tipo, y no se descarta en silencio', () => {
    expect(validarPreparacionDelPedido({ tipo: 'examen_libre' })).toEqual({
      ok: false,
      errores: { tipo: FICHA_PREPARACION.errores.tipo },
    })
    expect(validarPreparacionDelPedido({ tipo: 5 })).toMatchObject({ ok: false, errores: { tipo: expect.any(String) } })
  })

  it('«otro» pide texto y no pasa de 60 caracteres', () => {
    expect(validarPreparacionDelPedido({ tipo: 'otro', otro: '   ' })).toEqual({
      ok: false,
      errores: { otro: FICHA_PREPARACION.errores.preparacionOtro },
    })
    expect(validarPreparacionDelPedido({ tipo: 'otro', otro: 'x'.repeat(61) })).toEqual({
      ok: false,
      errores: { otro: FICHA_PREPARACION.errores.otroLargo },
    })
    expect(validarPreparacionDelPedido({ tipo: 'otro', otro: ' Recuperatorio ' })).toEqual({
      ok: true,
      preparacion: { tipo: 'otro', otro: 'Recuperatorio', fecha: null },
    })
  })

  it('«otro» se descarta cuando el tipo es otro distinto', () => {
    expect(validarPreparacionDelPedido({ tipo: 'mesa', otro: 'sobra' })).toMatchObject({
      ok: true,
      preparacion: { tipo: 'mesa', otro: '' },
    })
  })

  it('fecha inválida: error en fecha', () => {
    for (const fecha of ['2026-02-30', '12/12/2026', 'mañana', 20261212]) {
      expect(validarPreparacionDelPedido({ tipo: 'mesa', fecha })).toEqual({
        ok: false,
        errores: { fecha: FICHA_PREPARACION.errores.fecha },
      })
    }
  })

  it('fecha fuera de rango (2099, 2020): error en fecha con fechaFueraDeRango; una cercana vale', () => {
    for (const fecha of ['2099-01-01', '2020-01-01']) {
      expect(validarPreparacionDelPedido({ tipo: 'mesa', fecha })).toEqual({
        ok: false,
        errores: { fecha: FICHA_PREPARACION.errores.fechaFueraDeRango },
      })
    }
    const manana = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
    expect(validarPreparacionDelPedido({ tipo: 'mesa', fecha: manana }).ok).toBe(true)
  })

  it('varios errores a la vez, por campo', () => {
    const r = validarPreparacionDelPedido({ tipo: 'otro', otro: '', fecha: 'no' })
    expect(r).toMatchObject({ ok: false, errores: { otro: expect.any(String), fecha: expect.any(String) } })
  })

  it('un pedido que no es un objeto no lanza', () => {
    expect(validarPreparacionDelPedido('mesa')).toMatchObject({ ok: true })
    expect(validarPreparacionDelPedido(7)).toMatchObject({ ok: true })
  })
})

describe('leerPreparacionDe (AE4)', () => {
  const grupo = (classroom_id: number, subject_name: string, p: Record<string, unknown> = {}) => ({
    classroom_id,
    materia_id: classroom_id * 10,
    subject_name,
    preparacion: null,
    preparacion_otro: null,
    fecha_examen: null,
    ...p,
  })

  it('sin la 051: { hayLa051: false, grupos: [] } y no consulta', async () => {
    tieneLa051.mockResolvedValue(false)
    expect(await leerPreparacionDe('docente', { userId: 'ana' })).toEqual({ hayLa051: false, grupos: [] })
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it('si falla la detección, el error sube', async () => {
    tieneLa051.mockRejectedValue(new Error('conexión caída'))
    await expect(leerPreparacionDe('docente', { userId: 'ana' })).rejects.toThrow('conexión caída')
  })

  it('null si el alumno o la invitación no es del docente', async () => {
    filas.lista = []
    expect(await leerPreparacionDe('docente', { userId: 'ajeno' })).toBeNull()
    expect(await leerPreparacionDe('docente', { invitacionId: 99 })).toBeNull()
  })

  it('un grupo con preparación: classroomId, materia y la preparación', async () => {
    filas.lista = [grupo(9, 'Física', { preparacion: 'mesa', fecha_examen: '2026-12-12' })]
    expect(await leerPreparacionDe('docente', { userId: 'ana' })).toEqual({
      hayLa051: true,
      grupos: [{ classroomId: 9, materiaId: 90, materia: 'Física', preparacion: { tipo: 'mesa', otro: '', fecha: '2026-12-12' } }],
    })
  })

  it('con 051 pero sin datos cargados: el grupo viene con preparacion null', async () => {
    filas.lista = [grupo(9, 'Física')]
    expect(await leerPreparacionDe('docente', { invitacionId: 7 })).toEqual({
      hayLa051: true,
      grupos: [{ classroomId: 9, materiaId: 90, materia: 'Física', preparacion: null }],
    })
  })

  it('en varios grupos devuelve uno por grupo, cada uno con su materia y su preparación', async () => {
    filas.lista = [
      grupo(9, 'Física', { preparacion: 'mesa', fecha_examen: '2026-12-12' }),
      grupo(10, 'Química', { preparacion: 'ingreso' }),
      grupo(11, 'Lengua'),
    ]
    const { grupos } = (await leerPreparacionDe('docente', { userId: 'ana' }))!
    expect(grupos.map((g) => [g.classroomId, g.materia, g.preparacion?.tipo ?? null])).toEqual([
      [9, 'Física', 'mesa'],
      [10, 'Química', 'ingreso'],
      [11, 'Lengua', null],
    ])
  })

  it('consulta por alumno o por invitación según el destino', async () => {
    filas.lista = [grupo(9, 'Física')]
    await leerPreparacionDe('docente', { userId: 'ana' })
    await leerPreparacionDe('docente', { invitacionId: 7 })
    const textos = sqlMock.mock.calls.map(([p]) => (p as TemplateStringsArray).join('?'))
    expect(textos[0]).toContain('FROM classroom_members m')
    expect(textos[1]).toContain('FROM classroom_invitations i')
  })
})
