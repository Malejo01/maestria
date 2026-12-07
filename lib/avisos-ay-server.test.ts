import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  invitaciones: vi.fn(),
  examenes: vi.fn(),
}))
vi.mock('@/lib/alumnos-docente-server', () => ({ invitacionesSinUsarDelDocente: m.invitaciones, leerExamenesCercanos: m.examenes }))

import { avisosDeSeguimiento, olvidarLoLeidoDeSeguimiento } from './avisos-ay-server'

const lectura = { vistoEl: null, puedeMarcar: true }
const ahora = new Date('2026-12-09T13:00:00Z')
const invitacion = { id: 7, nombre: 'Lucía Pérez', grupoNombre: '3.º B', codigo: 'ABC123', creadaEl: '2026-12-05T12:00:00.000Z' }
const examen = { clave: 'alumno-u1', nombre: 'Juan Gómez', href: '/teacher/alumnos/u1', fechas: ['2026-12-11'], tema: null, pendiente: false }

beforeEach(() => {
  olvidarLoLeidoDeSeguimiento()
  m.invitaciones.mockReset().mockResolvedValue([invitacion])
  m.examenes.mockReset().mockResolvedValue([examen])
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

describe('avisosDeSeguimiento', () => {
  it('trae los dos avisos y lee las invitaciones una sola vez, pasándolas a la otra fuente', async () => {
    const avisos = await avisosDeSeguimiento('doc', lectura, ahora)
    expect(avisos.map((a) => a.tipo).sort()).toEqual(['examenCerca', 'invitadoSinEntrar'])
    expect(m.invitaciones).toHaveBeenCalledTimes(1)
    expect(m.examenes.mock.calls[0][3]).toEqual([invitacion])
  })
  it('si falla la lectura de exámenes, siguen los invitados (y viceversa)', async () => {
    m.examenes.mockRejectedValue(new Error('caída'))
    expect((await avisosDeSeguimiento('doc', lectura, ahora)).map((a) => a.tipo)).toEqual(['invitadoSinEntrar'])
    olvidarLoLeidoDeSeguimiento()
    m.examenes.mockResolvedValue([examen])
    m.invitaciones.mockRejectedValue(new Error('caída'))
    expect((await avisosDeSeguimiento('doc', lectura, ahora)).map((a) => a.tipo)).toEqual(['examenCerca'])
  })
  it('recuerda 60 segundos por docente, no recuerda lo que falló y no mezcla docentes', async () => {
    await avisosDeSeguimiento('doc', lectura, ahora)
    await avisosDeSeguimiento('doc', lectura, new Date(ahora.getTime() + 30_000))
    expect(m.invitaciones).toHaveBeenCalledTimes(1)
    await avisosDeSeguimiento('otra', lectura, ahora)
    expect(m.invitaciones).toHaveBeenCalledTimes(2)
    await avisosDeSeguimiento('doc', lectura, new Date(ahora.getTime() + 61_000))
    expect(m.invitaciones).toHaveBeenCalledTimes(3)
    olvidarLoLeidoDeSeguimiento()
    m.invitaciones.mockClear()
    m.examenes.mockRejectedValueOnce(new Error('caída'))
    await avisosDeSeguimiento('doc', lectura, ahora)
    await avisosDeSeguimiento('doc', lectura, ahora)
    expect(m.invitaciones).toHaveBeenCalledTimes(2) // lo que falló no se recuerda
  })
})
