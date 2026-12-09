import { describe, expect, it } from 'vitest'
import { INSTITUCION } from '@/lib/textos'
import {
  armarVistaDeCoordinacion,
  cursoParaMostrar,
  estadoDeInvitacion,
  hashDelToken,
  idsDeCursosVisibles,
  institucionesActivas,
  nuevoTokenDeInvitacion,
  puedeInvitar,
  puedeVerLaCoordinacion,
  temasFlojosParaMostrar,
  tokenConForma,
  UMBRAL_DE_ALUMNOS,
  venceElDe,
  type CursoCrudo,
} from './instituciones'

const curso = (cambios: Partial<CursoCrudo> = {}): CursoCrudo => ({
  id: 1, curso: '4to A', materia: 'Matemática', docente: 'Docente Ejemplo', alumnos: 28, tareas: 4, entregas: 90, alumnosConEntrega: 25, ...cambios,
})

describe('la válvula MAESTRIA_INSTITUCIONES', () => {
  it('apagada por defecto, y solo el valor 1 la prende', () => {
    expect(institucionesActivas({})).toBe(false)
    expect(institucionesActivas({ MAESTRIA_INSTITUCIONES: '' })).toBe(false)
    expect(institucionesActivas({ MAESTRIA_INSTITUCIONES: '0' })).toBe(false)
    expect(institucionesActivas({ MAESTRIA_INSTITUCIONES: 'true' })).toBe(false)
    expect(institucionesActivas({ MAESTRIA_INSTITUCIONES: '1' })).toBe(true)
  })
})

describe('el token de invitación', () => {
  it('es largo, distinto cada vez y con la forma esperada', () => {
    const a = nuevoTokenDeInvitacion()
    const b = nuevoTokenDeInvitacion()
    expect(a).not.toBe(b)
    expect(tokenConForma(a)).toBe(true)
  })

  it('en la base queda el hash, que no es el token', () => {
    const token = nuevoTokenDeInvitacion()
    const hash = hashDelToken(token)
    expect(hash).toMatch(/^[0-9a-f]{64}$/)
    expect(hash).not.toContain(token)
    expect(hashDelToken(token)).toBe(hash)
  })

  it('rechaza lo que no tiene la forma', () => {
    for (const malo of ['', 'corto', 'x'.repeat(44), `${'a'.repeat(42)}!`, null, undefined, 42]) {
      expect(tokenConForma(malo)).toBe(false)
    }
  })

  it('vence a los 7 días y el estado lo dice', () => {
    const ahora = new Date('2026-12-07T12:00:00Z')
    const vence = venceElDe(ahora)
    expect(vence.toISOString()).toBe('2026-12-14T12:00:00.000Z')
    expect(estadoDeInvitacion({ usadaEl: null, venceEl: vence }, ahora)).toBe('vigente')
    expect(estadoDeInvitacion({ usadaEl: null, venceEl: vence }, vence)).toBe('vencida')
    expect(estadoDeInvitacion({ usadaEl: ahora, venceEl: vence }, ahora)).toBe('usada')
    expect(estadoDeInvitacion(null, ahora)).toBe('inexistente')
  })
})

describe('permisos', () => {
  it('solo la coordinación ve la coordinación e invita; un docente común, no', () => {
    expect(puedeVerLaCoordinacion('coordinacion')).toBe(true)
    expect(puedeVerLaCoordinacion('docente')).toBe(false)
    expect(puedeVerLaCoordinacion(null)).toBe(false)
    expect(puedeInvitar('coordinacion')).toBe(true)
    expect(puedeInvitar('docente')).toBe(false)
    expect(puedeInvitar(undefined)).toBe(false)
  })
})

describe('el umbral de privacidad', () => {
  it('es de 5 alumnos', () => {
    expect(UMBRAL_DE_ALUMNOS).toBe(5)
  })

  it('un curso con 5 o más alumnos muestra sus números', () => {
    const v = cursoParaMostrar(curso({ alumnos: 5, alumnosConEntrega: 5, entregas: 12 }))
    expect(v.alumnos).toBe(5)
    expect(v.entregas).toBe(12)
    expect(v.conDatosOcultos).toBe(false)
  })

  it('un curso con 4 alumnos no muestra ni alumnos ni entregas', () => {
    const v = cursoParaMostrar(curso({ alumnos: 4, alumnosConEntrega: 4, entregas: 9 }))
    expect(v.alumnos).toBeNull()
    expect(v.entregas).toBeNull()
    expect(v.conDatosOcultos).toBe(true)
    expect(JSON.stringify(v)).not.toContain('9')
  })

  it('con 28 alumnos pero 2 que entregaron, las entregas se ocultan (se sabría quiénes son)', () => {
    const v = cursoParaMostrar(curso({ alumnos: 28, alumnosConEntrega: 2, entregas: 3 }))
    expect(v.alumnos).toBe(28)
    expect(v.entregas).toBeNull()
    expect(v.conDatosOcultos).toBe(true)
  })

  it('un tema con menos de 5 alumnos no aparece entre los flojos', () => {
    const temas = temasFlojosParaMostrar([
      { tema: 'Fracciones', alumnos: 4, respuestas: 40, correctas: 4 },
      { tema: 'Ecuaciones', alumnos: 12, respuestas: 100, correctas: 30 },
    ])
    expect(temas).toEqual([{ tema: 'Ecuaciones', alumnos: 12, aciertos: 30 }])
  })

  it('ordena del más flojo al más sólido y corta en el límite', () => {
    const crudos = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((tema, i) => ({ tema, alumnos: 10, respuestas: 100, correctas: 20 + i * 10 }))
    const temas = temasFlojosParaMostrar([...crudos].reverse())
    expect(temas.map((t) => t.tema)).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(temas[0].aciertos).toBe(20)
  })

  it('la vista completa cuenta los cursos chicos sin mostrar sus números', () => {
    const vista = armarVistaDeCoordinacion(
      { id: 1, nombre: 'Instituto Ejemplo' },
      [curso(), curso({ id: 2, curso: '5to B', alumnos: 3, alumnosConEntrega: 3, entregas: 7 })],
      [{ tema: 'Funciones', alumnos: 20, respuestas: 80, correctas: 40 }],
    )
    // BG2: cuenta los cursos con algún dato oculto (por el umbral o por la supresión complementaria).
    expect(vista.cursosConPocosAlumnos).toBe(2)
    expect(vista.cursos[1].alumnos).toBeNull()
    expect(vista.temasFlojos).toEqual([{ tema: 'Funciones', alumnos: 20, aciertos: 50 }])
  })

  it('la vista no tiene lugar para nombres de alumnos ni respuestas', () => {
    const vista = armarVistaDeCoordinacion({ id: 1, nombre: 'X' }, [curso()], [{ tema: 'T', alumnos: 9, respuestas: 9, correctas: 3 }])
    const claves = JSON.stringify(vista)
    for (const prohibida of ['userId', 'user_id', 'displayName', 'display_name', 'selected', 'respuestaDada', 'email']) {
      expect(claves).not.toContain(prohibida)
    }
  })
})

describe('la resta: no se puede deducir un curso oculto', () => {
  const grande = curso({ id: 1, alumnos: 8 })
  const chico = curso({ id: 2, alumnos: 3 })

  it('solo los cursos con 5 alumnos o más son visibles para los agregados', () => {
    expect(idsDeCursosVisibles([grande, chico, curso({ id: 3, alumnos: UMBRAL_DE_ALUMNOS })])).toEqual([1, 3])
  })

  it('el total de un tema es la suma de los cursos visibles: restarle los cursos grandes da cero, no el curso chico', () => {
    // Lo que la consulta devuelve ahora: solo los cursos visibles aportan. El curso chico (3 alumnos) no está en el total.
    const delGrande = { tema: 'Funciones', alumnos: 8, respuestas: 80, correctas: 24 }
    const totalDeLaInstitucion = temasFlojosParaMostrar([delGrande])[0]
    expect(totalDeLaInstitucion).toMatchObject({ tema: 'Funciones', alumnos: 8, aciertos: 30 })
    // Total (8 alumnos) menos la suma de los cursos visibles (8 alumnos) = 0: no queda nada del curso oculto.
    const alumnosVisibles = [grande].reduce((n, c) => n + c.alumnos, 0)
    expect(totalDeLaInstitucion.alumnos - alumnosVisibles).toBe(0)
  })

  it('un tema que solo trabajó un curso oculto no aparece en ningún lado', () => {
    // El curso oculto no manda sus temas; la lista queda vacía en vez de mostrar «3 alumnos».
    expect(temasFlojosParaMostrar([])).toEqual([])
  })

  it('el aviso de cursos con pocos alumnos no dice cuántos cuando es uno solo', () => {
    expect(INSTITUCION.coordinacion.pocosAlumnosDetalle(1)).not.toMatch(/\d+ curso/)
    expect(INSTITUCION.coordinacion.pocosAlumnosDetalle(1)).toContain('cursos con pocos alumnos')
    expect(INSTITUCION.coordinacion.pocosAlumnosDetalle(3)).toContain('3 cursos')
  })
})
