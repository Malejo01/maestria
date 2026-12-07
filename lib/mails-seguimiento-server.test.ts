import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  consultas: 0,
  tiene054: true,
}))

vi.mock('@/lib/db', () => ({ sql: vi.fn(async () => { m.consultas++; return [] }) }))
vi.mock('@/lib/email/preferencias-server', () => ({ tieneLa054: vi.fn(async () => m.tiene054) }))
vi.mock('@/lib/email/enviar-server', () => ({ enviarMailAlDocente: vi.fn() }))
vi.mock('@/lib/alumnos-docente-server', () => ({ invitacionesSinUsarDelDocente: vi.fn(async () => []), leerExamenesCercanos: vi.fn(async () => []) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { enviarMailAlDocente } from '@/lib/email/enviar-server'
import { correrMailsDeSeguimiento } from './mails-seguimiento-server'

const ahora = new Date('2026-12-09T13:00:00Z')

beforeEach(() => {
  m.consultas = 0
  m.tiene054 = true
  vi.mocked(enviarMailAlDocente).mockClear()
})

describe('correrMailsDeSeguimiento: las válvulas', () => {
  it('sin MAESTRIA_MAILS_ACTIVOS no hace ni una consulta ni manda nada', async () => {
    const r = await correrMailsDeSeguimiento(ahora, { MAESTRIA_MAIL_INVITADO_SIN_ENTRAR: '1', MAESTRIA_MAIL_EXAMEN_CERCA: '1' }, 50)
    expect(m.consultas).toBe(0)
    expect(r.intentos).toBe(0)
    expect(enviarMailAlDocente).not.toHaveBeenCalled()
  })
  it('con los mails prendidos pero sin la variable de cada tipo, tampoco', async () => {
    await correrMailsDeSeguimiento(ahora, { MAESTRIA_MAILS_ACTIVOS: '1' }, 50)
    expect(m.consultas).toBe(0)
    expect(enviarMailAlDocente).not.toHaveBeenCalled()
  })
  it('sin la 054 no consulta docentes', async () => {
    m.tiene054 = false
    await correrMailsDeSeguimiento(ahora, { MAESTRIA_MAILS_ACTIVOS: '1', MAESTRIA_MAIL_EXAMEN_CERCA: '1' }, 50)
    expect(m.consultas).toBe(0)
  })
  it('con una variable prendida mira sólo ese tipo y, sin candidatos, no manda nada', async () => {
    const r = await correrMailsDeSeguimiento(ahora, { MAESTRIA_MAILS_ACTIVOS: '1', MAESTRIA_MAIL_EXAMEN_CERCA: '1' }, 50)
    expect(m.consultas).toBe(2) // sólo las de exámenes (preparación y ficha)
    expect(r.examen_cerca).toEqual({ enviados: 0, omitidos: 0, errores: 0 })
    expect(enviarMailAlDocente).not.toHaveBeenCalled()
  })
})
