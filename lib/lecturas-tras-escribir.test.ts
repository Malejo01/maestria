// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchCompartido, olvidarLectura, olvidarLecturas } from './pedir-json'
import { instalarAvisoDeSesionVencida, olvidarLaInstalacion } from './sesion-vencida'

/**
 * LS64 · Una escritura (POST, PATCH, PUT o DELETE a /api/… del mismo origen, con `fetch` directo) vacía las lecturas
 * en vuelo: la relectura que viene después no se une a una lectura de ANTES de la escritura, y las partes que ya se
 * habían unido a esa lectura vieja la piden de nuevo en vez de quedarse con ella. Datos ficticios.
 */
const original = window.fetch
const origen = () => window.location.origin
const json = (cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: 200 })

let lecturas: { url: string; soltar: (c: unknown) => void }[]
let escrituras: string[]

function instalar(opciones: { fallaLaEscritura?: boolean } = {}) {
  lecturas = []
  escrituras = []
  window.fetch = vi.fn(async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url
    const metodo = (init?.method ?? (entrada instanceof Request ? entrada.method : 'GET')).toUpperCase()
    if (metodo !== 'GET') {
      escrituras.push(`${metodo} ${url}`)
      if (opciones.fallaLaEscritura) throw new Error('sin red')
      return json({ ok: true })
    }
    // Cada lectura queda colgada hasta que el test la suelte.
    return new Promise<Response>((resolver) => lecturas.push({ url, soltar: (c) => resolver(json(c)) }))
  }) as unknown as typeof fetch
  olvidarLaInstalacion()
  instalarAvisoDeSesionVencida()
}

beforeEach(() => olvidarLecturas())
afterEach(() => {
  window.fetch = original
})

describe('LS64 · el fetch directo que escribe vacía las lecturas en vuelo', () => {
  it('POST a /api/…: la relectura de después NO se une a la que salió antes, y la que ya estaba unida recibe lo nuevo', async () => {
    instalar()
    const vieja = fetchCompartido('/api/teacher/alumnos') // sale antes de la escritura
    const unidaALaVieja = fetchCompartido('/api/teacher/alumnos') // se une a ella
    expect(lecturas).toHaveLength(1)

    await fetch('/api/teacher/alumnos', { method: 'POST' }) // escritura con fetch directo
    const nueva = fetchCompartido('/api/teacher/alumnos') // relectura tras la escritura
    expect(lecturas, 'la relectura hizo su propio pedido').toHaveLength(2)

    lecturas[0].soltar({ lista: 'de antes' })
    lecturas[1].soltar({ lista: 'de después' })
    // Las que estaban unidas a la vieja no se quedan con «de antes»: la piden de nuevo (y se unen a la nueva).
    expect(await (await nueva).json()).toEqual({ lista: 'de después' })
    expect(await (await vieja).json()).toEqual({ lista: 'de después' })
    expect(await (await unidaALaVieja).json()).toEqual({ lista: 'de después' })
  })

  it('PATCH y DELETE también vacían; un GET no', async () => {
    for (const metodo of ['PATCH', 'PUT', 'DELETE']) {
      olvidarLecturas()
      instalar()
      void fetchCompartido('/api/x')
      await fetch('/api/x', { method: metodo })
      void fetchCompartido('/api/x')
      expect(lecturas, metodo).toHaveLength(2)
    }
    olvidarLecturas()
    instalar()
    void fetchCompartido('/api/x')
    void fetch('/api/y') // un GET suelto (queda colgado a propósito)
    void fetchCompartido('/api/x')
    expect(lecturas.filter((l) => l.url === '/api/x'), 'GET no vacía').toHaveLength(1)
  })

  it('si la escritura falla, igual vacía (la lectura de antes no vale) y el error le llega a quien escribió', async () => {
    instalar({ fallaLaEscritura: true })
    void fetchCompartido('/api/x')
    await expect(fetch('/api/x', { method: 'POST' })).rejects.toThrow('sin red')
    void fetchCompartido('/api/x')
    expect(lecturas).toHaveLength(2)
  })

  it('una escritura a OTRO origen, un POST a /api/auth/… y una escritura fuera de /api/ no vacían', async () => {
    instalar()
    void fetchCompartido('/api/x')
    await fetch('https://sentry.example.test/api/envelope', { method: 'POST' })
    await fetch(`${origen()}/api/auth/session`, { method: 'POST' })
    await fetch(`${origen()}/pixel`, { method: 'POST' })
    await fetch('https://otro.example.test/api/x', { method: 'DELETE' })
    void fetchCompartido('/api/x')
    expect(lecturas, 'siguen compartiendo la misma lectura').toHaveLength(1)
  })

  it('un error en el vaciado nunca rompe el fetch', async () => {
    instalar()
    const { registrarAlEscribir } = await import('./sesion-vencida')
    registrarAlEscribir(() => {
      throw new Error('falla el callback')
    })
    const res = await fetch('/api/x', { method: 'POST' })
    expect(res.status).toBe(200)
    registrarAlEscribir(null)
  })

  it('olvidarLectura también hace que los ya unidos pidan de nuevo', async () => {
    instalar()
    const unido = fetchCompartido('/api/y')
    olvidarLectura('/api/y')
    lecturas[0].soltar({ v: 'viejo' })
    await vi.waitFor(() => expect(lecturas).toHaveLength(2))
    lecturas[1].soltar({ v: 'nuevo' })
    expect(await (await unido).json()).toEqual({ v: 'nuevo' })
  })
})
