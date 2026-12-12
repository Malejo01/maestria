import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock } = vi.hoisted(() => ({ sqlMock: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))

import { cambiarConsentimiento, decideNombreConsentido, leerConsentimiento, leerVistaDelPrograma } from './progreso-compartido-server'

const sinColumna = () => Object.assign(new Error('no existe'), { code: '42703' })
const consulta = (n: number) => (sqlMock.mock.calls[n][0] as TemplateStringsArray).join('?')
beforeEach(() => {
  sqlMock.mockReset()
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
