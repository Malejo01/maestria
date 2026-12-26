// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ERRORES_API, PRACTICA_EXTRA as T } from '@/lib/textos'

vi.mock('@/lib/store', () => ({ useAppStore: (sel: (s: unknown) => unknown) => sel({ setActiveView: vi.fn(), startQuiz: vi.fn(), currentQuiz: { config: { duenio: 'guest_ana' } } }) }))
const avisos = vi.hoisted(() => vi.fn())
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: avisos }) }))

import { PracticaExtra } from './practica-extra'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('LS118 · PracticaExtra: el tope se anuncia en una región que ya estaba', () => {
  it('LS118a2 · si el tope viene en la primera lectura, la región ya existía (vacía, mientras carga) y el texto entra en el mismo nodo', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ disponible: false, restantes: 0, motivo: 'tope' }), { status: 200 })))
    render(<PracticaExtra asignacionId={5} />)
    // Primer render, todavía cargando: la región está, vacía, y no hay nada más a la vista.
    const region = document.querySelector('[data-anuncio]') as HTMLElement
    expect(region, 'la región existe desde el primer render').not.toBeNull()
    expect(region.getAttribute('role')).toBe('status')
    expect(region.textContent).toBe('')
    expect(screen.queryByRole('button')).toBeNull()
    await waitFor(() => expect(region.textContent).toBe(T.tope))
    expect(document.querySelector('[data-anuncio]')).toBe(region)
    expect(screen.queryByRole('button')).toBeNull()
  })


  it('la región viva existe antes del aviso y el texto entra en el mismo nodo', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) =>
        init?.method === 'POST'
          ? new Response(JSON.stringify({ error: T.tope }), { status: 429 })
          : new Response(JSON.stringify({ disponible: true, restantes: 1, motivo: null }), { status: 200 }),
      ),
    )
    render(<PracticaExtra asignacionId={5} />)
    const boton = await screen.findByRole('button', { name: T.boton })
    const region = document.querySelector('[data-anuncio]') as HTMLElement
    expect(region.getAttribute('role')).toBe('status')
    expect(region.textContent).toBe('')
    fireEvent.click(boton)
    await waitFor(() => expect(region.textContent).toBe(T.tope))
    expect(document.querySelector('[data-anuncio]')).toBe(region)
  })
})

describe('EQC6.2 · PracticaExtra desde la pantalla de otra persona', () => {
  it('manda de quién es la pantalla y muestra lo que dijo el servidor', async () => {
    const f = vi.fn(async (_url: string, init?: RequestInit) =>
      init?.method === 'POST'
        ? Response.json({ error: ERRORES_API.entroOtraPersona, codigo: 'resultado_de_otra_cuenta' }, { status: 409 })
        : Response.json({ disponible: true, restantes: 1, motivo: null }),
    )
    vi.stubGlobal('fetch', f)
    render(<PracticaExtra asignacionId={5} />)
    fireEvent.click(await screen.findByRole('button', { name: T.boton }))
    await waitFor(() => expect(avisos).toHaveBeenCalledWith({ title: T.fallo, description: ERRORES_API.entroOtraPersona }))
    const post = f.mock.calls.find((c) => c[1]?.method === 'POST')!
    expect(JSON.parse(post[1]!.body as string)).toEqual({ asignacion: 5, duenio: 'guest_ana' })
  })
})

describe('EQC6.3 · PracticaExtra desde la lista', () => {
  const conRespuesta = () =>
    vi.fn(async (_url: string, init?: RequestInit) =>
      init?.method === 'POST'
        ? Response.json({ error: ERRORES_API.entroOtraPersona, codigo: 'resultado_de_otra_cuenta' }, { status: 409 })
        : Response.json({ disponible: true, restantes: 1, motivo: null }),
    )

  it('manda el dueño de la lista y, si es de otra persona, recarga', async () => {
    const recargar = vi.fn()
    const f = conRespuesta()
    vi.stubGlobal('fetch', f)
    vi.stubGlobal('location', { ...window.location, reload: recargar })
    render(<PracticaExtra asignacionId={5} duenioDeLaLista="guest_de_la_lista" />)
    fireEvent.click(await screen.findByRole('button', { name: T.boton }))
    await waitFor(() => expect(recargar).toHaveBeenCalledOnce())
    const post = f.mock.calls.find((c) => c[1]?.method === 'POST')!
    expect(JSON.parse(post[1]!.body as string).duenio).toBe('guest_de_la_lista')
  })

  it('en los resultados (sin lista) no recarga: se dice', async () => {
    const recargar = vi.fn()
    vi.stubGlobal('fetch', conRespuesta())
    vi.stubGlobal('location', { ...window.location, reload: recargar })
    render(<PracticaExtra asignacionId={5} />)
    fireEvent.click(await screen.findByRole('button', { name: T.boton }))
    await waitFor(() => expect(avisos).toHaveBeenCalled())
    expect(recargar).not.toHaveBeenCalled()
  })
})
