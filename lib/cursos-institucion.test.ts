import { describe, expect, it } from 'vitest'
import { CURSOS_INSTITUTO } from '@/lib/textos'
import {
  CONSENTIMIENTO_CURSO_VERSION,
  consentimientoDelCursoVigente,
  cursosActivos,
  DIAS_DEL_LINK_DE_CURSO,
  entraEnElTema,
  estadoDeLaSugerencia,
  unidadesParaSugerir,
  MAX_CURSOS_ABIERTOS,
  partirElConsentimiento,
  MAX_MATERIAS_POR_CURSO,
  seMuestranTemasParaReforzar,
  temaConSuficientesAlumnos,
  tramoDeActividad,
  venceElDelLinkDeCurso,
} from './cursos-institucion'

describe('BZ1 · las dos llaves', () => {
  it('solo con las dos en 1', () => {
    expect(cursosActivos({ MAESTRIA_INSTITUCIONES_CURSOS: '1', MAESTRIA_INSTITUCIONES: '1' })).toBe(true)
    expect(cursosActivos({ MAESTRIA_INSTITUCIONES_CURSOS: '1' })).toBe(false)
    expect(cursosActivos({ MAESTRIA_INSTITUCIONES: '1' })).toBe(false)
    expect(cursosActivos({ MAESTRIA_INSTITUCIONES_CURSOS: 'true', MAESTRIA_INSTITUCIONES: '1' })).toBe(false)
    expect(cursosActivos({})).toBe(false)
  })
})

describe('BZ1 · constantes', () => {
  it('los topes y la versión', () => {
    expect(DIAS_DEL_LINK_DE_CURSO).toBe(30)
    expect(MAX_CURSOS_ABIERTOS).toBe(20)
    expect(MAX_MATERIAS_POR_CURSO).toBe(200)
    expect(CONSENTIMIENTO_CURSO_VERSION).toMatch(/\S/)
  })
  it('el link vence a los 30 días', () => {
    const ahora = new Date('2026-12-20T12:00:00Z')
    expect(venceElDelLinkDeCurso(ahora).toISOString()).toBe('2027-01-19T12:00:00.000Z')
  })
})

describe('BZ1 · tramos de actividad', () => {
  const ahora = new Date('2026-12-20T12:00:00Z')
  const haceDias = (d: number) => new Date(ahora.getTime() - d * 86_400_000)
  it('los bordes', () => {
    expect(tramoDeActividad(haceDias(0), ahora)).toBe('esta_semana')
    expect(tramoDeActividad(haceDias(6.9), ahora)).toBe('esta_semana')
    expect(tramoDeActividad(haceDias(7), ahora)).toBe('1_2_semanas')
    expect(tramoDeActividad(haceDias(13.9), ahora)).toBe('1_2_semanas')
    expect(tramoDeActividad(haceDias(14), ahora)).toBe('mas_de_2')
    expect(tramoDeActividad(haceDias(90), ahora)).toBe('mas_de_2')
  })
  it('sin práctica o fecha ilegible: sin actividad', () => {
    expect(tramoDeActividad(null, ahora)).toBe('sin_actividad')
    expect(tramoDeActividad(undefined, ahora)).toBe('sin_actividad')
    expect(tramoDeActividad('no es fecha', ahora)).toBe('sin_actividad')
  })
  it('acepta texto ISO', () => {
    expect(tramoDeActividad(haceDias(8).toISOString(), ahora)).toBe('1_2_semanas')
  })
})

describe('BZ1 · umbrales de «Temas para reforzar»', () => {
  it('la sección: 4 no, 5 sí', () => {
    expect(seMuestranTemasParaReforzar(4)).toBe(false)
    expect(seMuestranTemasParaReforzar(5)).toBe(true)
  })
  it('el alumno en el tema: 2 respuestas no, 3 sí', () => {
    expect(entraEnElTema(2)).toBe(false)
    expect(entraEnElTema(3)).toBe(true)
  })
  it('el tema: 4 alumnos no, 5 sí', () => {
    expect(temaConSuficientesAlumnos(4)).toBe(false)
    expect(temaConSuficientesAlumnos(5)).toBe(true)
  })
})

describe('BZ2 · consentimientoDelCursoVigente (la versión del texto)', () => {
  const sobre = (version: string | null, extra = {}) => ({ compartir: true, compartidoEn: '2026-12-20T10:00:00.000Z', retiradoEn: null, version, ...extra })
  it('marcado, no retirado y con la versión actual: vale', () => {
    expect(consentimientoDelCursoVigente(sobre(CONSENTIMIENTO_CURSO_VERSION))).toBe(true)
  })
  it('con una versión vieja, sin versión o de otro texto: no vale (se vuelve a pedir)', () => {
    expect(consentimientoDelCursoVigente(sobre('curso-2026-11-v0'))).toBe(false)
    expect(consentimientoDelCursoVigente(sobre(null))).toBe(false)
  })
  it('retirado después, o sin marcar: no vale aunque la versión sea la actual', () => {
    expect(consentimientoDelCursoVigente(sobre(CONSENTIMIENTO_CURSO_VERSION, { retiradoEn: '2026-12-21T10:00:00.000Z' }))).toBe(false)
    expect(consentimientoDelCursoVigente(sobre(CONSENTIMIENTO_CURSO_VERSION, { compartir: false }))).toBe(false)
  })
})

describe('partirElConsentimiento (BZ5 · P2-8)', () => {
  const texto = CURSOS_INSTITUTO.consentimiento.texto('Ana Docente', 'Análisis I')
  it('parte en «No ve tus respuestas…» y, juntas, las dos partes son EXACTAMENTE el texto versionado', () => {
    const [a, b] = partirElConsentimiento(texto)
    expect(a.endsWith('regular o flojo.')).toBe(true)
    expect(b).toBe('No ve tus respuestas, tus preguntas ni tus notas. La coordinación del instituto no ve nada.')
    expect(`${a} ${b}`).toBe(texto)
  })
  it('sin esa frase, todo queda en el primer párrafo', () => {
    expect(partirElConsentimiento('Otro texto.')).toEqual(['Otro texto.', ''])
  })
})

describe('CR2 · estadoDeLaSugerencia', () => {
  const temario = [{ name: 'U1', topics: [{ id: 't1', name: 'Límites' }] }]
  const ahora = new Date('2026-12-21T12:00:00.000Z')
  const hace = (ms: number) => new Date(ahora.getTime() - ms).toISOString()
  const DIA = 86_400_000
  const crudo = { temas: [{ id: unidadesParaSugerir(temario)[0].temas[0].id, nombre: 'Límites' }] }
  it('vigente', () => {
    expect(estadoDeLaSugerencia(crudo, hace(2 * DIA), ahora, temario)).toEqual({ estado: 'vigente', venceEl: new Date(ahora.getTime() + 5 * DIA).toISOString() })
  })
  it('vencida con temas en el programa', () => {
    const r = estadoDeLaSugerencia(crudo, hace(9 * DIA), ahora, temario)
    expect(r).toEqual({ estado: 'vencida', vencioEl: new Date(ahora.getTime() - 2 * DIA).toISOString() })
  })
  it('a los 7 días justos ya es vencida', () => {
    expect(estadoDeLaSugerencia(crudo, hace(7 * DIA), ahora, temario)).toMatchObject({ estado: 'vencida' })
  })
  it('vencida sin temas que sigan en el programa: null', () => {
    expect(estadoDeLaSugerencia(crudo, hace(9 * DIA), ahora, [{ name: 'U1', topics: [{ id: 'otro', name: 'Otro' }] }])).toBeNull()
  })
  it('sin sugerencia o mal formada: null', () => {
    expect(estadoDeLaSugerencia(null, null, ahora, temario)).toBeNull()
    expect(estadoDeLaSugerencia({ temas: 'x' }, hace(DIA), ahora, temario)).toBeNull()
    expect(estadoDeLaSugerencia(crudo, 'no es fecha', ahora, temario)).toBeNull()
  })
})
