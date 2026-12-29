import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CONSENTIMIENTO_CURSO_VERSION } from './cursos-institucion'

const { sqlMock, la076, respuestasDeExamen } = vi.hoisted(() => ({ sqlMock: vi.fn(), la076: { hay: false, error: false }, respuestasDeExamen: vi.fn() }))
vi.mock('@/lib/resultados-de-examen-server', () => ({ leerRespuestasDeExamen: respuestasDeExamen }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/cursos-institucion-server', () => ({
  tieneLa076: async () => {
    if (la076.error) throw new Error('la válvula no pudo preguntar')
    return la076.hay
  },
  tieneLa076ParaLeer: async () => la076.error || la076.hay,
  cursosDisponibles: async () => la076.hay,
}))

import { cambiarConsentimiento, decideNombreConsentido, leerConsentimiento, leerVistaDelPrograma } from './progreso-compartido-server'

const sinColumna = () => Object.assign(new Error('no existe'), { code: '42703' })
const consulta = (n: number) => (sqlMock.mock.calls[n][0] as TemplateStringsArray).join('?')
beforeEach(() => {
  sqlMock.mockReset()
  la076.hay = false
  la076.error = false
  respuestasDeExamen.mockReset()
  respuestasDeExamen.mockResolvedValue(new Map())
})

describe('BR3 · consentimiento en la base', () => {
  const sinMigracion = () => sqlMock.mockImplementation(async () => {
    throw sinColumna()
  })
  it('sin la 071: leer el consentimiento da null', async () => {
    sinMigracion()
    expect(await leerConsentimiento('u1', 7)).toBeNull()
  })
  it('sin la 071: cambiarlo da sin_migracion', async () => {
    sinMigracion()
    expect(await cambiarConsentimiento('u1', 7, true)).toBe('sin_migracion')
  })
  it('sin la 071: la vista del programa da sin_migracion', async () => {
    sinMigracion()
    expect(await leerVistaDelPrograma(3, [])).toBe('sin_migracion')
  })
  it('sin la 071: el nombre nunca se muestra', async () => {
    sinMigracion()
    expect((await decideNombreConsentido())('u1', 7)).toBe(false)
  })
  it('cambiar solo toca la materia propia, personal y con programa; retirar deja retirado_en', async () => {
    sqlMock.mockResolvedValueOnce([{ compartir_con_profe: false, compartido_en: '2026-12-01T10:00:00Z', retirado_en: '2026-12-05T10:00:00Z' }])
    const r = await cambiarConsentimiento('u1', 7, false)
    expect(r).toMatchObject({ vigente: false, deProgramaCompartido: true })
    const q = consulta(0)
    expect(q).toContain('user_id =')
    expect(q).toContain('personal = TRUE')
    expect(q).toContain('programa_compartido_id IS NOT NULL')
    expect(q).toContain('retirado_en')
  })
  it('LS263 · leer el consentimiento filtra por la dueña y por materia personal: una ajena es null', async () => {
    sqlMock.mockResolvedValueOnce([])
    expect(await leerConsentimiento('u1', 7)).toBeNull()
    const q = consulta(0)
    expect(q).toContain('user_id =')
    expect(q).toContain('personal = TRUE')
    expect(sqlMock.mock.calls[0].slice(1)).toEqual([7, 'u1'])
  })
  it('materia ajena → ajena; propia sin programa → sin_programa', async () => {
    sqlMock.mockResolvedValueOnce([]).mockResolvedValueOnce([])
    expect(await cambiarConsentimiento('u1', 7, true)).toBe('ajena')
    sqlMock.mockResolvedValueOnce([]).mockResolvedValueOnce([{ programa_compartido_id: null }])
    expect(await cambiarConsentimiento('u1', 8, true)).toBe('sin_programa')
  })
  it('el nombre de las opiniones sale solo de las materias con consentimiento vigente', async () => {
    sqlMock.mockResolvedValueOnce([
      { id: 7, user_id: 'a', compartir_con_profe: true, compartido_en: '2026-12-01T00:00:00Z', retirado_en: null },
      { id: 8, user_id: 'b', compartir_con_profe: true, compartido_en: '2026-12-01T00:00:00Z', retirado_en: '2026-12-02T00:00:00Z' },
    ])
    const d = await decideNombreConsentido()
    expect(consulta(0)).toContain('compartir_con_profe = TRUE')
    expect(consulta(0)).toContain('programa_compartido_id IS NOT NULL')
    expect([d('a', 7), d('a', 9), d('b', 8), d('z', 1)]).toEqual([true, false, false, false])
  })
  it('la vista del programa trae a todos pero el detalle sale solo de quienes comparten', async () => {
    sqlMock
      .mockResolvedValueOnce([
        { id: 1, user_id: 'a', fecha_examen: null, status: 'active', compartir_con_profe: true, compartido_en: '2026-12-01T00:00:00Z', retirado_en: null, name: 'Alumna Ficticia', n_diagnosticos: 1, n_practicas: 2 },
        { id: 2, user_id: 'b', fecha_examen: null, status: 'active', compartir_con_profe: false, compartido_en: null, retirado_en: null, name: null, n_diagnosticos: 1, n_practicas: 0 },
      ])
      .mockResolvedValueOnce([])
    const v = await leerVistaDelPrograma(3, [], new Date('2026-12-11T15:00:00Z'))
    if (v === 'sin_migracion') throw new Error('no debía')
    expect(v.numeros.entraron).toBe(2)
    expect(v.alumnos.map((a) => a.nombre)).toEqual(['Alumna Ficticia'])
    // Leer lo justo: el nombre sale de un CASE con el consentimiento; el detalle por tema se pide solo de la materia vigente.
    expect(consulta(0)).toMatch(/CASE WHEN p\.compartir_con_profe = TRUE AND \(p\.retirado_en IS NULL OR p\.compartido_en > p\.retirado_en\) THEN u\.name END/)
    expect(consulta(0)).toContain('COUNT(*)')
    expect(sqlMock.mock.calls[1][1]).toEqual([1])
  })
  it('si nadie comparte, ni siquiera pide el detalle por tema', async () => {
    sqlMock.mockResolvedValueOnce([{ id: 2, user_id: 'b', fecha_examen: null, status: 'active', compartir_con_profe: false, compartido_en: null, retirado_en: null, name: null, n_diagnosticos: 1, n_practicas: 0 }])
    await leerVistaDelPrograma(3, [], new Date('2026-12-11T15:00:00Z'))
    expect(sqlMock).toHaveBeenCalledTimes(1)
  })
  it('retirar el consentimiento no exige que el programa siga existiendo; darlo, sí', async () => {
    sqlMock.mockResolvedValueOnce([{ compartir_con_profe: false, compartido_en: null, retirado_en: '2026-12-05T10:00:00Z' }])
    expect(await cambiarConsentimiento('u1', 7, false)).toMatchObject({ vigente: false })
    expect(consulta(0)).toContain('programa_compartido_id IS NOT NULL OR NOT')
    expect(sqlMock.mock.calls[0].slice(1)).toContain(false)
  })
})

describe('BZ1 · con la 076, el admin no ve a quien está en un curso', () => {
  const CURSO = { id: 1, user_id: 'a', fecha_examen: null, status: 'active', compartir_con_profe: true, compartido_en: '2026-12-01T00:00:00Z', retirado_en: null, curso_id: 9, name: null, n_diagnosticos: 1, n_practicas: 2 }
  const LIBRE = { id: 2, user_id: 'b', fecha_examen: null, status: 'active', compartir_con_profe: true, compartido_en: '2026-12-01T00:00:00Z', retirado_en: null, curso_id: null, name: 'Alumna Ficticia', n_diagnosticos: 1, n_practicas: 0 }

  it('la vista: el filtro va en el CASE del nombre y NO en el WHERE; el de curso aparece en los conteos pero sin nombre ni detalle', async () => {
    la076.hay = true
    sqlMock.mockResolvedValueOnce([CURSO, LIBRE]).mockResolvedValueOnce([])
    const v = await leerVistaDelPrograma(3, [], new Date('2026-12-11T15:00:00Z'))
    if (v === 'sin_migracion') throw new Error('no debía')
    expect(v.numeros.entraron).toBe(2)
    expect(v.alumnos.map((a) => a.nombre)).toEqual(['Alumna Ficticia'])
    expect(consulta(0)).toMatch(/CASE WHEN p\.compartir_con_profe = TRUE AND p\.curso_id IS NULL AND/)
    const where = consulta(0).slice(consulta(0).indexOf('WHERE'))
    expect(where).not.toContain('curso_id')
    // el detalle por tema se pide solo de la materia que comparte con el admin (la libre, id 2), nunca la del curso
    expect(sqlMock.mock.calls[1][1]).toEqual([2])
  })
  it('si solo hay alumnos en curso, no pide detalle de nadie', async () => {
    la076.hay = true
    sqlMock.mockResolvedValueOnce([CURSO])
    const v = await leerVistaDelPrograma(3, [], new Date('2026-12-11T15:00:00Z'))
    if (v === 'sin_migracion') throw new Error('no debía')
    expect(v.numeros.entraron).toBe(1)
    expect(v.alumnos).toEqual([])
    expect(sqlMock).toHaveBeenCalledTimes(1)
  })
  it('sin la 076, la consulta de la vista es la de siempre (sin curso_id)', async () => {
    sqlMock.mockResolvedValueOnce([])
    await leerVistaDelPrograma(3, [])
    expect(consulta(0)).not.toContain('curso_id')
  })
  it('el nombre de las opiniones: con la 076 el WHERE excluye los de curso; sin ella, no', async () => {
    la076.hay = true
    sqlMock.mockResolvedValueOnce([])
    await decideNombreConsentido()
    expect(consulta(0)).toContain('curso_id IS NULL')
    sqlMock.mockReset()
    la076.hay = false
    sqlMock.mockResolvedValueOnce([])
    await decideNombreConsentido()
    expect(consulta(0)).not.toContain('curso_id')
  })
  it('cambiarConsentimiento con la 076 suma curso_id IS NULL: en un curso no prende nada y avisa en_curso', async () => {
    la076.hay = true
    sqlMock.mockResolvedValueOnce([]).mockResolvedValueOnce([{ programa_compartido_id: 3, curso_id: 9 }])
    expect(await cambiarConsentimiento('u1', 7, true)).toBe('en_curso')
    expect(consulta(0)).toContain('AND curso_id IS NULL')
    expect(consulta(0)).toContain('compartir_con_profe =')
  })
  it('con la 076, una materia propia sin programa sigue siendo sin_programa y una ajena, ajena', async () => {
    la076.hay = true
    sqlMock.mockResolvedValueOnce([]).mockResolvedValueOnce([{ programa_compartido_id: null, curso_id: null }])
    expect(await cambiarConsentimiento('u1', 7, true)).toBe('sin_programa')
    sqlMock.mockResolvedValueOnce([]).mockResolvedValueOnce([])
    expect(await cambiarConsentimiento('u1', 8, true)).toBe('ajena')
  })
  it('sin la 076, cambiarConsentimiento no menciona curso_id', async () => {
    sqlMock.mockResolvedValueOnce([{ compartir_con_profe: true, compartido_en: '2026-12-01T00:00:00Z', retirado_en: null }])
    await cambiarConsentimiento('u1', 7, true)
    expect(consulta(0)).not.toContain('curso_id IS NULL')
  })
})

describe('BZ1 · A1 · la válvula de la 076 falla cerrada', () => {
  it('error de la válvula: la vista del admin filtra como si la 076 existiera (sin nombre de quien está en un curso)', async () => {
    la076.error = true
    sqlMock.mockResolvedValueOnce([])
    await leerVistaDelPrograma(3, [])
    expect(consulta(0)).toMatch(/CASE WHEN p\.compartir_con_profe = TRUE AND p\.curso_id IS NULL/)
  })
  it('error de la válvula: el nombre de las opiniones excluye a los de curso', async () => {
    la076.error = true
    sqlMock.mockResolvedValueOnce([])
    await decideNombreConsentido()
    expect(consulta(0)).toContain('curso_id IS NULL')
  })
  it('error de la válvula: si curso_id no existe, la vista responde sin_migracion (no muestra nombres)', async () => {
    la076.error = true
    sqlMock.mockRejectedValueOnce(Object.assign(new Error('no existe'), { code: '42703' }))
    expect(await leerVistaDelPrograma(3, [])).toBe('sin_migracion')
  })
  it('error de la válvula: cambiarConsentimiento propaga el error y no escribe nada', async () => {
    la076.error = true
    await expect(cambiarConsentimiento('u1', 7, true)).rejects.toThrow()
    expect(sqlMock).not.toHaveBeenCalled()
  })
})

describe('BZ2 · leerConsentimiento con los cursos del instituto', () => {
  const base = { programa_compartido_id: 5, compartir_con_profe: false, compartido_en: null, retirado_en: null }
  const conLlaves = () => {
    process.env.MAESTRIA_INSTITUCIONES_CURSOS = '1'
    process.env.MAESTRIA_INSTITUCIONES = '1'
    la076.hay = true
  }
  afterEach(() => {
    delete process.env.MAESTRIA_INSTITUCIONES_CURSOS
    delete process.env.MAESTRIA_INSTITUCIONES
  })

  it('sin las variables: una sola consulta y la casilla de BR3 como siempre', async () => {
    la076.hay = true
    sqlMock.mockResolvedValueOnce([base])
    const c = await leerConsentimiento('u1', 7)
    expect(sqlMock).toHaveBeenCalledTimes(1)
    expect(c).toMatchObject({ deProgramaCompartido: true, curso: null, ocultaLaCasillaDeBR3: false })
  })

  it('con las llaves, una materia de un programa de un instituto (sin curso, sin compartir): la casilla de BR3 no se muestra', async () => {
    conLlaves()
    sqlMock.mockResolvedValueOnce([base]).mockResolvedValueOnce([{ institucion_id: 3, curso_id: null, curso: null, docente: null }])
    expect(await leerConsentimiento('u1', 7)).toMatchObject({ curso: null, ocultaLaCasillaDeBR3: true })
  })

  it('un programa que no es de ningún instituto: la casilla de siempre', async () => {
    conLlaves()
    sqlMock.mockResolvedValueOnce([base]).mockResolvedValueOnce([{ institucion_id: null, curso_id: null, curso: null, docente: null }])
    expect(await leerConsentimiento('u1', 7)).toMatchObject({ curso: null, ocultaLaCasillaDeBR3: false })
  })

  it('si hoy comparte con el admin, no se oculta: tiene que poder dejar de compartir', async () => {
    conLlaves()
    sqlMock.mockResolvedValueOnce([{ ...base, compartir_con_profe: true, compartido_en: '2026-12-01T10:00:00Z' }]).mockResolvedValueOnce([{ institucion_id: 3, curso_id: null, curso: null, docente: null }])
    expect(await leerConsentimiento('u1', 7)).toMatchObject({ vigente: true, ocultaLaCasillaDeBR3: false })
  })

  const enCurso = { institucion_id: 3, curso_id: 4, curso: 'Análisis I', docente: 'Ana Docente', activo: true, consentimiento_version: CONSENTIMIENTO_CURSO_VERSION }
  const compartiendo = { ...base, compartir_con_profe: true, compartido_en: '2026-12-02T10:00:00Z' }

  it('en un curso: devuelve el curso (nombre y docente) y oculta la casilla de BR3 aunque haya consentimiento', async () => {
    conLlaves()
    sqlMock.mockResolvedValueOnce([compartiendo]).mockResolvedValueOnce([enCurso])
    const c = await leerConsentimiento('u1', 7)
    expect(c).toMatchObject({ curso: { id: 4, nombre: 'Análisis I', docente: 'Ana Docente', activo: true }, vigente: true, ocultaLaCasillaDeBR3: true })
    expect(consulta(1)).toContain('t.user_id =')
  })

  it('E11: si la docente del curso coordina, lo dice y vale solo el «sí» sobre ese texto', async () => {
    conLlaves()
    sqlMock.mockResolvedValueOnce([compartiendo]).mockResolvedValueOnce([{ ...enCurso, rol_docente: 'coordinacion' }])
    expect(await leerConsentimiento('u1', 7)).toMatchObject({ vigente: false, curso: { id: 4, coordina: true } })
    sqlMock.mockResolvedValueOnce([compartiendo]).mockResolvedValueOnce([{ ...enCurso, rol_docente: 'coordinacion', consentimiento_version: 'curso-2026-12-v1-coord' }])
    expect(await leerConsentimiento('u1', 7)).toMatchObject({ vigente: true, curso: { coordina: true } })
    sqlMock.mockResolvedValueOnce([compartiendo]).mockResolvedValueOnce([{ ...enCurso, rol_docente: 'docente' }])
    expect((await leerConsentimiento('u1', 7))?.curso).not.toHaveProperty('coordina')
  })

  it('L40-d: `totales` (texto nuevo) solo con la variable prendida y una docente que no coordina', async () => {
    conLlaves()
    sqlMock.mockResolvedValueOnce([compartiendo]).mockResolvedValueOnce([enCurso])
    expect((await leerConsentimiento('u1', 7))?.curso).not.toHaveProperty('totales')
    vi.stubEnv('MAESTRIA_COORDINACION_TOTALES_LINK', '1')
    sqlMock.mockResolvedValueOnce([compartiendo]).mockResolvedValueOnce([enCurso])
    expect(await leerConsentimiento('u1', 7)).toMatchObject({ vigente: true, curso: { totales: true } })
    sqlMock.mockResolvedValueOnce([compartiendo]).mockResolvedValueOnce([{ ...enCurso, rol_docente: 'coordinacion' }])
    expect((await leerConsentimiento('u1', 7))?.curso).not.toHaveProperty('totales')
    vi.stubEnv('MAESTRIA_COORDINACION_TOTALES_LINK', '')
  })

  it('con el texto de una versión vieja el consentimiento NO vale: la casilla vuelve a pedirse sin marcar', async () => {
    conLlaves()
    sqlMock.mockResolvedValueOnce([compartiendo]).mockResolvedValueOnce([{ ...enCurso, consentimiento_version: 'curso-2026-11-v0' }])
    expect(await leerConsentimiento('u1', 7)).toMatchObject({ vigente: false, curso: { id: 4 } })
    sqlMock.mockResolvedValueOnce([compartiendo]).mockResolvedValueOnce([{ ...enCurso, consentimiento_version: null }])
    expect(await leerConsentimiento('u1', 7)).toMatchObject({ vigente: false })
  })

  it('curso_id con la docente borrada (docente_id NULL): sigue «en curso» (oculta BR3, se puede salir), sin consentimiento que valga', async () => {
    conLlaves()
    sqlMock.mockResolvedValueOnce([compartiendo]).mockResolvedValueOnce([{ ...enCurso, activo: false, docente: 'tu docente' }])
    const c = await leerConsentimiento('u1', 7)
    expect(c).toMatchObject({ curso: { id: 4, activo: false }, vigente: false, ocultaLaCasillaDeBR3: true })
    // la consulta toma curso_id de la materia, no del JOIN con la docente
    expect(consulta(1)).toContain('t.curso_id')
    expect(consulta(1)).not.toContain('c.docente_id IS NOT NULL AND c.cerrado_el IS NULL\n        LEFT')
  })

  it('con las llaves pero sin la 076: como siempre', async () => {
    conLlaves()
    la076.hay = false
    sqlMock.mockResolvedValueOnce([base])
    expect(await leerConsentimiento('u1', 7)).toMatchObject({ curso: null, ocultaLaCasillaDeBR3: false })
    expect(sqlMock).toHaveBeenCalledTimes(1)
  })
})

describe('COM6a · la respuesta de «¿Cómo te fue?» en la vista del programa', () => {
  const COMPARTE = { id: 1, user_id: 'a', fecha_examen: '2026-12-01', status: 'active', compartir_con_profe: true, compartido_en: '2026-12-01T00:00:00Z', retirado_en: null, name: 'Alumna Ficticia', n_diagnosticos: 1, n_practicas: 2 }
  const NO_COMPARTE = { ...COMPARTE, id: 2, user_id: 'b', compartir_con_profe: false, compartido_en: null, name: null }
  it('con la 082, «no aprobé» sin archivar no sale como «aprobó»; y solo se pide de quienes comparten', async () => {
    respuestasDeExamen.mockResolvedValue(new Map([[1, [{ turno: '2026-12-01', resultado: 'no_aprobe' }]]]))
    sqlMock.mockResolvedValueOnce([COMPARTE, NO_COMPARTE]).mockResolvedValueOnce([])
    const v = await leerVistaDelPrograma(3, [], new Date('2026-12-11T15:00:00Z'))
    if (v === 'sin_migracion') throw new Error('no debía')
    expect(v.alumnos[0].comoTeFue).toBe('no_aprobo')
    expect(respuestasDeExamen).toHaveBeenCalledWith([1])
  })
  it('sin respuesta (o sin la 082) sigue saliendo de archivada y del examen pasado', async () => {
    sqlMock.mockResolvedValueOnce([{ ...COMPARTE, status: 'archived' }]).mockResolvedValueOnce([])
    const v = await leerVistaDelPrograma(3, [], new Date('2026-12-11T15:00:00Z'))
    if (v === 'sin_migracion') throw new Error('no debía')
    expect(v.alumnos[0].comoTeFue).toBe('aprobo')
  })
})

describe('COM6a · una respuesta de un turno viejo no pisa la fecha nueva', () => {
  const FILA = { id: 1, user_id: 'a', fecha_examen: '2027-02-10', status: 'active', compartir_con_profe: true, compartido_en: '2026-12-01T00:00:00Z', retirado_en: null, name: 'Alumna Ficticia', n_diagnosticos: 1, n_practicas: 2 }
  it('«no aprobé» del 1/12 no cuenta cuando la fecha del examen ya es el 10/2', async () => {
    respuestasDeExamen.mockResolvedValue(new Map([[1, [{ turno: '2026-12-01', resultado: 'no_aprobe' }]]]))
    sqlMock.mockResolvedValueOnce([FILA]).mockResolvedValueOnce([])
    const v = await leerVistaDelPrograma(3, [], new Date('2026-12-11T15:00:00Z'))
    if (v === 'sin_migracion') throw new Error('no debía')
    expect(v.alumnos[0].comoTeFue).toBeNull()
  })
  it('la respuesta del turno actual sí cuenta, aunque haya otra más vieja', async () => {
    respuestasDeExamen.mockResolvedValue(new Map([[1, [{ turno: '2026-12-01', resultado: 'no_aprobe' }, { turno: '2027-02-10', resultado: 'aprobe' }]]]))
    sqlMock.mockResolvedValueOnce([FILA]).mockResolvedValueOnce([])
    const v = await leerVistaDelPrograma(3, [], new Date('2026-12-11T15:00:00Z'))
    if (v === 'sin_migracion') throw new Error('no debía')
    expect(v.alumnos[0].comoTeFue).toBe('aprobo')
  })
})
