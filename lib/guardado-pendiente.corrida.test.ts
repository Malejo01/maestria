import { describe, expect, it } from 'vitest'
import { idDelIntentoDeLaCorrida } from './guardado-pendiente'

describe('idDelIntentoDeLaCorrida · LS377', () => {
  it('la misma corrida da el mismo id: al volver atrás no se crea un segundo intento', () => {
    expect(idDelIntentoDeLaCorrida('2026-12-12T10:00:00.000Z')).toBe(idDelIntentoDeLaCorrida('2026-12-12T10:00:00.000Z'))
  })
  it('otra corrida, otro id', () => {
    expect(idDelIntentoDeLaCorrida('2026-12-12T10:00:00.000Z')).not.toBe(idDelIntentoDeLaCorrida('2026-12-12T11:00:00.000Z'))
  })
  it('sin fecha de inicio (vista previa) cada llamada da uno nuevo', () => {
    expect(idDelIntentoDeLaCorrida(null)).not.toBe(idDelIntentoDeLaCorrida(null))
  })
})
