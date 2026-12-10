// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS78 / LS78b: si KaTeX no se puede traer (sin conexión, un chunk que no llegó), el lugar de la fórmula no puede
 * quedar `aria-busy="true"` para siempre ni la fórmula invisible: se ve la fuente y nada queda ocupado.
 * El módulo guarda estado (KaTeX cargado, enfriamiento): cada prueba lo arma de cero y trae React y Testing Library
 * después, para que todos compartan la misma copia de React.
 */
const FORMULA = 'Calculá $x^2 + 1$ y seguí.'

async function armar(katex: () => object | Promise<object>) {
  vi.resetModules()
  vi.doMock('katex', katex)
  const rtl = await import('@testing-library/react')
  const { LaTeXRenderer } = await import('./latex-renderer')
  return { ...rtl, LaTeXRenderer }
}
const katexFalso = () => ({ default: { renderToString: (f: string) => `<b data-formula="1">${f}</b>` } })
const ocupados = (c: HTMLElement) => c.querySelector('[aria-busy="true"]')

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
})
afterEach(async () => {
  vi.useRealTimers()
  vi.doUnmock('katex')
  vi.restoreAllMocks()
  const { cleanup } = await import('@testing-library/react')
  cleanup()
})

describe('LaTeXRenderer · KaTeX que no llega', () => {
  it('no deja nada ocupado y muestra la fórmula como texto', async () => {
    const { render, screen, waitFor, LaTeXRenderer } = await armar(() => {
      throw new Error('chunk no disponible')
    })
    const { container } = render(<LaTeXRenderer content={FORMULA} />)
    await waitFor(() => expect(ocupados(container)).toBeNull())
    expect(screen.getByText(/x\^2 \+ 1/)).toBeTruthy()
    expect(container.textContent ?? '').toContain('Calculá')
  })

  it('desmontar con el pedido en vuelo no tira error ni avisos', async () => {
    let soltar!: () => void
    const espera = new Promise<void>((r) => (soltar = r))
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const sinManejar = vi.fn()
    process.on('unhandledRejection', sinManejar)
    const { render, act, LaTeXRenderer } = await armar(async () => {
      await espera
      return katexFalso()
    })
    const { unmount, container } = render(<LaTeXRenderer content={FORMULA} />)
    expect(ocupados(container)).not.toBeNull()
    unmount()
    await act(async () => {
      soltar()
      await espera
    })
    // Se vacía la cola: comprueba que NO queda ninguna promesa sin manejar.
    await new Promise((r) => setTimeout(r, 0))
    process.off('unhandledRejection', sinManejar)
    expect(error).not.toHaveBeenCalled()
    expect(sinManejar).not.toHaveBeenCalled()
  })

  it('tras un fallo, un montaje nuevo (pasado el enfriamiento) vuelve a pedir KaTeX y, si llega, lo dibuja', async () => {
    const { render, waitFor, act, LaTeXRenderer } = await armar(() => {
      throw new Error('sin red')
    })
    const primera = render(<LaTeXRenderer content={FORMULA} />)
    await waitFor(() => expect(ocupados(primera.container)).toBeNull())
    expect(primera.container.querySelector('[data-formula]')).toBeNull()
    primera.unmount()

    vi.doMock('katex', katexFalso)
    await act(async () => {
      vi.setSystemTime(Date.now() + 6_000)
    })
    const segunda = render(<LaTeXRenderer content={FORMULA} />)
    await waitFor(() => expect(segunda.container.querySelector('[data-formula]')).not.toBeNull())
  })

  it('con la red caída, las fórmulas que se montan en seguida no repiten el pedido fallido', async () => {
    const pedidos = vi.fn(() => {
      throw new Error('sin red')
    })
    const { render, waitFor, LaTeXRenderer } = await armar(pedidos)
    const a = render(<LaTeXRenderer content={FORMULA} />)
    await waitFor(() => expect(ocupados(a.container)).toBeNull())
    const b = render(<LaTeXRenderer content={FORMULA} />)
    const c = render(<LaTeXRenderer content={FORMULA} />)
    await waitFor(() => expect(ocupados(b.container)).toBeNull())
    await waitFor(() => expect(ocupados(c.container)).toBeNull())
    expect(pedidos).toHaveBeenCalledTimes(1)
  })

  it('una instancia que quedó en texto toma KaTeX cuando otra lo consigue', async () => {
    const { render, waitFor, act, LaTeXRenderer } = await armar(() => {
      throw new Error('sin red')
    })
    const sin = render(<LaTeXRenderer content={FORMULA} />)
    await waitFor(() => expect(ocupados(sin.container)).toBeNull())
    expect(sin.container.querySelector('[data-formula]')).toBeNull()

    vi.doMock('katex', katexFalso)
    await act(async () => {
      vi.setSystemTime(Date.now() + 6_000)
    })
    const otra = render(<LaTeXRenderer content="$y$" />)
    await waitFor(() => expect(otra.container.querySelector('[data-formula]')).not.toBeNull())
    await waitFor(() => expect(sin.container.querySelector('[data-formula]')).not.toBeNull())
  })
})
