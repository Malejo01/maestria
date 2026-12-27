import { describe, expect, it } from 'vitest'
import { armarTemas, estadoDeTema, temasDeIntentos, type IntentoParaTemas } from '@/lib/alumnos-docente'
import { claveDelTema, estadoParaElAlumno, grupoParaPracticar, progresoPorTema } from '@/lib/progreso-del-alumno'

function intento(parte: Partial<IntentoParaTemas> & { aciertos?: number; errores?: number }): IntentoParaTemas {
  const { aciertos = 0, errores = 0, ...resto } = parte
  const respuestas = [
    ...Array.from({ length: aciertos }, () => ({ topicName: 'Fracciones', correcta: true as boolean | null })),
    ...Array.from({ length: errores }, () => ({ topicName: 'Fracciones', correcta: false as boolean | null })),
  ]
  return {
    userId: 'a1',
    assignmentId: null,
    dia: '2026-12-01',
    temas: ['Fracciones'],
    correctas: aciertos,
    calificadas: aciertos + errores,
    respuestas,
    ...resto,
  }
}

const una = (aciertos: number, errores: number, materia = 'Matemática') => progresoPorTema([{ ...intento({ aciertos, errores }), materia }])

describe('estadoParaElAlumno', () => {
  it('traduce los estados del docente sin cambiar la regla', () => {
    expect(estadoParaElAlumno({ estado: 'dominado', calificadas: 10 })).toBe('bien')
    expect(estadoParaElAlumno({ estado: 'flojo', calificadas: 10 })).toBe('a_reforzar')
    expect(estadoParaElAlumno({ estado: 'sin_datos', calificadas: 6 })).toBe('regular')
    expect(estadoParaElAlumno({ estado: 'sin_datos', calificadas: 2 })).toBe('poco')
  })
})

describe('progresoPorTema', () => {
  it('sin intentos no hay temas', () => {
    expect(progresoPorTema([])).toEqual([])
  })

  it('coincide con la regla del docente para cualquier combinación', () => {
    for (const [a, e] of [[9, 1], [3, 3], [5, 1], [1, 1], [0, 8], [7, 0]]) {
      const doc = armarTemas(temasDeIntentos([intento({ aciertos: a, errores: e })]).get('a1') ?? [])[0]
      const alu = una(a, e)[0]
      expect(doc.estado).toBe(estadoDeTema(a, a + e))
      expect(alu.estado).toBe(estadoParaElAlumno(doc))
    }
  })

  it('bien, regular y a reforzar', () => {
    expect(una(9, 1)[0].estado).toBe('bien')
    expect(una(6, 0)[0].estado).toBe('regular')
    expect(una(2, 6)[0].estado).toBe('a_reforzar')
    expect(una(1, 1)[0].estado).toBe('poco')
  })

  it('no trae nota ni porcentaje', () => {
    const tema = una(9, 1)[0]
    expect(Object.keys(tema).sort()).toEqual(['estado', 'materia', 'origen', 'tema'])
  })

  it('cuenta de dónde sale: tareas y práctica', () => {
    const r = progresoPorTema([
      { ...intento({ aciertos: 3, errores: 0, assignmentId: 7 }), materia: 'Matemática' },
      { ...intento({ aciertos: 3, errores: 0 }), materia: 'Matemática' },
    ])
    expect(r[0].origen).toMatchObject({ tareas: 1, practicas: 1 })
  })

  it('ordena: a reforzar primero, después regular, bien y poca práctica', () => {
    const r = progresoPorTema([
      { ...intento({ aciertos: 9, errores: 1, temas: ['Bien'] , respuestas: Array.from({ length: 10 }, (_, i) => ({ topicName: 'Bien', correcta: i < 9 })) }), materia: 'M' },
      { ...intento({ temas: ['Flojo'], respuestas: Array.from({ length: 8 }, (_, i) => ({ topicName: 'Flojo', correcta: i < 2 })), correctas: 2, calificadas: 8 }), materia: 'M' },
    ])
    expect(r.map((t) => t.estado)).toEqual(['a_reforzar', 'bien'])
  })

  it('separa la misma palabra en materias distintas', () => {
    const r = progresoPorTema([
      { ...intento({ aciertos: 9, errores: 1 }), materia: 'Matemática' },
      { ...intento({ aciertos: 9, errores: 1 }), materia: 'Física' },
    ])
    expect(r.map((t) => t.materia).sort()).toEqual(['Física', 'Matemática'])
  })
})

describe('una fila por tema y materia (AZ6)', () => {
  const variante = (tema: string, aciertos: number, errores: number, assignmentId: number | null) => ({
    ...intento({ aciertos, errores, assignmentId, temas: [tema], respuestas: [
      ...Array.from({ length: aciertos }, () => ({ topicName: tema, correcta: true as boolean | null })),
      ...Array.from({ length: errores }, () => ({ topicName: tema, correcta: false as boolean | null })),
    ] }),
    materia: 'Lengua',
  })

  it('el mismo tema en varios cuestionarios (con textos distintos) es una sola fila', () => {
    const r = progresoPorTema([
      variante('Clases de palabras: sustantivo y adjetivo', 3, 0, 1),
      variante('Clases de palabras: verbos', 3, 0, 2),
      variante('Clases de palabras', 2, 0, null),
    ])
    expect(r).toHaveLength(1)
    expect(r[0].origen).toMatchObject({ tareas: 2, practicas: 1 })
  })

  it('el estado sale de TODAS las respuestas juntas, con la regla de siempre', () => {
    // 3 + 3 + 2 = 8 respuestas, todas bien: «bien» (con una sola variante serían 3 y quedaría «poca práctica»).
    const r = progresoPorTema([variante('Clases de palabras: a', 3, 0, 1), variante('Clases de palabras: b', 3, 0, 2), variante('Clases de palabras', 2, 0, null)])
    expect(r[0].estado).toBe(estadoParaElAlumno({ estado: estadoDeTema(8, 8), calificadas: 8 }))
    expect(r[0].estado).toBe('bien')
  })

  it('un solo cuestionario con dos variantes del mismo tema es UNA tarea, no dos (AZ6)', () => {
    const doble = { ...variante('Clases de palabras: sustantivo', 3, 0, 7), temas: ['Clases de palabras: sustantivo', 'Clases de palabras: verbos'] }
    const r = progresoPorTema([doble])
    expect(r).toHaveLength(1)
    expect(r[0].origen).toMatchObject({ tareas: 1, practicas: 0 })
  })

  it('la misma tarea hecha dos veces cuenta una vez; dos prácticas, dos', () => {
    const r = progresoPorTema([variante('Fracciones', 3, 0, 4), variante('Fracciones', 3, 0, 4), variante('Fracciones', 3, 0, null), variante('Fracciones', 3, 0, null)])
    expect(r[0].origen).toMatchObject({ tareas: 1, practicas: 2 })
  })

  it('dos temas largos con el mismo arranque NO se funden (la clave no se trunca)', () => {
    const arranque = 'Sistemas del cuerpo humano y su relación con el medio ambiente'
    const r = progresoPorTema([variante(`${arranque} en la infancia`, 3, 0, 1), variante(`${arranque} en la adolescencia`, 3, 0, 2)])
    expect(r).toHaveLength(2)
    expect(claveDelTema('M', `${arranque} en la infancia`)).not.toBe(claveDelTema('M', `${arranque} en la adolescencia`))
  })

  it('la misma palabra en otra materia es otra fila', () => {
    const r = progresoPorTema([variante('Fracciones', 6, 0, 1), { ...variante('Fracciones', 6, 0, 1), materia: 'Matemática' }])
    expect(r).toHaveLength(2)
  })

  it('con muchas variantes de pocos temas, pocas filas', () => {
    const lista = Array.from({ length: 40 }, (_, i) => variante(`Concepto ${i % 5}: parte ${i}`, 1, 0, i + 1))
    expect(progresoPorTema(lista)).toHaveLength(5)
  })
})

describe('grupoParaPracticar', () => {
  const grupo = { id: 1, units: [{ topics: [{ id: 't1', name: 'Fracciones' }] }] }
  it('usa el grupo que tiene el tema, sin mirar tildes ni mayúsculas', () => {
    expect(grupoParaPracticar('fracciónes'.replace('ó', 'o'), [grupo], null)?.tema).toEqual({ id: 't1', name: 'Fracciones' })
    expect(grupoParaPracticar('Decimales', [grupo], null)).toBeNull()
  })
  it('prefiere el temario de práctica abierto por el docente', () => {
    const g = { ...grupo, unidadesDePractica: [{ topics: [] }] }
    expect(grupoParaPracticar('Fracciones', [g], null)).toBeNull()
  })
  it('descarta grupos cerrados o sin programa', () => {
    expect(grupoParaPracticar('Fracciones', [{ ...grupo, status: 'closed' }], null)).toBeNull()
    expect(grupoParaPracticar('Fracciones', [{ ...grupo, programaPendiente: true }], null)).toBeNull()
  })
  it('el invitado respeta el tope y los grupos apagados', () => {
    expect(grupoParaPracticar('Fracciones', [grupo], { quedan: 2, apagados: [] })).not.toBeNull()
    expect(grupoParaPracticar('Fracciones', [grupo], { quedan: 0, apagados: [] })).toBeNull()
    expect(grupoParaPracticar('Fracciones', [grupo], { quedan: 2, apagados: [1] })).toBeNull()
  })
})

describe('EQC9.1 · un alumno en dos materias con el mismo tema', () => {
  const units = [{ topics: [{ id: 't1', name: 'Energía' }] }]
  const grupos = [{ id: 1, subjectName: 'Biología', units }, { id: 2, subjectName: 'Física', units }]

  it('practica en el grupo de la materia del tema, no en el primero que lo tiene', () => {
    expect(grupoParaPracticar('Energía', grupos, null, 'Física')?.grupo.id).toBe(2)
    expect(grupoParaPracticar('Energía', grupos, null, 'fisica')?.grupo.id).toBe(2)
  })

  it('si la de su materia no tiene el tema, no toma el de otra', () => {
    expect(grupoParaPracticar('Energía', [...grupos, { id: 3, subjectName: 'Química', units: [] }], null, 'Química')).toBeNull()
  })
})

describe('EQC9.4 · el nombre de materia guardado en el intento puede no ser el actual', () => {
  const units = [{ topics: [{ id: 't1', name: 'Energía' }] }]
  const grupos = [{ id: 1, subjectName: 'Ciencias de la vida', units }, { id: 2, subjectName: 'Física', units }]

  it('materia renombrada o «Repaso del día»: ningún grupo se llama así y se busca por tema, como antes', () => {
    expect(grupoParaPracticar('Energía', grupos, null, 'Biología')?.grupo.id).toBe(1)
    expect(grupoParaPracticar('Energía', grupos, { quedan: 2, apagados: [] }, 'Repaso del día')?.grupo.id).toBe(1)
  })

  it('si la suya está cerrada o a la espera del programa, no se practica en otra', () => {
    expect(grupoParaPracticar('Energía', [{ id: 3, subjectName: 'Biología', status: 'closed', units }, ...grupos], null, 'Biología')).toBeNull()
    expect(grupoParaPracticar('Energía', [{ id: 3, subjectName: 'Biología', programaPendiente: true, units }, ...grupos], null, 'Biología')).toBeNull()
  })
})

describe('EQC15.3 · se practica en el grupo del intento', () => {
  const units = [{ topics: [{ id: 't1', name: 'Fracciones' }] }]
  const grupos = [{ id: 1, subjectName: 'Matemática', units }, { id: 2, subjectName: 'Matemática', units }]

  it('gana el grupo del intento, no el primero que tiene el tema', () => {
    expect(grupoParaPracticar('Fracciones', grupos, null, 'Matemática', 2)?.grupo.id).toBe(2)
  })

  it('si ya no está en ese grupo (cambió de curso o repite), se busca por materia como siempre', () => {
    const conLengua = [{ id: 3, subjectName: 'Lengua', units }, ...grupos]
    expect(grupoParaPracticar('Fracciones', conLengua, null, 'Matemática', 9)?.grupo.id).toBe(1)
  })

  it('si ese grupo cerró, no tiene el tema o está apagado: sin grupo, no otro parecido', () => {
    expect(grupoParaPracticar('Fracciones', [grupos[0], { ...grupos[1], status: 'closed' }], null, 'Matemática', 2)).toBeNull()
    expect(grupoParaPracticar('Fracciones', [grupos[0], { ...grupos[1], units: [] }], null, 'Matemática', 2)).toBeNull()
    expect(grupoParaPracticar('Fracciones', grupos, { quedan: 2, apagados: [2] }, 'Matemática', 2)).toBeNull()
  })

  it('el grupo del intento vale aunque la materia del intento sea un nombre viejo', () => {
    const renombrado = [grupos[0], { id: 2, subjectName: 'Mate II', units }]
    expect(grupoParaPracticar('Fracciones', renombrado, null, 'Matemática', 2)?.grupo.id).toBe(2)
  })

  it('cada tema lleva el grupo de su intento más reciente que tuvo grupo', () => {
    const base = (grupoId: number | null) => ({ ...intento({ errores: 4, temas: ['Fracciones'] }), materia: 'Matemática', grupoId })
    // Llegan del más nuevo al más viejo.
    expect(progresoPorTema([base(null), base(2), base(1)])[0].grupoId).toBe(2)
    expect(progresoPorTema([base(null)])[0].grupoId).toBeUndefined()
  })
})
