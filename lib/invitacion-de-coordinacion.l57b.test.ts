import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L57 (C681) · El link de coordinación (093): quién entra como qué, y nunca dos coordinaciones. Base simulada. */
const { sqlMock } = vi.hoisted(() => ({ sqlMock: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/instituciones', async (original) => ({ ...(await original<typeof import('./instituciones')>()), institucionesActivas: () => true }))
vi.mock('@/lib/valvulas-institucion', async (original) => ({ ...(await original<typeof import('./valvulas-institucion')>()), tieneLa066: async () => true }))

import { coordinacionYaAsignada, crearInvitacionDeCoordinacion, hayInvitacionDeCoordinacion, idsDeInvitacionesDeCoordinacion } from './invitacion-de-coordinacion-server'
import { institucionDeLaInvitacion, unirseConInvitacion } from './instituciones-server'
import { nuevoTokenDeInvitacion } from './instituciones'

const texto = (llamada: unknown[]) => (llamada[0] as string[]).join('?').replace(/\s+/g, ' ')
const sinColumna = () => Object.assign(new Error('column "rol" does not exist'), { code: '42703' })
const duplicado = (constraint: string) => Object.assign(new Error('duplicate key'), { code: '23505', constraint })
const UNA_COORDINACION = 'idx_miembros_institucion_una_coordinacion'
const token = nuevoTokenDeInvitacion()

beforeEach(() => vi.clearAllMocks())

describe('la migración 093', () => {
  const sql = readFileSync('scripts/093-invitacion-de-coordinacion.sql', 'utf8')
  it('suma la columna con docente por defecto y el índice de una sola coordinación por instituto', () => {
    expect(sql).toMatch(/ADD COLUMN IF NOT EXISTS rol TEXT NOT NULL DEFAULT 'docente' CHECK \(rol IN \('docente', ?'coordinacion'\)\)/)
    expect(sql).toMatch(new RegExp(`CREATE UNIQUE INDEX IF NOT EXISTS ${UNA_COORDINACION} ON miembros_institucion ?\\(institucion_id\\) WHERE rol = 'coordinacion'`))
  })
})

describe('crear el link de coordinación', () => {
  it('una sola sentencia: instituto del portal, sin coordinación y bajo el tope', async () => {
    sqlMock.mockResolvedValue([{ existe: 1, coordinado: 0, id: 41 }])
    expect(await crearInvitacionDeCoordinacion(3, 'adm')).toMatchObject({ ok: true, id: 41 })
    expect(sqlMock).toHaveBeenCalledTimes(1)
    const t = texto(sqlMock.mock.calls[0])
    expect(t).toContain('slug IS NOT NULL')
    expect(t).toContain("'coordinacion'")
  })
  it.each([
    [{ existe: 0, coordinado: 0, id: null }, 'no_existe'],
    [{ existe: 1, coordinado: 1, id: null }, 'ya_tiene'],
    [{ existe: 1, coordinado: 0, id: null }, 'tope'],
  ])('%j → %s', async (fila, motivo) => {
    sqlMock.mockResolvedValue([fila])
    expect(await crearInvitacionDeCoordinacion(3, 'adm')).toEqual({ ok: false, motivo })
  })
  it('sin la columna: apagado, sin botón, sin marcas y ningún link es de coordinación', async () => {
    sqlMock.mockRejectedValue(sinColumna())
    expect(await crearInvitacionDeCoordinacion(3, 'adm')).toEqual({ ok: false, motivo: 'apagado' })
    expect(await hayInvitacionDeCoordinacion()).toBe(false)
    expect(await idsDeInvitacionesDeCoordinacion(3)).toEqual([])
  })
})

describe('lo que se lee al abrir el link', () => {
  it('el nombre y el rol salen de la misma consulta', async () => {
    sqlMock.mockResolvedValue([{ nombre: 'Instituto eqa', rol: 'coordinacion' }])
    expect(await institucionDeLaInvitacion(token)).toEqual({ nombre: 'Instituto eqa', coordinacion: true })
    expect(sqlMock).toHaveBeenCalledTimes(1)
    expect(texto(sqlMock.mock.calls[0])).toContain('v.rol')
  })
  it('uno de docente, como siempre', async () => {
    sqlMock.mockResolvedValue([{ nombre: 'Instituto eqa', rol: 'docente' }])
    expect(await institucionDeLaInvitacion(token)).toEqual({ nombre: 'Instituto eqa' })
  })
  it('sin la columna, la consulta de antes', async () => {
    sqlMock.mockRejectedValueOnce(sinColumna()).mockResolvedValueOnce([{ nombre: 'Instituto eqa' }])
    expect(await institucionDeLaInvitacion(token)).toEqual({ nombre: 'Instituto eqa' })
  })
  it('con otro error, lanza: no se lee como invitación de docente', async () => {
    sqlMock.mockRejectedValue(new Error('timeout'))
    await expect(institucionDeLaInvitacion(token)).rejects.toThrow('timeout')
  })
})

describe('aceptar', () => {
  it('suma con el rol de la invitación y no gasta la de coordinación si ya hay una, en la misma sentencia', async () => {
    sqlMock.mockResolvedValue([{ nombre: 'Instituto eqa', rol: 'coordinacion' }])
    expect(await unirseConInvitacion('u1', token)).toEqual({ ok: true, institucion: 'Instituto eqa', coordinacion: true })
    const t = texto(sqlMock.mock.calls[0])
    expect(t).toContain('RETURNING institucion_id, rol')
    expect(t).toMatch(/v\.rol <> 'coordinacion' OR NOT EXISTS/)
  })
  it('sin la columna, todo como antes: entra como docente', async () => {
    sqlMock.mockRejectedValueOnce(sinColumna()).mockResolvedValueOnce([{ nombre: 'Instituto eqa' }])
    expect(await unirseConInvitacion('u1', token)).toEqual({ ok: true, institucion: 'Instituto eqa' })
    expect(texto(sqlMock.mock.calls[1])).toContain("'docente' FROM gastada")
    expect(texto(sqlMock.mock.calls[1])).not.toContain('rol <>')
  })
  it('si la base falla por otra cosa, no se cae a la sentencia vieja (un link de coordinación entraría como docente)', async () => {
    sqlMock.mockRejectedValue(new Error('timeout'))
    await expect(unirseConInvitacion('u1', token)).rejects.toThrow('timeout')
    expect(sqlMock).toHaveBeenCalledTimes(1)
  })
  it('con coordinación ya asignada, el motivo es claro', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      const t = partes.join('?')
      if (t.includes('/* link-de-coordinacion-sin-lugar */')) return [{ hay: 1 }]
      return []
    })
    expect(await unirseConInvitacion('u1', token)).toEqual({ ok: false, motivo: 'ya_tiene_coordinacion' })
  })
  it('dos aceptaciones a la vez: entra una sola; a la otra la frena el índice y su link no se gasta', async () => {
    // El índice de la 093 simulado: la sentencia entera falla si ya hay coordinación en el instituto.
    let hayCoordinacion = false
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      if (!partes.join('?').includes('UPDATE invitaciones_institucion')) return []
      await Promise.resolve()
      if (hayCoordinacion) throw duplicado(UNA_COORDINACION)
      hayCoordinacion = true
      return [{ nombre: 'Instituto eqa', rol: 'coordinacion' }]
    })
    const resultados = await Promise.all([unirseConInvitacion('u1', token), unirseConInvitacion('u2', nuevoTokenDeInvitacion())])
    expect(resultados.filter((r) => r.ok)).toHaveLength(1)
    expect(resultados.find((r) => !r.ok)).toEqual({ ok: false, motivo: 'ya_tiene_coordinacion' })
  })
  it('al aceptar uno de coordinación, los otros sin usar quedan vencidos en la misma sentencia (sin tocar el recién gastado)', async () => {
    sqlMock.mockResolvedValue([{ nombre: 'Instituto eqa', rol: 'coordinacion' }])
    await unirseConInvitacion('u1', token)
    expect(sqlMock).toHaveBeenCalledTimes(1)
    const t = texto(sqlMock.mock.calls[0])
    expect(t).toMatch(/vencidas AS \( UPDATE invitaciones_institucion SET vence_el = NOW\(\) WHERE rol = 'coordinacion' AND usada_el IS NULL AND vence_el > NOW\(\) AND token_hash <> \? AND institucion_id IN \(SELECT institucion_id FROM sumado WHERE rol = 'coordinacion'\)/)
  })
  it('si dos se traban entre sí al vencerse los links, se reintenta una vez y la segunda lee el motivo', async () => {
    let intentos = 0
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      const t = partes.join('?')
      if (t.includes('UPDATE invitaciones_institucion')) {
        if (++intentos === 1) throw Object.assign(new Error('deadlock detected'), { code: '40P01' })
        return []
      }
      return t.includes('/* link-de-coordinacion-sin-lugar */') ? [{ hay: 1 }] : []
    })
    expect(await unirseConInvitacion('u1', token)).toEqual({ ok: false, motivo: 'ya_tiene_coordinacion' })
    expect(intentos).toBe(2)
  })
  it('al abrir: un link de coordinación sin usar, con coordinación asignada, aunque ya figure vencido', async () => {
    sqlMock.mockResolvedValue([{ hay: 1 }])
    expect(await coordinacionYaAsignada(token)).toBe(true)
    const t = texto(sqlMock.mock.calls[0])
    expect(t).toContain("rol = 'coordinacion'")
    expect(t).toContain('usada_el IS NULL')
    expect(t).not.toContain('vence_el')
    sqlMock.mockRejectedValue(sinColumna())
    expect(await coordinacionYaAsignada(token)).toBe(false)
  })
  it('el índice de un docente, un instituto sigue diciendo «ya integra»', async () => {
    sqlMock.mockRejectedValue(duplicado('idx_miembros_institucion_un_docente_una_institucion'))
    expect(await unirseConInvitacion('u1', token)).toEqual({ ok: false, motivo: 'ya_integra' })
  })
})
