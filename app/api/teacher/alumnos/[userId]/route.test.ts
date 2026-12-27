import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  getTeacherViewer: vi.fn(),
  guardarContexto: vi.fn(),
  leerFichaAlumno: vi.fn(),
  quitarAlumno: vi.fn(),
  leerPreparacionDe: vi.fn(),
  guardarPreparacion: vi.fn(),
  tieneLa051: vi.fn(),
  borrarFechaDeLaFicha: vi.fn(),
  captureRouteFailure: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: m.getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.captureRouteFailure }))
vi.mock('@/lib/alumnos-docente-server', () => ({
  LARGO_MAXIMO_CONTEXTO: 200,
  guardarContexto: m.guardarContexto,
  leerFichaAlumno: m.leerFichaAlumno,
  quitarAlumno: m.quitarAlumno,
}))
vi.mock('@/lib/fichas-server', async (importar) => ({
  ...(await importar<typeof import('@/lib/fichas-server')>()),
  leerPreparacionDe: m.leerPreparacionDe,
  borrarFechaDeLaFicha: m.borrarFechaDeLaFicha,
}))
vi.mock('@/lib/preparacion-server', () => ({ guardarPreparacion: m.guardarPreparacion, tieneLa051: m.tieneLa051 }))

import { FICHA_PREPARACION } from '@/lib/textos'
import { GET, PATCH } from './route'

// EQD4.2 · Reloj fijo: la fecha del examen de PREP vence a «hace más de un año» el 12/12/2027.
beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-27T12:00:00Z') }))
afterEach(() => void vi.useRealTimers())

const ctx = { params: Promise.resolve({ userId: 'beto' }) }
const patch = (cuerpo: unknown) => PATCH(new Request('http://x', { method: 'PATCH', body: JSON.stringify(cuerpo) }), ctx)
const PREP = { tipo: 'mesa', otro: '', fecha: '2026-12-12' }
const GRUPOS = [
  { classroomId: 9, materia: 'Física', preparacion: PREP },
  { classroomId: 10, materia: 'Química', preparacion: null },
]

beforeEach(() => {
  vi.clearAllMocks()
  m.getTeacherViewer.mockResolvedValue({ id: 'docente', email: 'd@example.com' })
  m.tieneLa051.mockResolvedValue(true)
  m.guardarPreparacion.mockResolvedValue(true)
  m.guardarContexto.mockResolvedValue(true)
  m.leerFichaAlumno.mockResolvedValue({ nombre: 'Beto' })
  m.leerPreparacionDe.mockResolvedValue({ hayLa051: true, grupos: GRUPOS })
})

describe('PATCH /api/teacher/alumnos/[userId] (AE4)', () => {
  it('con { classroomId, preparacion } y la 051: 200 y la guarda en ESE grupo', async () => {
    const res = await patch({ classroomId: 9, preparacion: PREP })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ preparacion: PREP })
    expect(m.guardarPreparacion).toHaveBeenCalledWith('docente', 'beto', PREP, 9)
  })

  it('el classroomId puede llegar como texto numérico', async () => {
    expect((await patch({ classroomId: '10', preparacion: PREP })).status).toBe(200)
    expect(m.guardarPreparacion).toHaveBeenCalledWith('docente', 'beto', PREP, 10)
  })

  it('preparación vacía (sin dato) también se guarda: es como borrarla', async () => {
    const res = await patch({ classroomId: 9, preparacion: { tipo: null, otro: '', fecha: null } })
    expect(res.status).toBe(200)
    expect(m.guardarPreparacion).toHaveBeenCalledWith('docente', 'beto', { tipo: null, otro: '', fecha: null }, 9)
  })

  it('sin classroomId o inválido: 400 con FICHA_PREPARACION.errores.grupo y no guarda', async () => {
    for (const classroomId of [undefined, null, 0, -3, 'x', 1.5]) {
      const res = await patch({ classroomId, preparacion: PREP })
      expect(res.status).toBe(400)
      expect((await res.json()).error).toBe(FICHA_PREPARACION.errores.grupo)
    }
    expect(m.guardarPreparacion).not.toHaveBeenCalled()
  })

  it('400 con { error, errores } por campo y no guarda', async () => {
    const res = await patch({ classroomId: 9, preparacion: { tipo: 'otro', otro: '', fecha: '2026-02-30' } })
    expect(res.status).toBe(400)
    const cuerpo = await res.json()
    expect(typeof cuerpo.error).toBe('string')
    expect(cuerpo.errores).toMatchObject({ otro: expect.any(String), fecha: expect.any(String) })
    expect(m.guardarPreparacion).not.toHaveBeenCalled()
  })

  it('fecha fuera de rango (2099 o 2020): 400 con errores.fecha y no guarda', async () => {
    for (const fecha of ['2099-01-01', '2020-01-01']) {
      const res = await patch({ classroomId: 9, preparacion: { tipo: 'mesa', otro: '', fecha } })
      expect(res.status).toBe(400)
      const cuerpo = await res.json()
      expect(cuerpo.errores.fecha).toBe(FICHA_PREPARACION.errores.fechaFueraDeRango)
      expect(cuerpo.error).toBe(FICHA_PREPARACION.errores.fechaFueraDeRango)
    }
    expect(m.guardarPreparacion).not.toHaveBeenCalled()
  })

  it('sin la 051: 409 con FICHA_PREPARACION.sinActualizar', async () => {
    m.tieneLa051.mockResolvedValue(false)
    const res = await patch({ classroomId: 9, preparacion: PREP })
    expect(res.status).toBe(409)
    expect((await res.json()).error).toBe(FICHA_PREPARACION.sinActualizar)
    expect(m.guardarPreparacion).not.toHaveBeenCalled()
  })

  it('grupo ajeno, o alumno que no está en él (guardarPreparacion da false): 400 con errores.grupo', async () => {
    m.guardarPreparacion.mockResolvedValue(false)
    const res = await patch({ classroomId: 77, preparacion: PREP })
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe(FICHA_PREPARACION.errores.grupo)
  })

  it('si falla la detección de la 051: 500', async () => {
    m.tieneLa051.mockRejectedValue(new Error('conexión caída'))
    expect((await patch({ classroomId: 9, preparacion: PREP })).status).toBe(500)
    expect(m.guardarPreparacion).not.toHaveBeenCalled()
  })

  it('{ contexto } sigue andando (la válvula) y no mira la 051', async () => {
    const res = await patch({ contexto: '  Análisis I  ' })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ contexto: 'Análisis I' })
    expect(m.guardarContexto).toHaveBeenCalledWith('docente', 'beto', 'Análisis I')
    expect(m.tieneLa051).not.toHaveBeenCalled()
  })

  it('{ contexto } de un alumno ajeno: 404; demasiado largo: 400', async () => {
    m.guardarContexto.mockResolvedValue(false)
    expect((await patch({ contexto: 'x' })).status).toBe(404)
    expect((await patch({ contexto: 'x'.repeat(500) })).status).toBe(400)
  })

  it('cuerpo que no es JSON: 400', async () => {
    const res = await PATCH(new Request('http://x', { method: 'PATCH', body: 'no json' }), ctx)
    expect(res.status).toBe(400)
  })

  it('no docente: 403', async () => {
    m.getTeacherViewer.mockResolvedValue(null)
    expect((await patch({ classroomId: 9, preparacion: PREP })).status).toBe(403)
    expect(m.guardarPreparacion).not.toHaveBeenCalled()
  })
})

describe('GET /api/teacher/alumnos/[userId] (AE4)', () => {
  it('suma hayLa051 y los grupos (uno por materia) a la ficha', async () => {
    const res = await GET(new Request('http://x'), ctx)
    expect(await res.json()).toEqual({ ficha: { nombre: 'Beto' }, hayLa051: true, grupos: GRUPOS })
  })

  it('sin la 051: hayLa051 false y grupos vacíos', async () => {
    m.leerPreparacionDe.mockResolvedValue({ hayLa051: false, grupos: [] })
    expect(await (await GET(new Request('http://x'), ctx)).json()).toMatchObject({ hayLa051: false, grupos: [] })
  })

  it('alumno ajeno: 404', async () => {
    m.leerFichaAlumno.mockResolvedValue(null)
    expect((await GET(new Request('http://x'), ctx)).status).toBe(404)
  })

  it('si falla leerPreparacionDe, la ficha carga igual con hayLa051 false y grupos [], y se registra', async () => {
    m.leerPreparacionDe.mockRejectedValue(new Error('conexión caída'))
    const res = await GET(new Request('http://x'), ctx)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ficha: { nombre: 'Beto' }, hayLa051: false, grupos: [] })
    expect(m.captureRouteFailure).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({ operation: 'GET_preparacion' }))
  })

  it('si falla la ficha misma: 500', async () => {
    m.leerFichaAlumno.mockRejectedValue(new Error('caída'))
    expect((await GET(new Request('http://x'), ctx)).status).toBe(500)
  })
})

describe('EQC8.1 · la fecha de examen borrada', () => {
  const sinFecha = { tipo: 'mesa', otro: '', fecha: null }

  it('con borrarFecha y sin fecha, limpia también la ficha de esta docente y este alumno', async () => {
    expect((await patch({ classroomId: 9, preparacion: sinFecha, borrarFecha: true })).status).toBe(200)
    expect(m.borrarFechaDeLaFicha).toHaveBeenCalledWith('docente', { userId: 'beto' }, 9)
  })

  it('un pedido sin fecha que no dice que la borró no toca la ficha', async () => {
    await patch({ classroomId: 9, preparacion: { tipo: 'mesa', otro: '' } })
    await patch({ classroomId: 9, preparacion: sinFecha })
    expect(m.borrarFechaDeLaFicha).not.toHaveBeenCalled()
  })

  it('con una fecha puesta, borrarFecha no vale', async () => {
    await patch({ classroomId: 9, preparacion: { ...sinFecha, fecha: '2027-02-01' }, borrarFecha: true })
    expect(m.borrarFechaDeLaFicha).not.toHaveBeenCalled()
  })
})

it('EQC8.1 · la respuesta dice si la ficha quedó sin fecha (de otra materia, no)', async () => {
  m.borrarFechaDeLaFicha.mockResolvedValue(false)
  const res = await patch({ classroomId: 9, preparacion: { tipo: 'mesa', fecha: null }, borrarFecha: true })
  expect(await res.json()).toMatchObject({ fichaSinFecha: false })
})
