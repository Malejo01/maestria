// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CompartirElPortal } from './compartir-el-portal'
import { urlDelSitio } from '@/lib/sitio'
import { PORTAL_VUELTA as T } from '@/lib/textos'

const URL_ESPERADA = `${urlDelSitio()}/i/instituto-demo`

function preparar({ share, writeText }: { share?: (d: ShareData) => Promise<void>; writeText?: (t: string) => Promise<void> }) {
  const usuario = userEvent.setup()
  // Después de `setup`, que pone su propio portapapeles.
  Object.defineProperty(navigator, 'share', { configurable: true, value: share })
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: writeText ? { writeText } : undefined })
  render(<CompartirElPortal slug="instituto-demo" instituto="Instituto Demo" />)
  return usuario
}
const tocar = (u: ReturnType<typeof userEvent.setup>) => u.click(screen.getByRole('button', { name: T.compartir }))

beforeEach(() => window.history.pushState(null, '', '/i/instituto-demo?anio=2&carrera=x'))
afterEach(() => cleanup())

describe('CompartirElPortal', () => {
  it('la región viva está montada de antemano y vacía', () => {
    preparar({})
    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('con navigator.share comparte solo /i/<slug>, sin query, y no copia', async () => {
    const share = vi.fn(async () => {})
    const writeText = vi.fn(async () => {})
    await tocar(preparar({ share, writeText }))
    expect(share).toHaveBeenCalledWith({ title: T.metaTitulo('Instituto Demo'), url: URL_ESPERADA })
    expect(writeText).not.toHaveBeenCalled()
    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('sin share copia el link absoluto y anuncia «Link copiado»', async () => {
    const writeText = vi.fn(async () => {})
    await tocar(preparar({ writeText }))
    expect(writeText).toHaveBeenCalledWith(URL_ESPERADA)
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(T.copiado))
  })

  it('si cierran la hoja de compartir no pasa nada', async () => {
    const writeText = vi.fn(async () => {})
    await tocar(preparar({ share: async () => Promise.reject(new DOMException('x', 'AbortError')), writeText }))
    expect(writeText).not.toHaveBeenCalled()
    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('si share falla por otra cosa, copia', async () => {
    const writeText = vi.fn(async () => {})
    await tocar(preparar({ share: async () => Promise.reject(new Error('no se pudo')), writeText }))
    expect(writeText).toHaveBeenCalledWith(URL_ESPERADA)
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(T.copiado))
  })

  it('si tampoco se puede copiar, deja el link a la vista en la región', async () => {
    await tocar(preparar({}))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(URL_ESPERADA))
  })
})
