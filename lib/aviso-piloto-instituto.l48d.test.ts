import { describe, expect, it } from 'vitest'
import { avisoDelFinDelPiloto } from './aviso-piloto-instituto'
import { cuentaParaElPlanDeLaDocente } from './plan-del-curso'

/** L48-7 (J4) · Los bordes del aviso y de la cuenta, en hora de Argentina (UTC-3). */
const ENV = { MAESTRIA_PILOTO_GRATIS_HASTA: '2027-03-15' }
const ar = (dia: string, hora = '12:00') => new Date(`${dia}T${hora}:00-03:00`)

describe('avisoDelFinDelPiloto', () => {
  it('el 27/2 todavía no avisa, ni a última hora', () => {
    expect(avisoDelFinDelPiloto(ENV, ar('2027-02-27', '23:59'))).toBeNull()
  })
  it('del 28/2 (desde las 0:00) al 15/3 (hasta las 23:59) avisa', () => {
    const esperado = { ultimoDiaGratis: '2027-03-15', primerDiaEnElPlan: '2027-03-16' }
    for (const cuando of [ar('2027-02-28', '00:00'), ar('2027-03-01'), ar('2027-03-15', '23:59')]) {
      expect(avisoDelFinDelPiloto(ENV, cuando)).toEqual(esperado)
    }
  })
  it('desde el 16/3 ya no avisa', () => {
    expect(avisoDelFinDelPiloto(ENV, ar('2027-03-16', '00:00'))).toBeNull()
  })
  it('sin la variable o con una fecha ilegible no avisa', () => {
    expect(avisoDelFinDelPiloto({}, ar('2027-03-01'))).toBeNull()
    expect(avisoDelFinDelPiloto({ MAESTRIA_PILOTO_GRATIS_HASTA: '2027-02-31' }, ar('2027-02-28'))).toBeNull()
  })
})

describe('los cursos del instituto en el plan personal', () => {
  const delInstituto = { delInstituto: true }
  it('el 15/3 todavía no cuentan y el 16/3 sí', () => {
    expect(cuentaParaElPlanDeLaDocente(delInstituto, ENV, ar('2027-03-15', '23:59'))).toBe(false)
    expect(cuentaParaElPlanDeLaDocente(delInstituto, ENV, ar('2027-03-16', '00:00'))).toBe(true)
  })
})
