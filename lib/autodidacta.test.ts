import { describe, expect, it } from 'vitest'
import { nombrePropuestoDeMateria, nivelDeLaMateria, accesoALaMateria, temasParaPracticar, diasHastaElExamen, fechaDeExamenValida, limitesDeLaFechaDeExamen, paseAlCambiarLaFecha, estadoPorTema, paseHastaPara, paseVigente, planHastaElExamen, avisoDeLaSemanaDelFinal, enLaSemanaDelFinal, examenYaPaso, SIMULACRO_CORTO, preguntasDelDiagnostico, diagnosticoDeLaMateria, temasDelDiagnostico, puedeGenerar, resultadoPorTema } from './autodidacta'

const HOY = new Date('2027-02-01T15:00:00-03:00')

describe('E1 · lo que ya sabés y lo que tenés que reforzar', () => {
  it('suma diagnóstico, prácticas y simulacros, tema por tema', () => {
    const estados = estadoPorTema(
      ['Cultura', 'Etnocentrismo', 'Rituales', 'Parentesco'],
      [
        { por_tema: [{ tema: 'Cultura', correctas: 1, total: 1 }, { tema: 'Etnocentrismo', correctas: 0, total: 1 }, { tema: 'Rituales', correctas: 1, total: 1 }] },
        { por_tema: [{ tema: 'cultura', correctas: 2, total: 2 }, { tema: 'Etnocentrismo', correctas: 1, total: 2 }] },
      ],
    )
    expect(estados.map((e) => [e.tema, e.estado])).toEqual([
      ['Cultura', 'sabido'],
      ['Etnocentrismo', 'reforzar'],
      ['Rituales', 'sin_datos'], // una sola respuesta bien: todavía no alcanza para "sabido"
      ['Parentesco', 'sin_datos'],
    ])
  })

  it('de las respuestas de un cuestionario, por tema', () => {
    expect(
      resultadoPorTema([
        { topicName: 'Cultura', isCorrect: true },
        { topicName: 'Cultura', isCorrect: false },
        { topicName: 'Rituales', isCorrect: true },
        { topicName: 'Rituales', isCorrect: null },
      ]),
    ).toEqual([
      { tema: 'Cultura', correctas: 1, total: 2 },
      { tema: 'Rituales', correctas: 1, total: 1 },
    ])
  })
})

describe('E1 · el plan hasta el examen (reparto de temas en los días)', () => {
  const temas = [
    { tema: 'A', estado: 'reforzar' as const },
    { tema: 'B', estado: 'reforzar' as const },
    { tema: 'C', estado: 'sin_datos' as const },
    { tema: 'D', estado: 'sabido' as const },
    { tema: 'E', estado: 'reforzar' as const },
  ]

  it('días hasta el examen, en Argentina', () => {
    expect(diasHastaElExamen(HOY, '2027-02-24')).toBe(23)
    expect(diasHastaElExamen(new Date('2027-02-01T23:30:00-03:00'), '2027-02-02')).toBe(1)
    expect(diasHastaElExamen(HOY, '2027-01-30')).toBe(-2)
  })

  it('con 8 días: primero lo flojo, después lo sin datos, y los dos últimos días simulacro', () => {
    const plan = planHastaElExamen({ temas, hoy: HOY, fechaExamen: '2027-02-09' })
    expect(plan).toHaveLength(8)
    // 6 días de estudio para 4 temas: uno por día, lo flojo (A, B, E) antes que lo sin datos (C).
    expect(plan[0]).toEqual({ fecha: '2027-02-01', temas: ['A'], simulacro: false })
    expect(plan.slice(0, 4).map((d) => d.temas[0])).toEqual(['A', 'B', 'E', 'C'])
    expect(plan.slice(-2).every((d) => d.simulacro)).toBe(true)
    // Todo lo flojo y lo sin datos aparece antes de los simulacros; lo sabido, no.
    const estudiados = plan.filter((d) => !d.simulacro).flatMap((d) => d.temas)
    for (const t of ['A', 'B', 'C', 'E']) expect(estudiados).toContain(t)
    expect(estudiados).not.toContain('D')
  })

  it('con todo sabido, se repasa todo; sin días, no hay plan', () => {
    const plan = planHastaElExamen({ temas: [{ tema: 'X', estado: 'sabido' }], hoy: HOY, fechaExamen: '2027-02-03' })
    expect(plan.flatMap((d) => d.temas)).toContain('X')
    expect(planHastaElExamen({ temas, hoy: HOY, fechaExamen: '2027-02-01' })).toEqual([])
  })

  it('el diagnóstico: una pregunta por tema, entre 5 y 20', () => {
    expect(preguntasDelDiagnostico(3)).toBe(5)
    expect(preguntasDelDiagnostico(12)).toBe(12)
    expect(preguntasDelDiagnostico(40)).toBe(20)
  })
})

describe('BK3 · la semana del final', () => {
  const temas = [
    { tema: 'A', estado: 'reforzar' as const },
    { tema: 'B', estado: 'reforzar' as const },
    { tema: 'C', estado: 'sin_datos' as const },
    { tema: 'D', estado: 'sabido' as const },
    { tema: 'E', estado: 'reforzar' as const },
    { tema: 'F', estado: 'reforzar' as const },
  ]

  it('con 7 días o menos, cada día es un simulacro corto con temas flojos', () => {
    const plan = planHastaElExamen({ temas, hoy: HOY, fechaExamen: '2027-02-08' }) // 7 días
    expect(plan).toHaveLength(7)
    expect(plan.every((d) => d.simulacro && d.corto)).toBe(true)
    expect(plan[0].temas).toEqual(['A', 'B', 'E'])
    expect(plan[1].temas).toEqual(['F', 'A', 'B']) // rota: lo flojo vuelve antes de la fecha
    for (const d of plan) for (const t of d.temas) expect(['A', 'B', 'E', 'F']).toContain(t) // nunca lo sabido ni lo sin datos
  })

  it('con 8 días todavía es el plan de siempre', () => {
    const plan = planHastaElExamen({ temas, hoy: HOY, fechaExamen: '2027-02-09' })
    expect(plan.some((d) => d.corto)).toBe(false)
  })

  it('con todo sabido se repasa todo; el día del examen no hay plan', () => {
    const plan = planHastaElExamen({ temas: [{ tema: 'X', estado: 'sabido' }], hoy: HOY, fechaExamen: '2027-02-04' })
    expect(plan).toHaveLength(3)
    expect(plan.flatMap((d) => d.temas)).toEqual(['X', 'X', 'X'])
    expect(planHastaElExamen({ temas, hoy: HOY, fechaExamen: '2027-02-01' })).toEqual([])
  })

  it('el simulacro corto es de 20 minutos', () => {
    expect(SIMULACRO_CORTO.minutos).toBe(20)
  })

  it('el aviso: faltan N, hoy es el examen, o nada (con fechas simuladas)', () => {
    const dias = (hoy: string, examen: string) => diasHastaElExamen(new Date(`${hoy}T12:00:00-03:00`), examen)
    expect(avisoDeLaSemanaDelFinal(dias('2027-02-01', '2027-02-09'))).toBeNull() // 8
    expect(avisoDeLaSemanaDelFinal(dias('2027-02-01', '2027-02-08'))).toEqual({ tipo: 'faltan', dias: 7 })
    expect(avisoDeLaSemanaDelFinal(dias('2027-02-01', '2027-02-02'))).toEqual({ tipo: 'faltan', dias: 1 })
    expect(avisoDeLaSemanaDelFinal(dias('2027-02-01', '2027-02-01'))).toEqual({ tipo: 'hoy-es-el-examen' })
    expect(avisoDeLaSemanaDelFinal(dias('2027-02-02', '2027-02-01'))).toBeNull() // ya pasó
    expect(avisoDeLaSemanaDelFinal(null)).toBeNull()
  })

  it('«¿Cómo te fue?» aparece recién el día después del examen', () => {
    expect(examenYaPaso(0)).toBe(false)
    expect(examenYaPaso(-1)).toBe(true)
    expect(examenYaPaso(3)).toBe(false)
    expect(examenYaPaso(null)).toBe(false)
    expect(enLaSemanaDelFinal(0)).toBe(true)
    expect(enLaSemanaDelFinal(8)).toBe(false)
  })
})

describe('E2 · el pase por materia', () => {
  it('vale hasta el examen + 7; si el examen ya pasó, hasta hoy + 7', () => {
    expect(paseHastaPara('2027-02-20', HOY)).toBe('2027-02-27')
    expect(paseHastaPara('2027-01-10', HOY)).toBe('2027-02-08')
    expect(paseHastaPara(null, HOY)).toBe('2027-02-08')
  })

  it('está vigente hasta ese día inclusive, en hora argentina', () => {
    expect(paseVigente('2027-02-01', HOY)).toBe(true)
    expect(paseVigente('2027-01-31', HOY)).toBe(false)
    expect(paseVigente(null, HOY)).toBe(false)
    // 23:30 del 1/2 en Argentina ya es 2/2 en UTC: sigue valiendo.
    expect(paseVigente('2027-02-01', new Date('2027-02-01T23:30:00-03:00'))).toBe(true)
  })

  it('gratis: el diagnóstico (dos intentos) y dos prácticas; ningún simulacro', () => {
    const nuevo = accesoALaMateria({ paseHasta: null, usos: {}, hoy: HOY })
    expect(nuevo).toEqual({ pase: null, quedan: { diagnostico: 2, practica: 2, simulacro: 0 } })
    expect(puedeGenerar(nuevo, 'practica')).toBe(true)
    expect(puedeGenerar(nuevo, 'simulacro')).toBe(false)
    const usado = accesoALaMateria({ paseHasta: null, usos: { diagnostico: 1, practica: 2 }, hoy: HOY })
    expect(usado.quedan).toEqual({ diagnostico: 1, practica: 0, simulacro: 0 })
    expect(puedeGenerar(usado, 'practica')).toBe(false)
  })

  it('con el pase vigente, todo; vencido, vuelve a lo gratis', () => {
    const conPase = accesoALaMateria({ paseHasta: '2027-02-27', usos: { practica: 9, simulacro: 3 }, hoy: HOY })
    expect(conPase.pase).toBe('2027-02-27')
    expect(puedeGenerar(conPase, 'simulacro')).toBe(true)
    expect(puedeGenerar(conPase, 'practica')).toBe(true)
    const vencido = accesoALaMateria({ paseHasta: '2027-01-20', usos: { practica: 9 }, hoy: HOY })
    expect(vencido.pase).toBeNull()
    expect(puedeGenerar(vencido, 'practica')).toBe(false)
  })
})

describe('paseAlCambiarLaFecha (U2)', () => {
  // 23/11 a las 12 en Argentina.
  const hoy = new Date('2026-11-23T15:00:00Z')

  it('corre el pase para adelante: fecha nueva + 7 días', () => {
    expect(paseAlCambiarLaFecha({ paseHasta: '2026-12-17', corridoEl: null, fechaNueva: '2026-12-20', hoy })).toEqual({
      paseHasta: '2026-12-27',
      resultado: 'corrido',
    })
  })

  it('nunca lo acorta: si la fecha nueva es antes, queda como estaba y la vez no se gasta', () => {
    expect(paseAlCambiarLaFecha({ paseHasta: '2026-12-17', corridoEl: null, fechaNueva: '2026-12-01', hoy })).toEqual({
      paseHasta: '2026-12-17',
      resultado: 'no-acorta',
    })
    // Con la misma fecha, igual.
    expect(paseAlCambiarLaFecha({ paseHasta: '2026-12-17', corridoEl: null, fechaNueva: '2026-12-10', hoy }).resultado).toBe('no-acorta')
  })

  it('una sola vez por pase: el segundo cambio no lo mueve', () => {
    expect(
      paseAlCambiarLaFecha({ paseHasta: '2026-12-27', corridoEl: '2026-11-23T15:00:00Z', fechaNueva: '2027-01-15', hoy }),
    ).toEqual({ paseHasta: '2026-12-27', resultado: 'ya-corrido' })
  })

  it('sin pase vigente no hay nada que correr', () => {
    expect(paseAlCambiarLaFecha({ paseHasta: null, corridoEl: null, fechaNueva: '2026-12-20', hoy }).resultado).toBe('sin-pase')
    expect(paseAlCambiarLaFecha({ paseHasta: '2026-11-20', corridoEl: null, fechaNueva: '2026-12-20', hoy })).toEqual({
      paseHasta: '2026-11-20',
      resultado: 'sin-pase',
    })
  })
})

describe('fechaDeExamenValida (U2)', () => {
  const hoy = new Date('2026-11-23T15:00:00Z')
  it('acepta de hoy en adelante, hasta dos años', () => {
    expect(fechaDeExamenValida('2026-11-23', hoy)).toBe(true)
    expect(fechaDeExamenValida('2027-03-01', hoy)).toBe(true)
  })
  it('rechaza el pasado, fechas que no existen, formatos raros y lo muy lejano', () => {
    expect(fechaDeExamenValida('2026-11-22', hoy)).toBe(false)
    expect(fechaDeExamenValida('2026-02-30', hoy)).toBe(false)
    expect(fechaDeExamenValida('23/12/2026', hoy)).toBe(false)
    expect(fechaDeExamenValida('2029-01-01', hoy)).toBe(false)
    expect(fechaDeExamenValida(null, hoy)).toBe(false)
  })
})

describe('limitesDeLaFechaDeExamen (LS270b)', () => {
  it('son exactamente los días que acepta fechaDeExamenValida: hoy y hoy + 730 sí; ayer y hoy + 731 no', () => {
    for (const hoy of [new Date('2026-11-23T15:00:00Z'), new Date('2027-03-01T01:30:00Z'), new Date('2028-02-28T23:30:00-03:00')]) {
      const { min, max } = limitesDeLaFechaDeExamen(hoy)
      const mas = (f: string, d: number) => new Date(Date.parse(`${f}T00:00:00Z`) + d * 86_400_000).toISOString().slice(0, 10)
      expect(fechaDeExamenValida(min, hoy)).toBe(true)
      expect(fechaDeExamenValida(max, hoy)).toBe(true)
      expect(fechaDeExamenValida(mas(min, -1), hoy)).toBe(false)
      expect(fechaDeExamenValida(mas(max, 1), hoy)).toBe(false)
    }
  })
  it('usa el día de Argentina: a las 01:30 UTC todavía es el día anterior', () => {
    expect(limitesDeLaFechaDeExamen(new Date('2027-03-01T01:30:00Z')).min).toBe('2027-02-28')
  })
})

describe('nivelDeLaMateria (BI4)', () => {
  it('usa el nivel real de la materia y, sin uno válido, Superior', () => {
    expect(nivelDeLaMateria('Secundario')).toBe('Secundario')
    expect(nivelDeLaMateria('Primario')).toBe('Primario')
    expect(nivelDeLaMateria('Superior')).toBe('Superior')
    for (const raro of [null, undefined, '', 'universitario', 3]) expect(nivelDeLaMateria(raro)).toBe('Superior')
  })
})

describe('BI1 · temasParaPracticar', () => {
  const u = (n: number, temas: string[]) => ({ id: `u${n}`, name: `Unidad ${n}`, topics: temas.map((t) => ({ id: `${n}-${t}`, name: t })) })
  const e = (tema: string, estado: 'sabido' | 'reforzar' | 'sin_datos') => ({ tema, estado })

  it('con menos temas que preguntas devuelve todos los de las unidades elegidas', () => {
    const r = temasParaPracticar({ unidades: [u(1, ['A', 'B'])], estados: [], cantidad: 10 })
    expect(r.map((t) => t.name)).toEqual(['A', 'B'])
  })

  it('con más temas que preguntas, elige primero los flojos, después sin datos y después los sabidos', () => {
    const r = temasParaPracticar({
      unidades: [u(1, ['A', 'B', 'C', 'D'])],
      estados: [e('A', 'sabido'), e('B', 'sin_datos'), e('C', 'reforzar'), e('D', 'sabido')],
      cantidad: 2,
    })
    expect(r.map((t) => t.name).sort()).toEqual(['B', 'C'])
  })

  it('reparte parejo entre las unidades elegidas', () => {
    const r = temasParaPracticar({
      unidades: [u(1, ['A1', 'A2', 'A3', 'A4']), u(2, ['B1', 'B2', 'B3', 'B4'])],
      estados: [],
      cantidad: 4,
    })
    expect(r.filter((t) => t.id.startsWith('1-'))).toHaveLength(2)
    expect(r.filter((t) => t.id.startsWith('2-'))).toHaveLength(2)
  })

  it('si una unidad tiene pocos temas, el resto va a la otra', () => {
    const r = temasParaPracticar({ unidades: [u(1, ['A1']), u(2, ['B1', 'B2', 'B3', 'B4'])], estados: [], cantidad: 4 })
    expect(r).toHaveLength(4)
    expect(r.filter((t) => t.id.startsWith('2-'))).toHaveLength(3)
  })

  it('dentro de cada unidad, los flojos primero', () => {
    const r = temasParaPracticar({
      unidades: [u(1, ['A1', 'A2']), u(2, ['B1', 'B2'])],
      estados: [e('A1', 'sabido'), e('A2', 'reforzar'), e('B1', 'sabido'), e('B2', 'reforzar')],
      cantidad: 2,
    })
    expect(r.map((t) => t.name).sort()).toEqual(['A2', 'B2'])
  })

  it('sin unidades o sin cantidad, no devuelve nada; no repite temas', () => {
    expect(temasParaPracticar({ unidades: [], estados: [], cantidad: 5 })).toEqual([])
    expect(temasParaPracticar({ unidades: [u(1, ['A'])], estados: [], cantidad: 0 })).toEqual([])
    const r = temasParaPracticar({ unidades: [u(1, ['A', 'A'])], estados: [], cantidad: 5 })
    expect(new Set(r.map((t) => t.id)).size).toBe(r.length)
  })

  it('reconoce el estado sin tildes ni mayúsculas', () => {
    const r = temasParaPracticar({ unidades: [u(1, ['Área', 'Otro'])], estados: [e('area', 'reforzar'), e('otro', 'sabido')], cantidad: 1 })
    expect(r.map((t) => t.name)).toEqual(['Área'])
  })

  it('la prioridad es global: con u1 sabida y u2 por reforzar, salen los de reforzar', () => {
    const r = temasParaPracticar({
      unidades: [u(1, ['A1', 'A2']), u(2, ['B1', 'B2'])],
      estados: [e('A1', 'sabido'), e('A2', 'sabido'), e('B1', 'reforzar'), e('B2', 'reforzar')],
      cantidad: 2,
    })
    expect(r.map((t) => t.name)).toEqual(['B1', 'B2'])
  })

  it('sale por nivel: flojos, sin datos y sabidos, y completa con los sabidos', () => {
    const r = temasParaPracticar({
      unidades: [u(1, ['A1', 'A2']), u(2, ['B1', 'B2'])],
      estados: [e('A1', 'sabido'), e('A2', 'sin_datos'), e('B1', 'reforzar'), e('B2', 'sabido')],
      cantidad: 4,
    })
    expect(r.map((t) => t.name)).toEqual(['B1', 'A2', 'A1', 'B2'])
  })
})

describe('BI7e · nombrePropuestoDeMateria', () => {
  it('usa el título leído si viene', () => {
    expect(nombrePropuestoDeMateria('programa.pdf', '  Didáctica de la Matemática ')).toBe('Didáctica de la Matemática')
  })
  it('si no, usa el archivo sin extensión, con espacios y mayúscula inicial', () => {
    expect(nombrePropuestoDeMateria('didactica_de-la matematica.pdf')).toBe('Didactica de la matematica')
    expect(nombrePropuestoDeMateria('algebra.docx', '')).toBe('Algebra')
    expect(nombrePropuestoDeMateria('.pdf')).toBe('')
  })
  it('no corta puntos del medio, respeta tildes y no pasa de 120', () => {
    expect(nombrePropuestoDeMateria('Programa 2.0.pdf')).toBe('Programa 2.0')
    expect(nombrePropuestoDeMateria('álgebra lineal.docx')).toBe('Álgebra lineal')
    expect(nombrePropuestoDeMateria('x.pdf', '   ')).toBe('X')
    expect(nombrePropuestoDeMateria('x.pdf', 'a'.repeat(200))).toHaveLength(120)
  })
})

describe('CD4 · diagnosticoDeLaMateria', () => {
  it('cantidad, temas y minutos salen de una sola cuenta', () => {
    expect(diagnosticoDeLaMateria(3)).toEqual({ preguntas: 5, temas: 3, minutos: 8, todoElPrograma: true })
    expect(diagnosticoDeLaMateria(12)).toEqual({ preguntas: 12, temas: 12, minutos: 18, todoElPrograma: true })
    // CD7: los 20 temas se reparten en todo el programa, así que siempre es «de todo el programa».
    expect(diagnosticoDeLaMateria(103)).toEqual({ preguntas: 20, temas: 20, minutos: 30, todoElPrograma: true })
    expect(diagnosticoDeLaMateria(0)).toEqual({ preguntas: 0, temas: 0, minutos: 0, todoElPrograma: true })
    expect(diagnosticoDeLaMateria(103).preguntas).toBe(preguntasDelDiagnostico(103))
  })
})

describe('CD7 · temasDelDiagnostico', () => {
  const unidad = (n: number, largo: number, desde = 0) => ({ id: `u${n}`, topics: Array.from({ length: largo }, (_, i) => ({ id: `u${n}t${i + desde}`, name: `U${n} T${i}` })) })
  const porUnidad = (r: { id: string }[]) => {
    const c: Record<string, number> = {}
    for (const t of r) c[t.id.split('t')[0]] = (c[t.id.split('t')[0]] ?? 0) + 1
    return c
  }

  it('5 unidades de 20/20/20/20/23: 4 o 5 de cada una, 20 en total', () => {
    const r = temasDelDiagnostico([unidad(1, 20), unidad(2, 20), unidad(3, 20), unidad(4, 20), unidad(5, 23)])
    expect(r).toHaveLength(20)
    for (const n of Object.values(porUnidad(r))) expect([4, 5]).toContain(n)
    expect(Object.keys(porUnidad(r))).toHaveLength(5)
  })

  it('unidades desparejas (1, 50, 3): al menos uno de cada una, 20 en total', () => {
    const r = temasDelDiagnostico([unidad(1, 1), unidad(2, 50), unidad(3, 3)])
    expect(r).toHaveLength(20)
    const c = porUnidad(r)
    expect(c.u1).toBe(1)
    expect(c.u3).toBeGreaterThanOrEqual(1)
    expect(c.u3).toBeLessThanOrEqual(3)
    expect(c.u2).toBeGreaterThan(c.u3)
  })

  it('más unidades que 20: 20 temas de 20 unidades distintas, repartidas por el programa', () => {
    const us = Array.from({ length: 30 }, (_, i) => unidad(i, 4))
    const r = temasDelDiagnostico(us)
    expect(r).toHaveLength(20)
    expect(Object.keys(porUnidad(r))).toHaveLength(20)
    expect(r[0].id.startsWith('u0t')).toBe(true)
    expect(Number(r[19].id.split('t')[0].slice(1))).toBeGreaterThanOrEqual(25)
  })

  it('20 temas o menos: todos, en orden; sin temas: vacío', () => {
    const us = [unidad(1, 3), unidad(2, 0), unidad(3, 9)]
    expect(temasDelDiagnostico(us).map((t) => t.id)).toEqual([...us[0].topics, ...us[2].topics].map((t) => t.id))
    expect(temasDelDiagnostico([])).toEqual([])
  })

  it('mantiene el orden del programa, sin repetir y es determinista', () => {
    const us = [unidad(1, 20), unidad(2, 20), unidad(3, 20), unidad(4, 20), unidad(5, 23)]
    const todos = us.flatMap((u) => u.topics.map((t) => t.id))
    const r = temasDelDiagnostico(us)
    const pos = r.map((t) => todos.indexOf(t.id))
    expect(pos).toEqual([...pos].sort((a, b) => a - b))
    expect(new Set(pos).size).toBe(20)
    expect(temasDelDiagnostico(us)).toEqual(r)
  })
})
