import { describe, expect, it } from 'vitest'
import type { AlumnoParaExamen, InvitacionParaAvisar } from './avisos-ay'
import { armarMail, type DatosDeMail } from './email/plantillas'
import { preferenciaDe, quiereRecibir, PREFERENCIAS_POR_DEFECTO } from './email/tipos'
import { alumnosEnUnHitoDeExamen, invitacionesQueCumplieronEnElDia, lineasDeExamen, mailDeSeguimientoPrendido, nombresDeInvitados } from './mails-seguimiento'

describe('las válvulas', () => {
  it('sin MAESTRIA_MAILS_ACTIVOS o sin la variable del tipo, no se manda nada', () => {
    expect(mailDeSeguimientoPrendido({}, 'invitado_sin_entrar')).toBe(false)
    expect(mailDeSeguimientoPrendido({ MAESTRIA_MAILS_ACTIVOS: '1' }, 'invitado_sin_entrar')).toBe(false)
    expect(mailDeSeguimientoPrendido({ MAESTRIA_MAIL_INVITADO_SIN_ENTRAR: '1' }, 'invitado_sin_entrar')).toBe(false)
    expect(mailDeSeguimientoPrendido({ MAESTRIA_MAILS_ACTIVOS: '1', MAESTRIA_MAIL_INVITADO_SIN_ENTRAR: 'si' }, 'invitado_sin_entrar')).toBe(false)
    expect(mailDeSeguimientoPrendido({ MAESTRIA_MAILS_ACTIVOS: '1', MAESTRIA_MAIL_INVITADO_SIN_ENTRAR: '1' }, 'invitado_sin_entrar')).toBe(true)
  })
  it('cada tipo tiene la suya: prender uno no prende el otro', () => {
    const env = { MAESTRIA_MAILS_ACTIVOS: '1', MAESTRIA_MAIL_EXAMEN_CERCA: '1' }
    expect(mailDeSeguimientoPrendido(env, 'examen_cerca')).toBe(true)
    expect(mailDeSeguimientoPrendido(env, 'invitado_sin_entrar')).toBe(false)
  })
  it('van con la preferencia «semanal» y respetan la baja total', () => {
    expect(preferenciaDe('invitado_sin_entrar')).toBe('semanal')
    expect(preferenciaDe('examen_cerca')).toBe('semanal')
    expect(quiereRecibir({ ...PREFERENCIAS_POR_DEFECTO, semanal: false }, 'examen_cerca')).toBe('preferencia_apagada')
    expect(quiereRecibir({ ...PREFERENCIAS_POR_DEFECTO, bajaTotalEl: '2026-12-01T00:00:00Z' }, 'invitado_sin_entrar')).toBe('baja_total')
  })
})

const inv = (id: number, creadaEl: string): InvitacionParaAvisar => ({ id, nombre: 'Lucía Pérez', grupoNombre: '3.º B', codigo: 'ABC123', creadaEl })

describe('invitados que cumplieron 48 h en el día', () => {
  const ahora = new Date('2026-12-05T13:00:00Z')
  it('entra la que cumplió en las últimas 24 h; no la de antes ni la que todavía no', () => {
    const cumplio = inv(1, '2026-12-03T20:00:00Z') // 48 h → 2026-12-05T20:00Z: todavía no
    const justo = inv(2, '2026-12-03T13:00:00Z') // cumple exactamente ahora
    const ayer = inv(3, '2026-12-02T15:00:00Z') // cumplió ayer a las 15 h
    const vieja = inv(4, '2026-12-02T12:00:00Z') // cumplió hace más de 24 h
    expect(invitacionesQueCumplieronEnElDia([cumplio, justo, ayer, vieja], ahora).map((i) => i.id)).toEqual([2, 3])
  })
  it('una invitación entra en un solo día (corridas a la misma hora, 24 h aparte)', () => {
    const i = inv(1, '2026-12-03T13:00:00Z')
    const hoy = invitacionesQueCumplieronEnElDia([i], new Date('2026-12-05T13:00:00Z'))
    const manana = invitacionesQueCumplieronEnElDia([i], new Date('2026-12-06T13:00:00Z'))
    expect(hoy).toHaveLength(1)
    expect(manana).toHaveLength(0)
  })
  it('los nombres para el mail llevan el grupo', () => {
    expect(nombresDeInvitados([inv(1, '2026-12-03T13:00:00Z')])).toEqual(['Lucía (3.º B)'])
  })
})

describe('examen cercano: sólo el día del hito', () => {
  const ahora = new Date('2026-12-09T13:00:00Z') // miércoles
  const alumno = (fecha: string, extra: Partial<AlumnoParaExamen> = {}): AlumnoParaExamen => ({
    clave: 'alumno-u1', nombre: 'Juan Gómez', href: '/teacher/alumnos/u1', fechas: [fecha], tema: 'Fracciones: suma', pendiente: false, ...extra,
  })
  it('exactamente a 7 y a 2 días; ni a 3, ni a 1, ni a 8', () => {
    const dias = (n: number) => new Date(Date.UTC(2026, 11, 9 + n)).toISOString().slice(0, 10)
    const quien = (n: number) => alumnosEnUnHitoDeExamen([alumno(dias(n))], ahora).length
    expect([8, 7, 3, 2, 1, 0].map(quien)).toEqual([0, 1, 0, 1, 0, 0])
  })
  it('la línea del mail', () => {
    expect(lineasDeExamen(alumnosEnUnHitoDeExamen([alumno('2026-12-11')], ahora))).toEqual(['Juan rinde el viernes · le falta Fracciones'])
    expect(lineasDeExamen(alumnosEnUnHitoDeExamen([alumno('2026-12-11', { tema: null })], ahora))).toEqual(['Juan rinde el viernes'])
  })
  it('sin examen o sin ficha, nada', () => {
    expect(alumnosEnUnHitoDeExamen([{ ...alumno('2026-12-11'), fechas: [null] }], ahora)).toEqual([])
    expect(alumnosEnUnHitoDeExamen([alumno('2026-12-11', { href: null })], ahora)).toEqual([])
  })
})

describe('las plantillas de los dos mails', () => {
  const baja = { urlDeBaja: 'https://sitio.ejemplo.test/baja?t=1' }
  const casos: DatosDeMail[] = [
    { tipo: 'invitado_sin_entrar', nombres: ['Lucía <b>(3.º B)</b>', 'Beto (3.º B)'], nombre: 'Mónica Díaz', urlDelBoton: 'https://sitio.ejemplo.test/teacher' },
    { tipo: 'examen_cerca', lineas: ['Juan rinde el viernes · le falta Fracciones'], nombre: 'Mónica Díaz', urlDelBoton: 'https://sitio.ejemplo.test/teacher' },
  ]
  for (const datos of casos) {
    it(`${datos.tipo}: un botón, baja con un clic, sin imágenes y con todo escapado`, () => {
      const m = armarMail(datos, baja)
      expect(m.html.match(/<a /g)).toHaveLength(2) // el botón y la baja
      expect(m.html).not.toContain('<img')
      expect(m.html).not.toContain('<b>')
      expect(m.texto).toContain('No quiero recibir estos mails')
      expect(m.texto).toContain(baja.urlDeBaja)
      expect(m.texto).toContain('Hola Mónica')
      expect(m.asunto.length).toBeGreaterThan(5)
    })
  }
  it('el asunto concuerda en singular y plural', () => {
    const uno = armarMail({ tipo: 'invitado_sin_entrar', nombres: ['A'], urlDelBoton: 'https://x.test' }, baja)
    const dos = armarMail({ tipo: 'invitado_sin_entrar', nombres: ['A', 'B'], urlDelBoton: 'https://x.test' }, baja)
    expect(uno.asunto).toBe('1 alumno todavía no entró a MaestrIA')
    expect(dos.asunto).toBe('2 alumnos todavía no entraron a MaestrIA')
  })
})
