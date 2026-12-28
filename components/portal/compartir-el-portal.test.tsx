// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CompartirElPortal } from './compartir-el-portal'
import { PORTAL_VUELTA as T } from '@/lib/textos'

const URL_ESPERADA = `${window.location.origin}/i/instituto-demo`

function preparar({ share, writeText }: { share?: (d: ShareData) => Promise<void>; writeText?: (t: string) => Promise<void> }) {
  const usuario = userEvent.setup()
  // Después de `setup`, que pone su propio portapapeles.
  Object.defineProperty(navigator, 'share', { configurable: true, value: share })
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: writeText ? { writeText } : undefined })
  render(<CompartirElPortal slug="instituto-demo" instituto="Instituto Demo" />)
  return usuario
}
const tocar = (u: ReturnType<typeof userEvent.setup>) => u.click(screen.getByRole('button', { name: T.compartir }))

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', '')
  window.history.pushState(null, '', '/i/instituto-demo?anio=2&carrera=x')
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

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

  it('con NEXT_PUBLIC_SITE_URL cargada, manda el dominio propio', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://ejemplo.test/')
    const writeText = vi.fn(async () => {})
    await tocar(preparar({ writeText }))
    expect(writeText).toHaveBeenCalledWith('https://ejemplo.test/i/instituto-demo')
  })

  it.each(['AbortError', 'InvalidStateError'])('con %s (hoja cerrada o ya abierta) no copia', async (nombre) => {
    const writeText = vi.fn(async () => {})
    await tocar(preparar({ share: async () => Promise.reject(new DOMException('x', nombre)), writeText }))
    expect(writeText).not.toHaveBeenCalled()
    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('un doble toque no dispara dos share; mientras la hoja está abierta el botón queda con aria-disabled', async () => {
    let cerrarHoja: () => void = () => {}
    const share = vi.fn(() => new Promise<void>((r) => (cerrarHoja = r)))
    const usuario = preparar({ share })
    const boton = screen.getByRole('button', { name: T.compartir })
    await usuario.dblClick(boton)
    expect(share).toHaveBeenCalledTimes(1)
    expect(boton.getAttribute('aria-disabled')).toBe('true')
    cerrarHoja()
    await waitFor(() => expect(boton.getAttribute('aria-disabled')).toBeNull())
    await usuario.click(boton)
    expect(share).toHaveBeenCalledTimes(2)
  })

  it('si share falla por otra cosa, copia', async () => {
    const writeText = vi.fn(async () => {})
    await tocar(preparar({ share: async () => Promise.reject(new Error('no se pudo')), writeText }))
    expect(writeText).toHaveBeenCalledWith(URL_ESPERADA)
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(T.copiado))
  })

  it('L13.4-c · si tampoco se puede copiar, dice «Copiá este link:» y deja el link a la vista, seleccionable solo', async () => {
    await tocar(preparar({}))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(`Copiá este link: ${URL_ESPERADA}`))
    expect(screen.getByText(URL_ESPERADA).className).toContain('select-all')
    expect(screen.getByRole('status').className).not.toContain('select-all')
  })
})
