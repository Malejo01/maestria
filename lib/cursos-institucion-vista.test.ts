import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock } = vi.hoisted(() => ({ sqlMock: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { CONSENTIMIENTO_CURSO_VERSION } from './cursos-institucion'
import { leerVistaDelCurso } from './cursos-institucion-server'

const texto = (n: number) => (sqlMock.mock.calls[n][0] as TemplateStringsArray).join('?')
const valores = (n: number) => sqlMock.mock.calls[n].slice(1)

const CURSO = { id: 4, nombre: 'Análisis I', programa: 'Análisis', temario: [{ id: 'u1', name: 'U1', topics: [{ id: 't1', name: 'Límites' }, { id: 't2', name: 'Derivadas' }] }] }
const fila = (n: number, sobre: Record<string, unknown> = {}) => ({
  materia_id: n,
  name: `Alumno ${n}`,
  compartir_con_profe: true,
  compartido_en: '2026-12-10T10:00:00.000Z',
  retirado_en: null,
  consentimiento_version: CONSENTIMIENTO_CURSO_VERSION,
  practicas: 3,
  tramo: 'esta_semana',
  por_tema: [[{ tema: 'Límites', correctas: 0, total: 3 }]],
  ...sobre,
})

beforeEach(() => sqlMock.mockReset())

describe('BZ3 · leerVistaDelCurso', () => {
  it('curso ajeno, cerrado, docente quitada o programa que dejó de cumplir: null y no lee a ningún alumno', async () => {
    sqlMock.mockResolvedValueOnce([])
    expect(await leerVistaDelCurso('docente-1', 4)).toBeNull()
    expect(sqlMock).toHaveBeenCalledTimes(1)
    const t = texto(0)
    expect(t).toContain('c.docente_id =')
    expect(t).toContain('c.cerrado_el IS NULL')
    expect(t).toContain("m.rol = 'docente'")
    expect(t).toContain("p.nivel = 'Superior'")
    expect(t).toContain("p.estado = 'publicado'")
    expect(t).toContain('p.institucion_id = c.institucion_id')
  })

  it('IDOR: el id de la docente va en el WHERE de las dos consultas', async () => {
    sqlMock.mockResolvedValueOnce([CURSO]).mockResolvedValueOnce([])
    await leerVistaDelCurso('docente-1', 4)
    expect(valores(0)).toContain('docente-1')
    expect(valores(1)).toContain('docente-1')
    expect(valores(1)).toContain(4)
  })

  it('ids inválidos: null sin tocar la base', async () => {
    expect(await leerVistaDelCurso('', 4)).toBeNull()
    expect(await leerVistaDelCurso('d', 0)).toBeNull()
    expect(await leerVistaDelCurso('d', -1)).toBeNull()
    expect(await leerVistaDelCurso('d', Number.NaN)).toBeNull()
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it('el consentimiento, la versión vigente y las cuentas (no invitados) van en el SQL', async () => {
    sqlMock.mockResolvedValueOnce([CURSO]).mockResolvedValueOnce([])
    await leerVistaDelCurso('docente-1', 4)
    const t = texto(1)
    expect(t).toContain('t.compartir_con_profe = TRUE')
    expect(t).toContain('(t.retirado_en IS NULL OR t.compartido_en > t.retirado_en)')
    expect(t).toContain('t.consentimiento_version =')
    expect(valores(1)).toContain(CONSENTIMIENTO_CURSO_VERSION)
    expect(t).toContain('u.is_guest = FALSE')
    expect(t).toContain("t.status = 'active'")
  })

  it('arma la vista con los datos de quienes comparten', async () => {
    sqlMock.mockResolvedValueOnce([CURSO]).mockResolvedValueOnce([fila(1), fila(2)])
    const v = await leerVistaDelCurso('docente-1', 4)
    expect(v?.comparten).toBe(2)
    expect(v?.alumnos[0]).toMatchObject({ nombre: 'Alumno 1', practicas: 3, tramo: 'esta_semana', flojos: 1 })
  })

  it('aunque la base devolviera a alguien sin consentimiento vigente o con versión vieja, no aparece', async () => {
    sqlMock.mockResolvedValueOnce([CURSO]).mockResolvedValueOnce([fila(1, { consentimiento_version: 'vieja' }), fila(2, { retirado_en: '2026-12-11T10:00:00.000Z' }), fila(3)])
    const v = await leerVistaDelCurso('docente-1', 4)
    expect(v?.alumnos.map((a) => a.materiaId)).toEqual([3])
  })

  it('con 4 que comparten no hay temas para reforzar; con 5 sí', async () => {
    sqlMock.mockResolvedValueOnce([CURSO]).mockResolvedValueOnce([1, 2, 3, 4].map((n) => fila(n)))
    expect('temasParaReforzar' in ((await leerVistaDelCurso('d', 4)) ?? {})).toBe(false)
    sqlMock.mockResolvedValueOnce([CURSO]).mockResolvedValueOnce([1, 2, 3, 4, 5].map((n) => fila(n)))
    expect((await leerVistaDelCurso('d', 4))?.temasParaReforzar).toEqual([{ tema: 'Límites', unidad: 'Unidad 1: U1', unidadOrden: 1 }])
  })
})

describe('BZ3 · el tramo cuenta solo las prácticas (A4)', () => {
  it('MAX(creado_el) va filtrado por tipo = practica y compara con NOW() adentro del SQL', async () => {
    sqlMock.mockResolvedValueOnce([CURSO]).mockResolvedValueOnce([])
    await leerVistaDelCurso('docente-1', 4)
    const t = texto(1)
    const filtrado = "MAX(r.creado_el) FILTER (WHERE r.tipo = 'practica')"
    expect(t.split(filtrado).length - 1).toBe(3)
    expect(t.replace(new RegExp(filtrado.replace(/[()]/g, '\\$&'), 'g'), '').includes('MAX(r.creado_el)')).toBe(false)
  })
})

describe('BZ3 · cursosDeLaDocente muestra solo lo que se puede ver (A2)', () => {
  it('exige la membresía como docente y que el programa siga cumpliendo, igual que la vista', async () => {
    const { cursosDeLaDocente } = await import('./cursos-institucion-server')
    sqlMock.mockResolvedValueOnce([])
    await cursosDeLaDocente('docente-1')
    const t = texto(0)
    expect(t).toContain("m.rol = 'docente'")
    expect(t).toContain('m.institucion_id = c.institucion_id')
    expect(t).toContain('p.institucion_id = c.institucion_id')
    expect(t).toContain("p.nivel = 'Superior'")
    expect(t).toContain("p.estado = 'publicado'")
  })
})
