import { beforeEach, describe, expect, it, vi } from 'vitest'

/** E11 · La coordinación que da un curso: la alumna lee otro texto, con su propia versión; para una docente nada cambia. */
const { sqlMock } = vi.hoisted(() => ({ sqlMock: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { CONSENTIMIENTO_CURSO_VERSION as V, CONSENTIMIENTO_CURSO_VERSION_COORDINACION as V_COORD, consentimientoDelCursoVigente, partirElConsentimiento } from './cursos-institucion'
import { cambiarConsentimientoDelCurso, leerVistaDelCurso } from './cursos-institucion-server'
import { CURSOS_INSTITUTO, SEGUIMIENTO_CURSO } from './textos'

const T = CURSOS_INSTITUTO.consentimiento
const si = (version: string) => ({ compartir: true, compartidoEn: '2026-12-22T10:00:00.000Z', retiradoEn: null, version })
const texto = (n: number) => (sqlMock.mock.calls[n][0] as TemplateStringsArray).join('?')
const valores = (n: number) => sqlMock.mock.calls[n].slice(1) as unknown[]

beforeEach(() => sqlMock.mockReset())

describe('E11 · los dos textos', () => {
  it('docente: el texto y la versión de siempre', () => {
    expect(V).toBe('curso-2026-12-v1')
    expect(T.texto('Ana', 'Análisis I').endsWith('La coordinación del instituto no ve nada.')).toBe(true)
    expect(SEGUIMIENTO_CURSO.noEsAnonimo).toContain('La coordinación del instituto no ve nada de esto.')
  })
  it('coordinación: cambia solo la última frase', () => {
    expect(V_COORD).toBe('curso-2026-12-v1-coord')
    const comun = T.texto('Ana', 'Análisis I').replace(' La coordinación del instituto no ve nada.', '')
    expect(T.textoSiCoordina('Ana', 'Análisis I')).toBe(`${comun} Tu docente además coordina el instituto: fuera de tu docente, nadie del instituto ve esto.`)
    const partes = partirElConsentimiento(T.textoSiCoordina('Ana', 'Análisis I'))
    expect(partes.join(' ')).toBe(T.textoSiCoordina('Ana', 'Análisis I'))
    expect(partes[1]).toContain('además coordina')
    expect(SEGUIMIENTO_CURSO.noEsAnonimoSiCoordina).toBe('Ves el nombre de cada persona: es lo que cada una aceptó compartir con vos como su docente. Fuera de vos, nadie del instituto ve esto.')
  })
  it('el «sí» vale solo sobre el texto que corresponde a quien da el curso', () => {
    expect(consentimientoDelCursoVigente(si(V))).toBe(true)
    expect(consentimientoDelCursoVigente(si(V_COORD))).toBe(false)
    expect(consentimientoDelCursoVigente(si(V_COORD), true)).toBe(true)
    expect(consentimientoDelCursoVigente(si(V), true)).toBe(false)
  })
})

describe('E11 · qué versión se guarda y cuál se lee', () => {
  it('al marcar, la base elige la versión según el rol de quien da el curso', async () => {
    sqlMock.mockResolvedValueOnce([{ compartir_con_profe: true, compartido_en: '2026-12-22T10:00:00.000Z', retirado_en: null, curso_id: 4 }])
    await cambiarConsentimientoDelCurso('alu', 7, true)
    expect(texto(0)).toMatch(/m\.rol = 'coordinacion' WHERE teacher_programs\.curso_id = k\.id\)\s+THEN \? ELSE \? END/)
    const v = valores(0)
    expect(v.indexOf(V_COORD)).toBeGreaterThan(-1)
    expect(v.indexOf(V_COORD)).toBeLessThan(v.indexOf(V))
  })

  const alumna = (materiaId: number, version: string) => ({ materia_id: materiaId, name: `Alumna ${materiaId}`, compartir_con_profe: true, compartido_en: '2026-12-22T10:00:00.000Z', retirado_en: null, consentimiento_version: version, practicas: 0, tramo: 'sin_actividad', por_tema: [] })
  it.each([
    ['docente', V, undefined],
    ['coordinacion', V_COORD, true],
  ])('el seguimiento de quien es %s', async (rol, version, coordina) => {
    sqlMock
      .mockResolvedValueOnce([{ id: 4, nombre: 'Análisis I', programa: 'P', temario: [], rol }])
      .mockResolvedValueOnce([alumna(1, V), alumna(2, V_COORD)])
    const vista = await leerVistaDelCurso('doc', 4)
    expect(valores(1)).toContain(version)
    expect(vista?.alumnos.map((a) => a.materiaId)).toEqual([rol === 'coordinacion' ? 2 : 1])
    expect(vista?.coordina).toBe(coordina)
  })
})
