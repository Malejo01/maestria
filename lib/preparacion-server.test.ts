import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, llamadas, estado } = vi.hoisted(() => {
  const llamadas: string[] = []
  const estado = { con051: false, falla: false }
  const sqlMock = vi.fn(async (strings: TemplateStringsArray) => {
    const texto = strings.join('?')
    llamadas.push(texto)
    if (texto.includes('information_schema.columns')) {
      if (estado.falla) throw Object.assign(new Error('conexión caída'), { code: '08006' })
      return estado.con051 ? [{ x: 1 }] : []
    }
    return []
  })
  return { sqlMock, llamadas, estado }
})
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { olvidarLa051, tieneLa051 } from './preparacion-server'

const consultasDeColumnas = () => llamadas.filter((l) => l.includes('information_schema.columns'))

beforeEach(() => {
  llamadas.length = 0
  estado.con051 = false
  estado.falla = false
  olvidarLa051()
})

describe('tieneLa051 (AE1)', () => {
  it('sin la columna: false; con ella: true', async () => {
    expect(await tieneLa051()).toBe(false)
    estado.con051 = true
    expect(await tieneLa051()).toBe(true)
  })

  it('filtra por el esquema actual', async () => {
    await tieneLa051()
    expect(consultasDeColumnas()[0]).toContain('current_schema()')
  })

  it('recuerda solo el sí: un no se vuelve a preguntar', async () => {
    await tieneLa051()
    await tieneLa051()
    expect(consultasDeColumnas()).toHaveLength(2)
    estado.con051 = true
    await tieneLa051()
    await tieneLa051()
    expect(consultasDeColumnas()).toHaveLength(3)
  })

  it('si la consulta falla, el error se propaga (no devuelve false)', async () => {
    estado.falla = true
    await expect(tieneLa051()).rejects.toThrow('conexión caída')
  })

  it('un fallo no se cachea: la vez siguiente vuelve a preguntar y responde bien', async () => {
    estado.falla = true
    await expect(tieneLa051()).rejects.toThrow()
    estado.falla = false
    estado.con051 = true
    expect(await tieneLa051()).toBe(true)
  })
})
