import { beforeEach, describe, expect, it, vi } from 'vitest'

const { capturas } = vi.hoisted(() => ({
  capturas: [] as { tags: Record<string, string>; contextos: Record<string, unknown>; mensaje: string }[],
}))
vi.mock('@sentry/nextjs', () => ({
  withScope: (fn: (scope: unknown) => void) => {
    const s = { tags: {} as Record<string, string>, contextos: {} as Record<string, unknown>, mensaje: '' }
    capturas.push(s)
    fn({
      setLevel: () => {},
      setTag: (k: string, v: string) => (s.tags[k] = v),
      setContext: (k: string, v: unknown) => (s.contextos[k] = v),
      setFingerprint: () => {},
    })
  },
  captureException: (e: Error) => {
    capturas[capturas.length - 1].mensaje = e.message
  },
}))

import { avisarMitadDelTopeDeInvitados, captureGuestJoinCapReached, olvidarAvisoDeInvitados } from './observability'

beforeEach(() => {
  capturas.length = 0
  olvidarAvisoDeInvitados()
})

describe('captureGuestJoinCapReached · LS327d', () => {
  it('por carrera: lleva el tag y no inventa un conteo', () => {
    captureGuestJoinCapReached({ classroomId: 71, limit: 20, porCarrera: true })
    expect(capturas[0].tags).toMatchObject({ error_kind: 'guest_join_cap', classroom_id: '71', por_carrera: 'true' })
    expect(capturas[0].contextos.tope_invitados).toEqual({ tope: 20 })
  })

  it('con conteo real: lo lleva y no marca carrera', () => {
    captureGuestJoinCapReached({ classroomId: 72, newGuests: 20, limit: 20 })
    expect(capturas[0].tags.por_carrera).toBeUndefined()
    expect(capturas[0].contextos.tope_invitados).toEqual({ invitadosNuevos: 20, tope: 20 })
  })
})

describe('avisarMitadDelTopeDeInvitados · LS327d', () => {
  it('con una fecha inválida no lanza: usa la hora de ahora y avisa', () => {
    expect(() => avisarMitadDelTopeDeInvitados({ spentUsd: 2, budgetUsd: 3 }, Number.NaN)).not.toThrow()
    expect(capturas).toHaveLength(1)
  })

  it('con una fecha válida avisa una vez por día', () => {
    const dia = Date.UTC(2026, 11, 11, 12)
    expect(avisarMitadDelTopeDeInvitados({ spentUsd: 2, budgetUsd: 3 }, dia)).toBe(true)
    expect(avisarMitadDelTopeDeInvitados({ spentUsd: 2, budgetUsd: 3 }, dia + 1000)).toBe(false)
    expect(capturas).toHaveLength(1)
  })

  it('por debajo de la mitad no avisa', () => {
    expect(avisarMitadDelTopeDeInvitados({ spentUsd: 1, budgetUsd: 3 })).toBe(false)
  })
})
