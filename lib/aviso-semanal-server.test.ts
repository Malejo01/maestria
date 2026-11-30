import { beforeEach, describe, expect, it, vi } from 'vitest'

const docentes = [
  { id: 'd1', name: 'Ana', ejemplo: false },
  { id: 'd2', name: 'Beto', ejemplo: false },
  { id: 'e2e-3', name: 'E2E · Prueba', ejemplo: false },
  { id: 'd4', name: 'Dora', ejemplo: false },
]
const enviar = vi.fn()
const resumenes: Record<string, { total: number; practicaron: number }> = {}
let conGrupo = true

vi.mock('@/lib/db', () => ({
  sql: (strings: TemplateStringsArray) => {
    const t = strings.join('?')
    return Promise.resolve(t.includes('FROM users') ? docentes : conGrupo ? [{ '?column?': 1 }] : [])
  },
}))
vi.mock('@/lib/avisos-guardados-server', () => ({ guardarAviso: vi.fn(async () => true) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/sitio', () => ({ urlDelSitio: () => 'https://ejemplo.test' }))
vi.mock('@/lib/email/enviar-server', () => ({ enviarMailAlDocente: (p: unknown) => enviar(p) }))
vi.mock('@/lib/esta-semana-server', () => ({
  leerEstaSemana: async (id: string) => {
    const r = resumenes[id] ?? { total: 0, practicaron: 0 }
    return {
      resumen: {
        conActividad: r.practicaron,
        filas: Array.from({ length: r.total }, (_, i) => ({ nombre: `A${i}`, practico: i < r.practicaron, activo: i < r.practicaron, intentos: i < r.practicaron ? 1 : 0, ejercicios: 5, correctas: 4, calificadas: 5, porcentajePractica: 80, notaDeTareas: null, temaMasFlojo: null })),
        total: r.total,
        practicaron: r.practicaron,
        frase: 'x',
        nadie: r.total > 0 && r.practicaron === 0,
      },
    }
  },
}))

import { correrAvisoSemanal, topeDeMailsPorCorrida } from './aviso-semanal-server'

beforeEach(() => {
  enviar.mockReset()
  enviar.mockResolvedValue({ estado: 'enviado' })
  conGrupo = true
  for (const k of Object.keys(resumenes)) delete resumenes[k]
  delete process.env.MAESTRIA_MAILS_TOPE_CORRIDA
})

describe('el mail de los lunes (AI4)', () => {
  it('el tope por defecto es 200 y se puede cambiar', () => {
    expect(topeDeMailsPorCorrida({})).toBe(200)
    expect(topeDeMailsPorCorrida({ MAESTRIA_MAILS_TOPE_CORRIDA: '3' })).toBe(3)
    expect(topeDeMailsPorCorrida({ MAESTRIA_MAILS_TOPE_CORRIDA: 'x' })).toBe(200)
  })

  it('manda a los reales (con la clave del lunes), no a los de prueba, y resume', async () => {
    resumenes.d1 = { total: 2, practicaron: 1 }
    resumenes.d2 = { total: 1, practicaron: 0 }
    enviar.mockResolvedValueOnce({ estado: 'enviado' }).mockResolvedValueOnce({ estado: 'omitido', motivo: 'preferencia_apagada' }).mockResolvedValueOnce({ estado: 'error' })
    const r = await correrAvisoSemanal(new Date('2026-11-30T12:00:00Z'))
    expect(enviar).toHaveBeenCalledTimes(3)
    expect(enviar.mock.calls[0][0]).toMatchObject({ userId: 'd1', tipo: 'semanal', clave: 'semana|2026-11-30' })
    expect(enviar.mock.calls.map((c) => c[0].userId)).not.toContain('e2e-3')
    expect(r.mails).toEqual({ mandados: 1, omitidos: 1, errores: 1, topeAlcanzado: false })
    expect(r.creados).toBe(2)
  })

  it('el asunto: con actividad dice cuántos practicaron; sin actividad, que nadie practicó', async () => {
    resumenes.d1 = { total: 4, practicaron: 3 }
    resumenes.d2 = { total: 2, practicaron: 0 }
    await correrAvisoSemanal(new Date('2026-11-30T12:00:00Z'))
    const ctx = { nombre: 'X', urlDeBaja: 'https://ejemplo.test/baja' }
    expect((await enviar.mock.calls[0][0].armar(ctx)).asunto).toBe('Esta semana practicaron 3 de tus 4 alumnos')
    expect((await enviar.mock.calls[1][0].armar(ctx)).asunto).toBe('Esta semana nadie practicó')
  })

  it('sin alumnos ni grupo no se manda nada', async () => {
    conGrupo = false
    const r = await correrAvisoSemanal(new Date('2026-11-30T12:00:00Z'))
    expect(enviar).not.toHaveBeenCalled()
    expect(r.mails.mandados).toBe(0)
  })

  it('respeta el tope por corrida y la campanita sigue', async () => {
    process.env.MAESTRIA_MAILS_TOPE_CORRIDA = '1'
    resumenes.d1 = { total: 1, practicaron: 1 }
    resumenes.d2 = { total: 1, practicaron: 1 }
    const r = await correrAvisoSemanal(new Date('2026-11-30T12:00:00Z'))
    expect(enviar).toHaveBeenCalledTimes(1)
    expect(r.mails.topeAlcanzado).toBe(true)
    expect(r.creados).toBe(2)
  })

  it('si el mail lanza, suma a mails.errores (no a fallidos) y la campanita queda', async () => {
    resumenes.d1 = { total: 1, practicaron: 1 }
    enviar.mockRejectedValueOnce(new Error('x'))
    const r = await correrAvisoSemanal(new Date('2026-11-30T12:00:00Z'))
    expect(r.mails.errores).toBe(1)
    expect(r.fallidos).toBe(0)
    expect(r.creados).toBe(1)
  })
})
