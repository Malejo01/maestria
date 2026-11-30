import { describe, expect, it } from 'vitest'
import {
  HORAS_PARA_DESHACER,
  UMBRAL_POR_DEFECTO,
  accionAlDeshacer,
  alumnosQueRecibenAlgo,
  cuestionariosNecesarios,
  cuestionariosQueQuedan,
  entranTodas,
  esTemaFlojo,
  planDePractica,
  proponerReparto,
  puedeDeshacer,
  sinLosExcluidos,
  tituloDePractica,
} from './reparto-practica'
import { resultadosPorAlumno, type AlumnoDelGrupo, type TemaDelDiagnostico } from './diagnostico-alumnos'
import type { ResultadoDeTema } from './diagnostico-resultados'
import type { ProgramUnit } from './types'

const unidades = [
  { id: 'u1', name: 'Unidad I · Números', topics: [] },
  { id: 'u2', name: 'Unidad II · Ecuaciones', topics: [] },
] as unknown as ProgramUnit[]

const temas: TemaDelDiagnostico[] = [
  { temaId: 't1', nombre: 'Naturales', unidadId: 'u1' },
  { temaId: 't2', nombre: 'Enteros', unidadId: 'u1' },
  { temaId: 't3', nombre: 'Lineales', unidadId: 'u2' },
  { temaId: 't4', nombre: 'Sueltos', unidadId: null },
]
const r = (temaId: string, bien: number, total: number): ResultadoDeTema => ({
  temaId,
  nombre: temaId,
  unidadId: null,
  bien,
  total,
  estado: bien === total ? 'acerto' : 'fallo',
})
const alumno = (userId: string, nombre = userId): AlumnoDelGrupo => ({ userId, nombre, invitado: false })

/** Arma el reporte por alumno real a partir de {userId: resultados}. */
function reporte(porAlumno: Record<string, ResultadoDeTema[]>, nombres: Record<string, string> = {}) {
  const grupo = Object.keys(porAlumno).map((id) => alumno(id, nombres[id] ?? id))
  return resultadosPorAlumno(grupo, temas, new Map(Object.entries(porAlumno))).alumnos
}

describe('esTemaFlojo (menos del 60 %)', () => {
  it('el umbral por defecto es 0,6', () => expect(UMBRAL_POR_DEFECTO).toBe(0.6))
  it('3 de 5 es justo el 60 %: no es flojo', () => expect(esTemaFlojo(3, 5)).toBe(false))
  it('2 de 5 (40 %) es flojo', () => expect(esTemaFlojo(2, 5)).toBe(true))
  it('4 de 5 (80 %) no es flojo: errar una de cinco no alcanza', () => expect(esTemaFlojo(4, 5)).toBe(false))
  it('0 de 2 es flojo; 1 de 2 (50 %) también; 2 de 2 no', () => {
    expect(esTemaFlojo(0, 2)).toBe(true)
    expect(esTemaFlojo(1, 2)).toBe(true)
    expect(esTemaFlojo(2, 2)).toBe(false)
  })
  it('sin preguntas respondidas no hay dato: no es flojo', () => expect(esTemaFlojo(0, 0)).toBe(false))
  it('respeta un umbral distinto', () => {
    expect(esTemaFlojo(3, 5, 0.7)).toBe(true)
    expect(esTemaFlojo(3, 5, 0.5)).toBe(false)
  })
})

describe('proponerReparto', () => {
  it('sin alumnos: nada', () => {
    expect(proponerReparto([], unidades)).toEqual({ practicas: [], sinPractica: [], noRindieron: [] })
  })

  it('una práctica por unidad, con los temas flojos de cada alumno que la necesita', () => {
    const alumnos = reporte({
      ana: [r('t1', 0, 2), r('t2', 2, 2), r('t3', 0, 2), r('t4', 2, 2)],
      beto: [r('t1', 1, 2), r('t2', 0, 2), r('t3', 2, 2), r('t4', 2, 2)],
    })
    const p = proponerReparto(alumnos, unidades)
    expect(p.practicas.map((x) => x.clave)).toEqual(['u1', 'u2'])
    const u1 = p.practicas[0]
    expect(u1.unidad).toBe('Unidad I · Números')
    expect(u1.temas).toEqual([
      { id: 't1', nombre: 'Naturales', alumnos: 2 },
      { id: 't2', nombre: 'Enteros', alumnos: 1 },
    ])
    expect(u1.alumnos.map((a) => [a.userId, a.temasFlojos.map((t) => t.id)])).toEqual([
      ['ana', ['t1']],
      ['beto', ['t1', 't2']],
    ])
    expect(p.practicas[1].alumnos.map((a) => a.userId)).toEqual(['ana'])
  })

  it('quien salió bien en todo va a sinPractica; quien no rindió, a noRindieron (y no cuenta)', () => {
    const alumnos = reporte({
      ana: [r('t1', 2, 2), r('t2', 2, 2), r('t3', 2, 2), r('t4', 2, 2)],
      beto: [],
      carla: [r('t1', 0, 2), r('t2', 2, 2), r('t3', 2, 2), r('t4', 2, 2)],
    })
    const p = proponerReparto(alumnos, unidades)
    expect(p.sinPractica.map((a) => a.userId)).toEqual(['ana'])
    expect(p.noRindieron.map((a) => a.userId)).toEqual(['beto'])
    expect(p.practicas).toHaveLength(1)
    expect(p.practicas[0].alumnos.map((a) => a.userId)).toEqual(['carla'])
  })

  it('un alumno a medias (rindió solo parte) recibe práctica por lo que rindió', () => {
    const alumnos = reporte({ ana: [r('t1', 0, 2)] })
    expect(alumnos[0].estado).toBe('a_medias')
    const p = proponerReparto(alumnos, unidades)
    expect(p.practicas[0].alumnos[0].userId).toBe('ana')
    expect(p.noRindieron).toEqual([])
  })

  it('los temas sin unidad conocida van a «Otros temas», al final', () => {
    const alumnos = reporte({ ana: [r('t1', 0, 2), r('t4', 0, 2)] })
    const p = proponerReparto(alumnos, unidades)
    expect(p.practicas.map((x) => x.clave)).toEqual(['u1', 'otros'])
    expect(p.practicas[1]).toMatchObject({ unidadId: null, unidad: 'Otros temas' })
  })

  it('una unidad que ya no está en el programa también va a «Otros temas»', () => {
    const alumnos = reporte({ ana: [r('t1', 0, 2)] })
    const p = proponerReparto(alumnos, [unidades[1]])
    expect(p.practicas[0].clave).toBe('otros')
  })

  it('el orden de las prácticas es el del programa, no el del reporte', () => {
    const alumnos = reporte({ ana: [r('t3', 0, 2), r('t1', 0, 2)] })
    expect(proponerReparto(alumnos, unidades).practicas.map((x) => x.clave)).toEqual(['u1', 'u2'])
  })

  it('con 8 alumnos de resultados variados reparte cada uno a lo suyo y nadie queda en dos listas', () => {
    const alumnos = reporte(
      {
        a1: [r('t1', 5, 5), r('t2', 5, 5), r('t3', 5, 5), r('t4', 5, 5)],
        a2: [r('t1', 3, 5), r('t2', 5, 5), r('t3', 5, 5), r('t4', 5, 5)],
        a3: [r('t1', 2, 5), r('t2', 1, 5), r('t3', 5, 5), r('t4', 5, 5)],
        a4: [r('t1', 0, 5), r('t2', 0, 5), r('t3', 0, 5), r('t4', 0, 5)],
        a5: [r('t1', 4, 5), r('t2', 4, 5), r('t3', 2, 5), r('t4', 5, 5)],
        a6: [],
        a7: [r('t1', 5, 5), r('t2', 5, 5), r('t3', 1, 5), r('t4', 5, 5)],
        a8: [r('t1', 5, 5), r('t2', 5, 5), r('t3', 5, 5), r('t4', 5, 5)],
      },
    )
    const p = proponerReparto(alumnos, unidades)
    expect(p.noRindieron.map((a) => a.userId)).toEqual(['a6'])
    expect(p.sinPractica.map((a) => a.userId).sort()).toEqual(['a1', 'a2', 'a8'])
    expect(alumnosQueRecibenAlgo(p)).toBe(4)
    const porUnidad = Object.fromEntries(p.practicas.map((x) => [x.clave, x.alumnos.map((a) => a.userId)]))
    expect(porUnidad).toEqual({ u1: ['a3', 'a4'], u2: ['a4', 'a5', 'a7'], otros: ['a4'] })
    // Ningún alumno aparece a la vez sin práctica y con práctica.
    const conPractica = new Set(p.practicas.flatMap((x) => x.alumnos.map((a) => a.userId)))
    expect(p.sinPractica.every((a) => !conPractica.has(a.userId))).toBe(true)
  })

  it('no muta lo que recibe', () => {
    const alumnos = reporte({ ana: [r('t1', 0, 2)] })
    const copia = JSON.stringify(alumnos)
    proponerReparto(alumnos, unidades)
    expect(JSON.stringify(alumnos)).toBe(copia)
  })
})

describe('sinLosExcluidos', () => {
  const alumnos = reporte({
    ana: [r('t1', 0, 2), r('t2', 2, 2), r('t3', 0, 2), r('t4', 2, 2)],
    beto: [r('t1', 0, 2), r('t2', 0, 2), r('t3', 2, 2), r('t4', 2, 2)],
  })
  const base = proponerReparto(alumnos, unidades)

  it('sin excluidos devuelve la misma propuesta', () => {
    expect(sinLosExcluidos(base, new Set())).toBe(base)
  })

  it('destildar a un alumno lo saca de todas las prácticas y recalcula los temas', () => {
    const p = sinLosExcluidos(base, new Set(['beto']))
    expect(p.practicas.map((x) => x.clave)).toEqual(['u1', 'u2'])
    expect(p.practicas[0].alumnos.map((a) => a.userId)).toEqual(['ana'])
    expect(p.practicas[0].temas).toEqual([{ id: 't1', nombre: 'Naturales', alumnos: 1 }])
  })

  it('la práctica que se queda sin alumnos desaparece', () => {
    const p = sinLosExcluidos(base, new Set(['ana']))
    expect(p.practicas.map((x) => x.clave)).toEqual(['u1'])
  })

  it('destildar a todos deja cero prácticas', () => {
    expect(sinLosExcluidos(base, new Set(['ana', 'beto'])).practicas).toEqual([])
  })

  it('un id que no existe no cambia nada y no muta la original', () => {
    const copia = JSON.stringify(base)
    expect(sinLosExcluidos(base, new Set(['nadie'])).practicas).toHaveLength(2)
    sinLosExcluidos(base, new Set(['ana']))
    expect(JSON.stringify(base)).toBe(copia)
  })

  it('conserva sinPractica y noRindieron', () => {
    const p = sinLosExcluidos({ ...base, sinPractica: [{ userId: 'x', nombre: 'X' }], noRindieron: [{ userId: 'y', nombre: 'Y' }] }, new Set(['ana']))
    expect(p.sinPractica).toHaveLength(1)
    expect(p.noRindieron).toHaveLength(1)
  })
})

describe('contar y topes', () => {
  it('cuestionariosNecesarios = una por práctica; alumnosQueRecibenAlgo cuenta alumnos distintos', () => {
    const alumnos = reporte({ ana: [r('t1', 0, 2), r('t3', 0, 2)], beto: [r('t1', 0, 2)] })
    const p = proponerReparto(alumnos, unidades)
    expect(cuestionariosNecesarios(p)).toBe(2)
    expect(alumnosQueRecibenAlgo(p)).toBe(2)
  })

  it('cuestionariosQueQuedan: tope menos usados; sin tope null; vencido 0; nunca negativo', () => {
    expect(cuestionariosQueQuedan({ estado: 'activo', cuestionarios: 4, topeCuestionarios: 10 })).toBe(6)
    expect(cuestionariosQueQuedan({ estado: 'activo', cuestionarios: null, topeCuestionarios: 10 })).toBeNull()
    expect(cuestionariosQueQuedan({ estado: 'vencido', cuestionarios: 0, topeCuestionarios: 10 })).toBe(0)
    expect(cuestionariosQueQuedan({ estado: 'activo', cuestionarios: 12, topeCuestionarios: 10 })).toBe(0)
  })

  it('entranTodas: el borde exacto entra, uno más no; sin tope siempre; nunca a medias', () => {
    expect(entranTodas(3, 3)).toBe(true)
    expect(entranTodas(4, 3)).toBe(false)
    expect(entranTodas(0, 0)).toBe(true)
    expect(entranTodas(99, null)).toBe(true)
    expect(entranTodas(1, 0)).toBe(false)
  })
})

describe('planDePractica', () => {
  const tema = (i: number, alumnos = 1) => ({ id: `t${i}`, nombre: `Tema ${i}`, alumnos })
  const practica = (n: number) => ({ unidadId: 'u1', unidad: 'Unidad I', temas: Array.from({ length: n }, (_, i) => tema(i + 1)) })

  it('sin temas: null', () => expect(planDePractica({ unidadId: 'u1', unidad: 'U', temas: [] })).toBeNull())

  it('2 preguntas por tema si son pocos (hasta 7)', () => {
    const plan = planDePractica(practica(4))!
    expect(plan.temas.map((t) => t.preguntas)).toEqual([2, 2, 2, 2])
    expect(plan.total).toBe(8)
    expect(planDePractica(practica(7))!.total).toBe(14)
  })

  it('1 pregunta por tema si hay más de 7, y máximo 15 en total', () => {
    const plan = planDePractica(practica(8))!
    expect(plan.temas.every((t) => t.preguntas === 1)).toBe(true)
    expect(plan.total).toBe(8)
    const muchos = planDePractica(practica(30))!
    expect(muchos.total).toBe(15)
    expect(muchos.temas).toHaveLength(15)
  })

  it('mínimo 5: con un solo tema flojo se piden 5 sobre ese tema', () => {
    const plan = planDePractica(practica(1))!
    expect(plan.total).toBe(5)
    expect(plan.temas).toEqual([{ id: 't1', nombre: 'Tema 1', preguntas: 5 }])
  })

  it('con 2 temas (4 preguntas) sube al mínimo repartiendo', () => {
    const plan = planDePractica(practica(2))!
    expect(plan.total).toBe(5)
    expect(plan.temas.map((t) => t.preguntas)).toEqual([3, 2])
  })

  it('si hay que recortar, quedan los temas que más alumnos tienen flojos, en el orden del programa', () => {
    const temasMuchos = Array.from({ length: 20 }, (_, i) => tema(i + 1, i === 19 ? 9 : 1))
    const plan = planDePractica({ unidadId: 'u1', unidad: 'U', temas: temasMuchos })!
    expect(plan.temas).toHaveLength(15)
    expect(plan.temas.map((t) => t.id)).toContain('t20')
    const idx = plan.temas.map((t) => Number(t.id.slice(1)))
    expect([...idx].sort((a, b) => a - b)).toEqual(idx)
  })

  it('lleva la unidad y su nombre como título del cuestionario', () => {
    expect(planDePractica(practica(2))).toMatchObject({ unidadId: 'u1', titulo: 'Unidad I' })
    expect(tituloDePractica('Unidad II · Ecuaciones')).toBe('Práctica · Unidad II · Ecuaciones')
  })

  it('«Otros temas» (sin unidad) también arma plan', () => {
    expect(planDePractica({ unidadId: null, unidad: 'Otros temas', temas: [tema(1)] })).toMatchObject({ unidadId: null })
  })
})

describe('Deshacer: puedeDeshacer y accionAlDeshacer (24 h)', () => {
  const ahora = new Date('2026-11-29T15:00:00Z')
  const horasAtras = (h: number) => new Date(ahora.getTime() - h * 3_600_000)

  it('corre 24 horas', () => expect(HORAS_PARA_DESHACER).toBe(24))

  it('hace 1 h y hace 23 h 59 min se puede; hace 24 h justas ya no', () => {
    expect(puedeDeshacer(horasAtras(1), ahora)).toBe(true)
    expect(puedeDeshacer(new Date(ahora.getTime() - (24 * 60 - 1) * 60_000), ahora)).toBe(true)
    expect(puedeDeshacer(horasAtras(24), ahora)).toBe(false)
    expect(puedeDeshacer(horasAtras(30), ahora)).toBe(false)
  })

  it('sin fecha o con una fecha inválida: no', () => {
    expect(puedeDeshacer(null, ahora)).toBe(false)
    expect(puedeDeshacer('no es fecha', ahora)).toBe(false)
  })

  it('acepta la fecha como texto ISO', () => {
    expect(puedeDeshacer(horasAtras(2).toISOString(), ahora)).toBe(true)
  })

  it('sin tarea todavía: se descarta (aunque sea vieja)', () => {
    expect(accionAlDeshacer({ assignmentId: null, asignadaEl: null, intentos: 0 }, ahora)).toBe('descartar')
  })

  it('con tarea en plazo y sin intentos: se retira (se borra)', () => {
    expect(accionAlDeshacer({ assignmentId: 9, asignadaEl: horasAtras(2), intentos: 0 }, ahora)).toBe('retirar')
  })

  it('con tarea en plazo y con intentos: se CIERRA, no se borra', () => {
    expect(accionAlDeshacer({ assignmentId: 9, asignadaEl: horasAtras(2), intentos: 3 }, ahora)).toBe('cerrar')
  })

  it('con tarea fuera de plazo: no se toca, tenga o no intentos', () => {
    expect(accionAlDeshacer({ assignmentId: 9, asignadaEl: horasAtras(25), intentos: 0 }, ahora)).toBe('dejar')
    expect(accionAlDeshacer({ assignmentId: 9, asignadaEl: horasAtras(25), intentos: 4 }, ahora)).toBe('dejar')
  })

  it('con tarea y sin fecha de asignación: no se toca', () => {
    expect(accionAlDeshacer({ assignmentId: 9, asignadaEl: null, intentos: 0 }, ahora)).toBe('dejar')
  })
})
