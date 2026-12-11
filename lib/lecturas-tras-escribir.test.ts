// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchCompartido, olvidarLectura, olvidarLecturas } from './pedir-json'
import { instalarAvisoDeSesionVencida, olvidarLaInstalacion, registrarAlEscribir } from './sesion-vencida'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'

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

let intentosDeLectura = 0

function instalar(opciones: { fallaLaEscritura?: boolean; rechazaLaLectura?: boolean } = {}) {
  lecturas = []
  intentosDeLectura = 0
  escrituras = []
  window.fetch = vi.fn(async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url
    const metodo = (init?.method ?? (entrada instanceof Request ? entrada.method : 'GET')).toUpperCase()
    if (metodo !== 'GET') {
      escrituras.push(`${metodo} ${url}`)
      if (opciones.fallaLaEscritura) throw new Error('sin red')
      return json({ ok: true })
    }
    intentosDeLectura++
    if (opciones.rechazaLaLectura) throw new Error('sin red')
    // Cada lectura queda colgada hasta que el test la suelte.
    return new Promise<Response>((resolver) => lecturas.push({ url, soltar: (c) => resolver(json(c)) }))
  }) as unknown as typeof fetch
  const mock = window.fetch
  olvidarLaInstalacion() // no-op: lo que importa es que el mock NUEVO de cada test quede envuelto (no la marca de un test anterior)
  instalarAvisoDeSesionVencida()
  expect(window.fetch, 'el fetch de este test quedó envuelto').not.toBe(mock)
  expect((window.fetch as unknown as Record<string, unknown>).__sesionVencida).toBe(true)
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
    const previo = registrarAlEscribir(() => {
      throw new Error('falla el callback')
    })
    try {
      const res = await fetch('/api/x', { method: 'POST' })
      expect(res.status).toBe(200)
    } finally {
      registrarAlEscribir(previo) // se restaura el de pedir-json (gana el último que se registra)
    }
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

  it('cada llamador reintenta UNA sola vez: si la lectura nueva también se invalida, entrega lo que llegue y no encadena otro pedido', async () => {
    instalar()
    const llamador = fetchCompartido('/api/z')
    olvidarLectura('/api/z') // la vieja queda invalidada
    lecturas[0].soltar({ v: 'vieja' })
    await vi.waitFor(() => expect(lecturas).toHaveLength(2)) // el reintento
    olvidarLectura('/api/z') // otra escritura invalida también al reintento
    lecturas[1].soltar({ v: 'reintento' })
    expect(await (await llamador).json()).toEqual({ v: 'reintento' })
    await vaciarPromesas()
    expect(lecturas, 'no se encadenó un tercer pedido').toHaveLength(2)
  })

  it('con una escritura durante la lectura original y otra durante la relectura: exactamente 2 lecturas y llega la segunda respuesta', async () => {
    instalar()
    const llamador = fetchCompartido('/api/w')
    await fetch('/api/w', { method: 'POST' }) // escritura durante la lectura original
    lecturas[0].soltar({ v: 'primera' }) // la original vuelve invalidada: reintento
    await vi.waitFor(() => expect(lecturas).toHaveLength(2))
    await fetch('/api/w', { method: 'POST' }) // otra escritura durante la relectura
    lecturas[1].soltar({ v: 'segunda' })
    expect(await (await llamador).json()).toEqual({ v: 'segunda' })
    await vaciarPromesas()
    expect(lecturas.filter((l) => l.url === '/api/w'), 'ni un pedido más').toHaveLength(2)
  })

  it('una lectura rechazada se propaga y no se reintenta', async () => {
    instalar({ rechazaLaLectura: true })
    await expect(fetchCompartido('/api/r')).rejects.toThrow('sin red')
    expect(intentosDeLectura).toBe(1)
  })

  it('las entradas Request y URL (no solo string) también vacían', async () => {
    for (const hacerEscritura of [
      () => fetch(new Request(`${origen()}/api/q`, { method: 'DELETE' })),
      () => fetch(new URL(`${origen()}/api/q`), { method: 'PATCH' }),
    ]) {
      olvidarLecturas()
      instalar()
      void fetchCompartido('/api/q')
      await hacerEscritura()
      void fetchCompartido('/api/q')
      expect(lecturas.filter((l) => l.url === '/api/q')).toHaveLength(2)
    }
  })
})
