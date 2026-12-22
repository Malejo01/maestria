import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS492 · La planilla de una tarea (GET): el permiso va antes que las lecturas, que después arrancan juntas (LS489).
 * La base simulada anota cada consulta: de un grupo ajeno no se lee nada.
 */
const m = vi.hoisted(() => ({ sql: vi.fn(), duenio: vi.fn(), invitados: vi.fn() }))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => ({ id: 'irina', email: 'i@x' })) }))
vi.mock('@/lib/classrooms-server', async (original) => ({ ...(await original<typeof import('@/lib/classrooms-server')>()), getOwnedClassroom: m.duenio }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/alumnos-docente-server', () => ({ invitadosSinEntrarDelGrupo: m.invitados }))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: vi.fn(async (f: unknown[]) => f) }))
// EQB3.2 · «En vivo» (quién empezó) tiene su propia lectura y su propio test: acá se cuentan sólo la tarea y los alumnos.
vi.mock('@/lib/en-vivo-server', () => ({ leerEnVivo: vi.fn(async () => null) }))
vi.mock('@/lib/db', () => ({ sql: (...a: unknown[]) => m.sql(...a) }))

import { GET } from './route'

const llamar = () => GET(new Request('http://x'), { params: Promise.resolve({ id: '4', assignmentId: '9' }) })
const FILA_TAREA = { id: 9, title: 'Fracciones', subject_name: 'Matemática', solo_user_id: null, solo_invitacion_id: null }

beforeEach(() => Object.values(m).forEach((f) => f.mockReset()))

describe('LS492 · planilla de la tarea: el permiso va antes que las lecturas', () => {
  it('un grupo que no es del docente da 404 y no consulta ni la tarea, ni los alumnos, ni los invitados', async () => {
    m.duenio.mockResolvedValue(null)
    const res = await llamar()
    expect(res.status).toBe(404)
    expect(m.sql).not.toHaveBeenCalled()
    expect(m.invitados).not.toHaveBeenCalled()
  })

  it('en un grupo propio, la tarea, los alumnos y los temas flojos se piden juntos (EQB8.1): las tres consultas arrancan antes de que termine ninguna', async () => {
    m.duenio.mockResolvedValue({ id: 4 })
    m.invitados.mockResolvedValue([])
    const arrancadas: number[] = []
    let liberar!: () => void
    const puerta = new Promise<void>((r) => (liberar = r))
    m.sql.mockImplementation(async () => {
      const mia = arrancadas.length
      arrancadas.push(mia)
      await puerta
      return mia === 0 ? [FILA_TAREA] : []
    })
    const respuesta = llamar()
    await new Promise((r) => setTimeout(r, 20))
    expect(arrancadas).toHaveLength(3)
    liberar()
    expect((await respuesta).status).toBe(200)
  })

  it('LS489b · si la tarea no existe y la lectura de alumnos falla, la respuesta es 404, no 500', async () => {
    m.duenio.mockResolvedValue({ id: 4 })
    m.sql.mockReset()
    m.sql.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('la base se cayó'))
    const res = await llamar()
    expect(res.status).toBe(404)
    expect(JSON.stringify(await res.json())).not.toMatch(/base|Error/)
  })

  it('si la tarea existe y la lectura de alumnos falla, es la falla de siempre (500, sin texto técnico)', async () => {
    m.duenio.mockResolvedValue({ id: 4 })
    m.sql.mockResolvedValueOnce([FILA_TAREA]).mockRejectedValueOnce(new Error('la base se cayó'))
    const res = await llamar()
    expect(res.status).toBe(500)
    expect(JSON.stringify(await res.json())).not.toContain('la base se cayó')
  })
})
