import { describe, expect, it } from 'vitest'
import {
  avisoDeExamenQueCorresponde, avisosDeExamenCerca, avisosDeInvitadosSinEntrar, cuandoRinde, examenMasCercano,
  inicioDelAvisoDeExamen, momentoDelAvisoDeInvitacion, type AlumnoParaExamen, type InvitacionParaAvisar,
} from './avisos-ay'

const lectura = { vistoEl: null, puedeMarcar: true }
const SITIO = 'https://sitio.ejemplo.test/'

const inv = (creadaEl: string, extra: Partial<InvitacionParaAvisar> = {}): InvitacionParaAvisar => ({
  id: 7, nombre: 'Lucía Pérez', grupoNombre: 'Matemática 3.º B', codigo: 'ABC123', creadaEl, ...extra,
})

describe('AY2 · invitados que no entraron', () => {
  const creada = '2026-12-01T12:00:00.000Z'
  it('a las 48 h exactas ya avisa; un minuto antes, no', () => {
    expect(momentoDelAvisoDeInvitacion(creada)).toBe(new Date('2026-12-03T12:00:00.000Z').getTime())
    expect(avisosDeInvitadosSinEntrar([inv(creada)], new Date('2026-12-03T11:59:00Z'), lectura, SITIO)).toHaveLength(0)
    expect(avisosDeInvitadosSinEntrar([inv(creada)], new Date('2026-12-03T12:00:00Z'), lectura, SITIO)).toHaveLength(1)
  })
  it('título, detalle, ficha y WhatsApp con el link del grupo', () => {
    const [a] = avisosDeInvitadosSinEntrar([inv(creada)], new Date('2026-12-04T12:00:00Z'), lectura, SITIO)
    expect(a.tipo).toBe('invitadoSinEntrar')
    expect(a.titulo).toBe('Lucía todavía no entró')
    expect(a.detalle).toBe('Matemática 3.º B · lo sumaste hace 3 días')
    expect(a.href).toBe('/teacher/alumnos/invitacion/7')
    expect(a.accion?.externa).toBe(true)
    expect(a.accion?.etiqueta).toBe('Mandarle el link')
    const url = new URL(a.accion!.href)
    expect(url.origin + url.pathname).toBe('https://wa.me/')
    expect(url.searchParams.get('text')).toContain('https://sitio.ejemplo.test/aula/ABC123')
    expect(url.searchParams.get('text')).toContain('Hola Lucía')
  })
  it('la clave es estable: el mismo aviso en dos lecturas tiene la misma clave, y cada invitación la suya', () => {
    const a = avisosDeInvitadosSinEntrar([inv(creada)], new Date('2026-12-04T12:00:00Z'), lectura, SITIO)[0]
    const b = avisosDeInvitadosSinEntrar([inv(creada)], new Date('2026-12-06T09:00:00Z'), lectura, SITIO)[0]
    expect(a.clave).toBe(b.clave)
    expect(a.fecha).toBe(b.fecha) // la fecha es cuando le tocó, no la de la lectura
    const dos = avisosDeInvitadosSinEntrar([inv(creada), inv(creada, { id: 8 })], new Date('2026-12-04T12:00:00Z'), lectura, SITIO)
    expect(new Set(dos.map((x) => x.clave)).size).toBe(2)
  })
  it('sin invitaciones, nada; y las muy viejas (más de 14 días desde que tocaban) se dan por perdidas', () => {
    expect(avisosDeInvitadosSinEntrar([], new Date(), lectura, SITIO)).toEqual([])
    expect(avisosDeInvitadosSinEntrar([inv(creada)], new Date('2026-12-30T12:00:00Z'), lectura, SITIO)).toHaveLength(0)
  })
  it('una fecha inválida no rompe', () => {
    expect(avisosDeInvitadosSinEntrar([inv('no es una fecha')], new Date(), lectura, SITIO)).toEqual([])
  })
  it('no leído si tocó después de la última vez que miró la campanita', () => {
    const l = { vistoEl: '2026-12-03T13:00:00.000Z', puedeMarcar: true }
    expect(avisosDeInvitadosSinEntrar([inv(creada)], new Date('2026-12-04T12:00:00Z'), l, SITIO)[0].noLeido).toBe(false)
    expect(avisosDeInvitadosSinEntrar([inv(creada)], new Date('2026-12-04T12:00:00Z'), { ...l, vistoEl: '2026-12-03T11:00:00.000Z' }, SITIO)[0].noLeido).toBe(true)
  })
})

describe('AY3 · examen cercano', () => {
  // Hoy: miércoles 2026-12-09, 10:00 en Argentina.
  const ahora = new Date('2026-12-09T13:00:00Z')
  const alumno = (extra: Partial<AlumnoParaExamen> = {}): AlumnoParaExamen => ({
    clave: 'alumno-u1', nombre: 'Juan Gómez', href: '/teacher/alumnos/u1', fechas: ['2026-12-11'], tema: 'Fracciones: suma y resta', pendiente: false, ...extra,
  })

  it('qué aviso corresponde según los días', () => {
    expect(avisoDeExamenQueCorresponde(8)).toBeNull()
    expect(avisoDeExamenQueCorresponde(7)).toBe(7)
    expect(avisoDeExamenQueCorresponde(3)).toBe(7)
    expect(avisoDeExamenQueCorresponde(2)).toBe(2)
    expect(avisoDeExamenQueCorresponde(0)).toBe(2)
    expect(avisoDeExamenQueCorresponde(-1)).toBeNull()
  })
  it('usa el día de Argentina: a las 22 h de allá (01 UTC del día siguiente) el examen de «mañana» sigue siendo mañana', () => {
    const noche = new Date('2026-12-10T01:30:00Z') // miércoles 22:30 en Argentina
    const [a] = avisosDeExamenCerca([alumno({ fechas: ['2026-12-10'] })], noche, lectura)
    expect(a.titulo).toBe('Juan rinde mañana y le cuesta «Fracciones»')
  })
  it('a 2 días: título con el día de la semana y el tema corto', () => {
    const [a] = avisosDeExamenCerca([alumno()], ahora, lectura)
    expect(a.tipo).toBe('examenCerca')
    expect(a.titulo).toBe('Juan rinde el viernes y le cuesta «Fracciones»')
    expect(a.detalle).toBe('Su tema más flojo hoy: Fracciones: suma y resta')
    expect(a.href).toBe('/teacher/alumnos/u1')
    expect(a.accion?.href).toBe('/teacher/alumnos/u1')
    expect(a.clave).toBe('examen-cerca|alumno-u1|2026-12-11|2')
    expect(a.fecha).toBe('2026-12-09T03:00:00.000Z')
  })
  it('a 7 días: otro aviso (otra clave), con la fecha para no confundir el día de la semana', () => {
    const [a] = avisosDeExamenCerca([alumno({ fechas: ['2026-12-16'] })], ahora, lectura)
    expect(a.clave).toBe('examen-cerca|alumno-u1|2026-12-16|7')
    expect(a.titulo).toBe('Juan rinde el miércoles 16/12 y le cuesta «Fracciones»')
    expect(a.fecha).toBe('2026-12-09T03:00:00.000Z')
  })
  it('entre los dos hitos hay uno solo por vez: nunca los dos juntos', () => {
    for (let dias = 0; dias <= 7; dias++) {
      const fecha = new Date(Date.UTC(2026, 11, 9 + dias)).toISOString().slice(0, 10)
      expect(avisosDeExamenCerca([alumno({ fechas: [fecha] })], ahora, lectura)).toHaveLength(1)
    }
  })
  it('hoy y mañana', () => {
    expect(cuandoRinde('2026-12-09', 0)).toBe('hoy')
    expect(cuandoRinde('2026-12-10', 1)).toBe('mañana')
  })
  it('sin examen, con examen lejano, pasado o sin ficha: nada', () => {
    expect(avisosDeExamenCerca([alumno({ fechas: [null] })], ahora, lectura)).toEqual([])
    expect(avisosDeExamenCerca([alumno({ fechas: ['2026-12-20'] })], ahora, lectura)).toEqual([])
    expect(avisosDeExamenCerca([alumno({ fechas: ['2026-12-01'] })], ahora, lectura)).toEqual([])
    expect(avisosDeExamenCerca([alumno({ href: null })], ahora, lectura)).toEqual([])
  })
  it('con varias fechas toma la próxima, no la pasada', () => {
    expect(examenMasCercano(['2026-12-01', '2027-02-10', '2026-12-11', null], ahora)).toBe('2026-12-11')
  })
  it('sin tema flojo: el título no inventa uno; un invitado que no entró lo dice', () => {
    expect(avisosDeExamenCerca([alumno({ tema: null })], ahora, lectura)[0].titulo).toBe('Juan rinde el viernes')
    expect(avisosDeExamenCerca([alumno({ tema: null })], ahora, lectura)[0].detalle).toContain('mirá su ficha')
    const pendiente = avisosDeExamenCerca([alumno({ pendiente: true, tema: 'X' })], ahora, lectura)[0]
    expect(pendiente.titulo).toBe('Juan rinde el viernes')
    expect(pendiente.detalle).toContain('Todavía no entró')
  })
  it('la clave no cambia entre lecturas del mismo día ni del día siguiente (mismo hito)', () => {
    const a = avisosDeExamenCerca([alumno({ fechas: ['2026-12-16'] })], ahora, lectura)[0]
    const b = avisosDeExamenCerca([alumno({ fechas: ['2026-12-16'] })], new Date('2026-12-10T15:00:00Z'), lectura)[0]
    expect(a.clave).toBe(b.clave)
  })
  it('el inicio del aviso es a las 00:00 de Argentina, n días antes', () => {
    expect(inicioDelAvisoDeExamen('2026-12-11', 2)).toBe('2026-12-09T03:00:00.000Z')
  })
})

describe('AY5 · nombres repetidos en la campanita', () => {
  it('dos Ernesto sin entrar se distinguen en el título (inicial del apellido) y el mensaje sigue saludando por el nombre', () => {
    const ahora = new Date('2026-12-09T13:00:00Z')
    const lectura = { vistoEl: null, puedeMarcar: true } as never
    const avisos = avisosDeInvitadosSinEntrar(
      [
        { id: 1, nombre: 'Ernesto Gómez', grupoNombre: 'Lengua', codigo: 'A', creadaEl: '2026-12-05T12:00:00.000Z' },
        { id: 2, nombre: 'Ernesto Luna', grupoNombre: 'Lengua', codigo: 'A', creadaEl: '2026-12-05T12:00:00.000Z' },
        { id: 3, nombre: 'Zulema Paz', grupoNombre: 'Lengua', codigo: 'A', creadaEl: '2026-12-05T12:00:00.000Z' },
      ],
      ahora,
      lectura,
      'https://x.test',
    )
    expect(avisos.map((a) => a.titulo)).toEqual(['Ernesto G. todavía no entró', 'Ernesto L. todavía no entró', 'Zulema todavía no entró'])
  })
})
