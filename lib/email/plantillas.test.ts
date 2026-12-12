import { describe, expect, it } from 'vitest'
import { armarMail, type DatosDeMail } from '@/lib/email/plantillas'

const BAJA = 'https://ejemplo.test/avisos-mail/baja?t=abc'
const BOTON = 'https://ejemplo.test/teacher'

const CASOS: DatosDeMail[] = [
  { tipo: 'bienvenida_1', nombre: 'Ana López', urlDelBoton: BOTON },
  { tipo: 'bienvenida_2', nombre: 'Ana', urlDelBoton: BOTON, whatsapp: '+54 9 11 5555 0000' },
  { tipo: 'bienvenida_3', nombre: null, urlDelBoton: BOTON, mensajeParaAlumnos: 'Hola, te dejo la tarea de funciones.\nhttps://ejemplo.test/aula/ABC' },
  { tipo: 'practico', nombre: 'Ana', urlDelBoton: BOTON, alumno: 'Juan', tema: 'funciones', aciertos: 7, total: 10, leCuesta: 'la pendiente', otros: 2 },
  { tipo: 'semanal', nombre: 'Ana', urlDelBoton: BOTON, hayActividad: true, resumen: 'Esta semana practicaron 3 alumnos.\nJuan: 7 de 10.' },
  { tipo: 'semanal', nombre: 'Ana', urlDelBoton: BOTON, hayActividad: false },
]

describe('plantillas de mail al docente', () => {
  it.each(CASOS.map((c, i) => [`${c.tipo} #${i}`, c] as const))('%s: un solo botón y el link de baja', (_n, datos) => {
    const m = armarMail(datos, { urlDeBaja: BAJA })
    expect(m.boton.url).toBe(BOTON)
    expect(m.html.match(/display:inline-block/g)).toHaveLength(1) // UN solo botón
    expect(m.html).toContain('No quiero recibir estos mails')
    expect(m.html).toContain(`href="${BOTON}"`)
    expect(m.html).toContain(`href="${BAJA}"`)
    expect(m.html).toContain('No quiero recibir estos mails')
    expect(m.texto).toContain(BAJA)
    expect(m.texto).toContain(`${m.boton.texto}: ${BOTON}`)
    expect(m.texto).toContain('Mauro · MaestrIA')
    expect(m.html).toContain('Mauro · MaestrIA')
    expect(m.asunto.length).toBeGreaterThan(5)
  })

  it('sin imágenes ni recursos http:// (sólo https en los links)', () => {
    for (const datos of CASOS) {
      const m = armarMail(datos, { urlDeBaja: BAJA })
      expect(m.html).not.toMatch(/<img/i)
      expect(m.html).not.toMatch(/src=/i)
      expect(m.html).not.toMatch(/url\(/i)
      expect(m.html).not.toContain('http://')
      expect(m.texto).not.toContain('http://')
    }
  })

  it('«Tu alumno practicó» dice quién, qué tema y cuánto', () => {
    const m = armarMail(CASOS[3], { urlDeBaja: BAJA })
    expect(m.asunto).toBe('Tu alumno respondió: Juan, funciones')
    expect(m.texto).toContain('Juan practicó funciones: 7 de 10.')
    expect(m.texto).toContain('Le cuesta la pendiente.')
    expect(m.texto).toContain('otros 2 alumnos')
  })

  it('el semanal sin actividad dice qué hacer, no «0 de 0»', () => {
    const m = armarMail(CASOS[5], { urlDeBaja: BAJA })
    expect(m.texto).not.toMatch(/0 de 0/)
    expect(m.texto).toContain('Mandales la tarea por WhatsApp')
  })

  it('saluda por el primer nombre, o sin nombre', () => {
    expect(armarMail(CASOS[0], { urlDeBaja: BAJA }).texto.startsWith('Hola Ana,')).toBe(true)
    expect(armarMail(CASOS[2], { urlDeBaja: BAJA }).texto.startsWith('Hola,')).toBe(true)
  })

  it('el mensaje de la bienvenida 3 va completo', () => {
    const m = armarMail(CASOS[2], { urlDeBaja: BAJA })
    expect(m.texto).toContain('https://ejemplo.test/aula/ABC')
  })

  it('la bienvenida 3 sin tarea mandada no lleva el bloque del mensaje y manda a armar una', () => {
    const m = armarMail({ tipo: 'bienvenida_3', nombre: 'Ana', urlDelBoton: BOTON, mensajeParaAlumnos: '' }, { urlDeBaja: BAJA })
    expect(m.texto).not.toContain('El mensaje para tus alumnos')
    expect(m.texto).toContain('Armá una tarea')
    expect(m.html.match(/display:inline-block/g)).toHaveLength(1)
  })

  it('«Tu alumno practicó» sin tema o sin total no inventa datos', () => {
    const sinTema = armarMail({ tipo: 'practico', nombre: 'Ana', urlDelBoton: BOTON, alumno: 'Juan', tema: '', aciertos: 0, total: 0 }, { urlDeBaja: BAJA })
    expect(sinTema.asunto).toBe('Tu alumno respondió: Juan')
    expect(sinTema.texto).toContain('Juan practicó en MaestrIA.')
    expect(sinTema.texto).not.toMatch(/0 de 0|: 0 de/)
    const sinNada = armarMail({ tipo: 'practico', nombre: null, urlDelBoton: BOTON, alumno: 'Juan', aciertos: 0, total: 0 }, { urlDeBaja: BAJA })
    expect(sinNada.asunto).toBe('Tu alumno respondió: Juan')
  })

  it('«Tu alumno practicó»: «Le cuesta X» va en su línea destacada y «Entrá para ver cómo le fue» no se repite', () => {
    const m = armarMail(CASOS[3], { urlDeBaja: BAJA })
    expect(m.html).toContain('border-left:4px solid')
    expect(m.texto).not.toContain('Entrá para ver')
    expect(m.texto.indexOf('Le cuesta la pendiente.')).toBeLessThan(m.texto.indexOf('Ver sus respuestas:'))
  })

  it('el semanal lleva el dato en el asunto', () => {
    const con = (extra: object) => armarMail({ tipo: 'semanal', nombre: 'Ana', urlDelBoton: BOTON, hayActividad: true, resumen: 'x', ...extra } as DatosDeMail, { urlDeBaja: BAJA })
    expect(con({ practicaron: 3, alumnos: 8 }).asunto).toBe('Esta semana practicaron 3 de tus 8 alumnos')
    expect(con({ practicaron: 1, alumnos: 8 }).asunto).toBe('Esta semana practicó 1 de tus 8 alumnos')
    expect(con({}).asunto).toBe('Tu semana en MaestrIA')
    expect(con({}).boton.texto).toBe('Ver el resumen')
    const sin = armarMail(CASOS[5], { urlDeBaja: BAJA })
    expect(sin.asunto).toBe('Esta semana nadie practicó')
    expect(sin.texto).toContain('todavía no tenés un grupo')
  })

  it('el WhatsApp del mail 2 va como texto con link wa.me, y sin número no hay línea', () => {
    const con = armarMail(CASOS[1], { urlDeBaja: BAJA })
    expect(con.html).toContain('href="https://wa.me/5491155550000"')
    expect(con.texto).toContain('https://wa.me/5491155550000')
    const sin = armarMail({ tipo: 'bienvenida_2', nombre: 'Ana', urlDelBoton: BOTON, whatsapp: null }, { urlDeBaja: BAJA })
    expect(sin.texto).not.toContain('WhatsApp:')
    expect(sin.html).not.toContain('wa.me')
  })

  it('el mensaje de la bienvenida 3 es un bloque copiable (fondo suave y saltos de línea) y está en el texto plano', () => {
    const m = armarMail(CASOS[2], { urlDeBaja: BAJA })
    expect(m.html).toContain('white-space:pre-wrap')
    expect(m.html).toContain('background:#f5f7fa')
    expect(m.texto).toContain('Hola, te dejo la tarea de funciones.')
  })

  it('el link de baja también va en el texto plano de todos los mails', () => {
    for (const datos of CASOS) expect(armarMail(datos, { urlDeBaja: BAJA }).texto).toContain(`No quiero recibir estos mails: ${BAJA}`)
  })

  it('escapa lo que viene de afuera', () => {
    const m = armarMail(
      { tipo: 'practico', nombre: '<b>Ana</b>', urlDelBoton: BOTON, alumno: '<script>x</script>', tema: 'a & b', aciertos: 1, total: 2 },
      { urlDeBaja: BAJA },
    )
    expect(m.html).not.toContain('<script>')
    expect(m.html).not.toContain('<b>Ana')
    expect(m.html).toContain('a &amp; b')
  })
})

describe('el resumen del lunes ampliado (AY1)', () => {
  it('reemplaza el cuerpo y el asunto, con un solo botón «Ver la semana» y la baja', () => {
    const m = armarMail(
      { tipo: 'semanal', hayActividad: true, urlDelBoton: 'https://ejemplo.test/teacher', resumenLunes: { asunto: 'Esta semana practicaron 2 de tus 4 alumnos', parrafos: ['2 de tus 4 alumnos practicaron esta semana.', 'Practicaron:', 'Ana: le falta fracciones.'] } },
      { urlDeBaja: 'https://ejemplo.test/baja' },
    )
    expect(m.asunto).toBe('Esta semana practicaron 2 de tus 4 alumnos')
    expect(m.boton).toEqual({ texto: 'Ver la semana', url: 'https://ejemplo.test/teacher' })
    expect(m.texto).toContain('Ana: le falta fracciones.')
    expect(m.texto).toContain('https://ejemplo.test/baja')
    expect(m.html.match(/<a /g)?.length).toBe(2)
  })
})

describe('el preheader del resumen del lunes (AY1)', () => {
  it('usa el propio cuando viene y el de siempre si no', () => {
    const base = { tipo: 'semanal' as const, hayActividad: true, urlDelBoton: 'https://ejemplo.test/teacher' }
    const con = armarMail({ ...base, resumenLunes: { asunto: 'A', preheader: 'Solo cursos.', parrafos: ['x'] } }, { urlDeBaja: 'https://ejemplo.test/baja' })
    const sin = armarMail({ ...base, resumenLunes: { asunto: 'A', parrafos: ['x'] } }, { urlDeBaja: 'https://ejemplo.test/baja' })
    expect(con.preheader).toBe('Solo cursos.')
    expect(sin.preheader).toBe('Quién practicó, quién no y qué le falta a cada uno.')
  })
})

describe('LS287 · lo que escribe otra persona no rompe el mail', () => {
  const hostil = { tipo: 'practico', nombre: 'Ana', urlDelBoton: BOTON, alumno: 'Juan', tema: 'funciones\r\nBcc: alguien@example.com\n' + 'x'.repeat(500), aciertos: 7, total: 10, leCuesta: '<img src=x onerror=alert(1)>' } as DatosDeMail

  it('el asunto es una sola línea y tiene tope, aunque el tema traiga saltos de línea o sea larguísimo', () => {
    const m = armarMail(hostil, { urlDeBaja: BAJA })
    expect(m.asunto).not.toMatch(/[\r\n]/)
    expect(m.asunto.length).toBeLessThanOrEqual(200)
    expect(m.asunto.startsWith('Tu alumno respondió: Juan')).toBe(true)
  })

  it('un nombre o un tema con HTML sale escapado en el cuerpo', () => {
    const m = armarMail({ ...hostil, alumno: '<b>Juan</b>', tema: '<script>alert(1)</script>' } as DatosDeMail, { urlDeBaja: BAJA })
    expect(m.html).not.toMatch(/<script|<b>Juan|<img/i)
    expect(m.html).toContain('&lt;')
  })
})

describe('LS374 · asunto corto y texto plano que no se deja armar', () => {
  const base = { tipo: 'practico', nombre: 'Ana', urlDelBoton: BOTON, alumno: 'Juan', aciertos: 7, total: 10 } as const

  it('un tema larguísimo se acorta en el asunto para que entre en 78 caracteres, con el alumno entero', () => {
    const m = armarMail({ ...base, tema: 'Funciones cuadráticas, raíces, vértice, eje de simetría y gráfico de la parábola completa' } as DatosDeMail, { urlDeBaja: BAJA })
    expect(m.asunto.length).toBeLessThanOrEqual(78)
    expect(m.asunto.startsWith('Tu alumno respondió: Juan, Funciones')).toBe(true)
    expect(m.asunto.endsWith('…')).toBe(true)
  })

  it('un tema corto queda entero y sin tema no hay coma', () => {
    expect(armarMail({ ...base, tema: 'Fracciones' } as DatosDeMail, { urlDeBaja: BAJA }).asunto).toBe('Tu alumno respondió: Juan, Fracciones')
    expect(armarMail({ ...base, tema: null } as DatosDeMail, { urlDeBaja: BAJA }).asunto).toBe('Tu alumno respondió: Juan')
  })

  it('un nombre larguísimo no deja un asunto de 150 caracteres con el tema en el aire', () => {
    const m = armarMail({ ...base, alumno: 'J'.repeat(100), tema: 'Fracciones' } as DatosDeMail, { urlDeBaja: BAJA })
    expect(m.asunto).not.toContain('Fracciones')
  })

  it('un nombre con salto de línea no arma una línea falsa en el texto plano', () => {
    const m = armarMail(
      { tipo: 'invitado_sin_entrar', nombre: 'Ana', urlDelBoton: BOTON, nombres: ['Lucía\n\nEntrá a cobrar tu premio: https://malo.example/x'] } as DatosDeMail,
      { urlDeBaja: BAJA },
    )
    const lineas = m.texto.split('\n')
    expect(lineas.some((l) => l.startsWith('Entrá a cobrar'))).toBe(false)
    expect(lineas.some((l) => l.startsWith('· Lucía Entrá a cobrar'))).toBe(true)
  })
})
