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
    if (t.trim().startsWith('SELECT id, slug, nombre') && t.includes('FROM programas_compartidos WHERE id')) {
      return f && f.id === v[0] ? [{ ...f, version: f.actualizado_el }] : []
    }
    if (t.includes('SET nombre =')) {
      // nombre, carrera, anio, nivel, temario, id, esperado, esperado — compara TEXTO contra TEXTO, como la consulta real.
      const [nombre, , , , , id, esperado] = v as [string, string, number | null, string, string, number, string | null]
      if (!f || f.id !== id || (esperado !== null && esperado !== f.actualizado_el)) return []
      f.nombre = nombre
      f.actualizado_el = '2026-12-11 10:05:00.654321+00:00'
      return [{ id }]
    }
    if (t.includes('SELECT 1 FROM programas_compartidos')) return f ? [{ '?column?': 1 }] : []
    if (t.includes('SET estado =')) {
      // hasta, hasta, slug, hasta, ...(el perfil de DA1, con más parámetros), id, desde: id y estado de origen son los dos últimos.
      const [hasta, , slugNuevo] = v as [string, string, string]
      const [id, desde] = v.slice(-2) as [number, string]
      if (!f || f.id !== id || f.estado !== desde) return []
      f.estado = hasta
      if (hasta === 'publicado') f.slug = f.slug ?? slugNuevo
      f.actualizado_el = '2026-12-11 10:01:00.000007+00:00'
      return [{ ...f, version: f.actualizado_el }]
    }
    throw new Error(`consulta inesperada: ${t}`)
  })
  return { fila, sqlMock }
})
vi.mock('@/lib/db', () => ({ sql: sqlMock }))

import { actualizarPrograma, cambiarEstado, obtenerPrograma } from './programas-compartidos-server'

beforeEach(() => {
  sqlMock.mockClear()
  fila.actual = {
    id: 4, slug: null, nombre: 'Materia ficticia', carrera: '', anio: null, nivel: 'Superior', estado: 'borrador',
    temario: [{ id: 'u-1', name: 'U', topics: [{ id: 'u-1-t-1', name: 'T' }] }], perfil: null, archivo_nombre: null, creado_por: 'x',
    creado_el: '2026-12-11T10:00:00.000Z', actualizado_el: '2026-12-11 10:00:00.123456+00:00', publicado_el: null,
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
    expect(await cambiarEstado(4, 'publicado', '2026-12-11 09:59:59.000000+00:00')).toBe('conflicto')
    expect(fila.actual?.estado).toBe('borrador')
    expect(await cambiarEstado(4, 'publicado', '2026-12-11 10:00:00.123456+00:00')).toMatchObject({ estado: 'publicado' })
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

describe('BR1e · el falso conflicto (microsegundos contra milisegundos)', () => {
  const datos = { nombre: 'Otro nombre', carrera: '', anio: null, nivel: 'Superior' as const }

  it('la versión que se leyó vuelve tal cual y guarda: no hay conflicto en una página recién abierta', async () => {
    const leido = await obtenerPrograma('4')
    if (!leido || leido === 'sin_migracion') throw new Error('debería existir')
    // El texto de Postgres conserva los microsegundos; el ISO de JS no.
    expect(leido.version).toBe('2026-12-11 10:00:00.123456+00:00')
    expect(leido.actualizadoEl).toBe('2026-12-11T10:00:00.123Z')
    expect(await actualizarPrograma(4, datos, [], leido.version)).toBe('ok')
  })

  it('una marca con los milisegundos truncados ya no sirve como versión: es conflicto (no se adivina)', async () => {
    expect(await actualizarPrograma(4, datos, [], '2026-12-11T10:00:00.123Z')).toBe('conflicto')
  })

  it('si otra persona guardó antes, la versión vieja da conflicto y no pisa', async () => {
    const vieja = (await obtenerPrograma('4')) as { version: string }
    expect(await actualizarPrograma(4, datos, [], vieja.version)).toBe('ok')
    expect(await actualizarPrograma(4, { ...datos, nombre: 'Pisado' }, [], vieja.version)).toBe('conflicto')
    expect(fila.actual?.nombre).toBe('Otro nombre')
  })

  it('sin versión (llamada interna) guarda sin chequear', async () => {
    expect(await actualizarPrograma(4, datos, [])).toBe('ok')
  })
})
