import { describe, expect, it } from 'vitest'
import { IDS_PROTEGIDOS, PREFIJOS_DE_ID, PREFIJOS_DE_NOMBRE, exigirStaging, limpiar, opcionesDe, pasosDeLimpieza } from './limpiar-staging'

function baseSimulada(n = 2) {
  const llamadas: { texto: string; parametros: unknown[] }[] = []
  const ejecutar = async (texto: string, parametros: unknown[]) => {
    llamadas.push({ texto, parametros })
    return texto.startsWith('SELECT') ? [{ n }] : []
  }
  return { llamadas, ejecutar }
}

describe('limpiar-staging (AQ6)', () => {
  it('se niega sin --env=staging (y con otro entorno)', () => {
    expect(() => exigirStaging(['--borrar'])).toThrow(/--env=staging/)
    expect(() => exigirStaging([])).toThrow()
    expect(() => exigirStaging(['--env=production'])).toThrow()
    expect(() => exigirStaging(['--env=staging'])).not.toThrow()
  })

  it('por defecto es seco: sólo cuenta, no arma ningún DELETE', async () => {
    expect(opcionesDe(['--env=staging']).borrar).toBe(false)
    const { llamadas, ejecutar } = baseSimulada()
    const r = await limpiar(ejecutar, false)
    expect(llamadas.every((l) => l.texto.startsWith('SELECT count'))).toBe(true)
    expect(r.every((x) => x.cantidad === 2)).toBe(true)
  })

  it('con --borrar arma DELETE sólo con los prefijos conocidos y protege al seed base', async () => {
    expect(opcionesDe(['--env=staging', '--borrar']).borrar).toBe(true)
    const { llamadas, ejecutar } = baseSimulada()
    await limpiar(ejecutar, true)
    const borrados = llamadas.filter((l) => l.texto.startsWith('DELETE'))
    expect(borrados).toHaveLength(pasosDeLimpieza().length)
    for (const b of borrados) {
      expect(b.texto).toMatch(/WHERE .*LIKE ANY\(\$1\)/)
      // Nunca un DELETE sin condición ni con un patrón suelto.
      for (const lista of b.parametros as string[][]) for (const p of lista) expect(p).not.toBe('%')
    }
    const usuarios = borrados.find((b) => b.texto.includes('FROM users'))!
    expect(usuarios.texto).toContain('NOT (id LIKE ANY($3))')
    expect(usuarios.parametros[0]).toEqual(PREFIJOS_DE_ID.map((p) => `${p}%`))
    expect(usuarios.parametros[2]).toEqual([...IDS_PROTEGIDOS])
    expect(usuarios.parametros[1]).toEqual(PREFIJOS_DE_NOMBRE.map((p) => `${p}%`))
  })

  it('ningún prefijo de prueba pisa un id del seed base', () => {
    for (const p of PREFIJOS_DE_ID) for (const protegido of ['stg-user-0008', 'stg-demo-sofia', 'stg-v2-ejemplo']) expect(protegido.startsWith(p)).toBe(false)
  })

  it('sin nada para borrar no ejecuta DELETE, y un paso que falla no frena a los demás', async () => {
    const vacia = baseSimulada(0)
    await limpiar(vacia.ejecutar, true)
    expect(vacia.llamadas.some((l) => l.texto.startsWith('DELETE'))).toBe(false)
    let primera = true
    const r = await limpiar(async (texto) => {
      if (primera) { primera = false; throw new Error('no existe la tabla') }
      return texto.startsWith('SELECT') ? [{ n: 1 }] : []
    }, false)
    expect(r[0].error).toContain('no existe')
    expect(r.slice(1).every((x) => x.cantidad === 1)).toBe(true)
  })
})
