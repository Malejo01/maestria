/** L40-d (H5) · Los totales de los cursos con link en la coordinación: apagados no cambia nada; prendidos, solo números. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const sqlMock = vi.hoisted(() => vi.fn())
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: async () => true }))
vi.mock('@/lib/instituciones-server', () => ({ miInstitucion: async (id: string) => ({ id: 7, nombre: 'X', rol: id === 'coord' ? 'coordinacion' : 'docente' }) }))

import { totalesDeLinkActivos } from './coordinacion-vista'
import { CONSENTIMIENTO_CURSO_VERSION, CONSENTIMIENTO_CURSO_VERSION_COORDINACION, CONSENTIMIENTO_CURSO_VERSION_TOTALES, consentimientoDelCursoVigente } from './cursos-institucion'
import { totalesDeLink } from './instituciones-totales-link-server'
import { SEGUIMIENTO_CURSO, CURSOS_INSTITUTO } from './textos'

const texto = () => (sqlMock.mock.calls[0][0] as TemplateStringsArray).join('?')

beforeEach(() => sqlMock.mockReset())
afterEach(() => vi.unstubAllEnvs())

describe('la variable', () => {
  it('apagada por defecto; solo el valor exacto 1 la prende', () => {
    expect(totalesDeLinkActivos({})).toBe(false)
    expect(totalesDeLinkActivos({ MAESTRIA_COORDINACION_TOTALES_LINK: 'true' })).toBe(false)
    expect(totalesDeLinkActivos({ MAESTRIA_COORDINACION_TOTALES_LINK: '1' })).toBe(true)
  })

  it('apagada: no se consulta nada', async () => {
    vi.stubEnv('MAESTRIA_COORDINACION_TOTALES_LINK', '')
    expect(await totalesDeLink('coord')).toBeNull()
    expect(sqlMock).not.toHaveBeenCalled()
  })
})

describe('prendida', () => {
  beforeEach(() => vi.stubEnv('MAESTRIA_COORDINACION_TOTALES_LINK', '1'))

  it('solo la coordinación', async () => {
    expect(await totalesDeLink('docente')).toBeNull()
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it('devuelve solo números, aunque la fila trajera de más, y la consulta no selecciona a nadie', async () => {
    sqlMock.mockResolvedValueOnce([{ cursos: 3, cursos_con_practica: 3, cursos_con_nota: 3, alumnos: 12, practicas: 30, promedio: '7.4', name: 'Ana Sembrada', email: 'ana@ejemplo.test' }])
    const r = await totalesDeLink('coord')
    expect(r).toEqual({ abiertos: 0, alumnos: 12, practicas: 30, promedio: 7.4 })
    expect(JSON.stringify(r)).not.toMatch(/Sembrada|ejemplo\.test/)
    expect(texto()).not.toMatch(/\bname\b|email|subject_name|c\.nombre/)
    expect(texto()).toContain('t.consentimiento_version = ?')
    expect(texto()).toContain('HAVING COUNT(DISTINCT t.user_id) >= ?')
    expect(sqlMock.mock.calls[0]).toContain(CONSENTIMIENTO_CURSO_VERSION_TOTALES)
    expect(sqlMock.mock.calls[0]).not.toContain(CONSENTIMIENTO_CURSO_VERSION)
  })

  it('sin ningún curso que llegue al mínimo, todo null', async () => {
    sqlMock.mockResolvedValueOnce([{ alumnos: null, practicas: null, promedio: null }])
    expect(await totalesDeLink('coord')).toEqual({ abiertos: 0, alumnos: null, practicas: null, promedio: null })
  })
})

describe('el consentimiento y el texto', () => {
  const fila = (version: string) => ({ compartir: true, compartidoEn: '2026-12-28T10:00:00Z', retiradoEn: null, version })

  it('para la docente vale el texto de antes y el de totales; con una docente que coordina, solo el suyo', () => {
    expect(consentimientoDelCursoVigente(fila(CONSENTIMIENTO_CURSO_VERSION))).toBe(true)
    expect(consentimientoDelCursoVigente(fila(CONSENTIMIENTO_CURSO_VERSION_TOTALES))).toBe(true)
    expect(consentimientoDelCursoVigente(fila(CONSENTIMIENTO_CURSO_VERSION_TOTALES), true)).toBe(false)
    expect(consentimientoDelCursoVigente(fila(CONSENTIMIENTO_CURSO_VERSION_COORDINACION), true)).toBe(true)
  })

  it('el texto nuevo dice totales sin nombres ni mails y ya no promete «no ve nada»', () => {
    for (const t of [CURSOS_INSTITUTO.consentimiento.textoConTotales('Ana', 'Análisis I'), SEGUIMIENTO_CURSO.noEsAnonimoConTotales]) {
      expect(t).toContain('La coordinación del instituto ve solo totales de los cursos con link, sin nombres ni mails de alumnos.')
      expect(t).not.toContain('no ve nada')
    }
    expect(CURSOS_INSTITUTO.consentimiento.texto('Ana', 'Análisis I')).toContain('La coordinación del instituto no ve nada.')
  })
})
