import { describe, expect, it } from 'vitest'
import { formatearNotaDeTareas, notaDeMejoresIntentos, temaQueMasMejoro, fraseDePractica, fraseDeTareas, mejoraEnPractica, notaSobreDiez, poblacionDe, separar, type IntentoParaSeparar } from './dos-poblaciones'

const intento = (p: Partial<IntentoParaSeparar>): IntentoParaSeparar => ({ deTarea: false, ejercicios: 10, correctas: 5, calificadas: 10, ...p })

describe('poblacionDe', () => {
  it('con tarea es tarea; sin tarea es práctica; un diagnóstico no es ninguna de las dos', () => {
    expect(poblacionDe({ deTarea: true })).toBe('tarea')
    expect(poblacionDe({ deTarea: false })).toBe('practica')
    expect(poblacionDe({ deTarea: true, diagnostico: true })).toBe('diagnostico')
  })
})

describe('separar', () => {
  const intentos = [
    intento({ deTarea: true, correctas: 9, calificadas: 10 }),
    intento({ deTarea: true, correctas: 7, calificadas: 10, ejercicios: 10 }),
    intento({ deTarea: false, ejercicios: 8, correctas: 2, calificadas: 8, completadoEl: '2026-11-01' }),
    intento({ deTarea: false, ejercicios: 6, correctas: 5, calificadas: 6, completadoEl: '2026-11-08' }),
    intento({ deTarea: true, diagnostico: true, correctas: 1, calificadas: 10 }),
  ]
  const r = separar(intentos)

  it('la nota de tareas sólo mira tareas, sin el diagnóstico', () => {
    expect(r.tareas).toMatchObject({ intentos: 2, correctas: 16, calificadas: 20, porcentaje: 80, nota: 8 })
  })

  it('la práctica cuenta ejercicios y no mezcla la nota de tareas', () => {
    expect(r.practica).toMatchObject({ intentos: 2, ejercicios: 14, correctas: 7, calificadas: 14, porcentaje: 50 })
  })

  it('el diagnóstico queda aparte', () => {
    expect(r.diagnosticos.intentos).toBe(1)
  })

  it('el porcentaje de cada población no es el de la suma de las dos', () => {
    const todo = Math.round((100 * (16 + 7)) / (20 + 14))
    expect([r.tareas.porcentaje, r.practica.porcentaje]).not.toContain(todo)
  })

  it('sin intentos de un tipo, esa población queda en cero y sin porcentaje', () => {
    const soloPractica = separar([intento({ deTarea: false })])
    expect(soloPractica.tareas).toMatchObject({ intentos: 0, porcentaje: null, nota: null })
    expect(separar([]).practica).toMatchObject({ intentos: 0, ejercicios: 0, porcentaje: null, mejora: null })
  })
})

describe('mejoraEnPractica', () => {
  it('compara la segunda mitad con la primera, en puntos', () => {
    expect(
      mejoraEnPractica([
        intento({ correctas: 3, calificadas: 10, completadoEl: '2026-11-01' }),
        intento({ correctas: 7, calificadas: 10, completadoEl: '2026-11-10' }),
      ]),
    ).toBe(40)
  })

  it('ordena por fecha aunque lleguen desordenados', () => {
    expect(
      mejoraEnPractica([
        intento({ correctas: 8, calificadas: 10, completadoEl: '2026-11-10' }),
        intento({ correctas: 4, calificadas: 10, completadoEl: '2026-11-01' }),
      ]),
    ).toBe(40)
  })

  it('con un solo intento, o sin respuestas corregidas, no inventa nada', () => {
    expect(mejoraEnPractica([intento({ completadoEl: '2026-11-01' })])).toBeNull()
    expect(mejoraEnPractica([intento({ calificadas: 0, completadoEl: 'a' }), intento({ calificadas: 0, completadoEl: 'b' })])).toBeNull()
  })

  it('puede dar negativo: lo decide quien lo muestra', () => {
    expect(
      mejoraEnPractica([
        intento({ correctas: 9, calificadas: 10, completadoEl: '2026-11-01' }),
        intento({ correctas: 5, calificadas: 10, completadoEl: '2026-11-02' }),
      ]),
    ).toBe(-40)
  })
})

describe('notaSobreDiez', () => {
  it('un decimal, y null sin corregidas', () => {
    expect(notaSobreDiez(7, 9)).toBe(7.8)
    expect(notaSobreDiez(0, 0)).toBeNull()
  })
})

describe('frases', () => {
  it('la nota de tareas y la práctica se dicen por separado', () => {
    const r = separar([
      intento({ deTarea: true, correctas: 8, calificadas: 10 }),
      intento({ ejercicios: 8, correctas: 2, calificadas: 8, completadoEl: '2026-11-01' }),
      intento({ ejercicios: 6, correctas: 5, calificadas: 6, completadoEl: '2026-11-08' }),
    ])
    expect(fraseDeTareas(r.tareas)).toBe('Nota de tareas: 8,0 de 10')
    expect(fraseDePractica(r.practica)).toBe('Práctica: 14 ejercicios, mejora de 58 puntos')
  })

  it('sin tareas ni práctica, lo dice; sin mejora positiva no la menciona', () => {
    expect(fraseDeTareas(separar([]).tareas)).toBe('Sin tareas entregadas todavía')
    expect(fraseDePractica(separar([]).practica)).toBe('Sin práctica todavía')
    const baja = separar([
      intento({ correctas: 9, calificadas: 10, completadoEl: '2026-11-01' }),
      intento({ correctas: 5, calificadas: 10, completadoEl: '2026-11-02' }),
    ])
    expect(fraseDePractica(baja.practica)).toBe('Práctica: 20 ejercicios')
  })
})

describe('temaQueMasMejoro', () => {
  const r = (tema: string, correcta: boolean, dia: number) => ({ tema, correcta, completadoEl: `2026-11-${String(dia).padStart(2, '0')}` })

  it('elige el tema con más mejora entre la primera y la segunda mitad', () => {
    const resp = [
      r('Fracciones', false, 1), r('Fracciones', false, 2), r('Fracciones', true, 3), r('Fracciones', true, 4),
      r('Potencias', true, 1), r('Potencias', false, 2), r('Potencias', true, 3), r('Potencias', true, 4),
    ]
    expect(temaQueMasMejoro(resp)).toEqual({ tema: 'Fracciones', puntos: 100 })
  })

  it('sin mejora positiva o con pocas respuestas, nada', () => {
    expect(temaQueMasMejoro([r('A', true, 1), r('A', true, 2), r('A', true, 3), r('A', true, 4)])).toBeNull()
    expect(temaQueMasMejoro([r('A', false, 1), r('A', true, 2)])).toBeNull()
    expect(temaQueMasMejoro([])).toBeNull()
  })
})

describe('notaDeMejoresIntentos: una sola definición de la nota de tareas', () => {
  it('de cada tarea cuenta el mejor intento: 3/10 y 9/10 de la misma tarea dan 9, no 6', () => {
    expect(notaDeMejoresIntentos([{ asignacionId: 1, correctas: 3, calificadas: 10 }, { asignacionId: 1, correctas: 9, calificadas: 10 }])).toBe(9)
  })

  it('promedia entre tareas distintas', () => {
    expect(
      notaDeMejoresIntentos([
        { asignacionId: 1, correctas: 3, calificadas: 10 },
        { asignacionId: 1, correctas: 9, calificadas: 10 },
        { asignacionId: 2, correctas: 5, calificadas: 10 },
      ]),
    ).toBe(7)
  })

  it('sin respuestas corregidas, null; y separar() usa la misma cuenta', () => {
    expect(notaDeMejoresIntentos([{ asignacionId: 1, correctas: 0, calificadas: 0 }])).toBeNull()
    const r = separar([intento({ deTarea: true, asignacionId: 1, correctas: 3 }), intento({ deTarea: true, asignacionId: 1, correctas: 9 })])
    expect(r.tareas.nota).toBe(9)
  })
})

describe('formatearNotaDeTareas', () => {
  it('un decimal y coma, igual en todas las pantallas', () => {
    expect(formatearNotaDeTareas(1.7)).toBe('1,7 de 10')
    expect(formatearNotaDeTareas(8)).toBe('8,0 de 10')
  })
})
