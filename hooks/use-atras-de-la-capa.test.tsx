// @vitest-environment jsdom
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import { soltarLaEntrada, useAtras, useEntradaDeAtras } from './use-atras-de-la-capa'

/** EQC5.1 · La capa del cuestionario tiene su propia entrada en el historial: «atrás» actúa sobre ella y no sobre la pantalla de abajo. */
const pausa = () => act(async () => void (await new Promise((r) => setTimeout(r, 60))))
const atras = async () => {
  act(() => window.history.back())
  await pausa()
}

function Contenido({ alVolver }: { alVolver: () => void }) {
  useAtras(alVolver)
  return null
}
function Capa({ abierta, alVolver }: { abierta: boolean; alVolver?: () => void }) {
  useEntradaDeAtras(abierta)
  return abierta && alVolver ? <Contenido alVolver={alVolver} /> : null
}

const estado = () => window.history.state as Record<string, unknown>

beforeEach(async () => {
  window.history.pushState({ pagina: 'antes' }, '', '/antes')
  window.history.pushState({ pagina: 'abajo', __NA: true }, '', '/abajo')
})
afterEach(async () => {
  cleanup()
  await pausa()
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

describe('EQC5.1 · la entrada de la capa', () => {
  it('agrega una sola, también en StrictMode, en la misma dirección y con el estado que había', async () => {
    const push = vi.spyOn(window.history, 'pushState')
    render(<StrictMode><Capa abierta /></StrictMode>)
    await pausa()
    expect(push).toHaveBeenCalledTimes(1)
    expect(window.location.pathname).toBe('/abajo')
    expect(estado()).toMatchObject({ pagina: 'abajo', __NA: true })
  })

  it('«atrás» llama al que atiende y se queda, las veces que sea', async () => {
    const alVolver = vi.fn()
    render(<Capa abierta alVolver={alVolver} />)
    await atras()
    await atras()
    expect(alVolver).toHaveBeenCalledTimes(2)
    expect(window.location.pathname).toBe('/abajo')
  })

  it('sin quien atienda (cargando) no pasa nada y se queda', async () => {
    const push = vi.spyOn(window.history, 'pushState')
    render(<Capa abierta />)
    await atras()
    await atras()
    expect(window.location.pathname).toBe('/abajo')
    expect(push).toHaveBeenCalledTimes(1)
  })

  it('con un diálogo abierto le manda Escape y no llama a nadie más', async () => {
    const alVolver = vi.fn()
    const escape = vi.fn()
    render(<Capa abierta alVolver={alVolver} />)
    document.body.insertAdjacentHTML('beforeend', '<div role="dialog" data-state="open"></div>')
    const oir = (e: KeyboardEvent) => e.key === 'Escape' && escape()
    document.addEventListener('keydown', oir)
    await atras()
    document.removeEventListener('keydown', oir)
    expect(escape).toHaveBeenCalledTimes(1)
    expect(alVolver).not.toHaveBeenCalled()
  })

  it('al cerrarse por un botón saca su entrada: el próximo «atrás» vuelve de verdad a la pantalla anterior', async () => {
    const vista = render(<Capa abierta />)
    vista.rerender(<Capa abierta={false} />)
    await pausa()
    expect(estado()).toEqual({ pagina: 'abajo', __NA: true })
    await atras()
    expect(window.location.pathname).toBe('/antes')
  })

  it('cerrarse y abrirse seguido deja una sola entrada', async () => {
    const vista = render(<Capa abierta />)
    vista.rerender(<Capa abierta={false} />)
    await act(async () => {})
    vista.rerender(<Capa abierta />)
    await pausa()
    vista.rerender(<Capa abierta={false} />)
    await pausa()
    expect(estado()).toEqual({ pagina: 'abajo', __NA: true })
  })

  it('si ya se navegó a otra pantalla, no vuelve atrás sobre la navegación nueva', async () => {
    const vista = render(<Capa abierta />)
    window.history.pushState({ pagina: 'otra' }, '', '/otra')
    vista.unmount()
    await pausa()
    expect(window.location.pathname).toBe('/otra')
  })

  it('aunque Next reescriba el estado de la entrada, se saca igual', async () => {
    const vista = render(<Capa abierta />)
    window.history.replaceState({ __NA: true }, '', '/abajo')
    vista.rerender(<Capa abierta={false} />)
    await pausa()
    expect(estado()).toEqual({ pagina: 'abajo', __NA: true })
  })

  it('soltarLaEntrada vuelve a la entrada de la pantalla antes de navegar, y sin capa no hace nada', async () => {
    const back = vi.spyOn(window.history, 'back')
    await soltarLaEntrada()
    expect(back).not.toHaveBeenCalled()
    render(<Capa abierta />)
    await act(() => soltarLaEntrada())
    expect(estado()).toEqual({ pagina: 'abajo', __NA: true })
    expect(back).toHaveBeenCalledTimes(1)
  })
})

describe('EQC5.1 · si el navegador no mueve el historial o no deja, queda como hoy', () => {
  it('«atrás» sin que el regreso llegue: un solo intento, sin ida y vuelta, y la capa deja de interceptar', async () => {
    const alVolver = vi.fn()
    const forward = vi.spyOn(window.history, 'forward').mockImplementation(() => {})
    const vista = render(<Capa abierta alVolver={alVolver} />)
    await atras()
    await act(async () => void (await new Promise((r) => setTimeout(r, 1100))))
    expect(forward).toHaveBeenCalledTimes(1)
    expect(alVolver).not.toHaveBeenCalled()
    await atras()
    expect(window.location.pathname).toBe('/antes')
    expect(forward).toHaveBeenCalledTimes(1)
    const back = vi.spyOn(window.history, 'back')
    vista.rerender(<Capa abierta={false} />)
    await pausa()
    expect(back).not.toHaveBeenCalled()
  })

  it('si al cerrar el historial no se mueve, quien espera para salir sigue y no queda nada colgado', async () => {
    render(<Capa abierta />)
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {})
    await act(() => soltarLaEntrada())
    back.mockRestore()
    await atras()
    expect(window.location.pathname).toBe('/abajo')
    await atras()
    expect(window.location.pathname).toBe('/antes')
  })

  it('si el navegador no deja agregar la entrada, no rompe nada', async () => {
    vi.spyOn(window.history, 'pushState').mockImplementation(() => {
      throw new DOMException('demasiadas', 'SecurityError')
    })
    const back = vi.spyOn(window.history, 'back')
    const vista = render(<Capa abierta />)
    vista.rerender(<Capa abierta={false} />)
    await pausa()
    expect(back).not.toHaveBeenCalled()
  })

  it('un diálogo que quedó tapado por la capa (inerte) no se lleva el «atrás»', async () => {
    const alVolver = vi.fn()
    render(<Capa abierta alVolver={alVolver} />)
    document.body.insertAdjacentHTML('beforeend', '<div inert><div role="dialog"></div></div>')
    await atras()
    expect(alVolver).toHaveBeenCalledTimes(1)
  })
})
