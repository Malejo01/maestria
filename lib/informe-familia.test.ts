import { describe, expect, it } from 'vitest'
import { armarInforme, examenParaElInforme, DIAS_DEL_LINK, limpiarProximosPasos, linkVigente, nombreCorto, tokenConForma } from './informe-familia'

const ahora = new Date('2026-11-23T12:00:00Z')

describe('el informe para la familia (V4)', () => {
  it('arma lo que practicó, lo que domina, lo que tiene que reforzar y los próximos pasos', () => {
    const informe = armarInforme(
      {
        nombre: 'Camila  Ríos',
        materias: ['Matemática I'],
        temas: [
          { tema: 'Fracciones', correctas: 6, calificadas: 6, estado: 'dominado' },
          { tema: 'Ecuaciones', correctas: 1, calificadas: 5, estado: 'flojo' },
          { tema: 'Potencias', correctas: 2, calificadas: 2, estado: 'sin_datos' },
          { tema: 'Sistemas', correctas: 0, calificadas: 0, estado: 'sin_datos' },
        ],
        intentos: [
          { completadoEl: '2026-11-20T10:00:00Z', correctas: 6, calificadas: 8 },
          { completadoEl: '2026-11-22T10:00:00Z', correctas: 7, calificadas: 8 },
          { completadoEl: '2026-09-01T10:00:00Z', correctas: 1, calificadas: 8 },
        ],
      },
      '  Repasar ecuaciones antes del parcial.\r\n\r\n\r\n\r\nPracticar 10 minutos por día.  ',
      ahora,
    )
    expect(informe).toEqual({
      nombre: 'Camila R.',
      materias: ['Matemática I'],
      tareas: 0,
      practicas: 3,
      ultimaVez: '2026-11-22T10:00:00Z',
      notaDeTareas: null,
      porCorregir: 0,
      practica: { ejercicios: 16, mejora: 13 },
      dominados: ['Fracciones'],
      aReforzar: ['Ecuaciones'],
      enCamino: ['Potencias'],
      proximosPasos: 'Repasar ecuaciones antes del parcial.\n\nPracticar 10 minutos por día.',
    })
  })

  it('sin práctica en el mes, sin porcentaje', () => {
    expect(armarInforme({ nombre: 'Tomás', materias: [], temas: [], intentos: [] }, '', ahora)).toMatchObject({
      nombre: 'Tomás',
      tareas: 0,
      practicas: 0,
      ultimaVez: null,
      notaDeTareas: null,
      practica: { ejercicios: 0, mejora: null },
    })
  })

  it('el nombre corto no deja el apellido completo', () => {
    expect(nombreCorto('María José López Ruiz')).toBe('María R.')
    expect(nombreCorto('')).toBe('')
  })

  it('los próximos pasos tienen tope', () => {
    expect(limpiarProximosPasos('a'.repeat(2000))).toHaveLength(800)
    expect(limpiarProximosPasos(null)).toBe('')
  })

  it('el link: vigente hasta que vence o se revoca', () => {
    expect(linkVigente({ venceEl: '2026-12-01T00:00:00Z', revocadoEl: null }, ahora)).toBe(true)
    expect(linkVigente({ venceEl: '2026-11-01T00:00:00Z', revocadoEl: null }, ahora)).toBe(false)
    expect(linkVigente({ venceEl: '2026-12-01T00:00:00Z', revocadoEl: '2026-11-22T00:00:00Z' }, ahora)).toBe(false)
  })

  it('sólo se buscan tokens con la forma de los generados', () => {
    expect(tokenConForma('a'.repeat(43))).toBe(true)
    expect(tokenConForma('a'.repeat(42))).toBe(false)
    expect(tokenConForma("x' OR 1=1 --")).toBe(false)
  })
})

describe('AK3 · el informe no mezcla tareas y práctica', () => {
  it('la nota es sólo de tareas, la práctica va aparte y el diagnóstico no suma a ninguna', () => {
    const informe = armarInforme(
      {
        nombre: 'Camila Ríos',
        materias: [],
        temas: [],
        intentos: [
          { completadoEl: '2026-11-20T10:00:00Z', correctas: 9, calificadas: 10, ejercicios: 10, deTarea: true },
          { completadoEl: '2026-11-21T10:00:00Z', correctas: 2, calificadas: 10, ejercicios: 10 },
          { completadoEl: '2026-11-22T10:00:00Z', correctas: 6, calificadas: 10, ejercicios: 10 },
          { completadoEl: '2026-11-19T10:00:00Z', correctas: 1, calificadas: 10, ejercicios: 10, deTarea: true, diagnostico: true },
        ],
      },
      '',
      ahora,
    )
    expect(informe.notaDeTareas).toBe(9)
    expect(informe.practica).toEqual({ ejercicios: 20, mejora: 40 })
    expect(JSON.stringify(informe)).not.toContain('aciertosDelMes')
  })
})

describe('AK3 · el informe: una nota y un conteo sin diagnósticos', () => {
  it('la nota es el mejor intento de cada tarea y los diagnósticos no suman a los cuestionarios', () => {
    const informe = armarInforme(
      {
        nombre: 'Camila Ríos',
        materias: [],
        temas: [],
        intentos: [
          { completadoEl: '2026-11-20T10:00:00Z', correctas: 3, calificadas: 10, deTarea: true, asignacionId: 5 },
          { completadoEl: '2026-11-21T10:00:00Z', correctas: 9, calificadas: 10, deTarea: true, asignacionId: 5 },
          { completadoEl: '2026-11-22T10:00:00Z', correctas: 1, calificadas: 10, deTarea: true, diagnostico: true, asignacionId: 6 },
        ],
      },
      '',
      ahora,
    )
    expect(informe.notaDeTareas).toBe(9)
    expect([informe.tareas, informe.practicas]).toEqual([1, 0])
  })
})

describe('AO6 · examen y privacidad del informe', () => {
  it('muestra el examen más cercano que no pasó, con los días que faltan', () => {
    const e = examenParaElInforme(
      [
        { fecha: '2026-11-01', materia: 'Física' },
        { fecha: '2026-12-10', materia: 'Matemática' },
        { fecha: '2026-11-30', materia: 'Química' },
        { fecha: null, materia: 'Sin fecha' },
      ],
      ahora,
    )
    expect(e).toEqual({ fecha: '2026-11-30', materia: 'Química', dias: 7 })
    expect(examenParaElInforme([{ fecha: '2026-11-01' }], ahora)).toBeNull()
    expect(examenParaElInforme([], ahora)).toBeNull()
  })

  it('el link vale 30 días, se corta al vencer y al revocar', () => {
    const creado = new Date('2026-11-23T12:00:00Z')
    const venceEl = new Date(creado.getTime() + DIAS_DEL_LINK * 86_400_000)
    expect(DIAS_DEL_LINK).toBe(30)
    expect(linkVigente({ venceEl, revocadoEl: null }, new Date('2026-12-22T11:00:00Z'))).toBe(true)
    expect(linkVigente({ venceEl, revocadoEl: null }, new Date('2026-12-23T12:00:01Z'))).toBe(false)
    expect(linkVigente({ venceEl, revocadoEl: '2026-11-24T00:00:00Z' }, creado)).toBe(false)
  })

  it('el informe no lleva datos de otros alumnos ni del docente, y el nombre va acortado', () => {
    const informe = armarInforme({ nombre: 'Camila Ríos Pérez', materias: ['Matemática'], temas: [], intentos: [] }, 'Repasar', ahora)
    expect(Object.keys(informe).sort()).toEqual(
      ['aReforzar', 'dominados', 'enCamino', 'materias', 'nombre', 'notaDeTareas', 'porCorregir', 'practica', 'practicas', 'proximosPasos', 'tareas', 'ultimaVez'].sort(),
    )
    expect(informe.nombre).toBe('Camila P.')
  })

  it('un token inválido no se busca', () => {
    for (const t of ['', 'abc', null, undefined, 'a'.repeat(44), "x' OR 1=1 --".padEnd(43, 'a')]) expect(tokenConForma(t)).toBe(false)
  })
})

describe('AO7 · partirTemas', () => {
  it('muestra 5 y deja el resto para «Ver los otros N»', async () => {
    const { partirTemas } = await import('./informe-familia')
    const temas = Array.from({ length: 21 }, (_, i) => `Tema ${i + 1}`)
    const { visibles, resto } = partirTemas(temas)
    expect(visibles).toHaveLength(5)
    expect(resto).toHaveLength(16)
    expect(partirTemas(['a', 'b'])).toEqual({ visibles: ['a', 'b'], resto: [] })
  })
})

describe('AO7 · primerasPalabras', () => {
  it('corta en 6 palabras con «…» y no toca lo corto', async () => {
    const { primerasPalabras } = await import('./informe-familia')
    expect(primerasPalabras('Repasar ecuaciones antes del parcial del viernes')).toBe('Repasar ecuaciones antes del parcial del…')
    expect(primerasPalabras('  Repasar   fracciones ')).toBe('Repasar fracciones')
    expect(primerasPalabras('   ')).toBe('')
  })
})

describe('LS404 · limpiarProximosPasos sin caracteres de control', () => {
  it('saca los de control y conserva los saltos de línea', () => {
    expect(limpiarProximosPasos('Repasar\u0000 la unidad 2\u007F\nPracticar\u001B con la guía')).toBe('Repasar la unidad 2\nPracticar con la guía')
  })
  it('lo que queda vacío después de sacarlos queda vacío', () => {
    expect(limpiarProximosPasos('\u0000\u0007  \u007F')).toBe('')
  })
})

describe('EQB37.1b · tareas entregadas que esperan corrección', () => {
  const armar = (intentos: Parameters<typeof armarInforme>[0]['intentos']) => armarInforme({ nombre: 'Nadia', materias: [], temas: [], intentos }, '', ahora)
  const tarea = (asignacionId: number, correctas: number, calificadas: number) => ({ completadoEl: '2026-11-20T10:00:00Z', correctas, calificadas, deTarea: true, asignacionId, ejercicios: 3 })

  it('las cuenta por tarea, no por intento, y no dan nota', () => {
    expect(armar([tarea(1, 0, 0), tarea(1, 0, 0), tarea(2, 0, 0)])).toMatchObject({ porCorregir: 2, notaDeTareas: null })
  })

  it('lo sin calificar no baja la nota, y un 0 corregido sí cuenta', () => {
    expect(armar([tarea(1, 3, 3), tarea(2, 0, 0)])).toMatchObject({ porCorregir: 1, notaDeTareas: 10 })
    expect(armar([tarea(1, 3, 3), tarea(2, 0, 3)])).toMatchObject({ porCorregir: 0, notaDeTareas: 5 })
  })

  it('con un intento corregido de esa tarea ya no espera; práctica y diagnóstico no son tareas', () => {
    expect(armar([tarea(1, 0, 0), tarea(1, 2, 3), { ...tarea(2, 0, 0), deTarea: false }, { ...tarea(3, 0, 0), diagnostico: true }]).porCorregir).toBe(0)
  })
})

describe('EQB39.3 · tareas y prácticas se cuentan por separado', () => {
  const intento = (extra: Record<string, unknown>) => ({ completadoEl: '2026-12-01T12:00:00.000Z', correctas: 1, calificadas: 1, ...extra })
  const contar = (intentos: ReturnType<typeof intento>[]) => {
    const i = armarInforme({ nombre: 'Beto', materias: [], temas: [], intentos }, '', new Date('2026-12-23T12:00:00.000Z'))
    return [i.tareas, i.practicas]
  }
  it('quien solo hizo la tarea no practicó, aunque la haya hecho dos veces', () => {
    expect(contar([intento({ deTarea: true, asignacionId: 4 }), intento({ deTarea: true, asignacionId: 4 })])).toEqual([1, 0])
  })
  it('las prácticas van aparte y los diagnósticos no cuentan', () => {
    expect(contar([intento({ deTarea: true, asignacionId: 4 }), intento({}), intento({}), intento({ deTarea: true, asignacionId: 5, diagnostico: true })])).toEqual([1, 2])
  })
})

describe('EQB40.1b · armarInforme y la nota parcial', () => {
  const informeDe = (calificadas: number, ejercicios: number) =>
    armarInforme(
      { nombre: 'Ana Prueba', materias: [], temas: [], intentos: [{ deTarea: true, diagnostico: false, asignacionId: 1, correctas: calificadas, calificadas, ejercicios, completadoEl: '2026-12-20T10:00:00.000Z' }] },
      '',
      new Date('2026-12-23T00:00:00Z'),
    )
  it('cuenta las respuestas pendientes solo cuando las hay', () => {
    expect(informeDe(3, 5).respuestasPorCorregir).toBe(2)
    expect(informeDe(5, 5)).not.toHaveProperty('respuestasPorCorregir')
  })
})

describe('EQD1.3 · el informe separa por materia si hay más de una', () => {
  const tema = (tema: string, estado: 'dominado' | 'flojo' | 'sin_datos', materia?: string) => ({ tema, estado, correctas: 3, calificadas: 10, ...(materia ? { materia } : {}) })
  const armar = (materias: string[], temas: ReturnType<typeof tema>[]) => armarInforme({ nombre: 'Ana Ríos', materias, temas, intentos: [] }, '', new Date('2026-12-27T12:00:00Z'))

  it('dos materias: cada una con sus listas, y el mismo tema no se contradice', () => {
    const r = armar(['Matemática', 'Física'], [tema('Funciones', 'flojo', 'Física'), tema('Funciones', 'dominado', 'Matemática'), tema('Vectores', 'sin_datos', 'Física')])
    expect(r.porMateria).toEqual([
      { materia: 'Matemática', dominados: ['Funciones'], aReforzar: [], enCamino: [] },
      { materia: 'Física', dominados: [], aReforzar: ['Funciones'], enCamino: ['Vectores'] },
    ])
  })

  it('lo que no se sabe de qué materia es va aparte, sin inventarle una', () => {
    const r = armar(['Matemática', 'Física'], [tema('Funciones', 'flojo', 'Física'), tema('Fracciones', 'flojo')])
    expect(r.porMateria?.map((m) => [m.materia, m.aReforzar])).toEqual([['Física', ['Funciones']], [null, ['Fracciones']]])
  })

  it('con una sola (aunque sean dos cursos) el informe es el de siempre', () => {
    const temas = [tema('Funciones', 'flojo'), tema('Potencias', 'dominado')]
    const r = armar(['Matemática', 'matematica'], temas)
    expect(r).not.toHaveProperty('porMateria')
    expect(r).toMatchObject({ aReforzar: ['Funciones'], dominados: ['Potencias'], enCamino: [] })
  })
})
