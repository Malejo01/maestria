// @vitest-environment jsdom
/**
 * EQD3.2 (1) · Una fórmula que no entra se avisa y se puede deslizar, también con teclado; una que entra queda como
 * siempre. jsdom no mide: se le dan los anchos a mano. El difuminado y que no haya saltos se miran en el navegador.
 */
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('katex', () => ({ default: { renderToString: (f: string) => `<span class="katex">${f}</span>` } }))
import { LaTeXRenderer } from './latex-renderer'
import { FORMULA_ANCHA } from '@/lib/textos'

let ancho = 300
let observados: (() => void)[] = []
beforeEach(() => {
  ancho = 300
  observados = []
  Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, get: () => ancho })
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 300 })
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(aviso: () => void) {
        observados.push(aviso)
      }
      observe() {}
      disconnect() {}
    },
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  delete (HTMLElement.prototype as { scrollWidth?: number }).scrollWidth
  delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth
})

const formula = (c: HTMLElement) => c.querySelector('.katex')!.parentElement as HTMLElement
const dibujar = async (nodo = <LaTeXRenderer content="Sea $x^7 + 1$." />) => {
  const r = render(nodo)
  await waitFor(() => expect(r.container.querySelector('.katex')).not.toBeNull())
  return r
}

describe('EQD3.2 · fórmula más ancha que la pantalla', () => {
  it('si entra, ni aviso ni foco ni difuminado', async () => {
    const { container, queryByText } = await dibujar()
    expect(queryByText(FORMULA_ANCHA.desliza)).toBeNull()
    expect(formula(container).getAttribute('tabindex')).toBe('-1')
    expect(formula(container).className).not.toContain('mask')
  })

  it('si no entra, lo dice (no al lector), difumina el borde y toma foco', async () => {
    ancho = 700
    const { container, getByText } = await dibujar()
    expect(getByText(FORMULA_ANCHA.desliza).getAttribute('aria-hidden')).toBe('true')
    const f = formula(container)
    expect(f.tabIndex).toBe(0)
    expect(f.getAttribute('role')).toBe('group')
    expect(f.getAttribute('aria-label')).toBe(FORMULA_ANCHA.etiqueta)
    expect(f.className).toContain('[mask-image:var(--difuminado-derecha)]')
  })

  it('al llegar al final se va el difuminado y la fórmula se lee entera', async () => {
    ancho = 700
    const { container } = await dibujar()
    const f = formula(container)
    Object.defineProperty(f, 'scrollLeft', { configurable: true, value: 400 })
    fireEvent.scroll(f)
    expect(f.className).not.toContain('mask')
  })

  it('cuando el ancho cambia después (la tipografía que llega tarde), se vuelve a medir', async () => {
    const { queryByText } = await dibujar()
    ancho = 700
    act(() => observados.forEach((avisar) => avisar()))
    expect(queryByText(FORMULA_ANCHA.desliza)).not.toBeNull()
  })

  it('dentro de un botón (una opción) avisa, pero no mete otro control adentro', async () => {
    ancho = 700
    const { container, getByText } = await dibujar(
      <button type="button">
        <LaTeXRenderer content="$x^7 + 1$" />
      </button>,
    )
    expect(getByText(FORMULA_ANCHA.desliza)).toBeTruthy()
    expect(formula(container).getAttribute('tabindex')).toBe('-1')
  })
})

describe('EQD3.2 (revisión) · el difuminado y la barra no estorban', () => {
  const ancha = async (nodo?: React.ReactElement) => {
    ancho = 700
    return dibujar(nodo)
  }

  it('con el foco del teclado no hay máscara: recortaba el contorno', async () => {
    const { container } = await ancha()
    expect(formula(container).className).toContain('focus-visible:[mask-image:none]')
    expect(formula(container).className).toContain('focus-visible:[-webkit-mask-image:none]')
  })

  it('con colores forzados, sin máscara', async () => {
    const { container } = await ancha()
    expect(formula(container).className).toContain('forced-colors:[mask-image:none]')
    expect(formula(container).className).toContain('forced-colors:[-webkit-mask-image:none]')
  })

  it('con puntero fino muestra la barra de desplazamiento cuando no entra', async () => {
    const { container } = await ancha()
    expect(formula(container).className).toContain('pointer-fine:[scrollbar-width:thin]')
    expect(formula(container).className).toContain('pointer-fine:[&::-webkit-scrollbar]:block')
  })

  it('si entra, no hay barra', async () => {
    const { container } = await dibujar()
    expect(formula(container).className).not.toContain('pointer-fine')
  })

  it('en algo que el lector no ve (la opción repetida al unir) no toma foco', async () => {
    const { container } = await ancha(
      <p aria-hidden="true">
        <LaTeXRenderer content="$x^7 + 1$" />
      </p>,
    )
    expect(formula(container).getAttribute('tabindex')).toBe('-1')
  })
})

/**
 * L66 (ux84b) · Los trazos de KaTeX se pasan unos píxeles de alto, así que el <span> con overflow tiene desplazamiento aunque
 * la fórmula «entre», y Chrome lo suma solo al orden de Tab: con la barra de abajo, el foco quedaba detrás.
 */
describe('L66 · una fórmula que entra no es una parada de Tab', () => {
  it('suelta en el texto lleva tabindex -1, sin rol ni nombre', async () => {
    const { container } = await dibujar()
    expect(formula(container).getAttribute('tabindex')).toBe('-1')
    expect(formula(container).hasAttribute('role')).toBe(false)
  })

  it('si el clic le da el foco dentro de una opción, el foco pasa a la opción', async () => {
    const { container, getByRole } = await dibujar(
      <button type="button" role="radio" aria-checked="false">
        <span aria-hidden="true">
          <LaTeXRenderer content="$x^7 + 1$" />
        </span>
      </button>,
    )
    act(() => formula(container).focus())
    expect(document.activeElement).toBe(getByRole('radio'))
  })
})
