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

describe('invitados que cumplieron 48 h el día argentino anterior', () => {
  // Corrida del 05/12 a las 10:00 en Argentina (13:00 UTC). El día anterior es el 04/12 argentino: de 03:00Z a 03:00Z.
  const ahora = new Date('2026-12-05T13:00:00Z')
  it('entran las que cumplieron durante el 04/12 (hora argentina); no las del 03/12 ni las del 05/12', () => {
    const a = inv(1, '2026-12-02T03:00:00Z') // cumple 04/12 00:00 AR: entra
    const b = inv(2, '2026-12-03T02:59:00Z') // cumple 05/12 02:59Z = 04/12 23:59 AR: entra
    const c = inv(3, '2026-12-03T03:00:00Z') // cumple 05/12 00:00 AR: es de la corrida de mañana
    const d = inv(4, '2026-12-02T02:59:00Z') // cumplió el 03/12 23:59 AR: ya fue de la corrida de ayer
    expect(invitacionesQueCumplieronEnElDia([a, b, c, d], ahora).map((i) => i.id)).toEqual([1, 2])
  })
  it('no depende de la hora del cron: a las 00:05 o a las 23:55 de Argentina, el mismo grupo', () => {
    const i = inv(1, '2026-12-02T15:00:00Z')
    for (const hora of ['2026-12-05T03:05:00Z', '2026-12-05T13:00:00Z', '2026-12-06T02:55:00Z']) {
      expect(invitacionesQueCumplieronEnElDia([i], new Date(hora))).toHaveLength(1)
    }
  })
  it('cada invitación entra en exactamente un mail diario', () => {
    const i = inv(1, '2026-12-02T15:00:00Z')
    const dias = Array.from({ length: 6 }, (_, n) => new Date(Date.UTC(2026, 11, 3 + n, 13)))
    expect(dias.filter((d) => invitacionesQueCumplieronEnElDia([i], d).length === 1)).toHaveLength(1)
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

describe('AY5 · lineasDeExamen con dos alumnos del mismo nombre de pila', () => {
  it('se distinguen con la inicial del apellido y a nadie se le quita su línea', () => {
    const al = (clave: string, nombre: string) => ({ alumno: { clave, nombre, href: '/x', fechas: ['2026-12-11'], tema: null, pendiente: true }, fecha: '2026-12-11', dias: 2 })
    const lineas = lineasDeExamen([al('a1', 'Ana Paz'), al('a2', 'Ana Luna'), al('j1', 'Juan Gómez')] as never)
    expect(lineas.map((l) => l.split(' rinde')[0])).toEqual(['Ana P.', 'Ana L.', 'Juan'])
  })
})
