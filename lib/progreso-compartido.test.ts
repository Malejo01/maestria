import { describe, expect, it } from 'vitest'
import { armarVistaDelPrograma, claveDeConsentimiento, consentimientoVigente, decideNombreDesde, nivelDeProgreso, progresoPorUnidad, type AlumnoCrudo, type UnidadBase } from './progreso-compartido'

const UNIDADES: UnidadBase[] = [
  { id: 'u-1', name: 'Límites', topics: [{ id: 't1', name: 'Límite finito' }, { id: 't2', name: 'Continuidad' }] },
  { id: 'u-2', name: 'Derivadas', topics: [{ id: 't3', name: 'Regla de la cadena' }] },
]
import type { Consentimiento } from './progreso-compartido'
const SI: Consentimiento = { compartir: true, compartidoEn: '2026-12-01T10:00:00Z', retiradoEn: null }
const NO: Consentimiento = { compartir: false, compartidoEn: null, retiradoEn: null }
const alumno = (o: Partial<AlumnoCrudo> = {}): AlumnoCrudo => ({ userId: 'u1', nombre: 'Alumna Ficticia', fechaExamen: '2026-12-20', archivada: false, consentimiento: SI, resultados: [], ...o })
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
    alumno({ userId: 'a', nombre: 'Zeta Ficticia', resultados: [res('diagnostico', [['Continuidad', 2, 2]]), res('practica', []), res('practica', [], '2026-12-03T10:00:00Z')] }),
    alumno({ userId: 'b', nombre: 'Secreta Ficticia', consentimiento: NO, resultados: [res('diagnostico', [])], fechaExamen: '2026-11-01' }),
    alumno({ userId: 'c', nombre: 'Retirada Ficticia', consentimiento: { compartir: false, compartidoEn: SI.compartidoEn, retiradoEn: '2026-12-04T00:00:00Z' } }),
    alumno({ userId: 'd', nombre: 'Ana Ficticia', archivada: true }),
  ]
  const vista = armarVistaDelPrograma(UNIDADES, todos, '2026-12-11')

  it('los números cuentan a todos, sin nombre', () => {
    expect(vista.numeros).toEqual({ entraron: 4, hicieronElDiagnostico: 2, practicaronDosOMas: 1, rindieron: 2, aceptaron: 2 })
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
    expect(armarVistaDelPrograma(UNIDADES, [], '2026-12-11')).toEqual({ numeros: { entraron: 0, hicieronElDiagnostico: 0, practicaronDosOMas: 0, rindieron: 0, aceptaron: 0 }, alumnos: [] })
  })
})
