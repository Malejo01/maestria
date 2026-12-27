// @vitest-environment jsdom
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import { soltarLaEntrada, useAtras, useEntradaDeAtras } from './use-atras-de-la-capa'
import { dejarPasar } from '@/tests/lib/turnos'

/** EQC5.1 · La capa del cuestionario tiene su propia entrada en el historial: «atrás» actúa sobre ella y no sobre la pantalla de abajo. */
const pausa = () => act(async () => void (await dejarPasar(60)))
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
    await act(async () => void (await dejarPasar(1100)))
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

describe('EQC5.1 · revisión: ante la duda no se intercepta', () => {
  it('en una entrada sin el estado de Next (después de un ancla) no agrega la suya: al volver Next recargaría la página', async () => {
    window.history.pushState(null, '', '/abajo#tema')
    const push = vi.spyOn(window.history, 'pushState')
    const forward = vi.spyOn(window.history, 'forward')
    render(<Capa abierta />)
    await pausa()
    expect(push).not.toHaveBeenCalled()
    await atras()
    expect(forward).not.toHaveBeenCalled()
  })

  /** F5 con la capa abierta: Next reescribe la entrada solo con lo suyo y la marca se pierde. */
  const recargar = async () => {
    const vista = render(<Capa abierta />)
    await pausa()
    window.history.replaceState({ __NA: true }, '', '/abajo')
    cleanupSinSoltar(vista)
  }
  // Recargar no desmonta nada: acá se imita con otro módulo, que arranca sin memoria.
  const otraPestana = async () => {
    vi.resetModules()
    return await import('./use-atras-de-la-capa')
  }
  let llave = 'entrada-propia'
  const conLlaves = () => Object.defineProperty(window, 'navigation', { configurable: true, value: { get currentEntry() { return { key: llave } } } })
  function cleanupSinSoltar(vista: ReturnType<typeof render>) {
    vi.spyOn(window.history, 'back').mockImplementationOnce(() => {})
    vista.unmount()
  }

  afterEach(() => {
    delete (window as unknown as { navigation?: unknown }).navigation
    window.sessionStorage.clear()
    llave = 'entrada-propia'
  })

  async function despuesDeRecargar(antes: () => void = () => {}) {
    await recargar()
    antes()
    const nuevo = await otraPestana()
    const push = vi.spyOn(window.history, 'pushState')
    function Otra({ abierta }: { abierta: boolean }) {
      nuevo.useEntradaDeAtras(abierta)
      return null
    }
    const vista = render(<Otra abierta />)
    await pausa()
    return { push, cerrar: async () => { vista.rerender(<Otra abierta={false} />); await pausa() } }
  }

  it('tras recargar reconoce su entrada y no suma otra: no queda un «atrás» muerto', async () => {
    conLlaves()
    const { push, cerrar } = await despuesDeRecargar()
    expect(push).not.toHaveBeenCalled()
    await cerrar()
    await atras()
    expect(window.location.pathname).toBe('/antes')
  })

  it('si la entrada en la que está parado es otra (misma dirección y largo), agrega la suya', async () => {
    conLlaves()
    const { push } = await despuesDeRecargar(() => void (llave = 'la-de-abajo'))
    expect(push).toHaveBeenCalledTimes(1)
  })

  it('sin forma de saber si la entrada es suya, no intercepta', async () => {
    const { push, cerrar } = await despuesDeRecargar()
    const back = vi.spyOn(window.history, 'back')
    back.mockClear() // el de la memoria «de antes de recargar»
    expect(push).not.toHaveBeenCalled()
    await cerrar()
    expect(back).not.toHaveBeenCalled()
  })

  it('si al volver se llega a otra entrada, suelta todo sin atender ni hacer otro back()', async () => {
    const alVolver = vi.fn()
    const vista = render(<Capa abierta alVolver={alVolver} />)
    vi.spyOn(window.history, 'forward').mockImplementation(() => window.dispatchEvent(new PopStateEvent('popstate', { state: { __NA: true } })) as unknown as void)
    await atras()
    expect(alVolver).not.toHaveBeenCalled()
    const back = vi.spyOn(window.history, 'back')
    vista.rerender(<Capa abierta={false} />)
    await pausa()
    expect(back).not.toHaveBeenCalled()
  })

  it('un back() que llega tarde, con la navegación ya hecha, no la descarta', async () => {
    render(<Capa abierta />)
    vi.spyOn(window.history, 'back').mockImplementation(() => {})
    await act(() => soltarLaEntrada())
    window.history.pushState({ __NA: true }, '', '/otra')
    const forward = vi.spyOn(window.history, 'forward').mockImplementation(() => {})
    act(() => void window.dispatchEvent(new PopStateEvent('popstate', { state: { __NA: true } })))
    expect(forward).toHaveBeenCalledTimes(1)
  })
})

