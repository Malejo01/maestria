import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock } = vi.hoisted(() => ({ sqlMock: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))

import { actualizarPrograma, cambiarEstado, crearBorrador, listarProgramas, obtenerPrograma, obtenerPublicadoPorSlug } from './programas-compartidos-server'

const sinTabla = () => Object.assign(new Error('no existe'), { code: '42P01' })
const fila = (extra: Record<string, unknown> = {}) => ({
  id: 3, slug: null, nombre: 'Didáctica', carrera: 'Profesorado', anio: 2, nivel: 'Superior', estado: 'borrador',
  temario: [{ id: 'u-1', name: 'U', topics: [{ id: 'u-1-t-1', name: 'T' }] }], perfil: null, archivo_nombre: null, creado_por: 'a@x',
  creado_el: '2026-12-11T10:00:00Z', actualizado_el: '2026-12-11T10:00:00Z', publicado_el: null, ...extra,
})
const consulta = (n: number) => (sqlMock.mock.calls[n][0] as TemplateStringsArray).join('?')

beforeEach(() => {
  sqlMock.mockReset()
})

describe('programas compartidos (BR1): la válvula sin la 071', () => {
  it('todo responde sin_migracion o null, sin lanzar', async () => {
    sqlMock.mockImplementation(async () => {
      throw sinTabla()
    })
    expect(await listarProgramas()).toBe('sin_migracion')
    expect(await obtenerPrograma('3')).toBe('sin_migracion')
    expect(await obtenerPublicadoPorSlug('abcdefg')).toBeNull()
    expect(await crearBorrador({ nombre: 'A', carrera: '', anio: null, nivel: 'Superior', unidades: [], perfil: null, archivoNombre: null, creadoPor: 'a' })).toBe('sin_migracion')
    expect(await actualizarPrograma(1, { nombre: 'A', carrera: '', anio: null, nivel: 'Superior' }, [])).toBe('sin_migracion')
    const r = await cambiarEstado(1, 'publicado').catch((e) => 'LANZO ' + e.message)
    expect(r).toBe('sin_migracion')
  })
})

describe('programas compartidos (BR1)', () => {
  it('el alumno solo ve publicados y un slug raro ni consulta', async () => {
    expect(await obtenerPublicadoPorSlug('NO VALE')).toBeNull()
    expect(sqlMock).not.toHaveBeenCalled()
    sqlMock.mockResolvedValueOnce([])
    expect(await obtenerPublicadoPorSlug('abcdefg')).toBeNull()
    expect(consulta(0)).toMatch(/estado = 'publicado'/)
  })

  it('LS343 · ninguna lectura pide todas las columnas, y la del alumno no pide creado_por (el correo de quien lo cargó)', async () => {
    sqlMock.mockResolvedValue([fila({ estado: 'publicado', slug: 'abcdefg', creado_por: 'alguien@ejemplo.test' })])
    const publicado = await obtenerPublicadoPorSlug('abcdefg')
    expect(consulta(0)).not.toMatch(/SELECT\s+\*/i)
    expect(consulta(0)).not.toMatch(/creado_por/)
    await obtenerPrograma('abcdefg')
    expect(consulta(1)).not.toMatch(/SELECT\s+\*/i)
    expect(consulta(1)).toMatch(/creado_por/) // el admin sí lo ve
    expect(publicado).not.toBeNull()
    sqlMock.mockReset()
    sqlMock.mockResolvedValueOnce([fila()]).mockResolvedValueOnce([fila({ estado: 'publicado', slug: 'abcdefg' })])
    await cambiarEstado(3, 'publicado')
    expect(consulta(1)).not.toMatch(/RETURNING\s+\*/i)
  })

  it('publicar genera el slug una vez y exige estado de origen (no pisa una carrera entre dos clics)', async () => {
    sqlMock.mockResolvedValueOnce([fila()]).mockResolvedValueOnce([fila({ estado: 'publicado', slug: 'abcdefg' })])
    const r = await cambiarEstado(3, 'publicado')
    expect(r).toMatchObject({ estado: 'publicado', slug: 'abcdefg' })
    expect(consulta(1)).toMatch(/COALESCE\(slug,/)
    expect(consulta(1)).toMatch(/AND estado = /)
  })

  it('si el slug generado ya existe, reintenta con otro', async () => {
    sqlMock
      .mockResolvedValueOnce([fila()])
      .mockRejectedValueOnce(Object.assign(new Error('dup'), { code: '23505' }))
      .mockResolvedValueOnce([fila({ estado: 'publicado', slug: 'otroslg' })])
    expect(await cambiarEstado(3, 'publicado')).toMatchObject({ slug: 'otroslg' })
  })

  it('DA1 · publicar reduce la marca dentro del UPDATE, sobre el perfil vigente (sin pisar el perfil con una lectura vieja)', async () => {
    sqlMock.mockResolvedValueOnce([fila({ perfil: { pedidoDeAlumno: { email: 'a@b.co', invitadoId: 'guest_1' } } })]).mockResolvedValueOnce([fila({ estado: 'publicado', slug: 'abcdefg' })])
    await cambiarEstado(3, 'publicado')
    const q = consulta(1)
    expect(q).toMatch(/- 'email' - 'nombre' - 'invitadoId'/)
    expect(q).toMatch(/'invitadoHash', md5\(/)
    expect(q).not.toMatch(/perfil = COALESCE/)
    // el perfil no viaja como parámetro: lo calcula la base sobre el que hay
    expect(sqlMock.mock.calls[1].slice(1).some((p) => typeof p === 'string' && p.includes('pedidoDeAlumno'))).toBe(false)
    expect(sqlMock.mock.calls[1].slice(1)).toContain('publicado')
  })

  it('DA1 · el perfil solo se reduce al publicar: la condición del UPDATE depende de hasta, y un borrador sin marca no cambia', async () => {
    sqlMock.mockResolvedValueOnce([fila({ perfil: { area: 'lengua' } })]).mockResolvedValueOnce([fila({ estado: 'publicado', slug: 'abcdefg' })])
    await cambiarEstado(3, 'publicado')
    expect(consulta(1)).toMatch(/WHEN \? = 'publicado' AND jsonb_typeof\(perfil -> 'pedidoDeAlumno'\) = 'object'/)
    expect(consulta(1)).toMatch(/\?\| array\['email', 'nombre', 'invitadoId'\]/) // sin esas claves: ELSE perfil
    expect(consulta(1)).toMatch(/ELSE perfil END/)
    sqlMock.mockReset()
    sqlMock.mockResolvedValueOnce([fila({ estado: 'publicado', slug: 'abcdefg' })]).mockResolvedValueOnce([fila({ estado: 'archivado' })])
    await cambiarEstado(3, 'archivado')
    expect(sqlMock.mock.calls[1].slice(1)).toContain('archivado') // hasta = archivado: el CASE cae en ELSE perfil
  })

  it('COM8a · archivar un borrador sin publicar saca el email de la marca, dentro del UPDATE y sobre el perfil vigente', async () => {
    sqlMock.mockResolvedValueOnce([fila({ perfil: { pedidoDeAlumno: { email: 'a@b.co', invitadoId: 'guest_1' } } })]).mockResolvedValueOnce([fila({ estado: 'archivado' })])
    await cambiarEstado(3, 'archivado')
    const q = consulta(1)
    expect(q).toMatch(/WHEN \? = 'archivado' AND jsonb_typeof\(perfil -> 'pedidoDeAlumno'\) = 'object' AND \(perfil -> 'pedidoDeAlumno'\) \? 'email'/)
    expect(q).toContain("perfil #- '{pedidoDeAlumno,email}'")
    expect(sqlMock.mock.calls[1].slice(1).some((p) => typeof p === 'string' && p.includes('a@b.co'))).toBe(false)
  })

  it('DA1 · archivar y volver a publicar no rompe', async () => {
    sqlMock.mockResolvedValueOnce([fila({ estado: 'archivado', slug: 'abcdefg' })]).mockResolvedValueOnce([fila({ estado: 'publicado', slug: 'abcdefg' })])
    expect(await cambiarEstado(3, 'publicado')).toMatchObject({ estado: 'publicado', slug: 'abcdefg' })
  })

  it('una transición que no se puede hacer no escribe', async () => {
    sqlMock.mockResolvedValueOnce([fila({ estado: 'publicado', slug: 'abcdefg' })])
    expect(await cambiarEstado(3, 'borrador')).toBe('transicion')
    expect(sqlMock).toHaveBeenCalledTimes(1)
  })

  it('un id que no existe', async () => {
    sqlMock.mockResolvedValueOnce([])
    expect(await cambiarEstado(99, 'publicado')).toBe('no_existe')
    sqlMock.mockResolvedValueOnce([])
    expect(await actualizarPrograma(99, { nombre: 'A', carrera: '', anio: null, nivel: 'Superior' }, [])).toBe('no_existe')
  })

  it('la lista cuenta unidades y temas', async () => {
    sqlMock.mockResolvedValueOnce([{ ...fila(), unidades: 2, temas: 9 }])
    expect(await listarProgramas()).toEqual([expect.objectContaining({ id: 3, unidades: 2, temas: 9, estado: 'borrador' })])
  })

  it('BR11 · la lista trae cuántos alumnos entraron (distintos, con materia salida del programa)', async () => {
    sqlMock.mockResolvedValueOnce([{ ...fila({ estado: 'publicado', slug: 'abcdefg' }), unidades: 1, temas: 2, alumnos: 5 }, { ...fila({ id: 4 }), unidades: 1, temas: 2 }])
    const lista = (await listarProgramas()) as { alumnos: number }[]
    expect(lista.map((p) => p.alumnos)).toEqual([5, 0])
    expect(consulta(0)).toContain('COUNT(DISTINCT t.user_id)')
    expect(consulta(0)).toContain('programa_compartido_id = programas_compartidos.id')
  })

  it('BW1b · la lista marca el borrador que pidió un alumno (fecha y año) y deja en null a los demás', async () => {
    sqlMock.mockResolvedValueOnce([
      { ...fila(), unidades: 1, temas: 2, pedido: { fecha: '2026-12-21T15:00:00.000Z', anio: 2, email: 'a@b.co' } },
      { ...fila({ id: 4 }), unidades: 1, temas: 2, pedido: null },
    ])
    const lista = (await listarProgramas()) as { pedido: unknown }[]
    expect(lista.map((p) => p.pedido)).toEqual([{ fecha: '2026-12-21T15:00:00.000Z', anio: 2 }, null])
    expect(consulta(0)).toContain("perfil -> 'pedidoDeAlumno'")
  })
})
