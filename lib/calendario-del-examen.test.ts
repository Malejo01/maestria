import { describe, expect, it } from 'vitest'
import { armarCalendario, escaparTexto, plegarLinea } from './calendario-del-examen'

// 20/12/2026, 12:00 en Argentina.
const HOY = new Date('2026-12-20T15:00:00Z')
const base = { materiaId: 7, materia: 'Biología', fechaExamen: '2027-01-09', origen: 'https://maestria-edu.vercel.app', hoy: HOY }

/** Las líneas ya desplegadas (se une la continuación). */
const lineas = (ics: string) => ics.replace(/\r\n /g, '').split('\r\n').filter(Boolean)
const eventos = (ics: string) => ics.split('BEGIN:VEVENT').length - 1

describe('armarCalendario (CG1)', () => {
  it('usa CRLF y cierra el calendario', () => {
    const ics = armarCalendario(base)
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true)
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true)
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/)
    expect(ics).not.toContain('VTIMEZONE')
  })

  it('el examen es de día completo, termina al día siguiente y avisa el día anterior', () => {
    const l = lineas(armarCalendario(base))
    expect(l).toContain('UID:autodidacta-7-examen@maestria-edu.vercel.app')
    expect(l).toContain('DTSTART;VALUE=DATE:20270109')
    expect(l).toContain('DTEND;VALUE=DATE:20270110')
    expect(l).toContain('SUMMARY:Examen de Biología')
    expect(l).toContain('TRIGGER:-PT15H')
  })

  it('la práctica es diaria a las 19:00 de Argentina (22:00Z), 20 minutos, desde mañana hasta el día antes', () => {
    const l = lineas(armarCalendario(base))
    expect(l).toContain('UID:autodidacta-7-practica@maestria-edu.vercel.app')
    expect(l).toContain('DTSTART:20261221T220000Z')
    expect(l).toContain('DTEND:20261221T222000Z')
    expect(l).toContain('RRULE:FREQ=DAILY;UNTIL=20270108T220000Z')
    expect(l).toContain('SUMMARY:Practicar Biología')
    expect(l).toContain('URL:https://maestria-edu.vercel.app/autodidacta/7')
    expect(eventos(armarCalendario(base))).toBe(2)
  })

  it('«mañana» se cuenta en el calendario de Argentina, no en UTC', () => {
    // 21/12 a las 23:30 en Argentina ya es 22/12 en UTC: mañana es el 22.
    const tarde = new Date('2026-12-22T02:30:00Z')
    expect(lineas(armarCalendario({ ...base, hoy: tarde }))).toContain('DTSTART:20261222T220000Z')
  })

  it('con el examen mañana (o hoy), solo el examen', () => {
    expect(eventos(armarCalendario({ ...base, fechaExamen: '2026-12-21' }))).toBe(1)
    expect(eventos(armarCalendario({ ...base, fechaExamen: '2026-12-20' }))).toBe(1)
    expect(armarCalendario({ ...base, fechaExamen: '2026-12-21' })).not.toContain('RRULE')
  })

  it('con el examen pasado mañana, una sola práctica (mañana)', () => {
    const l = lineas(armarCalendario({ ...base, fechaExamen: '2026-12-22' }))
    expect(l).toContain('DTSTART:20261221T220000Z')
    expect(l).toContain('RRULE:FREQ=DAILY;UNTIL=20261221T220000Z')
  })

  it('los UID son estables entre llamadas', () => {
    const uid = (ics: string) => lineas(ics).filter((x) => x.startsWith('UID:'))
    expect(uid(armarCalendario(base))).toEqual(uid(armarCalendario({ ...base, hoy: new Date('2026-12-21T15:00:00Z') })))
  })

  it('un nombre con comillas, punto y coma, coma, barra y emoji sale bien', () => {
    const ics = armarCalendario({ ...base, materia: 'Álgebra "I"; cálculo, y \\ más 📚' })
    const l = lineas(ics)
    expect(l).toContain('SUMMARY:Examen de Álgebra "I"\\; cálculo\\, y \\\\ más 📚')
    expect(l).toContain('SUMMARY:Practicar Álgebra "I"\\; cálculo\\, y \\\\ más 📚')
  })

  it('un salto de línea en el nombre no parte el archivo ni inyecta propiedades', () => {
    const ics = armarCalendario({ ...base, materia: 'Física\r\nATTENDEE:mailto:x@y.z' })
    expect(lineas(ics).some((x) => x.startsWith('ATTENDEE'))).toBe(false)
  })

  it('ninguna línea pasa de 75 octetos, ni siquiera con un nombre largo y emojis', () => {
    const ics = armarCalendario({ ...base, materia: 'Introducción a la didáctica de la matemática en la escuela 📚📚📚📚📚📚📚📚📚📚 y más' })
    for (const linea of ics.split('\r\n')) expect(new TextEncoder().encode(linea).length).toBeLessThanOrEqual(75)
    expect(lineas(ics).some((x) => x.includes('📚📚📚📚📚📚📚📚📚📚'))).toBe(true)
  })

  it('ni el nombre de la persona ni ningún tema: solo la materia y su link', () => {
    // La función ni recibe el temario ni el nombre; el archivo no puede nombrarlos.
    const ics = armarCalendario(base)
    for (const ajeno of ['Persona De Prueba', 'Mitocondria', 'ADN y genes', 'temas', 'puntaje']) expect(ics).not.toContain(ajeno)
    expect(Object.keys(base).sort()).toEqual(['fechaExamen', 'hoy', 'materia', 'materiaId', 'origen'])
  })

  it('el origen con barra final no duplica la barra', () => {
    expect(lineas(armarCalendario({ ...base, origen: 'http://localhost:3100/' }))).toContain('URL:http://localhost:3100/autodidacta/7')
  })
})

describe('armarCalendario (CK2): SEQUENCE', () => {
  const secuencias = (ics: string) => lineas(ics).filter((x) => x.startsWith('SEQUENCE:')).map((x) => Number(x.slice(9)))

  it('los dos VEVENT llevan el mismo SEQUENCE, entero >= 0', () => {
    const s = secuencias(armarCalendario(base))
    expect(s).toHaveLength(2)
    expect(s[0]).toBe(s[1])
    expect(Number.isInteger(s[0])).toBe(true)
    expect(s[0]).toBeGreaterThanOrEqual(0)
  })

  it('con un hoy posterior es mayor, y con el mismo hoy es igual', () => {
    const luego = new Date(HOY.getTime() + 5 * 60_000)
    expect(secuencias(armarCalendario({ ...base, hoy: luego }))[0]).toBeGreaterThan(secuencias(armarCalendario(base))[0])
    expect(secuencias(armarCalendario(base))[0]).toBe(secuencias(armarCalendario(base))[0])
  })

  it('antes de 2026 no baja de 0 y los UID no cambian', () => {
    const ics = armarCalendario({ ...base, hoy: new Date('2025-06-01T00:00:00Z'), fechaExamen: '2025-06-20' })
    expect(secuencias(ics).every((n) => n === 0)).toBe(true)
    expect(lineas(ics)).toContain('UID:autodidacta-7-examen@maestria-edu.vercel.app')
  })
})

describe('escaparTexto / plegarLinea', () => {
  it('escapa barra, punto y coma, coma y saltos', () => {
    expect(escaparTexto('a\\b;c,d\ne')).toBe('a\\\\b\\;c\\,d\\ne')
  })
  it('no parte un carácter de varios octetos', () => {
    const partes = plegarLinea('X:' + '😀'.repeat(40))
    expect(partes.length).toBeGreaterThan(1)
    expect(partes.map((p, i) => (i ? p.slice(1) : p)).join('')).toBe('X:' + '😀'.repeat(40))
  })
})
