/**
 * EQB7.2 · La ficha inicial con menos viajes a la base: las comprobaciones de migración se recuerdan (solo el sí)
 * y las lecturas independientes salen juntas. El resultado es el mismo.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ consultas: [] as string[], falta: false, falla: false }))
vi.mock('@/lib/db', () => ({
  sql: (strings: TemplateStringsArray) => {
    m.consultas.push(strings.join('?'))
    if (m.falla) return Promise.reject(Object.assign(new Error('red'), { code: 'ECONNRESET' }))
    if (m.falta) return Promise.reject(Object.assign(new Error('no existe'), { code: '42P01' }))
    return Promise.resolve([])
  },
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { diagnosticoDisponible } from './diagnostico-server'
import { destinatarioDisponible } from './destinatario-server'
import { olvidarTodoLoRecordado, recordarElSi } from './valvula-de-migracion'

beforeEach(() => {
  m.consultas = []
  m.falta = false
  m.falla = false
})

describe('comprobaciones de migración en caché (solo el sí)', () => {
  it('la ficha repite las comprobaciones: antes 4 consultas por lectura, ahora 4 la primera vez y 0 después', async () => {
    for (let i = 0; i < 3; i++) {
      expect(await diagnosticoDisponible()).toBe(true)
      expect(await destinatarioDisponible()).toBe(true)
    }
    expect(m.consultas).toHaveLength(4) // antes: 12 en tres lecturas
  })

  it('si la migración falta, no se recuerda: se vuelve a mirar cada vez', async () => {
    m.falta = true
    expect(await diagnosticoDisponible()).toBe(false)
    expect(await diagnosticoDisponible()).toBe(false)
    expect(await destinatarioDisponible()).toBe(false)
    expect(await destinatarioDisponible()).toBe(false)
    expect(m.consultas).toHaveLength(4)
    m.falta = false
    expect(await diagnosticoDisponible()).toBe(true) // al aplicarla se nota sin reiniciar
  })

  it('un error de la base sube y no se recuerda', async () => {
    m.falla = true
    await expect(diagnosticoDisponible()).rejects.toThrow('red')
    m.falla = false
    expect(await diagnosticoDisponible()).toBe(true)
  })

  it('olvidar vacía la caché', async () => {
    await destinatarioDisponible()
    olvidarTodoLoRecordado()
    await destinatarioDisponible()
    expect(m.consultas).toHaveLength(4)
  })

  it('recordarElSi no recuerda el no', async () => {
    const leer = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true)
    const hay = recordarElSi(leer)
    expect(await hay()).toBe(false)
    expect(await hay()).toBe(true)
    expect(await hay()).toBe(true)
    expect(leer).toHaveBeenCalledTimes(2)
  })

  it('dos llamadas simultáneas comparten una sola consulta, y un rechazo no queda guardado', async () => {
    let soltar!: (v: boolean) => void
    const leer = vi.fn().mockReturnValueOnce(new Promise<boolean>((r) => (soltar = r)))
    const hay = recordarElSi(leer)
    const a = hay()
    const b = hay()
    soltar(true)
    expect(await Promise.all([a, b])).toEqual([true, true])
    expect(leer).toHaveBeenCalledTimes(1)

    const falla = vi.fn().mockRejectedValueOnce(new Error('red')).mockResolvedValue(false)
    const otra = recordarElSi(falla)
    await expect(otra()).rejects.toThrow('red')
    expect(await otra()).toBe(false)
    expect(falla).toHaveBeenCalledTimes(2)
  })
})
