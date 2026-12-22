import { describe, expect, it } from 'vitest'
import { armarVistaDelPrograma, claveDeConsentimiento, consentimientoVigente, yaRespondio, decideNombreDesde, nivelDeProgreso, progresoPorUnidad, type AlumnoCrudo, type UnidadBase } from './progreso-compartido'

const UNIDADES: UnidadBase[] = [
  { id: 'u-1', name: 'Límites', topics: [{ id: 't1', name: 'Límite finito' }, { id: 't2', name: 'Continuidad' }] },
  { id: 'u-2', name: 'Derivadas', topics: [{ id: 't3', name: 'Regla de la cadena' }] },
]
import type { Consentimiento } from './progreso-compartido'
const SI: Consentimiento = { compartir: true, compartidoEn: '2026-12-01T10:00:00Z', retiradoEn: null }
const NO: Consentimiento = { compartir: false, compartidoEn: null, retiradoEn: null }
const alumno = (o: Partial<AlumnoCrudo> = {}): AlumnoCrudo => ({ userId: 'u1', nombre: 'Alumna Ficticia', fechaExamen: '2026-12-20', archivada: false, consentimiento: SI, diagnosticos: 0, practicas: 0, resultados: [], ...o })
const res = (tipo: 'diagnostico' | 'practica', por: [string, number, number][], creadoEl = '2026-12-02T10:00:00Z') => ({
  tipo, creadoEl, porTema: por.map(([tema, correctas, total]) => ({ tema, correctas, total })),
})

describe('BR3 · consentimiento', () => {
  it('vigente solo si marcó y no retiró', () => {
    expect(consentimientoVigente(SI)).toBe(true)
    expect(consentimientoVigente(NO)).toBe(false)
    expect(consentimientoVigente({ compartir: false, compartidoEn: SI.compartidoEn, retiradoEn: '2026-12-05T00:00:00Z' })).toBe(false)
  })
  it('si lo retiró y lo volvió a dar, vale lo último', () => {
    expect(consentimientoVigente({ compartir: true, compartidoEn: '2026-12-09T00:00:00Z', retiradoEn: '2026-12-05T00:00:00Z' })).toBe(true)
    expect(consentimientoVigente({ compartir: true, compartidoEn: '2026-12-01T00:00:00Z', retiradoEn: '2026-12-05T00:00:00Z' })).toBe(false)
  })
  it('DecideNombre: solo con consentimiento vigente; desconocido, no', () => {
    const d = decideNombreDesde(new Map([[claveDeConsentimiento('a', 1), SI], [claveDeConsentimiento('b', 1), NO]]))
    expect([d('a', 1), d('b', 1), d('c', 1), d('a', 2)]).toEqual([true, false, false, false])
  })
})

describe('BR3 · progreso sin nota numérica', () => {
  it('niveles por tema', () => {
    expect(nivelDeProgreso(0, 1)).toBe('sin_datos')
    expect(nivelDeProgreso(4, 5)).toBe('bien')
    expect(nivelDeProgreso(2, 4)).toBe('regular')
    expect(nivelDeProgreso(0, 4)).toBe('flojo')
  })
  it('por unidad suma sus temas; un tema sin respuestas queda sin datos', () => {
    const p = progresoPorUnidad(UNIDADES, [res('diagnostico', [['limite finito', 4, 4], ['Regla de la cadena', 0, 3]])])
    expect(p[0]).toEqual({ unidad: 'Límites', nivel: 'bien', temas: [{ tema: 'Límite finito', nivel: 'bien' }, { tema: 'Continuidad', nivel: 'sin_datos' }] })
    expect(p[1].nivel).toBe('flojo')
  })
})

describe('BR3 · la vista del programa', () => {
  const todos = [
    alumno({ userId: 'a', nombre: 'Zeta Ficticia', diagnosticos: 1, practicas: 2, resultados: [res('diagnostico', [['Continuidad', 2, 2]]), res('practica', []), res('practica', [], '2026-12-03T10:00:00Z')] }),
    alumno({ userId: 'b', nombre: 'Secreta Ficticia', consentimiento: NO, diagnosticos: 1, resultados: [], fechaExamen: '2026-11-01' }),
    alumno({ userId: 'c', nombre: 'Retirada Ficticia', consentimiento: { compartir: false, compartidoEn: SI.compartidoEn, retiradoEn: '2026-12-04T00:00:00Z' } }),
    alumno({ userId: 'd', nombre: 'Ana Ficticia', archivada: true }),
  ]
  const vista = armarVistaDelPrograma(UNIDADES, todos, '2026-12-11')

  it('los números cuentan a todos, sin nombre', () => {
    // Son 2 los que no aceptan: los números se cuentan solo entre los que aceptaron (ver abajo).
    expect(vista.numeros).toEqual({ entraron: 4, aceptaron: 2, sobre: 'aceptaron', hicieronElDiagnostico: 1, practicaronDosOMas: 1, rindieron: 1 })
  })
  it('el detalle es solo de los que aceptaron y siguen compartiendo, ordenado por nombre', () => {
    expect(vista.alumnos.map((a) => a.nombre)).toEqual(['Ana Ficticia', 'Zeta Ficticia'])
    expect(JSON.stringify(vista)).not.toContain('Secreta')
    expect(JSON.stringify(vista)).not.toContain('Retirada')
  })
  it('prácticas, último uso y «¿Cómo te fue?»', () => {
    const z = vista.alumnos.find((a) => a.nombre === 'Zeta Ficticia')!
    expect(z.practicas).toBe(2)
    expect(z.ultimoUso).toBe('2026-12-03T10:00:00Z')
    expect(z.comoTeFue).toBeNull()
    expect(vista.alumnos.find((a) => a.nombre === 'Ana Ficticia')!.comoTeFue).toBe('aprobo')
  })
  it('sin nadie, todo en cero', () => {
    expect(armarVistaDelPrograma(UNIDADES, [], '2026-12-11')).toEqual({ numeros: { entraron: 0, aceptaron: 0, sobre: 'todos', hicieronElDiagnostico: 0, practicaronDosOMas: 0, rindieron: 0 }, alumnos: [] })
  })
})

describe('BR3b · con pocos que no aceptaron, no se puede deducir quién es', () => {
  // 4 aceptan (1 diagnóstico, 2 prácticas) y n no aceptan (todos con diagnóstico y 2 prácticas).
  const aceptan = [1, 2, 3, 4].map((i) => alumno({ userId: `s${i}`, nombre: `Alumna ${i}`, diagnosticos: i === 1 ? 1 : 0, practicas: i === 1 ? 2 : 0 }))
  const noAceptan = (n: number) => Array.from({ length: n }, (_, i) => alumno({ userId: `n${i}`, consentimiento: NO, diagnosticos: 1, practicas: 2, fechaExamen: '2026-11-01' }))
  const vista = (n: number) => armarVistaDelPrograma(UNIDADES, [...aceptan, ...noAceptan(n)], '2026-12-11').numeros

  it('n = 1 y n = 2: los números cuentan solo a los que aceptaron', () => {
    for (const n of [1, 2]) {
      expect(vista(n)).toMatchObject({ entraron: 4 + n, aceptaron: 4, sobre: 'aceptaron', hicieronElDiagnostico: 1, practicaronDosOMas: 1, rindieron: 0 })
    }
  })
  it('n = 3: ya se cuentan todos', () => {
    expect(vista(3)).toMatchObject({ entraron: 7, aceptaron: 4, sobre: 'todos', hicieronElDiagnostico: 4, practicaronDosOMas: 4, rindieron: 3 })
  })
  it('n = 0: todos aceptaron, es lo mismo', () => {
    expect(vista(0)).toMatchObject({ sobre: 'todos', hicieronElDiagnostico: 1 })
  })
})

describe('yaRespondio (BR8)', () => {
  it('nunca marcó ni retiró: no respondió', () => {
    expect(yaRespondio({ compartidoEn: null, retiradoEn: null })).toBe(false)
  })
  it('marcó o retiró alguna vez: respondió', () => {
    expect(yaRespondio({ compartidoEn: '2026-12-01T10:00:00.000Z', retiradoEn: null })).toBe(true)
    expect(yaRespondio({ compartidoEn: null, retiradoEn: '2026-12-01T10:00:00.000Z' })).toBe(true)
  })
})

describe('COM6a · «¿Cómo te fue?» sale de la respuesta guardada', () => {
  const comoTeFue = (o: Partial<AlumnoCrudo>) => armarVistaDelPrograma(UNIDADES, [alumno(o)], '2026-12-21').alumnos[0].comoTeFue
  it('una respuesta «no aprobé» con la materia sin archivar no es «aprobó»', () => {
    const r = comoTeFue({ archivada: false, respuestaDeExamen: 'no_aprobe' })
    expect(r).not.toBe('aprobo')
    expect(r).toBe('no_aprobo')
  })
  it('«aprobé» y «no rendí» salen de la respuesta, aunque la materia no esté archivada o sí lo esté', () => {
    expect(comoTeFue({ respuestaDeExamen: 'aprobe' })).toBe('aprobo')
    expect(comoTeFue({ respuestaDeExamen: 'no_rendi' })).toBe('no_rindio')
    expect(comoTeFue({ archivada: true, respuestaDeExamen: 'no_aprobe' })).toBe('no_aprobo')
  })
  it('sin respuesta (o sin la 082) es lo de hoy: archivada, examen pasado o nada', () => {
    expect(comoTeFue({ archivada: true })).toBe('aprobo')
    expect(comoTeFue({ archivada: true, respuestaDeExamen: null })).toBe('aprobo')
    expect(comoTeFue({ fechaExamen: '2026-12-20' })).toBe('sin_respuesta')
    expect(comoTeFue({ fechaExamen: '2026-12-30' })).toBeNull()
  })
})
