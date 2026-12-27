import { beforeEach, describe, expect, it, vi } from 'vitest'

/** EQD2.1 · La campanita avisa que la docente corrigió una tarea. */
const m = vi.hoisted(() => ({ sql: vi.fn(), captura: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.captura }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/novedades-server', () => ({ leerNovedades: async () => [] }))
vi.mock('@/lib/repaso-server', () => ({ repasoParaAvisar: async () => ({ cuantas: 0, practicoEnLaSemana: false }) }))
vi.mock('@/lib/avisos/lectura-server', () => ({ leerLectura: async () => ({ vistoEl: '2026-12-01T00:00:00.000Z', puedeMarcar: true }), marcarTodoLeido: async () => {} }))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: async (f: unknown) => f }))
vi.mock('@/lib/valvulas-institucion', () => ({ tieneLa077: async () => false }))

import { armarAvisosDelAlumno } from './avisos-alumno'
import { avisosDelAlumno } from './avisos-alumno-server'
import { DEJA_AFUERA_LOS_DIAGNOSTICOS, textoDeConsulta } from '@/tests/ayudas/texto-de-consulta'

const AHORA = new Date('2026-12-27T12:00:00.000Z')
const fila = (extra: Record<string, unknown> = {}) => ({ intento_id: 7, tarea: 'Parcial', grupo: 'Historia', ingreso: '2026-03-01T00:00:00.000Z', ensayo_el: null, corta_el: '2026-12-26T10:00:00.000Z', ...extra })
const esLaDeCorrecciones = (q: string) => q.includes('corregidaPorDocente')

let filas: unknown[]
const textos = () => m.sql.mock.calls.map((c) => (c[0] as string[]).join('?'))
beforeEach(() => {
  filas = []
  m.sql.mockReset()
  m.captura.mockReset()
  m.sql.mockImplementation(async (t: string[]) => (esLaDeCorrecciones(t.join('?')) ? filas : []))
})
const pedir = async (esInvitado = false) => (await avisosDelAlumno('u1', { esInvitado }, AHORA)).avisos

describe('EQD2.1 · el aviso de corrección', () => {
  it('uno por intento, con la última fecha en la clave y el enlace a ese intento, sin la nota', async () => {
    filas = [fila(), fila({ corta_el: null, ensayo_el: '2026-12-27T09:00:00.000Z' })]
    const avisos = await pedir()
    expect(avisos).toEqual([
      expect.objectContaining({ tipo: 'tareaCorregida', clave: 'tareaCorregida|7|2026-12-27T09:00:00.000Z', titulo: 'Tenés una corrección de tu docente', detalle: 'Historia · Parcial', href: '/history?intento=7', noLeido: true }),
    ])
  })

  it('solo del viewer, sin diagnósticos, en una sola consulta; al invitado también', async () => {
    filas = [fila()]
    expect(await pedir(true)).toHaveLength(1)
    const consultas = textos().filter(esLaDeCorrecciones)
    expect(consultas).toHaveLength(1)
    expect(consultas[0]).toContain('att.user_id = ?')
    const [llamada] = m.sql.mock.calls.filter((c) => esLaDeCorrecciones((c[0] as string[]).join('?')))
    expect(textoDeConsulta(llamada[0], llamada.slice(1))).toMatch(DEJA_AFUERA_LOS_DIAGNOSTICOS)
  })

  it('lo de hace más de 14 días o sin fecha legible no avisa', async () => {
    filas = [fila({ corta_el: '2026-12-01T10:00:00.000Z' }), fila({ intento_id: 8, corta_el: 'x' })]
    expect(await pedir()).toEqual([])
  })

  it('la base ya filtra por fecha: el tope de filas no deja afuera una corrección de hoy', async () => {
    await pedir()
    const [llamada] = m.sql.mock.calls.filter((c) => esLaDeCorrecciones((c[0] as string[]).join('?')))
    expect((llamada[0] as string[]).join('?')).toContain("->> 'el' > ?")
    expect(llamada).toContain('2026-12-13T12:00:00.000Z')
  })

  it('si esta consulta falla, la campanita sigue con lo demás', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    m.sql.mockImplementation(async (t: string[]) => {
      if (esLaDeCorrecciones(t.join('?'))) throw new Error('se cortó')
      return []
    })
    expect(await pedir()).toEqual([])
    expect(log).toHaveBeenCalled()
    log.mockRestore()
  })

  it('EQD2.6 · una falla de la base queda registrada; la falta de una migración no', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const fallar = (error: Error) =>
      m.sql.mockImplementation(async (t: string[]) => {
        if (esLaDeCorrecciones(t.join('?'))) throw error
        return []
      })
    fallar(new Error('sin conexión'))
    await pedir()
    expect(m.captura).toHaveBeenCalledWith(expect.any(Error), { endpoint: 'lib/avisos-alumno-server', operation: 'correcciones' })

    m.captura.mockReset()
    fallar(Object.assign(new Error('column does not exist'), { code: '42703' }))
    await pedir()
    expect(m.captura).not.toHaveBeenCalled()
    log.mockRestore()
  })

  it('sin la tabla de ensayos siguen avisando las cortas revisadas', async () => {
    m.sql.mockImplementation(async (t: string[]) => {
      const q = t.join('?')
      if (!esLaDeCorrecciones(q)) return []
      if (q.includes('correcciones_ensayo')) throw Object.assign(new Error('relation "correcciones_ensayo" does not exist'), { code: '42P01' })
      return [fila()]
    })
    expect(await pedir()).toHaveLength(1)
  })

  it('corregido antes de que entrara al grupo: se ve pero no cuenta como nuevo (LS45)', () => {
    const [aviso] = armarAvisosDelAlumno(
      [{ tipo: 'tareaCorregida', intentoId: 7, grupo: 'Historia', tarea: 'Parcial', corregidaEl: '2026-12-20T00:00:00.000Z', ingresoEl: '2026-12-21T00:00:00.000Z' }],
      { vistoEl: '2026-12-01T00:00:00.000Z', puedeMarcar: true },
      AHORA,
    )
    expect(aviso.noLeido).toBe(false)
  })
})

describe('EQD7.1 · el aviso de corrección dice la nota', () => {
  it('cuando no falta nada por corregir', async () => {
    filas = [fila({ score: '8.00', total_questions: 4, sin_calificar: '0' })]
    expect((await pedir())[0].detalle).toBe('Historia · Parcial · Ese intento quedó en 8,0 de 10')
  })
  it('con algo pendiente, o sin el dato, no', async () => {
    filas = [fila({ score: '8.00', total_questions: 4, sin_calificar: '1' })]
    expect((await pedir())[0].detalle).toBe('Historia · Parcial')
    filas = [fila({ score: null, total_questions: 4, sin_calificar: '0' })]
    expect((await pedir())[0].detalle).toBe('Historia · Parcial')
  })
  it('sale de la misma consulta', async () => {
    filas = [fila({ score: '8', total_questions: 4 })]
    await pedir()
    expect(textos().filter(esLaDeCorrecciones)).toHaveLength(1)
    expect(textos().find(esLaDeCorrecciones)).toContain('att.score')
  })
})
