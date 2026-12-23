import { beforeEach, describe, expect, it, vi } from 'vitest'

/** CQ1 (D2) · POST /api/autodidacta/[id]/uso: el cobro del diagnóstico, del servidor e idempotente. Base simulada; datos ficticios. */
const m = vi.hoisted(() => ({
  viewer: { id: 'cuenta-1', isGuest: false } as { id: string; isGuest: boolean } | null,
  portal: null as unknown,
  /** Las claves de las filas de `autodidacta_usos` (la transacción simula el NOT EXISTS). */
  usos: [] as string[],
  transacciones: [] as { texto: string }[][],
  escrituras: 0,
  ajena: false,
  captura: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => m.viewer }))
vi.mock('@/lib/portal-materia-server', () => ({
  viewerParaMateriaDe: async (v: { isGuest: boolean } | null) => (v && (!v.isGuest || m.portal) ? { viewer: v, portal: m.portal } : null),
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.captura }))
vi.mock('@/lib/db', () => ({
  sql: Object.assign(
    (strings: TemplateStringsArray, ...valores: unknown[]) => {
      const texto = strings.join('?')
      const ejecutar = () => {
        if (/INSERT|UPDATE|DELETE/.test(texto)) m.escrituras++
        return texto.includes('FROM teacher_programs') ? (m.ajena ? [] : [{ id: 7 }]) : []
      }
      return { texto, valores, then: (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) => Promise.resolve().then(ejecutar).then(ok, ko) }
    },
    {
      transaction: async (consultas: { texto: string; valores: unknown[] }[]) => {
        m.transacciones.push(consultas)
        // La transacción corre entera sin cortarse con otra (el candado): se resuelve en una sola vuelta.
        return consultas.map((c) => {
          if (!c.texto.includes('INSERT INTO autodidacta_usos')) return []
          m.escrituras++
          const clave = c.valores.join('|')
          if (m.usos.includes(clave)) return []
          m.usos.push(clave)
          return [{ id: m.usos.length }]
        })
      },
    },
  ),
}))

import { POST } from './route'
import { firmarCobro } from '@/lib/cobro-del-diagnostico-server'

const pedir = (cuerpo: unknown, id = '7') =>
  POST(new Request('http://localhost/x', { method: 'POST', body: JSON.stringify(cuerpo) }), { params: Promise.resolve({ id }) })

beforeEach(() => {
  m.viewer = { id: 'cuenta-1', isGuest: false }
  m.portal = null
  m.usos.length = 0
  m.transacciones.length = 0
  m.escrituras = 0
  m.ajena = false
  m.captura.mockClear()
})

describe('CQ1 · /uso cobra el diagnóstico una vez', () => {
  it('con un cobro válido cobra 1 y lo dice', async () => {
    const res = await pedir(await firmarCobro('cuenta-1', 7))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, cobrado: true })
    expect(m.usos).toHaveLength(1)
  })

  it('el candado y el INSERT condicionado van en la misma transacción', async () => {
    await pedir(await firmarCobro('cuenta-1', 7))
    expect(m.transacciones).toHaveLength(1)
    const [lock, insert] = m.transacciones[0]
    expect(lock.texto).toContain('pg_advisory_xact_lock')
    expect(insert.texto).toContain('NOT EXISTS')
  })

  it('doble pestaña: 2 pedidos en paralelo con el mismo cobro dejan 1 fila', async () => {
    const cobro = await firmarCobro('cuenta-1', 7)
    const [a, b] = await Promise.all([pedir(cobro), pedir(cobro)])
    expect([a.status, b.status]).toEqual([200, 200])
    expect(m.usos).toHaveLength(1)
    const cuerpos = [await a.json(), await b.json()]
    expect(cuerpos.filter((c) => c.cobrado)).toHaveLength(1)
  })

  it('doble cobro: el mismo cobro una y otra vez sigue en 1 fila', async () => {
    const cobro = await firmarCobro('cuenta-1', 7)
    for (let i = 0; i < 4; i++) expect((await pedir(cobro)).status).toBe(200)
    expect(m.usos).toHaveLength(1)
  })

  it('dos diagnósticos distintos (otra hora firmada) cobran cada uno su fila', async () => {
    await pedir(await firmarCobro('cuenta-1', 7, Date.now() - 5000))
    await pedir(await firmarCobro('cuenta-1', 7, Date.now()))
    expect(m.usos).toHaveLength(2)
  })

  it('no se esquiva ni se falsifica: de otro usuario, de otra materia, alterado, vencido, del futuro o sin firma dan 400 sin escribir', async () => {
    const mio = await firmarCobro('cuenta-1', 7)
    const malos: unknown[] = [
      await firmarCobro('cuenta-2', 7),
      await firmarCobro('cuenta-1', 8),
      { ...mio, firma: mio.firma.slice(0, -1) + (mio.firma.endsWith('A') ? 'B' : 'A') },
      { emitidoEn: mio.emitidoEn + 1, firma: mio.firma },
      await firmarCobro('cuenta-1', 7, Date.now() - 9 * 24 * 3600_000),
      await firmarCobro('cuenta-1', 7, Date.now() + 10 * 60_000),
      { emitidoEn: mio.emitidoEn },
      { firma: mio.firma },
      null,
      'cobro',
    ]
    for (const malo of malos) expect((await pedir(malo)).status).toBe(400)
    expect(m.escrituras).toBe(0)
    expect(m.transacciones).toHaveLength(0)
  })

  it('el monto no se decide en el navegador: campos de más en el cuerpo no cambian nada', async () => {
    const cobro = await firmarCobro('cuenta-1', 7)
    await pedir({ ...cobro, cantidad: 0, tipo: 'practica', monto: -5 })
    expect(m.usos).toHaveLength(1)
    expect(m.transacciones[0][1].texto).toContain("'diagnostico'")
    expect(m.usos[0]).not.toContain('practica')
  })

  it('una materia ajena: 404 y ninguna escritura', async () => {
    m.ajena = true
    expect((await pedir(await firmarCobro('cuenta-1', 7))).status).toBe(404)
    expect(m.escrituras).toBe(0)
    expect(m.transacciones).toHaveLength(0)
  })

  it('sin sesión: 401; un invitado sin su materia del portal: 401', async () => {
    m.viewer = null
    expect((await pedir(await firmarCobro('cuenta-1', 7))).status).toBe(401)
    m.viewer = { id: 'guest-1', isGuest: true }
    expect((await pedir(await firmarCobro('guest-1', 7))).status).toBe(401)
    expect(m.escrituras).toBe(0)
  })

  it('el invitado con su materia del portal cobra como cualquiera', async () => {
    m.viewer = { id: 'guest-1', isGuest: true }
    m.portal = { slug: 'demo', nombre: 'Instituto Demo' }
    expect((await pedir(await firmarCobro('guest-1', 7))).status).toBe(200)
    expect(m.usos).toHaveLength(1)
  })

  it('un id raro da 400 sin escribir', async () => {
    expect((await pedir(await firmarCobro('cuenta-1', 7), '0')).status).toBe(400)
    expect((await pedir(await firmarCobro('cuenta-1', 7), 'abc')).status).toBe(400)
    expect(m.escrituras).toBe(0)
  })

  it('si la base falla da 500 (el cliente reintenta con la respuesta siguiente) y se captura', async () => {
    const cobro = await firmarCobro('cuenta-1', 7)
    m.usos.push = () => {
      throw new Error('base caída')
    }
    expect((await pedir(cobro)).status).toBe(500)
    expect(m.captura).toHaveBeenCalledTimes(1)
  })
})
