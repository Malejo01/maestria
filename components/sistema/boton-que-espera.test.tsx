// @vitest-environment jsdom
import { StrictMode } from 'react'
import { hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BotonQueEspera } from './boton-que-espera'

/**
 * EQC2.2 · jsdom no tiene popover: el toque antes de tiempo (que en el navegador abre el aviso sin JavaScript) se simula
 * sobre el HTML del servidor, antes de activar la página. Lo de verdad lo prueba e2e/eqc2-toque-temprano.spec.ts.
 */
let raiz: Root | null = null
const consola = vi.spyOn(console, 'error')

afterEach(() => {
  act(() => raiz?.unmount())
  raiz = null
  cleanup()
  document.body.innerHTML = ''
  consola.mockClear()
  vi.restoreAllMocks()
})

const arbol = (alTocar: () => void) => (
  <ul>
    <li>
      <BotonQueEspera aviso="Recibido" onClick={alTocar}>Empezar tarea</BotonQueEspera>
      <BotonQueEspera aviso="Recibido" onClick={() => { throw new Error('el otro no') }}>Otro</BotonQueEspera>
    </li>
  </ul>
)

function delServidor(alTocar: () => void) {
  const caja = document.body.appendChild(document.createElement('div'))
  caja.innerHTML = renderToString(arbol(alTocar))
  return caja
}
function tocar(caja: HTMLElement, cual = 0) {
  const aviso = document.getElementById(caja.querySelectorAll('button')[cual].getAttribute('popovertarget')!)!
  let abierto = true
  const matches = aviso.matches.bind(aviso)
  aviso.matches = (s: string) => (s === ':popover-open' ? abierto : matches(s))
  aviso.hidePopover = vi.fn(() => void (abierto = false))
  return aviso
}
const activar = async (caja: HTMLElement, alTocar: () => void, estricto = false) => {
  await act(async () => {
    raiz = hydrateRoot(caja, estricto ? <StrictMode>{arbol(alTocar)}</StrictMode> : arbol(alTocar), { onRecoverableError: (e) => console.error(e) })
  })
}

describe('BotonQueEspera', () => {
  it('el HTML del servidor anota el toque sin JavaScript y lo dice a un lector de pantalla', () => {
    const caja = delServidor(() => {})
    const boton = caja.querySelector('button')!
    const aviso = document.getElementById(boton.getAttribute('popovertarget')!)!
    // «show» y no alternar: un segundo toque impaciente no lo cancela.
    expect(boton.getAttribute('popovertargetaction')).toBe('show')
    // «auto»: un solo aviso abierto a la vez, así vale el último toque. Con autofocus, el lector lee el aviso al abrirse.
    expect(aviso.getAttribute('popover')).toBe('auto')
    expect(aviso.hasAttribute('autofocus')).toBe(true)
    expect(aviso.getAttribute('tabindex')).toBe('-1')
    expect(aviso.textContent).toBe('Recibido')
    expect(caja.querySelector('script')).toBeNull()
  })

  it.each([false, true])('al activarse cumple el toque una sola vez (StrictMode %s) y saca el aviso, sin avisos de hidratación', async (estricto) => {
    const alTocar = vi.fn()
    const caja = delServidor(alTocar)
    tocar(caja)
    await activar(caja, alTocar, estricto)
    expect(alTocar).toHaveBeenCalledTimes(1)
    expect(document.body.textContent).not.toContain('Recibido')
    expect(caja.querySelector('button')!.hasAttribute('popovertarget')).toBe(false)
    expect(consola).not.toHaveBeenCalled()
  })

  it('sin toque no hace nada', async () => {
    const alTocar = vi.fn()
    const caja = delServidor(alTocar)
    await activar(caja, alTocar)
    expect(alTocar).not.toHaveBeenCalled()
    expect(consola).not.toHaveBeenCalled()
  })

  // El aviso prometió abrirla y sigue en pantalla (quien desiste lo cierra): una carga larga no lo vence.
  it('aunque la carga sea muy larga, el toque se cumple', async () => {
    vi.spyOn(performance, 'now').mockReturnValue(600_000)
    const alTocar = vi.fn()
    const caja = delServidor(alTocar)
    tocar(caja)
    await activar(caja, alTocar)
    expect(alTocar).toHaveBeenCalledTimes(1)
  })

  // Safari no enfoca el botón al tocarlo: sin esto, al salir del cuestionario no habría adónde volver.
  it('antes de cumplir el toque enfoca el botón', async () => {
    let conFoco: Element | null = null
    const alTocar = vi.fn(() => void (conFoco = document.activeElement))
    const caja = delServidor(alTocar)
    tocar(caja)
    await activar(caja, alTocar)
    expect(conFoco).toBe(caja.querySelector('button'))
  })

  it('ya activa, el toque va directo, cancela el aviso nativo y no anota nada', () => {
    const alTocar = vi.fn()
    render(arbol(alTocar))
    const boton = screen.getByRole('button', { name: 'Empezar tarea' })
    expect(boton.hasAttribute('popovertarget')).toBe(false)
    expect(document.body.textContent).not.toContain('Recibido')
    // `false`: preventDefault, que impide abrir el aviso si React atiende el toque durante la activación (no se abre dos veces).
    expect(fireEvent.click(boton)).toBe(false)
    expect(alTocar).toHaveBeenCalledTimes(1)
  })
})
