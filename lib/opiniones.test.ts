import { describe, expect, it } from 'vitest'
import { celdaCsv, debeMostrarseLaEncuesta, nombreVisible, opinionesACsv, opinionValida, resumirOpiniones, type FilaDeOpinion } from './opiniones'

const fila = (o: Partial<FilaDeOpinion> = {}): FilaDeOpinion => ({
  materia: 'Álgebra', momento: 'segunda_practica', puntaje: 4, recomendaria: 'si', comentario: null, cerrada: false,
  fecha: '2026-12-01T10:00:00.000Z', alumno: 'Alumna Ficticia', alumnoId: 'u1', materiaId: 1, ...o,
})

describe('BR4 · cuándo aparece', () => {
  it('la 2.ª práctica pide 2 o más; con 1 no', () => {
    expect(debeMostrarseLaEncuesta('segunda_practica', 1, false)).toBe(false)
    expect(debeMostrarseLaEncuesta('segunda_practica', 2, false)).toBe(true)
  })
  it('el post-examen aparece siempre que no esté contestada', () => {
    expect(debeMostrarseLaEncuesta('post_examen', 0, false)).toBe(true)
  })
  it('una sola vez: contestada o cerrada, no vuelve', () => {
    expect(debeMostrarseLaEncuesta('segunda_practica', 9, true)).toBe(false)
    expect(debeMostrarseLaEncuesta('post_examen', 9, true)).toBe(false)
  })
})

describe('BR4 · opinionValida', () => {
  it('acepta puntaje 1 a 5, recomendaría y comentario', () => {
    expect(opinionValida({ momento: 'segunda_practica', puntaje: 5, recomendaria: 'tal_vez', comentario: '  más ejemplos ' })).toEqual({
      momento: 'segunda_practica', cerrada: false, puntaje: 5, recomendaria: 'tal_vez', comentario: 'más ejemplos',
    })
  })
  it('cerrar no lleva respuestas', () => {
    expect(opinionValida({ momento: 'post_examen', cerrada: true, puntaje: 3 })).toEqual({ momento: 'post_examen', cerrada: true, puntaje: null, recomendaria: null, comentario: null })
  })
  it('rechaza puntaje fuera de 1 a 5, no entero o ausente', () => {
    for (const p of [0, 6, 2.5, '3', undefined]) expect(opinionValida({ momento: 'segunda_practica', puntaje: p })).toBeNull()
  })
  it('rechaza momento desconocido y cuerpo vacío', () => {
    expect(opinionValida({ momento: 'otro', puntaje: 3 })).toBeNull()
    expect(opinionValida(null)).toBeNull()
  })
  it('el comentario llega hasta 500 y no más', () => {
    expect(opinionValida({ momento: 'post_examen', puntaje: 3, comentario: 'a'.repeat(500) })).not.toBeNull()
    expect(opinionValida({ momento: 'post_examen', puntaje: 3, comentario: 'a'.repeat(501) })).toBeNull()
  })
  it('«recomendaría» solo existe en la 2.ª práctica y con valores conocidos', () => {
    expect(opinionValida({ momento: 'post_examen', puntaje: 3, recomendaria: 'si' })).toBeNull()
    expect(opinionValida({ momento: 'segunda_practica', puntaje: 3, recomendaria: 'quizás' })).toBeNull()
  })
})

describe('BR4 · resumen', () => {
  it('promedia por pregunta y por materia, sin contar las cerradas', () => {
    const r = resumirOpiniones([
      fila({ puntaje: 5 }), fila({ puntaje: 4, recomendaria: 'no', alumnoId: 'u2' }),
      fila({ momento: 'post_examen', puntaje: 3, recomendaria: null }),
      fila({ puntaje: null, cerrada: true, recomendaria: null }),
      fila({ materia: 'Física', puntaje: 2, recomendaria: 'tal_vez' }),
    ])
    // «¿Te ayudó?» la contestó una sola persona: sin promedio.
    expect(r.porPregunta).toEqual({ sirvio: 3.7, ayudoAPrepararse: null })
    expect(r.respuestasPorPregunta).toEqual({ sirvio: 3, ayudoAPrepararse: 1 })
    expect(r.recomendaria).toEqual({ si: 1, tal_vez: 1, no: 1 })
    expect(r.contestadas).toBe(4)
    expect(r.cerradas).toBe(1)
    // Con menos de 3 respuestas por materia no hay promedio (sería la opinión de una o dos personas).
    expect(r.porMateria.map((m) => [m.materia, m.sirvio, m.ayudoAPrepararse, m.pocas])).toEqual([['Álgebra', null, null, false], ['Física', null, null, true]])
  })
  it('con 3 respuestas o más, la materia sí lleva promedio; con 2, no', () => {
    const tres = [fila({ puntaje: 5 }), fila({ puntaje: 4 }), fila({ puntaje: 3 })]
    expect(resumirOpiniones(tres).porMateria[0]).toMatchObject({ sirvio: 4, pocas: false, contestadas: 3 })
    expect(resumirOpiniones(tres.slice(0, 2)).porMateria[0]).toMatchObject({ sirvio: null, pocas: true })
  })
  it('BR10b: con 4 respuestas en la materia pero solo 1 de «¿Te ayudó?», esa pregunta no lleva promedio y la otra sí', () => {
    const r = resumirOpiniones([fila({ puntaje: 5 }), fila({ puntaje: 4 }), fila({ puntaje: 3 }), fila({ momento: 'post_examen', puntaje: 5, recomendaria: null })])
    expect(r.porMateria[0]).toMatchObject({ sirvio: 4, ayudoAPrepararse: null, respuestasSirvio: 3, respuestasAyudo: 1, contestadas: 4, pocas: false })
    expect(r.porPregunta).toEqual({ sirvio: 4, ayudoAPrepararse: null })
  })
  it('sin nadie, promedios nulos', () => {
    expect(resumirOpiniones([]).porPregunta).toEqual({ sirvio: null, ayudoAPrepararse: null })
  })
})

describe('BR4 · el nombre solo si aceptó compartir', () => {
  it('por defecto, anónimo', () => {
    expect(nombreVisible(fila())).toBeNull()
  })
  it('con la función de BR3 que lo permite, aparece', () => {
    expect(nombreVisible(fila(), (id) => id === 'u1')).toBe('Alumna Ficticia')
    expect(nombreVisible(fila({ alumnoId: 'u2' }), (id) => id === 'u1')).toBeNull()
  })
})

describe('BR4 · CSV', () => {
  it('escapa comillas, comas y neutraliza fórmulas', () => {
    expect(celdaCsv('dijo "hola", chau')).toBe('"dijo ""hola"", chau"')
    expect(celdaCsv('=SUMA(A1)')).toBe("'=SUMA(A1)")
    expect(celdaCsv(null)).toBe('')
  })
  it('lleva cabecera, omite las cerradas y no filtra el nombre sin consentimiento', () => {
    const csv = opinionesACsv([fila({ comentario: 'Más ejemplos' }), fila({ cerrada: true, puntaje: null })])
    expect(csv.startsWith('\uFEFF')).toBe(true)
    const lineas = csv.replace('\uFEFF', '').trim().split('\r\n')
    expect(lineas).toHaveLength(2)
    expect(lineas[0]).toBe('fecha;materia;momento;puntaje;recomendaria;comentario;alumno')
    expect(lineas[1]).toBe('2026-12-01;Álgebra;segunda_practica;4;si;Más ejemplos;')
    expect(csv).not.toContain('Alumna Ficticia')
  })
})

/** LS275 · El CSV de /admin/opiniones lo abre una persona en una planilla y el comentario (y el nombre) los escribe cualquiera. */
describe('LS275 · CSV sin inyección de fórmulas', () => {
  /** Un lector mínimo de CSV con «;» y comillas, para mirar las celdas tal como las vería la planilla. */
  function celdas(csv: string): string[][] {
    const filas: string[][] = []
    let fila: string[] = []
    let celda = ''
    let entre = false
    const texto = csv.replace('\uFEFF', '')
    for (let i = 0; i < texto.length; i++) {
      const c = texto[i]
      if (entre) {
        if (c === '"' && texto[i + 1] === '"') { celda += '"'; i++ } else if (c === '"') entre = false
        else celda += c
      } else if (c === '"') entre = true
      else if (c === ';') { fila.push(celda); celda = '' }
      else if (c === '\r' && texto[i + 1] === '\n') { fila.push(celda); filas.push(fila); fila = []; celda = ''; i++ }
      else celda += c
    }
    return filas
  }
  const PELIGROSAS = ['=1+1', '+1+1', '-1+1', '@SUM(1,1)', '\t=1+1', '\r=1+1', '=HYPERLINK("http://x","clic")', '=cmd|\' /C calc\'!A0', '-2+3+cmd|\' /C calc\'!A0', '@A1', '=1;=2', 'ok";=1+1;"']

  it.each(PELIGROSAS)('en el comentario, la materia y el nombre, %j no queda como fórmula', (peligro) => {
    const csv = opinionesACsv([fila({ comentario: peligro, materia: peligro, alumno: peligro })], () => true)
    const filas = celdas(csv)
    expect(filas).toHaveLength(2)
    for (const f of filas) expect(f).toHaveLength(7)
    for (const f of filas.slice(1)) for (const c of f) expect(c, `celda con fórmula: ${JSON.stringify(c)}`).not.toMatch(/^[=+\-@\t\r]/)
    // Lo escrito se conserva (con el apóstrofo delante): no se pierde el comentario.
    expect(filas[1][5].replace(/^'/, '')).toBe(peligro)
  })

  it('un comentario con saltos de línea y comillas no parte la fila ni corre las columnas', () => {
    const csv = opinionesACsv([fila({ comentario: 'primera\n=2+2\n"tercera"; cuarta', alumno: 'Alumna "X"' }), fila({ comentario: 'otra' })], () => true)
    const filas = celdas(csv)
    expect(filas).toHaveLength(3)
    expect(filas.every((f) => f.length === 7)).toBe(true)
    expect(filas[1][5]).toBe('primera\n=2+2\n"tercera"; cuarta')
  })

  it('el nombre del alumno no aparece sin consentimiento, ni en una celda con fórmula', () => {
    const csv = opinionesACsv([fila({ alumno: '=Alumna Ficticia' })])
    expect(csv).not.toContain('Alumna Ficticia')
  })
})
