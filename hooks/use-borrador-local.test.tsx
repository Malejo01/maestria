// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, renderHook, screen, fireEvent } from '@testing-library/react'
import { AvisoDeBorrador } from '@/components/sistema/aviso-de-borrador'
import { BORRADOR_LOCAL as T } from '@/lib/textos'
import { guardar, leer } from '@/lib/borrador-local'
import { useState } from 'react'

const duenio = vi.hoisted(() => ({ id: 'ana' as string | null }))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: duenio.id ? { user: { id: duenio.id } } : null, status: duenio.id ? 'authenticated' : 'unauthenticated' }),
}))

import { ESPERA_DEL_BORRADOR_MS, useBorradorLocal } from './use-borrador-local'

beforeEach(() => {
  vi.useFakeTimers()
  duenio.id = 'ana'
  localStorage.clear()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const esperar = (ms: number) => act(async () => void vi.advanceTimersByTime(ms))

describe('EQB7.5 · useBorradorLocal', () => {
  it('guarda con debounce de ~800 ms, solo lo último', async () => {
    const { rerender } = renderHook(({ v }) => useBorradorLocal('f', v), { initialProps: { v: { t: 'a' } } })
    await esperar(0)
    rerender({ v: { t: 'ab' } })
    await esperar(ESPERA_DEL_BORRADOR_MS - 100)
    expect(leer(localStorage, 'ana', 'f')).toBeNull()
    rerender({ v: { t: 'abc' } })
    await esperar(ESPERA_DEL_BORRADOR_MS - 100)
    expect(leer(localStorage, 'ana', 'f')).toBeNull()
    await esperar(200)
    expect(leer<{ t: string }>(localStorage, 'ana', 'f')?.valor).toEqual({ t: 'abc' })
  })

  it('no guarda si no está activo o no hay nada distinto', async () => {
    renderHook(() => useBorradorLocal('f', { t: 'x' }, { activo: false }))
    renderHook(() => useBorradorLocal('g', { t: 'x' }, { sucio: false }))
    await esperar(2000)
    expect(localStorage.length).toBe(0)
  })

  it('encuentra el borrador, lo recupera y el valor vuelve por alRecuperar', async () => {
    guardar(localStorage, 'ana', 'f', { t: 'viejo' })
    const alRecuperar = vi.fn()
    const { result } = renderHook(() => useBorradorLocal('f', { t: '' }, { sucio: false, alRecuperar }))
    await esperar(0)
    expect(result.current.borradorEncontrado?.valor).toEqual({ t: 'viejo' })
    act(() => void result.current.recuperar())
    expect(alRecuperar).toHaveBeenCalledWith({ t: 'viejo' })
    expect(result.current.borradorEncontrado).toBeNull()
  })

  it('descartar lo borra', async () => {
    guardar(localStorage, 'ana', 'f', { t: 'viejo' })
    const { result } = renderHook(() => useBorradorLocal('f', { t: '' }))
    await esperar(0)
    act(() => result.current.descartar())
    expect(result.current.borradorEncontrado).toBeNull()
    expect(leer(localStorage, 'ana', 'f')).toBeNull()
  })

  it('con un borrador por decidir no lo pisa con el formulario recién abierto', async () => {
    guardar(localStorage, 'ana', 'f', { t: 'viejo' })
    renderHook(() => useBorradorLocal('f', { t: 'nuevo' }))
    await esperar(3000)
    expect(leer<{ t: string }>(localStorage, 'ana', 'f')?.valor).toEqual({ t: 'viejo' })
  })

  it('sin sesión (invitado) no guarda ni busca nada, y nunca hace un pedido', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    guardar(localStorage, 'ana', 'f', { t: 'viejo' })
    duenio.id = null
    const { result } = renderHook(() => useBorradorLocal('f', { t: 'x' }))
    await esperar(3000)
    expect(result.current.borradorEncontrado).toBeNull()
    expect(localStorage.length).toBe(1)
    expect(leer<{ t: string }>(localStorage, 'ana', 'f')?.valor).toEqual({ t: 'viejo' })
    vi.unstubAllGlobals()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('con sesión guarda bajo su id y no hace ningún fetch', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    renderHook(() => useBorradorLocal('f', { t: 'x' }))
    await esperar(0)
    await esperar(2000)
    expect(leer<{ t: string }>(localStorage, 'ana', 'f')?.valor).toEqual({ t: 'x' })
    expect(fetchMock).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  it('otra cuenta no ve el borrador', async () => {
    guardar(localStorage, 'ana', 'f', { t: 'viejo' })
    duenio.id = 'bruno'
    const { result } = renderHook(() => useBorradorLocal('f', { t: '' }, { sucio: false }))
    await esperar(0)
    expect(result.current.borradorEncontrado).toBeNull()
  })

  it('borrar (envío exitoso) lo borra y no vuelve a guardar; si el envío falla y no se llama, queda', async () => {
    const { result, rerender } = renderHook(({ v }) => useBorradorLocal('f', v), { initialProps: { v: { t: 'a' } } })
    await esperar(0)
    rerender({ v: { t: 'ab' } })
    await esperar(1000)
    expect(leer(localStorage, 'ana', 'f')).not.toBeNull() // el envío falló: no se llamó a borrar
    act(() => result.current.borrar())
    expect(leer(localStorage, 'ana', 'f')).toBeNull()
    rerender({ v: { t: 'abc' } })
    await esperar(2000)
    expect(leer(localStorage, 'ana', 'f')).toBeNull()
  })

  it('al desmontar guarda lo que esperaba el retardo', async () => {
    const { rerender, unmount } = renderHook(({ v }) => useBorradorLocal('f', v), { initialProps: { v: { t: 'a' } } })
    await esperar(0)
    rerender({ v: { t: 'ab' } })
    unmount()
    expect(leer<{ t: string }>(localStorage, 'ana', 'f')?.valor).toEqual({ t: 'ab' })
  })

  it('con el almacenamiento roto no rompe nada', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('cuota')
    })
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado')
    })
    const { result } = renderHook(() => useBorradorLocal('f', { t: 'x' }))
    await esperar(2000)
    expect(result.current.borradorEncontrado).toBeNull()
    expect(() => act(() => result.current.borrar())).not.toThrow()
  })
})

describe('EQB7.5c · hook', () => {
  it('al pasar activo a falso (se cierra sin enviar) guarda lo pendiente', async () => {
    const { rerender } = renderHook(({ v, a }) => useBorradorLocal('f', v, { activo: a }), { initialProps: { v: { t: 'a' }, a: true } })
    await esperar(0)
    rerender({ v: { t: 'ab' }, a: true })
    expect(leer(localStorage, 'ana', 'f')).toBeNull()
    rerender({ v: { t: 'ab' }, a: false })
    expect(leer<{ t: string }>(localStorage, 'ana', 'f')?.valor).toEqual({ t: 'ab' })
  })
  it('con otra firma no ofrece el borrador y lo descarta', async () => {
    guardar(localStorage, 'ana', 'f', { t: 'viejo' }, new Date(), 'v1')
    const { result } = renderHook(() => useBorradorLocal('f', { t: '' }, { sucio: false, firma: 'v2' }))
    await esperar(0)
    expect(result.current.borradorEncontrado).toBeNull()
    expect(localStorage.length).toBe(0)
  })
  it('con una forma inválida no lo ofrece', async () => {
    guardar(localStorage, 'ana', 'f', 'basura')
    const { result } = renderHook(() => useBorradorLocal('f', { t: '' }, { sucio: false, validar: (v) => typeof v === 'object' }))
    await esperar(0)
    expect(result.current.borradorEncontrado).toBeNull()
  })
  it('al montar barre los borradores vencidos de esa persona', async () => {
    guardar(localStorage, 'ana', 'viejo', 1, new Date(Date.now() - 10 * 24 * 3600 * 1000))
    renderHook(() => useBorradorLocal('f', { t: '' }, { sucio: false }))
    await esperar(0)
    expect(leer(localStorage, 'ana', 'viejo')).toBeNull()
    expect(localStorage.length).toBe(0)
  })
})

describe('EQB7.5 · AvisoDeBorrador', () => {
  it('dice la fecha en hora argentina y ofrece las dos acciones', () => {
    const recuperar = vi.fn()
    const descartar = vi.fn()
    render(<AvisoDeBorrador guardadoEl="2026-12-22T13:12:00Z" onRecuperar={recuperar} onDescartar={descartar} />)
    const aviso = screen.getByRole('status')
    expect(aviso.textContent).toContain(T.titulo('22 dic · 10:12'))
    fireEvent.click(screen.getByRole('button', { name: T.recuperar }))
    fireEvent.click(screen.getByRole('button', { name: T.descartar }))
    expect(recuperar).toHaveBeenCalled()
    expect(descartar).toHaveBeenCalled()
  })

  it('la región de estado está siempre montada: vacía sin borrador, con el contenido adentro cuando hay', () => {
    const { rerender } = render(<AvisoDeBorrador guardadoEl={null} onRecuperar={() => {}} onDescartar={() => {}} />)
    const region = screen.getByRole('status', { name: T.etiqueta })
    expect(region.textContent).toBe('')
    rerender(<AvisoDeBorrador guardadoEl="2026-12-22T13:12:00Z" onRecuperar={() => {}} onDescartar={() => {}} />)
    expect(screen.getByRole('status', { name: T.etiqueta })).toBe(region)
    expect(region.textContent).toContain(T.recuperar)
  })

  it('tras «Descartar» el foco queda en la región, no en el body; tras «Recuperarlos», en el primer campo', async () => {
    vi.useRealTimers()
    function Forma() {
      const [hay, setHay] = useState<string | null>('2026-12-22T13:12:00Z')
      return (
        <article>
          <AvisoDeBorrador guardadoEl={hay} onRecuperar={() => setHay(null)} onDescartar={() => setHay(null)} />
          <input aria-label="nombre" />
        </article>
      )
    }
    const { unmount } = render(<Forma />)
    fireEvent.click(screen.getByRole('button', { name: T.descartar }))
    await vi.waitFor(() => expect(document.activeElement).toBe(screen.getByRole('status', { name: T.etiqueta })))
    unmount()
    render(<Forma />)
    fireEvent.click(screen.getByRole('button', { name: T.recuperar }))
    await vi.waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('nombre')))
  })
})
