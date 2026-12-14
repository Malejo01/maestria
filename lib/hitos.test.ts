import { describe, expect, it } from 'vitest'
import { consentimientoDeLaCookie, datosDeRegistroDeLaCookie, EVENTO_A_HITO, esHito, generaHitos, HITOS, hitoDelEvento, NOMBRE_DEL_HITO } from './hitos'
import { leerCookieDeOrigen } from './origen'

const docente = { esAdmin: false, esInvitado: false, esEjemplo: false, rol: 'DOCENTE' }

describe('la lista de hitos', () => {
  it('son los siete de la 064, en orden, y todos tienen nombre', () => {
    expect(HITOS).toEqual(['registro', 'primera_materia', 'primer_alumno', 'primera_tarea', 'primera_entrega', 'activado', 'primer_pago'])
    for (const h of HITOS) expect(NOMBRE_DEL_HITO[h]).toBeTruthy()
    expect(esHito('activado')).toBe(true)
    expect(esHito('otro')).toBe(false)
  })
  it('cada evento va a un hito válido', () => {
    expect(hitoDelEvento('pago_aprobado')).toBe('primer_pago')
    for (const h of Object.values(EVENTO_A_HITO)) expect(esHito(h)).toBe(true)
  })
})

describe('quién no genera hitos', () => {
  it('un docente común, sí', () => {
    for (const h of HITOS) expect(generaHitos(docente, h)).toBe(true)
  })
  it('un admin no', () => {
    for (const h of HITOS) expect(generaHitos({ ...docente, esAdmin: true }, h)).toBe(false)
  })
  it('un invitado no', () => {
    for (const h of HITOS) expect(generaHitos({ ...docente, esInvitado: true }, h)).toBe(false)
  })
  it('un usuario de ejemplo no, ni lo que pasa en datos de ejemplo', () => {
    expect(generaHitos({ ...docente, esEjemplo: true }, 'primera_tarea')).toBe(false)
    expect(generaHitos({ ...docente, datoDeEjemplo: true }, 'primer_alumno')).toBe(false)
  })
  it('sólo los docentes tienen hitos; el registro es anterior al rol', () => {
    expect(generaHitos({ ...docente, rol: 'ALUMNO' }, 'primera_tarea')).toBe(false)
    expect(generaHitos({ ...docente, rol: null }, 'registro')).toBe(true)
  })
})

describe('los datos del registro', () => {
  it('de una cookie nueva con UTM', () => {
    const o = leerCookieDeOrigen('meta|AD-PRUEBA|2026-12-07|meta|cpc|ad-prueba')
    expect(datosDeRegistroDeLaCookie(o)).toEqual({ canal: 'meta', ref: 'AD-PRUEBA', utmSource: 'meta', utmMedium: 'cpc', utmCampaign: 'ad-prueba', utmContent: null })
  })
  it('de una cookie vieja, sin UTM', () => {
    expect(datosDeRegistroDeLaCookie(leerCookieDeOrigen('wa|MAURO|2026-11-23'))).toEqual({ canal: 'wa', ref: 'MAURO', utmSource: null, utmMedium: null, utmCampaign: null, utmContent: null })
  })
  it('sin cookie, todo vacío', () => {
    expect(datosDeRegistroDeLaCookie(null).canal).toBeNull()
  })
})

describe('consentimiento de cookies', () => {
  it('sólo «si» cuenta', () => {
    expect(consentimientoDeLaCookie('si')).toBe(true)
    for (const v of ['no', '', 'SI', 'true', null, undefined]) expect(consentimientoDeLaCookie(v)).toBe(false)
  })
})
