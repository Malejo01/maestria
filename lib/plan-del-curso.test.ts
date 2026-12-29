import { describe, expect, it } from 'vitest'
import { cuentaParaElPlanDeLaDocente } from './plan-del-curso'

const env = { MAESTRIA_PILOTO_GRATIS_HASTA: '2027-03-15' }
const delInstituto = { delInstituto: true }
const propio = { delInstituto: false }

describe('L40-c (H4) · si un curso cuenta para el plan de la docente', () => {
  it('un curso del instituto dentro del piloto no cuenta, hasta el 15/3 inclusive en hora argentina', () => {
    expect(cuentaParaElPlanDeLaDocente(delInstituto, env, new Date('2026-12-28T12:00:00Z'))).toBe(false)
    expect(cuentaParaElPlanDeLaDocente(delInstituto, env, new Date('2027-03-16T02:59:00Z'))).toBe(false)
  })
  it('pasado el piloto, la regla de siempre', () => {
    expect(cuentaParaElPlanDeLaDocente(delInstituto, env, new Date('2027-03-16T03:01:00Z'))).toBe(true)
  })
  it('un curso propio cuenta siempre', () => {
    expect(cuentaParaElPlanDeLaDocente(propio, env, new Date('2026-12-28T12:00:00Z'))).toBe(true)
    expect(cuentaParaElPlanDeLaDocente(propio, {}, new Date('2026-12-28T12:00:00Z'))).toBe(true)
  })
  it('sin variable o ilegible el piloto sigue', () => {
    for (const e of [{}, { MAESTRIA_PILOTO_GRATIS_HASTA: '15/3/2027' }, { MAESTRIA_PILOTO_GRATIS_HASTA: '2027-02-30' }]) {
      expect(cuentaParaElPlanDeLaDocente(delInstituto, e, new Date('2028-01-01T12:00:00Z'))).toBe(false)
    }
  })
})
