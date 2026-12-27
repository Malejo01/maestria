import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextResponse } from 'next/server'

const m = vi.hoisted(() => ({
  getTeacherViewer: vi.fn(),
  leerMateriasDelDocente: vi.fn(),
  leerMisAlumnos: vi.fn(),
  crearMateriaPendiente: vi.fn(),
  materiaPendienteIgual: vi.fn(),
  insertarInvitacion: vi.fn(),
  tieneLa051: vi.fn(),
  mismoNombreEnElCurso: vi.fn(),
  asegurarGrupoDe: vi.fn(),
  gruposAbiertosDe: vi.fn(),
  leerModalidad: vi.fn(),
  bloqueoParaSumarAlumno: vi.fn(),
  orden: [] as string[],
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: m.getTeacherViewer }))
vi.mock('@/lib/alumnos-docente-server', () => ({
  leerMateriasDelDocente: m.leerMateriasDelDocente,
  leerMisAlumnos: m.leerMisAlumnos,
}))
vi.mock('@/lib/materia-pendiente-server', () => ({ crearMateriaPendiente: m.crearMateriaPendiente, materiaPendienteIgual: m.materiaPendienteIgual }))
vi.mock('@/lib/preparacion-server', () => ({ insertarInvitacion: m.insertarInvitacion, tieneLa051: m.tieneLa051, mismoNombreEnElCurso: m.mismoNombreEnElCurso }))
vi.mock('@/lib/onboarding-docente-server', () => ({ asegurarGrupoDe: m.asegurarGrupoDe, gruposAbiertosDe: m.gruposAbiertosDe }))
vi.mock('@/lib/modalidad-server', () => ({ leerModalidad: m.leerModalidad }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaSumarAlumno: m.bloqueoParaSumarAlumno }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { POST } from './route'

const MATERIAS = [
  { id: 10, nombre: 'Matemática', nivel: 'Secundario', grado: '3er Año' },
  { id: 11, nombre: 'Análisis I', nivel: 'Superior', grado: '1er Año' },
]

const pedir = (cuerpo: unknown) =>
  POST(new Request('http://localhost/api/teacher/alumnos', { method: 'POST', body: JSON.stringify(cuerpo) }))

const PREP = { tipo: 'mesa', otro: '', fecha: '2026-12-12' }
const existente = { nombre: 'Juan Prueba', materia: { tipo: 'existente', id: 10 }, preparacion: PREP }
const nueva = { nombre: 'Juan Prueba', nivel: 'Secundario', grado: '3er Año', materia: { tipo: 'nueva', nombre: 'Física' }, preparacion: PREP }

beforeEach(() => {
  vi.clearAllMocks()
  m.orden.length = 0
  m.getTeacherViewer.mockResolvedValue({ id: 'docente', email: 'docente@example.com' })
  m.tieneLa051.mockResolvedValue(true)
  m.mismoNombreEnElCurso.mockResolvedValue({ invitaciones: [], esMiembro: false })
  m.leerMateriasDelDocente.mockResolvedValue(MATERIAS)
  m.gruposAbiertosDe.mockResolvedValue([])
  m.materiaPendienteIgual.mockResolvedValue(null)
  m.leerModalidad.mockResolvedValue('curso')
  m.bloqueoParaSumarAlumno.mockImplementation(async () => {
    m.orden.push('cupo')
    return null
  })
  m.crearMateriaPendiente.mockImplementation(async () => {
    m.orden.push('materia')
    return { ok: true, id: 77 }
  })
  m.asegurarGrupoDe.mockImplementation(async () => {
    m.orden.push('grupo')
    return { id: 5, code: 'ABC123' }
  })
  m.insertarInvitacion.mockImplementation(async () => {
    m.orden.push('invitacion')
    return 99
  })
})

describe('POST /api/teacher/alumnos (AE2)', () => {
  it('materia nueva: cupo, materia pendiente, grupo e invitación, en ese orden', async () => {
    const res = await pedir(nueva)
    expect(res.status).toBe(200)
    expect(m.orden).toEqual(['cupo', 'materia', 'grupo', 'invitacion'])
    expect(m.crearMateriaPendiente).toHaveBeenCalledWith('docente', expect.objectContaining({ nombre: 'Física' }))
    expect(m.asegurarGrupoDe).toHaveBeenCalledWith('docente', 77)
    expect(m.insertarInvitacion).toHaveBeenCalledWith(5, 'Juan Prueba', '', expect.objectContaining({ tipo: 'mesa', fecha: '2026-12-12' }), [])
    const cuerpo = await res.json()
    expect(cuerpo).toMatchObject({ invitacionId: 99, materiaId: 77, materiaNueva: true })
    expect(cuerpo.grupo).toMatchObject({ id: 5 })
  })

  it('materia nueva: la materia se crea con el nivel y el año del formulario', async () => {
    await pedir(nueva)
    expect(m.crearMateriaPendiente).toHaveBeenCalledWith(
      'docente',
      expect.objectContaining({ nombre: 'Física', nivel: 'Secundario', grado: '3er Año' }),
    )
  })

  it('materia existente: no crea materia, usa su grupo', async () => {
    const res = await pedir(existente)
    expect(res.status).toBe(200)
    expect(m.crearMateriaPendiente).not.toHaveBeenCalled()
    expect(m.asegurarGrupoDe).toHaveBeenCalledWith('docente', 10)
    expect(await res.json()).toMatchObject({ invitacionId: 99, materiaId: 10, materiaNueva: false })
  })

  it('teacherProgramId suelto (pedidos viejos) se toma como materia existente', async () => {
    const res = await pedir({ nombre: 'Juan Prueba', teacherProgramId: 11 })
    expect(res.status).toBe(200)
    expect(m.asegurarGrupoDe).toHaveBeenCalledWith('docente', 11)
    expect(m.crearMateriaPendiente).not.toHaveBeenCalled()
  })

  it('400 con errores por campo: sin nombre y sin materia', async () => {
    const res = await pedir({ nombre: '   ' })
    expect(res.status).toBe(400)
    const cuerpo = await res.json()
    expect(typeof cuerpo.error).toBe('string')
    expect(cuerpo.errores).toMatchObject({ nombre: expect.any(String), materia: expect.any(String) })
    expect(m.bloqueoParaSumarAlumno).not.toHaveBeenCalled()
    expect(m.insertarInvitacion).not.toHaveBeenCalled()
  })

  it('400: materia nueva sin nivel ni año, sin crear nada', async () => {
    const res = await pedir({ nombre: 'Juan Prueba', materia: { tipo: 'nueva', nombre: 'Física' } })
    expect(res.status).toBe(400)
    expect((await res.json()).errores).toMatchObject({ nivel: expect.any(String), grado: expect.any(String) })
    expect(m.crearMateriaPendiente).not.toHaveBeenCalled()
  })

  it('400: materia existente que no es del docente', async () => {
    const res = await pedir({ nombre: 'Juan Prueba', materia: { tipo: 'existente', id: 999 } })
    expect(res.status).toBe(400)
    expect(m.asegurarGrupoDe).not.toHaveBeenCalled()
  })

  it('400: cuerpo que no es JSON o con forma inválida', async () => {
    const res = await POST(new Request('http://localhost/api/teacher/alumnos', { method: 'POST', body: 'no json' }))
    expect(res.status).toBe(400)
    expect((await pedir({ nombre: 5 })).status).toBe(400)
  })

  it('400: fecha inválida', async () => {
    const res = await pedir({ ...existente, preparacion: { tipo: 'mesa', otro: '', fecha: '2026-02-30' } })
    expect(res.status).toBe(400)
    expect((await res.json()).errores).toHaveProperty('fecha')
  })

  it('sin la 051, la materia nueva se rechaza y no se crea nada', async () => {
    m.tieneLa051.mockResolvedValue(false)
    const res = await pedir(nueva)
    expect(res.status).toBe(400)
    expect(m.crearMateriaPendiente).not.toHaveBeenCalled()
    expect(m.insertarInvitacion).not.toHaveBeenCalled()
  })

  it('sin la 051, una materia existente sigue funcionando como hoy', async () => {
    m.tieneLa051.mockResolvedValue(false)
    const res = await pedir(existente)
    expect(res.status).toBe(200)
    expect(m.asegurarGrupoDe).toHaveBeenCalledWith('docente', 10)
  })

  it('cupo agotado: devuelve el bloqueo y no crea materia, grupo ni invitación', async () => {
    m.bloqueoParaSumarAlumno.mockResolvedValue(NextResponse.json({ motivo: 'sin_cupo' }, { status: 402 }))
    const res = await pedir(nueva)
    expect(res.status).toBe(402)
    expect(m.crearMateriaPendiente).not.toHaveBeenCalled()
    expect(m.asegurarGrupoDe).not.toHaveBeenCalled()
    expect(m.insertarInvitacion).not.toHaveBeenCalled()
  })

  it('si falla la detección de la 051, sube como 500 y no crea nada', async () => {
    m.tieneLa051.mockRejectedValue(new Error('conexión caída'))
    const res = await pedir(nueva)
    expect(res.status).toBe(500)
    expect(m.crearMateriaPendiente).not.toHaveBeenCalled()
    expect(m.insertarInvitacion).not.toHaveBeenCalled()
  })

  it('materia que no es del docente al asegurar el grupo: 404', async () => {
    m.asegurarGrupoDe.mockResolvedValue(null)
    const res = await pedir(existente)
    expect(res.status).toBe(404)
    expect(m.insertarInvitacion).not.toHaveBeenCalled()
  })

  it('docente no autorizado: 403 y nada se toca', async () => {
    m.getTeacherViewer.mockResolvedValue(null)
    const res = await pedir(existente)
    expect(res.status).toBe(403)
    expect(m.tieneLa051).not.toHaveBeenCalled()
    expect(m.insertarInvitacion).not.toHaveBeenCalled()
  })
})

describe('POST /api/teacher/alumnos (EQB28.1: el curso lo elige la docente)', () => {
  const A = { id: 40, nombre: '3.º A', codigo: 'AAA111' }
  const B = { id: 41, nombre: '3.º B', codigo: 'BBB222' }

  it('con 2 cursos abiertos y sin curso: 400, sin crear nada', async () => {
    m.gruposAbiertosDe.mockResolvedValue([A, B])
    const res = await pedir(existente)
    expect(res.status).toBe(400)
    expect((await res.json()).errores).toHaveProperty('curso')
    expect(m.asegurarGrupoDe).not.toHaveBeenCalled()
    expect(m.insertarInvitacion).not.toHaveBeenCalled()
    expect(m.gruposAbiertosDe).toHaveBeenCalledWith('docente', 10)
  })

  it('con el curso elegido va a ése', async () => {
    m.gruposAbiertosDe.mockResolvedValue([A, B])
    const res = await pedir({ ...existente, grupoId: 41 })
    expect(res.status).toBe(200)
    expect(m.insertarInvitacion).toHaveBeenCalledWith(41, 'Juan Prueba', '', expect.anything(), [])
    expect((await res.json()).grupo).toEqual(B)
  })

  it('un curso ajeno o cerrado (no está entre los abiertos de la docente): 400', async () => {
    m.gruposAbiertosDe.mockResolvedValue([A])
    const res = await pedir({ ...existente, grupoId: 999 })
    expect(res.status).toBe(400)
    expect(m.asegurarGrupoDe).not.toHaveBeenCalled()
    expect(m.insertarInvitacion).not.toHaveBeenCalled()
  })

  it('un curso con una materia nueva no tiene sentido: 400', async () => {
    const res = await pedir({ ...nueva, grupoId: 40 })
    expect(res.status).toBe(400)
    expect(m.crearMateriaPendiente).not.toHaveBeenCalled()
  })

  it('particular con 2 grupos: como antes, sin pedir curso', async () => {
    m.gruposAbiertosDe.mockResolvedValue([A, B])
    m.leerModalidad.mockResolvedValue('particular')
    const res = await pedir(existente)
    expect(res.status).toBe(200)
    expect(m.asegurarGrupoDe).toHaveBeenCalledWith('docente', 10)
  })
})

describe('EQD5.1 (2) · reintentar no duplica', () => {
  const yaHay = { invitaciones: [41], esMiembro: false }

  it('con ese nombre ya en el curso: 409 que lo pregunta, con su link, y no crea nada', async () => {
    m.gruposAbiertosDe.mockResolvedValue([{ id: 5, nombre: 'Mate', codigo: 'ABC123' }])
    m.mismoNombreEnElCurso.mockResolvedValue(yaHay)
    const res = await pedir(existente)
    expect(res.status).toBe(409)
    expect(await res.json()).toMatchObject({ codigo: 'yaEsta', grupo: { id: 5, codigo: 'ABC123' }, invitacionId: 41, materiaId: 10, materiaNueva: false })
    expect(m.mismoNombreEnElCurso).toHaveBeenCalledWith('docente', 5, 'Juan Prueba')
    // Antes del cupo: el primer envío pudo llenar el último lugar, y el reintento no es un alumno más.
    expect(m.orden).toEqual([])
  })

  it('con `igual`, el homónimo se suma, sabiendo cuáles vio ella', async () => {
    m.gruposAbiertosDe.mockResolvedValue([{ id: 5, nombre: 'Mate', codigo: 'ABC123' }])
    m.mismoNombreEnElCurso.mockResolvedValue(yaHay)
    expect((await pedir({ ...existente, igual: true, conocidas: [41, 9999] })).status).toBe(200)
    expect(m.insertarInvitacion).toHaveBeenCalledWith(5, 'Juan Prueba', '', expect.anything(), [41])
  })

  it('el 409 dice cuáles hay, para que «Es otro» los mande', async () => {
    m.gruposAbiertosDe.mockResolvedValue([{ id: 5, nombre: 'Mate', codigo: 'ABC123' }])
    m.mismoNombreEnElCurso.mockResolvedValue(yaHay)
    expect(await (await pedir(existente)).json()).toMatchObject({ vistos: [41] })
  })

  it('«Es otro» tocado de nuevo tras perderse la respuesta: el que ya se creó no estaba entre los vistos, se pregunta', async () => {
    m.gruposAbiertosDe.mockResolvedValue([{ id: 5, nombre: 'Mate', codigo: 'ABC123' }])
    m.mismoNombreEnElCurso.mockResolvedValue({ invitaciones: [41, 99], esMiembro: false })
    const res = await pedir({ ...existente, igual: true, conocidas: [41] })
    expect(res.status).toBe(409)
    expect(await res.json()).toMatchObject({ vistos: [41, 99] })
    expect(m.insertarInvitacion).not.toHaveBeenCalled()
    // Antes del cupo: ese alumno de más pudo ocupar el último lugar.
    expect(m.orden).toEqual([])
  })

  it('materia nueva que ya se había creado: se pregunta antes del cupo', async () => {
    m.materiaPendienteIgual.mockResolvedValue(77)
    m.gruposAbiertosDe.mockResolvedValue([{ id: 5, nombre: 'Física', codigo: 'ABC123' }])
    m.mismoNombreEnElCurso.mockResolvedValue(yaHay)
    const res = await pedir(nueva)
    expect(res.status).toBe(409)
    expect(await res.json()).toMatchObject({ materiaNueva: true, materiaId: 77, grupo: { id: 5 } })
    expect(m.materiaPendienteIgual).toHaveBeenCalledWith('docente', expect.objectContaining({ nombre: 'Física', nivel: 'Secundario' }))
    expect(m.orden).toEqual([])
  })

  it('particular con varios cursos y sin elegir: se mira el de siempre (el primero) antes del cupo', async () => {
    m.leerModalidad.mockResolvedValue('particular')
    m.gruposAbiertosDe.mockResolvedValue([{ id: 5, nombre: 'A', codigo: 'ABC123' }, { id: 6, nombre: 'B', codigo: 'DEF456' }])
    m.mismoNombreEnElCurso.mockResolvedValue(yaHay)
    expect((await pedir(existente)).status).toBe(409)
    expect(m.mismoNombreEnElCurso).toHaveBeenCalledWith('docente', 5, 'Juan Prueba')
    expect(m.orden).toEqual([])
  })

  it('con la materia nueva (que se reutiliza al reintentar) se mira su curso antes de insertar', async () => {
    m.mismoNombreEnElCurso.mockResolvedValue(yaHay)
    const res = await pedir(nueva)
    expect(res.status).toBe(409)
    expect(await res.json()).toMatchObject({ materiaNueva: true, materiaId: 77 })
    expect(m.insertarInvitacion).not.toHaveBeenCalled()
  })

  it('dos pedidos a la vez: el que pierde la carrera no crea y lo pregunta', async () => {
    m.mismoNombreEnElCurso.mockResolvedValueOnce({ invitaciones: [], esMiembro: false }).mockResolvedValue(yaHay)
    m.insertarInvitacion.mockResolvedValue(null)
    const res = await pedir(existente)
    expect(res.status).toBe(409)
    expect(await res.json()).toMatchObject({ codigo: 'yaEsta', invitacionId: 41 })
  })
})
