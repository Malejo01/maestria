// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { errorParaMostrar, esRespuestaDeSesionVencida, EVENTO_SESION_VENCIDA, instalarAvisoDeSesionVencida, olvidarLaInstalacion } from './sesion-vencida'
import { ERRORES, SESION_VENCIDA } from './textos'

describe('BK6 · errorParaMostrar', () => {
  it('con «sesión vencida» no hay texto: ya lo muestra la franja', () => {
    expect(errorParaMostrar({ error: 'Tu sesión venció', codigo: 'sesion_vencida' })).toBeNull()
    expect(errorParaMostrar({ error: 'Tu sesión venció', codigo: 'sesion_vencida' }, 'No se pudo')).toBeNull()
  })
  it('con cualquier otro error, el texto', () => {
    expect(errorParaMostrar({ error: 'No se pudo guardar' })).toBe('No se pudo guardar')
    expect(errorParaMostrar({ error: 'x', codigo: 'otro' })).toBe('x')
  })
  it('un error vacío usa el texto por defecto', () => {
    expect(errorParaMostrar({ error: '' }, 'Falló')).toBe('Falló')
    expect(errorParaMostrar({ error: '' })).toBeNull()
  })
})

const json = (cuerpo: unknown, status: number) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

describe('BK6 · esRespuestaDeSesionVencida', () => {
  it('sólo el 401 con error sesion_vencida, y deja el body leíble', async () => {
    const r = json({ error: 'sesion_vencida' }, 401)
    expect(await esRespuestaDeSesionVencida(r)).toBe(true)
    expect(await r.json()).toEqual({ error: 'sesion_vencida' })
    expect(await esRespuestaDeSesionVencida(json({ error: 'sesion_vencida' }, 403))).toBe(false)
    expect(await esRespuestaDeSesionVencida(json({ error: 'otra cosa' }, 401))).toBe(false)
    expect(await esRespuestaDeSesionVencida(new Response('no json', { status: 401 }))).toBe(false)
  })
})

describe('BK6 · el fetch suelto también avisa', () => {
  const original = window.fetch
  let avisos = 0
  const contar = () => void (avisos += 1)
  beforeEach(() => {
    avisos = 0
    olvidarLaInstalacion()
    window.addEventListener(EVENTO_SESION_VENCIDA, contar)
  })
  afterEach(() => {
    window.removeEventListener(EVENTO_SESION_VENCIDA, contar)
    window.fetch = original
  })
  const conRespuesta = (res: () => Response) => {
    window.fetch = vi.fn(async () => res()) as unknown as typeof fetch
    instalarAvisoDeSesionVencida()
  }

  it('un 401 sesion_vencida de /api/... dispara el aviso y devuelve el mismo status, con un texto para personas y el código estable (LS479)', async () => {
    conRespuesta(() => json({ error: 'sesion_vencida' }, 401))
    const res = await fetch('/api/teacher/quizzes', { method: 'POST' })
    expect(avisos).toBe(1)
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: SESION_VENCIDA.sinGuardar, codigo: 'sesion_vencida' })
  })

  it('en una LECTURA el texto es el neutro (no hay nada escrito que seguir en pantalla), y no queda content-encoding (LS479b)', async () => {
    conRespuesta(() => new Response(JSON.stringify({ error: 'sesion_vencida' }), { status: 401, headers: { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip' } }))
    const res = await fetch('/api/teacher/quizzes')
    expect(await res.json()).toEqual({ error: SESION_VENCIDA.titulo, codigo: 'sesion_vencida' })
    expect(res.headers.get('content-encoding')).toBeNull()
  })

  it('no avisa con otros errores, con respuestas buenas ni fuera de /api/', async () => {
    conRespuesta(() => json({ error: 'No autorizado' }, 401))
    await fetch('/api/x')
    expect(avisos).toBe(0)
    olvidarLaInstalacion()
    conRespuesta(() => json({ ok: true }, 200))
    await fetch('/api/x')
    olvidarLaInstalacion()
    conRespuesta(() => json({ error: 'sesion_vencida' }, 401))
    await fetch('/otra/ruta')
    await fetch('/api/auth/session')
    expect(avisos).toBe(0)
  })

  it('se instala una sola vez', async () => {
    conRespuesta(() => json({ error: 'sesion_vencida' }, 401))
    instalarAvisoDeSesionVencida()
    instalarAvisoDeSesionVencida()
    await fetch('/api/x')
    expect(avisos).toBe(1)
  })

  it('/api/authx no es de NextAuth (sí avisa); /api/auth y /api/auth/... no', async () => {
    conRespuesta(() => json({ error: 'sesion_vencida' }, 401))
    await fetch('/api/auth')
    await fetch('/api/auth/session')
    expect(avisos).toBe(0)
    await fetch('/api/authx')
    expect(avisos).toBe(1)
  })

  it('compara el origen: una URL absoluta propia avisa, la de otro origen no, y una ruta relativa sin barra se resuelve', async () => {
    conRespuesta(() => json({ error: 'sesion_vencida' }, 401))
    await fetch('https://otro.example.com/api/x')
    expect(avisos).toBe(0)
    await fetch(`${window.location.origin}/api/x`)
    expect(avisos).toBe(1)
    await fetch(new Request(`${window.location.origin}/api/y`))
    expect(avisos).toBe(2)
  })

  it('instalar dos veces no apila envoltorios (un solo aviso por respuesta)', async () => {
    conRespuesta(() => json({ error: 'sesion_vencida' }, 401))
    const primero = window.fetch
    instalarAvisoDeSesionVencida()
    expect(window.fetch).toBe(primero)
    await fetch('/api/x')
    expect(avisos).toBe(1)
  })
})


describe('LS442 · el envoltorio de fetch le pone tope de tiempo a la propia API', () => {
  const original = window.fetch
  // Un pedido que nunca responde y que, como el de verdad, falla si se lo aborta.
  const colgado = () =>
    vi.fn((_u: unknown, init?: RequestInit) => new Promise<Response>((_ok, no) => init?.signal?.addEventListener('abort', () => no(init.signal!.reason))))
  beforeEach(() => {
    vi.useFakeTimers()
    olvidarLaInstalacion()
  })
  afterEach(() => {
    window.fetch = original
    vi.useRealTimers()
  })
  const instalar = (f: ReturnType<typeof colgado>) => {
    window.fetch = f as unknown as typeof fetch
    instalarAvisoDeSesionVencida()
  }

  it('un pedido común sin respuesta falla a los 20 s con «No pudimos conectarnos»', async () => {
    instalar(colgado())
    const pedido = fetch('/api/teacher/alumnos', { method: 'POST' })
    const resultado = pedido.then(() => 'respondió', (e: Error) => e.message)
    await vi.advanceTimersByTimeAsync(19_999)
    await expect(Promise.race([resultado, Promise.resolve('sigue')])).resolves.toBe('sigue')
    await vi.advanceTimersByTimeAsync(1)
    expect(await resultado).toBe(ERRORES.sinConexion)
  })

  it('lo que usa IA espera 130 s', async () => {
    instalar(colgado())
    const resultado = fetch('/api/generate-quiz', { method: 'POST' }).then(() => 'respondió', (e: Error) => e.message)
    await vi.advanceTimersByTimeAsync(129_000)
    await expect(Promise.race([resultado, Promise.resolve('sigue')])).resolves.toBe('sigue')
    await vi.advanceTimersByTimeAsync(1_000)
    expect(await resultado).toBe(ERRORES.sinConexion)
  })

  it('un pedido que responde a tiempo no se aborta después', async () => {
    let senal: AbortSignal | undefined
    instalar(
      vi.fn(async (_u: unknown, init?: RequestInit) => {
        senal = init?.signal ?? undefined
        return json({ ok: true }, 200)
      }),
    )
    await fetch('/api/user/profile')
    await vi.advanceTimersByTimeAsync(200_000)
    expect(senal?.aborted).toBe(false)
  })

  it('la señal de quien pidió sigue cancelando', async () => {
    instalar(colgado())
    const suya = new AbortController()
    const resultado = fetch('/api/user/profile', { signal: suya.signal }).then(() => 'respondió', (e: Error) => e.message)
    suya.abort(new Error('se fue de la pantalla'))
    expect(await resultado).toBe('se fue de la pantalla')
  })

  it('no toca lo que no es de /api/ ni /api/auth', async () => {
    const f = vi.fn(async (_u: unknown, _init?: RequestInit) => json({}, 200))
    instalar(f)
    await fetch('https://otro.example/x')
    await fetch('/api/auth/session')
    await fetch('/sw.js')
    for (const llamada of f.mock.calls) expect(llamada[1]?.signal).toBeUndefined()
  })
})
