import { describe, expect, it } from 'vitest'
import { aQuienSaludar, armarMensaje, deQueEs, fechaParaMensaje, linkDeWhatsApp } from './compartir-tarea'

const LINK = 'https://maestria-edu.vercel.app/aula/7K4P2M'
const base = { nombre: null, temas: ['Límites'], materia: 'Análisis I', link: LINK, hasta: null }

describe('armarMensaje', () => {
  it('con un solo alumno lo saluda por su primer nombre', () => {
    expect(armarMensaje({ ...base, nombre: 'Sofía Ramírez' })).toBe(
      ['Hola Sofía, te dejo una tarea de «Límites».', LINK, 'Entrás con tu nombre, no necesitás cuenta.'].join('\n'),
    )
  })

  it('para varios, el saludo no lleva nombre', () => {
    expect(armarMensaje(base).startsWith('Hola, te dejo una tarea de «Límites».')).toBe(true)
  })

  it('NO dice para cuándo si el docente no puso fecha', () => {
    const mensaje = armarMensaje(base)
    expect(mensaje).not.toMatch(/semana|hasta|tiempo/)
  })

  it('con fecha, dice hasta cuándo con día y fecha', () => {
    expect(armarMensaje({ ...base, hasta: new Date(2026, 11, 11, 23, 59) })).toContain('Tenés tiempo hasta el viernes 11/12.')
  })

  it('el link va solo en su renglón, para que WhatsApp lo vuelva tocable', () => {
    expect(armarMensaje(base).split('\n')[1]).toBe(LINK)
  })

  it('recuerda que se entra sin cuenta', () => {
    expect(armarMensaje(base)).toContain('no necesitás cuenta')
  })

  it('sin emojis ni signos de exclamación', () => {
    expect(armarMensaje({ ...base, nombre: 'Sofía' })).not.toMatch(/[!¡]|\p{Extended_Pictographic}/u)
  })
})

describe('EQB20.2 · tarea programada', () => {
  const ahora = new Date('2026-12-22T12:00:00-03:00')

  it('con apertura futura dice desde cuándo la ve, en hora de Argentina', () => {
    const mensaje = armarMensaje({ ...base, desde: new Date('2026-12-29T12:00:00.000Z') }, ahora)
    expect(mensaje.split('\n')[0]).toBe('Hola, te dejo una tarea de «Límites». Se abre el martes 29/12 a las 09:00.')
  })

  it.each([null, new Date('2026-12-01T09:00:00-03:00')])('con apertura %s, el texto no cambia', (desde) => {
    expect(armarMensaje({ ...base, desde }, ahora)).toBe(armarMensaje(base, ahora))
  })
})

describe('deQueEs', () => {
  it('un tema: su nombre corto, entre comillas y como está escrito', () => {
    expect(deQueEs(['Clases de palabras: sustantivos propios y comunes.'], 'Lengua')).toBe('«Clases de palabras»')
    expect(deQueEs(['El cuento'], 'Lengua')).toBe('«El cuento»')
  })

  it('dos temas: los dos', () => {
    expect(deQueEs(['Límites', 'Derivadas'], 'Análisis I')).toBe('«Límites» y «Derivadas»')
  })

  it('tres o más: la materia, porque la lista no entra en una frase', () => {
    expect(deQueEs(['Límites', 'Derivadas', 'Integrales'], 'Análisis I')).toBe('Análisis I')
  })

  it('sin temas: la materia', () => {
    expect(deQueEs([], 'Física')).toBe('Física')
  })

  it('dos temas que se acortan a lo mismo cuentan como uno', () => {
    expect(deQueEs(['El verbo. Tiempo pasado', 'El verbo. Tiempo futuro'], 'Lengua')).toBe('«El verbo»')
  })
})

describe('fechaParaMensaje', () => {
  it('día de la semana y fecha, sin año', () => {
    expect(fechaParaMensaje(new Date('2026-11-15T12:00:00-03:00'))).toBe('el domingo 15/11')
  })
  it('LS350 · un plazo de las 23:59 de Argentina sigue siendo ese día aunque el servidor esté en UTC', () => {
    // 23:59 AR del viernes 11/12 = 02:59 UTC del sábado 12/12.
    expect(fechaParaMensaje(new Date('2026-12-12T02:59:00.000Z'))).toBe('el viernes 11/12')
  })
})

describe('linkDeWhatsApp', () => {
  it('lleva el mensaje codificado, con sus saltos de línea', () => {
    const link = linkDeWhatsApp('Hola Sofía\nhttps://x.test/aula/ABC234')
    expect(link.startsWith('https://wa.me/?text=')).toBe(true)
    expect(decodeURIComponent(link.split('text=')[1])).toBe('Hola Sofía\nhttps://x.test/aula/ABC234')
  })
})

describe('aQuienSaludar', () => {
  it('sólo nombra si hay exactamente una persona', () => {
    expect(aQuienSaludar([{ nombre: 'Sofía Ramírez' }])).toBe('Sofía Ramírez')
    expect(aQuienSaludar([{ nombre: 'Sofía' }, { nombre: 'Tomás' }])).toBeNull()
    expect(aQuienSaludar([])).toBeNull()
  })
})
