import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * BR1b · Las transiciones contra la lib REAL (no se mockea programas-compartidos-server): solo la base,
 * con una fila en memoria que responde a las consultas que la lib hace.
 */
const { fila, sqlMock } = vi.hoisted(() => {
  const fila = { actual: null as null | Record<string, unknown> }
  const sqlMock = vi.fn(async (partes: TemplateStringsArray, ...v: unknown[]) => {
    const t = partes.join('?').replace(/\s+/g, ' ')
    const f = fila.actual
    if (t.trim().startsWith('SELECT * FROM programas_compartidos WHERE id')) return f && f.id === v[0] ? [{ ...f }] : []
    if (t.includes('SET estado =')) {
      const [hasta, , slugNuevo, , id, desde] = v as [string, string, string, string, number, string]
      if (!f || f.id !== id || f.estado !== desde) return []
      f.estado = hasta
      if (hasta === 'publicado') f.slug = f.slug ?? slugNuevo
      f.actualizado_el = new Date(Date.parse(String(f.actualizado_el)) + 1000).toISOString()
      return [{ ...f }]
    }
    throw new Error(`consulta inesperada: ${t}`)
  })
  return { fila, sqlMock }
})
vi.mock('@/lib/db', () => ({ sql: sqlMock }))

import { cambiarEstado, obtenerPrograma } from './programas-compartidos-server'

beforeEach(() => {
  sqlMock.mockClear()
  fila.actual = {
    id: 4, slug: null, nombre: 'Materia ficticia', carrera: '', anio: null, nivel: 'Superior', estado: 'borrador',
    temario: [{ id: 'u-1', name: 'U', topics: [{ id: 'u-1-t-1', name: 'T' }] }], perfil: null, archivo_nombre: null, creado_por: 'x',
    creado_el: '2026-12-11T10:00:00.000Z', actualizado_el: '2026-12-11T10:00:00.000Z', publicado_el: null,
  }
})

describe('BR1b · estados con la lib real', () => {
  it('el slug se genera al publicar y NO cambia al archivar y volver a publicar', async () => {
    const publicado = await cambiarEstado(4, 'publicado')
    expect(publicado).toMatchObject({ estado: 'publicado' })
    const slug = (publicado as { slug: string }).slug
    expect(slug).toMatch(/^[a-z][a-z0-9]{6}$/)
    expect(await cambiarEstado(4, 'archivado')).toMatchObject({ estado: 'archivado', slug })
    expect(await cambiarEstado(4, 'publicado')).toMatchObject({ estado: 'publicado', slug })
  })

  it('no vuelve a borrador y no se queda en el mismo estado', async () => {
    await cambiarEstado(4, 'publicado')
    expect(await cambiarEstado(4, 'borrador')).toBe('transicion')
    expect(await cambiarEstado(4, 'publicado')).toBe('transicion')
  })

  it('con un actualizadoEl que ya no es el de la base, es conflicto y no cambia nada', async () => {
    expect(await cambiarEstado(4, 'publicado', '2026-12-11T09:59:59.000Z')).toBe('conflicto')
    expect(fila.actual?.estado).toBe('borrador')
    expect(await cambiarEstado(4, 'publicado', '2026-12-11T10:00:00.000Z')).toMatchObject({ estado: 'publicado' })
  })
})

describe('BR1b · ids numéricos', () => {
  it('uno que no entra en int4 (o con muchísimos dígitos) es «no existe» y ni se consulta', async () => {
    for (const clave of ['2147483648', '99999999999', '0', '123456789012345678901234567890']) {
      expect(await obtenerPrograma(clave), clave).toBeNull()
    }
    expect(sqlMock).not.toHaveBeenCalled()
  })
  it('uno válido sí consulta', async () => {
    expect(await obtenerPrograma('4')).toMatchObject({ id: 4 })
  })
})
