import { beforeEach, describe, expect, it, vi } from 'vitest'

/** BO5 · GET /api/teacher/banco con `claves`: sólo el docente, sólo SU banco, y sólo claves con forma válida. */
const { getTeacherViewer, leerBanco } = vi.hoisted(() => ({ getTeacherViewer: vi.fn(), leerBanco: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer }))
vi.mock('@/lib/banco-server', () => ({ leerBanco }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { GET } from './route'

const pedir = (query: string) => GET(new Request(`http://x/api/teacher/banco?${query}`))

beforeEach(() => {
  getTeacherViewer.mockReset()
  leerBanco.mockReset()
  leerBanco.mockResolvedValue({ preguntas: [], total: 0, facetas: { materias: [], unidades: [], temas: [], tipos: [] } })
})

describe('GET /api/teacher/banco · claves (BO5)', () => {
  it('sin docente: 401 y no lee nada (un alumno o un invitado no ven ningún banco)', async () => {
    getTeacherViewer.mockResolvedValue(null)
    const res = await pedir('claves=1:0')
    expect(res.status).toBe(401)
    expect(leerBanco).not.toHaveBeenCalled()
  })

  it('lee el banco de QUIEN PIDE (su id), nunca uno que venga en la consulta', async () => {
    getTeacherViewer.mockResolvedValue({ id: 'docente-1' })
    await pedir('claves=12:3,g:5&docenteId=otro&userId=otro')
    expect(leerBanco).toHaveBeenCalledTimes(1)
    expect(leerBanco.mock.calls[0][0]).toBe('docente-1')
    expect(leerBanco.mock.calls[0][1].claves).toEqual(['12:3', 'g:5'])
  })

  it('descarta las claves mal formadas y pone tope (50, lo que lleva una tarea)', async () => {
    getTeacherViewer.mockResolvedValue({ id: 'docente-1' })
    await pedir(`claves=${encodeURIComponent("1:0,x;DROP,g:2,,../../etc")}`)
    expect(leerBanco.mock.calls[0][1].claves).toEqual(['1:0', 'g:2'])
    leerBanco.mockClear()
    await pedir(`claves=${Array.from({ length: 90 }, (_, i) => `${i + 1}:0`).join(',')}`)
    expect(leerBanco.mock.calls[0][1].claves).toHaveLength(50)
  })

  it('sin `claves` no filtra por claves (el banco de siempre); con `claves=` vacío no devuelve nada', async () => {
    getTeacherViewer.mockResolvedValue({ id: 'docente-1' })
    await pedir('materia=3')
    expect(leerBanco.mock.calls[0][1].claves).toBeUndefined()
    leerBanco.mockClear()
    await pedir('claves=')
    expect(leerBanco.mock.calls[0][1].claves).toEqual([])
  })
})

describe('GET /api/teacher/banco · aviso (CO4)', () => {
  it('`aviso=1` filtra; otro valor o ninguno se ignora', async () => {
    getTeacherViewer.mockResolvedValue({ id: 'docente-1' })
    await pedir('aviso=1')
    expect(leerBanco.mock.calls[0][1].conAviso).toBe(true)
    for (const q of ['aviso=0', 'aviso=true', 'aviso=', 'aviso=11', 'materia=3']) {
      leerBanco.mockClear()
      await pedir(q)
      expect(leerBanco.mock.calls[0][1].conAviso).toBe(false)
    }
  })
})
