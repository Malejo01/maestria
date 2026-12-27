import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { claveDelEnvio, enviarResultado, envioRecordado, MAX_ENVIOS_RECORDADOS, olvidarEnvios } from './envio-autodidacta'

/** La «url» dice qué contesta el servidor: un estado HTTP, o `red` si se corta. */
const red = vi.fn(async (url: string, _pedido?: RequestInit) => {
  if (url === 'red') throw new TypeError('Failed to fetch')
  return new Response('{}', { status: Number(url) })
})
const mandar = (clave: string | null, contesta = '200') => enviarResultado(clave, contesta, { method: 'POST' })

beforeEach(() => {
  olvidarEnvios()
  red.mockClear()
  vi.stubGlobal('fetch', red)
})
afterEach(() => vi.unstubAllGlobals())

describe('EQC1.2 · la clave del envío', () => {
  it('es distinta por materia, tipo e inicio', () => {
    const base = claveDelEnvio({ programId: 7, tipo: 'practica' }, '2026-12-26T10:00:00.000Z')
    expect(claveDelEnvio({ programId: 7, tipo: 'practica' }, '2026-12-26T10:00:00.000Z')).toBe(base)
    expect(claveDelEnvio({ programId: 8, tipo: 'practica' }, '2026-12-26T10:00:00.000Z')).not.toBe(base)
    expect(claveDelEnvio({ programId: 7, tipo: 'simulacro' }, '2026-12-26T10:00:00.000Z')).not.toBe(base)
    expect(claveDelEnvio({ programId: 7, tipo: 'practica' }, '2026-12-26T10:00:00.001Z')).not.toBe(base)
  })

  it('sin inicio no hay clave: no se puede saber si es el mismo cuestionario', () => {
    expect(claveDelEnvio({ programId: 7, tipo: 'practica' }, null)).toBeNull()
  })
})

describe('EQC1.2 · el envío recordado', () => {
  it('pasa de enviando a guardado y queda recordado', async () => {
    const envio = mandar('a')
    expect(envio.estado).toBe('enviando')
    expect(envioRecordado('a')).toBe(envio)
    await envio.promesa
    expect(envio.estado).toBe('guardado')
  })

  it('un 500 o un corte de red quedan como fallo; un 400 es definitivo', async () => {
    const a = mandar('a', '500')
    const b = mandar('b', 'red')
    const c = mandar('c', '400')
    await Promise.all([a.promesa, b.promesa, c.promesa])
    expect([a.estado, b.estado, c.estado]).toEqual(['fallo', 'fallo', 'fallo_definitivo'])
  })

  it('volver a mandar reemplaza al recordado', async () => {
    await mandar('a', '500').promesa
    const segundo = mandar('a')
    expect(envioRecordado('a')).toBe(segundo)
  })

  it('sin clave manda igual y no recuerda nada', async () => {
    await mandar(null).promesa
    expect(red).toHaveBeenCalledTimes(1)
    expect(envioRecordado(null)).toBeUndefined()
  })

  it('no crece sin fin: se olvida el más viejo', () => {
    for (let i = 0; i <= MAX_ENVIOS_RECORDADOS; i += 1) mandar(`k${i}`)
    expect(envioRecordado('k0')).toBeUndefined()
    expect(envioRecordado('k1')).toBeDefined()
    expect(envioRecordado(`k${MAX_ENVIOS_RECORDADOS}`)).toBeDefined()
  })
})
