import { beforeEach, describe, expect, it, vi } from 'vitest'

type Respuesta = unknown[] | Error
let responder: (texto: string) => Respuesta = () => []
const enviar = vi.fn()
let produccionReal = false
let estadoDelPlan = 'gratis'

vi.mock('@/lib/db', () => ({
  sql: (strings: TemplateStringsArray) => {
    const r = responder(strings.join('?').replace(/\s+/g, ' '))
    return r instanceof Error ? Promise.reject(r) : Promise.resolve(r)
  },
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/sitio', () => ({ urlDelSitio: () => 'https://ejemplo.test' }))
vi.mock('@/lib/email/enviar-server', () => ({ enviarMailAlDocente: (p: unknown) => enviar(p), produccionRealAhora: async () => produccionReal }))
vi.mock('@/lib/planes-server', () => ({ resumenDelPlan: async () => ({ estado: estadoDelPlan }) }))

import { avisarQuePractico, juntarPendientesDelDia } from './mail-practico-server'

const intento = { id: 7, user_id: 'al1', subject: 'Matemática', topics: ['Funciones lineales'], correct_answers: 7, total_questions: 10, teacher_id: 'doc1', ejemplo: false, alumno: 'Juan Pérez' }
const respuestas = [
  { topic_name: 'Funciones lineales', is_correct: true },
  { topic_name: 'Pendiente', is_correct: false },
]

function base(extra: (t: string) => Respuesta | undefined = () => undefined) {
  return (t: string): Respuesta => {
    const e = extra(t)
    if (e) return e
    if (t.includes('SELECT c.teacher_id FROM')) return [{ teacher_id: 'doc1' }]
    if (t.includes('WHERE att.id')) return [intento]
    if (t.includes('FROM quiz_answers')) return respuestas
    if (t.includes('COUNT(*)')) return [{ n: 0 }]
    if (t.includes('FROM mails_enviados')) return []
    if (t.includes('FROM users WHERE id')) return [{ id: 'doc1', name: 'Laura', email: 'l@x.com', ejemplo: false }]
    return []
  }
}

beforeEach(() => {
  enviar.mockReset()
  enviar.mockResolvedValue({ estado: 'enviado' })
  estadoDelPlan = 'gratis'
  produccionReal = false
  delete process.env.MAESTRIA_MAILS_DESTINO_PRUEBA
  responder = base()
})

describe('avisarQuePractico (AI3)', () => {
  it('primer intento de un docente gratis: manda con la clave del día', async () => {
    const r = await avisarQuePractico(7, new Date('2026-11-30T15:00:00Z'))
    expect(r).toEqual({ estado: 'enviado' })
    expect(enviar.mock.calls[0][0]).toMatchObject({ userId: 'doc1', tipo: 'practico', clave: 'practico|2026-11-30' })
  })

  it('el mail dice 7 de 10 y qué le cuesta', async () => {
    await avisarQuePractico(7)
    const plantilla = enviar.mock.calls[0][0].armar({ nombre: 'Laura', urlDeBaja: 'https://ejemplo.test/baja' })
    expect(plantilla.texto).toContain('Juan practicó funciones lineales: 7 de 10.')
    expect(plantilla.texto).toContain('Le cuesta pendiente.')
  })

  it('si ya practicó antes con ese docente, no manda', async () => {
    responder = base((t) => (t.includes('COUNT(*)') ? [{ n: 1 }] : undefined))
    expect(await avisarQuePractico(7)).toBeNull()
    expect(enviar).not.toHaveBeenCalled()
  })

  it('sólo plan gratis', async () => {
    estadoDelPlan = 'activo'
    expect(await avisarQuePractico(7)).toBeNull()
    expect(enviar).not.toHaveBeenCalled()
  })

  it('docente de prueba o invitado sin nombre: no manda', async () => {
    responder = base((t) => (t.includes('FROM users WHERE id') ? [{ id: 'doc1', name: 'E2E · Profe', ejemplo: false }] : undefined))
    expect(await avisarQuePractico(7)).toBeNull()
    responder = base((t) => (t.includes('WHERE att.id') && !t.includes('teacher_id FROM') ? [{ ...intento, alumno: 'Invitado' }] : undefined))
    expect(await avisarQuePractico(7)).toBeNull()
    expect(enviar).not.toHaveBeenCalled()
  })

  it('si la clave de hoy ya está tomada, corta antes de leer el intento', async () => {
    const consultas: string[] = []
    responder = base((t) => {
      consultas.push(t)
      return t.includes('SELECT 1 FROM mails_enviados') ? [{ '?column?': 1 }] : undefined
    })
    expect(await avisarQuePractico(7, new Date('2026-11-30T15:00:00Z'))).toBeNull()
    expect(enviar).not.toHaveBeenCalled()
    expect(consultas.some((t) => t.includes('quiz_answers'))).toBe(false)
  })

  it('incluye a los pendientes de ayer en el mail en vivo', async () => {
    responder = base((t) => {
      if (t.includes('SELECT 1 FROM mails_enviados')) return []
      if (t.includes('SELECT creado_el FROM mails_enviados')) return [{ creado_el: '2026-11-29T15:00:30Z' }]
      if (t.includes('WITH primeros'))
        return [
          { user_id: 'a1', id: 1, completed_at: '2026-11-29T15:00:00Z', nombre: 'Ana' },
          { user_id: 'b1', id: 2, completed_at: '2026-11-29T17:00:00Z', nombre: 'Beto' },
          { user_id: 'c1', id: 3, completed_at: '2026-11-29T18:00:00Z', nombre: 'Invitado' },
        ]
      return undefined
    })
    await avisarQuePractico(7, new Date('2026-11-30T15:00:00Z'))
    const plantilla = enviar.mock.calls[0][0].armar({ nombre: 'Laura', urlDeBaja: 'https://ejemplo.test/baja' })
    expect(plantilla.texto).toContain('otro alumno también practicó')
  })

  describe('docente de prueba', () => {
    const dePrueba = () => {
      responder = base((t) => (t.includes('FROM users WHERE id') ? [{ id: 'doc1', name: 'E2E · Profe', email: 'p@x.com', ejemplo: false }] : undefined))
    }
    it('con el destino de prueba y fuera de producción real, sí cuenta', async () => {
      dePrueba()
      process.env.MAESTRIA_MAILS_DESTINO_PRUEBA = 'delivered@resend.dev'
      expect(await avisarQuePractico(7)).toEqual({ estado: 'enviado' })
    })
    it('sin la variable, no', async () => {
      dePrueba()
      expect(await avisarQuePractico(7)).toBeNull()
    })
    it('en producción real, nunca, aunque esté la variable', async () => {
      dePrueba()
      process.env.MAESTRIA_MAILS_DESTINO_PRUEBA = 'delivered@resend.dev'
      produccionReal = true
      expect(await avisarQuePractico(7)).toBeNull()
      expect(enviar).not.toHaveBeenCalled()
    })
  })

  it('nunca lanza', async () => {
    responder = () => new Error('boom')
    await expect(avisarQuePractico(7)).resolves.toBeNull()
  })
})

describe('juntarPendientesDelDia (AI3)', () => {
  const MAIL_D = '2026-11-30T15:00:30Z'
  const primeros = (claveSiguienteTomada = false) => (t: string): Respuesta | undefined => {
    if (t.includes('SELECT 1 FROM mails_enviados')) return claveSiguienteTomada ? [{ '?column?': 1 }] : []
    if (t.includes('SELECT creado_el FROM mails_enviados')) return [{ creado_el: MAIL_D }]
    if (t.includes('WITH primeros'))
      return [
        { user_id: 'al1', id: 7, completed_at: '2026-11-30T15:00:00Z', nombre: 'Juan Pérez' },
        { user_id: 'al2', id: 8, completed_at: '2026-11-30T16:00:00Z', nombre: 'Ana' },
        { user_id: 'al3', id: 9, completed_at: '2026-11-30T17:00:00Z', nombre: 'Beto' },
        { user_id: 'al4', id: 10, completed_at: '2026-11-30T18:00:00Z', nombre: 'Invitado' },
      ]
    if (t.includes('WHERE att.id')) return [{ ...intento, id: 8, user_id: 'al2', alumno: 'Ana' }]
    return undefined
  }

  it('junta a los posteriores al mail (no al que lo disparó) y manda con la clave D+1', async () => {
    responder = base(primeros())
    const r = await juntarPendientesDelDia('doc1', '2026-11-30')
    expect(r).toEqual({ estado: 'enviado' })
    expect(enviar.mock.calls[0][0]).toMatchObject({ tipo: 'practico', clave: 'practico|2026-12-01' })
    const plantilla = enviar.mock.calls[0][0].armar({ nombre: 'Laura', urlDeBaja: 'https://ejemplo.test/baja' })
    expect(plantilla.texto).toContain('Ana practicó')
    expect(plantilla.texto).toContain('otro alumno también practicó')
  })

  it('juntar también acepta al docente de prueba con el destino de prueba', async () => {
    responder = base((t) => (t.includes('FROM users WHERE id') ? [{ id: 'doc1', name: 'E2E · Profe', email: 'p@x.com', ejemplo: false }] : primeros()(t)))
    expect(await juntarPendientesDelDia('doc1', '2026-11-30')).toBeNull()
    process.env.MAESTRIA_MAILS_DESTINO_PRUEBA = 'delivered@resend.dev'
    expect(await juntarPendientesDelDia('doc1', '2026-11-30')).toEqual({ estado: 'enviado' })
    enviar.mockClear()
    produccionReal = true
    expect(await juntarPendientesDelDia('doc1', '2026-11-30')).toBeNull()
  })

  it('si la clave D+1 ya está tomada, ya se cubrieron: no hace nada', async () => {
    responder = base(primeros(true))
    expect(await juntarPendientesDelDia('doc1', '2026-11-30')).toBeNull()
    expect(enviar).not.toHaveBeenCalled()
  })

  it('si ese día no salió un mail, no hay nada que juntar', async () => {
    responder = base((t) => (t.includes('SELECT creado_el FROM mails_enviados') ? [] : primeros()(t)))
    expect(await juntarPendientesDelDia('doc1', '2026-11-30')).toBeNull()
    expect(enviar).not.toHaveBeenCalled()
  })

  it('sin la tabla devuelve null', async () => {
    responder = base((t) => (t.includes('FROM mails_enviados') ? Object.assign(new Error('x'), { code: '42P01' }) : undefined))
    expect(await juntarPendientesDelDia('doc1', '2026-11-30')).toBeNull()
  })
})
