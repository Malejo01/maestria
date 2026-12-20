import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ sql: vi.fn(), la077: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/valvulas-institucion', async (original) => ({ ...(await original<typeof import('@/lib/valvulas-institucion')>()), tieneLa077: m.la077 }))

import { leerParaSugerir, quitarSugerencia, sugerenciaParaLaMateria, sugerirAlCurso } from './cursos-institucion-server'

const TEMARIO = [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Límites' }, { id: 't2', name: 'Derivadas' }, { id: 't3', name: 'Integrales' }, { id: 't4', name: 'Series' }] }]
const texto = (n: number) => (m.sql.mock.calls[n][0] as TemplateStringsArray).join('?')
const valores = (n: number) => m.sql.mock.calls[n].slice(1)
const AHORA = new Date('2026-12-20T15:00:00.000Z')

beforeEach(() => {
  m.sql.mockReset()
  m.la077.mockReset()
  m.la077.mockResolvedValue(true)
})

describe('CI3 · sugerirAlCurso', () => {
  it('curso ajeno, cerrado o inexistente: no_encontrado, sin escribir', async () => {
    m.sql.mockResolvedValueOnce([])
    expect(await sugerirAlCurso('doc-1', 4, ['t1'], AHORA)).toEqual({ ok: false, motivo: 'no_encontrado' })
    expect(m.sql).toHaveBeenCalledTimes(1)
    expect(texto(0)).toContain('c.docente_id =')
    expect(texto(0)).toContain('c.cerrado_el IS NULL')
    expect(valores(0)).toContain('doc-1')
  })
  it('un id fuera del temario: temas_invalidos, sin escribir', async () => {
    m.sql.mockResolvedValueOnce([{ temario: TEMARIO }])
    expect(await sugerirAlCurso('doc-1', 4, ['otro'], AHORA)).toEqual({ ok: false, motivo: 'temas_invalidos' })
    expect(m.sql).toHaveBeenCalledTimes(1)
  })
  it('los nombres salen del servidor (temario), no de lo que mande la docente', async () => {
    m.sql.mockResolvedValueOnce([{ temario: TEMARIO }]).mockResolvedValueOnce([{ id: 4 }])
    const r = await sugerirAlCurso('doc-1', 4, ['t2', 't1'], AHORA)
    expect(r).toEqual({ ok: true, sugerencia: { temas: ['Derivadas', 'Límites'], hasta: '2026-12-27T15:00:00.000Z' } })
    expect(JSON.parse(String(valores(1)[0]))).toEqual({ temas: [{ id: 't2', nombre: 'Derivadas' }, { id: 't1', nombre: 'Límites' }] })
    expect(valores(1)[1]).toBe(AHORA.toISOString())
    expect(texto(1)).toContain('c.docente_id =')
  })
  it('el UPDATE vuelve a exigir que el curso siga siendo de ella (carrera con un cierre)', async () => {
    m.sql.mockResolvedValueOnce([{ temario: TEMARIO }]).mockResolvedValueOnce([])
    expect(await sugerirAlCurso('doc-1', 4, ['t1'], AHORA)).toEqual({ ok: false, motivo: 'no_encontrado' })
  })
  it('más de 3 o 0 temas: temas_invalidos', async () => {
    m.sql.mockResolvedValue([{ temario: TEMARIO }])
    expect(await sugerirAlCurso('doc-1', 4, ['t1', 't2', 't3', 't4'], AHORA)).toEqual({ ok: false, motivo: 'temas_invalidos' })
    expect(await sugerirAlCurso('doc-1', 4, [], AHORA)).toEqual({ ok: false, motivo: 'temas_invalidos' })
  })
  it('un id de curso imposible no consulta', async () => {
    expect(await sugerirAlCurso('doc-1', 0, ['t1'], AHORA)).toEqual({ ok: false, motivo: 'no_encontrado' })
    expect(m.sql).not.toHaveBeenCalled()
  })
})

describe('CI3 · quitarSugerencia', () => {
  it('la saca en el momento (sugerencia y fecha en NULL) y solo del curso de la docente', async () => {
    m.sql.mockResolvedValueOnce([{ id: 4 }])
    expect(await quitarSugerencia('doc-1', 4)).toBe(true)
    expect(texto(0)).toContain('sugerencia = NULL, sugerida_el = NULL')
    expect(texto(0)).toContain('c.docente_id =')
  })
  it('curso ajeno: false', async () => {
    m.sql.mockResolvedValueOnce([])
    expect(await quitarSugerencia('otra', 4)).toBe(false)
  })
})

describe('CI3 · privacidad: de la docente al curso, sin datos de alumnos', () => {
  it.each([['sugerirAlCurso', async () => { m.sql.mockResolvedValueOnce([{ temario: TEMARIO }]).mockResolvedValueOnce([{ id: 4 }]); await sugerirAlCurso('doc-1', 4, ['t1'], AHORA) }], ['quitarSugerencia', async () => { m.sql.mockResolvedValueOnce([{ id: 4 }]); await quitarSugerencia('doc-1', 4) }], ['leerParaSugerir', async () => { m.sql.mockResolvedValueOnce([{ temario: TEMARIO, sugerencia: null, sugerida_el: null }]); await leerParaSugerir('doc-1', 4, AHORA) }]])(
    '%s no lee teacher_programs, autodidacta_resultados ni users',
    async (_n, correr) => {
      await correr()
      for (let i = 0; i < m.sql.mock.calls.length; i++) expect(texto(i)).not.toMatch(/teacher_programs|autodidacta_resultados|\busers\b/)
    },
  )
})

describe('CI3 · leerParaSugerir', () => {
  it('sin la 077: null y no consulta', async () => {
    m.la077.mockResolvedValue(false)
    expect(await leerParaSugerir('doc-1', 4, AHORA)).toBeNull()
    expect(m.sql).not.toHaveBeenCalled()
  })
  it('las unidades, la sugerencia vigente y los ids que siguen en el temario', async () => {
    m.sql.mockResolvedValueOnce([{ temario: TEMARIO, sugerencia: { temas: [{ id: 't1', nombre: 'Límites' }, { id: 'borrado', nombre: 'X' }] }, sugerida_el: '2026-12-19T15:00:00.000Z' }])
    const r = await leerParaSugerir('doc-1', 4, AHORA)
    expect(r?.unidades[0].temas.map((t) => t.id)).toEqual(['t1', 't2', 't3', 't4'])
    expect(r?.sugerencia?.temas).toEqual(['Límites', 'X'])
    expect(r?.idsActuales).toEqual(['t1'])
  })
  it('vencida: sin sugerencia', async () => {
    m.sql.mockResolvedValueOnce([{ temario: TEMARIO, sugerencia: { temas: [{ id: 't1', nombre: 'Límites' }] }, sugerida_el: '2026-12-01T15:00:00.000Z' }])
    const r = await leerParaSugerir('doc-1', 4, AHORA)
    expect(r?.sugerencia).toBeNull()
    expect(r?.idsActuales).toEqual([])
  })
  it('CO2 · vencida: trae la última con los que siguen en el temario; con vigente, null', async () => {
    m.sql.mockResolvedValueOnce([{ temario: TEMARIO, sugerencia: { temas: [{ id: 't1', nombre: 'Límites' }, { id: 'borrado', nombre: 'X' }] }, sugerida_el: '2026-12-01T15:00:00.000Z' }])
    expect((await leerParaSugerir('doc-1', 4, AHORA))?.vencida).toEqual({ temas: ['Límites'], ids: ['t1'], vencioEl: '2026-12-08T15:00:00.000Z' })
    m.sql.mockResolvedValueOnce([{ temario: TEMARIO, sugerencia: { temas: [{ id: 't1', nombre: 'Límites' }] }, sugerida_el: '2026-12-19T15:00:00.000Z' }])
    expect((await leerParaSugerir('doc-1', 4, AHORA))?.vencida).toBeNull()
    m.sql.mockResolvedValueOnce([{ temario: TEMARIO, sugerencia: null, sugerida_el: null }])
    expect((await leerParaSugerir('doc-1', 4, AHORA))?.vencida).toBeNull()
  })
  it('curso ajeno: null', async () => {
    m.sql.mockResolvedValueOnce([])
    expect(await leerParaSugerir('otra', 4, AHORA)).toBeNull()
  })
})

describe('CI3 · sugerenciaParaLaMateria (la alumna)', () => {
  const fila = { sugerencia: { temas: [{ id: 't1', nombre: 'Límites' }, { id: 't9', nombre: 'No está' }] }, sugerida_el: '2026-12-19T15:00:00.000Z', units: [{ id: 'a', name: 'U', topics: [{ id: 'x', name: 'Limites' }, { id: 'y', name: 'Series' }] }] }
  it('sin la 077: null y no consulta', async () => {
    m.la077.mockResolvedValue(false)
    expect(await sugerenciaParaLaMateria('alu-1', 9, AHORA)).toBeNull()
    expect(m.sql).not.toHaveBeenCalled()
  })
  it('CO2 · con una sugerencia vencida, la alumna no ve nada', async () => {
    m.sql.mockResolvedValueOnce([{ ...fila, sugerida_el: '2026-12-01T15:00:00.000Z' }])
    expect(await sugerenciaParaLaMateria('alu-1', 9, AHORA)).toBeNull()
  })
  it('un tema que no está en su materia se descarta; el resto con el nombre de SU materia', async () => {
    m.sql.mockResolvedValueOnce([fila])
    expect(await sugerenciaParaLaMateria('alu-1', 9, AHORA)).toEqual({ temas: ['Limites'], hasta: '2026-12-26T15:00:00.000Z' })
  })
  it('sin consultar el consentimiento ni a otros alumnos: solo su materia', async () => {
    m.sql.mockResolvedValueOnce([fila])
    await sugerenciaParaLaMateria('alu-1', 9, AHORA)
    expect(m.sql).toHaveBeenCalledTimes(1)
    expect(texto(0)).toContain('t.user_id =')
    expect(texto(0)).toContain('t.id =')
    expect(texto(0)).not.toMatch(/compartir_con_profe|consentimiento|autodidacta_resultados|\busers\b/)
  })
  it('curso cerrado, sin docente o fuera de un curso (la consulta no trae fila): null', async () => {
    m.sql.mockResolvedValueOnce([])
    expect(await sugerenciaParaLaMateria('alu-1', 9, AHORA)).toBeNull()
    expect(texto(0)).toContain('c.cerrado_el IS NULL')
    expect(texto(0)).toContain('c.docente_id IS NOT NULL')
  })
  it('vencida: null', async () => {
    m.sql.mockResolvedValueOnce([{ ...fila, sugerida_el: '2026-12-01T00:00:00.000Z' }])
    expect(await sugerenciaParaLaMateria('alu-1', 9, AHORA)).toBeNull()
  })
  it('nada en común con su materia: null', async () => {
    m.sql.mockResolvedValueOnce([{ ...fila, units: [{ topics: [{ name: 'Otra cosa' }] }] }])
    expect(await sugerenciaParaLaMateria('alu-1', 9, AHORA)).toBeNull()
  })
})
